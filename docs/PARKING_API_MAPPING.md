# Vehicle & parking — screen ↔ API mapping

Every endpoint below was verified in the backend controllers (`C:\mygateappbackend\mygateapp-backend\src\main\java\
com\mygateapp\{vehicle,parking,parkingpayment,parkingreport}\controller`). Paths are relative to
`VITE_API_BASE_URL` (which already ends in `/api/v1`). All calls send `Authorization` and `X-Society-Id` through the
shared `http` client. The same paths are implemented by the demo-mode mock (`src/mock/parkingData.ts`).

Legend — **Integrated**: wired to the real endpoint, same code path in mock and real mode. Nothing in the parking
module is mock-only; features the backend lacks are not offered (see `PARKING_MISSING_BACKEND_APIS.md`).

## Parking overview — `/parking` (`ParkingDashboardPage`)

| UI | Endpoint | Status |
| --- | --- | --- |
| Slot totals, allocated / unallocated / occupied, vehicles, inside now, pending, entries / exits today, revenue today and this month | `GET /parking/reports/overview` | Integrated |
| Active paid sessions, overstays, area availability, recent entries and exits | `GET /guards/parking/dashboard` (admins allowed) | Integrated |
| Active visitor parking (count) | `GET /parking/sessions?scope=ACTIVE&category=VISITOR&size=1` (`totalElements`) | Integrated |
| Pending vehicle approvals | `GET /vehicles?status=PENDING&size=5` | Integrated |
| Pending parking requests | `GET /parking/requests?status=PENDING&size=5` | Integrated |
| Recent payments | `GET /parking/payments?size=5` | Integrated |
| Parking settings (modal) | `GET` / `PUT /societies/{societyId}/parking/settings` | Integrated |

## Vehicles — `/vehicles` (`VehiclesPage`, `VehicleDetailsDrawer`)

| UI | Endpoint | Status |
| --- | --- | --- |
| Table, search (number, make, model, owner), category, status, flat, active filters, sort | `GET /vehicles?q&category&status&flatId&active&page&size&sort` | Integrated |
| Details | `GET /vehicles/{id}` | Integrated |
| Add vehicle (any category; admin registrations are approved immediately) | `POST /vehicles` | Integrated |
| Edit / deactivate / reactivate | `PATCH /vehicles/{id}` | Integrated |
| Approve / reject (remarks required) / suspend (remarks required) | `POST /vehicles/{id}/approve · reject · suspend` | Integrated |
| Parking allocation of the vehicle | `GET /parking/allocations?vehicleId=` | Integrated |
| Entry / exit history | `GET /parking/sessions?vehicleId=&scope=HISTORY` | Integrated |
| Issue permit (society / staff / service / emergency vehicles) | `POST /parking/permits` | Integrated |

## Vehicle approvals — `/vehicles/approvals` (`VehicleApprovalsPage`)

| UI | Endpoint | Status |
| --- | --- | --- |
| Pending queue | `GET /vehicles?status=PENDING&sort=updatedAt,asc` | Integrated |
| Approve / reject with reason | `POST /vehicles/{id}/approve · reject` | Integrated |
| Decision history (latest decision per vehicle) | `GET /vehicles?status=APPROVED·REJECTED·SUSPENDED&sort=updatedAt,desc` | Integrated (full review history: missing API M4) |

## Parking areas — `/parking/areas` (`ParkingAreasPage`)

| UI | Endpoint | Status |
| --- | --- | --- |
| List with live counts | `GET /parking/areas?includeInactive=true` | Integrated |
| Add | `POST /parking/areas` | Integrated |
| Edit, activate / deactivate | `PATCH /parking/areas/{id}` (`status`) | Integrated |
| Slots of an area | link to `/parking/slots?area={id}` | Integrated |

## Parking slots — `/parking/slots` (`ParkingSlotsPage`, `ParkingSlotGrid`)

