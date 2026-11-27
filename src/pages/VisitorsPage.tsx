import { useState } from 'react';
import { usePaged } from '../api/hooks';
import type { Visitor } from '../api/types';
import { Card, Drawer, EmptyState, InfoList, PageHeader, PagedTable, SearchInput, StatusBadge, Tabs, Tag, type Column } from '../components/ui';
import { fmtDateTime, humanize } from '../format';
import { Timeline } from '../components/Timeline';

type Scope = 'INSIDE' | 'PENDING' | 'EXPECTED' | 'HISTORY' | '';

export function VisitorsPage() {
  const [scope, setScope] = useState<Scope>('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Visitor | null>(null);
  const { query, setPage } = usePaged<Visitor>('visitors', '/visitors', { scope: scope || undefined, q: q || undefined }, 20);

  const columns: Column<Visitor>[] = [
    { key: 'name', header: 'Visitor', render: (v) => <div><strong>{v.name}</strong><div className="muted small">{humanize(v.type)}{v.guestCount > 1 ? ` · ${v.guestCount} guests` : ''}</div></div> },
    { key: 'flat', header: 'Flat', render: (v) => v.flat.label },
    { key: 'src', header: 'Source', render: (v) => <Tag>{v.source === 'INVITATION' ? 'Invited' : 'Walk-in'}</Tag> },
    { key: 'gate', header: 'Gate', render: (v) => v.gate?.name ?? '—' },
    { key: 'in', header: 'Entry', render: (v) => fmtDateTime(v.entryAt) },
    { key: 'out', header: 'Exit', render: (v) => fmtDateTime(v.exitAt) },
    { key: 'status', header: 'Status', render: (v) => <StatusBadge status={v.status} /> },
  ];

  return (
    <>
      <PageHeader title="Visitors" subtitle="Gate log of walk-ins and invited guests. Guards record entries in the SafeGate app." />
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={scope} onChange={setScope} options={[
            { value: '', label: 'All' }, { value: 'INSIDE', label: 'Inside now' }, { value: 'PENDING', label: 'Awaiting approval' },
            { value: 'EXPECTED', label: 'Expected' }, { value: 'HISTORY', label: 'History' },
          ]} />
          <SearchInput value={q} onChange={setQ} placeholder="Name, mobile, flat or vehicle" />
        </div>
        <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={setSelected} empty={<EmptyState icon="userCheck" title="No visitors here" />} />
      </Card>
      {selected && (
        <Drawer title={selected.name} subtitle={`${humanize(selected.type)} visiting ${selected.flat.label}`} onClose={() => setSelected(null)}>
          <InfoList items={[
            ['Status', <StatusBadge key="status" status={selected.status} />], ['Mobile', selected.mobile], ['Purpose', selected.purpose],
            ['Vehicle', selected.vehicleNumber], ['Gate', selected.gate?.name], ['Requested', fmtDateTime(selected.requestedAt)],
            ['Decided by', selected.decidedBy], ['Rejection reason', selected.rejectionReason], ['Entry', fmtDateTime(selected.entryAt)],
            ['Exit', fmtDateTime(selected.exitAt)], ['Pass code', selected.passCode],
            ['Valid', selected.validFrom ? `${fmtDateTime(selected.validFrom)} – ${fmtDateTime(selected.validUntil)}` : null],
          ]} />
          <h3>History</h3>
          <Timeline events={selected.history} />
        </Drawer>
      )}
    </>
  );
}
