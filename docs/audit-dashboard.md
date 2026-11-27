# SafeGate admin dashboard — Phase 0 audit

Audit date: 2026-11-27 · repo `safegatefrontend` @ `728bbaf` (main, clean) · read-only, no production code changed.

Sibling repos inspected for the API contract: `../mygateappbackend` and `../mygateappflutter`. **Both local checkouts
were behind `origin/main`** (backend `60d535e` → `1e4fb0e`, Flutter `02fd4da` → `8267647`). I ran `git fetch` in both
(remote-tracking refs only, working trees untouched) and read `origin/main` via `git show` / `git grep`. Citations of the
form `flutter@origin:path:line` / `backend@origin:path` refer to that.

---

## TL;DR — the plan describes a different codebase

Most of the "current state" in the brief does not match this repo. None of the following exist here:

| Brief says | Reality | Evidence |
| --- | --- | --- |
| Vitest, 91/91 unit tests, ~54 s, jsdom ×9 | No test runner, no test files, no `test` script | `package.json:6-11` (scripts: `dev`, `build`, `preview`, `typecheck` only); `node_modules` has no vitest/jsdom; no `*.test.*` / `*.spec.*` anywhere |
| oxlint, 5 warnings | No linter, no `lint` script | `package.json:6-11`; `npm run lint` → `Missing script: "lint"` |
| MSW mocks, `src/mocks/handlers/*`, `src/mocks/seed.ts` | Custom in-browser mock router at `src/mock/` (singular), no MSW | `src/api/client.ts:95-99`, `src/mock/mockApi.ts:336-340, 676-697` |
| Playwright suite | None installed or configured | `package.json:12-26` |
| `src/features/*` (~22 folders) | No `features/` dir. One file per screen in `src/pages/`, one shared `src/api/types.ts` | `ls src` → `App.tsx api auth components format.ts main.tsx mock pages styles.css` |
| `InventoryDialogs.tsx`, `VehicleDialogs.tsx`, `RequestPages.tsx`, `LandingPage.tsx` | None of these files exist | full file list in §6 |
| `src/mocks/handlers/parking.ts` 1,149 lines, `seed.ts` 921 | Actual large files: `src/mock/parkingData.ts` 1,673, `src/mock/mockApi.ts` 702 | `wc -l` |
| `utils/permissions.ts` | Does not exist. Only gate is "is admin" at sign-in | `src/auth/AuthContext.tsx:6, 21-23, 49, 67-70` |
| `utils/csv.ts` | Does not exist. CSV lives in `src/api/parkingApi.ts` | `parkingApi.ts:235-251` (`downloadCsv`), `:85-95` (`fetchAllPages`) |
| `tokenStore.ts`, refresh token in **sessionStorage**, documented trade-off | No `tokenStore.ts`. Access **and** refresh tokens are in **localStorage**, with no trade-off comment | `src/api/client.ts:9-10, 13-27, 29-40` |
| Dashboard is the "admin / guard-in-office surface" | Guards cannot sign in; only `SOCIETY_ADMIN` / `SUPER_ADMIN` | `AuthContext.tsx:6, 67-70`; `README.md:39` |
| Five resident features need an admin counterpart | Four exist (as **proposed, unconfirmed** contracts) in the newest Flutter app; **amenities and maintenance billing exist nowhere** | §2, §3 |

What *is* true: React 18 + TypeScript + TanStack Query 5 + React Router 6, plain CSS (`README.md:8`). Baseline
today: `npm run typecheck` passes (≈23 s), `npm run build` passes (≈29 s, 128 modules, main chunk 456 kB, mock chunk
121 kB lazy-loaded).

Because the verification gate (`lint`, `test`, Playwright) cannot run at all, **Phase 1 as written cannot start**.
Building that infrastructure needs new devDependencies, which you've asked me to clear with you first (§8).

---

## 1. Feature inventory

There is no `src/features/`, so here is the equivalent per screen. "Types" = interface in the shared
`src/api/types.ts`. "Data layer" = which hook the page uses. No screen has tests or per-action permission gating.

