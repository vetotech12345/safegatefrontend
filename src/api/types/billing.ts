// Maintenance billing. No backend or Flutter contract exists yet: this file and docs/contracts/billing.md are the
// proposal, and src/mock/billingData.ts implements it. Every amount is Money computed by the server.
import type { FlatRef, Money, UUID } from '../types';

export interface FixedCharge { name: string; amount: Money }

/** How a month's bill is computed for each flat: areaSqft × ratePerSqft + every fixed charge. */
export interface BillingConfig {
  ratePerSqft: Money;
  fixedCharges: FixedCharge[];
  /** Bills fall due on this day of their month (1–28). */
  dueDay: number;
  updatedAt: string;
}

/** PUT /billing/config. Amounts are decimal strings in the society's currency. */
export interface BillingConfigRequest {
  ratePerSqft: string;
  fixedCharges: { name: string; amount: string }[];
  dueDay: number;
}

export interface BillLine { label: string; amount: Money }

export const BILL_STATUSES = ['UNPAID', 'PARTIALLY_PAID', 'PAID'] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];
/** List filter: the statuses plus OVERDUE (something outstanding after the due date). */
export type BillFilter = BillStatus | 'OVERDUE';

export const PAYMENT_MODES = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export interface BillPayment {
  id: UUID;
  amount: Money;
  mode: PaymentMode;
  /** UPI / bank / cheque reference; null for cash. */
  reference: string | null;
  /** Local date the money was received. */
  paidOn: string;
  recordedBy: string;
  recordedAt: string;
}

export interface MaintenanceBill {
  id: UUID;
  /** e.g. MB-2026-11-A-1204 */
  number: string;
  /** "YYYY-MM" */
  month: string;
  flat: FlatRef;
  areaSqft: number;
  lines: BillLine[];
  total: Money;
  paid: Money;
  outstanding: Money;
  status: BillStatus;
  dueDate: string;
  /** Days past the due date while something is outstanding, else 0. */
  overdueDays: number;
  issuedAt: string;
  payments: BillPayment[];
}

/** POST /billing/bills/{id}/payments. Partial payments are allowed; more than the outstanding amount is not. */
export interface RecordPaymentRequest {
  amount: string;
  mode: PaymentMode;
  reference: string | null;
  paidOn: string;
}

export interface BillPreviewRow { flat: FlatRef; areaSqft: number; lines: BillLine[]; total: Money }

/** POST /billing/runs/preview: what generating `month` would create, without creating anything. */
export interface BillRunPreview {
  month: string;
  dueDate: string;
  /** Flats that would get a new bill. */
  toCreate: BillPreviewRow[];
  /** Flats that already have a bill for the month (left untouched). */
  alreadyBilled: number;
  /** Flats with no recorded area: they cannot be billed until it is set on the flat. */
  withoutArea: FlatRef[];
  /** Sum of the new bills. */
  total: Money;
}

/** POST /billing/runs: idempotent per month — only flats without a bill for the month get one. */
export interface BillRun { month: string; created: number; skipped: number; withoutArea: number; total: Money }

export const AGEING_BUCKETS = ['D1_30', 'D31_60', 'D61_90', 'D90_PLUS'] as const;
export type AgeingBucket = (typeof AGEING_BUCKETS)[number];

export interface DefaulterRow {
  flat: FlatRef;
  /** Overdue bills of the flat. */
  bills: number;
  oldestDueDate: string;
  maxOverdueDays: number;
  /** Outstanding per ageing bucket (by each bill's days past due). */
  ageing: Record<AgeingBucket, Money>;
  outstanding: Money;
}

export interface DefaultersReport {
  /** Local date the ageing is computed for. */
  asOf: string;
  buckets: { bucket: AgeingBucket; flats: number; amount: Money }[];
  /** Flats with anything overdue, largest outstanding first. */
  rows: DefaulterRow[];
  total: Money;
}
