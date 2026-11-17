# Vehicle & parking — missing backend APIs

The backend already implements the parking module the admin needs (see `PARKING_API_MAPPING.md`). This list only
covers gaps between the requested admin features and the verified contract. None of them blocks a screen: each row
says what the UI does today. The backend was not changed.

Proposed paths are relative to `/api/v1`; permissions use the backend's existing `Permission` names.

| # | Endpoint (proposed) | Method | Request | Response | Permission | Related UI | Priority | Today / blocker |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M1 | `/parking/movements?type&gateId&category&from&to&q&page&size` | GET | query only (`type`: `ENTRY`, `ENTRY_OVERRIDE`, `EXIT`, `OVERSTAY`, `PAYMENT`, `CANCELLED`) | `Page<MovementResponse {id, type, at, vehicleNumber, category, gate: GateRef, sessionId, recordedBy, note}>` | `PARKING_LOG_VIEW` | Vehicle movements: entry and exit history as separate events, gate filter | High | `ParkingMovement` rows exist but no controller exposes them. The page lists sessions (entry and exit on one row) and shows the per-session timeline |
| M2 | `GET /parking/sessions` + `exitFrom`, `exitTo`, `gateId`, `areaId` | GET | extra query params | unchanged | `PARKING_LOG_VIEW` | Vehicle movements "Today's exits" list; gate and area filters | High | `from`/`to` filter the entry time only. Today's exit **count** comes from the guard dashboard; the latest exits come from its `recentSessions` (10 rows) |
| M3 | `GET /vehicles` + `vehicleType`, `towerId`, `areaId`; `lastEntryAt`, `insideNow` in `VehicleResponse` | GET | extra query params | `VehicleResponse` + 2 fields | `VEHICLE_MANAGE` | Vehicles: type / tower / parking-area filters, "Last entry" column | Medium | Filters offered: search, category, status, flat, active. Last entry and inside-now are shown in the vehicle drawer (one sessions call) |
| M4 | `/vehicles/{id}/history` (or `history: TimelineEvent[]` in `VehicleResponse`) | GET | — | `TimelineEvent[]` | `VEHICLE_MANAGE` | Vehicle approvals: full review history (submitted → rejected → resubmitted → approved) | Medium | `registration` holds the latest decision only. The approvals history tab lists vehicles by their current decision |
| M5 | `GET /parking/slots` + `status` (`AVAILABLE`, `OCCUPIED`, `RESERVED`, `BLOCKED`), `allocated`, `occupied` | GET | extra query params | unchanged | `PARKING_INVENTORY_MANAGE` | Slots: server-side status filter across areas | Low | The slots page loads a whole area (≤ 500 slots) and filters by status in the browser, which is exact for one area |
| M6 | `GET /parking/allocations` + `q` (vehicle number, flat, slot) and `sort` | GET | extra query params | unchanged | `PARKING_ALLOCATION_MANAGE` | Allocations search | Low | Filter by status, type and flat |
| M7 | `GET /parking/payments` + `method`, `q` (vehicle number, reference, receipt number) | GET | extra query params | unchanged | `PARKING_PAYMENT_MANAGE` | Payments search and method filter | Medium | Filter by status, purpose and date range |
| M8 | `/parking/payments/export?…` and `/parking/reports/{kind}/export?…` (CSV) | GET | same filters as the lists | `text/csv` | `PARKING_PAYMENT_MANAGE` / `PARKING_REPORT_VIEW` | Payments export, report export | Low | CSV is built in the browser from authorized API responses (payments: up to 2 000 rows) |
| M9 | `GET /parking/reports/{sessions,revenue}` + `areaId`, `vehicleType`; `GET /parking/reports/utilization?from&to` | GET | extra query params | `SessionsReport`, `RevenueReport`; new `UtilizationReport {area, slotHoursUsed, slotHoursAvailable, percent}` | `PARKING_REPORT_VIEW` | Reports: area and vehicle-type filters, historical utilization | Medium | Reports filter by date range and category; occupancy is the live snapshot |
| M10 | `GET /parking/reports/sessions` daily series (`daily: [{date, total, byCategory}]`) | GET | — | `SessionsReport` + `daily` | `PARKING_REPORT_VIEW` | Daily vehicle entry chart | Medium | The chart is counted from `GET /parking/sessions` (100 per page, up to 10 pages) and says so when the range has more stays |
| M11 | `POST /parking/visitor-requests` for admins (on behalf of a flat) | POST | `CreateVisitorParkingRequest` | `RequestResponse` | `PARKING_ALLOCATION_MANAGE` | Visitor parking: office-created request | Low | Resident-only today; the admin page reviews requests created in the app |
| M12 | `permissions: string[]` in `GET /users/me` | GET | — | `CurrentUser` + permissions | — | Hide parking items an admin cannot use | Low | Both admin roles receive all nine parking permissions in V9, so the UI gates by role and handles `403` |
| M13 | Push channel for the web admin (SSE `GET /parking/events`) | GET | — | event stream | `PARKING_LOG_VIEW` | Live movements | Low | The UI polls every 30 s (no WebSocket assumed) |
| M14 | Online payment provider | — | — | — | — | Online payments | — | Not available by design (`onlinePaymentEnabled` is always `false`). The UI never shows an online payment as successful |
| M15 | `notes` on `CreateVehicleRequest` / `UpdateVehicleRequest` / `VehicleResponse` | POST / PATCH | `notes: string (≤ 300)` | `VehicleResponse` + `notes` | `VEHICLE_MANAGE` | Add vehicle form: "Optional notes" | Low | The field is not offered (the backend would drop it). The owner / driver label covers most society-vehicle cases |

## Behaviours that are by design (not gaps)

- Rates cannot be deleted; they are deactivated so completed sessions keep their pricing.
- `PAID_MONTHLY` permits come from resident `PAID_PERMIT` requests; "Issue permit" offers the other types.
- Manual payments are always charged at the server's outstanding amount; the UI sends no amount.
- Admin-registered vehicles are approved immediately; residents' vehicles go through approval.
