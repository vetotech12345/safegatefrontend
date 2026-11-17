import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { http } from '../api/client';
import { useAction } from '../api/hooks';
import {
  ALLOCATION_TYPE_LABELS, LIVE_REFRESH_MS, PARKING_INVALIDATE, USAGES, USAGE_LABELS, VEHICLE_TYPE_LABELS, fmtPlate, isConflict, usageOptions,
  useParkingQuery, useRefreshParking, vehicleTypeOptions,
} from '../api/parkingApi';
import type { Page, ParkingAllocation, ParkingArea, ParkingSlot, ParkingUsage, VehicleType } from '../api/types';
import { NewAllocationModal } from '../components/parking/AllocationModals';
import { FormError, ReasonModal } from '../components/parking/ParkingForms';
import { ParkingSlotGrid, SLOT_VISUALS, SLOT_VISUAL_LABELS, slotMatches, slotVisual, type SlotVisual } from '../components/parking/ParkingSlotGrid';
import { ParkingStatusBadge } from '../components/parking/ParkingStatusBadge';
import {
  Button, Card, DataTable, Drawer, EmptyState, ErrorState, Field, InfoList, Input, Modal, PageHeader, SearchInput, Select, Spinner, Tabs, Tag, Textarea,
  enumOptions, fieldErrors, useConfirm, type Column,
} from '../components/ui';
import { fmtDate, fmtDateTime } from '../format';

const accepts = (t: VehicleType): VehicleType[] => (t === 'BIKE' || t === 'SCOOTER' ? ['BIKE', 'SCOOTER'] : [t]);
/** Slot vehicle types an area accepts (two-wheeler areas take bike and scooter slots). */
const areaSlotTypes = (a: ParkingArea) => [...new Set(a.vehicleTypes.flatMap(accepts))];

