# Proposed contract — resident features the admin dashboard mirrors

Copied verbatim from the Flutter app's `docs/API_INTEGRATION.md` (repo `mygateappflutter`, `origin/main` @ `8267647`,
lines 10–51 and 344–476) on 2026-11-27, so this repo keeps the contract without access to the other repos.

**None of these endpoints exist on the backend yet** (checked against `mygateappbackend` `origin/main` @ `1e4fb0e`).
They are the Flutter team's proposal. Admin-side additions the dashboard needs are listed separately in
[../ADMIN_MISSING_BACKEND_APIS.md](../ADMIN_MISSING_BACKEND_APIS.md). If the backend ships something different,
update `src/api/types/*.ts` and the matching `src/mock/*Data.ts` to follow it.

---

## Conventions

| Topic | Expectation |
| --- | --- |
| Base URL | `API_BASE_URL` dart-define, e.g. `https://api.example.com` |
| Auth | `Authorization: Bearer <accessToken>` on every call except `/auth/*` |
| Format | JSON, `Content-Type: application/json` (multipart only where noted) |
| Dates | ISO-8601 with offset, e.g. `2026-11-03T10:15:00Z` |
| Enums | `UPPER_SNAKE_CASE` strings (`IN_PROGRESS`, `PRE_APPROVED`) |
| Ids | Strings |
| Scoping | The backend derives society, flats and gate from the JWT. Residents only see their own flats; guards only their society. The app never sends a role. |

### Pagination

List endpoints accept `page` (0-based) and `size`, and return a Spring Data `Page`:

```json
{ "content": [ ... ], "number": 0, "size": 20, "totalElements": 42, "totalPages": 3, "last": false }
```

### Errors

```json
{
  "code": "VISITOR_ALREADY_PROCESSED",
  "message": "This request has already been handled.",
  "errors": [ { "field": "mobile", "message": "Mobile number is invalid" } ]
}
```

`message` is shown to the user as-is, so it should be human-readable. Field errors are shown under
the matching form fields (`name`, `mobile`, `email`, `title`, `description`).

| Status | App behaviour |
| --- | --- |
| 400 / 422 | Validation message, field errors under inputs |
| 401 | Refresh the token once and retry; if refresh fails, sign out ("session expired") |
| 403 | "Access denied" with the backend message (inactive account, wrong flat, missing permission, off duty) |
| 404 | "Not found" |
| 409 | Conflict (already approved, exit already recorded...) — the screen refreshes |
| 5xx | Generic "something went wrong" with retry |
| Timeout / no connection | Offline message with retry; the user stays signed in |

---

## Polls

```json
{ "id": "poll_1", "question": "...", "options": [ { "id": "o1", "text": "Yes", "votes": 18 } ],
  "createdBy": { "id": "u_1", "name": "Meera Joshi" }, "createdAt": "...", "closesAt": "...",
  "closedEarlyAt": null, "myOptionId": "o1" }
```

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/polls?scope=OPEN\|CLOSED&page=&size=` | Open: closing soonest first. Closed: most recent first. `myOptionId` is the caller's vote |
| GET | `/api/v1/polls/{id}` | |
| POST | `/api/v1/polls` | `{ "question", "options": ["..."], "closesAt" }`: question 10–200 characters, 2–5 distinct options (≤ 80 each), closes 1 hour to 30 days ahead. Sends `POLL` to the society's residents |
| POST | `/api/v1/polls/{id}/vote` | `{ "optionId" }`. One vote per resident, can be changed while open; 409 when closed |
| POST | `/api/v1/polls/{id}/close` | Creator only (403), sets `closedEarlyAt` |

Residents only. The app shows results after the caller votes or once the poll is closed.

## Events

```json
{ "id": "evt_1", "title": "Diwali celebration", "description": "...", "category": "FESTIVAL",
  "venue": "Clubhouse lawn", "startsAt": "...", "endsAt": "...",
  "organizer": { "id": "u_1", "name": "Meera Joshi" }, "createdAt": "...",
  "cancelled": false, "goingCount": 46, "myPeople": 2 }
