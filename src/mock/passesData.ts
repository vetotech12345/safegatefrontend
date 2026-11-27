// In-browser stand-in for the proposed gate-pass and kid-exit-pass lists, used when VITE_USE_MOCK=true.
// Contract: docs/contracts/admin-proposed.md ("Gate passes", "Kid exit passes"). Only the reads the admin log uses.
// Not society-aware (like the other non-parking demo modules).
import type { FlatRef, GateRef, Page, TimelineEvent } from '../api/types';
import {
  PASS_SCOPES, type GatePass, type GatePassItem, type GatePassPurpose, type GatePassStatus, type KidExitPass, type KidPassStatus,
} from '../api/types/passes';

type Q = Record<string, string | number | boolean | null | undefined>;
type Handler = (m: RegExpMatchArray, q: Q, body: unknown) => unknown;

export interface PassResident { name: string; mobile: string; flat: FlatRef; child: string }
export interface PassesMockContext {
  on: (method: string, pattern: string, handler: Handler) => void;
  fail: (status: number, code: string, message: string) => never;
  paginate: <T>(items: T[], q: Q) => Page<T>;
  uuid: () => string;
  rand: () => number;
  residents: PassResident[];
  gates: GateRef[];
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const GUARDS = ['Ramesh Yadav', 'Suresh Patil'];

const ev = (title: string, at: string, actor: string | null, status: string | null, description: string | null = null): TimelineEvent =>
  ({ title, at, actor, status, description });

export function registerPassesMocks(ctx: PassesMockContext) {
  const { on, fail, uuid, rand } = ctx;
  const iso = (ms: number) => new Date(ms).toISOString();
  const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const resident = (i: number) => ctx.residents[i % ctx.residents.length];
  const mainGate = ctx.gates[0] ?? null;
  const now = Date.now();

  // ---------------------------------------------------------------- gate passes
  function gatePass(r: PassResident, purpose: GatePassPurpose, items: GatePassItem[], carrier: string, vehicleNumber: string | null,
    from: number, hours: number, status: GatePassStatus, rejectionReason: string | null = null): GatePass {
    const createdAt = iso(from - DAY);
    const checked = status === 'EXITED' || status === 'REJECTED';
    const checkedAt = checked ? iso(from + HOUR) : null;
    const guard = pick(GUARDS);
    const history = [ev('Pass created', createdAt, r.name, 'ACTIVE')];
    if (status === 'EXITED') history.push(ev('Items let out', iso(from + HOUR), guard, 'EXITED'));
    if (status === 'REJECTED') history.push(ev('Stopped at the gate', iso(from + HOUR), guard, 'REJECTED', rejectionReason));
    if (status === 'CANCELLED') history.push(ev('Cancelled by resident', iso(from - HOUR), r.name, 'CANCELLED'));
    if (status === 'EXPIRED') history.push(ev('Expired unused', iso(from + hours * HOUR), null, 'EXPIRED'));
    return {
      id: uuid(), code: String(100000 + Math.floor(rand() * 900000)), flat: r.flat, purpose, items, carrier: { name: carrier, mobile: '9890011223' },
      vehicleNumber, validFrom: iso(from), validUntil: iso(from + hours * HOUR), status, createdBy: { name: r.name, mobile: r.mobile }, createdAt,
      checkedAt, checkedBy: checked ? guard : null, gate: checked ? mainGate : null, rejectionReason, history,
    };
  }
  const gatePasses: GatePass[] = [
    gatePass(resident(0), 'SHIFTING', [{ name: 'Carton box', quantity: 6 }, { name: 'Study table', quantity: 1 }], 'Raju (Shree Packers)', 'MH12KT4410', now + DAY, 8, 'ACTIVE'),
    gatePass(resident(1), 'REPAIR', [{ name: 'Washing machine', quantity: 1 }], 'Sai Appliances', null, now - HOUR, 4, 'ACTIVE'),
    gatePass(resident(2), 'SALE', [{ name: 'Sofa set', quantity: 1 }], 'Imran (OLX buyer)', 'MH14GH2211', now - 2 * DAY, 6, 'EXITED'),
    gatePass(resident(3), 'DONATION', [{ name: 'Bag of clothes', quantity: 4 }], 'Goonj volunteer', null, now - 3 * DAY, 4, 'REJECTED',
      'Carrier name did not match the pass'),
    gatePass(resident(0), 'REPAIR', [{ name: 'Microwave', quantity: 1 }], 'Croma service', null, now - 6 * DAY, 4, 'CANCELLED'),
    gatePass(resident(1), 'OTHER', [{ name: 'Old newspapers', quantity: 3 }], 'Kabadiwala', null, now - 10 * DAY, 3, 'EXPIRED'),
  ];
  const bulkItems: [GatePassPurpose, GatePassItem][] = [
    ['REPAIR', { name: 'Ceiling fan', quantity: 1 }], ['SALE', { name: 'Bicycle', quantity: 1 }], ['SHIFTING', { name: 'Carton box', quantity: 12 }],
    ['DONATION', { name: 'Books', quantity: 20 }], ['REPAIR', { name: 'Laptop', quantity: 1 }], ['OTHER', { name: 'Paint tins', quantity: 4 }],
  ];
  for (let i = 0; i < 24; i++) {
    const [purpose, item] = pick(bulkItems);
    const r = rand();
    const status: GatePassStatus = r < 0.75 ? 'EXITED' : r < 0.85 ? 'EXPIRED' : r < 0.93 ? 'CANCELLED' : 'REJECTED';
    gatePasses.push(gatePass(resident(i), purpose, [item], 'Carrier', null, now - (12 + i) * DAY - Math.floor(rand() * 8) * HOUR, 4, status,
      status === 'REJECTED' ? 'Items did not match the pass' : null));
  }

  // ---------------------------------------------------------------- kid exit passes
  function kidPass(r: PassResident, from: number, hours: number, status: KidPassStatus, companion: string | null, note: string | null): KidExitPass {
    const createdAt = iso(from - 2 * HOUR);
    const out = status === 'EXITED' || status === 'RETURNED';
    const guard = pick(GUARDS);
    const history = [ev('Pass created', createdAt, r.name, 'ACTIVE')];
    if (out) history.push(ev(`${r.child} left`, iso(from + 10 * MIN), guard, 'EXITED', companion ? `With ${companion}` : 'Alone'));
    if (status === 'RETURNED') history.push(ev(`${r.child} returned`, iso(from + (hours - 1) * HOUR), guard, 'RETURNED'));
    if (status === 'CANCELLED') history.push(ev('Cancelled by parent', iso(from - HOUR), r.name, 'CANCELLED'));
    if (status === 'EXPIRED') history.push(ev('Expired unused', iso(from + hours * HOUR), null, 'EXPIRED'));
    return {
      id: uuid(), flat: r.flat, child: { memberId: uuid(), name: r.child }, validFrom: iso(from), validUntil: iso(from + hours * HOUR), status,
      createdBy: { name: r.name, mobile: r.mobile }, createdAt, companion, note,
      exitAt: out ? iso(from + 10 * MIN) : null, exitGate: out ? mainGate : null, exitRecordedBy: out ? guard : null,
      returnAt: status === 'RETURNED' ? iso(from + (hours - 1) * HOUR) : null, returnRecordedBy: status === 'RETURNED' ? guard : null, history,
    };
  }
  const kidPasses: KidExitPass[] = [
    kidPass(resident(0), now + HOUR, 3, 'ACTIVE', 'Driver Ramu', 'Tuition'),
    kidPass(resident(1), now - HOUR, 3, 'EXITED', null, 'Cycling in the lane'),
    kidPass(resident(2), now - DAY, 4, 'RETURNED', 'Grandfather', 'Swimming class'),
    kidPass(resident(3), now - 2 * DAY, 2, 'CANCELLED', null, 'Friend’s birthday'),
    kidPass(resident(0), now - 5 * DAY, 2, 'EXPIRED', 'Driver Ramu', 'Football'),
  ];
  for (let i = 0; i < 20; i++) {
    kidPasses.push(kidPass(resident(i), now - (6 + i) * DAY - Math.floor(rand() * 6) * HOUR, 3, 'RETURNED', pick([null, 'Driver Ramu', 'Nanny']), pick(['Tuition', 'Park', null])));
  }

  // ---------------------------------------------------------------- routes
  const scopeOf = (q: Q) => {
    const raw = q.scope == null || q.scope === '' ? 'CURRENT' : String(q.scope);
    return PASS_SCOPES.find((s) => s === raw) ?? fail(400, 'VALIDATION_FAILED', `scope must be one of ${PASS_SCOPES.join(', ')}.`);
  };
  const newestFirst = <T extends { validFrom: string }>(a: T, b: T) => b.validFrom.localeCompare(a.validFrom);
  const validNow = (p: { validFrom: string; validUntil: string }) => Date.parse(p.validFrom) <= Date.now() && Date.now() < Date.parse(p.validUntil);

  on('GET', '/gate-passes', (_m, q) => {
    const current = scopeOf(q) === 'CURRENT';
    const rows = gatePasses.filter((p) => (p.status === 'ACTIVE') === current);
    rows.sort(current ? (a, b) => Number(validNow(b)) - Number(validNow(a)) || a.validFrom.localeCompare(b.validFrom) : newestFirst);
    return ctx.paginate(rows, q);
  });
  on('GET', '/gate-passes/{id}', (m) => gatePasses.find((p) => p.id === m[1]) ?? fail(404, 'NOT_FOUND', 'Gate pass not found.'));

  on('GET', '/kid-exit-passes', (_m, q) => {
    const current = scopeOf(q) === 'CURRENT';
    const isCurrent = (p: KidExitPass) => p.status === 'ACTIVE' || p.status === 'EXITED';
    const rows = kidPasses.filter((p) => isCurrent(p) === current);
    // Current: children out first (overdue before on time), then passes by start time.
    const rank = (p: KidExitPass) => (p.status === 'EXITED' ? (Date.parse(p.validUntil) < Date.now() ? 0 : 1) : 2);
    rows.sort(current ? (a, b) => rank(a) - rank(b) || a.validFrom.localeCompare(b.validFrom) : newestFirst);
    return ctx.paginate(rows, q);
  });
  on('GET', '/kid-exit-passes/{id}', (m) => kidPasses.find((p) => p.id === m[1]) ?? fail(404, 'NOT_FOUND', 'Kid exit pass not found.'));
}
