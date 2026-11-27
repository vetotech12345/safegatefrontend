// Data access for the polls & events moderation screen. Keys come from queryKeys.community.
//
// The contract lists polls and events separately, each by scope (OPEN|CLOSED, UPCOMING|PAST). The combined list reads
// every page of each scope it needs (fetchAllPages, up to 2 000 rows per scope) and merges them in the browser.
import { useQueries } from '@tanstack/react-query';
import { http } from './client';
import { queryKeys } from './keys';
import { useOptimisticMutation } from './optimistic';
import { fetchAllPages } from '../utils/csv';
import type { CancelEventRequest, EventCategory, EventScope, Poll, PollScope, SocietyEvent } from './types/community';
import { useAuth } from '../auth/AuthContext';

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  FESTIVAL: 'Festival', MEETING: 'Meeting', SPORTS: 'Sports', KIDS: 'Kids', WORKSHOP: 'Workshop', OTHER: 'Other',
};

export const COMMUNITY_FILTERS = ['all', 'active', 'closed', 'upcoming', 'past'] as const;
export type CommunityFilter = (typeof COMMUNITY_FILTERS)[number];
export const COMMUNITY_FILTER_LABELS: Record<CommunityFilter, string> = {
  all: 'All', active: 'Active polls', closed: 'Closed polls', upcoming: 'Upcoming events', past: 'Past events',
};
const POLL_SCOPES_FOR: Record<CommunityFilter, PollScope[]> = { all: ['OPEN', 'CLOSED'], active: ['OPEN'], closed: ['CLOSED'], upcoming: [], past: [] };
const EVENT_SCOPES_FOR: Record<CommunityFilter, EventScope[]> = { all: ['UPCOMING', 'PAST'], active: [], closed: [], upcoming: ['UPCOMING'], past: ['PAST'] };

export interface Listing<T> { rows: T[]; total: number; truncated: boolean }

export type PollStatus = 'ACTIVE' | 'CLOSED';
export type EventStatus = 'UPCOMING' | 'PAST' | 'CANCELLED';
export const COMMUNITY_STATUS_LABELS: Record<PollStatus | EventStatus, string> = {
  ACTIVE: 'Active', CLOSED: 'Closed', UPCOMING: 'Upcoming', PAST: 'Past', CANCELLED: 'Cancelled',
};

/**
 * One row of the combined list. `status` and `current` come from the scope the server returned the item in (OPEN /
 * UPCOMING = current), never from the clock, so render stays pure.
 */
export type CommunityItem =
  | { id: string; kind: 'poll'; status: PollStatus; current: boolean; at: string; poll: Poll }
  | { id: string; kind: 'event'; status: EventStatus; current: boolean; at: string; event: SocietyEvent };

const pollItem = (poll: Poll, scope: PollScope): CommunityItem => ({
  id: `poll:${poll.id}`, kind: 'poll', poll, at: poll.closedEarlyAt ?? poll.closesAt, current: scope === 'OPEN',
  status: scope === 'OPEN' && !poll.closedEarlyAt ? 'ACTIVE' : 'CLOSED',
});
const eventItem = (event: SocietyEvent, scope: EventScope): CommunityItem => ({
  id: `event:${event.id}`, kind: 'event', event, at: event.startsAt, current: scope === 'UPCOMING',
  status: event.cancelled ? 'CANCELLED' : scope === 'UPCOMING' ? 'UPCOMING' : 'PAST',
});

/** Current items (open polls, upcoming events) soonest first, then finished ones most recent first. */
function order(items: CommunityItem[]): CommunityItem[] {
  const now = items.filter((i) => i.current).sort((a, b) => a.at.localeCompare(b.at));
  const done = items.filter((i) => !i.current).sort((a, b) => b.at.localeCompare(a.at));
  return [...now, ...done];
}

export function useCommunityItems(filter: CommunityFilter) {
  const { societyId } = useAuth();
  const pollScopes = POLL_SCOPES_FOR[filter];
  const eventScopes = EVENT_SCOPES_FOR[filter];
  const polls = useQueries({
    queries: pollScopes.map((scope) => ({
      queryKey: queryKeys.community.polls(societyId, scope),
      queryFn: (): Promise<Listing<Poll>> => fetchAllPages<Poll>('/polls', { scope }),
    })),
  });
  const events = useQueries({
    queries: eventScopes.map((scope) => ({
      queryKey: queryKeys.community.events(societyId, scope),
      queryFn: (): Promise<Listing<SocietyEvent>> => fetchAllPages<SocietyEvent>('/events', { scope }),
    })),
  });

  const all = [...polls, ...events];
  const isLoading = all.some((q) => q.isLoading);
  const error = all.find((q) => q.error)?.error ?? null;
  const ready = !isLoading && all.every((q) => q.data);
  const items = ready
    ? order([
      ...polls.flatMap((q, i) => (q.data?.rows ?? []).map((p) => pollItem(p, pollScopes[i]))),
      ...events.flatMap((q, i) => (q.data?.rows ?? []).map((e) => eventItem(e, eventScopes[i]))),
    ])
    : undefined;
  return {
    items,
    isLoading,
    error,
    truncated: all.some((q) => q.data?.truncated),
    refetch: () => { for (const q of all) void q.refetch(); },
  };
}

/** Admin closes a poll before its closing time (admin addition P2). Optimistic, rolled back on failure. */
export function useClosePoll() {
  const { societyId } = useAuth();
  return useOptimisticMutation<Listing<Poll>, Poll, Poll>({
    queryKey: queryKeys.community.polls(societyId),
    send: (poll) => http.post<Poll>(`/polls/${poll.id}/close`),
    update: (data, poll) => ({
      ...data, rows: data.rows.map((p) => (p.id === poll.id ? { ...p, closedEarlyAt: new Date().toISOString() } : p)),
    }),
    success: (p) => `Poll closed: “${p.question}”`,
    invalidate: [queryKeys.community.all(societyId)],
  });
}

/** Admin cancels an upcoming event with a reason (admin additions E2–E3). Optimistic, rolled back on failure. */
export function useCancelEvent() {
  const { societyId } = useAuth();
  return useOptimisticMutation<Listing<SocietyEvent>, { event: SocietyEvent; reason: string }, SocietyEvent>({
    queryKey: queryKeys.community.events(societyId),
    send: ({ event, reason }) => {
      const body: CancelEventRequest = { reason };
      return http.post<SocietyEvent>(`/events/${event.id}/cancel`, body);
    },
    update: (data, { event, reason }) => ({
      ...data,
      rows: data.rows.map((e) => (e.id === event.id
        ? { ...e, cancelled: true, cancellationReason: reason, cancelledAt: new Date().toISOString() } : e)),
    }),
    success: (e) => `Event cancelled: “${e.title}”`,
    invalidate: [queryKeys.community.all(societyId)],
  });
}
