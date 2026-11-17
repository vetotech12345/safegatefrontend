# Vehicle & parking — existing code analysis

Analysis of the SafeGate admin (this repository) and the two read-only sibling projects, done before adding the
vehicle & parking screens. Everything below was read from source; nothing in the backend or Flutter projects was
changed.

## 1. Projects located

| Project | README path | Actual location | Access |
| --- | --- | --- | --- |
| SafeGate admin (React) | — | `C:\Users\hp\Downloads\safegateappFrontend\safegateappFrontend` (identical copy with `.git` on the Desktop) | read / write |
| Spring Boot backend | `../mygateappbackend` | `C:\mygateappbackend\mygateapp-backend` | read only |
| Flutter app | `../mygateappflutter` | `C:\Users\hp\Desktop\mygateapp` | read only |

`C:\Users\hp\Desktop\mygateweb` is a **different** React admin (React 19, Tailwind, Axios, Zustand). It was not
used as a code source: its stack is the one this repository must not adopt.

## 2. Frontend stack and structure (unchanged by this work)

| | |
| --- | --- |
| Stack | React 18.3, TypeScript 5.6 (strict, `noUnusedLocals`), Vite 5.4, React Router 6.28, TanStack Query 5.59, plain CSS |
| Scripts | `npm run dev`, `npm run build` (`tsc -b && vite build`), `npm run typecheck` (`tsc -b`). No test or lint script |
| Baseline | `typecheck` and `build` passed before any change (309 kB JS) |

```
src/
  api/client.ts     fetch wrapper: tokens in localStorage, one shared refresh on 401, X-Society-Id header, mock switch
  api/hooks.ts      usePaged (page state, keepPreviousData), useAction (mutation + invalidate + toast)
  api/types.ts      hand-written mirrors of backend DTOs
  api/errors.ts     ApiError {status, code, fieldErrors}
  auth/             AuthContext: OTP sign-in, admin-only gate, society switcher
  components/       Layout (sidebar NAV array), ui.tsx (all shared widgets), icons.tsx (single-path SVG set),
                    BarChart/HBarList, Timeline, FlatPicker
  pages/            one file per screen
  mock/mockApi.ts   in-browser router: on(method, pattern, handler), paginate(), MockError, state resets on reload
```

### Patterns the new screens follow

- **Page shape**: `PageHeader` → optional stat tiles → `Card pad={false}` with a `.toolbar` (Tabs, Select,
  SearchInput) → `PagedTable` → modals/drawers rendered at the bottom, `useConfirm()` dialog last.
- **Lists**: `usePaged<T>(key, path, filters, size)`; filters with `''` are sent as `undefined`.
- **Mutations**: `useAction(fn, { invalidate, success })`; forms call `mutate(undefined, { onSuccess: onClose })`
  and show `fieldErrors(mutation.error)` under each `Field`. The button `loading` prop prevents double submission.
- **Detail views**: `Drawer` + `InfoList` + `Timeline`; actions in a `.panel`.
- **Formatting**: `format.ts` (`fmtDate`, `fmtDateTime`, `fmtRelative`, `humanize`, `daysAgo`, `isoDate`).
- **Styling**: CSS variables with light/dark themes, `tone-*` classes for status colors, tables collapse into
  stacked cards below 860 px.

## 3. Findings that affect the parking module

