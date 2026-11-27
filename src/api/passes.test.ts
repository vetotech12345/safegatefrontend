// Filter combinations and CSV rows of the pass logs, over the demo API's data.
import { beforeAll, describe, expect, it } from 'vitest';
import {
  GATE_PASS_CSV_HEADER, KID_PASS_CSV_HEADER, NO_FILTERS, csvDateTime, filterGatePasses, filterKidPasses, gatePassCsvRow, kidPassCsvRow,
  type PassFilters,
} from './passes';
import type { GatePass, KidExitPass } from './types/passes';
import { isoDate } from '../format';
import { signInAsAdmin } from '../test/render';
import { fetchAllPages } from '../utils/csv';

let gate: GatePass[] = [];
let kid: KidExitPass[] = [];
const dayOf = (iso: string) => isoDate(new Date(iso));
const daysAgo = (n: number) => isoDate(new Date(Date.now() - n * 86_400_000));
const f = (patch: Partial<PassFilters>): PassFilters => ({ ...NO_FILTERS, ...patch });

beforeAll(async () => {
  signInAsAdmin();
  const all = async <T,>(path: string) => [
    ...(await fetchAllPages<T>(path, { scope: 'CURRENT' })).rows, ...(await fetchAllPages<T>(path, { scope: 'PAST' })).rows,
  ];
  gate = await all<GatePass>('/gate-passes');
  kid = await all<KidExitPass>('/kid-exit-passes');
});

describe('filterGatePasses', () => {
  it('returns everything without filters', () => {
    expect(filterGatePasses(gate, NO_FILTERS)).toHaveLength(gate.length);
    expect(gate.length).toBeGreaterThan(20);
  });

  it('combines status and pass type', () => {
    const rows = filterGatePasses(gate, f({ status: 'EXITED', purpose: 'SALE' }));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((p) => p.status === 'EXITED' && p.purpose === 'SALE')).toBe(true);
    expect(rows).toHaveLength(gate.filter((p) => p.status === 'EXITED' && p.purpose === 'SALE').length);
  });

  it('combines flat and an inclusive date range on the start of the window', () => {
    const flatId = gate[0].flat.id;
    const from = daysAgo(3);
    const to = daysAgo(0);
    const rows = filterGatePasses(gate, f({ flatId, from, to }));
    expect(rows).toHaveLength(gate.filter((p) => p.flat.id === flatId && dayOf(p.validFrom) >= from && dayOf(p.validFrom) <= to).length);
    expect(rows.every((p) => p.flat.id === flatId)).toBe(true);

    const onlyThreeDaysAgo = filterGatePasses(gate, f({ from: daysAgo(3), to: daysAgo(3) }));
    expect(onlyThreeDaysAgo.map((p) => p.status)).toEqual(['REJECTED']);
  });

  it('returns nothing when filters exclude each other', () => {
    expect(filterGatePasses(gate, f({ status: 'ACTIVE', to: daysAgo(30) }))).toEqual([]);
  });
});

describe('filterKidPasses', () => {
  it('combines status, flat and date range, and ignores the pass type', () => {
    const returned = filterKidPasses(kid, f({ status: 'RETURNED', purpose: 'SALE' }));
    expect(returned).toHaveLength(kid.filter((p) => p.status === 'RETURNED').length);

    const flatId = kid[0].flat.id;
    const rows = filterKidPasses(kid, f({ flatId, status: 'RETURNED', from: daysAgo(20) }));
    expect(rows.every((p) => p.flat.id === flatId && p.status === 'RETURNED' && dayOf(p.validFrom) >= daysAgo(20))).toBe(true);
  });
});

describe('CSV rows', () => {
  it('match the header and use readable values', () => {
    const p = gate.find((x) => x.status === 'REJECTED');
    if (!p) throw new Error('Seed has no rejected gate pass');
    const row = gatePassCsvRow(p);
    expect(row).toHaveLength(GATE_PASS_CSV_HEADER.length);
    expect(row.slice(0, 3)).toEqual([p.code, p.flat.label, 'Donation']);
    expect(row[GATE_PASS_CSV_HEADER.indexOf('Status')]).toBe('Stopped');
    expect(row[GATE_PASS_CSV_HEADER.indexOf('Rejection reason')]).toBe(p.rejectionReason);
    expect(row[GATE_PASS_CSV_HEADER.indexOf('Valid from')]).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);

    const alone = kid.find((x) => x.companion === null);
    if (!alone) throw new Error('Seed has no child going alone');
    const kidRow = kidPassCsvRow(alone);
    expect(kidRow).toHaveLength(KID_PASS_CSV_HEADER.length);
    expect(kidRow[KID_PASS_CSV_HEADER.indexOf('With')]).toBe('Alone');
    expect(csvDateTime(null)).toBe('');
  });
});
