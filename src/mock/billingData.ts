// In-browser maintenance billing API (VITE_USE_MOCK=true). No backend or Flutter contract exists yet, so this module
// and docs/contracts/billing.md ARE the proposal; src/api/billing.contract.test.ts pins it down.
// Every amount is held as integer paise and leaves as Money (decimal string). Not society-aware (Greenwood flats).
import type { FlatRef, Money, Page } from '../api/types';
import {
  AGEING_BUCKETS, PAYMENT_MODES, type AgeingBucket, type BillFilter, type BillLine, type BillingConfig, type BillPreviewRow,
  type BillRunPreview, type DefaultersReport, type MaintenanceBill, type PaymentMode,
} from '../api/types/billing';

type Q = Record<string, string | number | boolean | null | undefined>;
type FieldError = { field: string; message: string };
type Handler = (m: RegExpMatchArray, q: Q, body: unknown) => unknown;

export interface BillingMockContext {
  on: (method: string, pattern: string, handler: Handler) => void;
  fail: (status: number, code: string, message: string, errors?: FieldError[]) => never;
  paginate: <T>(items: T[], q: Q) => Page<T>;
  uuid: () => string;
  actor: () => string;
  log: (action: string, entityType: string, entityId: string | null, summary: string) => void;
  flats: () => { flat: FlatRef; areaSqft: number | null }[];
}

interface ConfigRec { ratePaise: number; fixed: { name: string; paise: number }[]; dueDay: number; updatedAt: string }
interface PayRec { id: string; paise: number; mode: PaymentMode; reference: string | null; paidOn: string; recordedBy: string; recordedAt: string }
interface BillRec {
  id: string; number: string; month: string; flat: FlatRef; areaSqft: number; lines: { label: string; paise: number }[];
  totalPaise: number; dueDate: string; issuedAt: string; payments: PayRec[];
}

