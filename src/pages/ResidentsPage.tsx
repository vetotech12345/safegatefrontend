import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';
import { useAction, usePaged } from '../api/hooks';
import type { Occupancy, Resident, ResidentStatus, Tower } from '../api/types';
import { FlatPicker } from '../components/FlatPicker';
import {
  Button, Card, Drawer, EmptyState, Field, InfoList, Input, Modal, PageHeader, PagedTable, SearchInput, Select, StatusBadge, Tabs,
  fieldErrors, useConfirm, type Column,
} from '../components/ui';
import { fmtDate, fmtRelative } from '../format';

const STATUS_TABS: { value: '' | ResidentStatus; label: string }[] = [
  { value: '', label: 'All' }, { value: 'PENDING', label: 'Pending' }, { value: 'ACTIVE', label: 'Active' }, { value: 'ENDED', label: 'Moved out' },
  { value: 'REJECTED', label: 'Rejected' },
];

export function ResidentsPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') ?? '') as '' | ResidentStatus;
  const [q, setQ] = useState('');
  const [towerId, setTowerId] = useState('');
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<Resident | null>(null);
  const towers = useQuery({ queryKey: ['towers'], queryFn: () => http.get<Tower[]>('/towers') });
  const { query, setPage } = usePaged<Resident>('residents', '/residents', { status: status || undefined, q: q || undefined, towerId: towerId || undefined });
  const { confirm, dialog } = useConfirm();

  const approve = useAction((r: Resident) => http.post<Resident>(`/residents/${r.id}/approve`), { invalidate: ['residents', 'flats'], success: (r) => `${r.name} approved for ${r.flat.label}` });
  const reject = useAction((r: Resident) => http.post<Resident>(`/residents/${r.id}/reject`, { reason: 'Rejected by society office' }), { invalidate: ['residents'], success: 'Request rejected' });
  const end = useAction((r: Resident) => http.post<Resident>(`/residents/${r.id}/end`, { reason: 'Moved out' }), { invalidate: ['residents', 'flats'], success: (r) => `${r.name} marked as moved out` });

  const actions = (r: Resident) => (
    <div className="row gap-xs" onClick={(e) => e.stopPropagation()}>
      {r.status === 'PENDING' && <>
        <Button variant="primary" icon="check" onClick={() => approve.mutate(r)} loading={approve.isPending && approve.variables?.id === r.id}>Approve</Button>
        <Button variant="ghost" onClick={async () => (await confirm('Reject request?', `${r.name} won't get access to ${r.flat.label}.`, { confirm: 'Reject', danger: true })) && reject.mutate(r)}>Reject</Button>
      </>}
      {r.status === 'ACTIVE' && (
        <Button variant="ghost" onClick={async () => (await confirm('Mark as moved out?', `${r.name} will lose access to ${r.flat.label}. The record is kept in occupancy history.`, { confirm: 'Move out', danger: true })) && end.mutate(r)}>Move out</Button>
      )}
    </div>
  );

  const columns: Column<Resident>[] = [
    { key: 'name', header: 'Resident', render: (r) => <div><strong>{r.name}</strong><div className="muted small">+91 {r.mobile}</div></div> },
    { key: 'flat', header: 'Flat', render: (r) => r.flat.label },
    { key: 'occ', header: 'Type', render: (r) => (r.occupancy === 'OWNER' ? 'Owner' : 'Tenant') },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'since', header: 'Since', render: (r) => (r.status === 'PENDING' ? `Requested ${fmtRelative(r.createdAt)}` : fmtDate(r.startDate)) },
    { key: 'actions', header: '', className: 'right', render: actions },
  ];

  return (
    <>
      <PageHeader title="Residents" subtitle="Owners and tenants of each flat. Approve requests raised from the app." actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add resident</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={status} onChange={(v) => setParams(v ? { status: v } : {})} options={STATUS_TABS} />
          <div className="row gap-s grow-end">
            <Select value={towerId} onChange={(e) => setTowerId(e.target.value)} placeholder="All towers"
              options={(towers.data ?? []).map((t) => ({ value: t.id, label: t.name }))} aria-label="Tower" />
            <SearchInput value={q} onChange={setQ} placeholder="Name, mobile or flat" />
          </div>
        </div>
        <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={setSelected}
          empty={<EmptyState icon="users" title="No residents found">{q ? 'Try a different search.' : status === 'PENDING' ? 'No requests waiting for approval.' : undefined}</EmptyState>} />
      </Card>
      {adding && <AddResidentModal onClose={() => setAdding(false)} />}
      {selected && (
        <Drawer title={selected.name} subtitle={`${selected.flat.label} · ${selected.occupancy === 'OWNER' ? 'Owner' : 'Tenant'}`} onClose={() => setSelected(null)}>
          <InfoList items={[
            ['Status', <StatusBadge key="status" status={selected.status} />], ['Mobile', `+91 ${selected.mobile}`], ['Email', selected.email],
            ['Primary resident', selected.primary ? 'Yes' : 'No'], ['Start date', fmtDate(selected.startDate)],
            ['End date', fmtDate(selected.endDate)], ['End reason', selected.endReason], ['Approved', fmtDate(selected.approvedAt)],
          ]} />
          <h3>Household members</h3>
          {selected.familyMembers.length ? (
            <ul className="list bordered">
              {selected.familyMembers.map((m) => <li key={m.id}><span>{m.name}</span><span className="muted small">{m.relation}{m.mobile ? ` · ${m.mobile}` : ''}</span></li>)}
            </ul>
          ) : <p className="muted small">None added.</p>}
        </Drawer>
      )}
      {dialog}
    </>
  );
}

function AddResidentModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ name: '', mobile: '', email: '', flatId: '', occupancy: 'OWNER' as Occupancy, startDate: '' });
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const create = useAction(() => http.post<Resident>('/residents', { ...form, email: form.email || undefined, startDate: form.startDate || undefined, countryCode: '+91' }),
    { invalidate: ['residents', 'flats'], success: (r) => `${r.name} added to ${r.flat.label}` });
  const err = fieldErrors(create.error);
  return (
    <Modal title="Add resident" onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={create.isPending} onClick={() => create.mutate(undefined, { onSuccess: onClose })}>Add resident</Button>
    </>}>
      <div className="form-grid">
        <Field label="Full name" error={err.name}><Input value={form.name} onChange={(e) => set('name')(e.target.value)} /></Field>
        <Field label="Mobile number" error={err.mobile} hint="They sign in to the app with this number">
          <Input inputMode="numeric" maxLength={10} value={form.mobile} onChange={(e) => set('mobile')(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="Flat" error={err.flatId}><FlatPicker value={form.flatId} onChange={set('flatId')} /></Field>
        <Field label="Occupancy" error={err.occupancy}>
          <Select value={form.occupancy} onChange={(e) => set('occupancy')(e.target.value)} options={[{ value: 'OWNER', label: 'Owner' }, { value: 'TENANT', label: 'Tenant' }]} />
        </Field>
        <Field label="Email (optional)" error={err.email}><Input type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} /></Field>
        <Field label="Move-in date (optional)" error={err.startDate}><Input type="date" value={form.startDate} onChange={(e) => set('startDate')(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
