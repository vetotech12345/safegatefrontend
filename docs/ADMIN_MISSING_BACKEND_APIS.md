# Admin dashboard — backend APIs the new screens need

The admin screens added from Phase 2 onwards are built **mock-first** against the proposed contract in
[contracts/admin-proposed.md](contracts/admin-proposed.md) (copied from the Flutter app). None of these endpoints exist
on the backend yet (`mygateappbackend` `origin/main` @ `1e4fb0e`, migrations V1–V9). This file lists, per screen, what
the backend must provide for the dashboard to switch from the demo API to the live one. Each row says whether it is
already in the Flutter proposal or an **admin addition** the proposal does not cover.

Conventions are the backend's existing ones (`docs/api-contracts.md` in the backend repo): base path `/api/v1`, `Page`
responses, error body `{ code, message, errors[{ field, message }] }`, society from the token or `X-Society-Id`.
Roles: `SOCIETY_ADMIN` and `SUPER_ADMIN` are "admin" below.

## SOS live monitor (`/sos`, Phase 2)

Mock: `src/mock/sosData.ts` · Types: `src/api/types/sos.ts` · Contract test: `src/api/sos.contract.test.ts`

| # | Endpoint | Method | Request | Response | Who | Status |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | `/emergency-alerts?active=true&page&size` | GET | query only; `size` up to 100 | `Page<EmergencyAlert>`, newest `raisedAt` first | resident (own flats), guard, **admin (whole society)** | In proposal for residents and guards; **admin access is an addition** |
| S2 | `/emergency-alerts/{id}/acknowledge` | POST | — | `EmergencyAlert` with `status: ACKNOWLEDGED`, `acknowledgedBy: { name, mobile }` = the caller, `acknowledgedAt` | guard, **admin** | Guard-only in proposal; **admin is an addition**. Only from `RAISED`, else `409 ALERT_ALREADY_ACKNOWLEDGED` (message names who took it); closed → `409 ALERT_CLOSED` |
| S3 | `/emergency-alerts/{id}/resolve` | POST | `{ "note": string }` — **required** for admins, 1–200 chars | `EmergencyAlert` with `status: RESOLVED`, `closedAt`, `closingNote` | guard, **admin** | Guard-only with optional note in proposal; **admin + required note are additions**. Empty / too long → `400 VALIDATION_FAILED` with a `note` field error; already closed → `409 ALERT_CLOSED` |
| S4 | `/emergency-alerts/{id}` | GET | — | `EmergencyAlert` | resident (own), guard, **admin** | In proposal; admin access is an addition. Not used by the screen yet |
| S5 | Audit entries `SOS_ACKNOWLEDGED`, `SOS_RESOLVED` (entity `EMERGENCY_ALERT`) | — | — | in `GET /audit-logs` | admin | Addition (the demo API writes them) |
| S6 | Push channel for the web admin (SSE `GET /emergency-alerts/stream`) | GET | — | event stream | admin | **Optional.** The screen polls `?active=true` every 10 s and detects new alerts by id, which the proposal already supports |

`EmergencyAlert` (unchanged from the proposal):

```json
{ "id": "…", "category": "MEDICAL|FIRE|SECURITY|LIFT_STUCK|ANIMAL|OTHER",
  "status": "RAISED|ACKNOWLEDGED|RESPONDING|RESOLVED|CANCELLED",
  "flat": { "id", "tower", "wing", "number", "label" },
  "raisedBy": { "name", "mobile" }, "raisedAt": "ISO-8601", "note": "string|null",
  "acknowledgedBy": { "name", "mobile" } | null, "acknowledgedAt": "ISO-8601|null",
  "closedAt": "ISO-8601|null", "closingNote": "string|null",
  "notifiedFamily": ["name"], "history": [ { "title", "at", "actor", "status", "description" } ] }
```

`flat` uses the backend's existing `FlatRef` shape (`id, tower, wing, number, label`); the Flutter proposal writes it
as `{ ... }` without fields.

## Polls & events moderation (`/polls-events`, Phase 3)

Mock: `src/mock/communityData.ts` · Types: `src/api/types/community.ts` · Contract test: `src/api/community.contract.test.ts`

The proposal marks both features "Residents only". The admin screen needs read access and two moderation actions.

| # | Endpoint | Method | Request | Response | Who | Status |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | `/polls?scope=OPEN\|CLOSED&page&size` | GET | query only; unknown scope → `400` | `Page<Poll>`; OPEN closing soonest first, CLOSED most recently closed first | resident, **admin** | In proposal; **admin access is an addition**. For admins `myOptionId` is always `null` |
| P2 | `/polls/{id}/close` | POST | — | `Poll` with `closedEarlyAt` set | creator, **admin** | Creator-only (403 for others) in proposal; **admin is an addition**. Already closed → `409 POLL_CLOSED` |
| P3 | `/polls/{id}` | GET | — | `Poll` | resident, **admin** | In proposal; not used by the screen yet |
| E1 | `/events?scope=UPCOMING\|PAST&page&size` | GET | query only; unknown scope → `400` | `Page<SocietyEvent>`; UPCOMING (not ended, cancelled included) soonest first, PAST most recent first | resident, **admin** | In proposal; **admin access is an addition**. For admins `myPeople` is always `null` |
| E2 | `/events/{id}/cancel` | POST | `{ "reason": string }` — **required**, 1–200 chars | `SocietyEvent` with `cancelled: true` | organizer, **admin** | Organizer-only without a body in proposal; **admin + required reason are additions**. Blank / too long → `400 VALIDATION_FAILED` on `reason`; already cancelled → `409 EVENT_CANCELLED`; ended → `409 EVENT_OVER`. The reason should go into the `EVENT` notification to everyone who RSVP'd |
| E3 | `SocietyEvent.cancelledAt`, `SocietyEvent.cancellationReason` | — | — | `string \| null` each, on every event response | — | **Addition** to the proposed event shape |
| E4 | Audit entries `POLL_CLOSED` (entity `POLL`), `EVENT_CANCELLED` (entity `EVENT`) | — | — | in `GET /audit-logs` | admin | Addition (the demo API writes them) |