| Screen | Page file | Types | Data layer | Mock handler | Tests | Permission | Route (`App.tsx`) | Nav (`Layout.tsx`) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Dashboard | `DashboardPage.tsx` | `AdminDashboard` `types.ts:49` | inline `useQuery` `DashboardPage.tsx:13` | `mockApi.ts:387` | ✗ | ✗ | 38 | 11 |
| Residents | `ResidentsPage.tsx` | `Resident` `:99` | `usePaged`/`useAction` | `mockApi.ts:455-486` | ✗ | ✗ | 39 | 12 |
| Towers & flats | `FlatsPage.tsx` | `Tower`, `Flat` `:84-94` | `useQuery`/`useAction` | `mockApi.ts:415-453` | ✗ | ✗ | 40 | 13 |
| Guards & gates | `GuardsPage.tsx` | `Guard`, `Gate` `:113-118` | `usePaged`/`useAction` | `mockApi.ts:488-541` | ✗ | ✗ | 41 | 14 |
| Visitors (read-only) | `VisitorsPage.tsx` | `Visitor` `:123-130` | `usePaged` `VisitorsPage.tsx:14` | `mockApi.ts:547` | ✗ | ✗ | 42 | 15 |
| Deliveries (read-only) | `DeliveriesPage.tsx` | `Delivery` `:133` | `usePaged` | `mockApi.ts:553` | ✗ | ✗ | 43 | 16 |
| Domestic staff | `StaffPage.tsx` | `Staff` `:142` | `usePaged`/`useAction` | `mockApi.ts:557-586` | ✗ | ✗ | 44 | 17 |
| Complaints | `ComplaintsPage.tsx` | `Complaint` `:152` | `usePaged` `:28`, `useAction` `:62-64` | `mockApi.ts:589-611` | ✗ | ✗ | 45 | 18 |
| Notices | `NoticesPage.tsx` | `Notice`, `NoticeRequest` `:162-173` | `usePaged`/`useAction` | `mockApi.ts:614-648` | ✗ | ✗ | 46 | 19 |
| Reports | `ReportsPage.tsx` | `*Report` `:69-81` | `useQuery` | `mockApi.ts:389-413` | ✗ | ✗ | 47 | 20 |
| Audit log | `AuditPage.tsx` | `AuditLog` `:174` | `usePaged` | `mockApi.ts:650` | ✗ | ✗ | 48 | 21 |
| Parking ×13 screens | `Parking*Page.tsx`, `Vehicle*Page.tsx`, `VisitorParkingPage.tsx`, `PaidParkingPage.tsx` | `types.ts:181-373` | `useParkingQuery`/`useParkingPaged` (society-scoped) | `parkingData.ts:944-1673` | ✗ | ✗ | 50-61 | 25-38 |

**Gaps:** zero tests anywhere; no permission layer below "is an admin"; non-parking query keys are not society-scoped
(see §4.1); `types.ts` is one shared file rather than per feature.

---

## 2. Admin coverage gap

Resident features come from the **newest** Flutter app (`flutter@origin:lib/features/`). The local Flutter checkout
predates them.

| Your five | In Flutter (resident) | Backend | Verdict |
| --- | --- | --- | --- |
| SOS | ✓ `lib/features/alerts/` (commit `ffe8b3b add sos`) | ✗ | **Confirmed.** Contract proposed only |
| Polls & events | ✓ `lib/features/polls/`, `lib/features/events/` | ✗ | **Confirmed.** Contract proposed only |
| Gate pass / kid exit pass log | ✓ `lib/features/gate_pass/`, `lib/features/kid_pass/` (commit `d3c073e Kid Exit`) | ✗ | **Confirmed, but "gate pass" means something else:** it's a pass for **items leaving a flat** (shifting, repair, sale), not the visitor pass code. The visitor pass code is already shown on the admin Visitors page (`VisitorsPage.tsx:45`; `types.ts:128`) |
| Amenity bookings | ✗ | ✗ | **Incorrect.** No resident feature to mirror. This would be a new product feature with no contract |
| Maintenance billing | ✗ (only a `MAINTENANCE` notice category, `API_INTEGRATION.md:129`) | ✗ | **Incorrect.** Same as amenities |

**Resident features you didn't list** that also have no admin screen (all proposed contracts in
`flutter@origin:docs/API_INTEGRATION.md`): family members (§276), service visits (§308), pets (§315), directory
(§329), help & feedback (§339). Notifications are per user and need no admin counterpart. The **vehicles & parking**
counterpart already exists.

