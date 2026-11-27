// In-browser stand-in for the proposed polls and events API, used when VITE_USE_MOCK=true.
// Contract: docs/contracts/admin-proposed.md ("Polls", "Events"); admin additions: docs/ADMIN_MISSING_BACKEND_APIS.md.
// Not society-aware (like the other non-parking demo modules).
import type { Page } from '../api/types';
import {
  CANCEL_REASON_MAX, POLL_SCOPES, EVENT_SCOPES, type EventCategory, type PersonRef, type Poll, type SocietyEvent,
} from '../api/types/community';

type Q = Record<string, string | number | boolean | null | undefined>;
type FieldError = { field: string; message: string };
type Handler = (m: RegExpMatchArray, q: Q, body: unknown) => unknown;

export interface CommunityMockContext {
  on: (method: string, pattern: string, handler: Handler) => void;
  fail: (status: number, code: string, message: string, errors?: FieldError[]) => never;
  paginate: <T>(items: T[], q: Q) => Page<T>;
  uuid: () => string;
  log: (action: string, entityType: string, entityId: string | null, summary: string) => void;
  /** Resident names used as poll creators and event organizers. */
  residents: string[];
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const textOf = (body: unknown, field: string) => {
  if (typeof body !== 'object' || body === null || !(field in body)) return '';
  const v: unknown = Reflect.get(body, field);
  return typeof v === 'string' ? v.trim() : '';
};
const scopeOf = <S extends string>(q: Q, scopes: readonly S[], fallback: S, fail: CommunityMockContext['fail']): S => {
  const raw = q.scope == null || q.scope === '' ? fallback : String(q.scope);
  return scopes.find((s) => s === raw) ?? fail(400, 'VALIDATION_FAILED', `scope must be one of ${scopes.join(', ')}.`);
};

export function registerCommunityMocks(ctx: CommunityMockContext) {
  const { on, fail, uuid } = ctx;
  const people: PersonRef[] = ctx.residents.map((name) => ({ id: uuid(), name }));
  const person = (i: number) => people[i % people.length] ?? { id: uuid(), name: 'Resident' };
  const iso = (ms: number) => new Date(ms).toISOString();
  /** Local `hour`:00 on the day `dayOffset` days from today. */
  const at = (dayOffset: number, hour: number) => {
    const d = new Date();
    d.setHours(hour, 0, 0, 0);
    d.setDate(d.getDate() + dayOffset);
    return d.getTime();
  };

  // ---------------------------------------------------------------- seed
  const poll = (question: string, by: number, createdDaysAgo: number, closesInMs: number, options: [string, number][], closedEarlyDaysAgo?: number): Poll => ({
    id: uuid(), question, createdBy: person(by), createdAt: iso(Date.now() - createdDaysAgo * DAY), closesAt: iso(Date.now() + closesInMs),
    closedEarlyAt: closedEarlyDaysAgo === undefined ? null : iso(Date.now() - closedEarlyDaysAgo * DAY),
    options: options.map(([text, votes]) => ({ id: uuid(), text, votes })), myOptionId: null,
  });
  const polls: Poll[] = [
    poll('Should we install EV chargers in the basement parking?', 0, 2, 3 * DAY, [['Yes', 18], ['No', 6], ['Need more information', 4]]),
    poll('Preferred time for the Sunday yoga session?', 1, 1, 20 * HOUR, [['6:30 AM', 9], ['7:30 AM', 14]]),
    poll('Which colour for the Tower B lobby repaint?', 3, 3, 6 * DAY, [['Beige', 5], ['Light grey', 7], ['Sage green', 3]]),
    poll('Allow pets on the clubhouse lawn?', 2, 9, 2 * DAY, [['Yes', 11], ['No', 19]], 4),
    poll('Diwali celebration budget per flat?', 0, 24, -10 * DAY, [['₹500', 22], ['₹1,000', 15], ['₹1,500', 4]]),
  ];

  const event = (title: string, category: EventCategory, venue: string, by: number, dayOffset: number, hour: number, hours: number,
    goingCount: number, description: string, cancellationReason: string | null = null): SocietyEvent => ({
    id: uuid(), title, description, category, venue, startsAt: iso(at(dayOffset, hour)), endsAt: iso(at(dayOffset, hour) + hours * HOUR),
    organizer: person(by), createdAt: iso(at(dayOffset, hour) - 14 * DAY), cancelled: cancellationReason !== null,
    cancelledAt: cancellationReason ? iso(Date.now() - DAY) : null, cancellationReason, goingCount, myPeople: null,
  });
  const events: SocietyEvent[] = [
    event('Annual general meeting', 'MEETING', 'Clubhouse hall', 0, 3, 18, 2, 38, 'Accounts for the year, maintenance budget and the EV charger proposal.'),
    event("Kids' drawing competition", 'KIDS', 'Podium garden', 1, 5, 16, 2, 21, 'Ages 5–12. Paper and colours provided; bring your own apron.'),
    event('Cricket match: Tower A vs Tower C', 'SPORTS', 'Society ground', 2, 9, 7, 4, 12, 'Friendly 15-over match. Breakfast after the game.',
      'The ground is being resurfaced that week.'),
    event('Diwali celebration', 'FESTIVAL', 'Clubhouse lawn', 0, -12, 19, 4, 146, 'Rangoli, music, snacks and a cracker-free light show.'),
    event('Composting workshop', 'WORKSHOP', 'Terrace garden', 3, -20, 10, 2, 17, 'Learn to compost kitchen waste at home with the Green Committee.'),
  ];

  // ---------------------------------------------------------------- rules
  const pollOpen = (p: Poll) => !p.closedEarlyAt && Date.parse(p.closesAt) > Date.now();
  const eventUpcoming = (e: SocietyEvent) => Date.parse(e.endsAt) > Date.now();
  const findPoll = (id: string) => polls.find((p) => p.id === id) ?? fail(404, 'NOT_FOUND', 'Poll not found.');
  const findEvent = (id: string) => events.find((e) => e.id === id) ?? fail(404, 'NOT_FOUND', 'Event not found.');

  // ---------------------------------------------------------------- polls
  on('GET', '/polls', (_m, q) => {
    const scope = scopeOf(q, POLL_SCOPES, 'OPEN', fail);
    const rows = scope === 'OPEN'
      ? polls.filter(pollOpen).sort((a, b) => a.closesAt.localeCompare(b.closesAt))
      : polls.filter((p) => !pollOpen(p)).sort((a, b) => (b.closedEarlyAt ?? b.closesAt).localeCompare(a.closedEarlyAt ?? a.closesAt));
    return ctx.paginate(rows, q);
  });
  on('GET', '/polls/{id}', (m) => findPoll(m[1]));
  on('POST', '/polls/{id}/close', (m) => {
    const p = findPoll(m[1]);
    if (!pollOpen(p)) fail(409, 'POLL_CLOSED', 'This poll is already closed.');
    p.closedEarlyAt = new Date().toISOString();
    ctx.log('POLL_CLOSED', 'POLL', p.id, `Closed the poll “${p.question}” early`);
    return p;
  });

  // ---------------------------------------------------------------- events
  on('GET', '/events', (_m, q) => {
    const scope = scopeOf(q, EVENT_SCOPES, 'UPCOMING', fail);
    const rows = scope === 'UPCOMING'
      ? events.filter(eventUpcoming).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      : events.filter((e) => !eventUpcoming(e)).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    return ctx.paginate(rows, q);
  });
  on('GET', '/events/{id}', (m) => findEvent(m[1]));
  on('POST', '/events/{id}/cancel', (m, _q, body) => {
    const e = findEvent(m[1]);
    const reason = textOf(body, 'reason');
    if (!reason) fail(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', [{ field: 'reason', message: 'Tell residents why the event is cancelled' }]);
    if (reason.length > CANCEL_REASON_MAX) fail(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', [{ field: 'reason', message: `Use at most ${CANCEL_REASON_MAX} characters` }]);
    if (e.cancelled) fail(409, 'EVENT_CANCELLED', 'This event is already cancelled.');
    if (!eventUpcoming(e)) fail(409, 'EVENT_OVER', 'This event is over and can no longer be cancelled.');
    e.cancelled = true;
    e.cancelledAt = new Date().toISOString();
    e.cancellationReason = reason;
    ctx.log('EVENT_CANCELLED', 'EVENT', e.id, `Cancelled the event “${e.title}”`);
    return e;
  });
}
