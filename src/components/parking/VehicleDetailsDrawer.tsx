import { useState } from 'react';
import { http } from '../../api/client';
import { useAction } from '../../api/hooks';
import {
  ALLOCATION_TYPE_LABELS, CATEGORIES, CATEGORY_LABELS, PARKING_INVALIDATE, SOCIETY_CATEGORIES, VEHICLE_TYPE_LABELS, categoryOptions, fmtElapsed,
  fmtPlate, makeModel, normalizePlate, plateError, useParkingConfig, useParkingQuery, vehicleTypeOptions,
} from '../../api/parkingApi';
import type { NumberFormat, Page, ParkingAllocation, ParkingSession, Vehicle, VehicleCategory, VehicleType } from '../../api/types';
import { fmtDate, fmtDateTime } from '../../format';
import { FlatPicker } from '../FlatPicker';
import { Button, Drawer, ErrorState, Field, InfoList, Input, Modal, Select, Spinner, fieldErrors, useConfirm } from '../ui';
import { IssuePermitModal, NewAllocationModal } from './AllocationModals';
import { FormError, ReasonModal } from './ParkingForms';
import { ParkingStatusBadge, SessionStatusBadge } from './ParkingStatusBadge';

/** Add or edit a vehicle. Admin registrations are approved at once; category and flat can't change after creation. */
export function VehicleFormModal({ vehicle, defaultCategory = 'RESIDENT', onClose, onSaved }: {
  vehicle?: Vehicle; defaultCategory?: VehicleCategory; onClose: () => void; onSaved?: (v: Vehicle) => void;
}) {
  const config = useParkingConfig();
  const editing = !!vehicle;
  const [form, setForm] = useState({
    registrationNumber: vehicle ? fmtPlate(vehicle.registrationNumber) : '', vehicleType: (vehicle?.vehicleType ?? 'CAR') as VehicleType,
    make: vehicle?.make ?? '', model: vehicle?.model ?? '', color: vehicle?.color ?? '', category: vehicle?.category ?? defaultCategory,
    flatId: vehicle?.flat?.id ?? '', ownerName: vehicle?.ownerName ?? '', generic: false,
  });
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const numberFormat: NumberFormat = form.generic ? 'GENERIC' : config.data?.vehicleNumberFormat ?? 'INDIA';
  const resident = form.category === 'RESIDENT';
  const numberChanged = !editing || normalizePlate(form.registrationNumber) !== vehicle!.registrationNumber;
  const clientErrors: Record<string, string | undefined> = {
    registrationNumber: numberChanged ? plateError(form.registrationNumber, numberFormat) : undefined,
    flatId: !editing && resident && !form.flatId ? 'Choose the flat this vehicle belongs to' : undefined,
  };
  const allowedTypes = config.data?.allowedVehicleTypes ?? [];
  const save = useAction(() => {
    const common = { vehicleType: form.vehicleType, make: form.make.trim() || undefined, model: form.model.trim() || undefined, color: form.color.trim() || undefined,
      ownerName: form.ownerName.trim() || undefined, numberFormat: form.generic ? 'GENERIC' : undefined };
    return editing
      ? http.patch<Vehicle>(`/vehicles/${vehicle!.id}`, { ...common, registrationNumber: numberChanged ? normalizePlate(form.registrationNumber) : undefined })
      : http.post<Vehicle>('/vehicles', { ...common, registrationNumber: normalizePlate(form.registrationNumber), category: form.category, flatId: resident ? form.flatId : undefined });
  }, { invalidate: PARKING_INVALIDATE, success: (v) => `${fmtPlate(v.registrationNumber)} ${editing ? 'updated' : 'registered and approved'}` });
  const server = fieldErrors(save.error);
  const err = (k: string) => server[k] ?? (touched ? clientErrors[k] : undefined);
  const invalid = Object.values(clientErrors).some(Boolean);

  return (
    <Modal title={editing ? `Edit ${fmtPlate(vehicle!.registrationNumber)}` : 'Add vehicle'} wide onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={save.isPending} onClick={() => { setTouched(true); if (!invalid) save.mutate(undefined, { onSuccess: (v) => { onSaved?.(v); onClose(); } }); }}>
        {editing ? 'Save changes' : 'Add vehicle'}
      </Button>
    </>}>
      <div className="form-grid">
        <Field label="Registration number" error={err('registrationNumber')} hint={numberFormat === 'INDIA' ? 'e.g. MH 12 AB 1234 or 22 BH 1234 AB' : '4–13 letters and digits'}>
          <Input value={form.registrationNumber} maxLength={20} autoComplete="off" onChange={(e) => set('registrationNumber', e.target.value.toUpperCase())} onBlur={() => setTouched(true)} />
        </Field>
        <Field label="Vehicle type" error={err('vehicleType')} hint={allowedTypes.length ? `Society allows: ${allowedTypes.map((t) => VEHICLE_TYPE_LABELS[t]).join(', ')}` : undefined}>
          <Select value={form.vehicleType} onChange={(e) => set('vehicleType', e.target.value as VehicleType)} options={vehicleTypeOptions()} />
        </Field>
        <Field label="Category" error={err('category')} hint={editing ? 'Category cannot be changed' : SOCIETY_CATEGORIES.includes(form.category) ? 'Society / common-use vehicle: no flat needed' : undefined}>
          <Select value={form.category} disabled={editing} onChange={(e) => set('category', e.target.value as VehicleCategory)} options={categoryOptions(CATEGORIES)} />
        </Field>
        {resident ? (
          <Field label="Flat" error={err('flatId')} hint={editing ? 'Flat cannot be changed' : undefined}>
            {editing ? <Input value={vehicle!.flat?.label ?? '—'} disabled /> : <FlatPicker value={form.flatId} onChange={(id) => set('flatId', id)} />}
          </Field>
        ) : (
          <Field label={form.category === 'VISITOR' ? 'Visitor / owner name' : 'Owner or driver'} error={err('ownerName')} hint="Shown to guards at the gate">
            <Input maxLength={80} value={form.ownerName} placeholder={form.category === 'SERVICE' ? 'e.g. Clean City Services' : form.category === 'STAFF' ? 'e.g. Estate manager' : ''} onChange={(e) => set('ownerName', e.target.value)} />
          </Field>
        )}
        <Field label="Make (optional)" error={err('make')}><Input maxLength={40} value={form.make} placeholder="Hyundai" onChange={(e) => set('make', e.target.value)} /></Field>
        <Field label="Model (optional)" error={err('model')}><Input maxLength={40} value={form.model} placeholder="Creta" onChange={(e) => set('model', e.target.value)} /></Field>
        <Field label="Colour (optional)" error={err('color')}><Input maxLength={30} value={form.color} onChange={(e) => set('color', e.target.value)} /></Field>
        {resident && editing && <Field label="Owner (optional)" error={err('ownerName')}><Input maxLength={80} value={form.ownerName} onChange={(e) => set('ownerName', e.target.value)} /></Field>}
      </div>
      <label className="check top-gap">
        <input type="checkbox" checked={form.generic} onChange={(e) => set('generic', e.target.checked)} /> Foreign or temporary plate (skip the Indian number format check)
      </label>
      {!editing && <p className="muted small">Vehicles added by the society office are approved immediately. Registration alone does not allocate a slot or open the gate.</p>}
      <FormError error={save.error} />
    </Modal>
  );
}

