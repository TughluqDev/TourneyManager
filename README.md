# FieldOps

Local tournament control for FRSim REBUILT 2026. The Go executable embeds the UI, artwork, fonts and a demo tournament. It stores events in SQLite in the working directory. No accounts or network connection are needed after building.

## Run

On Windows, launch the built `fieldops.exe` from a writable directory and open http://127.0.0.1:8080. Stop with Ctrl+C. Override defaults with `-port 8090 -db regional.db`.

To build from source, use Node 24, npm and Go 1.24 or newer.

```sh
npm ci
npm run build
go build -o fieldops.exe .
./fieldops.exe
```

The frontend build must precede Go compilation because Go embeds `dist/`. For frontend development, run `npm run dev` in another terminal with the backend on port 8080.

## Run an event

1. Explore Ontario Invitational on first launch or use **Events** to create a tournament. Return to any saved event from the same menu.
2. Under **Participants**, paste one name per line. Assign at least two players per field. Set the format before generating the schedule.
3. Preview and confirm in **Qualifications**. Enter both scores, click earned bonuses and press Enter. SUR marks an uncounted appearance. A forfeit awards zero RP and counts as zero score for the forfeiter. Click **Edit** for corrections or replay. Click a name in **Rankings** for history.
4. Finalize scores to seed captains. Declines remove candidates until reconsidered. You can withdraw the last seed before the first pick. If someone finishes the draft alone, choose **Forfeit solo alliance** or keep them in playoffs. You can restore the solo alliance until you confirm the rosters.
5. Open any ready bracket match. Ties require another attempt. Corrections list dependent scores that will be cleared. Grand finals are first to two. Finalize to reveal results. Teams eliminated in the same round are listed in seed order.
6. **Audience display** opens a separate read-only tab for a second monitor. It polls every 1.4 seconds. Use one operator tab. A stale revision is rejected, so reload before retrying.

Finalization locks the previous stage. Download a JSON backup in **Settings** before each transition if you may need to go back. Restore creates a separate copy. Keep backups apart from the event computer. The server accepts local clients only and assumes trusted local access. Tournament rules run in the UI. The API stores complete event snapshots with revision checks.

## Verify

```sh
npm run build
npm test
go test ./...
```

For browser tests, start the executable using a disposable database on port 8080, for example `./fieldops.exe -db browser-tests.db`. Run `npx playwright test` in another terminal. Windows uses installed Edge. On other platforms install Chromium with `npx playwright install chromium`. Set `FIELDOPS_URL` to target a different local port. Screenshots go to `shots/`. Tests create events.

Run `node demo.mjs` to regenerate the seeded demo before rebuilding. See [asset credits](ASSETS.md).