---

## 3. API contract

**Where it lives**

1. **Confirmed contract: the backend.** Swagger/OpenAPI generated by springdoc (`backend: pom.xml:73-75`,
   `config/OpenApiConfig.java`), served at `/v3/api-docs`, plus a hand-written guide `backend: docs/api-contracts.md`
   (125 operations, conventions at lines 7-39). There is no OpenAPI file in this repo and no shared types package.
2. **Frontend types are hand-written** in `src/api/types.ts` ("mirror backend DTOs", `README.md:75`).
3. **Proposed contract for the Flutter-only features:** `flutter@origin:docs/API_INTEGRATION.md`, which says on line 3:
   *"None of these endpoints are confirmed — they are a proposal for the Spring Boot team."*

**The five areas**

| Area | Backend (`origin/main`) | Proposed (Flutter doc) | Admin-relevant gaps in the proposal |
| --- | --- | --- | --- |
| SOS | none (no controller, no migration; V1–V9 only) | `/emergency-alerts` list/get/create/acknowledge/respond/resolve/cancel, `API_INTEGRATION.md:449-476` | Acknowledge/respond/resolve are **guard-only** (`:469-471`). Resolve note is **optional** (`:471`); the plan requires it. Admins aren't a listed role. No `since`/cursor param for detecting new alerts |
| Polls | none | `/polls?scope=OPEN\|CLOSED`, close = **creator only** (403), `:344-360` | "Residents only" (`:360`). Admin close-early needs an admin override. No `UPCOMING` scope for polls |
| Events | none | `/events?scope=UPCOMING\|PAST`, cancel = **organizer only**, `:362-381` | No cancel **reason** field; no admin role. Only `goingCount` (head count), no per-flat RSVP list |
| Gate passes | none | `/gate-passes?scope=CURRENT\|PAST&page&size`, `:383-415` | Residents + guards only. No server-side date-range / flat / status / purpose filters, only `scope` |
| Kid exit passes | none | `/kid-exit-passes?scope=CURRENT\|PAST`, `:417-447` | Same as gate passes |
| Amenities | none | none | Entire contract must be designed |
| Maintenance billing | none | none | Entire contract must be designed |

So **every Phase 2–6 endpoint is missing from the backend**, and two of the areas have no proposed contract either.

---

## 4. Conventions to copy

### 4.1 React Query
- **Defaults:** `staleTime: 15_000`, `refetchOnWindowFocus: true`, no retry for 4xx, else up to 2 retries (`src/main.tsx:16-25`).
- **No query-key factory.** Keys are ad hoc:
  - generic paged lists: `[key, filters, page, size]` (`src/api/hooks.ts:19`)
  - parking: `['parking', societyId, ...parts, query]` (`parkingApi.ts:31, 51`), with the rationale in `parkingApi.ts:1-5`
  - one-offs: `['dashboard']` (`Layout.tsx:58`, `DashboardPage.tsx:13`)
- **Mutations:** `useAction(fn, { invalidate, success })` invalidates the listed keys plus `dashboard` and `audit`,
  toasts on success, and toasts `e.message` as `critical` on error (`hooks.ts:27-38`). Example: `ComplaintsPage.tsx:62-64`.
- **Optimistic updates: none in the repo** (no `onMutate` / `setQueryData` / `cancelQueries`). Phases 2–3 would
  introduce the first one. Closest existing idea is the 409 handling: `isConflict` + `useRefreshParking`
  (`parkingApi.ts:78-82`).
- **Polling:** `LIVE_REFRESH_MS = 30_000` (`parkingApi.ts:24`), used via `refetchInterval` (e.g.
  `VehicleApprovalsPage.tsx:28`). TanStack's default `refetchIntervalInBackground: false` already pauses polling in hidden tabs.
- **Pre-existing issue:** `usePaged` uses `keepPreviousData` with no society in the key (`hooks.ts:19-21`), so a
  society switch can briefly show the previous society's rows. This is exactly the problem the parking hooks work around (`parkingApi.ts:53`).

### 4.2 Mocks (not MSW)
- `client.ts:95-99`: when `VITE_USE_MOCK` is on, every request goes to `handleMock()`, which is lazy-imported so it
  stays out of the main bundle.
