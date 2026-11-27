// Contract test: the SOS mock API (src/mock/sosData.ts) must serve exactly the shapes and status codes in
// docs/contracts/admin-proposed.md ("Emergency alerts (SOS)") plus the admin additions in
// docs/ADMIN_MISSING_BACKEND_APIS.md (S1–S3), through the real HTTP client the screens use.
import { beforeEach, describe, expect, it } from 'vitest';
import { http } from './client';
import { ApiError } from './errors';
import type { Page } from './types';
import { ALERT_CATEGORIES, ALERT_STATUSES, OPEN_ALERT_STATUSES, type AlertPerson, type EmergencyAlert } from './types/sos';
import { arrayOf, flatRefRule, nullable, object, pageRule, shapeProblems, timelineRule } from '../test/contract';
import { signInAsAdmin } from '../test/render';

const person = object<AlertPerson>({ name: 'string', mobile: 'string' });
const alertRule = object<EmergencyAlert>({
  id: 'string', category: ALERT_CATEGORIES, status: ALERT_STATUSES, flat: flatRefRule, raisedBy: person, raisedAt: 'instant',
  note: nullable('string'), acknowledgedBy: nullable(person), acknowledgedAt: nullable('instant'), closedAt: nullable('instant'),
  closingNote: nullable('string'), notifiedFamily: arrayOf('string'), history: arrayOf(timelineRule),
});

const list = (active?: boolean) => http.get<Page<EmergencyAlert>>('/emergency-alerts', { active, size: 100 });

async function apiError(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error('Expected the request to fail');
}

describe('SOS API contract (mock)', () => {
  beforeEach(signInAsAdmin);

  it('GET /emergency-alerts?active=true returns a page of open alerts, newest first', async () => {
    const page = await list(true);
    expect(shapeProblems(page, pageRule(alertRule))).toEqual([]);
    expect(page.content.length).toBeGreaterThan(0);
    expect(page.content.every((a) => OPEN_ALERT_STATUSES.includes(a.status))).toBe(true);
    const times = page.content.map((a) => a.raisedAt);
    expect(times).toEqual([...times].sort().reverse());
  });

  it('GET /emergency-alerts without `active` also returns closed alerts', async () => {
    const page = await list();
    expect(shapeProblems(page, pageRule(alertRule))).toEqual([]);
    expect(page.content.some((a) => !OPEN_ALERT_STATUSES.includes(a.status))).toBe(true);
  });

  it('GET /emergency-alerts/{id} returns one alert, 404 NOT_FOUND for an unknown id', async () => {
    const [first] = (await list(true)).content;
    const one = await http.get<EmergencyAlert>(`/emergency-alerts/${first.id}`);
    expect(shapeProblems(one, alertRule)).toEqual([]);
    expect(one.id).toBe(first.id);

    const e = await apiError(http.get('/emergency-alerts/does-not-exist'));
    expect([e.status, e.code]).toEqual([404, 'NOT_FOUND']);
  });

  it('POST …/acknowledge records the admin; a second acknowledge is 409 ALERT_ALREADY_ACKNOWLEDGED', async () => {
    const raised = (await list(true)).content.find((a) => a.status === 'RAISED');
    if (!raised) throw new Error('Seed has no RAISED alert');

    const acked = await http.post<EmergencyAlert>(`/emergency-alerts/${raised.id}/acknowledge`);
    expect(shapeProblems(acked, alertRule)).toEqual([]);
    expect(acked.status).toBe('ACKNOWLEDGED');
    expect(acked.acknowledgedBy).toEqual({ name: 'Anita Desai', mobile: '9876500100' });
    expect(acked.acknowledgedAt).not.toBeNull();

    const e = await apiError(http.post(`/emergency-alerts/${raised.id}/acknowledge`));
    expect([e.status, e.code]).toEqual([409, 'ALERT_ALREADY_ACKNOWLEDGED']);
  });

  it('POST …/resolve requires a note (400 VALIDATION_FAILED on `note`), closes the alert, then 409 ALERT_CLOSED', async () => {
    const [open] = (await list(true)).content;

    const invalid = await apiError(http.post(`/emergency-alerts/${open.id}/resolve`, { note: '   ' }));
    expect([invalid.status, invalid.code]).toEqual([400, 'VALIDATION_FAILED']);
    expect(invalid.fieldErrors.note).toBeTruthy();
    const tooLong = await apiError(http.post(`/emergency-alerts/${open.id}/resolve`, { note: 'x'.repeat(201) }));
    expect(tooLong.fieldErrors.note).toBeTruthy();

    const resolved = await http.post<EmergencyAlert>(`/emergency-alerts/${open.id}/resolve`, { note: 'Guard escorted the resident out.' });
    expect(shapeProblems(resolved, alertRule)).toEqual([]);
    expect(resolved.status).toBe('RESOLVED');
    expect(resolved.closingNote).toBe('Guard escorted the resident out.');
    expect(resolved.closedAt).not.toBeNull();
    expect((await list(true)).content.map((a) => a.id)).not.toContain(open.id);

    const again = await apiError(http.post(`/emergency-alerts/${open.id}/resolve`, { note: 'Twice' }));
    expect([again.status, again.code]).toEqual([409, 'ALERT_CLOSED']);
  });
});
