# Vehicle & parking — implementation status

Status on 17 Nov 2026. Companion documents: [existing code analysis](PARKING_EXISTING_CODE_ANALYSIS.md),
[screen ↔ API mapping](PARKING_API_MAPPING.md), [missing backend APIs](PARKING_MISSING_BACKEND_APIS.md).

## Summary

- All twelve requested screens are built in the existing architecture (pages + `ui.tsx` widgets + TanStack Query +
  the shared `http` client + plain CSS). No new dependencies.
- Every screen calls endpoints verified in the backend source. The same code runs in demo and real mode; nothing in the
  parking module is mock-only except the sample data and the simulated guard.
- Verified here: typecheck, production build, a 71-check test of the mock's state transitions, a 76-render smoke test
  of every new page, tab, drawer and modal plus all existing pages, and the dev server.
- **Not verified here:** calls against a running backend (it was not running; contracts were checked from source), and
  a visual / responsive check in a real browser. See "Remaining issues".

## Stages

| # | Stage | State |
| --- | --- | --- |
| 1 | Repository analysis, API mapping, missing APIs | Done (`docs/PARKING_*`) |
| 2 | Types and mock API | Done: `api/types.ts` (parking DTOs), `mock/parkingData.ts` (3 societies, interactive) |
| 3 | Vehicles, vehicle approvals | Done |
| 4 | Areas, slots, slot layout grid, allocations | Done |
| 5 | Visitor parking, vehicle movements, society / common vehicles | Done |
| 6 | Paid parking, rates, payments and receipts | Done |
| 7 | Parking overview, reports | Done |
| 8 | Routes, sidebar group, icons | Done |
| 9 | Real API integration | Wired to verified endpoints; **not exercised against a live server** |
| 10 | QA | Typecheck, build, mock and render tests pass; browser QA still to do |

## Files

### Created

| File | Purpose |
| --- | --- |
| `src/api/parkingApi.ts` | Society-scoped query hooks (`useParkingQuery`, `useParkingPaged`, `useUrlTab`), labels, slot-suitability rules mirrored from the backend, money / plate / duration formatting (display only), CSV export |
| `src/mock/parkingData.ts` | Demo-mode parking API (same paths, shapes and main rules as the controllers), per-society data, simulated guard |
| `src/components/parking/ParkingStatusBadge.tsx` | Status badges for registration, slot, allocation, permit, session and payment states |
| `src/components/parking/ParkingSlotGrid.tsx` | Slot layout grid (number order, not a floor plan) with legend and state filters |
| `src/components/parking/ParkingStats.tsx` | Meters for allocation vs occupancy, availability per area |
| `src/components/parking/ParkingForms.tsx` | Reason modal, inline error, slot picker offering only slots the backend would accept |
| `src/components/parking/AllocationModals.tsx` | New allocation, reassign (transfer), edit / extend, issue permit |
| `src/components/parking/PaymentWidgets.tsx` | Manual payment, confirm, server quote view, receipt (printable), payment drawer |
| `src/components/parking/ParkingSessionDrawer.tsx` | Stay details: charges, current fee, payments, waive, cancel wrong entry, timeline |
| `src/components/parking/VehicleDetailsDrawer.tsx` | Vehicle details and review actions; add / edit vehicle form |
| `src/components/parking/RequestWidgets.tsx` | Resident / visitor request drawer, approve (with slot), reject |
| `src/components/parking/ParkingRateForm.tsx` | Rate plan form and server price preview |
| `src/components/parking/ParkingSettingsModal.tsx` | Society parking settings |
| `src/pages/ParkingDashboardPage.tsx` … `VehicleMovementsPage.tsx` | The twelve screens (routes below) |
| `docs/PARKING_*.md` | These four documents |

### Modified (all additive)

| File | Change |
| --- | --- |
| `src/App.tsx` | Twelve routes inside the existing `Layout` route |
| `src/components/Layout.tsx` | Collapsible "Vehicle & parking" group under the existing items; vehicle-approval badge |
| `src/components/icons.tsx` | 16 single-path icons |
| `src/components/ui.tsx` | `Drawer` ignores Escape while a modal is open on top of it |
| `src/api/types.ts` | Parking types; `VEHICLE_ENTRY` added to `GuardPermission` |
| `src/api/client.ts` | Mock loaded with dynamic `import()` only in demo mode (tokens, refresh and `X-Society-Id` unchanged) |
| `src/mock/mockApi.ts` | Registers the parking mock; reads `X-Society-Id`; mock-only admin `9876500101`; society-aware `/society/flats` and audit log; `VEHICLE_ENTRY` in guard defaults |
| `src/pages/GuardsPage.tsx` | "Vehicles & parking" (`VEHICLE_ENTRY`) permission checkbox and label |
| `src/pages/LoginPage.tsx` | Demo note mentions the multi-society account |
| `src/styles.css` | Appended, scoped parking styles (nav group, meters, slot grid, receipt print) using the existing tokens |
| `README.md` | Screens, demo accounts, docs |

## Routes

`/parking` overview · `/vehicles` · `/vehicles/approvals` · `/parking/areas` · `/parking/slots` ·
`/parking/allocations` (`?tab=requests|allocations|permits`) · `/parking/visitors` (`?tab=…`) · `/parking/paid`
(`?tab=…`) · `/parking/rates` · `/parking/payments` (`?status=…`) · `/parking/reports` (`?view=…`) ·
`/parking/movements` (`?tab=…`). Existing routes are unchanged.