- Registration: `on(method, pattern, handler)` pushes onto a regex route table (`mockApi.ts:336-340`); dispatch is in
  `handleMock` (`mockApi.ts:676-697`). Errors are thrown as `MockError` and mapped to `ApiError` (`:13-17, 699-702`).
- Modular example to copy: `registerParkingMocks(ctx)` takes a `ParkingMockContext` (`on`, `fail`, `paginate`, `uuid`,
  `rand`, `societyId`, `actor`, `log`, …) (`parkingData.ts:22-40, 163`; wired in at `mockApi.ts:656-673`).
- Seed: module-level arrays built with a seeded LCG (`mockApi.ts:19-20`), e.g. `complaints` (`:246`); parking has
  per-society stores (`parkingData.ts:612-943`). A simulated guard generates gate events (`parkingData.ts:587-611`).
- **No per-test scenario mechanism.** State is module-global and resets only on page reload (`README.md:24`).

### 4.3 Contract tests
**None exist.** There's nothing in this repo to "match the existing pattern" to. The plan needs to define one
(suggestion in §8).

### 4.4 Routing and nav
- Routes: flat list inside `<Route element={<Layout/>}>` (`App.tsx:37-63`). Signed-out users get `LoginPage` for every path (`:33`).
- Nav: `NAV` array (`Layout.tsx:10-22`) plus a collapsible `PARKING_NAV` group (`:25-38`, open state in localStorage
  `:39, 61-68`). Badges are computed from dashboard / overview queries (`:58-59, 93, 111`).
- Tabs are kept in the URL with `useUrlTab` (`parkingApi.ts:61-72`); detail drawers are driven by search params (`ComplaintsPage.tsx:52`).

### 4.5 Permissions
- Roles: `'SUPER_ADMIN' | 'SOCIETY_ADMIN' | 'RESIDENT' | 'GUARD'` (`types.ts:24`).
- The only check is `isAdmin()` at sign-in and session restore (`AuthContext.tsx:21-23, 49, 67-70`). There is no
  route or action gating, and every signed-in admin sees everything.
- One inline role-string comparison exists, for a display label only (`Layout.tsx:127`).
- The backend has fine-grained `Permission`s, but `/users/me` doesn't return them (`docs/PARKING_MISSING_BACKEND_APIS.md`, row M12).
  A client-side `permissions.ts` can therefore only map **role → capability**. A "permission-denied" test needs a
  role that lacks a capability, and today both admin roles have all of them.

### 4.6 Shared UI (`src/components/ui.tsx`)
| Need | Exists? |
| --- | --- |
| DataTable | ✓ `DataTable` `:135`, `PagedTable` (loading/error/empty/paging) `:170` |
| Pagination | ✓ `:155` (server `Page<T>`) |
| Empty / error / loading | ✓ `EmptyState` `:81`, `ErrorState` `:90`, `Spinner` `:78` |
| Status badge | ✓ `StatusBadge` + tone map `:22-34` |
| Confirm dialog | ✓ `useConfirm()` (promise-based) `:269-285` |
| Drawer / Modal | ✓ `Drawer` `:235`, `Modal` `:213` |
| Tabs, search | ✓ `Tabs` `:103`, `SearchInput` (debounced) `:117` |
| Toasts | ✓ `ToastProvider`/`useToast` `:288-310` |
| Filter bar | ✗ filters are ad-hoc `Select`s in each page |
| Date-range picker | ✗ parking uses raw `<input type=date>` + `startOfDayIso`/`endOfDayIso` (`parkingApi.ts:217-223`) |
| Alert banner (for SOS) | ✗ only the CSS `.demo-banner` (`Layout.tsx:139`) |
| Forms | No react-hook-form, no zod. Controlled `useState` + `Field`/`Input`/`Select`/`Textarea` (`:187-207`) + server field errors via `fieldErrors(e)` (`:210`) |

### 4.7 CSV (`src/api/parkingApi.ts`, not `utils/csv.ts`)
- `downloadCsv(filename, header: string[], rows: Cell[][])`. It writes a UTF-8 BOM, neutralises formula injection
  (`=+-@`), and quotes per RFC 4180 (`parkingApi.ts:235-251`).
