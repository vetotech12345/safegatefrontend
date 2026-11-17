import { useState } from 'react';
import { http } from '../../api/client';
import { useAction } from '../../api/hooks';
import {
  APPLIES_TO_LABELS, BILLING_LABELS, BILLING_PER, PARKING_INVALIDATE, VEHICLE_TYPE_LABELS, fmtMoney, fromLocalInput, toLocalInput, useParkingConfig,
  useParkingQuery, vehicleTypeOptions,
} from '../../api/parkingApi';
import type { BillingUnit, ParkingArea, ParkingQuote, ParkingRatePlan, RateAppliesTo, VehicleType } from '../../api/types';
import { Button, Field, Input, Modal, Select, Textarea, enumOptions, fieldErrors } from '../ui';
import { FormError } from './ParkingForms';
import { QuoteView } from './PaymentWidgets';

const UNITS: BillingUnit[] = ['HOURLY', 'DAILY', 'MONTHLY'];
const APPLIES: RateAppliesTo[] = ['VISITOR', 'PUBLIC', 'RESIDENT', 'ALL'];
const AMOUNT = /^\d{1,10}(\.\d{1,2})?$/;
const amountText = (m?: { amount: string } | null) => (m ? m.amount : '');

/**
 * Create or edit a rate plan. Code, billing unit, vehicle type, audience, area and start date are fixed once created
 * (the backend's update request has no such fields); running sessions keep the pricing they started with.
 */