export function ParkingSlotsPage() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const areas = useParkingQuery<ParkingArea[]>(['areas', 'all'], '/parking/areas', { includeInactive: true });
  // Fall back to the first area when the link points elsewhere (e.g. an area of the previously selected society).
  const requested = params.get('area');
  const areaId = (requested && areas.data?.some((a) => a.id === requested) ? requested : areas.data?.[0]?.id) ?? '';
  const area = areas.data?.find((a) => a.id === areaId);
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [filter, setFilter] = useState<SlotVisual | ''>('');
  const [vehicleType, setVehicleType] = useState('');
  const [usage, setUsage] = useState('');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [modal, setModal] = useState<'add' | 'bulk' | null>(null);
  const slots = useParkingQuery<Page<ParkingSlot>>(['slots', 'area', areaId], '/parking/slots', { areaId }, { enabled: !!areaId, refetchInterval: LIVE_REFRESH_MS });

  const base = (slots.data?.content ?? []).filter((s) => (!vehicleType || s.vehicleType === vehicleType) && (!usage || s.usage === usage)
    && (!q || s.number.includes(q.trim().toUpperCase())));
  const shown = base.filter((s) => slotMatches(s, filter));
  const count = (f: SlotVisual) => base.filter((s) => slotMatches(s, f)).length;

  const columns: Column<ParkingSlot>[] = [
    { key: 'n', header: 'Slot', render: (s) => <strong>{s.number}</strong> },
    { key: 't', header: 'Vehicle type', render: (s) => s.vehicleTypes.map((t) => VEHICLE_TYPE_LABELS[t]).join(' / ') },
    { key: 'u', header: 'Intended use', render: (s) => <Tag>{USAGE_LABELS[s.usage]}</Tag> },
    { key: 'al', header: 'Allocation', render: (s) => s.currentAllocation
      ? <div><ParkingStatusBadge status="ALLOCATED" label={ALLOCATION_TYPE_LABELS[s.currentAllocation.allocationType]} /><div className="muted small">{[s.currentAllocation.flat?.label, s.currentAllocation.vehicleNumber && fmtPlate(s.currentAllocation.vehicleNumber)].filter(Boolean).join(' · ') || 'Society'}</div></div>
      : <span className="muted">Not allocated</span> },
    { key: 'oc', header: 'Occupancy', render: (s) => s.occupied ? <div><ParkingStatusBadge status="OCCUPIED" /><div className="muted small">{fmtPlate(s.occupiedBy)}</div></div> : <span className="muted">Empty</span> },
    { key: 'op', header: 'Operational', render: (s) => s.operationalStatus === 'ACTIVE' && s.status !== 'BLOCKED' ? <ParkingStatusBadge status="ACTIVE" label="In service" />
      : <div><ParkingStatusBadge status="OUT_OF_SERVICE" /><div className="muted small">{s.outOfServiceReason ?? (area?.status === 'INACTIVE' ? 'Area inactive' : '')}</div></div> },
  ];

  if (areas.isLoading) return <Spinner />;
  if (areas.error) return <ErrorState error={areas.error} onRetry={() => areas.refetch()} />;
  if (!areas.data?.length) return (
    <>
      <PageHeader title="Parking slots" subtitle="Individual parking spaces with their allocation, occupancy and service status." />
      <Card><EmptyState icon="layers" title="No parking areas yet">Slots belong to an area. <button className="link" onClick={() => nav('/parking/areas')}>Add an area first</button>.</EmptyState></Card>
    </>
  );

  return (
    <>
      <PageHeader title="Parking slots" subtitle="Allocation (who the slot is for) and occupancy (whether a vehicle is parked now) are tracked separately."
        actions={<>
          <Button icon="layers" disabled={!area} onClick={() => setModal('bulk')}>Bulk add</Button>
          <Button variant="primary" icon="plus" disabled={!area} onClick={() => setModal('add')}>Add slot</Button>
        </>} />
      <div className="tower-grid">
        {areas.data.map((a) => (
          <button key={a.id} className={`tower-card ${a.id === areaId ? 'selected' : ''}`} onClick={() => { setParams({ area: a.id }, { replace: true }); setOpenId(null); }}>
            <div className="tower-code">{a.code}</div>
            <div>
              <strong>{a.name}</strong>
              <div className="muted small">{a.availableSlots} free of {a.totalSlots} · {USAGE_LABELS[a.usage]}</div>
            </div>
            {a.status === 'INACTIVE' && <ParkingStatusBadge status="INACTIVE" />}
          </button>
        ))}
      </div>
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={filter} onChange={setFilter} options={[{ value: '' as SlotVisual | '', label: 'All', count: base.length }, ...SLOT_VISUALS.map((v) => ({ value: v, label: SLOT_VISUAL_LABELS[v], count: count(v) }))]} />
          <div className="row gap-s wrap grow-end">
            <Select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} placeholder="All vehicle types" options={vehicleTypeOptions()} aria-label="Vehicle type" />
            <Select value={usage} onChange={(e) => setUsage(e.target.value)} placeholder="All uses" options={usageOptions(USAGES)} aria-label="Intended use" />
            <SearchInput value={q} onChange={setQ} placeholder="Slot number" />
            <Tabs value={view} onChange={setView} options={[{ value: 'grid', label: 'Layout' }, { value: 'table', label: 'Table' }]} />
          </div>
        </div>
        {area?.status === 'INACTIVE' && <div className="inline-note">This area is inactive: its slots can't be allocated or assigned until it is activated on the Areas page.</div>}
        <div className={view === 'grid' ? 'card-body' : ''}>
          {slots.isLoading ? <Spinner /> : slots.error ? <ErrorState error={slots.error} onRetry={() => slots.refetch()} /> : !base.length && !(slots.data?.content.length)
            ? <EmptyState icon="grid" title="No slots in this area">Use “Add slot” or “Bulk add” to create them.</EmptyState>
            : !shown.length ? <EmptyState icon="search" title="No slots match these filters" />
              : view === 'grid' ? <ParkingSlotGrid slots={shown} selectedId={openId ?? undefined} onSelect={(s) => setOpenId(s.id)} />
                : <DataTable rows={shown} columns={columns} onRowClick={(s) => setOpenId(s.id)} />}
        </div>
      </Card>
      {openId && area && <SlotDrawer id={openId} area={area} onClose={() => setOpenId(null)} />}
      {modal === 'add' && area && <SlotFormModal area={area} onClose={() => setModal(null)} />}
      {modal === 'bulk' && area && <BulkSlotsModal area={area} onClose={() => setModal(null)} />}
    </>
  );
}

