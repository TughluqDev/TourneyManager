package main

import (
	"database/sql"
	"embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	_ "modernc.org/sqlite"
)

//go:embed all:dist
var assets embed.FS

//go:embed demo.json
var demo []byte

type snapshot struct {
	ID   string          `json:"id"`
	Rev  int64           `json:"rev"`
	Data json.RawMessage `json:"data"`
}

type listing struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

func main() {
	path := flag.String("db", "fieldops.db", "SQLite file")
	port := flag.Int("port", 8080, "local HTTP port")
	flag.Parse()
	db, err := openStore(*path)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	addr := fmt.Sprintf("127.0.0.1:%d", *port)
	server := &http.Server{Addr: addr, Handler: routes(db), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 30 * time.Second, IdleTimeout: 90 * time.Second}
	log.Printf("FieldOps running at http://%s", addr)
	log.Fatal(server.ListenAndServe())
}

func openStore(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if err = initialize(db); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

func initialize(db *sql.DB) error {
	if _, err := db.Exec("PRAGMA busy_timeout=5000"); err != nil {
		return err
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var version int
	if err = tx.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	switch version {
	case 0:
		name := eventName(demo)
		if name == "" {
			return errors.New("invalid embedded demo.json")
		}
		if _, err = tx.Exec(`CREATE TABLE events (
   id TEXT PRIMARY KEY, name TEXT NOT NULL,
   rev INTEGER NOT NULL, data TEXT NOT NULL CHECK(json_valid(data))
  ); PRAGMA user_version=1`); err != nil {
			return err
		}
		if _, err = tx.Exec("INSERT INTO events VALUES(?,?,1,?)", uuid.NewString(), name, string(demo)); err != nil {
			return err
		}
	case 1:
	default:
		return fmt.Errorf("unsupported database version %d", version)
	}
	return tx.Commit()
}

func eventName(raw []byte) string {
	var event struct {
		Name string `json:"name"`
	}
	if !utf8.Valid(raw) || json.Unmarshal(raw, &event) != nil {
		return ""
	}
	return strings.TrimSpace(event.Name)
}

func routes(db *sql.DB) http.Handler {
	mux := http.NewServeMux()
	frontend, _ := fs.Sub(assets, "dist")
	mux.Handle("GET /", http.FileServerFS(frontend))
	mux.HandleFunc("GET /api/events", func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.Query("SELECT id,name FROM events ORDER BY rowid DESC")
		if err != nil {
			storageError(w, err)
			return
		}
		defer rows.Close()
		list := []listing{}
		for rows.Next() {
			var item listing
			if err := rows.Scan(&item.ID, &item.Name); err != nil {
				storageError(w, err)
				return
			}
			list = append(list, item)
		}
		if err := rows.Err(); err != nil {
			storageError(w, err)
			return
		}
		respond(w, 200, list)
	})
	mux.HandleFunc("GET /api/events/{id}", func(w http.ResponseWriter, r *http.Request) {
		s := snapshot{ID: r.PathValue("id")}
		var raw []byte
		err := db.QueryRow("SELECT rev,data FROM events WHERE id=?", s.ID).Scan(&s.Rev, &raw)
		if errors.Is(err, sql.ErrNoRows) {
			fail(w, 404, "Tournament not found.")
			return
		}
		if err != nil {
			storageError(w, err)
			return
		}
		s.Data = raw
		respond(w, 200, s)
	})
	// The entire event is one unit of consistency. A single conditional SQL
	// statement atomically commits all dependent records or none of them.
	write := func(w http.ResponseWriter, r *http.Request) {
		s := snapshot{ID: r.PathValue("id")}
		if r.Method != "POST" {
			rev, err := strconv.ParseInt(r.URL.Query().Get("rev"), 10, 64)
			if err != nil || rev < 1 {
				fail(w, 400, "A valid revision is required.")
				return
			}
			s.Rev = rev
		}
		var name string
		if r.Method != "DELETE" {
			raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 32<<20))
			if err != nil {
				fail(w, 413, "Could not read event. Maximum size is 32 MiB.")
				return
			}
			name = eventName(raw)
			if name == "" {
				fail(w, 400, "Enter a tournament name and provide valid JSON.")
				return
			}
			s.Data = raw
		}
		var result sql.Result
		var err error
		switch r.Method {
		case "POST":
			s.ID = uuid.NewString()
			result, err = db.Exec("INSERT INTO events VALUES(?,?,1,?)", s.ID, name, string(s.Data))
		case "PUT":
			result, err = db.Exec("UPDATE events SET name=?,data=?,rev=rev+1 WHERE id=? AND rev=?", name, string(s.Data), s.ID, s.Rev)
		case "DELETE":
			result, err = db.Exec("DELETE FROM events WHERE id=? AND rev=?", s.ID, s.Rev)
		}
		if err != nil {
			storageError(w, err)
			return
		}
		changed, err := result.RowsAffected()
		if err != nil {
			storageError(w, err)
			return
		}
		if changed != 1 {
			fail(w, 409, "This tournament changed or was deleted. Reload to see the latest version.")
			return
		}
		if r.Method == "DELETE" {
			respond(w, 200, map[string]bool{"deleted": true})
			return
		}
		s.Rev++
		respond(w, 200, s)
	}
	mux.HandleFunc("POST /api/events", write)
	mux.HandleFunc("PUT /api/events/{id}", write)
	mux.HandleFunc("DELETE /api/events/{id}", write)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if !local(r.Host) {
			fail(w, 403, "Local requests only.")
			return
		}
		if source := r.Header.Get("Origin"); source != "" {
			origin, err := url.Parse(source)
			if err != nil || !local(origin.Host) || origin.Scheme != "http" {
				fail(w, 403, "Local requests only.")
				return
			}
		}
		mux.ServeHTTP(w, r)
	})
}

func local(host string) bool {
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	return host == "localhost" || net.ParseIP(host).IsLoopback()
}

func respond(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(value); err != nil {
		log.Print(err)
	}
}

func fail(w http.ResponseWriter, status int, message string) {
	respond(w, status, map[string]string{"error": message})
}

func storageError(w http.ResponseWriter, err error) {
	log.Print(err)
	fail(w, 500, "SQLite could not complete this request. Check the server log.")
}
