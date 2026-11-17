import { useState } from 'react';
import { http } from '../../api/client';
import { useAction } from '../../api/hooks';
import { MANUAL_METHODS, PARKING_INVALIDATE, PAYMENT_METHOD_LABELS, VEHICLE_TYPES, VEHICLE_TYPE_LABELS, useParkingQuery } from '../../api/parkingApi';
import type { NumberFormat, ParkingSettings, ParkingSettingsRequest, PaymentMethod, VehicleType } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { fmtDateTime } from '../../format';
import { Button, ErrorState, Field, Input, Modal, Select, Spinner, Textarea, fieldErrors } from '../ui';
import { FormError } from './ParkingForms';

const BOOLEANS: [keyof ParkingSettingsRequest, string, string][] = [
  ['visitorParkingEnabled', 'Visitor parking', 'Residents can request parking for their visitors in the app'],
  ['visitorParkingAutoApprove', 'Auto-approve visitor parking', 'Approve visitor requests automatically when a suitable slot is free'],
  ['paidParkingEnabled', 'Paid parking', 'Hourly / daily / monthly charges with the rate plans below'],
  ['externalPaidParkingAllowed', 'Non-residents may pay to park', 'Public pay-and-park at the gate'],
  ['paymentRequiredBeforeExit', 'Payment required before exit', 'Guards collect outstanding charges before letting a vehicle out'],
  ['residentEntryRequiresPermit', 'Residents need a permit to enter', 'Off = approved resident vehicles may enter without a permit'],
  ['emergencyOverrideAllowed', 'Emergency override', 'Guards may admit an unauthorised emergency vehicle with a reason (audited)'],
];
const NUMBERS: [keyof ParkingSettingsRequest, string, number, number][] = [
  ['maxVisitorParkingHours', 'Max visitor parking (hours)', 1, 168], ['freeGraceMinutes', 'Free grace period (minutes)', 0, 240],
  ['maxVehiclesPerFlat', 'Max vehicles per flat', 1, 20], ['maxTemporaryPermitDays', 'Max temporary permit (days)', 1, 365],
];

/** Society parking settings (GET / PUT /societies/{id}/parking/settings — full replacement). */
export function ParkingSettingsModal({ onClose }: { onClose: () => void }) {
  const { societyId } = useAuth();
  const q = useParkingQuery<ParkingSettings>(['settings'], `/societies/${societyId}/parking/settings`, undefined, { enabled: !!societyId });
  return (
    <Modal title="Parking settings" wide onClose={onClose} footer={q.data ? undefined : <Button onClick={onClose}>Close</Button>}>
      {q.isLoading ? <Spinner /> : !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <SettingsForm settings={q.data} onClose={onClose} />}
    </Modal>
  );
}

function SettingsForm({ settings, onClose }: { settings: ParkingSettings; onClose: () => void }) {
  const { societyId } = useAuth();
  const { societyId: _ignored, onlinePaymentEnabled, capacity, updatedAt, ...initial } = settings;
  const [form, setForm] = useState<ParkingSettingsRequest>({ ...initial, rules: [...initial.rules] });
  const [rules, setRules] = useState(initial.rules.join('\n'));
  const set = <K extends keyof ParkingSettingsRequest>(k: K, v: ParkingSettingsRequest[K]) => setForm((f) => ({ ...f, [k]: v }));
  const toggleIn = <T,>(list: T[], v: T, on: boolean) => (on ? [...list, v] : list.filter((x) => x !== v));
  const save = useAction(() => http.put<ParkingSettings>(`/societies/${societyId}/parking/settings`, {
    ...form, currency: form.currency.trim().toUpperCase(), rules: rules.split('\n').map((r) => r.trim()).filter(Boolean).slice(0, 30),
  }), { invalidate: PARKING_INVALIDATE, success: 'Parking settings saved' });
  const err = fieldErrors(save.error);
  void _ignored;
  return (
    <>
      <p className="modal-intro muted">
        Capacity (from the slot inventory): {capacity.totalSlots} slots · {capacity.residentSlots} resident / common · {capacity.visitorSlots} visitor · {capacity.paidSlots} paid ·{' '}
        {capacity.reservedSlots} society / reserved · {capacity.outOfServiceSlots} out of service.{updatedAt ? ` Last saved ${fmtDateTime(updatedAt)}.` : ''}
      </p>
      <fieldset className="checks stacked">
        <legend className="field-label">Switches</legend>
        {BOOLEANS.map(([k, label, hint]) => (
          <label key={k} className="check">
            <input type="checkbox" checked={!!form[k]} onChange={(e) => set(k, e.target.checked as never)} />
            <span>{label}<span className="muted small"> — {hint}</span></span>
          </label>
        ))}
        <label className="check disabled"><input type="checkbox" checked={onlinePaymentEnabled} disabled /> <span>Online payments<span className="muted small"> — not available (no payment provider is configured)</span></span></label>
      </fieldset>
      <div className="form-grid top-gap">
        {NUMBERS.map(([k, label, min, max]) => (
          <Field key={k} label={label} error={err[k]}>
            <Input type="number" min={min} max={max} value={String(form[k])} onChange={(e) => set(k, (e.target.value === '' ? '' : Number(e.target.value)) as never)} />
          </Field>
        ))}
        <Field label="Vehicle number format" error={err.vehicleNumberFormat}>
          <Select value={form.vehicleNumberFormat} onChange={(e) => set('vehicleNumberFormat', e.target.value as NumberFormat)}
            options={[{ value: 'INDIA', label: 'Indian (MH 12 AB 1234, BH series)' }, { value: 'GENERIC', label: 'Any 4–13 letters and digits' }]} />
        </Field>
        <Field label="Currency" error={err.currency} hint="ISO code, e.g. INR"><Input maxLength={3} value={form.currency} onChange={(e) => set('currency', e.target.value.toUpperCase())} /></Field>
      </div>
      <fieldset className="checks">
        <legend className="field-label">Allowed vehicle types (none ticked = all)</legend>
        {VEHICLE_TYPES.map((t) => (
          <label key={t} className="check"><input type="checkbox" checked={form.allowedVehicleTypes.includes(t)}
            onChange={(e) => set('allowedVehicleTypes', toggleIn<VehicleType>(form.allowedVehicleTypes, t, e.target.checked))} />{VEHICLE_TYPE_LABELS[t]}</label>
        ))}
      </fieldset>
      <fieldset className="checks">
        <legend className="field-label">Payment methods the office and gate accept (none ticked = all)</legend>
        {MANUAL_METHODS.map((m) => (
          <label key={m} className="check"><input type="checkbox" checked={form.acceptedPaymentMethods.includes(m)}
            onChange={(e) => set('acceptedPaymentMethods', toggleIn<PaymentMethod>(form.acceptedPaymentMethods, m, e.target.checked))} />{PAYMENT_METHOD_LABELS[m]}</label>
        ))}
      </fieldset>
      {err.acceptedPaymentMethods && <span className="field-error">{err.acceptedPaymentMethods}</span>}
      <Field label="Parking rules shown to residents and guards (one per line)" error={err.rules}>
        <Textarea rows={4} value={rules} onChange={(e) => setRules(e.target.value)} />
      </Field>
      <FormError error={save.error} />
      <div className="form-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" loading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>Save settings</Button>
      </div>
    </>
  );
}