function SlotDrawer({ id, area, onClose }: { id: string; area: ParkingArea; onClose: () => void }) {
  const nav = useNavigate();
  const refresh = useRefreshParking();
  const q = useParkingQuery<ParkingSlot>(['slots', 'detail', id], `/parking/slots/${id}`);
  const history = useParkingQuery<Page<ParkingAllocation>>(['allocations', 'slot', id], '/parking/allocations', { slotId: id, size: 10 });
  const [modal, setModal] = useState<'allocate' | 'edit' | 'out' | null>(null);
  const { confirm, dialog } = useConfirm();
  const patch = useAction((body: Record<string, unknown>) => http.patch<ParkingSlot>(`/parking/slots/${id}`, body),
    { invalidate: PARKING_INVALIDATE, success: (s) => `Slot ${s.number} updated` });
  if (q.isLoading) return <Drawer title="Slot" onClose={onClose}><Spinner /></Drawer>;
  if (!q.data) return <Drawer title="Slot" onClose={onClose}><ErrorState error={q.error} onRetry={() => q.refetch()} /></Drawer>;
  const s = q.data;
  const v = slotVisual(s);
  const inService = s.operationalStatus === 'ACTIVE';
  const a = s.currentAllocation;
  const run = (body: Record<string, unknown>) => patch.mutate(body, { onError: (e) => { if (isConflict(e)) refresh(); } });

  return (
    <Drawer title={`Slot ${s.number}`} subtitle={`${s.area.name} · ${USAGE_LABELS[s.usage]} · ${s.vehicleTypes.map((t) => VEHICLE_TYPE_LABELS[t]).join(' / ')}`} onClose={onClose}>
      <InfoList items={[
        ['Display state', <ParkingStatusBadge key="v" status={v === 'out' ? 'OUT_OF_SERVICE' : v.toUpperCase()} label={SLOT_VISUAL_LABELS[v]} />],
        ['Operational', inService ? 'In service' : `Out of service${s.outOfServiceReason ? `: ${s.outOfServiceReason}` : ''}`],
        ['Allocated', a ? `Yes · ${ALLOCATION_TYPE_LABELS[a.allocationType]}` : 'No'], ['Physically occupied', s.occupied ? `Yes · ${fmtPlate(s.occupiedBy)}` : 'No'],
        ['Assigned flat', a?.flat?.label], ['Assigned vehicle', a?.vehicleNumber ? fmtPlate(a.vehicleNumber) : null],
        ['Allocation period', a ? `${fmtDate(a.validFrom)} – ${a.validUntil ? fmtDate(a.validUntil) : 'open-ended'}` : null],
        ['Reserved for society', s.usage === 'RESERVED' ? 'Yes' : 'No'], ['Notes', s.notes], ['Updated', fmtDateTime(s.updatedAt)],
      ]} />
      <div className="panel">
        <div className="row gap-xs wrap">
          {!a && inService && s.usage !== 'RESERVED' && <Button variant="primary" icon="parking" onClick={() => setModal('allocate')}>Allocate</Button>}
          {a && <Button onClick={() => nav(`/parking/allocations?tab=allocations&slot=${s.id}`)}>Manage allocation</Button>}
          <Button icon="edit" onClick={() => setModal('edit')}>Edit</Button>
          {!a && s.usage !== 'RESERVED' && <Button variant="ghost" loading={patch.isPending} onClick={async () => (await confirm(`Reserve ${s.number} for the society?`,
            'It will not be offered for resident, visitor or paid allocations until released.', { confirm: 'Reserve' })) && run({ usage: 'RESERVED' })}>Reserve</Button>}
          {s.usage === 'RESERVED' && <Button variant="ghost" loading={patch.isPending} onClick={() => run({ usage: area.usage === 'RESERVED' ? 'COMMON' : area.usage })}>Release reservation</Button>}
          {inService
            ? <Button variant="ghost" onClick={() => setModal('out')}>Take out of service</Button>
            : <Button variant="ghost" loading={patch.isPending} onClick={() => run({ operationalStatus: 'ACTIVE' })}>Back in service</Button>}
        </div>
        {s.occupied && !inService && <span className="small text-warning">A vehicle is still parked here.</span>}
      </div>
      <h3>Allocation history</h3>
      {history.isLoading ? <Spinner /> : history.data?.content.length ? (
        <ul className="timeline">
          {history.data.content.map((x) => (
            <li key={x.id}>
              <div><strong>{x.flat?.label ?? 'Society'}</strong>{x.vehicle ? ` · ${fmtPlate(x.vehicle.registrationNumber)}` : ''} · {ALLOCATION_TYPE_LABELS[x.allocationType]}
                <div className="muted small">{fmtDate(x.validFrom)} – {x.validUntil ? fmtDate(x.validUntil) : 'open-ended'}{x.endReason ? ` · ${x.endReason}` : ''}</div>
              </div>
              <ParkingStatusBadge status={x.status} />
            </li>
          ))}
        </ul>
      ) : <p className="muted small">Never allocated.</p>}
      {modal === 'allocate' && <NewAllocationModal slot={s} onClose={() => setModal(null)} />}
      {modal === 'edit' && <SlotFormModal area={area} slot={s} onClose={() => setModal(null)} />}
      {modal === 'out' && <ReasonModal title={`Take ${s.number} out of service`} confirm="Take out of service" danger field="outOfServiceReason" label="Reason"
        placeholder="e.g. Pillar repair until month end" intro={a ? 'It stays allocated, but guards will not assign it and it is not offered for new allocations.' : 'Guards will not assign it and it is not offered for allocations.'}
        loading={patch.isPending} error={patch.error} onClose={() => setModal(null)}
        onConfirm={(r) => patch.mutate({ operationalStatus: 'OUT_OF_SERVICE', outOfServiceReason: r }, { onSuccess: () => setModal(null) })} />}
      {dialog}
    </Drawer>
  );
}