export function ParkingRateForm({ rate, onClose }: { rate?: ParkingRatePlan; onClose: () => void }) {
  const editing = !!rate;
  const config = useParkingConfig();
  const areas = useParkingQuery<ParkingArea[]>(['areas', 'all'], '/parking/areas', { includeInactive: true });
  const [form, setForm] = useState({
    code: rate?.code ?? '', name: rate?.name ?? '', description: rate?.description ?? '', billingUnit: rate?.billingUnit ?? 'HOURLY' as BillingUnit,
    vehicleType: (rate?.vehicleType ?? '') as VehicleType | '', appliesTo: rate?.appliesTo ?? 'VISITOR' as RateAppliesTo, areaId: rate?.area?.id ?? '',
    amount: amountText(rate?.amount), freeMinutes: String(rate?.freeMinutes ?? 0), gracePeriodMinutes: String(rate?.gracePeriodMinutes ?? 10),
    maxPerDay: amountText(rate?.maxPerDay), overstayHourlyRate: amountText(rate?.overstayHourlyRate), taxPercent: rate?.taxPercent ?? '', taxLabel: rate?.taxLabel ?? '',
    effectiveFrom: toLocalInput(rate?.effectiveFrom), effectiveUntil: toLocalInput(rate?.effectiveUntil),
  });
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const hourly = form.billingUnit === 'HOURLY';
  const check: Record<string, string | undefined> = {
    code: !editing && !/^[A-Za-z0-9-]{2,30}$/.test(form.code) ? '2–30 letters, digits or hyphens' : undefined,
    name: !form.name.trim() ? 'Give the rate a name' : undefined,
    amount: !AMOUNT.test(form.amount) ? 'Enter an amount such as 30 or 30.50' : undefined,
    freeMinutes: !/^\d+$/.test(form.freeMinutes) || Number(form.freeMinutes) > 10080 ? '0 to 10080 minutes' : undefined,
    gracePeriodMinutes: !/^\d+$/.test(form.gracePeriodMinutes) || Number(form.gracePeriodMinutes) > 240 ? '0 to 240 minutes' : undefined,
    maxPerDay: form.maxPerDay && (!hourly ? 'A daily cap applies to hourly rates only' : !AMOUNT.test(form.maxPerDay) ? 'Enter an amount' : undefined) || undefined,
    overstayHourlyRate: form.overstayHourlyRate && !AMOUNT.test(form.overstayHourlyRate) ? 'Enter an amount' : undefined,
    taxPercent: form.taxPercent && (!/^\d{1,3}(\.\d{1,2})?$/.test(form.taxPercent) || Number(form.taxPercent) > 100) ? '0 to 100' : undefined,
    effectiveUntil: form.effectiveUntil && form.effectiveFrom && form.effectiveUntil <= form.effectiveFrom ? 'Must be after the start' : undefined,
  };
  const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
  const save = useAction(() => editing
    ? http.patch<ParkingRatePlan>(`/parking/rates/${rate!.id}`, {
      name: form.name.trim(), description: form.description.trim(), amount: num(form.amount), freeMinutes: num(form.freeMinutes),
      gracePeriodMinutes: num(form.gracePeriodMinutes), maxPerDay: num(form.maxPerDay), clearMaxPerDay: rate!.maxPerDay && !form.maxPerDay ? true : undefined,
      overstayHourlyRate: num(form.overstayHourlyRate), taxPercent: num(form.taxPercent), taxLabel: form.taxLabel.trim(), effectiveUntil: fromLocalInput(form.effectiveUntil),
    })
    : http.post<ParkingRatePlan>('/parking/rates', {
      code: form.code.trim().toUpperCase(), name: form.name.trim(), description: form.description.trim() || undefined, areaId: form.areaId || undefined,
      vehicleType: form.vehicleType || undefined, appliesTo: form.appliesTo, billingUnit: form.billingUnit, amount: num(form.amount),
      freeMinutes: num(form.freeMinutes), gracePeriodMinutes: num(form.gracePeriodMinutes), maxPerDay: hourly ? num(form.maxPerDay) : undefined,
      overstayHourlyRate: num(form.overstayHourlyRate), taxPercent: num(form.taxPercent), taxLabel: form.taxLabel.trim() || undefined,
      effectiveFrom: fromLocalInput(form.effectiveFrom), effectiveUntil: fromLocalInput(form.effectiveUntil),
    }), { invalidate: PARKING_INVALIDATE, success: (r) => `${r.name} ${editing ? 'updated' : 'created'}` });
  const server = fieldErrors(save.error);
  const err = (k: string) => server[k] ?? (touched ? check[k] : undefined);
  const invalid = Object.values(check).some(Boolean);
  const currency = config.data?.currency ?? rate?.amount.currency ?? 'INR';

  return (
    <Modal title={editing ? `Edit rate · ${rate!.code}` : 'New rate plan'} wide onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={save.isPending} onClick={() => { setTouched(true); if (!invalid) save.mutate(undefined, { onSuccess: onClose }); }}>{editing ? 'Save rate' : 'Create rate'}</Button>
    </>}>
      {editing && <p className="modal-intro muted">Changes apply to new sessions and quotes. Vehicles already inside keep the price they entered with, and completed sessions are never repriced.</p>}
      <div className="form-grid">
        <Field label="Code" error={err('code')} hint={editing ? 'Fixed once created' : 'e.g. VIS-CAR-HR'}><Input value={form.code} disabled={editing} maxLength={30} onChange={(e) => set('code', e.target.value.toUpperCase())} /></Field>
        <Field label="Name" error={err('name')}><Input value={form.name} maxLength={80} placeholder="Visitor car · hourly" onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Rate plan" error={err('billingUnit')}><Select value={form.billingUnit} disabled={editing} onChange={(e) => set('billingUnit', e.target.value as BillingUnit)} options={enumOptions(UNITS, BILLING_LABELS)} /></Field>
        <Field label="Charged to" error={err('appliesTo')}><Select value={form.appliesTo} disabled={editing} onChange={(e) => set('appliesTo', e.target.value as RateAppliesTo)} options={enumOptions(APPLIES, APPLIES_TO_LABELS)} /></Field>
        <Field label="Vehicle type" error={err('vehicleType')}><Select value={form.vehicleType} disabled={editing} onChange={(e) => set('vehicleType', e.target.value as VehicleType)} placeholder="All vehicle types" options={vehicleTypeOptions()} /></Field>
        <Field label="Parking area" error={err('areaId')}><Select value={form.areaId} disabled={editing} onChange={(e) => set('areaId', e.target.value)} placeholder="Any area"
          options={(areas.data ?? []).map((a) => ({ value: a.id, label: `${a.name} (${a.code})` }))} /></Field>
        <Field label={`Base rate per ${BILLING_PER[form.billingUnit]} (${currency})`} error={err('amount')}><Input inputMode="decimal" value={form.amount} placeholder="30.00" onChange={(e) => set('amount', e.target.value.trim())} /></Field>
        <Field label="Currency" hint="Set in the society's parking settings"><Input value={currency} disabled /></Field>
        <Field label="Free minutes" error={err('freeMinutes')} hint="Not charged at the start of each stay"><Input inputMode="numeric" value={form.freeMinutes} onChange={(e) => set('freeMinutes', e.target.value.trim())} /></Field>
        <Field label="Grace period (minutes)" error={err('gracePeriodMinutes')} hint="Allowed past the end before overstay is charged"><Input inputMode="numeric" value={form.gracePeriodMinutes} onChange={(e) => set('gracePeriodMinutes', e.target.value.trim())} /></Field>
        <Field label={`Daily cap (${currency}, optional)`} error={err('maxPerDay')} hint={hourly ? 'Most an hourly stay costs per day' : 'Hourly rates only'}><Input inputMode="decimal" value={form.maxPerDay} disabled={!hourly} onChange={(e) => set('maxPerDay', e.target.value.trim())} /></Field>
        <Field label={`Overstay per hour (${currency}, optional)`} error={err('overstayHourlyRate')}><Input inputMode="decimal" value={form.overstayHourlyRate} onChange={(e) => set('overstayHourlyRate', e.target.value.trim())} /></Field>
        <Field label="Tax % (optional)" error={err('taxPercent')}><Input inputMode="decimal" value={form.taxPercent} placeholder="18" onChange={(e) => set('taxPercent', e.target.value.trim())} /></Field>
        <Field label="Tax label (optional)" error={err('taxLabel')}><Input maxLength={30} value={form.taxLabel} placeholder="GST 18%" onChange={(e) => set('taxLabel', e.target.value)} /></Field>
        <Field label="Effective from" error={err('effectiveFrom')} hint={editing ? 'Fixed once created' : 'Empty = now'}><Input type="datetime-local" value={form.effectiveFrom} disabled={editing} onChange={(e) => set('effectiveFrom', e.target.value)} /></Field>
        <Field label="Effective until (optional)" error={err('effectiveUntil')} hint={editing && rate!.effectiveUntil ? 'Can be moved, not removed' : 'Empty = no end date'}><Input type="datetime-local" value={form.effectiveUntil} min={form.effectiveFrom || undefined} onChange={(e) => set('effectiveUntil', e.target.value)} /></Field>
      </div>
      <Field label="Description (optional)" error={err('description')}><Textarea rows={2} maxLength={300} value={form.description} onChange={(e) => set('description', e.target.value)} /></Field>
      <FormError error={save.error} />
    </Modal>
  );
}

