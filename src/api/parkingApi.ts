// Shared helpers for the vehicle & parking screens.
//
// Query keys are society-scoped: ['parking', societyId, resource, ...]. Switching society therefore never shows
// another society's rows (the existing usePaged keeps previous data across keys). Every parking mutation
// invalidates the whole 'parking' prefix through useAction({ invalidate: PARKING_INVALIDATE }).
import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { http } from './client';
import { ApiError } from './errors';
import { useAuth } from '../auth/AuthContext';
import { enumOptions } from '../components/ui';
import type {
  AllocationType, BillingUnit, Money, Page, ParkingConfig, ParkingRequest, ParkingRequestType, ParkingUsage, PaymentMethod, PermitType,
  RateAppliesTo, VehicleCategory, VehicleType,
} from './types';

type Filters = Record<string, string | number | boolean | undefined>;

export const PARKING = 'parking';
/** Pass to useAction's `invalidate` after any parking change (slots, allocations, sessions and reports all move together). */
export const PARKING_INVALIDATE = [PARKING];
/** Polling interval for live gate data (the backend has no push channel for the web admin). */
export const LIVE_REFRESH_MS = 30_000;

/** Society-scoped single query. */
export function useParkingQuery<T>(parts: unknown[], path: string, query?: Filters,
  opts: { enabled?: boolean; refetchInterval?: number; staleTime?: number } = {}) {
  const { societyId } = useAuth();
  return useQuery({
    queryKey: [PARKING, societyId, ...parts, query ?? null],
    queryFn: () => http.get<T>(path, query),
    enabled: opts.enabled ?? true,
    refetchInterval: opts.refetchInterval,
    staleTime: opts.staleTime,
  });
}

/** Same contract as usePaged (resets to page 0 when filters change) but keyed by society. */
export function useParkingPaged<T>(resource: string, path: string, filters: Filters = {}, size = 15, opts: { refetchInterval?: number; enabled?: boolean } = {}) {
  const { societyId } = useAuth();
  const [page, setPage] = useState(0);
  const signature = JSON.stringify([societyId, filters]);
  const [last, setLast] = useState(signature);
  if (signature !== last) {
    setLast(signature);
    setPage(0);
  }
  const query = useQuery({
    queryKey: [PARKING, societyId, resource, filters, page, size],
    queryFn: () => http.get<Page<T>>(path, { ...filters, page, size }),
    // Keep the previous page while the next one loads, but only within the same society.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === societyId ? prev : undefined),
    refetchInterval: opts.refetchInterval,
    enabled: opts.enabled ?? true,
  });
  return { query, setPage };
}

/** Tab kept in the URL (?tab=…) so views can be linked to and survive a reload. */
export function useUrlTab<T extends string>(values: readonly T[], fallback: T, name = 'tab'): [T, (v: T) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(name) as T | null;
  const value = raw && values.includes(raw) ? raw : fallback;
  const set = useCallback((v: T) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (v === fallback) next.delete(name);
    else next.set(name, v);
    return next;
  }, { replace: true }), [setParams, fallback, name]);
  return [value, set];
}

/** Society parking rules and switches (visitor / paid parking, currency, accepted methods). */
export const useParkingConfig = () => useParkingQuery<ParkingConfig>(['config'], '/parking/config', undefined, { staleTime: 60_000 });

/** Re-reads every parking query (used after a 409 so the screen shows the server's current state). */
export function useRefreshParking() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: [PARKING] }), [qc]);
}
export const isConflict = (e: unknown) => e instanceof ApiError && e.status === 409;

/** Reads every page of a list (for CSV export). Stops at maxPages and says so. */
export async function fetchAllPages<T>(path: string, filters: Filters, maxPages = 20, size = 100) {
  const rows: T[] = [];
  let total = 0;
  for (let page = 0; page < maxPages; page++) {
    const p = await http.get<Page<T>>(path, { ...filters, page, size });
    rows.push(...p.content);
    total = p.totalElements;
    if (p.last || p.content.length === 0) return { rows, total, truncated: false };
  }
  return { rows, total, truncated: rows.length < total };
}

