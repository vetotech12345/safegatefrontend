import { useState } from 'react';
import { http } from '../../api/client';
import { useAction } from '../../api/hooks';
import {
  ALLOCATION_TYPE_LABELS, CATEGORY_LABELS, PARKING_INVALIDATE, PERMIT_TYPE_LABELS, SOCIETY_CATEGORIES, USAGE_LABELS, fitsSlot, fmtPlate,
  fromLocalInput, isConflict, normalizePlate, plateError, toLocalInput, useParkingConfig, useParkingQuery, useRefreshParking, usagesForAllocation,
  vehicleTypeOptions, VEHICLE_TYPE_LABELS,
} from '../../api/parkingApi';
import type {
  AllocationType, Page, ParkingAllocation, ParkingPermit, ParkingSlot, ParkingUsage, PermitType, Vehicle, VehicleCategory, VehicleType,
} from '../../api/types';
import { FlatPicker } from '../FlatPicker';
import { Button, Field, Input, Modal, Select, Textarea, enumOptions, fieldErrors } from '../ui';
import { FormError, SlotPicker } from './ParkingForms';

const ALLOCATION_TYPES: AllocationType[] = ['PERMANENT', 'TEMPORARY', 'VISITOR', 'PAID', 'SOCIETY'];
const typeForUsage = (u: ParkingUsage): AllocationType =>
  u === 'VISITOR' ? 'VISITOR' : u === 'PAID' ? 'PAID' : u === 'RESIDENT' || u === 'COMMON' ? 'PERMANENT' : 'SOCIETY';
const typeForCategory = (c: VehicleCategory): AllocationType =>
  c === 'RESIDENT' ? 'PERMANENT' : c === 'VISITOR' ? 'VISITOR' : c === 'PAID' ? 'PAID' : 'SOCIETY';

/** Why a preset slot can't take this allocation (checked before submit; the server checks again). */
function slotProblem(slot: ParkingSlot, usages: ParkingUsage[], vehicleType: VehicleType | null) {
  if (slot.operationalStatus === 'OUT_OF_SERVICE' || slot.status === 'BLOCKED') return `${slot.number} is out of service${slot.outOfServiceReason ? `: ${slot.outOfServiceReason}` : ''}.`;
  if (slot.allocated) return `${slot.number} is already allocated${slot.currentAllocation?.flat ? ` to ${slot.currentAllocation.flat.label}` : ''}. Cancel or move that allocation first.`;
  if (!usages.includes(slot.usage)) return `${slot.number} is a ${USAGE_LABELS[slot.usage].toLowerCase()} slot; this allocation type needs ${usages.map((u) => USAGE_LABELS[u].toLowerCase()).join(' or ')}.`;
  if (!fitsSlot(vehicleType, slot.vehicleTypes)) return `${slot.number} takes ${slot.vehicleTypes.map((t) => VEHICLE_TYPE_LABELS[t].toLowerCase()).join(' / ')} only.`;
  return null;
}