```

Categories: `FESTIVAL`, `MEETING`, `SPORTS`, `KIDS`, `WORKSHOP`, `OTHER`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/events?scope=UPCOMING\|PAST&page=&size=` | Upcoming (not ended) soonest first; past most recent first |
| GET | `/api/v1/events/{id}` | `myPeople` is the caller's head count, `null` when not going |
| POST | `/api/v1/events` | `{ "title", "description", "category", "venue", "startsAt", "endsAt" }`: title 5–80, venue 2–80, description ≤ 1000 characters; starts in the future (≤ 6 months), lasts ≤ 3 days. The organizer is marked as going (1). Sends `EVENT` to the society's residents |
| PUT | `/api/v1/events/{id}/rsvp` | `{ "people": 0-10 }`, 0 withdraws. 409 when cancelled or over |
| POST | `/api/v1/events/{id}/cancel` | Organizer only (403). Sends `EVENT` to everyone who RSVP'd |

Residents only.

## Gate passes

A resident's permission to take items out of the society (shifting, repair, sale, donation).
The person carrying the items shows a 6-digit code; security checks the items and lets them out
once, or stops them with a reason.

```json
{ "id": "gp_1", "code": "482913", "flat": { ... }, "purpose": "SHIFTING",
  "items": [ { "name": "Carton box", "quantity": 6 }, { "name": "Study table", "quantity": 1 } ],
  "carrier": { "name": "Raju (Shree Packers)", "mobile": "9890011223" }, "vehicleNumber": "MH12 KT 4410",
  "validFrom": "...", "validUntil": "...", "status": "ACTIVE",
  "createdBy": { "name": "Sanjay Kulkarni", "mobile": "98..." }, "createdAt": "...",
  "checkedAt": null, "checkedBy": null, "gate": null, "rejectionReason": null, "history": [ ... ] }
```

Purposes: `SHIFTING`, `REPAIR`, `SALE`, `DONATION`, `OTHER`. Statuses: `ACTIVE` → `EXITED` or
`REJECTED` (one use only); `ACTIVE` can also become `CANCELLED` (resident) or `EXPIRED` (window
ended unused, server job).

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/gate-passes?scope=CURRENT\|PAST&page=&size=` | both | `CURRENT` = `ACTIVE`, valid-now first. Residents: their flats. Guards: the society |
| GET | `/api/v1/gate-passes/{id}` | both | 403 for another flat's pass (resident) |
| GET | `/api/v1/gate-passes/verify?code=` | guard | `VISITOR_ENTRY`. The most recent pass with that code in any status (so the guard sees why an old code fails); 404 if none |
| POST | `/api/v1/gate-passes` | resident | `{ "flatId", "purpose", "items": [ { "name", "quantity" } ], "carrier": { "name", "mobile"? }, "vehicleNumber"?, "validFrom", "validUntil" }`. The server generates `code`, unique among `ACTIVE` passes |
| POST | `/api/v1/gate-passes/{id}/cancel` | resident | Only `ACTIVE` |
| POST | `/api/v1/gate-passes/{id}/allow-exit` | guard | Only `ACTIVE`, from 30 min before `validFrom` until `validUntil`; else 409 with a message the guard can act on |
| POST | `/api/v1/gate-passes/{id}/reject` | guard | `{ "reason" }` (required, ≤ 200 chars). Only `ACTIVE` |

Validation (`400` with `fieldErrors`): `items` 1–20 lines, names 2–60 characters, quantities
1–99; `carrierName` 2–60 characters; `carrierMobile` a valid Indian number; `vehicleNumber` a
valid plate; window at most 24 h, ending in the future, starting at most 7 days ahead.
Allow-exit and reject send `GATE_PASS_UPDATE` to the flat's residents (reject includes the reason).

## Kid exit passes

A parent's permission for a child of the flat (a family member with `minor: true`) to leave the
premises during a time window. Security records the exit and the return; both notify the flat.

```json
{ "id": "kxp_1", "flat": { ... }, "child": { "memberId": "fm_2", "name": "Kabir Mehta" },
  "validFrom": "...", "validUntil": "...", "status": "EXITED",
  "createdBy": { "name": "Aarav Mehta", "mobile": "9876543210" }, "createdAt": "...",
  "companion": "Driver Ramu", "note": "Tuition",
  "exitAt": "...", "exitGate": { "id": "gate_main", "name": "Main Gate" }, "exitRecordedBy": "Ramesh Yadav",
  "returnAt": null, "returnRecordedBy": null, "history": [ ... ] }