// ---------- labels
export const VEHICLE_TYPES: VehicleType[] = ['CAR', 'BIKE', 'SCOOTER', 'OTHER'];
export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = { CAR: 'Car', BIKE: 'Motorbike', SCOOTER: 'Scooter', OTHER: 'Other' };
export const CATEGORIES: VehicleCategory[] = ['RESIDENT', 'VISITOR', 'PAID', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY'];
export const CATEGORY_LABELS: Record<VehicleCategory, string> = {
  RESIDENT: 'Resident', VISITOR: 'Visitor', PAID: 'Paid parking', SOCIETY: 'Society-owned', STAFF: 'Staff', SERVICE: 'Service', EMERGENCY: 'Emergency',
};
/** Categories an admin registers without a flat (society / common use). */
export const SOCIETY_CATEGORIES: VehicleCategory[] = ['SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY'];
export const USAGES: ParkingUsage[] = ['RESIDENT', 'VISITOR', 'PAID', 'COMMON', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY', 'RESERVED'];
export const USAGE_LABELS: Record<ParkingUsage, string> = {
  RESIDENT: 'Resident', VISITOR: 'Visitor', PAID: 'Paid', SOCIETY: 'Society vehicles', STAFF: 'Staff', SERVICE: 'Service',
  EMERGENCY: 'Emergency', COMMON: 'Common use', RESERVED: 'Society reserved',
};
export const ALLOCATION_TYPE_LABELS: Record<AllocationType, string> = {
  PERMANENT: 'Permanent', TEMPORARY: 'Temporary', VISITOR: 'Visitor', PAID: 'Paid', SOCIETY: 'Society',
};
export const PERMIT_TYPE_LABELS: Record<PermitType, string> = {
  RESIDENT: 'Resident', TEMPORARY: 'Temporary', VISITOR: 'Visitor', PAID_MONTHLY: 'Paid monthly', SOCIETY: 'Society',
  STAFF: 'Staff', SERVICE: 'Service', EMERGENCY: 'Emergency',
};
export const REQUEST_TYPE_LABELS: Record<ParkingRequestType, string> = {
  ADDITIONAL_SLOT: 'Additional slot', TEMPORARY_PERMIT: 'Temporary permit', VISITOR_SLOT: 'Visitor parking', PAID_PERMIT: 'Paid monthly permit',
};
export const BILLING_LABELS: Record<BillingUnit, string> = { HOURLY: 'Hourly', DAILY: 'Daily', MONTHLY: 'Monthly' };
export const BILLING_PER: Record<BillingUnit, string> = { HOURLY: 'hour', DAILY: 'day', MONTHLY: 'month' };
export const APPLIES_TO_LABELS: Record<RateAppliesTo, string> = { VISITOR: 'Visitors', RESIDENT: 'Residents', PUBLIC: 'Public (non-residents)', ALL: 'Everyone' };
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Cash', UPI_AT_GATE: 'UPI at gate', CARD_AT_GATE: 'Card (terminal)', UPI: 'UPI', BANK_TRANSFER: 'Bank transfer', ONLINE: 'Online', WAIVER: 'Waiver',
};
/** Methods the office may record by hand (backend PaymentMethod.MANUAL). ONLINE needs a provider; WAIVER is an adjustment. */
export const MANUAL_METHODS: PaymentMethod[] = ['CASH', 'UPI', 'BANK_TRANSFER', 'CARD_AT_GATE', 'UPI_AT_GATE'];

export const vehicleTypeOptions = () => enumOptions(VEHICLE_TYPES, VEHICLE_TYPE_LABELS);
export const categoryOptions = (values: VehicleCategory[] = CATEGORIES) => enumOptions(values, CATEGORY_LABELS);
export const usageOptions = (values: ParkingUsage[] = USAGES) => enumOptions(values, USAGE_LABELS);

// ---------- slot suitability (mirrors the backend rules so pickers only offer slots it would accept)
/** Usages that may serve an allocation type (ParkingAllocationService.usagesFor). */
export function usagesForAllocation(type: AllocationType, category?: VehicleCategory | null): ParkingUsage[] {
  switch (type) {
    case 'PERMANENT': case 'TEMPORARY': return ['RESIDENT', 'COMMON'];
    case 'VISITOR': return ['VISITOR', 'COMMON'];
    case 'PAID': return ['PAID', 'COMMON', 'RESIDENT'];
    case 'SOCIETY': return category && category !== 'RESIDENT' ? usagesForCategory(category) : ['SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY', 'RESERVED'];
  }
}
/** ParkingUsage.servingCategory. */
export function usagesForCategory(c: VehicleCategory): ParkingUsage[] {
  switch (c) {
    case 'RESIDENT': return ['RESIDENT', 'COMMON'];
    case 'VISITOR': return ['VISITOR', 'COMMON'];
    case 'PAID': return ['PAID', 'COMMON'];
    default: return [c, 'RESERVED'];
  }
}
/** Usages a request approval may allocate (ParkingRequestService.usagesFor). A visitor request with a rate is paid visitor parking. */
export function usagesForRequest(r: Pick<ParkingRequest, 'type' | 'rate'>): ParkingUsage[] {
  switch (r.type) {
    case 'ADDITIONAL_SLOT': case 'TEMPORARY_PERMIT': return ['RESIDENT', 'COMMON'];
    case 'PAID_PERMIT': return ['PAID', 'COMMON', 'RESIDENT'];
    case 'VISITOR_SLOT': return r.rate ? ['PAID', 'COMMON'] : ['VISITOR', 'COMMON'];
  }
}
/** Two-wheelers share two-wheeler slots (VehicleType.accepts). */
export const fitsSlot = (vehicle: VehicleType | null | undefined, slotAccepts: VehicleType[]) => !vehicle || slotAccepts.includes(vehicle);

// ---------- vehicle numbers (the server normalises to upper case without separators: MH12AB1234)
const INDIA_PLATE = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{4})$/;
const BHARAT_PLATE = /^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/;
/** Display form: MH12AB1234 → "MH 12 AB 1234". */
export function fmtPlate(n?: string | null) {
  if (!n) return '—';
  const m = INDIA_PLATE.exec(n) ?? BHARAT_PLATE.exec(n);
  return m ? m.slice(1).filter(Boolean).join(' ') : n;
}
export const normalizePlate = (s: string) => s.toUpperCase().replace(/[\s\-.]/g, '');
/** Same rules as the backend VehicleNumbers (UX only; the server validates again). */
export function plateError(raw: string, format: 'INDIA' | 'GENERIC' = 'INDIA') {
  const n = normalizePlate(raw);
  if (!n) return 'Enter the vehicle number';
  if (!/^[A-Z0-9]{4,13}$/.test(n)) return 'Use 4–13 letters and digits';
  if (format === 'INDIA' && !INDIA_PLATE.test(n) && !BHARAT_PLATE.test(n)) return 'Use the format MH 12 AB 1234 (or 22 BH 1234 AB)';
  return undefined;
}
export const makeModel = (v: { make: string | null; model: string | null }) => [v.make, v.model].filter(Boolean).join(' ') || null;
/** Lists show only the last digits of a visitor's mobile; the details drawer shows it in full. */
export const maskMobile = (m?: string | null) => (m ? `•••• ${m.slice(-4)}` : '—');