function SlotFormModal({ area, slot, onClose }: { area: ParkingArea; slot?: ParkingSlot; onClose: () => void }) {
  const types = areaSlotTypes(area);
  const [form, setForm] = useState({ number: slot?.number ?? `${area.code}-`, vehicleType: slot?.vehicleType ?? types[0], usage: slot?.usage ?? area.usage, notes: slot?.notes ?? '' });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const numberError = form.number && !/^[A-Za-z0-9-]{1,20}$/.test(form.number) ? '1–20 letters, digits or hyphens' : undefined;
  const save = useAction(() => slot
    ? http.patch<ParkingSlot>(`/parking/slots/${slot.id}`, { number: form.number !== slot.number ? form.number.toUpperCase() : undefined, vehicleType: form.vehicleType, usage: form.usage, notes: form.notes.trim() })
    : http.post<ParkingSlot>('/parking/slots', { areaId: area.id, number: form.number.toUpperCase(), vehicleType: form.vehicleType, usage: form.usage, notes: form.notes.trim() || undefined }),
  { invalidate: PARKING_INVALIDATE, success: (s) => `Slot ${s.number} ${slot ? 'updated' : 'added'}` });
  const err = fieldErrors(save.error);
  return (
    <Modal title={slot ? `Edit slot ${slot.number}` : `Add slot to ${area.name}`} onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={!form.number || !!numberError} loading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>{slot ? 'Save' : 'Add slot'}</Button>
    </>}>
      <div className="form-grid">
        <Field label="Slot number" error={err.number ?? numberError} hint="Unique in the area"><Input value={form.number} maxLength={20} onChange={(e) => set('number', e.target.value.toUpperCase())} /></Field>
        <Field label="Vehicle type" error={err.vehicleType} hint={`${area.name} takes ${area.vehicleTypes.map((t) => VEHICLE_TYPE_LABELS[t].toLowerCase()).join(', ')}`}>
          <Select value={form.vehicleType} onChange={(e) => set('vehicleType', e.target.value as VehicleType)} options={enumOptions(types, VEHICLE_TYPE_LABELS)} />
        </Field>
        <Field label="Intended use" error={err.usage} hint={`Area default: ${USAGE_LABELS[area.usage]}`}><Select value={form.usage} onChange={(e) => set('usage', e.target.value as ParkingUsage)} options={usageOptions(USAGES)} /></Field>
      </div>
      <Field label="Notes (optional)" error={err.notes}><Textarea rows={2} maxLength={200} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="e.g. EV charging point" /></Field>
      {slot?.allocated && form.usage !== slot.usage && <p className="muted small top-gap">The slot is allocated now; changing its use does not end that allocation.</p>}
      <FormError error={save.error} />
    </Modal>
  );
}