/** New allocation. Pass `slot` (from the slot screen) or `vehicle` (from the vehicle drawer) to preset them. */
export function NewAllocationModal({ onClose, slot, vehicle }: { onClose: () => void; slot?: ParkingSlot; vehicle?: Vehicle }) {
  const refresh = useRefreshParking();
  const [form, setForm] = useState({
    allocationType: vehicle ? typeForCategory(vehicle.category) : slot ? typeForUsage(slot.usage) : 'PERMANENT' as AllocationType,
    flatId: vehicle?.flat?.id ?? '', category: (vehicle && SOCIETY_CATEGORIES.includes(vehicle.category) ? vehicle.category : 'SOCIETY') as VehicleCategory,
    vehicleId: vehicle?.id ?? '', slotId: slot?.id ?? '', validFrom: '', validUntil: '', notes: '', issuePermit: true,
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const type = form.allocationType;
  const resident = type === 'PERMANENT' || type === 'TEMPORARY';
  const society = type === 'SOCIETY';
  const flatVehicles = useParkingQuery<Page<Vehicle>>(['vehicles', 'flat', form.flatId], '/vehicles',
    { flatId: form.flatId, status: 'APPROVED', active: true, size: 50 }, { enabled: !vehicle && !!form.flatId && !society });
  const societyVehicles = useParkingQuery<Page<Vehicle>>(['vehicles', 'category', form.category], '/vehicles',
    { category: form.category, status: 'APPROVED', active: true, size: 100, sort: 'registrationNumber,asc' }, { enabled: !vehicle && society });
  const choices = (society ? societyVehicles.data?.content : flatVehicles.data?.content) ?? [];
  const chosen = vehicle ?? choices.find((v) => v.id === form.vehicleId) ?? null;
  const usages = usagesForAllocation(type, chosen?.category ?? (society ? form.category : null));
  const problem = slot ? slotProblem(slot, usages, chosen?.vehicleType ?? null) : null;

  const create = useAction(() => http.post<ParkingAllocation>('/parking/allocations', {
    slotId: form.slotId, allocationType: type, flatId: !society && form.flatId ? form.flatId : undefined, vehicleId: form.vehicleId || undefined,
    validFrom: fromLocalInput(form.validFrom), validUntil: fromLocalInput(form.validUntil), notes: form.notes.trim() || undefined,
    issuePermit: form.vehicleId ? form.issuePermit : undefined,
  }), { invalidate: PARKING_INVALIDATE, success: (a) => `${a.slot.number} allocated${a.flat ? ` to ${a.flat.label}` : a.vehicle ? ` to ${fmtPlate(a.vehicle.registrationNumber)}` : ''}` });
  const err = fieldErrors(create.error);
  const missing = !form.slotId || (resident && !form.flatId) || (type === 'TEMPORARY' && !form.validUntil);

  return (
    <Modal title={slot ? `Allocate slot ${slot.number}` : vehicle ? `Allocate a slot to ${fmtPlate(vehicle.registrationNumber)}` : 'New allocation'} wide onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={create.isPending} disabled={missing || !!problem}
        onClick={() => create.mutate(undefined, { onSuccess: onClose, onError: (e) => { if (isConflict(e)) refresh(); } })}>Allocate</Button>
    </>}>
      <div className="form-grid">
        <Field label="Allocation type" error={err.allocationType}>
          <Select value={type} disabled={!!vehicle} onChange={(e) => setForm((f) => ({ ...f, allocationType: e.target.value as AllocationType, vehicleId: vehicle?.id ?? '' }))}
            options={enumOptions(ALLOCATION_TYPES, ALLOCATION_TYPE_LABELS)} />
        </Field>
        {society ? (
          !vehicle && <Field label="Vehicle category"><Select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as VehicleCategory, vehicleId: '' }))}
            options={enumOptions(SOCIETY_CATEGORIES, CATEGORY_LABELS)} /></Field>
        ) : (
          <Field label={resident ? 'Flat' : 'Flat (optional)'} error={err.flatId}>
            {vehicle ? <Input value={vehicle.flat?.label ?? '—'} disabled /> : <FlatPicker value={form.flatId} onChange={(id) => setForm((f) => ({ ...f, flatId: id, vehicleId: '' }))} />}
          </Field>
        )}
        <Field label="Vehicle (optional)" error={err.vehicleId} hint={vehicle ? undefined : society ? undefined : form.flatId ? 'Approved vehicles of this flat' : 'Choose the flat first'}>
          {vehicle ? <Input value={`${fmtPlate(vehicle.registrationNumber)} · ${VEHICLE_TYPE_LABELS[vehicle.vehicleType]}`} disabled /> : (
            <Select value={form.vehicleId} onChange={(e) => set('vehicleId', e.target.value)} disabled={!society && !form.flatId}
              placeholder="No specific vehicle" options={choices.map((v) => ({ value: v.id, label: `${fmtPlate(v.registrationNumber)} · ${VEHICLE_TYPE_LABELS[v.vehicleType]}${v.ownerName ? ` · ${v.ownerName}` : ''}` }))} />
          )}
        </Field>
        {slot ? <Field label="Slot"><Input value={`${slot.number} · ${slot.area.name} · ${USAGE_LABELS[slot.usage]}`} disabled /></Field>
          : <SlotPicker usages={usages} vehicleType={chosen?.vehicleType ?? null} value={form.slotId} onChange={(id) => set('slotId', id)} error={err.slotId} />}
        <Field label="Valid from" error={err.validFrom} hint="Empty = now"><Input type="datetime-local" value={form.validFrom} onChange={(e) => set('validFrom', e.target.value)} /></Field>
        <Field label={type === 'TEMPORARY' ? 'Valid until' : 'Valid until (optional)'} error={err.validUntil} hint={type === 'TEMPORARY' ? 'Temporary allocations need an end' : 'Empty = open-ended'}>
          <Input type="datetime-local" value={form.validUntil} min={form.validFrom || undefined} onChange={(e) => set('validUntil', e.target.value)} />
        </Field>
      </div>
      <Field label="Notes (optional)" error={err.notes}><Textarea rows={2} maxLength={300} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      {form.vehicleId && (
        <label className="check top-gap"><input type="checkbox" checked={form.issuePermit} onChange={(e) => set('issuePermit', e.target.checked)} /> Issue a parking permit for this vehicle</label>
      )}
      {problem && <div className="alert top-gap" role="alert">{problem}</div>}
      {slot && !problem && slot.occupied && <p className="muted small top-gap">A vehicle ({fmtPlate(slot.occupiedBy)}) is parked here right now. The allocation is still possible.</p>}
      <FormError error={create.error} />
    </Modal>
  );
}