```

Statuses: `ACTIVE` → `EXITED` → `RETURNED`; `ACTIVE` can become `CANCELLED` (parent) or
`EXPIRED` (window ended unused, set by a server job). `companion: null` means the child goes alone.

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/kid-exit-passes?scope=CURRENT\|PAST&page=&size=` | both | `CURRENT` = `ACTIVE` + `EXITED`. Residents: their flats. Guards: the society. Current sorted overdue, out, valid now, later |
| GET | `/api/v1/kid-exit-passes/{id}` | both | 403 for another flat's pass (resident) |
| POST | `/api/v1/kid-exit-passes` | resident | `{ "flatId", "childMemberId", "validFrom", "validUntil", "companion"?, "note"? }` |
| POST | `/api/v1/kid-exit-passes/{id}/cancel` | resident | Only `ACTIVE` (409 once the child has left) |
| POST | `/api/v1/kid-exit-passes/{id}/exit` | guard | `VISITOR_ENTRY` permission. Only `ACTIVE` and from 15 min before `validFrom` until `validUntil`, else 409 with a message the guard can act on |
| POST | `/api/v1/kid-exit-passes/{id}/return` | guard | Only `EXITED` |

Validation (`400` with `fieldErrors`): `child` must be a minor member of the flat; `validUntil`
after `validFrom` and in the future, window at most 12 h; `validFrom` at most 7 days ahead;
`companion` / `note` at most 80 characters. Overlapping current passes for the same child → 409.
Exit and return send `KID_EXIT_UPDATE` to the flat's residents (with the gate, the time, the
companion and the expected return time).

## Emergency alerts (SOS)

```json
{ "id": "alr_1", "category": "MEDICAL", "status": "ACKNOWLEDGED", "flat": { ... },
  "raisedBy": { "name": "Aarav Mehta", "mobile": "9876543210" }, "raisedAt": "...",
  "note": "Mother feeling dizzy",
  "acknowledgedBy": { "name": "Ramesh Yadav", "mobile": "9876500001" }, "acknowledgedAt": "...",
  "closedAt": null, "closingNote": null,
  "notifiedFamily": ["Priya Mehta", "Lata Mehta"], "history": [ ... ] }
```

Categories: `MEDICAL`, `FIRE`, `SECURITY`, `LIFT_STUCK`, `ANIMAL`, `OTHER`.
Statuses: `RAISED` → `ACKNOWLEDGED` → `RESPONDING` → `RESOLVED`, or `CANCELLED` by the resident
while open. `active=true` means `RAISED`, `ACKNOWLEDGED` or `RESPONDING`.

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/emergency-alerts?active=&page=&size=` | both | Residents: their flats. Guards: the whole society. Newest first |
| GET | `/api/v1/emergency-alerts/{id}` | both | 403 for another flat's alert (resident) |
| POST | `/api/v1/emergency-alerts` | resident | `{ "category", "flatId", "note"? }` (note ≤ 200 chars), `Idempotency-Key` header. 409 if the flat already has an open alert. Sends `EMERGENCY_ALERT` to every guard of the society (all gates, on or off duty) and to the flat's other residents; family members with a phone number or app access are listed in `notifiedFamily` (see Family members) |
| POST | `/api/v1/emergency-alerts/{id}/acknowledge` | guard | Only from `RAISED`, else 409 (another guard took it). Sets `acknowledgedBy` |
| POST | `/api/v1/emergency-alerts/{id}/respond` | guard | "On the way". From `RAISED` it acknowledges first |
| POST | `/api/v1/emergency-alerts/{id}/resolve` | guard | `{ "note"? }` |
| POST | `/api/v1/emergency-alerts/{id}/cancel` | resident | `{ "reason"? }`. Tells guards to stand down |

Every status change sends `EMERGENCY_ALERT_UPDATE` to the flat's residents (cancel: to guards).
Neither type can be turned off in notification preferences. Without push the app polls
`?active=true` every 10 s on the guard dashboard, and the open alert every 5 s.
