// Data access for maintenance billing. Keys come from queryKeys.billing; every change re-reads the whole 'billing'
// prefix (bills, preview and defaulters move together) through the app's useAction. Amounts are never computed here.
import { useQuery } from '@tanstack/react-query';
import { http } from './client';
import { useAction } from './hooks';
import { queryKeys } from './keys';
import { useScopedPaged } from './paged';
import type {
  AgeingBucket, BillFilter, BillingConfig, BillingConfigRequest, BillRun, BillRunPreview, BillStatus, DefaultersReport,
  MaintenanceBill, PaymentMode, RecordPaymentRequest,
} from './types/billing';
import { useAuth } from '../auth/AuthContext';
import { fmtMonth } from '../format';
import { fmtMoney } from '../utils/money';

const INVALIDATE = ['billing'];

export const BILL_STATUS_LABELS: Record<BillStatus, string> = { UNPAID: 'Unpaid', PARTIALLY_PAID: 'Partly paid', PAID: 'Paid' };
export const BILL_FILTER_LABELS: Record<BillFilter, string> = { ...BILL_STATUS_LABELS, OVERDUE: 'Overdue' };
export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = { CASH: 'Cash', UPI: 'UPI', BANK_TRANSFER: 'Bank transfer', CHEQUE: 'Cheque' };
export const BUCKET_LABELS: Record<AgeingBucket, string> = { D1_30: '1–30 days', D31_60: '31–60 days', D61_90: '61–90 days', D90_PLUS: 'Over 90 days' };

export function useBillingConfig() {
  const { societyId } = useAuth();
  return useQuery({ queryKey: queryKeys.billing.config(societyId), queryFn: () => http.get<BillingConfig>('/billing/config') });
}

export const useSaveBillingConfig = () => useAction(
  (request: BillingConfigRequest) => http.put<BillingConfig>('/billing/config', request),
  { invalidate: INVALIDATE, success: 'Maintenance rates saved' },
);

/** Server-paged bills. Empty filters mean "any". */
export function useBills(filters: { month: string; status: BillFilter | ''; q: string }) {
  const { societyId } = useAuth();
  return useScopedPaged<MaintenanceBill>(queryKeys.billing.bills(societyId), '/billing/bills', {
    month: filters.month || undefined, status: filters.status || undefined, q: filters.q || undefined,
  });
}

/** What generating `month` would create. A read (nothing is written), re-run after every billing change. */
export function useBillRunPreview(month: string) {
  const { societyId } = useAuth();
  return useQuery({
    queryKey: queryKeys.billing.preview(societyId, month),
    queryFn: () => http.post<BillRunPreview>('/billing/runs/preview', { month }),
    enabled: /^\d{4}-\d{2}$/.test(month),
  });
}

/** Idempotent per month: flats that already have a bill for it are skipped. */
export const useGenerateBills = () => useAction(
  (month: string) => http.post<BillRun>('/billing/runs', { month }),
  {
    invalidate: INVALIDATE,
    success: (r) => `Generated ${r.created} bill${r.created === 1 ? '' : 's'} for ${fmtMonth(r.month)}`
      + `${r.skipped ? ` (${r.skipped} already billed, left as they were)` : ''}`,
  },
);

/** Full or partial payment; the server refuses more than the outstanding amount. */
export const useRecordPayment = () => useAction(
  ({ bill, request }: { bill: MaintenanceBill; request: RecordPaymentRequest }) =>
    http.post<MaintenanceBill>(`/billing/bills/${bill.id}/payments`, request),
  { invalidate: INVALIDATE, success: (b) => `Payment recorded against ${b.number} · ${fmtMoney(b.outstanding)} outstanding` },
);

export function useDefaulters() {
  const { societyId } = useAuth();
  return useQuery({ queryKey: queryKeys.billing.defaulters(societyId), queryFn: () => http.get<DefaultersReport>('/billing/defaulters') });
}
