# Proposed contract — maintenance billing

**Status: proposal by the admin dashboard, 2026-11-27.** Neither the backend nor the Flutter app has billing yet.
The demo API (`src/mock/billingData.ts`) implements this contract and `src/api/billing.contract.test.ts` checks it.
Types: `src/api/types/billing.ts`. Conventions are the backend's (`/api/v1`, `Page`, error body with field errors,
society from the token or `X-Society-Id`).

## Money

Every amount is `Money` — `{ "amount": "5875.00", "currency": "INR" }`, a decimal string with two decimals. The server
stores and computes in **integer paise** (no floating point) and is the only place amounts are added, split or aged;
the dashboard only formats them. Request amounts are decimal strings with at most two decimals (`"1250"`, `"1250.5"`).

## Rates and bills

```json
// GET/PUT /billing/config
{ "ratePerSqft": Money, "fixedCharges": [ { "name": "Sinking fund", "amount": Money } ], "dueDay": 10, "updatedAt": "…" }
```

A flat's bill for a month = `areaSqft × ratePerSqft` + each fixed charge, one line each, rounded per line to the
paisa. It is due on `dueDay` of the bill month. Flats with no recorded area cannot be billed (they are reported).
Bills keep the rates they were generated with; later rate changes only affect bills generated afterwards.

```json
// MaintenanceBill
{ "id", "number": "MB-2026-11-A-1204", "month": "2026-11", "flat": FlatRef, "areaSqft": 1450,
  "lines": [ { "label": "Maintenance (1450 sq ft × ₹3.50)", "amount": Money }, { "label": "Sinking fund", "amount": Money } ],
  "total": Money, "paid": Money, "outstanding": Money,
  "status": "UNPAID | PARTIALLY_PAID | PAID", "dueDate": "2026-11-10",
  "overdueDays": 17,            // days past dueDate while outstanding > 0, else 0
  "issuedAt": "…",
  "payments": [ { "id", "amount": Money, "mode": "CASH | UPI | BANK_TRANSFER | CHEQUE", "reference": "UTR…" | null,
                  "paidOn": "2026-11-05", "recordedBy": "Anita Desai", "recordedAt": "…" } ] }
```

Invariants (checked by the contract test): `sum(lines) = total`, `paid + outstanding = total`, `paid = sum(payments)`.

## Endpoints (admin)

| Method | Path | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | `/billing/config` | — | `BillingConfig` | |
| PUT | `/billing/config` | `{ ratePerSqft: "3.50", fixedCharges: [{ name, amount: "500" }], dueDay }` | `BillingConfig` | 400: `ratePerSqft` 0–1000; ≤ 10 charges, `fixedCharges[i].name` 2–40 unique, `fixedCharges[i].amount` 0–100000; `dueDay` 1–28 |
| POST | `/billing/runs/preview` | `{ month: "YYYY-MM" }` | `BillRunPreview { month, dueDate, toCreate: [{ flat, areaSqft, lines, total }], alreadyBilled, withoutArea: FlatRef[], total }` — **writes nothing** | 400 `month` (Jan 2020 … next month) |
| POST | `/billing/runs` | `{ month }` | `BillRun { month, created, skipped, withoutArea, total }` | 400 `month` |
| GET | `/billing/bills?month=&status=&flatId=&q=&page=&size=` | — | `Page<MaintenanceBill>`, newest month first, then flat | `status` = `UNPAID`, `PARTIALLY_PAID`, `PAID` or `OVERDUE` (outstanding after the due date); `q` matches flat label or bill number |
| GET | `/billing/bills/{id}` | — | `MaintenanceBill` | 404 |
| POST | `/billing/bills/{id}/payments` | `{ amount, mode, reference, paidOn }` | `MaintenanceBill` | 400: `amount` > 0 and ≤ outstanding (no overpayment), `mode`, `reference` required (2–60) unless CASH, `paidOn` not in the future; 409 `BILL_PAID` |
| GET | `/billing/defaulters` | — | `DefaultersReport` | |

**Generating is idempotent per month.** `(flat, month)` is unique: a run creates bills only for flats without one for
that month and reports the rest as `skipped`. Running a month twice, or two admins at once, never duplicates a bill.
The backend should enforce this with a unique index on `(society_id, flat_id, month)` and insert-if-absent, not only a
read-then-write check.

**Partial payments** are allowed; the status moves UNPAID → PARTIALLY_PAID → PAID. Refunds and write-offs are not
covered.

## Defaulters report

```json
{ "asOf": "2026-11-27",
  "buckets": [ { "bucket": "D1_30 | D31_60 | D61_90 | D90_PLUS", "flats": 12, "amount": Money } ],
  "rows": [ { "flat": FlatRef, "bills": 3, "oldestDueDate": "2026-08-10", "maxOverdueDays": 109,
              "ageing": { "D1_30": Money, "D31_60": Money, "D61_90": Money, "D90_PLUS": Money }, "outstanding": Money } ],
  "total": Money }
```

Each overdue bill's outstanding amount goes into the bucket for **its own** days past due (1–30, 31–60, 61–90, over
90), so one flat can appear in several buckets. Rows are flats with anything overdue, largest outstanding first.
Invariants: each row's buckets sum to its outstanding; each bucket equals the sum of that column; `total` = sum of rows.

The dashboard exports the report as CSV in the browser (`maintenance-defaulters-<asOf>.csv`, amounts as plain
decimals plus a currency column).

Audit entries: `BILLING_CONFIG_UPDATED`, `BILLS_GENERATED`, `BILL_PAYMENT_RECORDED`. The resident app will need at
least `GET /billing/bills/mine` and payment receipts; online payment needs a provider and is out of scope.