/** Move an allocation to another slot atomically (POST /parking/allocations/{id}/transfer). */
export function TransferAllocationModal({ allocation, onClose }: { allocation: ParkingAllocation; onClose: () => void }) {
  const refresh = useRefreshParking();
  const [slotId, setSlotId] = useState('');
  const [reason, setReason] = useState('');
  const transfer = useAction(() => http.post<ParkingAllocation>(`/parking/allocations/${allocation.id}/transfer`, { slotId, reason: reason.trim() || undefined }),
    { invalidate: PARKING_INVALIDATE, success: (a) => `Moved from ${allocation.slot.number} to ${a.slot.number}` });
  return (
    <Modal title={`Reassign slot ${allocation.slot.number}`} onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={!slotId} loading={transfer.isPending}
        onClick={() => transfer.mutate(undefined, { onSuccess: onClose, onError: (e) => { if (isConflict(e)) refresh(); } })}>Move allocation</Button>
    </>}>
      <p className="modal-intro muted">{allocation.flat?.label ?? 'Society'}{allocation.vehicle ? ` · ${fmtPlate(allocation.vehicle.registrationNumber)}` : ''} · {ALLOCATION_TYPE_LABELS[allocation.allocationType]}. The permit moves with it.</p>
      <div className="form-grid">
        <SlotPicker usages={usagesForAllocation(allocation.allocationType)} vehicleType={allocation.vehicle?.vehicleType ?? null} value={slotId} onChange={setSlotId}
          excludeSlotId={allocation.slot.id} error={fieldErrors(transfer.error).slotId} />
      </div>
      <Field label="Reason (optional)"><Input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Swapped with B1-012 at the resident's request" /></Field>
      <FormError error={transfer.error} />
    </Modal>
  );
}

