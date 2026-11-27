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

**9876500101** (demo only) is an admin of three societies, to try the society switcher: Greenwood (full parking
inventory, 3 weeks of gate traffic, payments), Lakeview Towers (small inventory, paid parking off) and Palm Grove
Enclave (nothing set up). Only the vehicle & parking module and the flat list are society-aware in demo mode; other
modules show Greenwood data for every society. A simulated guard records a vehicle entry or exit about every 45
seconds while parking screens are open. The demo API is loaded only when `VITE_USE_MOCK` is on.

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
| SOS alerts (demo API only) | `GET /emergency-alerts?active=true`, `POST /emergency-alerts/{id}/acknowledge · resolve` — not on the backend yet, see [docs/ADMIN_MISSING_BACKEND_APIS.md](docs/ADMIN_MISSING_BACKEND_APIS.md) |
| Polls & events (demo API only) | `GET /polls?scope=`, `GET /events?scope=`, `POST /polls/{id}/close`, `POST /events/{id}/cancel` — not on the backend yet, see [docs/ADMIN_MISSING_BACKEND_APIS.md](docs/ADMIN_MISSING_BACKEND_APIS.md) |
| Gate & kid passes (demo API only) | `GET /gate-passes?scope=`, `GET /kid-exit-passes?scope=` (read-only, filters and CSV in the browser) — not on the backend yet, see [docs/ADMIN_MISSING_BACKEND_APIS.md](docs/ADMIN_MISSING_BACKEND_APIS.md) |
| Amenities (demo API only) | `GET/POST/PUT/DELETE /amenities`, `PATCH /amenities/{id}/status`, blocked dates, `GET /amenity-bookings`, approve / reject — no backend or app contract yet, see [docs/contracts/amenities.md](docs/contracts/amenities.md) |
| Maintenance billing (demo API only) | `GET/PUT /billing/config`, `POST /billing/runs/preview · /billing/runs`, `GET /billing/bills`, `POST /billing/bills/{id}/payments`, `GET /billing/defaulters` — no backend or app contract yet, see [docs/contracts/billing.md](docs/contracts/billing.md) |
| Residents | `GET/POST /residents`, `POST /residents/{id}/approve · reject · end` |
| Towers & flats | `GET/POST /towers`, `GET /flats`, `POST /flats/bulk`, `PATCH /flats/{id}/status` |
| Guards & gates | `GET/POST /guards`, `POST /guards/{id}/assignments`, `PATCH /guards/{id}/status`, `GET /guards/{id}/activity`, `GET/POST /gates`, `PATCH /gates/{id}/status` |
| Visitors / Deliveries | `GET /visitors?scope=`, `GET /deliveries?scope=` (read-only; guards record gate events in the app) |
| Domestic staff | `GET/POST /domestic-staff`, `PATCH /domestic-staff/{id}/status`, `GET /domestic-staff/{id}/attendance` |
| Complaints | `GET /complaints`, `GET /complaints/{id}`, `PATCH /complaints/{id}/status`, `POST /complaints/{id}/comments` |
| Notices | `GET /notices?includeDrafts=true`, `POST/PUT/DELETE /notices`, `POST /notices/{id}/publish` |
| Reports | `GET /reports/visitors · deliveries · complaints?from=&to=` (chart or table view) |
| Audit log | `GET /audit-logs` |
| Parking overview | `GET /parking/reports/overview`, `/guards/parking/dashboard`, `GET/PUT /societies/{id}/parking/settings` |
| Vehicles · approvals | `GET/POST /vehicles`, `PATCH /vehicles/{id}`, `POST /vehicles/{id}/approve · reject · suspend` |
| Parking areas · slots | `GET/POST/PATCH /parking/areas`, `GET/POST/PATCH /parking/slots`, `POST /parking/slots/bulk` |
| Allocations & permits | `GET /parking/requests`, `POST /parking/requests/{id}/approve · reject`, `GET/POST/PATCH /parking/allocations`, `POST …/{id}/transfer`, `GET/POST /parking/permits`, `POST …/{id}/revoke` |
| Visitor parking | `GET /parking/visitor-requests`, `POST …/{id}/approve · reject`, `GET /parking/availability`, `GET /parking/sessions?category=VISITOR` |
| Paid parking · rates | `GET /parking/sessions?paid=true`, `POST /parking/quotes`, `GET/POST/PATCH /parking/rates` |
| Payments & receipts | `GET /parking/payments`, `POST /parking/payments/manual · waivers`, `POST …/{id}/confirm · fail · refund`, `GET /parking/receipts/{id}` |
| Vehicle movements | `GET /parking/sessions`, `GET /guards/parking/dashboard`, `GET /parking/vehicles/search` |
| Parking reports | `GET /parking/reports/overview · occupancy · sessions · revenue` (chart, table, CSV) |

Vehicle & parking details: [docs/PARKING_API_MAPPING.md](docs/PARKING_API_MAPPING.md) (every screen ↔ endpoint),
[docs/PARKING_MISSING_BACKEND_APIS.md](docs/PARKING_MISSING_BACKEND_APIS.md),
[docs/PARKING_IMPLEMENTATION_STATUS.md](docs/PARKING_IMPLEMENTATION_STATUS.md) and
[docs/PARKING_EXISTING_CODE_ANALYSIS.md](docs/PARKING_EXISTING_CODE_ANALYSIS.md). Charges are always computed by the
backend; online payments are not available (no provider).

## Layout

```
src/
  api/        client.ts (fetch, tokens, refresh), errors.ts, types.ts (mirror backend DTOs), hooks.ts,
              parkingApi.ts (society-scoped parking queries, labels, formatting, CSV)
  auth/       AuthContext (OTP sign-in, society switcher, sign-out)
  components/ Layout (sidebar shell), ui.tsx (buttons, tables, modals, drawers, toasts), BarChart, icons,
              parking/ (slot grid, meters, drawers and forms shared by the parking screens)
  pages/      one file per screen
  mock/       in-browser API used in demo mode (mockApi.ts, parkingData.ts)
```

## Not covered yet

Society settings, platform (super-admin) pages, notice attachments upload, editing residents/guards in place and
transferring residents between flats. The backend supports all of these.
