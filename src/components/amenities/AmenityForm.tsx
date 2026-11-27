import { useState } from 'react';
import { WEEKDAY_LABELS, useSaveAmenity } from '../../api/amenities';
import { WEEKDAYS, type Amenity, type AmenityRequest, type Weekday } from '../../api/types/amenities';
import { slotsFor } from '../../utils/slots';
import { Button, Field, Input, Modal, Textarea, fieldErrors } from '../ui';

interface FormState {
  name: string; description: string; capacity: string; openTime: string; closeTime: string; slotMinutes: string;
  closedWeekdays: Weekday[]; advanceBookingDays: string; chargeAmount: string;
}

const initial = (a: Amenity | null): FormState => ({
  name: a?.name ?? '', description: a?.description ?? '', capacity: String(a?.capacity ?? 10), openTime: a?.openTime ?? '09:00',
  closeTime: a?.closeTime ?? '21:00', slotMinutes: String(a?.slotMinutes ?? 60), closedWeekdays: a?.closedWeekdays ?? [],
  advanceBookingDays: String(a?.advanceBookingDays ?? 14), chargeAmount: a?.charge.amount ?? '0.00',
});

/** Whole numbers go to the server as numbers; anything else as NaN (sent as null) so the server reports the field. */
const whole = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : Number.NaN);

/** Create or edit an amenity, with a live preview of the booking slots its hours produce. */
export function AmenityFormModal({ amenity, onClose }: { amenity: Amenity | null; onClose: () => void }) {
  const save = useSaveAmenity();
  const [form, setForm] = useState<FormState>(() => initial(amenity));
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const err = fieldErrors(save.error);
  const slots = slotsFor(form.openTime, form.closeTime, whole(form.slotMinutes));

  const toggleDay = (d: Weekday) =>
    set('closedWeekdays', form.closedWeekdays.includes(d) ? form.closedWeekdays.filter((x) => x !== d) : [...form.closedWeekdays, d]);

  const submit = () => {
    const request: AmenityRequest = {
      name: form.name.trim(), description: form.description.trim() || null, capacity: whole(form.capacity), openTime: form.openTime,
      closeTime: form.closeTime, slotMinutes: whole(form.slotMinutes), closedWeekdays: WEEKDAYS.filter((d) => form.closedWeekdays.includes(d)),
      advanceBookingDays: whole(form.advanceBookingDays), chargeAmount: form.chargeAmount.trim(),
    };
    save.mutate({ id: amenity?.id ?? null, request }, { onSuccess: onClose });
  };

  return (
    <Modal title={amenity ? `Edit ${amenity.name}` : 'New amenity'} wide onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={save.isPending} onClick={submit}>{amenity ? 'Save changes' : 'Add amenity'}</Button>
    </>}>
      <div className="stack">
        <div className="form-grid">
          <Field label="Name" error={err.name}><Input value={form.name} maxLength={60} onChange={(e) => set('name', e.target.value)} aria-label="Name" /></Field>
          <Field label="Capacity (people per booking)" error={err.capacity}>
            <Input type="number" min={1} max={500} value={form.capacity} onChange={(e) => set('capacity', e.target.value)} aria-label="Capacity" />
          </Field>
          <Field label="Charge per slot (₹)" error={err.chargeAmount} hint="0 for free">
            <Input inputMode="decimal" value={form.chargeAmount} onChange={(e) => set('chargeAmount', e.target.value)} aria-label="Charge per slot" />
          </Field>
        </div>
        <Field label="Description (optional)" error={err.description}>
          <Textarea rows={2} maxLength={300} value={form.description} onChange={(e) => set('description', e.target.value)} aria-label="Description" />
        </Field>
        <div className="form-grid">
          <Field label="Opens at" error={err.openTime}><Input type="time" value={form.openTime} onChange={(e) => set('openTime', e.target.value)} aria-label="Opens at" /></Field>
          <Field label="Closes at" error={err.closeTime}><Input type="time" value={form.closeTime} onChange={(e) => set('closeTime', e.target.value)} aria-label="Closes at" /></Field>
          <Field label="Slot length (minutes)" error={err.slotMinutes}>
            <Input type="number" min={15} max={720} step={15} value={form.slotMinutes} onChange={(e) => set('slotMinutes', e.target.value)} aria-label="Slot length" />
          </Field>
          <Field label="Bookable up to (days ahead)" error={err.advanceBookingDays}>
            <Input type="number" min={1} max={180} value={form.advanceBookingDays} onChange={(e) => set('advanceBookingDays', e.target.value)} aria-label="Advance booking window" />
          </Field>
        </div>
        <fieldset className="checks">
          <legend className="field-label">Closed on</legend>
          {WEEKDAYS.map((d) => (
            <label key={d} className="check">
              <input type="checkbox" checked={form.closedWeekdays.includes(d)} onChange={() => toggleDay(d)} /> {WEEKDAY_LABELS[d]}
            </label>
          ))}
          {err.closedWeekdays && <span className="field-error">{err.closedWeekdays}</span>}
        </fieldset>
        <div>
          <div className="field-label">Booking slots ({slots.length})</div>
          {slots.length ? (
            <ul className="slot-chips" aria-label="Booking slots">{slots.map((s) => <li key={s.start}>{s.start}–{s.end}</li>)}</ul>
          ) : <p className="muted small">No slot fits these hours yet.</p>}
        </div>
      </div>
    </Modal>
  );
}
