import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';
import { useAction, usePaged } from '../api/hooks';
import type { BulkCreateFlatsResponse, Flat, Tower } from '../api/types';
import {
  Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, PagedTable, SearchInput, Select, Spinner, StatusBadge,
  fieldErrors, useConfirm, type Column,
} from '../components/ui';
import { Icon } from '../components/icons';

export function FlatsPage() {
  const towers = useQuery({ queryKey: ['towers'], queryFn: () => http.get<Tower[]>('/towers') });
  const [towerId, setTowerId] = useState('');
  const [q, setQ] = useState('');
  const [modal, setModal] = useState<'tower' | 'bulk' | null>(null);
  const { query, setPage } = usePaged<Flat>('flats', '/flats', { towerId: towerId || undefined, q: q || undefined }, 20);
  const { confirm, dialog } = useConfirm();
  const toggle = useAction((f: Flat) => http.patch<Flat>(`/flats/${f.id}/status`, { status: f.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
    { invalidate: ['flats', 'society-flats'], success: (f) => `${f.label} is now ${f.status.toLowerCase()}` });

  const columns: Column<Flat>[] = [
    { key: 'label', header: 'Flat', render: (f) => <strong>{f.label}</strong> },
    { key: 'floor', header: 'Floor', render: (f) => (f.floorNumber === 0 ? 'Ground' : f.floorNumber) },
    { key: 'type', header: 'Type', render: (f) => f.flatType ?? '—' },
    { key: 'area', header: 'Area', render: (f) => (f.areaSqft ? `${f.areaSqft} sq ft` : '—') },
    { key: 'occ', header: 'Occupants', render: (f) => f.occupants.length
      ? f.occupants.map((o) => <div key={o.membershipId}>{o.name} <span className="muted small">· {o.occupancy === 'OWNER' ? 'Owner' : 'Tenant'}{o.status === 'PENDING' ? ' (pending)' : ''}</span></div>)
      : <span className="muted">Vacant</span> },
    { key: 'status', header: 'Status', render: (f) => <StatusBadge status={f.status} /> },
    { key: 'a', header: '', className: 'right', render: (f) => (
      <Button variant="ghost" onClick={async () => (await confirm(f.status === 'ACTIVE' ? `Deactivate ${f.label}?` : `Activate ${f.label}?`,
        f.status === 'ACTIVE' ? 'Guards will no longer be able to choose this flat for visitors or deliveries.' : 'The flat becomes available again.',
        { confirm: f.status === 'ACTIVE' ? 'Deactivate' : 'Activate', danger: f.status === 'ACTIVE' })) && toggle.mutate(f)}>
        {f.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
      </Button>) },
  ];

  return (
    <>
      <PageHeader title="Towers & flats" subtitle="The building structure guards and residents pick from."
        actions={<>
          <Button icon="plus" onClick={() => setModal('tower')}>Add tower</Button>
          <Button variant="primary" icon="building" onClick={() => setModal('bulk')} disabled={!towers.data?.length}>Create flats</Button>
        </>} />
      {towers.isLoading ? <Spinner /> : towers.error ? <ErrorState error={towers.error} /> : (
        <div className="tower-grid">
          {towers.data!.map((t) => (
            <button key={t.id} className={`tower-card ${towerId === t.id ? 'selected' : ''}`} onClick={() => setTowerId(towerId === t.id ? '' : t.id)}>
              <div className="tower-code">{t.code}</div>
              <div>
                <strong>{t.name}</strong>
                <div className="muted small">{t.floorCount ?? '?'} floors{t.wings.length ? ` · ${t.wings.length} wings` : ''}</div>
              </div>
              {t.status === 'INACTIVE' && <StatusBadge status="INACTIVE" />}
            </button>
          ))}
          {!towers.data!.length && <EmptyState icon="building" title="No towers yet">Add a tower, then create its flats.</EmptyState>}
        </div>
      )}
      <Card pad={false}>
        <div className="toolbar">
          <Select value={towerId} onChange={(e) => setTowerId(e.target.value)} placeholder="All towers" options={(towers.data ?? []).map((t) => ({ value: t.id, label: t.name }))} aria-label="Tower" />
          <SearchInput value={q} onChange={setQ} placeholder="Flat number or resident" />
        </div>
        <PagedTable query={query} columns={columns} onPage={setPage} empty={<EmptyState icon="building" title="No flats match" />} />
      </Card>
      {modal === 'tower' && <TowerModal onClose={() => setModal(null)} />}
      {modal === 'bulk' && towers.data && <BulkFlatsModal towers={towers.data} defaultTower={towerId} onClose={() => setModal(null)} />}
      {dialog}
    </>
  );
}

function TowerModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ code: '', name: '', floorCount: '' });
  const create = useAction(() => http.post<Tower>('/towers', { code: form.code, name: form.name || `Tower ${form.code}`, floorCount: form.floorCount ? Number(form.floorCount) : undefined }),
    { invalidate: ['towers'], success: (t) => `${t.name} added` });
  const err = fieldErrors(create.error);
  return (
    <Modal title="Add tower" onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={create.isPending} onClick={() => create.mutate(undefined, { onSuccess: onClose })}>Add tower</Button>
    </>}>
      <div className="form-grid">
        <Field label="Code" error={err.code} hint="Short code shown in flat labels, e.g. D"><Input value={form.code} maxLength={10} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} /></Field>
        <Field label="Name" error={err.name}><Input value={form.name} placeholder={form.code ? `Tower ${form.code}` : 'Tower D'} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Floors" error={err.floorCount}><Input type="number" min={0} max={200} value={form.floorCount} onChange={(e) => setForm({ ...form, floorCount: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function BulkFlatsModal({ towers, defaultTower, onClose }: { towers: Tower[]; defaultTower: string; onClose: () => void }) {
  const [form, setForm] = useState({ towerId: defaultTower || towers[0]?.id || '', fromFloor: '1', toFloor: '10', unitsPerFloor: '4', flatType: '' });
  const [result, setResult] = useState<BulkCreateFlatsResponse | null>(null);
  const create = useAction(() => http.post<BulkCreateFlatsResponse>('/flats/bulk', {
    towerId: form.towerId, fromFloor: Number(form.fromFloor), toFloor: Number(form.toFloor), unitsPerFloor: Number(form.unitsPerFloor), flatType: form.flatType || undefined,
  }), { invalidate: ['flats', 'towers', 'society-flats'] });
  const total = Math.max(0, (Number(form.toFloor) - Number(form.fromFloor) + 1) * Number(form.unitsPerFloor));
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <Modal title="Create flats" onClose={onClose} footer={result ? <Button variant="primary" onClick={onClose}>Done</Button> : <>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={create.isPending} disabled={!total} onClick={() => create.mutate(undefined, { onSuccess: setResult })}>Create up to {total} flats</Button>
    </>}>
      {result ? (
        <div className="center-state">
          <div className="empty-icon tone-good"><Icon name="check" size={22} /></div>
          <strong>{result.created} flats created</strong>
          {result.skipped > 0 && <span className="muted">{result.skipped} already existed and were skipped ({result.skippedNumbers.slice(0, 8).join(', ')}{result.skipped > 8 ? '…' : ''}).</span>}
        </div>
      ) : (
        <>
          <div className="form-grid">
            <Field label="Tower"><Select value={form.towerId} onChange={set('towerId')} options={towers.map((t) => ({ value: t.id, label: t.name }))} /></Field>
            <Field label="Flat type (optional)"><Input value={form.flatType} placeholder="2BHK" onChange={set('flatType')} /></Field>
            <Field label="From floor" hint="0 = ground, -1 = basement"><Input type="number" min={-5} max={200} value={form.fromFloor} onChange={set('fromFloor')} /></Field>
            <Field label="To floor"><Input type="number" min={-5} max={200} value={form.toFloor} onChange={set('toFloor')} /></Field>
            <Field label="Units per floor"><Input type="number" min={1} max={50} value={form.unitsPerFloor} onChange={set('unitsPerFloor')} /></Field>
          </div>
          <p className="muted small">Flats are numbered floor + unit: floor 12, unit 4 → <code>1204</code>. Numbers that already exist are skipped.</p>
        </>
      )}
    </Modal>
  );
}
