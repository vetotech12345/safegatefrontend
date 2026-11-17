import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { http } from '../api/client';
import { useAction } from '../api/hooks';
import { PARKING_INVALIDATE, USAGES, USAGE_LABELS, VEHICLE_TYPES, VEHICLE_TYPE_LABELS, usageOptions, useParkingQuery } from '../api/parkingApi';
import type { ParkingArea, ParkingUsage, VehicleType } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { FormError } from '../components/parking/ParkingForms';
import { ParkingStatusBadge } from '../components/parking/ParkingStatusBadge';
import { Meter } from '../components/parking/ParkingStats';
import {
  Button, Card, DataTable, Drawer, EmptyState, ErrorState, Field, InfoList, Input, Modal, PageHeader, Select, Spinner, StatTile, Tabs, Tag, Textarea,
  fieldErrors, useConfirm, type Column,
} from '../components/ui';
import { fmtDateTime } from '../format';

export function ParkingAreasPage() {
  const nav = useNavigate();
  const [show, setShow] = useState<'ACTIVE' | 'ALL'>('ALL');
  const [editing, setEditing] = useState<ParkingArea | 'new' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const areas = useParkingQuery<ParkingArea[]>(['areas', 'all'], '/parking/areas', { includeInactive: true });
  const { confirm, dialog } = useConfirm();
  const toggle = useAction((a: ParkingArea) => http.patch<ParkingArea>(`/parking/areas/${a.id}`, { status: a.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
    { invalidate: PARKING_INVALIDATE, success: (a) => `${a.name} is now ${a.status === 'ACTIVE' ? 'active' : 'inactive'}` });
  const askToggle = async (a: ParkingArea) => (await confirm(a.status === 'ACTIVE' ? `Deactivate ${a.name}?` : `Activate ${a.name}?`,
    a.status === 'ACTIVE'
      ? `Its ${a.totalSlots} slots can no longer be allocated or assigned at the gate. Existing allocations and history are kept.`
      : 'Its slots can be allocated and assigned again.',
    { confirm: a.status === 'ACTIVE' ? 'Deactivate' : 'Activate', danger: a.status === 'ACTIVE' })) && toggle.mutate(a);

  const rows = (areas.data ?? []).filter((a) => show === 'ALL' || a.status === 'ACTIVE');
  const active = (areas.data ?? []).filter((a) => a.status === 'ACTIVE');
  const sum = (k: 'totalSlots' | 'availableSlots' | 'occupiedSlots' | 'outOfServiceSlots') => active.reduce((n, a) => n + a[k], 0);
  const opened = areas.data?.find((a) => a.id === openId) ?? null;

  const columns: Column<ParkingArea>[] = [
    { key: 'n', header: 'Area', render: (a) => <div className="cell-main"><strong>{a.name}</strong><div className="muted small">{a.code}{a.level ? ` · level ${a.level}` : ''}</div></div> },
    { key: 'u', header: 'Parking category', render: (a) => <Tag>{USAGE_LABELS[a.usage]}</Tag> },
    { key: 't', header: 'Vehicle types', render: (a) => <span className="small">{a.vehicleTypes.map((t) => VEHICLE_TYPE_LABELS[t]).join(', ')}</span> },
    { key: 's', header: 'Slots', render: (a) => (
      <div><strong>{a.totalSlots}</strong> <span className="muted small">slots</span>
        <div className="muted small">{a.availableSlots} free · {a.occupiedSlots} occupied{a.outOfServiceSlots ? ` · ${a.outOfServiceSlots} out of service` : ''}</div>
      </div>) },
    { key: 'st', header: 'Status', render: (a) => <ParkingStatusBadge status={a.status} /> },
    { key: 'a', header: '', className: 'right', render: (a) => (
      <div className="row gap-xs nowrap" onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" icon="grid" onClick={() => nav(`/parking/slots?area=${a.id}`)}>Slots</Button>
        <Button variant="ghost" icon="edit" onClick={() => setEditing(a)} aria-label={`Edit ${a.name}`} />
      </div>) },
  ];

  return (
    <>
      <PageHeader title="Parking areas" subtitle="Basements, open parking, visitor and paid bays, society-reserved parking. Each area belongs to the selected society only."
        actions={<Button variant="primary" icon="plus" onClick={() => setEditing('new')}>Add area</Button>} />
      <div className="stats">
        <StatTile icon="layers" label="Active areas" value={areas.data ? active.length : '—'} hint={areas.data && areas.data.length > active.length ? `${areas.data.length - active.length} inactive` : undefined} />
        <StatTile icon="parking" label="Slots in active areas" value={areas.data ? sum('totalSlots') : '—'} onClick={() => nav('/parking/slots')} />
        <StatTile icon="check" label="Available now" value={areas.data ? sum('availableSlots') : '—'} tone="good" />
        <StatTile icon="alert" label="Out of service" value={areas.data ? sum('outOfServiceSlots') : '—'} tone={sum('outOfServiceSlots') ? 'warning' : 'neutral'} />
      </div>
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={show} onChange={setShow} options={[{ value: 'ALL', label: 'All areas' }, { value: 'ACTIVE', label: 'Active only' }]} />
        </div>
        {areas.isLoading ? <Spinner /> : areas.error ? <ErrorState error={areas.error} onRetry={() => areas.refetch()} /> : (
          <DataTable rows={rows} columns={columns} onRowClick={(a) => setOpenId(a.id)}
            empty={<EmptyState icon="layers" title="No parking areas yet">Add an area (for example Basement 1), then create its slots.</EmptyState>} />
        )}
      </Card>
      {opened && (
        <Drawer title={opened.name} subtitle={`${opened.code}${opened.level ? ` · level ${opened.level}` : ''} · ${USAGE_LABELS[opened.usage]}`} onClose={() => setOpenId(null)}>
          {opened.notes && <p>{opened.notes}</p>}
          <InfoList items={[
            ['Status', <ParkingStatusBadge key="s" status={opened.status} />], ['Parking category', USAGE_LABELS[opened.usage]],
            ['Vehicle types', opened.vehicleTypes.map((t) => VEHICLE_TYPE_LABELS[t]).join(', ')], ['Society reserved', opened.reserved ? 'Yes' : 'No'],
            ['Slots', opened.totalSlots], ['Occupied now', opened.occupiedSlots], ['Out of service', opened.outOfServiceSlots],
            ['Updated', fmtDateTime(opened.updatedAt)],
          ]} />
          <div className="top-gap"><Meter label="Available now" value={opened.availableSlots} total={opened.totalSlots - opened.outOfServiceSlots} hint="Of the in-service slots: free, not allocated, not reserved" /></div>
          <div className="panel">
            <div className="row gap-xs wrap">
              <Button variant="primary" icon="grid" onClick={() => nav(`/parking/slots?area=${opened.id}`)}>View slots</Button>
              <Button icon="edit" onClick={() => setEditing(opened)}>Edit</Button>
              <Button variant="ghost" loading={toggle.isPending} onClick={() => askToggle(opened)}>{opened.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Button>
            </div>
          </div>
        </Drawer>
      )}
      {editing && <AreaFormModal area={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {dialog}
    </>
  );
}

function AreaFormModal({ area, onClose }: { area?: ParkingArea; onClose: () => void }) {
  const { societies, societyId } = useAuth();
  const [form, setForm] = useState({
    code: area?.code ?? '', name: area?.name ?? '', level: area?.level ?? '', usage: area?.usage ?? 'RESIDENT' as ParkingUsage,
    vehicleTypes: area?.vehicleTypes ?? ['CAR'] as VehicleType[], description: area?.notes ?? '',
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const save = useAction(() => area
    ? http.patch<ParkingArea>(`/parking/areas/${area.id}`, { name: form.name.trim(), level: form.level.trim(), usage: form.usage, vehicleTypes: form.vehicleTypes, description: form.description.trim() })
    : http.post<ParkingArea>('/parking/areas', { code: form.code.trim().toUpperCase(), name: form.name.trim(), level: form.level.trim() || undefined, usage: form.usage, vehicleTypes: form.vehicleTypes, description: form.description.trim() || undefined }),
  { invalidate: PARKING_INVALIDATE, success: (a) => `${a.name} ${area ? 'updated' : 'added'}` });
  const err = fieldErrors(save.error);
  const codeError = !area && form.code && !/^[A-Za-z0-9-]{1,20}$/.test(form.code) ? '1–20 letters, digits or hyphens' : undefined;
  const missing = (!area && !form.code) || !form.name.trim() || !form.vehicleTypes.length || !!codeError;
  return (
    <Modal title={area ? `Edit ${area.name}` : 'Add parking area'} onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={missing} loading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>{area ? 'Save' : 'Add area'}</Button>
    </>}>
      <p className="modal-intro muted">Society: <strong>{societies.find((s) => s.societyId === societyId)?.societyName ?? '—'}</strong></p>
      <div className="form-grid">
        <Field label="Code" error={err.code ?? codeError} hint={area ? 'Fixed once created' : 'Short code, e.g. B1'}><Input value={form.code} maxLength={20} disabled={!!area} onChange={(e) => set('code', e.target.value.toUpperCase())} /></Field>
        <Field label="Name" error={err.name}><Input value={form.name} maxLength={60} placeholder="Basement 1" onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Level (optional)" error={err.level}><Input value={form.level} maxLength={20} placeholder="B1, G, P2…" onChange={(e) => set('level', e.target.value)} /></Field>
        <Field label="Parking category" error={err.usage} hint="Slots inherit it unless set per slot"><Select value={form.usage} onChange={(e) => set('usage', e.target.value as ParkingUsage)} options={usageOptions(USAGES)} /></Field>
      </div>
      <fieldset className="checks">
        <legend className="field-label">Allowed vehicle types</legend>
        {VEHICLE_TYPES.map((t) => (
          <label key={t} className="check"><input type="checkbox" checked={form.vehicleTypes.includes(t)}
            onChange={(e) => set('vehicleTypes', e.target.checked ? [...form.vehicleTypes, t] : form.vehicleTypes.filter((x) => x !== t))} />{VEHICLE_TYPE_LABELS[t]}</label>
        ))}
      </fieldset>
      {(err.vehicleTypes || !form.vehicleTypes.length) && <span className="field-error">{err.vehicleTypes ?? 'Choose at least one vehicle type'}</span>}
      <Field label="Description (optional)" error={err.description}><Textarea rows={2} maxLength={300} value={form.description} onChange={(e) => set('description', e.target.value)} /></Field>
      <FormError error={save.error} />
    </Modal>
  );
}