/** Extend / shorten an allocation, change its vehicle, edit notes (PATCH /parking/allocations/{id}). */
export function EditAllocationModal({ allocation, onClose }: { allocation: ParkingAllocation; onClose: () => void }) {
  const refresh = useRefreshParking();
  const [validUntil, setValidUntil] = useState(toLocalInput(allocation.validUntil));
  const [vehicleId, setVehicleId] = useState(allocation.vehicle?.id ?? '');
  const [notes, setNotes] = useState(allocation.notes ?? '');
  const flatId = allocation.flat?.id;
  const vehicles = useParkingQuery<Page<Vehicle>>(['vehicles', 'flat', flatId], '/vehicles', { flatId, status: 'APPROVED', active: true, size: 50 }, { enabled: !!flatId });
  const save = useAction(() => http.patch<ParkingAllocation>(`/parking/allocations/${allocation.id}`, {
    validUntil: validUntil ? fromLocalInput(validUntil) : undefined,
    vehicleId: vehicleId && vehicleId !== allocation.vehicle?.id ? vehicleId : undefined,
    notes: notes.trim() !== (allocation.notes ?? '') ? notes.trim() : undefined,
  }), { invalidate: PARKING_INVALIDATE, success: (a) => `Allocation of ${a.slot.number} updated` });
  const err = fieldErrors(save.error);
  return (
    <Modal title={`Edit allocation · ${allocation.slot.number}`} onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose, onError: (e) => { if (isConflict(e)) refresh(); } })}>Save</Button>
    </>}>
      <div className="form-grid">
        <Field label="Valid until" error={err.validUntil} hint={allocation.validUntil ? 'Extend or shorten' : 'Currently open-ended'}>
          <Input type="datetime-local" value={validUntil} min={toLocalInput(allocation.validFrom)} onChange={(e) => setValidUntil(e.target.value)} />
        </Field>
        {flatId && (
          <Field label="Vehicle" error={err.vehicleId}>
            <Select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} placeholder="No specific vehicle"
              options={(vehicles.data?.content ?? []).map((v) => ({ value: v.id, label: `${fmtPlate(v.registrationNumber)} · ${VEHICLE_TYPE_LABELS[v.vehicleType]}` }))} />
          </Field>
        )}
      </div>
      <Field label="Notes" error={err.notes}><Textarea rows={2} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <FormError error={save.error} />
    </Modal>
  );
}

