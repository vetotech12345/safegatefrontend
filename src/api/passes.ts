// Data access for the gate-pass and kid-exit-pass logs (read-only). Keys come from queryKeys.passes.
//
// The proposed contract lists passes only by scope (CURRENT|PAST) with page/size: no date, flat, status or purpose
// filters. The log therefore reads every page of both scopes (fetchAllPages, up to 2 000 rows each), then filters and
// pages in the browser. When the backend adds the filters (docs/ADMIN_MISSING_BACKEND_APIS.md, G1/K1), move
// `filterGatePasses` / `filterKidPasses` into the query parameters.
import { useQueries, type QueryKey } from '@tanstack/react-query';
import { queryKeys } from './keys';
import {
  PASS_SCOPES, type GatePass, type GatePassPurpose, type GatePassStatus, type KidExitPass, type KidPassStatus, type PassScope,
} from './types/passes';
import { useAuth } from '../auth/AuthContext';
import { isoDate } from '../format';
import { fetchAllPages, type Cell } from '../utils/csv';

export const PURPOSE_LABELS: Record<GatePassPurpose, string> = {
  SHIFTING: 'Shifting', REPAIR: 'Repair', SALE: 'Sale', DONATION: 'Donation', OTHER: 'Other',
};
export const GATE_STATUS_LABELS: Record<GatePassStatus, string> = {
  ACTIVE: 'Active', EXITED: 'Let out', REJECTED: 'Stopped', CANCELLED: 'Cancelled', EXPIRED: 'Expired',
};
export const KID_STATUS_LABELS: Record<KidPassStatus, string> = {
  ACTIVE: 'Active', EXITED: 'Out', RETURNED: 'Returned', CANCELLED: 'Cancelled', EXPIRED: 'Expired',
};

/** '' means "any". Dates are local YYYY-MM-DD and match the pass's start (validFrom), both ends inclusive. */
export interface PassFilters { from: string; to: string; flatId: string; status: string; purpose: string }
export const NO_FILTERS: PassFilters = { from: '', to: '', flatId: '', status: '', purpose: '' };

function usePassLog<T>(path: string, key: (scope: PassScope) => QueryKey) {
  const results = useQueries({
    queries: PASS_SCOPES.map((scope) => ({ queryKey: key(scope), queryFn: () => fetchAllPages<T>(path, { scope }) })),
  });
  const ready = results.every((r) => r.data);
  return {
    // Current passes first (in the server's order), then past ones.
    rows: ready ? results.flatMap((r) => r.data?.rows ?? []) : undefined,
    isLoading: results.some((r) => r.isLoading),
    error: results.find((r) => r.error)?.error ?? null,
    truncated: results.some((r) => r.data?.truncated),
    refetch: () => { for (const r of results) void r.refetch(); },
  };
}

export function useGatePasses() {
  const { societyId } = useAuth();
  return usePassLog<GatePass>('/gate-passes', (scope) => queryKeys.passes.gate(societyId, scope));
}
export function useKidPasses() {
  const { societyId } = useAuth();
  return usePassLog<KidExitPass>('/kid-exit-passes', (scope) => queryKeys.passes.kid(societyId, scope));
}

const startsWithin = (validFrom: string, f: PassFilters) => {
  const day = isoDate(new Date(validFrom));
  return (!f.from || day >= f.from) && (!f.to || day <= f.to);
};

export const filterGatePasses = (rows: GatePass[], f: PassFilters) => rows.filter((p) => startsWithin(p.validFrom, f)
  && (!f.flatId || p.flat.id === f.flatId) && (!f.status || p.status === f.status) && (!f.purpose || p.purpose === f.purpose));

/** Kid passes have no type in the contract, so `purpose` is ignored. */
export const filterKidPasses = (rows: KidExitPass[], f: PassFilters) => rows.filter((p) => startsWithin(p.validFrom, f)
  && (!f.flatId || p.flat.id === f.flatId) && (!f.status || p.status === f.status));

// ---------------------------------------------------------------- CSV
/** Local "YYYY-MM-DD HH:mm" (sorts correctly and spreadsheets read it as a date). */
export function csvDateTime(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${isoDate(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export const itemsSummary = (p: GatePass) => p.items.map((i) => `${i.name} ×${i.quantity}`).join(', ');

export const GATE_PASS_CSV_HEADER = [
  'Code', 'Flat', 'Purpose', 'Items', 'Carrier', 'Carrier mobile', 'Vehicle', 'Valid from', 'Valid until', 'Status',
  'Checked at', 'Checked by', 'Gate', 'Rejection reason', 'Requested by', 'Requested at',
];
export const gatePassCsvRow = (p: GatePass): Cell[] => [
  p.code, p.flat.label, PURPOSE_LABELS[p.purpose], itemsSummary(p), p.carrier.name, p.carrier.mobile, p.vehicleNumber,
  csvDateTime(p.validFrom), csvDateTime(p.validUntil), GATE_STATUS_LABELS[p.status], csvDateTime(p.checkedAt), p.checkedBy,
  p.gate?.name, p.rejectionReason, p.createdBy.name, csvDateTime(p.createdAt),
];

export const KID_PASS_CSV_HEADER = [
  'Child', 'Flat', 'With', 'Note', 'Valid from', 'Valid until', 'Status', 'Left at', 'Exit gate', 'Exit recorded by',
  'Returned at', 'Return recorded by', 'Requested by', 'Requested at',
];
export const kidPassCsvRow = (p: KidExitPass): Cell[] => [
  p.child.name, p.flat.label, p.companion ?? 'Alone', p.note, csvDateTime(p.validFrom), csvDateTime(p.validUntil),
  KID_STATUS_LABELS[p.status], csvDateTime(p.exitAt), p.exitGate?.name, p.exitRecordedBy, csvDateTime(p.returnAt), p.returnRecordedBy,
  p.createdBy.name, csvDateTime(p.createdAt),
];
