// Contract test for the billing API proposed in docs/contracts/billing.md, against the demo API
// (src/mock/billingData.ts) through the real HTTP client. Money checks are done in integer paise.
import { beforeEach, describe, expect, it } from 'vitest';
import { http } from './client';
import { ApiError } from './errors';
import type { Money, Page } from './types';
import {
  AGEING_BUCKETS, BILL_STATUSES, PAYMENT_MODES, type BillingConfig, type BillLine, type BillPayment, type BillPreviewRow, type BillRun,
  type BillRunPreview, type DefaulterRow, type DefaultersReport, type FixedCharge, type MaintenanceBill,
} from './types/billing';
import { isoDate, isoMonth } from '../format';
import { arrayOf, flatRefRule, nullable, object, pageRule, shapeProblems, type Rule } from '../test/contract';
import { signInAsAdmin } from '../test/render';

const moneyRule = object<Money>({ amount: 'string', currency: 'string' });
const lineRule = object<BillLine>({ label: 'string', amount: moneyRule });
const billRule = object<MaintenanceBill>({
  id: 'string', number: 'string', month: 'string', flat: flatRefRule, areaSqft: 'number', lines: arrayOf(lineRule), total: moneyRule,
  paid: moneyRule, outstanding: moneyRule, status: BILL_STATUSES, dueDate: 'string', overdueDays: 'number', issuedAt: 'instant',
  payments: arrayOf(object<BillPayment>({
    id: 'string', amount: moneyRule, mode: PAYMENT_MODES, reference: nullable('string'), paidOn: 'string', recordedBy: 'string', recordedAt: 'instant',
  })),
});
const configRule = object<BillingConfig>({
  ratePerSqft: moneyRule, fixedCharges: arrayOf(object<FixedCharge>({ name: 'string', amount: moneyRule })), dueDay: 'number', updatedAt: 'instant',
});
const ageingRule: Rule = { object: Object.fromEntries(AGEING_BUCKETS.map((b) => [b, moneyRule])) };
const reportRule = object<DefaultersReport>({
  asOf: 'string', total: moneyRule,
  buckets: arrayOf({ object: { bucket: AGEING_BUCKETS, flats: 'number', amount: moneyRule } }),
  rows: arrayOf(object<DefaulterRow>({
    flat: flatRefRule, bills: 'number', oldestDueDate: 'string', maxOverdueDays: 'number', ageing: ageingRule, outstanding: moneyRule,
  })),
});

/** Money → integer paise, from the string (no floating point). */
const paise = (m: Money) => { const [r, f = ''] = m.amount.split('.'); return Number(r) * 100 + Number(f.padEnd(2, '0')); };
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const thisMonth = isoMonth(new Date());
const lastMonth = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return isoMonth(d); })();
const bills = (q: Record<string, string | number> = {}) => http.get<Page<MaintenanceBill>>('/billing/bills', { size: 100, ...q });
async function apiError(p: Promise<unknown>): Promise<ApiError> {
  try { await p; } catch (e) { if (e instanceof ApiError) return e; throw e; }
  throw new Error('Expected the request to fail');
}