const PERMIT_TYPES: PermitType[] = ['RESIDENT', 'TEMPORARY', 'VISITOR', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY'];
const permitTypeFor = (c?: VehicleCategory): PermitType =>
  !c || c === 'RESIDENT' ? 'RESIDENT' : c === 'VISITOR' ? 'VISITOR' : c === 'PAID' ? 'TEMPORARY' : c;
const allocationTypeForPermit = (t: PermitType): AllocationType =>
  t === 'RESIDENT' ? 'PERMANENT' : t === 'TEMPORARY' ? 'TEMPORARY' : t === 'VISITOR' ? 'VISITOR' : 'SOCIETY';

/** Issue a permit (paid monthly permits come from resident requests, not from here). */
export function IssuePermitModal({ onClose, vehicle }: { onClose: () => void; vehicle?: Vehicle }) {
  const refresh = useRefreshParking();
  const config = useParkingConfig();
  const [form, setForm] = useState({
    type: permitTypeFor(vehicle?.category), vehicleNumber: '', vehicleType: 'CAR' as VehicleType, holderName: vehicle?.ownerName ?? '',
    flatId: vehicle?.flat?.id ?? '', slotId: '', validFrom: '', validUntil: '', conditions: '',
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const needsEnd = form.type === 'TEMPORARY' || form.type === 'VISITOR';
  const plate = vehicle ? undefined : form.vehicleNumber ? plateError(form.vehicleNumber, config.data?.vehicleNumberFormat) : undefined;
  const allocType = allocationTypeForPermit(form.type);
  const category: VehicleCategory | null = vehicle?.category ?? (allocType === 'SOCIETY' ? form.type as VehicleCategory : null);
  const issue = useAction(() => http.post<ParkingPermit>('/parking/permits', {
    type: form.type, vehicleId: vehicle?.id, vehicleNumber: vehicle ? undefined : normalizePlate(form.vehicleNumber), vehicleType: vehicle ? undefined : form.vehicleType,
    holderName: form.holderName.trim() || undefined, flatId: form.flatId || undefined, slotId: form.slotId || undefined,
    validFrom: fromLocalInput(form.validFrom), validUntil: fromLocalInput(form.validUntil),
    conditions: form.conditions.split('\n').map((c) => c.trim()).filter(Boolean).slice(0, 10),
  }), { invalidate: PARKING_INVALIDATE, success: (p) => `Permit ${p.permitNumber} issued` });
  const err = fieldErrors(issue.error);
  const missing = (!vehicle && (!form.vehicleNumber || !!plate)) || (form.type === 'RESIDENT' && !form.flatId) || (needsEnd && !form.validUntil);
  return (
    <Modal title={vehicle ? `Issue permit · ${fmtPlate(vehicle.registrationNumber)}` : 'Issue permit'} wide onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={missing} loading={issue.isPending}
        onClick={() => issue.mutate(undefined, { onSuccess: onClose, onError: (e) => { if (isConflict(e)) refresh(); } })}>Issue permit</Button>
    </>}>
      <div className="form-grid">
        <Field label="Permit type" error={err.type} hint="Paid monthly permits are issued when a resident's paid permit request is approved and paid.">
          <Select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as PermitType, slotId: '' }))} options={enumOptions(PERMIT_TYPES, PERMIT_TYPE_LABELS)} />
        </Field>
        <Field label="Holder name (optional)" error={err.holderName}><Input maxLength={80} value={form.holderName} onChange={(e) => set('holderName', e.target.value)} /></Field>
        {vehicle ? <Field label="Vehicle"><Input value={`${fmtPlate(vehicle.registrationNumber)} · ${VEHICLE_TYPE_LABELS[vehicle.vehicleType]}`} disabled /></Field> : <>
          <Field label="Vehicle number" error={err.vehicleNumber ?? plate}><Input value={form.vehicleNumber} maxLength={20} placeholder="MH 12 AB 1234" onChange={(e) => set('vehicleNumber', e.target.value.toUpperCase())} /></Field>
          <Field label="Vehicle type" error={err.vehicleType}><Select value={form.vehicleType} onChange={(e) => set('vehicleType', e.target.value as VehicleType)} options={vehicleTypeOptions()} /></Field>
        </>}
        <Field label={form.type === 'RESIDENT' ? 'Flat' : 'Flat (optional)'} error={err.flatId}>
          {vehicle?.flat ? <Input value={vehicle.flat.label} disabled /> : <FlatPicker value={form.flatId} onChange={(id) => set('flatId', id)} placeholder={form.type === 'RESIDENT' ? 'Select a flat' : 'No flat'} />}
        </Field>
        <SlotPicker usages={usagesForAllocation(allocType, category)} vehicleType={vehicle?.vehicleType ?? form.vehicleType} value={form.slotId} onChange={(id) => set('slotId', id)}
          allowAuto autoLabel="No fixed slot" autoHint="Optional. With a slot, the slot is allocated too." error={err.slotId} />
        <Field label="Valid from" error={err.validFrom} hint="Empty = now"><Input type="datetime-local" value={form.validFrom} onChange={(e) => set('validFrom', e.target.value)} /></Field>
        <Field label={needsEnd ? 'Valid until' : 'Valid until (optional)'} error={err.validUntil}>
          <Input type="datetime-local" value={form.validUntil} min={form.validFrom || undefined} onChange={(e) => set('validUntil', e.target.value)} />
        </Field>
      </div>
      <Field label="Conditions (optional, one per line)" error={err.conditions}>
        <Textarea rows={2} value={form.conditions} placeholder={'Any gate, any time\nInform the guard on duty'} onChange={(e) => set('conditions', e.target.value)} />
      </Field>
      <FormError error={issue.error} />
    </Modal>
  );
}
