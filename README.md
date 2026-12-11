# Appointment Registration & Notification System

A small Node.js app with two screens:

* **Doctor / Registration** – `http://localhost:3000/` – register patients, call them, update status.
* **Display** – `http://localhost:3000/display` – shows the currently called appointment in real time.

## Install & run

```bash
git clone <your-repo-url> && cd appointment-system
npm install
npm start            # http://localhost:3000   (PORT=4000 npm start to change port)
npm test             # end-to-end smoke test (API, JSON file, SSE)
```
Requires Node.js 18+. Open `/display` in a second tab/window (or another device on the LAN) and click **Enable sound** once
(browsers block audio until the page is clicked).

## KeshavSoft packages used

| Package | Used for |
|---|---|
| [`@keshavsoft/kschema`](https://github.com/keshavsoft/kschema) (npm, v1.18.x) | **All JSON-file CRUD**: `table().mutate.insertWithChecks`, `updateWithChecks`, `deleteWithChecks`, `table().query.findAll`, `findByPk`. Column rules (required, pattern, enum, default) live in `schema/appointments.json`. Data is stored in `data/appointments.json`. |

Other KeshavSoft repos I looked at (`kschema-cli`, `kschema-fs-api-gen-post-actions`, the VS Code *KEFrontEnd* boilerplate) are
code generators for Express projects; I did not use them because the brief asks for a small hand-built app and a plain
`http` server is enough.

## Additional dependencies
**None.** Real-time communication uses **Server-Sent Events** (built into Node `http` and the browser `EventSource`), the
notification sound uses the **Web Audio API**, and the spoken announcement uses the **Web Speech API**. A WebSocket library
was not needed because the display only needs server → browser pushes.

## Architecture

```
Browser (Doctor)  ──REST──►  server.js  ──►  src/appointmentService.js  ──►  @keshavsoft/kschema  ──►  data/appointments.json
Browser (Display) ◄──SSE───  server.js  (broadcast "called" / "changed")
```

| File | Role |
|---|---|
| `server.js` | HTTP server: REST routes, static files, SSE broadcast |
| `src/appointmentService.js` | Business rules (register, call, status, current). Only place that touches kschema |
| `schema/appointments.json` | kschema column definitions / validation |
| `public/index.html`, `doctor.js` | Doctor/registration UI |
| `public/display.html`, `display.js` | Display screen, sound + announcement |
| `test.js` | Automated end-to-end test |

### API
| Method & path | Action |
|---|---|
| `GET /api/appointments` | list all |
| `POST /api/appointments` `{name, mobile}` | register; returns appointment with number `A001`, `A002`… |
| `POST /api/appointments/:pk/call` | call (status → Called) |
| `POST /api/appointments/:pk/status` `{status}` | `Waiting` \| `Called` \| `Completed` |
| `DELETE /api/appointments/:pk` | delete |
| `GET /api/current` | most recently called appointment (for refresh recovery) |
| `GET /api/events` | SSE stream (`called`, `changed`) |

### Behaviour notes
* Calling a patient automatically marks the previously *Called* patient as *Completed* (one patient at a time).
* The display shows the most recently called appointment with its **latest** status (so it changes to Completed live).
* **Bonus done:** sound + spoken announcement, multiple display screens, WebSocket-style real-time (via SSE), recovery after refresh (`/api/current` + SSE reconnect).

### Things worth knowing about kschema (v1.18)
* Its README shows an older API (`insert`, `get`); the installed v18 API is `table(name).query.*` / `.mutate.*`, and it needs a
  `schema/<table>.json` plus config keys `DataPath` and `SchemaPath`.
* `updateWithChecks` validates the whole merged record, so the service sends the full row on every update.
* Its update/delete match on a column literally named `pk`, so the primary-key column is named `pk`.

## Screenshots
`screenshots/02.jpeg`
`screenshots/01.jpeg`
`screenshots/03.jpeg`

<!-- ![App Diagram](./images/diagram.png) -->
![App Diagram](./screenshots/01.jpeg)