| # | Finding | Impact | Handling |
| --- | --- | --- | --- |
| F1 | Query keys do not contain the society. `setSocietyId` calls `queryClient.invalidateQueries()`, which keeps the old data visible until each refetch finishes; `usePaged`'s `keepPreviousData` also shows the previous key's rows. | After switching society, the previous society's rows can be on screen for a moment. | Parking queries use society-scoped keys `['parking', societyId, …]` and only keep placeholder data within the same society (`src/api/parkingApi.ts`). Existing pages were not changed (see recommendation R1). |
| F2 | `GuardPermission` lacks `VEHICLE_ENTRY`, which the backend added in V9 and requires for every vehicle gate action. | Guards created from this admin never get vehicle entry, and guards that have it show an empty tag. | Added `VEHICLE_ENTRY` to the type and to the Guards page permission list (small additive change). |
| F3 | `FlatPicker` caches `/society/flats` under `['society-flats']` (no society, 5 min stale time). | Same as F1 for the flat dropdown. | Reused as-is; the switch invalidation refreshes it. Noted in R1. |
| F4 | The mock has one society. | Society isolation could not be demonstrated. | Parking mock data is kept per society; one mock-only admin (`9876500101`) belongs to three societies. Other mock modules still show Greenwood data for every society. |
| F5 | `Icon` renders a single `<path>`. | New icons must be single-path. | New icons are single-path strings. |
| F6 | No submenu support in the sidebar. | — | A small collapsible group was added to `Layout.tsx`, reusing the `.nav a` styles. |
| F7 | `client.ts` imports the mock statically, so the demo data ships in the production bundle even with `VITE_USE_MOCK=false`. With the parking mock the main chunk passed Vite's 500 kB warning (576 kB). | Larger download for real-mode users. | The mock is now loaded with a dynamic `import()` only when demo mode is on (main chunk 455 kB; mock in its own 121 kB chunk). Token, refresh and society handling are unchanged. |
| F8 | `Drawer` and `Modal` both close on Escape through document listeners. | A confirmation opened inside a drawer would close the drawer too. | `Drawer` ignores Escape while a `.modal` is open. No existing page opens a modal inside a drawer, so their behaviour is unchanged. |

## 4. Backend (read only)

Spring Boot 4.1 modular monolith. The V9 migration added a complete vehicle & parking API in four packages:

| Package | Controller(s) | Covers |
| --- | --- | --- |
| `vehicle` | `VehicleController` | Registry, approve / reject / suspend, search |
| `parking` | `ParkingInventoryController`, `ParkingAllocationController`, `ParkingRequestController`, `ParkingGateController` | Settings, config, areas, slots, availability, allocations, permits, requests, visitor parking, sessions, guard dashboard |
| `parkingpayment` | `ParkingPaymentController` | Rate plans, server quotes, manual / gate payments, confirm / fail / refund, waivers, receipts |
| `parkingreport` | `ParkingReportController` | Overview, occupancy, sessions, revenue |

Key contract facts used by the UI:

- Money is `{ amount: "120.00", currency: "INR" }`, a decimal string. The UI formats it and never adds amounts.
- Slots report four independent dimensions: `allocated`, `occupied`, `reserved`, `operationalStatus`, plus a
  combined `status` (`AVAILABLE | OCCUPIED | RESERVED | BLOCKED`). An allocated slot is not assumed to be occupied.
- `ParkingSession.status` is a display status: `OVERSTAY` = stored `ACTIVE` past `validUntil` + grace.
- Allocation overlap is blocked in the database (exclusion constraint) and reported as `409 ALLOCATION_CONFLICT`.
- Manual payments are charged at the server's outstanding amount (`PAYMENT_AMOUNT_MISMATCH` otherwise).
- Online payments are not available (`onlinePaymentEnabled` is always `false`).
- `SOCIETY_ADMIN` and `SUPER_ADMIN` get all nine parking admin permissions in V9; super admins need `X-Society-Id`
  (`400 SOCIETY_CONTEXT_REQUIRED`).
- JSON includes `null` fields (default Jackson settings).
- Page size is capped at 100, except slots of one area (up to 500).

The backend's own docs (`docs/PARKING_API_CONTRACTS.md`, `docs/REACT_ADMIN_PARKING_API_MAPPING.md`) were read for
context, but endpoints were verified against the controller and DTO source files. The backend was not running
during this work, so real-mode calls are verified against the contract only.

## 5. Flutter app (read only)

`C:\Users\hp\Desktop\mygateapp` already has resident and guard parking flows (`PARKING_API=true` flag). Residents
register vehicles and raise slot, permit and visitor parking requests; guards verify vehicles and record entry,
exit and gate payments. The admin UI is therefore review-and-manage only: it does not create resident requests
or record gate events, which matches the backend roles (`RESIDENT` / `GUARD` only for those endpoints).

## 6. Recommendations (not implemented: outside the parking scope)

- **R1** Put the society id into every query key (or call `queryClient.removeQueries()` on switch) for the
  existing pages, the dashboard badge query and `FlatPicker`, the way the parking hooks do.
- **R2** Tokens are in `localStorage`. Moving the refresh token to an httpOnly cookie would need a backend change;
  token handling was left as is.
- **R3** Add `VEHICLE_ENTRY` handling anywhere else guard permissions are edited if more forms are added later.
