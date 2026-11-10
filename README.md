# SafeGate Admin (React)

Society-admin dashboard for SafeGate. Residents and guards use the Flutter app (`../mygateappflutter`); society
office staff use this web app. It talks to the Spring Boot API in `../mygateappbackend` (`/api/v1`).

| | |
| --- | --- |
| Stack | React 18 · TypeScript · Vite 5 · React Router 6 · TanStack Query 5 · plain CSS (light + dark) |
| Auth | Mobile number + OTP, JWT access token with automatic one-time refresh on 401 (rotating refresh token) |
| Society context | Sent as `X-Society-Id`; a switcher appears for admins of several societies |

## Run

```bash
npm install
cp .env.example .env     # edit if needed
npm run dev              # http://localhost:5173
```

### Demo mode (no backend)

`VITE_USE_MOCK=true` (the default in `.env.example`) runs everything in the browser with sample data that mirrors the
backend's dev seed (Greenwood Residency, towers A–C, 168 flats). Sign in with **9876500100**, code **123456**.
Changes reset when you reload the page.

### Against the real backend

1. Start the backend with the `dev` profile (see `../mygateappbackend/README.md`). Its dev CORS settings already
   allow `http://localhost:5173`.
2. In `.env` set `VITE_USE_MOCK=false` and `VITE_API_BASE_URL=http://localhost:8080/api/v1`, then restart `npm run dev`.
3. Sign in as the society admin `9876500100` with the dev OTP `123456`.

Only `SOCIETY_ADMIN` and `SUPER_ADMIN` accounts can sign in; residents and guards are told to use the mobile app.

## Screens

| Screen | Endpoints |
| --- | --- |
| Dashboard | `GET /admin/dashboard`, `/reports/visitors`, pending residents, open complaints |
| Residents | `GET/POST /residents`, `POST /residents/{id}/approve · reject · end` |
| Towers & flats | `GET/POST /towers`, `GET /flats`, `POST /flats/bulk`, `PATCH /flats/{id}/status` |
| Guards & gates | `GET/POST /guards`, `POST /guards/{id}/assignments`, `PATCH /guards/{id}/status`, `GET /guards/{id}/activity`, `GET/POST /gates`, `PATCH /gates/{id}/status` |
| Visitors / Deliveries | `GET /visitors?scope=`, `GET /deliveries?scope=` (read-only; guards record gate events in the app) |
| Domestic staff | `GET/POST /domestic-staff`, `PATCH /domestic-staff/{id}/status`, `GET /domestic-staff/{id}/attendance` |
| Complaints | `GET /complaints`, `GET /complaints/{id}`, `PATCH /complaints/{id}/status`, `POST /complaints/{id}/comments` |
| Notices | `GET /notices?includeDrafts=true`, `POST/PUT/DELETE /notices`, `POST /notices/{id}/publish` |
| Reports | `GET /reports/visitors · deliveries · complaints?from=&to=` (chart or table view) |
| Audit log | `GET /audit-logs` |

## Layout

```
src/
  api/        client.ts (fetch, tokens, refresh), errors.ts, types.ts (mirror backend DTOs), hooks.ts
  auth/       AuthContext (OTP sign-in, society switcher, sign-out)
  components/ Layout (sidebar shell), ui.tsx (buttons, tables, modals, drawers, toasts), BarChart, icons
  pages/      one file per screen
  mock/       in-browser API used in demo mode
```

## Not covered yet

Society settings, platform (super-admin) pages, notice attachments upload, editing residents/guards in place and
transferring residents between flats. The backend supports all of these.
