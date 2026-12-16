package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

func request(t *testing.T, api http.Handler, method, path, body string, want int, out any) {
	t.Helper()
	req := httptest.NewRequest(method, "http://localhost:8080/api/events"+path, strings.NewReader(body))
	w := httptest.NewRecorder()
	api.ServeHTTP(w, req)
	if w.Code != want {
		t.Fatalf("%s %s returned %d, want %d: %s", method, path, w.Code, want, w.Body.String())
	}
	if out != nil {
		if err := json.Unmarshal(w.Body.Bytes(), out); err != nil {
			t.Fatal(err)
		}
	}
}

func TestPersistenceAndConflicts(t *testing.T) {
	path := filepath.Join(t.TempDir(), "test.db")
	db, err := openStore(path)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if db != nil {
			db.Close()
		}
	}()
	api := routes(db)
	var list []listing
	request(t, api, "GET", "", "", 200, &list)
	if len(list) != 1 || list[0].Name != eventName(demo) {
		t.Fatal("missing demo")
	}
	request(t, api, "DELETE", "/"+list[0].ID+"?rev=1", "", 200, nil)
	var s snapshot
	request(t, api, "POST", "", `{"name":"Local"}`, 200, &s)
	if s.ID == "" || s.Rev != 1 {
		t.Fatalf("unexpected event %+v", s)
	}
	item := "/" + s.ID
	updated := `{"name":"Final","players":[{"id":"p1"}]}`
	request(t, api, "PUT", item+"?rev=1", updated, 200, &s)
	request(t, api, "PUT", item+"?rev=1", `{"name":"stale"}`, 409, nil)
	request(t, api, "DELETE", item+"?rev=1", "", 409, nil)
	request(t, api, "DELETE", item, "", 400, nil)
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	db, err = openStore(path)
	if err != nil {
		t.Fatal(err)
	}
	api = routes(db)
	request(t, api, "GET", "", "", 200, &list)
	if len(list) != 1 || list[0].Name != "Final" {
		t.Fatalf("wrong saved tournaments %v", list)
	}
	var restored snapshot
	request(t, api, "GET", item, "", 200, &restored)
	if restored.Rev != 2 || string(restored.Data) != updated {
		t.Fatalf("unexpected event %+v", restored)
	}
	request(t, api, "DELETE", item+"?rev=2", "", 200, nil)
	request(t, api, "GET", item, "", 404, nil)
}

func TestRejectInvalidWrites(t *testing.T) {
	db, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	api := routes(db)
	for _, body := range []string{"", "{}", "null", `{"name":3}`, `{"name":"  "}`, `{"name":"x"}{}`} {
		request(t, api, "POST", "", body, 400, nil)
	}
	req := httptest.NewRequest("POST", "http://localhost/api/events", strings.NewReader(`{"name":"unexpected"}`))
	req.Header.Set("Origin", "https://example.org")
	w := httptest.NewRecorder()
	api.ServeHTTP(w, req)
	if w.Code != 403 {
		t.Fatalf("external origin returned %d", w.Code)
	}
	var list []listing
	request(t, api, "GET", "", "", 200, &list)
	if len(list) != 1 {
		t.Fatal("invalid write persisted")
	}
}