| UI | Endpoint | Status |
| --- | --- | --- |
| Layout grid and table of one area (whole area, ≤ 500), polled every 30 s | `GET /parking/slots?areaId=` | Integrated |
| Status, vehicle type, intended use and number filters | applied in the browser to the full area list (exact for one area) | Integrated (server status filter: missing API M5) |
| Slot details | `GET /parking/slots/{id}`, `GET /parking/allocations?slotId=` | Integrated |
| Add slot / bulk add | `POST /parking/slots`, `POST /parking/slots/bulk` | Integrated |
| Edit, reserve (`usage: RESERVED`), out of service / back in service | `PATCH /parking/slots/{id}` | Integrated |
| Allocate from a slot | `POST /parking/allocations` | Integrated |

## Allocations, requests and permits — `/parking/allocations` (`ParkingAllocationsPage`)

| UI | Endpoint | Status |
| --- | --- | --- |
| Requests tab (pending / approved / rejected / all, by type) | `GET /parking/requests?status&type` | Integrated |
| Approve with a chosen (or auto) slot | `GET /parking/availability?usage&vehicleType`, `GET /parking/slots?…`, `POST /parking/requests/{id}/approve {slotId?, remarks?}` | Integrated |
| Reject with reason | `POST /parking/requests/{id}/reject {remarks}` | Integrated |
| Allocations tab (active / suspended / expired / revoked) | `GET /parking/allocations?status&type&flatId` | Integrated |
| New allocation | `POST /parking/allocations` (409 `ALLOCATION_CONFLICT` shown inline) | Integrated |
| Reassign slot | `POST /parking/allocations/{id}/transfer` | Integrated |
| Extend, suspend / resume, cancel (revoke) | `PATCH /parking/allocations/{id}` | Integrated |
| Permits tab | `GET /parking/permits?status&type&q`, `POST /parking/permits`, `POST /parking/permits/{id}/revoke` | Integrated |

## Visitor parking — `/parking/visitors` (`VisitorParkingPage`)

| UI | Endpoint | Status |
| --- | --- | --- |
| Requests (pending / approved / rejected / all) | `GET /parking/visitor-requests?status` | Integrated |
| Approve with slot / reject with reason | `POST /parking/visitor-requests/{id}/approve · reject` | Integrated |
| Visitor parking slots (availability) | `GET /parking/availability?usage=VISITOR&vehicleType=` | Integrated |
| Active and overstaying visitor vehicles, history | `GET /parking/sessions?scope=ACTIVE·OVERSTAY·HISTORY&category=VISITOR` | Integrated |
| Linked visitor record | `visitor` block in the request (same visitor id as `/visitors`) | Integrated |

Residents create visitor parking requests in the Flutter app (`POST /parking/visitor-requests` is resident-only).

## Paid parking — `/parking/paid` (`PaidParkingPage`)

| UI | Endpoint | Status |
| --- | --- | --- |
| Active / overstay / all paid sessions | `GET /parking/sessions?paid=true&scope=` | Integrated |
| Current fee of an active session (server quote, valid 10 min) | `POST /parking/quotes {sessionId}` | Integrated |
| Outstanding payments | `GET /parking/payments?status=PENDING` | Integrated |
| Monthly paid permits | `GET /parking/permits?type=PAID_MONTHLY` | Integrated |
| Record office payment / waive | `POST /parking/payments/manual`, `POST /parking/payments/waivers` | Integrated |
| Cancel a wrong entry | `POST /parking/sessions/{id}/cancel {reason}` | Integrated |

## Parking rates — `/parking/rates` (`ParkingRatesPage`, `ParkingRateForm`)

| UI | Endpoint | Status |
| --- | --- | --- |
| Rate cards incl. inactive, filters | `GET /parking/rates?includeInactive=true&vehicleType&billingUnit&appliesTo` | Integrated |
| Add / edit / activate / deactivate | `POST /parking/rates`, `PATCH /parking/rates/{id}` | Integrated |
| Price preview | `POST /parking/quotes {rateId, vehicleType, from, until}` | Integrated |
| Currency | `GET /parking/config` (`currency`, read-only) | Integrated |

## Payments & receipts — `/parking/payments` (`ParkingPaymentsPage`)