function BulkSlotsModal({ area, onClose }: { area: ParkingArea; onClose: () => void }) {
  const types = areaSlotTypes(area);
  const [form, setForm] = useState({ prefix: `${area.code}-`, from: '1', to: '20', padding: '3', vehicleType: types[0], usage: area.usage });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const from = Number(form.from), to = Number(form.to), pad = Number(form.padding);
  const n = Number.isInteger(from) && Number.isInteger(to) && to >= from ? to - from + 1 : 0;
  const label = (i: number) => `${form.prefix.toUpperCase()}${String(i).padStart(pad || 1, '0')}`;
  const problem = !/^[A-Za-z0-9-]{0,10}$/.test(form.prefix) ? 'Prefix: up to 10 letters, digits or hyphens' : !n ? 'The last number must not be lower than the first' : n > 500 ? 'At most 500 slots at a time' : undefined;
  const create = useAction(() => http.post<ParkingSlot[]>('/parking/slots/bulk', {
    areaId: area.id, prefix: form.prefix.toUpperCase(), from, to, padding: pad, vehicleType: form.vehicleType, usage: form.usage,
  }), { invalidate: PARKING_INVALIDATE, success: (xs) => `${xs.length} slots created in ${area.name}` });
  const err = fieldErrors(create.error);
  return (
    <Modal title={`Bulk add slots to ${area.name}`} onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={!!problem} loading={create.isPending} onClick={() => create.mutate(undefined, { onSuccess: onClose })}>Create {n || ''} slots</Button>
    </>}>
      <div className="form-grid">
        <Field label="Prefix" error={err.prefix}><Input value={form.prefix} maxLength={10} onChange={(e) => set('prefix', e.target.value.toUpperCase())} /></Field>
        <Field label="Digits" error={err.padding} hint="Zero-padding, 1–4"><Select value={form.padding} onChange={(e) => set('padding', e.target.value)} options={['1', '2', '3', '4'].map((d) => ({ value: d, label: d }))} /></Field>
        <Field label="First number" error={err.from}><Input type="number" min={0} max={9999} value={form.from} onChange={(e) => set('from', e.target.value)} /></Field>
        <Field label="Last number" error={err.to}><Input type="number" min={0} max={9999} value={form.to} onChange={(e) => set('to', e.target.value)} /></Field>
        <Field label="Vehicle type" error={err.vehicleType}><Select value={form.vehicleType} onChange={(e) => set('vehicleType', e.target.value as VehicleType)} options={enumOptions(types, VEHICLE_TYPE_LABELS)} /></Field>
        <Field label="Intended use" error={err.usage}><Select value={form.usage} onChange={(e) => set('usage', e.target.value as ParkingUsage)} options={usageOptions(USAGES)} /></Field>
      </div>
      <p className="muted small top-gap">{problem ?? <>Creates <code>{label(from)}</code>{n > 1 && <> … <code>{label(to)}</code></>} ({n} slot{n > 1 ? 's' : ''}). Nothing is created if any of these numbers already exists.</>}</p>
      <FormError error={create.error} />
    </Modal>
  );
}