const CURRENCY = 'INR';
const DECIMAL = /^\d{1,7}(\.\d{1,2})?$/;
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const money = (paise: number): Money => ({ amount: (paise / 100).toFixed(2), currency: CURRENCY });
/** Decimal string → integer paise without floating point ("12.5" → 1250). */
const toPaise = (s: string) => { const [rupees, paise = ''] = s.split('.'); return Number(rupees) * 100 + Number(paise.padEnd(2, '0')); };
const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthFromNow = (offset: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const dayNumber = (date: string) => { const [y, m, d] = date.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86_400_000; };
const field = (body: unknown, name: string): unknown => (typeof body === 'object' && body !== null ? Reflect.get(body, name) : undefined);
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const FILTERS: readonly BillFilter[] = ['UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERDUE'];
const isFilter = (s: string): s is BillFilter => FILTERS.some((f) => f === s);
const isMode = (v: unknown): v is PaymentMode => typeof v === 'string' && PAYMENT_MODES.some((m) => m === v);
const bucketOf = (days: number): AgeingBucket => (days <= 30 ? 'D1_30' : days <= 60 ? 'D31_60' : days <= 90 ? 'D61_90' : 'D90_PLUS');
const byLabel = (a: FlatRef, b: FlatRef) => a.label.localeCompare(b.label, undefined, { numeric: true });

export function registerBillingMocks(ctx: BillingMockContext) {
  const { on, fail, uuid } = ctx;
  const invalid = (errors: FieldError[]) => fail(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', errors);
  const today = () => localDate(new Date());

  let config: ConfigRec = {
    ratePaise: 350, fixed: [{ name: 'Sinking fund', paise: 50_000 }, { name: 'Water charges', paise: 30_000 }], dueDay: 10, updatedAt: '2026-04-01T06:00:00Z',
  };
  const bills: BillRec[] = [];
  /** Flats with an area; the others are reported, never billed. */
  const billable = () => ctx.flats().flatMap((f) => (f.areaSqft === null ? [] : [{ flat: f.flat, areaSqft: f.areaSqft }]));

  const linesFor = (areaSqft: number) => [
    { label: `Maintenance (${areaSqft} sq ft × ₹${(config.ratePaise / 100).toFixed(2)})`, paise: areaSqft * config.ratePaise },
    ...config.fixed.map((f) => ({ label: f.name, paise: f.paise })),
  ];
  const dueDateFor = (month: string) => `${month}-${pad(config.dueDay)}`;
  const toLines = (lines: { label: string; paise: number }[]): BillLine[] => lines.map((l) => ({ label: l.label, amount: money(l.paise) }));
  const paidOf = (b: BillRec) => b.payments.reduce((n, p) => n + p.paise, 0);
  const overdueDays = (b: BillRec) => (b.totalPaise > paidOf(b) ? Math.max(0, dayNumber(today()) - dayNumber(b.dueDate)) : 0);

  function toBill(b: BillRec): MaintenanceBill {
    const paid = paidOf(b);
    return {
      id: b.id, number: b.number, month: b.month, flat: b.flat, areaSqft: b.areaSqft, lines: toLines(b.lines), total: money(b.totalPaise),
      paid: money(paid), outstanding: money(b.totalPaise - paid), status: paid === 0 ? 'UNPAID' : paid < b.totalPaise ? 'PARTIALLY_PAID' : 'PAID',
      dueDate: b.dueDate, overdueDays: overdueDays(b), issuedAt: b.issuedAt,
      payments: b.payments.map((p) => ({ id: p.id, amount: money(p.paise), mode: p.mode, reference: p.reference, paidOn: p.paidOn, recordedBy: p.recordedBy, recordedAt: p.recordedAt })),
    };
  }
  function createBill(month: string, flat: FlatRef, areaSqft: number): BillRec {
    const lines = linesFor(areaSqft);
    return {
      id: uuid(), number: `MB-${month}-${flat.label}`, month, flat, areaSqft, lines, totalPaise: lines.reduce((n, l) => n + l.paise, 0),
      dueDate: dueDateFor(month), issuedAt: new Date(`${month}-01T06:00:00`).toISOString(), payments: [],
    };
  }

  // ---------------------------------------------------------------- seed: four past months, most paid
  const modes: PaymentMode[] = ['UPI', 'BANK_TRANSFER', 'CASH', 'CHEQUE'];
  billable().forEach(({ flat, areaSqft }, i) => {
    for (let offset = -4; offset <= -1; offset++) {
      const b = createBill(monthFromNow(offset), flat, areaSqft);
      const neverPays = i % 17 === 0;
      const behind = i % 11 === 0 && offset >= -2;
      const partial = i % 7 === 0 && offset === -1;
      if (!neverPays && !behind) {
        const mode = modes[(i + offset + 4) % modes.length];
        const paise = partial ? Math.floor(b.totalPaise / 200) * 100 : b.totalPaise;
        b.payments.push({
          id: uuid(), paise, mode, reference: mode === 'CASH' ? null : `REF${100000 + i * 10 + offset + 4}`, paidOn: `${b.month}-0${(i % 8) + 1}`,
          recordedBy: 'Anita Desai', recordedAt: new Date(`${b.month}-0${(i % 8) + 1}T12:00:00`).toISOString(),
        });
      }
      bills.push(b);
    }
  });

  // ---------------------------------------------------------------- validation
  const parseMonth = (body: unknown) => {
    const month = text(field(body, 'month'));
    if (!MONTH.test(month) || month < '2020-01' || month > monthFromNow(1)) invalid([{ field: 'month', message: 'Pick a month from Jan 2020 to next month' }]);
    return month;
  };
  function parseConfig(body: unknown): Omit<ConfigRec, 'updatedAt'> {
    const errors: FieldError[] = [];
    const rate = text(field(body, 'ratePerSqft'));
    if (!DECIMAL.test(rate) || toPaise(rate) > 100_000) errors.push({ field: 'ratePerSqft', message: 'Enter 0 to 1000 with up to 2 decimals' });
    const raw = field(body, 'fixedCharges');
    const list = Array.isArray(raw) ? raw : [];
    if (!Array.isArray(raw) || list.length > 10) errors.push({ field: 'fixedCharges', message: 'Add at most 10 fixed charges' });
    const fixed = list.map((c: unknown, i) => {
      const name = text(field(c, 'name'));
      const amount = text(field(c, 'amount'));
      if (name.length < 2 || name.length > 40) errors.push({ field: `fixedCharges[${i}].name`, message: 'Use 2–40 characters' });
      else if (list.slice(0, i).some((o: unknown) => text(field(o, 'name')).toLowerCase() === name.toLowerCase())) errors.push({ field: `fixedCharges[${i}].name`, message: 'Already listed' });
      if (!DECIMAL.test(amount) || toPaise(amount) > 10_000_000) errors.push({ field: `fixedCharges[${i}].amount`, message: 'Enter 0 to 100000 with up to 2 decimals' });
      return { name, paise: DECIMAL.test(amount) ? toPaise(amount) : 0 };
    });
    const dueDay = field(body, 'dueDay');
    if (typeof dueDay !== 'number' || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28) errors.push({ field: 'dueDay', message: 'Pick a day from 1 to 28' });
    if (errors.length) invalid(errors);
    return { ratePaise: toPaise(rate), fixed, dueDay: Number(dueDay) };
  }

  // ---------------------------------------------------------------- config
  const configOut = (): BillingConfig => ({
    ratePerSqft: money(config.ratePaise), fixedCharges: config.fixed.map((f) => ({ name: f.name, amount: money(f.paise) })), dueDay: config.dueDay, updatedAt: config.updatedAt,
  });
  on('GET', '/billing/config', () => configOut());
  on('PUT', '/billing/config', (_m, _q, body) => {
    config = { ...parseConfig(body), updatedAt: new Date().toISOString() };
    ctx.log('BILLING_CONFIG_UPDATED', 'BILLING_CONFIG', null, 'Updated the maintenance rates');
    return configOut();
  });

  // ---------------------------------------------------------------- bill runs (idempotent per month)
  const unbilled = (month: string) => {
    const billed = new Set(bills.filter((b) => b.month === month).map((b) => b.flat.id));
    const withoutArea = ctx.flats().filter((f) => f.areaSqft === null).map((f) => f.flat).sort(byLabel);
    return { todo: billable().filter((f) => !billed.has(f.flat.id)).sort((a, b) => byLabel(a.flat, b.flat)), already: billed.size, withoutArea };
  };
  on('POST', '/billing/runs/preview', (_m, _q, body): BillRunPreview => {
    const month = parseMonth(body);
    const { todo, already, withoutArea } = unbilled(month);
    const rows: BillPreviewRow[] = todo.map(({ flat, areaSqft }) => {
      const lines = linesFor(areaSqft);
      return { flat, areaSqft, lines: toLines(lines), total: money(lines.reduce((n, l) => n + l.paise, 0)) };
    });
    const total = todo.reduce((n, f) => n + linesFor(f.areaSqft).reduce((s, l) => s + l.paise, 0), 0);
    return { month, dueDate: dueDateFor(month), toCreate: rows, alreadyBilled: already, withoutArea, total: money(total) };
  });
  on('POST', '/billing/runs', (_m, _q, body) => {
    const month = parseMonth(body);
    const { todo, already, withoutArea } = unbilled(month);
    const created = todo.map(({ flat, areaSqft }) => createBill(month, flat, areaSqft));
    bills.push(...created);
    if (created.length) ctx.log('BILLS_GENERATED', 'BILL_RUN', null, `Generated ${created.length} maintenance bills for ${month}`);
    return { month, created: created.length, skipped: already, withoutArea: withoutArea.length, total: money(created.reduce((n, b) => n + b.totalPaise, 0)) };
  });

  // ---------------------------------------------------------------- bills & payments
  const find = (id: string) => bills.find((b) => b.id === id) ?? fail(404, 'NOT_FOUND', 'Bill not found.');
  const matchesStatus = (b: BillRec, status: BillFilter) => {
    const paid = paidOf(b);
    if (status === 'OVERDUE') return overdueDays(b) > 0;
    return status === (paid === 0 ? 'UNPAID' : paid < b.totalPaise ? 'PARTIALLY_PAID' : 'PAID');
  };
  on('GET', '/billing/bills', (_m, q) => {
    const term = text(q.q).toLowerCase();
    const status = text(q.status);
    const rows = bills.filter((b) => (!q.month || b.month === q.month) && (!q.flatId || b.flat.id === q.flatId)
      && (!status || (isFilter(status) && matchesStatus(b, status)))
      && (!term || b.flat.label.toLowerCase().includes(term) || b.number.toLowerCase().includes(term)));
    rows.sort((a, b) => b.month.localeCompare(a.month) || byLabel(a.flat, b.flat));
    return ctx.paginate(rows.map(toBill), q);
  });
  on('GET', '/billing/bills/{id}', (m) => toBill(find(m[1])));
  on('POST', '/billing/bills/{id}/payments', (m, _q, body) => {
    const b = find(m[1]);
    const outstanding = b.totalPaise - paidOf(b);
    if (outstanding <= 0) fail(409, 'BILL_PAID', `${b.number} is already fully paid.`);
    const errors: FieldError[] = [];
    const amount = text(field(body, 'amount'));
    const paise = DECIMAL.test(amount) ? toPaise(amount) : 0;
    if (paise <= 0) errors.push({ field: 'amount', message: 'Enter an amount above 0 with up to 2 decimals' });
    else if (paise > outstanding) errors.push({ field: 'amount', message: `At most ${money(outstanding).amount} is outstanding` });
    const mode = field(body, 'mode');
    if (!isMode(mode)) errors.push({ field: 'mode', message: 'Pick how it was paid' });
    const reference = text(field(body, 'reference')) || null;
    if (isMode(mode) && mode !== 'CASH' && (!reference || reference.length < 2 || reference.length > 60)) errors.push({ field: 'reference', message: 'Enter the transaction or cheque reference' });
    const paidOn = text(field(body, 'paidOn'));
    if (!DATE.test(paidOn) || paidOn > today()) errors.push({ field: 'paidOn', message: 'Pick today or an earlier date' });
    if (errors.length || !isMode(mode)) invalid(errors);
    b.payments.push({ id: uuid(), paise, mode: isMode(mode) ? mode : 'CASH', reference: mode === 'CASH' ? null : reference, paidOn, recordedBy: ctx.actor(), recordedAt: new Date().toISOString() });
    ctx.log('BILL_PAYMENT_RECORDED', 'MAINTENANCE_BILL', b.id, `Recorded ${money(paise).amount} against ${b.number}`);
    return toBill(b);
  });

  // ---------------------------------------------------------------- defaulters (ageing by each bill's days past due)
  on('GET', '/billing/defaulters', (): DefaultersReport => {
    const overdue = bills.filter((b) => overdueDays(b) > 0);
    const byFlat = new Map<string, BillRec[]>();
    for (const b of overdue) byFlat.set(b.flat.id, [...(byFlat.get(b.flat.id) ?? []), b]);
    const rows = [...byFlat.values()].map((list) => {
      const ageing: Record<AgeingBucket, number> = { D1_30: 0, D31_60: 0, D61_90: 0, D90_PLUS: 0 };
      for (const b of list) ageing[bucketOf(overdueDays(b))] += b.totalPaise - paidOf(b);
      const outstanding = list.reduce((n, b) => n + b.totalPaise - paidOf(b), 0);
      return { list, ageing, outstanding };
    }).sort((a, b) => b.outstanding - a.outstanding || byLabel(a.list[0].flat, b.list[0].flat));
    return {
      asOf: today(),
      buckets: AGEING_BUCKETS.map((bucket) => ({
        bucket, flats: rows.filter((r) => r.ageing[bucket] > 0).length, amount: money(rows.reduce((n, r) => n + r.ageing[bucket], 0)),
      })),
      rows: rows.map(({ list, ageing, outstanding }) => ({
        flat: list[0].flat, bills: list.length, oldestDueDate: list.map((b) => b.dueDate).sort()[0],
        maxOverdueDays: Math.max(...list.map(overdueDays)), outstanding: money(outstanding),
        ageing: { D1_30: money(ageing.D1_30), D31_60: money(ageing.D31_60), D61_90: money(ageing.D61_90), D90_PLUS: money(ageing.D90_PLUS) },
      })),
      total: money(rows.reduce((n, r) => n + r.outstanding, 0)),
    };
  });
}