| UI | Endpoint | Status |
| --- | --- | --- |
| List by status, purpose, date | `GET /parking/payments?status&purpose&from&to` | Integrated |
| Details with history and receipt | `GET /parking/payments/{id}` | Integrated |
| Receipt | `GET /parking/receipts/{id}`; print via the browser | Integrated |
| Record manual payment (cash, UPI, bank transfer, card) | `POST /parking/payments/manual` | Integrated |
| Confirm / mark failed / refund | `POST /parking/payments/{id}/confirm · fail · refund` | Integrated |
| Export CSV | client-side from `GET /parking/payments` pages (max 20 × 100 rows) | Integrated |

## Vehicle movements — `/parking/movements` (`VehicleMovementsPage`)

| UI | Endpoint | Status |
| --- | --- | --- |
| Inside now / today's entries / overstays / all | `GET /parking/sessions?scope&from&to&category&q` (`from`/`to` filter the entry time) | Integrated |
| Counters, latest entries and exits | `GET /guards/parking/dashboard` (polled every 30 s) | Integrated |
| Session timeline | `GET /parking/sessions/{id}` (`history`) | Integrated |
| Vehicle lookup (vehicle, flat, slot, permit) | `GET /parking/vehicles/search?q&by` | Integrated |
| Gate filter | `GET /gates` for the list; applied in the browser to one 100-row page of the current view, with a note when more stays exist | Partial (server gate filter: missing API M2) |
| Exit-time filter ("today's exits" as a list) | — | Missing API M2 (count and latest exits shown instead) |

## Parking reports — `/parking/reports` (`ParkingReportsPage`)

| UI | Endpoint | Status |
| --- | --- | --- |
| Overview | `GET /parking/reports/overview` | Integrated |
| Occupancy / area utilization (live) | `GET /parking/reports/occupancy` | Integrated |
| Vehicle entries: KPIs, by category, list (resident / visitor / paid via the category filter) | `GET /parking/reports/sessions?from&to&category&status&page&size` | Integrated |
| Daily / monthly entry chart | counted from `GET /parking/sessions?scope=HISTORY&from&to&category` (100 per page, up to 10 pages; a note says when it is capped) | Integrated (server daily series: missing API M10) |
| Revenue, outstanding | `GET /parking/reports/revenue?from&to` | Integrated |
| CSV export | client-side from the report JSON | Integrated |

## Guards & gates (existing page)

| Change | Why |
| --- | --- |
| `VEHICLE_ENTRY` permission added to the checkbox list and type | Backend V9 requires it for gate vehicle actions |

## Not used by the admin UI (guard / resident only)

`POST /parking/verifications`, `POST /parking/sessions`, `POST /parking/sessions/{id}/close`,
`POST /parking/sessions/{id}/payments` (guards); `POST /parking/requests`, `POST /parking/visitor-requests`,
`POST /parking/requests/{id}/cancel`, `POST /vehicles/{id}/submit`, `GET …/mine`, `GET /parking/summary` (residents).

## Error codes surfaced in the UI

`VEHICLE_ALREADY_REGISTERED`, `VEHICLE_LIMIT_REACHED`, `VEHICLE_NOT_PENDING`, `PARKING_AREA_TAKEN`,
`PARKING_SLOT_TAKEN`, `SLOT_NOT_SUITABLE`, `SLOT_OUT_OF_SERVICE`, `ALLOCATION_CONFLICT`, `ALLOCATION_NOT_ACTIVE`,
`REQUEST_ALREADY_DECIDED`, `PARKING_UNAVAILABLE`, `RATE_CODE_TAKEN`, `PAYMENT_AMOUNT_MISMATCH`,
`PAYMENT_INVALID_STATE`, `PAYMENT_METHOD_NOT_ACCEPTED`, `PARKING_FEATURE_DISABLED`, `ACCESS_DENIED`,
`SOCIETY_CONTEXT_REQUIRED`, `VALIDATION_FAILED` (field errors). The backend message is shown as is (toast or form);
`409` conflicts on slot actions also refresh the slot data so the screen shows the current state.