/** Asks the server what a stay would cost under this rate (POST /parking/quotes). Nothing is computed here. */
export function RatePreviewModal({ rate, onClose }: { rate: ParkingRatePlan; onClose: () => void }) {
  const [hours, setHours] = useState(rate.billingUnit === 'MONTHLY' ? '720' : rate.billingUnit === 'DAILY' ? '30' : '3');
  const [vehicleType, setVehicleType] = useState<VehicleType>(rate.vehicleType ?? 'CAR');
  const [quote, setQuote] = useState<ParkingQuote | null>(null);
  const valid = /^\d+(\.\d+)?$/.test(hours) && Number(hours) > 0 && Number(hours) <= 24 * 62;
  const preview = useAction(() => {
    const from = new Date();
    return http.post<ParkingQuote>('/parking/quotes', { rateId: rate.id, vehicleType, from: from.toISOString(), until: new Date(from.getTime() + Number(hours) * 3600_000).toISOString() });
  }, { invalidate: [] });
  return (
    <Modal title={`Price preview · ${rate.name}`} onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      <p className="modal-intro muted">{fmtMoney(rate.amount)} per {BILLING_PER[rate.billingUnit]}{rate.freeMinutes ? ` · first ${rate.freeMinutes} min free` : ''}{rate.maxPerDay ? ` · cap ${fmtMoney(rate.maxPerDay)} per day` : ''}{rate.taxLabel ? ` · ${rate.taxLabel}` : ''}</p>
      <div className="form-grid">
        <Field label="Stay length (hours)" error={hours && !valid ? 'Enter up to 1488 hours' : undefined}><Input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value.trim())} /></Field>
        <Field label="Vehicle type"><Select value={vehicleType} disabled={!!rate.vehicleType && rate.vehicleType !== 'BIKE' && rate.vehicleType !== 'SCOOTER'}
          onChange={(e) => setVehicleType(e.target.value as VehicleType)} options={vehicleTypeOptions()} /></Field>
      </div>
      <div className="row gap-xs top-gap">
        <Button variant="primary" icon="refresh" disabled={!valid} loading={preview.isPending} onClick={() => preview.mutate(undefined, { onSuccess: setQuote })}>Get server price</Button>
        <span className="muted small">{rate.vehicleType ? `For ${VEHICLE_TYPE_LABELS[rate.vehicleType].toLowerCase()}s` : 'Any vehicle type'}</span>
      </div>
      {quote && <QuoteView quote={quote} />}
      <FormError error={preview.error} />
    </Modal>
  );
}
