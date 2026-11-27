import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';
import { useAction, usePaged } from '../api/hooks';
import type { Complaint, ComplaintCategory, ComplaintStatus } from '../api/types';
import {
  Button, Card, Drawer, EmptyState, ErrorState, Field, InfoList, PageHeader, PagedTable, SearchInput, Select, Spinner, StatusBadge, Tabs, Textarea,
  enumOptions, type Column,
} from '../components/ui';
import { Timeline } from '../components/Timeline';
import { fmtDateTime, fmtRelative, humanize } from '../format';

const CATEGORIES: ComplaintCategory[] = ['PLUMBING', 'ELECTRICAL', 'LIFT', 'SECURITY', 'HOUSEKEEPING', 'PARKING', 'AMENITIES', 'OTHER'];
// Allowed admin moves (residents close their own resolved complaints from the app).
const NEXT: Record<ComplaintStatus, { status: ComplaintStatus; label: string }[]> = {
  OPEN: [{ status: 'IN_PROGRESS', label: 'Start work' }, { status: 'RESOLVED', label: 'Mark resolved' }],
  IN_PROGRESS: [{ status: 'RESOLVED', label: 'Mark resolved' }, { status: 'OPEN', label: 'Reopen' }],
  RESOLVED: [{ status: 'CLOSED', label: 'Close' }, { status: 'IN_PROGRESS', label: 'Reopen' }],
  CLOSED: [],
};

export function ComplaintsPage() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<'' | ComplaintStatus>('');
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const { query, setPage } = usePaged<Complaint>('complaints', '/complaints', { status: status || undefined, category: category || undefined, q: q || undefined });
  const openId = params.get('id');

  const columns: Column<Complaint>[] = [
    { key: 't', header: 'Complaint', render: (c) => <div><strong>{c.title}</strong><div className="muted small">{c.ticketNumber} · {humanize(c.category)}</div></div> },
    { key: 'f', header: 'Flat', render: (c) => <div>{c.flat.label}<div className="muted small">{c.raisedBy.name}</div></div> },
    { key: 'c', header: 'Raised', render: (c) => fmtRelative(c.createdAt) },
    { key: 'u', header: 'Last update', render: (c) => fmtRelative(c.updatedAt) },
    { key: 's', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
  ];

  return (
    <>
      <PageHeader title="Complaints" subtitle="Issues raised by residents. Updates notify the flat." />
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={status} onChange={setStatus} options={[{ value: '', label: 'All' }, ...enumOptions(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).map((o) => ({ ...o, value: o.value as ComplaintStatus }))]} />
          <div className="row gap-s grow-end">
            <Select value={category} onChange={(e) => setCategory(e.target.value)} placeholder="All categories" options={enumOptions(CATEGORIES)} aria-label="Category" />
            <SearchInput value={q} onChange={setQ} placeholder="Title, ticket or flat" />
          </div>
        </div>
        <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={(c) => setParams({ id: c.id })} empty={<EmptyState icon="message" title="No complaints here" />} />
      </Card>
      {openId && <ComplaintDrawer id={openId} onClose={() => setParams({})} />}
    </>
  );
}

function ComplaintDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const c = useQuery({ queryKey: ['complaints', 'detail', id], queryFn: () => http.get<Complaint>(`/complaints/${id}`) });
  const [remarks, setRemarks] = useState('');
  const [comment, setComment] = useState('');
  const [internal, setInternal] = useState(false);
  const change = useAction((s: ComplaintStatus) => http.patch<Complaint>(`/complaints/${id}/status`, { status: s, remarks: remarks || undefined }),
    { invalidate: ['complaints'], success: (r) => `${r.ticketNumber} is now ${humanize(r.status).toLowerCase()}` });
  const addComment = useAction(() => http.post<Complaint>(`/complaints/${id}/comments`, { body: comment, internal }), { invalidate: ['complaints'], success: 'Comment added' });

  if (c.isLoading) return <Drawer title="Complaint" onClose={onClose}><Spinner /></Drawer>;
  if (!c.data) return <Drawer title="Complaint" onClose={onClose}><ErrorState error={c.error} /></Drawer>;
  const d = c.data;
  return (
    <Drawer title={d.title} subtitle={`${d.ticketNumber} · ${d.flat.label} · ${d.raisedBy.name}`} onClose={onClose}>
      <p>{d.description}</p>
      <InfoList items={[
        ['Status', <StatusBadge key="status" status={d.status} />], ['Category', humanize(d.category)], ['Raised', fmtDateTime(d.createdAt)],
        ['Office remarks', d.adminRemarks], ['Assigned to', d.assignedTo?.name], ['Resolved', fmtDateTime(d.resolvedAt)],
      ]} />
      {d.attachments.length > 0 && <div className="attachments">{d.attachments.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Complaint attachment" /></a>)}</div>}
      {NEXT[d.status].length > 0 && (
        <div className="panel">
          <Field label="Remarks for the resident (optional)"><Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Plumber visiting tomorrow at 11:00" /></Field>
          <div className="row gap-xs">
            {NEXT[d.status].map((n, i) => (
              <Button key={n.status} variant={i === 0 ? 'primary' : 'secondary'} loading={change.isPending && change.variables === n.status}
                onClick={() => change.mutate(n.status, { onSuccess: () => setRemarks('') })}>{n.label}</Button>
            ))}
          </div>
        </div>
      )}
      <h3>Comments</h3>
      {d.comments.length ? (
        <ul className="comments">
          {d.comments.map((cm) => (
            <li key={cm.id} className={cm.internal ? 'internal' : ''}>
              <div className="row between"><strong>{cm.authorName}</strong><span className="muted small">{cm.internal ? 'Internal · ' : ''}{fmtRelative(cm.createdAt)}</span></div>
              <div>{cm.body}</div>
            </li>
          ))}
        </ul>
      ) : <p className="muted small">No comments yet.</p>}
      <div className="panel">
        <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment…" aria-label="Comment" />
        <div className="row between">
          <label className="check"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> Internal note (hidden from resident)</label>
          <Button icon="send" disabled={!comment.trim()} loading={addComment.isPending} onClick={() => addComment.mutate(undefined, { onSuccess: () => setComment('') })}>Post</Button>
        </div>
      </div>
      <h3>History</h3>
      <Timeline events={d.history} />
    </Drawer>
  );
}