/** Vehicle details with registration review, allocation, permits and entry / exit history. */
export function VehicleDetailsDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useParkingQuery<Vehicle>(['vehicles', 'detail', id], `/vehicles/${id}`);
  const allocations = useParkingQuery<Page<ParkingAllocation>>(['allocations', 'vehicle', id], '/parking/allocations', { vehicleId: id, size: 10 });
  const sessions = useParkingQuery<Page<ParkingSession>>(['sessions', 'vehicle', id], '/parking/sessions', { vehicleId: id, scope: 'HISTORY', size: 10 });
  const [modal, setModal] = useState<'approve' | 'reject' | 'suspend' | 'edit' | 'allocate' | 'permit' | null>(null);
  const { confirm, dialog } = useConfirm();
  const close = () => setModal(null);
  const approve = useAction((remarks: string) => http.post<Vehicle>(`/vehicles/${id}/approve`, { remarks: remarks || undefined }),
    { invalidate: PARKING_INVALIDATE, success: (v) => `${fmtPlate(v.registrationNumber)} approved` });
  const reject = useAction((remarks: string) => http.post<Vehicle>(`/vehicles/${id}/reject`, { remarks }),
    { invalidate: PARKING_INVALIDATE, success: (v) => `${fmtPlate(v.registrationNumber)} rejected` });
  const suspend = useAction((remarks: string) => http.post<Vehicle>(`/vehicles/${id}/suspend`, { remarks }),
    { invalidate: PARKING_INVALIDATE, success: (v) => `${fmtPlate(v.registrationNumber)} suspended` });
  const toggle = useAction((active: boolean) => http.patch<Vehicle>(`/vehicles/${id}`, { active }),
    { invalidate: PARKING_INVALIDATE, success: (v) => `${fmtPlate(v.registrationNumber)} ${v.active ? 'reactivated' : 'deactivated'}` });

  if (q.isLoading) return <Drawer title="Vehicle" onClose={onClose}><Spinner /></Drawer>;
  if (!q.data) return <Drawer title="Vehicle" onClose={onClose}><ErrorState error={q.error} onRetry={() => q.refetch()} /></Drawer>;
  const v = q.data;
  const r = v.registration;
  const status = r.status;
  const lastSession = sessions.data?.content[0];
  const inside = lastSession && (lastSession.status === 'ACTIVE' || lastSession.status === 'OVERSTAY');

  return (
    <Drawer title={fmtPlate(v.registrationNumber)} subtitle={[makeModel(v), v.color, CATEGORY_LABELS[v.category]].filter(Boolean).join(' · ')} onClose={onClose}>
      <InfoList items={[
        ['Registration', <ParkingStatusBadge key="r" status={status} />], ['Vehicle type', VEHICLE_TYPE_LABELS[v.vehicleType]],
        ['Flat', v.flat?.label ?? (SOCIETY_CATEGORIES.includes(v.category) ? 'Society / common use' : null)], ['Owner', v.ownerName],
        ['Parking slot', v.assignedSlot ? `${v.assignedSlot.number} · ${v.assignedSlot.area.name}` : 'None'],
        ['Permit', v.activePermit ? <span key="p">{v.activePermit.permitNumber} <ParkingStatusBadge status={v.activePermit.status} /></span> : 'None'],
        ['Inside now', sessions.isLoading ? '…' : inside ? `Yes, since ${fmtDateTime(lastSession!.entryAt)}` : 'No'],
        ['Last entry', sessions.isLoading ? '…' : lastSession ? fmtDateTime(lastSession.entryAt) : 'No entries recorded'],
        ['Submitted', fmtDateTime(r.submittedAt)], ['Reviewed', r.reviewedAt ? `${fmtDateTime(r.reviewedAt)}${r.reviewedBy ? ` · ${r.reviewedBy}` : ''}` : null],
        ['Remarks', r.remarks], ['Record', v.active ? 'Active' : 'Inactive'],
      ]} />

      <div className="panel">
        <div className="row gap-xs wrap">
          {status === 'PENDING' && <>
            <Button variant="primary" icon="check" onClick={() => setModal('approve')}>Approve</Button>
            <Button onClick={() => setModal('reject')}>Reject</Button>
          </>}
          {(status === 'REJECTED' || status === 'SUSPENDED') && v.active && <Button variant="primary" icon="check" onClick={() => setModal('approve')}>{status === 'SUSPENDED' ? 'Reinstate' : 'Approve'}</Button>}
          {status === 'APPROVED' && v.active && !v.assignedSlot && <Button icon="parking" onClick={() => setModal('allocate')}>Allocate slot</Button>}
          {status === 'APPROVED' && v.active && <Button icon="key" onClick={() => setModal('permit')}>Issue permit</Button>}
          <Button variant="ghost" icon="edit" onClick={() => setModal('edit')}>Edit</Button>
          {status === 'APPROVED' && <Button variant="ghost" onClick={() => setModal('suspend')}>Suspend</Button>}
          <Button variant="ghost" loading={toggle.isPending} onClick={async () => (await confirm(v.active ? `Deactivate ${fmtPlate(v.registrationNumber)}?` : `Reactivate ${fmtPlate(v.registrationNumber)}?`,
            v.active ? 'The vehicle stays in the records but can no longer be allocated or approved. Its history is kept.' : 'The vehicle can be allocated again (subject to the per-flat limit).',
            { confirm: v.active ? 'Deactivate' : 'Reactivate', danger: v.active })) && toggle.mutate(!v.active)}>
            {v.active ? 'Deactivate' : 'Reactivate'}
          </Button>
        </div>
        {status === 'NOT_SUBMITTED' && <span className="muted small">Saved by the resident but not sent for approval yet.</span>}
        {status === 'PENDING' && <span className="muted small">Approval records the review only: a slot is allocated separately, and the guard still checks the vehicle at the gate.</span>}
      </div>

      <h3>Parking allocations</h3>
      {allocations.isLoading ? <Spinner /> : allocations.data?.content.length ? (
        <ul className="timeline">
          {allocations.data.content.map((a) => (
            <li key={a.id}>
              <div><strong>{a.slot.number}</strong> · {a.slot.area.name} · {ALLOCATION_TYPE_LABELS[a.allocationType]}
                <div className="muted small">{fmtDate(a.validFrom)} – {a.validUntil ? fmtDate(a.validUntil) : 'open-ended'}{a.endReason ? ` · ${a.endReason}` : ''}</div>
              </div>
              <ParkingStatusBadge status={a.status} />
            </li>
          ))}
        </ul>
      ) : <p className="muted small">No slot allocated.</p>}

      <h3>Entry / exit history</h3>
      {sessions.isLoading ? <Spinner /> : sessions.error ? <ErrorState error={sessions.error} /> : sessions.data?.content.length ? (
        <ul className="timeline">
          {sessions.data.content.map((s) => (
            <li key={s.id}>
              <div><strong>{fmtDateTime(s.entryAt)}</strong> → {s.exitAt ? fmtDateTime(s.exitAt) : 'inside'}
                <div className="muted small">{fmtElapsed(s.entryAt, s.exitAt)}{s.entryGate ? ` · ${s.entryGate.name}` : ''}{s.slot ? ` · ${s.slot.number}` : ''}</div>
              </div>
              <SessionStatusBadge status={s.status} />
            </li>
          ))}
        </ul>
      ) : <p className="muted small">No gate entries recorded for this vehicle.</p>}
      {sessions.data && sessions.data.totalElements > sessions.data.content.length && <p className="muted small">Latest {sessions.data.content.length} of {sessions.data.totalElements}. See Vehicle movements for the full log.</p>}

      {modal === 'approve' && <ReasonModal title={`${status === 'SUSPENDED' ? 'Reinstate' : 'Approve'} ${fmtPlate(v.registrationNumber)}`} confirm={status === 'SUSPENDED' ? 'Reinstate' : 'Approve'}
        optional field="remarks" label="Remarks" loading={approve.isPending} error={approve.error}
        intro={status === 'SUSPENDED' ? 'Suspended slots and permits of this vehicle become active again.' : 'The resident is notified in the app.'}
        onClose={close} onConfirm={(t) => approve.mutate(t, { onSuccess: close })} />}
      {modal === 'reject' && <ReasonModal title={`Reject ${fmtPlate(v.registrationNumber)}`} confirm="Reject" danger field="remarks" label="Reason for the resident"
        placeholder="e.g. The RC copy is unreadable. Please upload a clear photo." loading={reject.isPending} error={reject.error}
        onClose={close} onConfirm={(t) => reject.mutate(t, { onSuccess: close })} />}
      {modal === 'suspend' && <ReasonModal title={`Suspend ${fmtPlate(v.registrationNumber)}`} confirm="Suspend" danger field="remarks" label="Reason"
        intro="Its slot allocations and permits are suspended until it is reinstated." loading={suspend.isPending} error={suspend.error}
        onClose={close} onConfirm={(t) => suspend.mutate(t, { onSuccess: close })} />}
      {modal === 'edit' && <VehicleFormModal vehicle={v} onClose={close} />}
      {modal === 'allocate' && <NewAllocationModal vehicle={v} onClose={close} />}
      {modal === 'permit' && <IssuePermitModal vehicle={v} onClose={close} />}
      {dialog}
    </Drawer>
  );
}
