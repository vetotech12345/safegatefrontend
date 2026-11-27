import { useState } from 'react';
import { usePaged } from '../api/hooks';
import type { Delivery } from '../api/types';
import { Card, Drawer, EmptyState, InfoList, PageHeader, PagedTable, SearchInput, StatusBadge, Tabs, type Column } from '../components/ui';
import { Timeline } from '../components/Timeline';
import { fmtDateTime, humanize } from '../format';

export function DeliveriesPage() {
  const [scope, setScope] = useState<'' | 'PENDING' | 'ACTIVE' | 'HISTORY'>('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Delivery | null>(null);
  const { query, setPage } = usePaged<Delivery>('deliveries', '/deliveries', { scope: scope || undefined, q: q || undefined }, 20);
  const columns: Column<Delivery>[] = [
    { key: 'c', header: 'Company', render: (d) => <div><strong>{d.company}</strong><div className="muted small">{humanize(d.category)}{d.packageCount > 1 ? ` · ${d.packageCount} packages` : ''}</div></div> },
    { key: 'f', header: 'Flat', render: (d) => d.flat.label },
    { key: 'a', header: 'Agent', render: (d) => d.agentName ?? '—' },
    { key: 'r', header: 'Arrived', render: (d) => fmtDateTime(d.requestedAt) },
    { key: 'ap', header: 'Approval', render: (d) => d.requiresApproval ? 'Resident' : 'Automatic' },
    { key: 's', header: 'Status', render: (d) => <StatusBadge status={d.status} /> },
  ];
  return (
    <>
      <PageHeader title="Deliveries" subtitle="Parcels and food deliveries recorded at the gates." />
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={scope} onChange={setScope} options={[{ value: '', label: 'All' }, { value: 'PENDING', label: 'Awaiting resident' }, { value: 'ACTIVE', label: 'Active' }, { value: 'HISTORY', label: 'History' }]} />
          <SearchInput value={q} onChange={setQ} placeholder="Company, agent or flat" />
        </div>
        <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={setSelected} empty={<EmptyState icon="package" title="No deliveries here" />} />
      </Card>
      {selected && (
        <Drawer title={selected.company} subtitle={`${humanize(selected.category)} for ${selected.flat.label}`} onClose={() => setSelected(null)}>
          <InfoList items={[
            ['Status', <StatusBadge key="status" status={selected.status} />], ['Agent', selected.agentName], ['Agent mobile', selected.agentMobile],
            ['Gate', selected.gate?.name], ['Arrived', fmtDateTime(selected.requestedAt)], ['Decided by', selected.decidedBy],
            ['Entry', fmtDateTime(selected.entryAt)], ['Exit', fmtDateTime(selected.exitAt)], ['Notes', selected.notes],
          ]} />
          <h3>History</h3>
          <Timeline events={selected.history} />
        </Drawer>
      )}
    </>
  );
}
