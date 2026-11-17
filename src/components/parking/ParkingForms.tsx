import { useState, type ReactNode } from 'react';
import { ApiError } from '../../api/errors';
import { USAGE_LABELS, fitsSlot, useParkingQuery } from '../../api/parkingApi';
import type { Page, ParkingArea, ParkingSlot, ParkingUsage, VehicleType } from '../../api/types';
import { Button, Field, Modal, Select, Textarea, fieldErrors } from '../ui';

/** Inline message for errors that are not about one field (e.g. 409 ALLOCATION_CONFLICT). */
export function FormError({ error }: { error: unknown }) {
  if (!(error instanceof Error)) return null;
  if (error instanceof ApiError && Object.keys(error.fieldErrors).length) return null;
  return <div className="alert" role="alert">{error.message}</div>;
}

/** Asks for a reason / remarks before an action. The backend requires one for reject, suspend, refund, waive, cancel. */
export function ReasonModal({ title, intro, label = 'Reason', placeholder, confirm, danger, optional, field = 'reason', loading, error, onConfirm, onClose }: {
  title: string; intro?: ReactNode; label?: string; placeholder?: string; confirm: string; danger?: boolean; optional?: boolean;
  /** Name of the request field, for server field errors ("reason" or "remarks"). */ field?: string;
  loading?: boolean; error?: unknown; onConfirm: (text: string) => void; onClose: () => void;
}) {
  const [text, setText] = useState('');
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant={danger ? 'danger' : 'primary'} loading={loading} disabled={!optional && !text.trim()} onClick={() => onConfirm(text.trim())}>{confirm}</Button>
    </>}>
      {intro && <div className="modal-intro">{intro}</div>}
      <Field label={optional ? `${label} (optional)` : label} error={fieldErrors(error)[field]} hint={optional ? undefined : 'Required. Saved with the record and shown to the people involved.'}>
        <Textarea rows={3} maxLength={200} value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} />
      </Field>
      <FormError error={error} />
    </Modal>
  );
}

const accepts = (t: VehicleType): VehicleType[] => (t === 'BIKE' || t === 'SCOOTER' ? ['BIKE', 'SCOOTER'] : [t]);

/**
 * Area + slot choice that only lists slots the backend would accept right now: in service, free (status AVAILABLE),
 * usage suitable for the purpose and fitting the vehicle type. The server still validates (and may answer 409).
 */
export function SlotPicker({ usages, vehicleType, value, onChange, allowAuto, autoLabel = 'Auto-select a free slot', autoHint, excludeSlotId, error }: {
  usages: ParkingUsage[]; vehicleType: VehicleType | null; value: string; onChange: (slotId: string) => void;
  allowAuto?: boolean; autoLabel?: string; autoHint?: string; excludeSlotId?: string; error?: string;
}) {
  const [areaId, setAreaId] = useState('');
  const areas = useParkingQuery<ParkingArea[]>(['areas', 'active'], '/parking/areas');
  const slots = useParkingQuery<Page<ParkingSlot>>(['slots', 'area', areaId], '/parking/slots', { areaId }, { enabled: !!areaId });
  const areaOptions = (areas.data ?? [])
    .filter((a) => a.status === 'ACTIVE' && (!vehicleType || a.vehicleTypes.some((t) => accepts(t).includes(vehicleType))))
    .sort((a, b) => Number(usages.includes(b.usage)) - Number(usages.includes(a.usage)) || a.code.localeCompare(b.code))
    .map((a) => ({ value: a.id, label: `${a.name} · ${USAGE_LABELS[a.usage]}` }));
  const free = (slots.data?.content ?? []).filter((s) => s.status === 'AVAILABLE' && usages.includes(s.usage) && fitsSlot(vehicleType, s.vehicleTypes) && s.id !== excludeSlotId);
  const slotHint = !areaId
    ? (allowAuto ? autoHint ?? 'The server picks a free suitable slot.' : 'Choose an area first.')
    : slots.isLoading ? 'Loading slots…' : free.length ? `${free.length} suitable free slot${free.length > 1 ? 's' : ''} (${usages.map((u) => USAGE_LABELS[u]).join(' / ')} use)` : 'No suitable free slot in this area.';
  return (
    <>
      <Field label="Parking area">
        <Select value={areaId} onChange={(e) => { setAreaId(e.target.value); onChange(''); }} options={areaOptions}
          placeholder={areas.isLoading ? 'Loading areas…' : allowAuto ? 'Any area' : 'Choose an area'} />
      </Field>
      <Field label="Slot" error={error} hint={slotHint}>
        <Select value={value} onChange={(e) => onChange(e.target.value)} disabled={!areaId || slots.isLoading}
          placeholder={allowAuto ? autoLabel : 'Choose a slot'} options={free.map((s) => ({ value: s.id, label: `${s.number} · ${USAGE_LABELS[s.usage]}` }))} />
      </Field>
    </>
  );
}