- `fetchAllPages(path, filters, maxPages = 20, size = 100)` returns `{ rows, total, truncated }`, capped at 2,000 rows (`:85-95`).
- Filename convention in use: `<area>-<what>-<YYYY-MM-DD>.csv` or `…-<from>-to-<to>.csv` (`ParkingPaymentsPage.tsx:39`, `ParkingReportsPage.tsx:76, 151, 232`).
- Callers export the **filtered full set** through `fetchAllPages` and report truncation (`ParkingPaymentsPage.tsx:38-39`).

### 4.8 Theme / tokens
CSS custom properties in `src/styles.css:1-27` (`--bg`, `--surface`, `--primary`, semantic `--good/--warning/--critical/--info/--neutral` + `-bg`, `--radius`, `--shadow`).
Dark mode comes from `prefers-color-scheme` (`:29-41`) or a forced `[data-theme]` (`:42-52`), toggled in `Layout.tsx:42-51`.

### 4.9 Money
`Money = { amount: string; currency: string }`, a decimal string from the server. The rule is *"format it, never add
or multiply it in the browser"* (`types.ts:181, 210`). The single formatter is `fmtMoney` (`parkingApi.ts:188-200`).
Paise integers appear only inside the mock (`parkingData.ts:115-116`).

---

## 5. Test infrastructure

There is none, so the "jsdom ×9" question can't be answered from this repo. For when it exists:

- Vitest creates one environment per test file by default (`isolate: true`), so 9 files means 9 jsdom instances.
  Setting `isolate: false` (Vitest 2/3; optionally `pool: 'threads'` + `fileParallelism: false`) reuses one.
- **Caveat specific to this repo:** the mock API keeps module-global state (`mockApi.ts:246` etc.; `parkingData.ts` stores).
  With `isolate: false`, mutations in one test file leak into the next, unless the mock layer gets a `reset()`
  that rebuilds the seed. That reset is a prerequisite for the runtime target, not an optional extra.

---

## 6. Large files — proposed splits (not executed)

Actual sizes: `parkingData.ts` 1,673 · `mockApi.ts` 702 · `styles.css` 455 · `types.ts` 373 · `ui.tsx` 310. Every page is under 400.

**`src/mock/parkingData.ts` (1,673).** It already has section markers.
- `parking/records.ts`: record interfaces + `Store` (`:44-105`)
- `parking/helpers.ts`: time / money / plate helpers and usage rules (`:106-162`)
- `parking/domain.ts`: lookups, slot state, pricing, payments, allocations, requests, sessions (`:175-586`)
- `parking/simulator.ts`: simulated guard (`:587-611`)
- `parking/seed/{greenwood,lakeview,palmGrove}.ts` (`:612-943`)
- `parking/routes/{settings,inventory,vehicles,allocations,requests,sessions,rates,payments,reports}.ts` (`:944-1673`, one per `// ----` block)
- `parking/index.ts`: `registerParkingMocks` composes them.

**`src/mock/mockApi.ts` (702).**
- `mock/core.ts`: `MockError`, rng/uuid, `paginate`, `matches`, the router (`on`/`find`/`required`) and `handleMock` (`:13-49, 336-356, 675-702`)
- `mock/seed/*.ts`: users, structure, residents, guards, staff, traffic, complaints, notices (`:51-285`)
- `mock/routes/<area>.ts`: one per `// <area>` block (`:357-653`)
- New features follow the `register<Feature>Mocks(ctx)` pattern.

**`src/api/types.ts` (373).** Split into `types/core.ts` (Page, refs, auth) + `types/<area>.ts`, re-exported from `types.ts` so no imports change.

`LandingPage.tsx` doesn't exist; there's no landing page.

---

## 7. Auth

The brief's premise is wrong:
- There is no `tokenStore.ts`. Token handling is `tokens` in `src/api/client.ts:29-40`.
- Both tokens are stored in **localStorage** under `safegate.accessToken` / `safegate.refreshToken` (`client.ts:9-10, 13-27`).
  If storage throws, the session falls back to memory only (`:25`).
- There is no comment documenting a sessionStorage, or any other, trade-off.
- Refresh: one shared in-flight refresh with rotation, retried once on 401 (`client.ts:66-85, 118-130`), which matches `backend: docs/api-contracts.md:41-52`.

