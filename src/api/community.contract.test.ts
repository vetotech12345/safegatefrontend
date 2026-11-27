// Contract test: the polls & events mock API (src/mock/communityData.ts) must serve the shapes, orderings and status
// codes in docs/contracts/admin-proposed.md ("Polls", "Events") plus the admin additions in
// docs/ADMIN_MISSING_BACKEND_APIS.md (P1–P3, E1–E3), through the real HTTP client.
import { beforeEach, describe, expect, it } from 'vitest';
import { http } from './client';
import { ApiError } from './errors';
import type { Page } from './types';
import { EVENT_CATEGORIES, type PersonRef, type Poll, type PollOption, type SocietyEvent } from './types/community';
import { arrayOf, nullable, object, pageRule, shapeProblems } from '../test/contract';
import { signInAsAdmin } from '../test/render';

const personRule = object<PersonRef>({ id: 'string', name: 'string' });
const pollRule = object<Poll>({
  id: 'string', question: 'string', options: arrayOf(object<PollOption>({ id: 'string', text: 'string', votes: 'number' })),
  createdBy: personRule, createdAt: 'instant', closesAt: 'instant', closedEarlyAt: nullable('instant'), myOptionId: nullable('string'),
});
const eventRule = object<SocietyEvent>({
  id: 'string', title: 'string', description: 'string', category: EVENT_CATEGORIES, venue: 'string', startsAt: 'instant',
  endsAt: 'instant', organizer: personRule, createdAt: 'instant', cancelled: 'boolean', cancelledAt: nullable('instant'),
  cancellationReason: nullable('string'), goingCount: 'number', myPeople: nullable('number'),
});

const polls = (scope: string) => http.get<Page<Poll>>('/polls', { scope, size: 100 });
const events = (scope: string) => http.get<Page<SocietyEvent>>('/events', { scope, size: 100 });

async function apiError(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error('Expected the request to fail');
}
const ascending = (xs: string[]) => [...xs].sort();

describe('Polls API contract (mock)', () => {
  beforeEach(signInAsAdmin);

  it('GET /polls?scope=OPEN lists open polls, closing soonest first', async () => {
    const page = await polls('OPEN');
    expect(shapeProblems(page, pageRule(pollRule))).toEqual([]);
    expect(page.content.length).toBeGreaterThan(0);
    expect(page.content.every((p) => p.closedEarlyAt === null && Date.parse(p.closesAt) > Date.now())).toBe(true);
    expect(page.content.map((p) => p.closesAt)).toEqual(ascending(page.content.map((p) => p.closesAt)));
  });

  it('GET /polls?scope=CLOSED lists closed polls, most recently closed first; an unknown scope is 400', async () => {
    const page = await polls('CLOSED');
    expect(shapeProblems(page, pageRule(pollRule))).toEqual([]);
    const closedAt = page.content.map((p) => p.closedEarlyAt ?? p.closesAt);
    expect(closedAt).toEqual(ascending(closedAt).reverse());
    expect((await apiError(polls('SOON'))).status).toBe(400);
  });

  it('GET /polls/{id} returns one poll; 404 for an unknown id', async () => {
    const [first] = (await polls('OPEN')).content;
    expect(shapeProblems(await http.get(`/polls/${first.id}`), pollRule)).toEqual([]);
    expect((await apiError(http.get('/polls/nope'))).status).toBe(404);
  });

  it('POST /polls/{id}/close closes an open poll early; closing again is 409 POLL_CLOSED', async () => {
    const [open] = (await polls('OPEN')).content;
    const closed = await http.post<Poll>(`/polls/${open.id}/close`);
    expect(shapeProblems(closed, pollRule)).toEqual([]);
    expect(closed.closedEarlyAt).not.toBeNull();
    expect((await polls('OPEN')).content.map((p) => p.id)).not.toContain(open.id);
    expect((await polls('CLOSED')).content.map((p) => p.id)).toContain(open.id);

    const e = await apiError(http.post(`/polls/${open.id}/close`));
    expect([e.status, e.code]).toEqual([409, 'POLL_CLOSED']);
  });
});

describe('Events API contract (mock)', () => {
  beforeEach(signInAsAdmin);

  it('GET /events?scope=UPCOMING lists events not yet ended (cancelled ones included), soonest first', async () => {
    const page = await events('UPCOMING');
    expect(shapeProblems(page, pageRule(eventRule))).toEqual([]);
    expect(page.content.every((e) => Date.parse(e.endsAt) > Date.now())).toBe(true);
    expect(page.content.some((e) => e.cancelled && e.cancellationReason)).toBe(true);
    expect(page.content.map((e) => e.startsAt)).toEqual(ascending(page.content.map((e) => e.startsAt)));
  });

  it('GET /events?scope=PAST lists ended events, most recent first', async () => {
    const page = await events('PAST');
    expect(shapeProblems(page, pageRule(eventRule))).toEqual([]);
    expect(page.content.every((e) => Date.parse(e.endsAt) <= Date.now())).toBe(true);
    expect(page.content.map((e) => e.startsAt)).toEqual(ascending(page.content.map((e) => e.startsAt)).reverse());
  });

  it('POST /events/{id}/cancel requires a reason, cancels once (409 EVENT_CANCELLED), refuses past events (409 EVENT_OVER)', async () => {
    const upcoming = (await events('UPCOMING')).content.find((e) => !e.cancelled);
    if (!upcoming) throw new Error('Seed has no upcoming event');

    const blank = await apiError(http.post(`/events/${upcoming.id}/cancel`, { reason: ' ' }));
    expect([blank.status, blank.code]).toEqual([400, 'VALIDATION_FAILED']);
    expect(blank.fieldErrors.reason).toBeTruthy();
    expect((await apiError(http.post(`/events/${upcoming.id}/cancel`, { reason: 'x'.repeat(201) }))).fieldErrors.reason).toBeTruthy();

    const cancelled = await http.post<SocietyEvent>(`/events/${upcoming.id}/cancel`, { reason: 'Venue unavailable' });
    expect(shapeProblems(cancelled, eventRule)).toEqual([]);
    expect([cancelled.cancelled, cancelled.cancellationReason]).toEqual([true, 'Venue unavailable']);
    expect(cancelled.cancelledAt).not.toBeNull();

    const again = await apiError(http.post(`/events/${upcoming.id}/cancel`, { reason: 'Again' }));
    expect([again.status, again.code]).toEqual([409, 'EVENT_CANCELLED']);

    const [past] = (await events('PAST')).content;
    const over = await apiError(http.post(`/events/${past.id}/cancel`, { reason: 'Too late' }));
    expect([over.status, over.code]).toEqual([409, 'EVENT_OVER']);
  });
});
