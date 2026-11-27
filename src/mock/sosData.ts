// In-browser stand-in for the proposed emergency-alerts (SOS) API, used when VITE_USE_MOCK=true.
// Contract: docs/contracts/admin-proposed.md ("Emergency alerts (SOS)"); admin additions: docs/ADMIN_MISSING_BACKEND_APIS.md.
// Not society-aware (like the other non-parking demo modules): every society sees Greenwood's alerts.
import type { FlatRef, Page, TimelineEvent } from '../api/types';
import { OPEN_ALERT_STATUSES, RESOLVE_NOTE_MAX, type AlertCategory, type AlertPerson, type EmergencyAlert } from '../api/types/sos';

type Q = Record<string, string | number | boolean | null | undefined>;
type FieldError = { field: string; message: string };
type Handler = (m: RegExpMatchArray, q: Q, body: unknown) => unknown;

export interface SosResident { name: string; mobile: string; flat: FlatRef; family: string[] }
export interface SosMockContext {
  on: (method: string, pattern: string, handler: Handler) => void;
  fail: (status: number, code: string, message: string, errors?: FieldError[]) => never;
  paginate: <T>(items: T[], q: Q) => Page<T>;
  uuid: () => string;
  /** The signed-in admin, recorded as acknowledgedBy. */
  actor: () => AlertPerson;
  log: (action: string, entityType: string, entityId: string | null, summary: string) => void;
  residents: SosResident[];
}

const MIN = 60_000;
const DEMO_ARRIVAL_MS = 90_000;
const GUARD: AlertPerson = { name: 'Ramesh Yadav', mobile: '9876500001' };

// ---------------------------------------------------------------- scenario control (tests and demo)
let arrivalAt: number | null = null;
/**
 * Lets tests (and the demo) exercise the "new alert" path: the first list request made at least `ms` after this
 * call includes a newly raised alert. Time comes from Date.now(), so fake timers drive it.
 */
export const sosScenario = {
  newAlertAfter(ms: number) { arrivalAt = Date.now() + ms; },
  cancel() { arrivalAt = null; },
};

const textOf = (body: unknown, field: string) => {
  if (typeof body !== 'object' || body === null || !(field in body)) return '';
  const v: unknown = Reflect.get(body, field);
  return typeof v === 'string' ? v.trim() : '';
};
const ev = (title: string, at: string, actor: string | null, status: string | null, description: string | null = null): TimelineEvent =>
  ({ title, at, actor, status, description });
const isOpen = (a: EmergencyAlert) => OPEN_ALERT_STATUSES.includes(a.status);

export function registerSosMocks(ctx: SosMockContext) {
  const { on, fail, uuid } = ctx;
  const ago = (min: number) => new Date(Date.now() - min * MIN).toISOString();

  function raise(r: SosResident, category: AlertCategory, minutesAgo: number, note: string | null): EmergencyAlert {
    const raisedAt = ago(minutesAgo);
    return {
      id: uuid(), category, status: 'RAISED', flat: r.flat, raisedBy: { name: r.name, mobile: r.mobile }, raisedAt, note,
      acknowledgedBy: null, acknowledgedAt: null, closedAt: null, closingNote: null, notifiedFamily: r.family,
      history: [ev('SOS raised', raisedAt, r.name, 'RAISED', note)],
    };
  }
  function acknowledge(a: EmergencyAlert, by: AlertPerson, at: string) {
    a.status = 'ACKNOWLEDGED';
    a.acknowledgedBy = by;
    a.acknowledgedAt = at;
    a.history.push(ev('Acknowledged', at, by.name, 'ACKNOWLEDGED'));
  }
  function resolve(a: EmergencyAlert, by: string, at: string, note: string) {
    a.status = 'RESOLVED';
    a.closedAt = at;
    a.closingNote = note;
    a.history.push(ev('Resolved', at, by, 'RESOLVED', note));
  }

  // ---------------------------------------------------------------- seed
  const [aarav, neha, rohan, kavya] = ctx.residents;
  const alerts: EmergencyAlert[] = [];
  if (aarav) alerts.push(raise(aarav, 'MEDICAL', 3, 'Mother feeling dizzy'));
  if (neha) {
    const a = raise(neha, 'LIFT_STUCK', 9, 'Stuck between floors 6 and 7 with my son');
    acknowledge(a, GUARD, ago(8));
    alerts.push(a);
  }
  if (rohan) {
    const a = raise(rohan, 'FIRE', 2 * 1440, 'Smoke from the electrical panel in the corridor');
    acknowledge(a, GUARD, ago(2 * 1440 - 1));
    resolve(a, GUARD.name, ago(2 * 1440 - 25), 'Panel switched off, electrician replaced a burnt fuse.');
    alerts.push(a);
  }
  const arriving = kavya ?? aarav;
  let demoArrivalPlanned = import.meta.env.MODE === 'test';

  function takeArrival() {
    if (!demoArrivalPlanned) {
      demoArrivalPlanned = true;
      arrivalAt ??= Date.now() + DEMO_ARRIVAL_MS;
    }
    if (arrivalAt === null || Date.now() < arrivalAt || !arriving) return;
    arrivalAt = null;
    alerts.push(raise(arriving, 'SECURITY', 0, 'Someone is trying to open our main door'));
  }

  const find = (id: string) => alerts.find((a) => a.id === id) ?? fail(404, 'NOT_FOUND', 'Alert not found.');
  const mustBeOpen = (a: EmergencyAlert) => {
    if (!isOpen(a)) fail(409, 'ALERT_CLOSED', `This alert is already ${a.status === 'CANCELLED' ? 'cancelled' : 'resolved'}.`);
  };

  // ---------------------------------------------------------------- routes
  on('GET', '/emergency-alerts', (_m, q) => {
    takeArrival();
    const active = q.active === true || q.active === 'true';
    const rows = alerts.filter((a) => !active || isOpen(a)).sort((a, b) => b.raisedAt.localeCompare(a.raisedAt));
    return ctx.paginate(rows, q);
  });

  on('GET', '/emergency-alerts/{id}', (m) => find(m[1]));

  on('POST', '/emergency-alerts/{id}/acknowledge', (m) => {
    const a = find(m[1]);
    mustBeOpen(a);
    if (a.status !== 'RAISED') fail(409, 'ALERT_ALREADY_ACKNOWLEDGED', `${a.acknowledgedBy?.name ?? 'Someone'} already acknowledged this alert.`);
    acknowledge(a, ctx.actor(), new Date().toISOString());
    ctx.log('SOS_ACKNOWLEDGED', 'EMERGENCY_ALERT', a.id, `Acknowledged the SOS from ${a.flat.label}`);
    return a;
  });

  on('POST', '/emergency-alerts/{id}/resolve', (m, _q, body) => {
    const a = find(m[1]);
    const note = textOf(body, 'note');
    if (!note) fail(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', [{ field: 'note', message: 'Describe how the alert was resolved' }]);
    if (note.length > RESOLVE_NOTE_MAX) fail(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', [{ field: 'note', message: `Use at most ${RESOLVE_NOTE_MAX} characters` }]);
    mustBeOpen(a);
    resolve(a, ctx.actor().name, new Date().toISOString(), note);
    ctx.log('SOS_RESOLVED', 'EMERGENCY_ALERT', a.id, `Resolved the SOS from ${a.flat.label}`);
    return a;
  });
}