## Backend endpoints used

All rows of [PARKING_API_MAPPING.md](PARKING_API_MAPPING.md) marked "Integrated": vehicles, areas, slots,
availability, allocations, permits, requests, visitor requests, sessions, guard dashboard, config, settings, rates,
quotes, payments, receipts and the four reports. Guard-only and resident-only endpoints are not called.

## Mock-only

- The sample data (Greenwood: 7 areas, 130 slots, about 70 vehicles, 3 weeks of gate traffic, payments with a refund,
  a waiver, a failed card payment and a pending bank transfer; Lakeview: small inventory, paid parking off; Palm Grove:
  nothing set up, to show empty states).
- The simulated guard: while parking screens poll, a vehicle enters or exits about every 45 seconds. In real mode these
  events come from guards using the Flutter app.
- The mock-only admin `9876500101` (three societies). In demo mode only the parking module, the flat list and the
  audit log are society-aware; other modules show Greenwood data for every society.
- Demo charges come from a simplified calculator in the mock. Real amounts come from the backend's `PricingCalculator`
  and can differ in rounding and rules.

## Pending API integrations

From [PARKING_MISSING_BACKEND_APIS.md](PARKING_MISSING_BACKEND_APIS.md): movement feed with gate filter (M1, M2),
vehicle type / tower / area filters and last entry on vehicles (M3), review history (M4), server-side slot status filter
(M5), payment method / text search (M7), server CSV export (M8), report area / vehicle-type filters and historical
utilisation (M9), daily entry series (M10), admin-created visitor requests (M11), permissions in `/users/me` (M12),
push events (M13), vehicle notes (M15). Online payments are not available by design (M14).

## Verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run build` | Pass. Main chunk 455 kB (130 kB gzip), demo mock in its own 121 kB chunk; no size warning |
| Mock state test (scratch script, not added to the repo) | 71 / 71: approvals, duplicate / invalid numbers, conflicts, out-of-service, unsuitable slots, transfer, cancel, request approval, paid permits, manual / pending / confirm / refund payments, amount mismatch, online refusal, rates, quotes, reports, settings, society isolation and access denial |
| Render smoke test (scratch script, not added to the repo) | 76 / 76 server-rendered with mock data and no React warnings, error states or stuck spinners: 34 new page / tab views, 23 drawers and modals, the 11 existing pages, and 6 society-isolation checks (Lakeview shows no Greenwood vehicles; Palm Grove shows empty states) |
| `npm run dev` | Starts; routes and new modules are served and transformed |
| Real backend | **Not run.** `localhost:8080` was not running; integration is checked against controller and DTO source only |
| Browser / visual / responsive | **Not done here.** Layouts use the existing responsive rules (tables stack below 860 px; grids collapse) but have not been looked at on a phone or tablet |

The repository has no test runner configured, so the two scripts were kept out of it.

## Manual QA checklist (demo mode)

Sign in with `9876500101` / `123456`.

1. Existing screens: dashboard, residents, flats, guards (new "Vehicles & parking" permission), visitors, deliveries,
   staff, complaints, notices, reports, audit log. Switch society and back.
2. Vehicles: add a society van (no flat), add a resident car, try a duplicate number, edit, deactivate.
3. Approvals: approve one, reject one (reason required); approve the same vehicle twice to see the conflict message.
4. Areas: add an area, deactivate it, check its slots show as out of service.
5. Slots: bulk-add slots, take one out of service, reserve one, allocate a free one; try allocating an allocated slot.
6. Allocations: approve the pending additional-slot request (auto and chosen slot), reassign, suspend, cancel; issue
   and revoke a permit; approve the paid permit request and confirm its payment.
7. Visitor parking: approve and reject requests; open an overstaying visitor and record the payment.
8. Paid parking: open an active session, get the current fee, record a payment, waive one, cancel a wrong entry.
9. Rates: create an hourly rate with a daily cap, preview a price, deactivate it.
10. Payments: confirm the pending bank transfer, refund a payment, print a receipt, export CSV.
11. Movements: wait for the simulated guard (about 45 s), use the gate filter and the vehicle lookup.
12. Reports: all four views, date presets, CSV exports.
13. Switch to Lakeview and Palm Grove: no Greenwood data appears; Palm Grove shows "Parking is not set up".
14. Repeat key screens in dark mode and at phone width.

Against the real backend: set `VITE_USE_MOCK=false`, sign in as `9876500100`, and repeat steps 2–12 with the dev seed.

## Remaining issues

- Real-mode behaviour has not been exercised end to end (the backend README also lists React parking integration as
  not tested). Expect small contract surprises; field names and enums were copied from the Java records.
- Browser review (layout at tablet / phone width, dark mode, printing a receipt) still has to be done by someone with a
  browser.
- "Today" in Vehicle movements uses the browser's time zone; the backend's counters use the society's zone. They differ
  only if the admin's computer is set to another zone.
- Existing pages still keep society-agnostic query keys (recommendation R1 in the analysis); parking pages do not.
- In demo mode, modules other than parking ignore the selected society.