// ---------- formatting (display only — amounts always come from the server)
const moneyFormats = new Map<string, Intl.NumberFormat | null>();
export function fmtMoney(m?: Money | null) {
  if (!m) return '—';
  if (!moneyFormats.has(m.currency)) {
    try {
      moneyFormats.set(m.currency, new Intl.NumberFormat('en-IN', { style: 'currency', currency: m.currency, minimumFractionDigits: 2 }));
    } catch {
      moneyFormats.set(m.currency, null);
    }
  }
  const f = moneyFormats.get(m.currency);
  const n = Number(m.amount);
  return f && Number.isFinite(n) ? f.format(n) : `${m.amount} ${m.currency}`;
}
export const isZeroMoney = (m?: Money | null) => !m || Number(m.amount) === 0;

export function fmtMinutes(total?: number | null) {
  if (total == null || total < 0) return '—';
  const d = Math.floor(total / 1440);
  const h = Math.floor((total % 1440) / 60);
  const m = Math.round(total % 60);
  if (d) return `${d} d${h ? ` ${h} h` : ''}`;
  if (h) return `${h} h${m ? ` ${m} min` : ''}`;
  return `${m} min`;
}
/** Elapsed time between two instants (or until now) for display. */
export const fmtElapsed = (from?: string | null, to?: string | null) =>
  from ? fmtMinutes(Math.max(0, Math.round(((to ? Date.parse(to) : Date.now()) - Date.parse(from)) / 60000))) : '—';

/** Local date (YYYY-MM-DD) → ISO instant at local midnight. */
export const startOfDayIso = (localDate: string) => new Date(`${localDate}T00:00:00`).toISOString();
/** Local date → ISO instant at the next local midnight (exclusive end). */
export function endOfDayIso(localDate: string) {
  const d = new Date(`${localDate}T00:00:00`);
  d.setDate(d.getDate() + 1);
  return d.toISOString();
}
/** ISO instant → value for <input type="datetime-local">. */
export function toLocalInput(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const fromLocalInput = (s: string) => (s ? new Date(s).toISOString() : undefined);

// ---------- CSV export (from data the API already returned for this admin and society)
type Cell = string | number | boolean | null | undefined;
export function downloadCsv(filename: string, header: string[], rows: Cell[][]) {
  const cell = (v: Cell) => {
    let s = v == null ? '' : String(v);
    // Neutralise spreadsheet formulas in text cells.
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
