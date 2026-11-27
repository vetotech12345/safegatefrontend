import { useState, type MouseEvent } from 'react';
import {
  COMMUNITY_FILTERS, COMMUNITY_FILTER_LABELS, COMMUNITY_STATUS_LABELS, EVENT_CATEGORY_LABELS, useClosePoll, useCommunityItems,
  type CommunityItem,
} from '../api/community';
import { useUrlTab } from '../api/parkingApi';
import type { SocietyEvent } from '../api/types/community';
import { useAuth } from '../auth/AuthContext';
import { CancelEventModal, CommunityDrawer, totalVotes } from '../components/community/CommunityWidgets';
import { Button, Card, DataTable, EmptyState, ErrorState, PageHeader, Spinner, StatusBadge, Tabs, Tag, useConfirm, type Column } from '../components/ui';
import { fmtDateTime } from '../format';
import { can } from '../utils/permissions';

/** Moderation of resident polls and events: one list, filters by state, close polls early, cancel events. */
export function CommunityPage() {
  const { user } = useAuth();
  const [filter, setFilter] = useUrlTab(COMMUNITY_FILTERS, 'all', 'show');
  const list = useCommunityItems(filter);
  const closePoll = useClosePoll();
  const { confirm, dialog } = useConfirm();
  const [openId, setOpenId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<SocietyEvent | null>(null);
  const mayClose = can(user, 'community.closePoll');
  const mayCancel = can(user, 'community.cancelEvent');
  const open = list.items?.find((i) => i.id === openId) ?? null;

  /** Row buttons must not also open the drawer. */
  const act = (fn: () => void) => (e: MouseEvent) => { e.stopPropagation(); fn(); };

  const askClose = async (item: Extract<CommunityItem, { kind: 'poll' }>) => {
    const ok = await confirm('Close this poll now?', `“${item.poll.question}” stops taking votes for everyone. Results stay visible.`,
      { confirm: 'Close poll', danger: true });
    if (ok) closePoll.mutate(item.poll);
  };

  const columns: Column<CommunityItem>[] = [
    { key: 'kind', header: 'Type', render: (i) => <Tag>{i.kind === 'poll' ? 'Poll' : 'Event'}</Tag> },
    {
      key: 'title', header: 'Title', render: (i) => (i.kind === 'poll'
        ? <div><strong>{i.poll.question}</strong><div className="muted small">by {i.poll.createdBy.name}</div></div>
        : <div><strong>{i.event.title}</strong><div className="muted small">{EVENT_CATEGORY_LABELS[i.event.category]} · by {i.event.organizer.name}</div></div>),
    },
    {
      key: 'when', header: 'When', render: (i) => {
        if (i.kind === 'event') return <div>{fmtDateTime(i.event.startsAt)}<div className="muted small">{i.event.venue}</div></div>;
        if (i.status === 'ACTIVE') return `Closes ${fmtDateTime(i.poll.closesAt)}`;
        return `Closed ${fmtDateTime(i.poll.closedEarlyAt ?? i.poll.closesAt)}${i.poll.closedEarlyAt ? ' (early)' : ''}`;
      },
    },
    {
      key: 'responses', header: 'Responses', render: (i) => (i.kind === 'poll'
        ? <div>{totalVotes(i.poll)} votes<div className="muted small">{i.poll.options.map((o) => `${o.text} ${o.votes}`).join(' · ')}</div></div>
        : `${i.event.goingCount} going`),
    },
    { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.status} label={COMMUNITY_STATUS_LABELS[i.status]} /> },
    {
      key: 'actions', header: '', render: (i) => {
        if (i.kind === 'poll' && i.status === 'ACTIVE' && mayClose) {
          return <Button onClick={act(() => void askClose(i))}>Close early</Button>;
        }
        if (i.kind === 'event' && i.status === 'UPCOMING' && mayCancel) {
          return <Button variant="danger" onClick={act(() => setCancelling(i.event))}>Cancel</Button>;
        }
        return null;
      },
    },
  ];

  return (
    <>
      <PageHeader title="Polls & events" subtitle="Polls and events residents created in the app. Click a row for details." />
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={filter} onChange={setFilter} options={COMMUNITY_FILTERS.map((f) => ({ value: f, label: COMMUNITY_FILTER_LABELS[f] }))} />
        </div>
        {list.isLoading ? <Spinner /> : list.error || !list.items ? <ErrorState error={list.error} onRetry={list.refetch} /> : (
          <>
            <DataTable columns={columns} rows={list.items} onRowClick={(i) => setOpenId(i.id)}
              empty={<EmptyState icon="clipboard" title="Nothing here">Polls and events residents create in the app appear here.</EmptyState>} />
            {list.truncated && <p className="muted small pad">Showing the first 2,000 items of a scope; older ones are not listed.</p>}
          </>
        )}
      </Card>
      {open && <CommunityDrawer item={open} onClose={() => setOpenId(null)} />}
      {cancelling && <CancelEventModal event={cancelling} onClose={() => setCancelling(null)} />}
      {dialog}
    </>
  );
}