describe('Billing API contract (mock)', () => {
  beforeEach(signInAsAdmin);

  it('GET/PUT /billing/config: shape, every field validated at once, then saved', async () => {
    expect(shapeProblems(await http.get('/billing/config'), configRule)).toEqual([]);
    const e = await apiError(http.put('/billing/config', {
      ratePerSqft: '3.555', fixedCharges: [{ name: 'Water', amount: '10' }, { name: 'water', amount: 'x' }], dueDay: 31,
    }));
    expect(Object.keys(e.fieldErrors).sort()).toEqual(['dueDay', 'fixedCharges[1].amount', 'fixedCharges[1].name', 'ratePerSqft']);
    const saved = await http.put<BillingConfig>('/billing/config', { ratePerSqft: '3.5', fixedCharges: [{ name: 'Sinking fund', amount: '500' }, { name: 'Water charges', amount: '300' }], dueDay: 10 });
    expect(saved.ratePerSqft).toEqual({ amount: '3.50', currency: 'INR' });
  });

  it('preview is a read: shows every flat to bill with lines that add up, and creates nothing', async () => {
    const preview = await http.post<BillRunPreview>('/billing/runs/preview', { month: thisMonth });
    expect(shapeProblems(preview, object<BillRunPreview>({
      month: 'string', dueDate: 'string', toCreate: arrayOf(object<BillPreviewRow>({ flat: flatRefRule, areaSqft: 'number', lines: arrayOf(lineRule), total: moneyRule })),
      alreadyBilled: 'number', withoutArea: arrayOf(flatRefRule), total: moneyRule,
    }))).toEqual([]);
    expect([preview.toCreate.length, preview.alreadyBilled, preview.dueDate]).toEqual([168, 0, `${thisMonth}-10`]);
    for (const row of preview.toCreate) expect(sum(row.lines.map((l) => paise(l.amount)))).toBe(paise(row.total));
    expect(sum(preview.toCreate.map((r) => paise(r.total)))).toBe(paise(preview.total));
    expect((await bills({ month: thisMonth })).totalElements).toBe(0);
    expect((await apiError(http.post('/billing/runs/preview', { month: '2026-13' }))).fieldErrors.month).toBeTruthy();
  });

  it('POST /billing/runs is idempotent per month: a re-run creates nothing and duplicates nothing', async () => {
    const preview = await http.post<BillRunPreview>('/billing/runs/preview', { month: thisMonth });
    const first = await http.post<BillRun>('/billing/runs', { month: thisMonth });
    expect([first.created, first.skipped, first.withoutArea]).toEqual([168, 0, 0]);
    expect(first.total).toEqual(preview.total);
    const again = await http.post<BillRun>('/billing/runs', { month: thisMonth });
    expect([again.created, again.skipped, again.total.amount]).toEqual([0, 168, '0.00']);
    expect((await bills({ month: thisMonth })).totalElements).toBe(168);
    expect((await http.post<BillRunPreview>('/billing/runs/preview', { month: thisMonth })).toCreate).toEqual([]);
  });

  it('GET /billing/bills pages bills, newest month first, filtered by status, overdue and flat / number', async () => {
    const page = await bills({ month: lastMonth });
    expect(shapeProblems(page, pageRule(billRule))).toEqual([]);
    for (const b of page.content) expect(paise(b.total)).toBe(sum(b.lines.map((l) => paise(l.amount))));
    for (const b of page.content) expect(paise(b.paid) + paise(b.outstanding)).toBe(paise(b.total));

    const overdue = await bills({ status: 'OVERDUE' });
    expect(overdue.content.every((b) => b.overdueDays > 0 && paise(b.outstanding) > 0)).toBe(true);
    expect((await bills({ status: 'PAID' })).content.every((b) => paise(b.outstanding) === 0)).toBe(true);
    expect((await bills({ q: 'A-1204' })).content.every((b) => b.flat.label === 'A-1204')).toBe(true);
  });

  it('payments: partial, validated (amount, reference, date), full, then 409 BILL_PAID', async () => {
    const [bill] = (await bills({ month: lastMonth, status: 'UNPAID' })).content;
    const url = `/billing/bills/${bill.id}/payments`;
    const today = isoDate(new Date());

    const errors = (await apiError(http.post(url, { amount: '999999', mode: 'UPI', reference: '', paidOn: '2999-01-01' }))).fieldErrors;
    expect(Object.keys(errors).sort()).toEqual(['amount', 'paidOn', 'reference']);

    const part = await http.post<MaintenanceBill>(url, { amount: '1000', mode: 'UPI', reference: 'UTR123456', paidOn: today });
    expect(part.status).toBe('PARTIALLY_PAID');
    expect([paise(part.paid), paise(part.outstanding)]).toEqual([100_000, paise(bill.total) - 100_000]);

    const rest = await http.post<MaintenanceBill>(url, { amount: part.outstanding.amount, mode: 'CASH', reference: 'ignored', paidOn: today });
    expect([rest.status, rest.outstanding.amount, rest.overdueDays, rest.payments[1].reference]).toEqual(['PAID', '0.00', 0, null]);
    expect((await apiError(http.post(url, { amount: '1', mode: 'CASH', reference: null, paidOn: today }))).code).toBe('BILL_PAID');
  });

  it('GET /billing/defaulters ages each overdue bill into one bucket; buckets, rows and total agree', async () => {
    const report = await http.get<DefaultersReport>('/billing/defaulters');
    expect(shapeProblems(report, reportRule)).toEqual([]);
    expect(report.rows.length).toBeGreaterThan(0);
    for (const row of report.rows) expect(sum(AGEING_BUCKETS.map((b) => paise(row.ageing[b])))).toBe(paise(row.outstanding));
    for (const b of report.buckets) expect(paise(b.amount)).toBe(sum(report.rows.map((r) => paise(r.ageing[b.bucket]))));
    expect(paise(report.total)).toBe(sum(report.rows.map((r) => paise(r.outstanding))));
    const outstanding = report.rows.map((r) => paise(r.outstanding));
    expect(outstanding).toEqual([...outstanding].sort((a, b) => b - a));

    const overdue = await bills({ status: 'OVERDUE', size: 100, page: 0 });
    expect(paise(report.total)).toBeGreaterThanOrEqual(sum(overdue.content.map((b) => paise(b.outstanding))));
  });
});