localStorage survives restarts and is shared across tabs, so this is a *wider* exposure than the sessionStorage
trade-off the brief describes. You marked this out of scope, so I'm only reporting it. Suggest at least adding the
missing trade-off comment, as a separate approved change.

---

## 8. Conflicts with the plan — please decide before Phase 1

1. **No test, lint, MSW or Playwright tooling.** The gate and all of Phase 1 assume tooling that isn't here. Minimum
   new devDependencies: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`,
   `@testing-library/jest-dom`, a linter (`oxlint`, or `eslint` + `eslint-plugin-react-hooks`), and `@playwright/test`
   for e2e. **Needs your approval.** I suggest a new Phase 1a, "Tooling", ahead of hygiene.
2. **MSW vs the existing mock.** Adding MSW would duplicate the custom mock router that the app's demo mode depends on
   (`client.ts:95-99`). Recommendation: keep the existing router as the single mock layer, give it
   `reset()` + per-feature `register<X>Mocks(ctx)` modules (as parking does), and drive tests through it with
   `VITE_USE_MOCK`. Then "`src/mocks/handlers/<name>.ts`" becomes `src/mock/<name>.ts`.
3. **`src/features/<name>/` structure.** It fights the existing `pages/` + `api/` layout. Options: (a) new features
   only, under `src/features/` (two layouts coexist), or (b) keep the current layout with `src/api/<name>.ts` (hooks +
   keys) and `src/api/types/<name>.ts`. I recommend (b) for consistency, but it's your call.
4. **Query-key factory, contract tests, `permissions.ts`, `csv.ts`** don't exist. "Use the existing one" isn't
   possible; each would be introduced. Proposals:
   - keys: one `keys.ts` modelled on the society-scoped parking keys
   - contract test: a test per feature that runs every mock response through a runtime check against the TS types and
     the documented field list (no zod without approval, so a hand-written guard)
   - `permissions.ts`: role → capability
   - CSV: move `downloadCsv`/`fetchAllPages` to `src/utils/csv.ts` and re-export them from `parkingApi.ts`
5. **Phase 1 lint targets don't exist.** Similar patterns do exist and will likely be flagged once a hooks linter is
   on: setState in effects (`Layout.tsx:69-70`, `ui.tsx:119`) and `Date.now()` during render (`fmtElapsed`
   `parkingApi.ts:213-214`, `fmtRelative` `format.ts:18`). I'll report the real warning list once a linter runs.
6. **"Guard-in-office".** Guards are refused at sign-in (`AuthContext.tsx:67-70`). Changing that is an auth-flow
   change, which you put out of scope.
7. **SOS (Phase 2) vs proposed contract.** Acknowledge/resolve are guard actions and resolve's note is optional
   (`API_INTEGRATION.md:469-471`). Admins acting on alerts needs backend agreement: either admin may call these, or the
   admin monitor is read-only. A "new alert arrived" signal also needs either a client-side diff of `?active=true`
   polls (doable) or a `since` param. Polling at 10 s matches the contract (`:476`).
8. **Polls & events (Phase 3).** Close/cancel are creator/organizer-only and cancel has no reason (`:358, 379`).
   "Upcoming" doesn't apply to polls. Needs admin endpoints or role widening plus a `reason` field.
9. **Gate pass (Phase 4)** is the item-exit pass, not the visitor pass code. The proposed list has only
   `scope=CURRENT|PAST` (`:404, 436`). The required filters would be client-side over `fetchAllPages` (capped at
   2,000 rows) unless `from/to/flatId/status/purpose` are added.
10. **Amenities (Phase 5) and maintenance billing (Phase 6)** have no resident feature and no contract. They aren't
    "admin counterparts". They're new product features that need the backend, and ideally the Flutter team, to agree
    on the contract first. Building mock-first is possible, but the mock *becomes* the spec.
11. **Money as paise integers (Phase 6)** contradicts the existing contract (`Money` decimal string, "never compute in
    the browser", `types.ts:181`). Either billing uses `Money` like parking, or the backend agrees to minor units.
    "One shared currency formatter" already exists (`fmtMoney`).
12. **Commits.** Phase 0 produces this file only; I have not committed it.
