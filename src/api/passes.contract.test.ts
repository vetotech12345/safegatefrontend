// Contract test: the pass mock API (src/mock/passesData.ts) must serve the shapes and scopes in
// docs/contracts/admin-proposed.md ("Gate passes", "Kid exit passes") through the real HTTP client.
import { beforeEach, describe, expect, it } from 'vitest';
import { http } from './client';
import { ApiError } from './errors';
import type { GateRef, Page } from './types';
import {
  GATE_PASS_PURPOSES, GATE_PASS_STATUSES, KID_PASS_STATUSES, type GatePass, type GatePassItem, type KidExitPass, type PassPerson,
} from './types/passes';
import { arrayOf, flatRefRule, nullable, object, pageRule, shapeProblems, timelineRule } from '../test/contract';
import { signInAsAdmin } from '../test/render';

const person = object<PassPerson>({ name: 'string', mobile: 'string' });
const gateRef = object<GateRef>({ id: 'string', name: 'string' });
const gatePassRule = object<GatePass>({
  id: 'string', code: 'string', flat: flatRefRule, purpose: GATE_PASS_PURPOSES,
  items: arrayOf(object<GatePassItem>({ name: 'string', quantity: 'number' })),
  carrier: object<GatePass['carrier']>({ name: 'string', mobile: nullable('string') }), vehicleNumber: nullable('string'),
  validFrom: 'instant', validUntil: 'instant', status: GATE_PASS_STATUSES, createdBy: person, createdAt: 'instant',
  checkedAt: nullable('instant'), checkedBy: nullable('string'), gate: nullable(gateRef), rejectionReason: nullable('string'),
  history: arrayOf(timelineRule),
});
const kidPassRule = object<KidExitPass>({
  id: 'string', flat: flatRefRule, child: object<KidExitPass['child']>({ memberId: 'string', name: 'string' }),
  validFrom: 'instant', validUntil: 'instant', status: KID_PASS_STATUSES, createdBy: person, createdAt: 'instant',
  companion: nullable('string'), note: nullable('string'), exitAt: nullable('instant'), exitGate: nullable(gateRef),
  exitRecordedBy: nullable('string'), returnAt: nullable('instant'), returnRecordedBy: nullable('string'), history: arrayOf(timelineRule),
});

const list = <T,>(path: string, scope: string, page = 0) => http.get<Page<T>>(path, { scope, page, size: 100 });

describe('Gate pass API contract (mock)', () => {
  beforeEach(signInAsAdmin);

  it('CURRENT is ACTIVE passes only, valid-now first; PAST is everything else, newest first', async () => {
    const current = await list<GatePass>('/gate-passes', 'CURRENT');
    expect(shapeProblems(current, pageRule(gatePassRule))).toEqual([]);
    expect(current.content.length).toBeGreaterThan(0);
    expect(current.content.every((p) => p.status === 'ACTIVE')).toBe(true);
    const now = Date.now();
    expect(Date.parse(current.content[0].validFrom) <= now && now < Date.parse(current.content[0].validUntil)).toBe(true);

    const past = await list<GatePass>('/gate-passes', 'PAST');
    expect(shapeProblems(past, pageRule(gatePassRule))).toEqual([]);
    expect(past.content.every((p) => p.status !== 'ACTIVE')).toBe(true);
    const starts = past.content.map((p) => p.validFrom);
    expect(starts).toEqual([...starts].sort().reverse());
  });

  it('pages on the server and rejects an unknown scope', async () => {
    const first = await http.get<Page<GatePass>>('/gate-passes', { scope: 'PAST', page: 0, size: 10 });
    const second = await http.get<Page<GatePass>>('/gate-passes', { scope: 'PAST', page: 1, size: 10 });
    expect(first.content).toHaveLength(10);
    expect(second.content[0].id).not.toBe(first.content[0].id);
    await expect(list('/gate-passes', 'LATER')).rejects.toBeInstanceOf(ApiError);
  });

  it('GET /gate-passes/{id} returns one pass; 404 for an unknown id', async () => {
    const [p] = (await list<GatePass>('/gate-passes', 'PAST')).content;
    expect(shapeProblems(await http.get(`/gate-passes/${p.id}`), gatePassRule)).toEqual([]);
    await expect(http.get('/gate-passes/nope')).rejects.toMatchObject({ status: 404 });
  });
});

describe('Kid exit pass API contract (mock)', () => {
  beforeEach(signInAsAdmin);

  it('CURRENT is ACTIVE + EXITED with children out first; PAST is the rest, newest first', async () => {
    const current = await list<KidExitPass>('/kid-exit-passes', 'CURRENT');
    expect(shapeProblems(current, pageRule(kidPassRule))).toEqual([]);
    expect(current.content.every((p) => p.status === 'ACTIVE' || p.status === 'EXITED')).toBe(true);
    expect(current.content[0].status).toBe('EXITED');

    const past = await list<KidExitPass>('/kid-exit-passes', 'PAST');
    expect(shapeProblems(past, pageRule(kidPassRule))).toEqual([]);
    expect(past.content.every((p) => !['ACTIVE', 'EXITED'].includes(p.status))).toBe(true);
    const starts = past.content.map((p) => p.validFrom);
    expect(starts).toEqual([...starts].sort().reverse());
  });

  it('GET /kid-exit-passes/{id} returns one pass; 404 for an unknown id', async () => {
    const [p] = (await list<KidExitPass>('/kid-exit-passes', 'CURRENT')).content;
    expect(shapeProblems(await http.get(`/kid-exit-passes/${p.id}`), kidPassRule)).toEqual([]);
    await expect(http.get('/kid-exit-passes/nope')).rejects.toMatchObject({ status: 404 });
  });
});