Nice to have, not required: a combined `GET /community/items?state=…` or `from/to` filters would let the screen page on
the server. Today it reads every page of each scope it shows (up to 2 000 per scope) and merges polls and events in
the browser.

## Gate & kid pass log (`/passes`, Phase 4)

Mock: `src/mock/passesData.ts` · Types: `src/api/types/passes.ts` · Contract test: `src/api/passes.contract.test.ts`

The log is read-only. The proposal gives residents and guards these lists; the admin needs read access, and the filters
the screen offers are applied in the browser because the proposal has none.

| # | Endpoint | Method | Request | Response | Who | Status |
| --- | --- | --- | --- | --- | --- | --- |
| G1 | `/gate-passes?scope=CURRENT\|PAST&page&size` | GET | query only; unknown scope → `400` | `Page<GatePass>`; CURRENT = `ACTIVE` (valid now first), PAST = the rest, newest `validFrom` first | resident, guard, **admin** | In proposal; **admin access is an addition** |
| G2 | `/gate-passes/{id}` | GET | — | `GatePass` | resident, guard, **admin** | In proposal; not used by the screen yet |
| K1 | `/kid-exit-passes?scope=CURRENT\|PAST&page&size` | GET | query only | `Page<KidExitPass>`; CURRENT = `ACTIVE` + `EXITED` (children out first) | resident, guard, **admin** | In proposal; **admin access is an addition** |
| K2 | `/kid-exit-passes/{id}` | GET | — | `KidExitPass` | resident, guard, **admin** | In proposal; not used by the screen yet |
| F1 | Server-side filters on G1 and K1: `from`, `to` (local dates, on `validFrom`, inclusive), `flatId`, `status`, and `purpose` (gate passes) | GET | extra query params | unchanged | admin | **Recommended addition.** Today the screen reads every page of both scopes (up to 2 000 each), filters and pages in the browser, and exports the filtered set from there |
| F2 | `GatePass.checkedBy` type | — | — | `string \| null` (guard's name) | — | The proposal shows `null` only; the dashboard assumes a name, like `KidExitPass.exitRecordedBy` |

CSV export is built in the browser (`src/utils/csv.ts`); file names are `gate-passes-<from>-to-<to>.csv` /
`kid-exit-passes-<from>-to-<to>.csv` with a date range, else `…-<today>.csv`. A server export endpoint is not needed.

## Amenity booking admin (`/amenities`, Phase 5)

Mock: `src/mock/amenitiesData.ts` · Types: `src/api/types/amenities.ts` · Contract test: `src/api/amenities.contract.test.ts`

**Nothing exists yet on either side** (no backend module, no Flutter feature). The full proposal — model, slot rules,
validation and error codes — is in [contracts/amenities.md](contracts/amenities.md). Summary of what the admin
screen calls:

| # | Endpoint | Method | Who |
| --- | --- | --- | --- |
| A1 | `/amenities?includeInactive=true` | GET | admin |
| A2 | `/amenities` · `/amenities/{id}` | POST · PUT | admin |
| A3 | `/amenities/{id}/status` | PATCH | admin |
| A4 | `/amenities/{id}` | DELETE (409 `AMENITY_HAS_BOOKINGS` if ever booked) | admin |
| A5 | `/amenities/{id}/blackouts` · `/amenities/{id}/blackouts/{date}` | POST · DELETE | admin |
| A6 | `/amenity-bookings?status=&amenityId=&page=&size=` | GET (server-paged, with `conflictsWith`) | admin |
| A7 | `/amenity-bookings/{id}/approve` · `/reject` | POST (409 `SLOT_TAKEN` guard) | admin |
| A8 | Resident side: availability and booking requests | GET · POST | resident (needs a Flutter feature too) |

## Maintenance billing (`/billing`, Phase 6)

Mock: `src/mock/billingData.ts` · Types: `src/api/types/billing.ts` · Contract test: `src/api/billing.contract.test.ts`

**Nothing exists yet on either side.** The full proposal — money rules, bill formula, idempotency, ageing and
validation — is in [contracts/billing.md](contracts/billing.md). Summary:

| # | Endpoint | Method | Notes |
| --- | --- | --- | --- |
| B1 | `/billing/config` | GET · PUT | Rate per sq ft, fixed charges, due day |
| B2 | `/billing/runs/preview` | POST | Read-only preview of a month |
| B3 | `/billing/runs` | POST | **Idempotent per month**: unique `(society, flat, month)`, insert-if-absent |
| B4 | `/billing/bills?month=&status=&flatId=&q=&page=&size=` · `/billing/bills/{id}` | GET | `status=OVERDUE` filter, server paging |
| B5 | `/billing/bills/{id}/payments` | POST | Partial payments; no overpayment; reference unless cash |
| B6 | `/billing/defaulters` | GET | Ageing buckets per bill, totals computed by the server |
| B7 | `Flat.areaSqft` must be set for every flat to be billed | — | Flats without it are listed in the preview and skipped |
| B8 | Resident side: own bills, receipts, (later) online payment | GET · POST | Needs a Flutter feature too |
