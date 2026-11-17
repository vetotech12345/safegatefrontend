import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';
import { useAction, usePaged } from '../api/hooks';
import type { Assignment, Gate, GateType, Guard, GuardPermission, Page } from '../api/types';
import {
  Button, Card, DataTable, Drawer, EmptyState, ErrorState, Field, InfoList, Input, Modal, PageHeader, PagedTable, SearchInput, Select,
  Spinner, StatusBadge, Tag, enumOptions, fieldErrors, useConfirm, type Column,
} from '../components/ui';
import { fmtDate, fmtDateTime, fmtRelative, humanize } from '../format';

const PERMISSIONS: { value: GuardPermission; label: string }[] = [
  { value: 'VISITOR_ENTRY', label: 'Visitor entry' }, { value: 'DELIVERY_ENTRY', label: 'Delivery entry' }, { value: 'STAFF_ATTENDANCE', label: 'Staff attendance' },
  { value: 'VEHICLE_ENTRY', label: 'Vehicles & parking' },
];
const GATE_TYPES: GateType[] = ['MAIN', 'SERVICE', 'PEDESTRIAN', 'VEHICLE', 'OTHER'];

export function GuardsPage() {
  const [q, setQ] = useState('');
  const [modal, setModal] = useState<'guard' | 'gate' | null>(null);
  const [selected, setSelected] = useState<Guard | null>(null);
  const [assigning, setAssigning] = useState<Guard | null>(null);
  const gates = useQuery({ queryKey: ['gates'], queryFn: () => http.get<Gate[]>('/gates') });
  const { query, setPage } = usePaged<Guard>('guards', '/guards', { q: q || undefined });
  const { confirm, dialog } = useConfirm();
  const toggleGuard = useAction((g: Guard) => http.patch<Guard>(`/guards/${g.id}/status`, { status: g.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
    { invalidate: ['guards'], success: (g) => `${g.name} is now ${g.status.toLowerCase()}` });
  const toggleGate = useAction((g: Gate) => http.patch<Gate>(`/gates/${g.id}/status`, { status: g.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
    { invalidate: ['gates'], success: (g) => `${g.name} is now ${g.status.toLowerCase()}` });

  const columns: Column<Guard>[] = [
    { key: 'name', header: 'Guard', render: (g) => <div><strong>{g.name}</strong><div className="muted small">+91 {g.mobile}{g.employeeCode ? ` · ${g.employeeCode}` : ''}</div></div> },
    { key: 'gate', header: 'Gate & shift', render: (g) => g.assignment ? <div>{g.assignment.gate.name}<div className="muted small">{g.assignment.shiftLabel}</div></div> : <span className="muted">Not assigned</span> },
    { key: 'duty', header: 'Duty', render: (g) => g.status === 'INACTIVE' ? '—' : <div><StatusBadge status={g.onDuty ? 'ON_DUTY' : 'OFF_DUTY'} />{g.dutyChangedAt && <div className="muted small">since {fmtRelative(g.dutyChangedAt)}</div>}</div> },
    { key: 'perm', header: 'Permissions', render: (g) => <div className="tags">{g.permissions.map((p) => <Tag key={p}>{PERMISSIONS.find((x) => x.value === p)?.label}</Tag>)}</div> },
    { key: 'status', header: 'Account', render: (g) => <StatusBadge status={g.status} /> },
    { key: 'a', header: '', className: 'right', render: (g) => (
      <div className="row gap-xs" onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" onClick={() => setAssigning(g)} disabled={g.status === 'INACTIVE'}>Assign</Button>
        <Button variant="ghost" onClick={async () => (await confirm(g.status === 'ACTIVE' ? `Deactivate ${g.name}?` : `Reactivate ${g.name}?`,
          g.status === 'ACTIVE' ? 'They lose access to all gates immediately.' : 'They can sign in to the guard app again.',
          { confirm: g.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate', danger: g.status === 'ACTIVE' })) && toggleGuard.mutate(g)}>
          {g.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
        </Button>
      </div>) },
  ];

  return (
    <>
      <PageHeader title="Guards & gates" subtitle="Security staff, their gate assignments and permissions."
        actions={<><Button icon="plus" onClick={() => setModal('gate')}>Add gate</Button><Button variant="primary" icon="plus" onClick={() => setModal('guard')}>Add guard</Button></>} />
      <Card title="Gates" pad={false}>
        {gates.isLoading ? <Spinner /> : gates.error ? <ErrorState error={gates.error} /> : (
          <DataTable rows={gates.data!} empty={<EmptyState icon="door" title="No gates yet" />} columns={[
            { key: 'n', header: 'Gate', render: (g) => <strong>{g.name}</strong> },
            { key: 't', header: 'Type', render: (g) => humanize(g.gateType) },
            { key: 'g', header: 'Guards assigned', render: (g) => query.data?.content.filter((x) => x.assignment?.gate.id === g.id).map((x) => x.name).join(', ') || '—' },
            { key: 's', header: 'Status', render: (g) => <StatusBadge status={g.status} /> },
            { key: 'a', header: '', className: 'right', render: (g) => <Button variant="ghost" onClick={() => toggleGate.mutate(g)}>{g.status === 'ACTIVE' ? 'Close gate' : 'Reopen'}</Button> },
          ]} />
        )}
      </Card>
      <Card pad={false}>
        <div className="toolbar"><h2>Guards</h2><SearchInput value={q} onChange={setQ} placeholder="Name, mobile or code" /></div>
        <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={setSelected} empty={<EmptyState icon="shield" title="No guards found" />} />
      </Card>
      {modal === 'guard' && <GuardModal gates={gates.data ?? []} onClose={() => setModal(null)} />}
      {modal === 'gate' && <GateModal onClose={() => setModal(null)} />}
      {assigning && <AssignModal guard={assigning} gates={gates.data ?? []} onClose={() => setAssigning(null)} />}
      {selected && <GuardDrawer guard={selected} onClose={() => setSelected(null)} />}
      {dialog}
    </>
  );
}

function GuardDrawer({ guard, onClose }: { guard: Guard; onClose: () => void }) {
  const activity = useQuery({ queryKey: ['guard-activity', guard.id], queryFn: () => http.get<Page<{ at: string; kind: string; title: string; referenceId: string; status: string }>>(`/guards/${guard.id}/activity`, { size: 20 }) });
  return (
    <Drawer title={guard.name} subtitle={guard.agencyName ?? 'Security guard'} onClose={onClose}>
      <InfoList items={[
        ['Mobile', `+91 ${guard.mobile}`], ['Employee code', guard.employeeCode], ['Gate', guard.assignment?.gate.name], ['Shift', guard.assignment?.shiftLabel],
        ['On duty', guard.onDuty ? `Yes, since ${fmtDateTime(guard.dutyChangedAt)}` : 'No'], ['Joined', fmtDate(guard.createdAt)],
      ]} />
      <h3>Recent activity</h3>
      {activity.isLoading ? <Spinner /> : activity.data?.content.length ? (
        <ul className="timeline">
          {activity.data.content.map((a, i) => <li key={i}><div><strong>{a.title}</strong><div className="muted small">{humanize(a.kind)} · {fmtDateTime(a.at)}</div></div><StatusBadge status={a.status} /></li>)}
        </ul>
      ) : <p className="muted small">No recorded activity.</p>}
    </Drawer>
  );
}

function GuardModal({ gates, onClose }: { gates: Gate[]; onClose: () => void }) {
  const [form, setForm] = useState({ name: '', mobile: '', employeeCode: '', agencyName: '', gateId: '', shiftName: 'Day shift', shiftStart: '08:00', shiftEnd: '20:00' });
  const [perms, setPerms] = useState<GuardPermission[]>(PERMISSIONS.map((p) => p.value));
  const create = useAction(() => http.post<Guard>('/guards', {
    ...form, countryCode: '+91', permissions: perms, gateId: form.gateId || undefined,
    employeeCode: form.employeeCode || undefined, agencyName: form.agencyName || undefined,
  }), { invalidate: ['guards'], success: (g) => `${g.name} registered` });
  const err = fieldErrors(create.error);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: k === 'mobile' ? e.target.value.replace(/\D/g, '') : e.target.value });
  return (
    <Modal title="Add guard" wide onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={create.isPending} onClick={() => create.mutate(undefined, { onSuccess: onClose })}>Add guard</Button>
    </>}>
      <div className="form-grid">
        <Field label="Full name" error={err.name}><Input value={form.name} onChange={set('name')} /></Field>
        <Field label="Mobile number" error={err.mobile}><Input inputMode="numeric" maxLength={10} value={form.mobile} onChange={set('mobile')} /></Field>
        <Field label="Employee code (optional)"><Input value={form.employeeCode} onChange={set('employeeCode')} /></Field>
        <Field label="Agency (optional)"><Input value={form.agencyName} onChange={set('agencyName')} /></Field>
        <Field label="Gate (optional)"><Select value={form.gateId} onChange={set('gateId')} placeholder="Assign later" options={gates.filter((g) => g.status === 'ACTIVE').map((g) => ({ value: g.id, label: g.name }))} /></Field>
        {form.gateId && <>
          <Field label="Shift name"><Input value={form.shiftName} onChange={set('shiftName')} /></Field>
          <Field label="Shift start"><Input type="time" value={form.shiftStart} onChange={set('shiftStart')} /></Field>
          <Field label="Shift end"><Input type="time" value={form.shiftEnd} onChange={set('shiftEnd')} /></Field>
        </>}
      </div>
      <fieldset className="checks">
        <legend className="field-label">Permissions</legend>
        {PERMISSIONS.map((p) => (
          <label key={p.value} className="check">
            <input type="checkbox" checked={perms.includes(p.value)} onChange={(e) => setPerms(e.target.checked ? [...perms, p.value] : perms.filter((x) => x !== p.value))} />
            {p.label}
          </label>
        ))}
      </fieldset>
    </Modal>
  );
}

function AssignModal({ guard, gates, onClose }: { guard: Guard; gates: Gate[]; onClose: () => void }) {
  const a = guard.assignment;
  const [form, setForm] = useState({ gateId: a?.gate.id ?? '', shiftName: a?.shiftName ?? 'Day shift', shiftStart: a?.shiftStart?.slice(0, 5) ?? '08:00', shiftEnd: a?.shiftEnd?.slice(0, 5) ?? '20:00' });
  const assign = useAction(() => http.post<Assignment>(`/guards/${guard.id}/assignments`, form), { invalidate: ['guards'], success: (r) => `${guard.name} assigned to ${r.gate.name}` });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  return (
    <Modal title={`Assign ${guard.name}`} onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={!form.gateId} loading={assign.isPending} onClick={() => assign.mutate(undefined, { onSuccess: onClose })}>Save assignment</Button>
    </>}>
      <div className="form-grid">
        <Field label="Gate"><Select value={form.gateId} onChange={set('gateId')} placeholder="Select a gate" options={gates.filter((g) => g.status === 'ACTIVE').map((g) => ({ value: g.id, label: g.name }))} /></Field>
        <Field label="Shift name"><Input value={form.shiftName} onChange={set('shiftName')} /></Field>
        <Field label="Shift start"><Input type="time" value={form.shiftStart} onChange={set('shiftStart')} /></Field>
        <Field label="Shift end"><Input type="time" value={form.shiftEnd} onChange={set('shiftEnd')} /></Field>
      </div>
      <p className="muted small">This replaces the current assignment.</p>
    </Modal>
  );
}

function GateModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [gateType, setGateType] = useState<GateType>('MAIN');
  const create = useAction(() => http.post<Gate>('/gates', { name, gateType }), { invalidate: ['gates'], success: (g) => `${g.name} added` });
  return (
    <Modal title="Add gate" onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={create.isPending} onClick={() => create.mutate(undefined, { onSuccess: onClose })}>Add gate</Button>
    </>}>
      <div className="form-grid">
        <Field label="Name" error={fieldErrors(create.error).name}><Input value={name} placeholder="North Gate" onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Type"><Select value={gateType} onChange={(e) => setGateType(e.target.value as GateType)} options={enumOptions(GATE_TYPES)} /></Field>
      </div>
    </Modal>
  );
}
