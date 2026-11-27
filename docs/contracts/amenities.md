# Proposed contract — amenities and bookings

**Status: proposal by the admin dashboard, 2026-11-27.** Neither the backend nor the Flutter app has amenities yet.
The demo API (`src/mock/amenitiesData.ts`) implements this contract and `src/api/amenities.contract.test.ts` checks it.
Types: `src/api/types/amenities.ts`. Conventions are the backend's (`/api/v1`, `Page`, error body with field errors,
`Money` as a decimal string, society from the token or `X-Society-Id`).

The resident side (browse amenities, request a slot, cancel) is not specified here. It needs at least
`GET /amenities` (active only), `GET /amenities/{id}/availability?date=` and `POST /amenity-bookings`, and must apply
the same rules: slot on the amenity's grid, open weekday, not a blocked date, within `advanceBookingDays`,
`guests <= capacity`.

## Model

```json
{ "id": "…", "name": "Clubhouse hall", "description": "Air-conditioned hall" | null,
  "capacity": 80,                       // most people one booking may bring
  "openTime": "09:00", "closeTime": "21:00", "slotMinutes": 240,
  "closedWeekdays": ["MON"],            // MON … SUN
  "advanceBookingDays": 30,
  "charge": { "amount": "2000.00", "currency": "INR" },   // per slot, "0.00" = free
  "active": true,
  "blackouts": [ { "date": "2026-12-07", "reason": "Annual maintenance" } ],   // sorted by date
  "upcomingBookings": 1,                // APPROVED, date >= today
  "totalBookings": 4,                   // any status, ever
  "createdAt": "…", "updatedAt": "…" }
```

**Slots** start at `openTime` and step by `slotMinutes` while a whole slot still ends by `closeTime`
(09:00–21:00 in 240-minute slots → 09:00–13:00, 13:00–17:00, 17:00–21:00). Times are local to the society.

**A slot is exclusive:** at most one `APPROVED` booking per amenity, date and start time. Several `PENDING` requests
may ask for the same slot; approving one makes the others unapprovable.

```json
{ "id": "…", "amenity": { "id", "name" }, "flat": { FlatRef }, "bookedBy": { "name", "mobile" },
  "date": "2026-11-30", "startTime": "17:00", "endTime": "21:00", "guests": 25, "purpose": "Kitty party" | null,
  "charge": { "amount": "2000.00", "currency": "INR" },
  "status": "PENDING | APPROVED | REJECTED | CANCELLED",
  "requestedAt": "…", "decidedAt": "…" | null, "decidedBy": "Anita Desai" | null, "rejectionReason": "…" | null,
  "conflictsWith": "<id of the APPROVED booking holding this slot>" | null }   // only ever set on PENDING
```

## Admin endpoints

| Method | Path | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | `/amenities?includeInactive=` | — | `Amenity[]` sorted by name; inactive only with `includeInactive=true` | |
| GET | `/amenities/{id}` | — | `Amenity` | 404 |
| POST | `/amenities` | `AmenityRequest` | `Amenity` (active) | 400 field errors (all at once) |
| PUT | `/amenities/{id}` | `AmenityRequest` | `Amenity` | 400, 404. Existing bookings keep their times |
| PATCH | `/amenities/{id}/status` | `{ "active": boolean }` | `Amenity` | 400. Deactivating keeps approved bookings; residents can no longer request |
| DELETE | `/amenities/{id}` | — | 204 | **409 `AMENITY_HAS_BOOKINGS`** when it has any booking (deactivate instead) |
| POST | `/amenities/{id}/blackouts` | `{ "date": "YYYY-MM-DD", "reason": "2–100 chars" }` | `Amenity` | 400 (past date, reason), 409 `BLACKOUT_EXISTS`, **409 `BLACKOUT_HAS_BOOKINGS`** when approved bookings exist that day |
| DELETE | `/amenities/{id}/blackouts/{date}` | — | `Amenity` | 404 |
| GET | `/amenity-bookings?status=&amenityId=&page=&size=` | — | `Page<AmenityBooking>`; PENDING soonest slot first, otherwise latest slot first | |
| POST | `/amenity-bookings/{id}/approve` | — | `AmenityBooking` (APPROVED, `decidedBy` = caller) | 409 `BOOKING_DECIDED`, 409 `AMENITY_INACTIVE`, 409 `BLACKOUT_DATE`, **409 `SLOT_TAKEN`** |
| POST | `/amenity-bookings/{id}/reject` | `{ "reason": "1–200 chars" }` | `AmenityBooking` (REJECTED) | 400 `reason`, 409 `BOOKING_DECIDED` |

`AmenityRequest` validation (400 `VALIDATION_FAILED`, one field error per field):

| Field | Rule |
| --- | --- |
| `name` | 2–60 chars, unique in the society (case-insensitive) |
| `description` | optional, ≤ 300 chars |
| `capacity` | integer 1–500 |
| `openTime`, `closeTime` | `HH:mm`, close after open |
| `slotMinutes` | integer 15–720 in steps of 15, and no longer than the opening hours |
| `closedWeekdays` | subset of `MON … SUN`, at least one day open |
| `advanceBookingDays` | integer 1–180 |
| `chargeAmount` | decimal string, 0–100000, at most 2 decimals; currency is the society's |

Approve must check `SLOT_TAKEN` inside the same transaction that writes the approval (e.g. a unique index on
`(amenity_id, date, start_time) WHERE status = 'APPROVED'`), so two admins approving at once cannot double-book.
Audit entries: `AMENITY_CREATED`, `AMENITY_UPDATED`, `AMENITY_ACTIVATED`, `AMENITY_DEACTIVATED`, `AMENITY_DELETED`,
`AMENITY_BLACKOUT_ADDED`, `AMENITY_BLACKOUT_REMOVED`, `AMENITY_BOOKING_APPROVED`, `AMENITY_BOOKING_REJECTED`.
Approve and reject should notify the flat's residents (reject with the reason).
