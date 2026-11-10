import { useState } from 'react';
import { usePaged } from '../api/hooks';
import type { AuditLog } from '../api/types';
import { Card, EmptyState, Input, PageHeader, PagedTable, Select, Tag, enumOptions, type Column } from '../components/ui';
import { fmtDateTime, humanize } from '../format';

const ENTITIES = ['RESIDENT', 'FLAT', 'TOWER', 'GUARD', 'GATE', 'DOMESTIC_STAFF', 'COMPLAINT', 'NOTICE', 'SOCIETY', 'USER'];

export function AuditPage() {
  const [entityType, setEntityType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { query, setPage } = usePaged<AuditLog>('audit', '/audit-logs', { entityType: entityType || undefined, from: from || undefined, to: to || undefined }, 25);
  const columns: Column<AuditLog>[] = [
    { key: 'w', header: 'When', render: (a) => <span className="nowrap">{fmtDateTime(a.occurredAt)}</span> },
    { key: 'a', header: 'Who', render: (a) => a.actorName ?? 'System' },
    { key: 'x', header: 'Action', render: (a) => <Tag>{humanize(a.action)}</Tag> },
    { key: 's', header: 'Details', render: (a) => a.summary },
    { key: 'ip', header: 'IP address', render: (a) => <span className="muted small">{a.ipAddress ?? '—'}</span> },
  ];
  return (
    <>
      <PageHeader title="Audit log" subtitle="Every administrative change, who made it and when." />
      <Card pad={false}>
        <div className="toolbar wrap">
          <div className="row gap-s wrap">
            <Select value={entityType} onChange={(e) => setEntityType(e.target.value)} placeholder="All records" options={enumOptions(ENTITIES)} aria-label="Record type" />
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
          </div>
        </div>
        <PagedTable query={query} columns={columns} onPage={setPage} empty={<EmptyState icon="history" title="No audit entries" />} />
      </Card>
    </>
  );
}
