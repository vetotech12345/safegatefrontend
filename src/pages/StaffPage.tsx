import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';
import { useAction, usePaged } from '../api/hooks';
import type { Page, Staff, StaffCategory } from '../api/types';
import { useFlatRefs } from '../components/FlatPicker';
import {
  Button, Card, Drawer, EmptyState, Field, InfoList, Input, Modal, PageHeader, PagedTable, SearchInput, Select, Spinner, StatusBadge, Tabs, Tag,
  enumOptions, fieldErrors, type Column,
} from '../components/ui';
import { fmtDate, fmtDateTime, fmtTime, humanize } from '../format';

const CATEGORIES: StaffCategory[] = ['MAID', 'DRIVER', 'COOK', 'CLEANER', 'OTHER'];
interface Attendance { id: string; checkInAt: string; checkOutAt: string | null; gate: { name: string } | null; recordedBy: string | null }

export function StaffPage() {
  const [presence, setPresence] = useState<'' | 'INSIDE' | 'OUTSIDE'>('');
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<Staff | null>(null);
  const { query, setPage } = usePaged<Staff>('staff', '/domestic-staff', { presence: presence || undefined, category: category || undefined, q: q || undefined });
  const toggle = useAction((s: Staff) => http.patch<Staff>(`/domestic-staff/${s.id}/status`, { status: s.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
    { invalidate: ['staff'], success: (s) => `${s.name} is now ${s.status.toLowerCase()}` });

  const columns: Column<Staff>[] = [
    { key: 'n', header: 'Name', render: (s) => <div><strong>{s.name}</strong><div className="muted small">{humanize(s.category)} · {s.passNumber ?? 'No pass'}</div></div> },
    { key: 'f', header: 'Works at', render: (s) => s.assignedFlats.length ? <div className="tags">{s.assignedFlats.map((f) => <Tag key={f.id}>{f.label}</Tag>)}</div> : <span className="muted">—</span> },
    { key: 'p', header: 'Presence', render: (s) => s.inside ? <div><StatusBadge status="INSIDE" label="Inside" /><div className="muted small">since {fmtTime(s.lastCheckInAt)}</div></div> : <span className="muted small">Last out {fmtDateTime(s.lastCheckOutAt)}</span> },
    { key: 's', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
    { key: 'a', header: '', className: 'right', render: (s) => <span onClick={(e) => e.stopPropagation()}><Button variant="ghost" onClick={() => toggle.mutate(s)}>{s.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}</Button></span> },
  ];

  return (
    <>
      <PageHeader title="Domestic staff" subtitle="Maids, drivers and cooks with gate passes." actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add staff</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={presence} onChange={setPresence} options={[{ value: '', label: 'All' }, { value: 'INSIDE', label: 'Inside now' }, { value: 'OUTSIDE', label: 'Outside' }]} />
          <div className="row gap-s grow-end">
            <Select value={category} onChange={(e) => setCategory(e.target.value)} placeholder="All roles" options={enumOptions(CATEGORIES)} aria-label="Role" />
            <SearchInput value={q} onChange={setQ} placeholder="Name, mobile or pass" />
          </div>
        </div>
        <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={setSelected} empty={<EmptyState icon="broom" title="No staff found" />} />
      </Card>
      {adding && <StaffModal onClose={() => setAdding(false)} />}
      {selected && <StaffDrawer staff={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

function StaffDrawer({ staff, onClose }: { staff: Staff; onClose: () => void }) {
  const att = useQuery({ queryKey: ['attendance', staff.id], queryFn: () => http.get<Page<Attendance>>(`/domestic-staff/${staff.id}/attendance`, { size: 15 }) });
  return (
    <Drawer title={staff.name} subtitle={humanize(staff.category)} onClose={onClose}>
      <InfoList items={[
        ['Mobile', staff.mobile], ['Pass number', staff.passNumber], ['Working since', fmtDate(staff.workingSince)],
        ['Flats', staff.assignedFlats.map((f) => f.label).join(', ') || '—'], ['Inside now', staff.inside ? 'Yes' : 'No'], ['Status', <StatusBadge key="status" status={staff.status} />],
      ]} />
      <h3>Attendance</h3>
      {att.isLoading ? <Spinner /> : att.data?.content.length ? (
        <table className="table compact">
          <thead><tr><th>Date</th><th>In</th><th>Out</th><th>Gate</th></tr></thead>
          <tbody>{att.data.content.map((a) => <tr key={a.id}><td>{fmtDate(a.checkInAt)}</td><td>{fmtTime(a.checkInAt)}</td><td>{a.checkOutAt ? fmtTime(a.checkOutAt) : <StatusBadge status="INSIDE" label="Inside" />}</td><td>{a.gate?.name ?? '—'}</td></tr>)}</tbody>
        </table>
      ) : <p className="muted small">No attendance recorded yet.</p>}
    </Drawer>
  );
}

function StaffModal({ onClose }: { onClose: () => void }) {
  const flats = useFlatRefs();
  const [form, setForm] = useState({ name: '', mobile: '', category: 'MAID' as StaffCategory, passNumber: '', workingSince: '' });
  const [flatIds, setFlatIds] = useState<string[]>([]);
  const [flatToAdd, setFlatToAdd] = useState('');
  const create = useAction(() => http.post<Staff>('/domestic-staff', { ...form, flatIds, passNumber: form.passNumber || undefined, workingSince: form.workingSince || undefined }),
    { invalidate: ['staff'], success: (s) => `${s.name} registered` });
  const err = fieldErrors(create.error);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: k === 'mobile' ? e.target.value.replace(/\D/g, '') : e.target.value });
  const label = (id: string) => flats.data?.find((f) => f.id === id)?.label ?? id;
  return (
    <Modal title="Add domestic staff" onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={create.isPending} onClick={() => create.mutate(undefined, { onSuccess: onClose })}>Add staff</Button>
    </>}>
      <div className="form-grid">
        <Field label="Full name" error={err.name}><Input value={form.name} onChange={set('name')} /></Field>
        <Field label="Mobile number" error={err.mobile}><Input inputMode="numeric" maxLength={10} value={form.mobile} onChange={set('mobile')} /></Field>
        <Field label="Role" error={err.category}><Select value={form.category} onChange={set('category')} options={enumOptions(CATEGORIES)} /></Field>
        <Field label="Pass number (optional)" hint="Generated if left empty"><Input value={form.passNumber} onChange={set('passNumber')} /></Field>
        <Field label="Working since (optional)"><Input type="date" value={form.workingSince} onChange={set('workingSince')} /></Field>
        <Field label="Works at flats">
          <div className="row gap-xs">
            <Select value={flatToAdd} onChange={(e) => setFlatToAdd(e.target.value)} placeholder="Select a flat"
              options={(flats.data ?? []).filter((f) => !flatIds.includes(f.id)).map((f) => ({ value: f.id, label: f.label }))} />
            <Button type="button" icon="plus" disabled={!flatToAdd} onClick={() => { setFlatIds([...flatIds, flatToAdd]); setFlatToAdd(''); }} aria-label="Add flat" />
          </div>
        </Field>
      </div>
      {flatIds.length > 0 && (
        <div className="tags">{flatIds.map((id) => <button key={id} className="tag removable" onClick={() => setFlatIds(flatIds.filter((x) => x !== id))}>{label(id)} ×</button>)}</div>
      )}
    </Modal>
  );
}
