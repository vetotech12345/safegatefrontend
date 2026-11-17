// DEVELOPMENT ONLY — in-browser stand-in for the backend's vehicle & parking API (V9), used when VITE_USE_MOCK=true.
// Same paths, JSON shapes, enum values and main rules as the Spring Boot controllers. Data is kept per society
// (X-Society-Id) and resets on page reload, like the rest of the mock. Charges are computed here only because this
// module plays the server; the React screens display what the "server" returns and never compute totals.
// A simulated guard records a vehicle entry or exit every ~45 s while parking screens are polling.
import type {
  ActiveStatus, AllocationStatus, AllocationType, AmountCount, AreaRef, BillingUnit, ChargeStatus, FlatRef, GateRef,
  GuardParkingDashboard, Money, NumberFormat, Page, ParkingAllocation, ParkingArea, ParkingAvailability, ParkingCharges,
  ParkingConfig, ParkingOverview, ParkingPayment, ParkingPermit, ParkingQuote, ParkingRatePlan, ParkingReceipt, ParkingRequest,
  ParkingRequestStatus, ParkingRequestType, ParkingSession, ParkingSettings, ParkingSlot, ParkingUsage, ParkingVisitorBlock,
  PaymentEventType, PaymentMethod, PaymentPurpose, PaymentStatus, PermitRef, PermitStatus, PermitType, RateAppliesTo,
  RegistrationStatus, SlotCounts, SlotOperationalStatus, SlotRef, SocietyRef, TimelineEvent, Vehicle, VehicleCategory,
  VehicleRef, VehicleSearchResult, VehicleType,
} from '../api/types';

type Q = Record<string, string | number | boolean | null | undefined>;
type FieldError = { field: string; message: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Body = any;
type Handler = (m: RegExpMatchArray, q: Q, body: Body) => unknown;

export interface ParkingMockContext {
  on: (method: string, pattern: string, h: Handler) => void;
  fail: (status: number, code: string, message: string, errors?: FieldError[]) => never;
  paginate: <T>(items: T[], q: Q) => Page<T>;
  uuid: () => string;
  rand: () => number;
  /** X-Society-Id of the current request. */
  societyId: () => string | null;
  /** Society ids the signed-in admin belongs to. */
  memberOf: () => string[];
  actor: () => string;
  log: (action: string, entityType: string, entityId: string | null, summary: string) => void;
  greenwood: {
    society: SocietyRef; /** Live list (flats can be created at runtime). */ flats: () => FlatRef[]; gates: GateRef[]; residents: { name: string; flat: FlatRef }[];
    visitors: { id: string; name: string; mobile: string; flat: FlatRef; vehicleNumber: string | null; purpose: string | null }[];
  };
}

/** Extra mock societies (mock-only admin 9876500101 belongs to all three). */
export const LAKEVIEW: SocietyRef = { id: '6b1f3c2a-8d4e-4f7a-9c21-5e8a7b3d9f10', name: 'Lakeview Towers', city: 'Pune' };
export const PALM_GROVE: SocietyRef = { id: '9c4d2e1b-7a3f-4b8c-a6d5-2f1e0c9b8a77', name: 'Palm Grove Enclave', city: 'Nashik' };

// ---------------------------------------------------------------- records (entity-like, ids for references)
interface SettingsRec {
  visitorParkingEnabled: boolean; visitorParkingAutoApprove: boolean; maxVisitorParkingHours: number; paidParkingEnabled: boolean;
  externalPaidParkingAllowed: boolean; freeGraceMinutes: number; maxVehiclesPerFlat: number; maxTemporaryPermitDays: number;
  residentEntryRequiresPermit: boolean; paymentRequiredBeforeExit: boolean; emergencyOverrideAllowed: boolean;
  vehicleNumberFormat: NumberFormat; allowedVehicleTypes: VehicleType[]; acceptedPaymentMethods: PaymentMethod[]; currency: string;
  rules: string[]; updatedAt: string | null;
}
interface AreaRec { id: string; code: string; name: string; level: string | null; description: string | null; usage: ParkingUsage; vehicleTypes: VehicleType[]; status: ActiveStatus; createdAt: string; updatedAt: string }
interface SlotRec { id: string; areaId: string; number: string; vehicleType: VehicleType; usage: ParkingUsage; operationalStatus: SlotOperationalStatus; outOfServiceReason: string | null; notes: string | null; createdAt: string; updatedAt: string }
interface VehicleRec {
  id: string; registrationNumber: string; vehicleType: VehicleType; make: string | null; model: string | null; color: string | null;
  category: VehicleCategory; flatId: string | null; ownerName: string | null; active: boolean; status: RegistrationStatus;
  submittedAt: string | null; reviewedAt: string | null; reviewedBy: string | null; remarks: string | null; createdAt: string; updatedAt: string;
}
interface AllocationRec {
  id: string; slotId: string; allocationType: AllocationType; status: AllocationStatus; flatId: string | null; vehicleId: string | null;
  validFrom: string; validUntil: string | null; permitId: string | null; requestId: string | null; notes: string | null; endReason: string | null; createdAt: string;
}
interface PermitRec {
  id: string; permitNumber: string; type: PermitType; status: PermitStatus; holderName: string | null; vehicleNumber: string | null;
  vehicleType: VehicleType | null; vehicleId: string | null; flatId: string | null; slotId: string | null; areaId: string | null;
  validFrom: string; validUntil: string | null; issuedBy: string | null; conditions: string[]; revokedAt: string | null; revokeReason: string | null;
}
interface RequestRec {
  id: string; referenceNumber: string; type: ParkingRequestType; status: ParkingRequestStatus; flatId: string; vehicleId: string | null;
  vehicleNumber: string | null; vehicleType: VehicleType | null; preferredAreaId: string | null; rateId: string | null; validFrom: string | null;
  validUntil: string | null; reason: string | null; createdAt: string; decidedAt: string | null; decidedBy: string | null; decisionRemarks: string | null;
  slotId: string | null; permitId: string | null; visitor: ParkingVisitorBlock | null; requestedBy: string; autoApproved: boolean;
}
interface RateRec {
  id: string; code: string; name: string; description: string | null; billingUnit: BillingUnit; vehicleType: VehicleType | null; appliesTo: RateAppliesTo;
  amount: number; freeMinutes: number; gracePeriodMinutes: number; maxPerDay: number | null; overstayHourlyRate: number | null;
  taxPercent: number | null; taxLabel: string | null; areaId: string | null; effectiveFrom: string | null; effectiveUntil: string | null; active: boolean;
}
interface SessionRec {
  id: string; vehicleNumber: string; vehicleType: VehicleType; category: VehicleCategory; vehicleId: string | null; visitorId: string | null;
  visitorName: string | null; flatId: string | null; slotId: string | null; permitId: string | null; entryGateId: string; entryAt: string;
  exitGateId: string | null; exitAt: string | null; validUntil: string | null; status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  /** Pricing snapshot taken at entry: later rate edits don't change running sessions. */
  rate: RateRec | null; recordedBy: string; emergencyOverride: boolean; overrideReason: string | null; parkingRequestId: string | null;
  history: TimelineEvent[]; updatedAt: string;
}
interface Line { label: string; p: number }
interface PaymentEventRec { type: PaymentEventType; status: PaymentStatus; amount: number | null; method: PaymentMethod | null; reference: string | null; reason: string | null; actor: string | null; at: string }
interface PaymentRec {
  id: string; status: PaymentStatus; amount: number; method: PaymentMethod | null; purpose: PaymentPurpose; sessionId: string | null; permitId: string | null;
  vehicleNumber: string | null; description: string; reference: string | null; createdAt: string; paidAt: string | null; recordedBy: string | null;
  confirmedBy: string | null; statusReason: string | null; payerName: string | null; lines: Line[]; subtotal: number; tax: number; taxLabel: string | null;
  receiptId: string | null; receiptNumber: string | null; history: PaymentEventRec[];
}
interface QuoteRec {
  id: string; rateId: string | null; sessionId: string | null; permitId: string | null; from: string | null; until: string | null; billableMinutes: number;
  lines: Line[]; subtotal: number; tax: number; taxLabel: string | null; alreadyPaid: number; total: number; calculatedAt: string; expiresAt: string;
}
interface Store {
  society: SocietyRef; code: string; settings: SettingsRec; flats: FlatRef[]; gates: GateRef[]; areas: AreaRec[]; slots: SlotRec[];
  vehicles: VehicleRec[]; allocations: AllocationRec[]; permits: PermitRec[]; requests: RequestRec[]; rates: RateRec[];
  sessions: SessionRec[]; payments: PaymentRec[]; quotes: QuoteRec[]; seq: { permit: number; request: number; receipt: number };
  guard: string; lastTick: number;
}

// ---------------------------------------------------------------- small helpers
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();
const ms = (s: string | null | undefined) => (s ? Date.parse(s) : NaN);
const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const startOfLocalDay = (offsetDays = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offsetDays); return d.getTime(); };
const at = (dayOffset: number, hour: number, minute = 0) => startOfLocalDay(dayOffset) + hour * HOUR + minute * MIN;
const money = (p: number, currency: string): Money => ({ amount: (p / 100).toFixed(2), currency });
const toPaise = (v: unknown) => Math.round(Number(v) * 100);
const normalizeNumber = (s: unknown) => String(s ?? '').toUpperCase().replace(/[\s\-.]/g, '');
const INDIA = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/;
const BHARAT = /^\d{2}BH\d{4}[A-Z]{1,2}$/;
const GENERIC = /^[A-Z0-9]{4,13}$/;
const accepts = (t: VehicleType): VehicleType[] => (t === 'BIKE' || t === 'SCOOTER' ? ['BIKE', 'SCOOTER'] : [t]);
const fits = (vehicle: VehicleType | null | undefined, slotType: VehicleType) => !vehicle || accepts(slotType).includes(vehicle);
const ev = (title: string, when: string, actor: string | null, status: string | null, description: string | null = null): TimelineEvent =>
  ({ title, at: when, actor, status, description });
const isTrue = (v: unknown) => v === true || v === 'true';
const overlaps = (aFrom: number, aUntil: number | null, bFrom: number, bUntil: number | null) =>
  aFrom < (bUntil ?? Infinity) && bFrom < (aUntil ?? Infinity);
const LIVE: AllocationStatus[] = ['ACTIVE', 'PENDING', 'SUSPENDED'];
const BILL_UNIT_MIN: Record<BillingUnit, number> = { HOURLY: 60, DAILY: 1440, MONTHLY: 43200 };
const BILL_WORD: Record<BillingUnit, string> = { HOURLY: 'hour', DAILY: 'day', MONTHLY: 'month' };
const MANUAL: PaymentMethod[] = ['CASH', 'UPI_AT_GATE', 'CARD_AT_GATE', 'UPI', 'BANK_TRANSFER'];
const servingCategory = (c: VehicleCategory): ParkingUsage[] =>
  c === 'RESIDENT' ? ['RESIDENT', 'COMMON'] : c === 'VISITOR' ? ['VISITOR', 'COMMON'] : c === 'PAID' ? ['PAID', 'COMMON'] : [c, 'RESERVED'];
const servedBy = (u: ParkingUsage): ParkingUsage[] =>
  u === 'RESIDENT' || u === 'VISITOR' || u === 'PAID' ? [u, 'COMMON'] : u === 'COMMON' || u === 'RESERVED' ? [u] : [u, 'RESERVED'];
function allocationUsages(type: AllocationType, vehicle: VehicleRec | null): ParkingUsage[] {
  switch (type) {
    case 'PERMANENT': case 'TEMPORARY': return servingCategory('RESIDENT');
    case 'VISITOR': return servingCategory('VISITOR');
    case 'PAID': return ['PAID', 'COMMON', 'RESIDENT'];
    case 'SOCIETY': return vehicle && vehicle.category !== 'RESIDENT' ? servingCategory(vehicle.category) : ['SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY', 'RESERVED'];
  }
}
function requestUsages(r: RequestRec): ParkingUsage[] {
  switch (r.type) {
    case 'ADDITIONAL_SLOT': case 'TEMPORARY_PERMIT': return servingCategory('RESIDENT');
    case 'PAID_PERMIT': return ['PAID', 'COMMON', 'RESIDENT'];
    case 'VISITOR_SLOT': return r.rateId ? servedBy('PAID') : servedBy('VISITOR');
  }
}
const permitTypeFor = (type: AllocationType, vehicle: VehicleRec | null): PermitType =>
  type === 'PERMANENT' ? 'RESIDENT' : type === 'TEMPORARY' ? 'TEMPORARY' : type === 'VISITOR' ? 'VISITOR' : type === 'PAID' ? 'PAID_MONTHLY'
    : vehicle && ['SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY'].includes(vehicle.category) ? vehicle.category as PermitType : 'SOCIETY';

const defaultSettings = (): SettingsRec => ({
  visitorParkingEnabled: false, visitorParkingAutoApprove: false, maxVisitorParkingHours: 4, paidParkingEnabled: false,
  externalPaidParkingAllowed: false, freeGraceMinutes: 15, maxVehiclesPerFlat: 2, maxTemporaryPermitDays: 15, residentEntryRequiresPermit: false,
  paymentRequiredBeforeExit: true, emergencyOverrideAllowed: true, vehicleNumberFormat: 'INDIA', allowedVehicleTypes: [], acceptedPaymentMethods: [],
  currency: 'INR', rules: [], updatedAt: null,
});

// ====================================================================================================== register
export function registerParkingMocks(ctx: ParkingMockContext) {
  const { on, fail, paginate, uuid, rand } = ctx;
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const fieldError = (field: string, message: string): never => fail(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', [{ field, message }]);
  const required = (body: Body, fields: Record<string, string>) => {
    const errors = Object.entries(fields).filter(([f]) => body?.[f] === undefined || body?.[f] === null || String(body[f]).trim() === '')
      .map(([field, message]) => ({ field, message }));
    if (errors.length) fail(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', errors);
  };
  const nowIso = () => iso(Date.now());

  // -------------------------------------------------------------- stores
  const stores: Record<string, Store> = {};
  const newStore = (society: SocietyRef, code: string, flats: FlatRef[], gates: GateRef[], guard: string, settings: Partial<SettingsRec>): Store => ({
    society, code, settings: { ...defaultSettings(), ...settings }, flats, gates, areas: [], slots: [], vehicles: [], allocations: [], permits: [],
    requests: [], rates: [], sessions: [], payments: [], quotes: [], seq: { permit: 0, request: 0, receipt: 0 }, guard, lastTick: Date.now(),
  });
  const mkFlats = (towers: string[], floors: number, units: number) => towers.flatMap((t) =>
    Array.from({ length: floors * units }, (_, i) => {
      const number = `${Math.floor(i / units) + 1}${String((i % units) + 1).padStart(2, '0')}`;
      return { id: uuid(), tower: t, wing: null, number, label: `${t}-${number}` } as FlatRef;
    }));

  function store(): Store {
    const id = ctx.societyId();
    if (!id) fail(400, 'SOCIETY_CONTEXT_REQUIRED', 'Select a society (X-Society-Id header or societyId parameter).');
    if (!ctx.memberOf().includes(id!)) fail(403, 'SOCIETY_ACCESS_DENIED', "You don't have access to this society.");
    const st = stores[id!];
    if (!st) fail(403, 'SOCIETY_ACCESS_DENIED', "You don't have access to this society.");
    if (id === ctx.greenwood.society.id) st.flats = ctx.greenwood.flats();
    return st;
  }
  const cur = (st: Store) => st.settings.currency;
  const sym = (st: Store) => (cur(st) === 'INR' ? '₹' : `${cur(st)} `);
  const rupee = (st: Store, p: number) => `${sym(st)}${(p / 100).toFixed(2)}`;

  // -------------------------------------------------------------- lookups
  const flatOf = (st: Store, id: string | null) => (id ? st.flats.find((f) => f.id === id) ?? null : null);
  const areaOf = (st: Store, id: string | null) => (id ? st.areas.find((a) => a.id === id) ?? null : null);
  const slotOf = (st: Store, id: string | null) => (id ? st.slots.find((s) => s.id === id) ?? null : null);
  const vehicleOf = (st: Store, id: string | null) => (id ? st.vehicles.find((v) => v.id === id) ?? null : null);
  const permitOf = (st: Store, id: string | null) => (id ? st.permits.find((p) => p.id === id) ?? null : null);
  const rateOf = (st: Store, id: string | null) => (id ? st.rates.find((r) => r.id === id) ?? null : null);
  const gateOf = (st: Store, id: string | null) => (id ? st.gates.find((g) => g.id === id) ?? null : null);
  function need<T extends { id: string }>(xs: T[], id: string, code: string, message: string): T {
    const x = xs.find((i) => i.id === id);
    if (!x) fail(404, code, message);
    return x!;
  }

  const areaRef = (a: AreaRec): AreaRef => ({ id: a.id, name: a.name, level: a.level });
  const slotRef = (st: Store, s: SlotRec | null): SlotRef | null => {
    const a = s && areaOf(st, s.areaId);
    return s && a ? { id: s.id, number: s.number, area: areaRef(a), vehicleTypes: accepts(s.vehicleType) } : null;
  };
  const vehicleRef = (v: VehicleRec | null): VehicleRef | null =>
    v ? { id: v.id, registrationNumber: v.registrationNumber, vehicleType: v.vehicleType, make: v.make, model: v.model, color: v.color } : null;
  const permitRef = (p: PermitRec | null): PermitRef | null =>
    p ? { id: p.id, permitNumber: p.permitNumber, type: p.type, status: p.status, validUntil: p.validUntil } : null;

  // -------------------------------------------------------------- slot state (allocation covering now, active session, operational)
  const coversNow = (a: AllocationRec, now = Date.now()) => LIVE.includes(a.status) && ms(a.validFrom) <= now && (a.validUntil == null || ms(a.validUntil) > now);
  function slotState(st: Store, s: SlotRec) {
    const area = areaOf(st, s.areaId);
    const allocation = st.allocations.find((a) => a.slotId === s.id && coversNow(a)) ?? null;
    const session = st.sessions.find((x) => x.slotId === s.id && x.status === 'ACTIVE') ?? null;
    const blocked = s.operationalStatus !== 'ACTIVE' || !area || area.status !== 'ACTIVE';
    const allocated = !!allocation;
    const occupied = !!session;
    const reserved = s.usage === 'RESERVED' || allocated;
    const status = blocked ? 'BLOCKED' : occupied ? 'OCCUPIED' : reserved ? 'RESERVED' : 'AVAILABLE';
    return { area, allocation, session, blocked, allocated, occupied, reserved, status } as const;
  }
  function slotResponse(st: Store, s: SlotRec): ParkingSlot {
    const x = slotState(st, s);
    const a = x.allocation;
    const veh = a && vehicleOf(st, a.vehicleId);
    return {
      id: s.id, number: s.number, area: areaRef(x.area!), vehicleTypes: accepts(s.vehicleType), vehicleType: s.vehicleType, usage: s.usage,
      status: x.status, operationalStatus: s.operationalStatus, allocated: x.allocated, occupied: x.occupied, reserved: x.reserved,
      occupiedBy: x.session?.vehicleNumber ?? null,
      currentAllocation: a ? { id: a.id, allocationType: a.allocationType, status: a.status, flat: flatOf(st, a.flatId), vehicleNumber: veh?.registrationNumber ?? permitOf(st, a.permitId)?.vehicleNumber ?? null, validFrom: a.validFrom, validUntil: a.validUntil } : null,
      outOfServiceReason: s.outOfServiceReason, notes: s.notes, createdAt: s.createdAt, updatedAt: s.updatedAt,
    };
  }
  function counts(st: Store, slots: SlotRec[]): SlotCounts {
    const states = slots.map((s) => slotState(st, s));
    const total = states.length;
    const outOfService = states.filter((x) => x.blocked).length;
    const allocated = states.filter((x) => x.allocated).length;
    const occupied = states.filter((x) => x.occupied).length;
    return {
      total, inService: total - outOfService, outOfService, allocated, unallocated: total - allocated, occupied, vacant: total - occupied,
      reserved: states.filter((x) => x.reserved).length, available: states.filter((x) => x.status === 'AVAILABLE').length,
    };
  }
  function areaResponse(st: Store, a: AreaRec): ParkingArea {
    const inArea = st.slots.filter((s) => s.areaId === a.id);
    const c = counts(st, inArea);
    return {
      id: a.id, code: a.code, name: a.name, level: a.level, usage: a.usage, vehicleTypes: a.vehicleTypes, totalSlots: c.total,
      availableSlots: c.available, occupiedSlots: c.occupied, outOfServiceSlots: inArea.filter((s) => s.operationalStatus !== 'ACTIVE').length,
      reserved: a.usage === 'RESERVED' || a.usage === 'SOCIETY', notes: a.description, status: a.status, createdAt: a.createdAt, updatedAt: a.updatedAt,
    };
  }

  // -------------------------------------------------------------- vehicles
  function vehicleResponse(st: Store, v: VehicleRec): Vehicle {
    const alloc = st.allocations.find((a) => a.vehicleId === v.id && LIVE.includes(a.status) && (a.validUntil == null || ms(a.validUntil) > Date.now()));
    const permit = st.permits.find((p) => p.vehicleId === v.id && ['ACTIVE', 'PENDING_PAYMENT', 'SUSPENDED'].includes(p.status)) ?? null;
    return {
      id: v.id, registrationNumber: v.registrationNumber, vehicleType: v.vehicleType, make: v.make, model: v.model, color: v.color, category: v.category,
      society: st.society, flat: flatOf(st, v.flatId), ownerName: v.ownerName, active: v.active,
      registration: { status: v.status, submittedAt: v.submittedAt, reviewedAt: v.reviewedAt, reviewedBy: v.reviewedBy, remarks: v.remarks },
      assignedSlot: alloc ? slotRef(st, slotOf(st, alloc.slotId)) : null, activePermit: permitRef(permit), createdAt: v.createdAt, updatedAt: v.updatedAt,
    };
  }
  function validNumber(st: Store, raw: unknown, format?: NumberFormat) {
    const n = normalizeNumber(raw);
    const f = format ?? st.settings.vehicleNumberFormat;
    if (!GENERIC.test(n) || (f === 'INDIA' && !INDIA.test(n) && !BHARAT.test(n)))
      fail(400, 'INVALID_VEHICLE_NUMBER', 'Enter a valid vehicle number.', [{ field: 'registrationNumber', message: f === 'INDIA' ? 'Use the format MH 12 AB 1234' : 'Use 4–13 letters and digits' }]);
    return n;
  }
  function setVehicleLinks(st: Store, v: VehicleRec, from: PermitStatus[], to: PermitStatus, allocFrom: AllocationStatus[], allocTo: AllocationStatus) {
    for (const p of st.permits) if (p.vehicleId === v.id && from.includes(p.status)) p.status = to;
    for (const a of st.allocations) if (a.vehicleId === v.id && allocFrom.includes(a.status)) a.status = allocTo;
  }

  // -------------------------------------------------------------- pricing (server role)
  function price(st: Store, rate: RateRec, fromMs: number, untilMs: number, validUntilMs: number | null) {
    const minutes = Math.max(0, Math.ceil((untilMs - fromMs) / MIN));
    const lines: Line[] = [];
    const billable = minutes <= st.settings.freeGraceMinutes ? 0 : Math.max(0, minutes - rate.freeMinutes);
    if (billable > 0) {
      const units = Math.ceil(billable / BILL_UNIT_MIN[rate.billingUnit]);
      let p = units * rate.amount;
      let label = `${units} ${BILL_WORD[rate.billingUnit]}${units > 1 ? 's' : ''} × ${rupee(st, rate.amount)}`;
      if (rate.billingUnit === 'HOURLY' && rate.maxPerDay != null) {
        const days = Math.ceil(billable / 1440);
        if (p > days * rate.maxPerDay) { p = days * rate.maxPerDay; label = `${days} day${days > 1 ? 's' : ''} at the daily cap of ${rupee(st, rate.maxPerDay)}`; }
      }
      lines.push({ label, p });
    }
    if (validUntilMs && rate.overstayHourlyRate) {
      const over = untilMs - validUntilMs - rate.gracePeriodMinutes * MIN;
      if (over > 0) { const h = Math.ceil(over / HOUR); lines.push({ label: `Overstay ${h} h × ${rupee(st, rate.overstayHourlyRate)}`, p: h * rate.overstayHourlyRate }); }
    }
    const subtotal = lines.reduce((s, l) => s + l.p, 0);
    const tax = rate.taxPercent ? Math.round((subtotal * rate.taxPercent) / 100) : 0;
    return { billableMinutes: billable, lines, subtotal, tax };
  }
  const paidFor = (st: Store, key: 'sessionId' | 'permitId', id: string) =>
    st.payments.filter((p) => p[key] === id && (p.status === 'PAID')).reduce((s, p) => s + p.amount, 0);
  function sessionDue(st: Store, s: SessionRec) {
    if (!s.rate) return null;
    const pr = price(st, s.rate, ms(s.entryAt), s.exitAt ? ms(s.exitAt) : Date.now(), s.validUntil ? ms(s.validUntil) : null);
    const total = pr.subtotal + pr.tax;
    const pays = st.payments.filter((p) => p.sessionId === s.id);
    const paid = paidFor(st, 'sessionId', s.id);
    const waived = pays.some((p) => p.status === 'WAIVED');
    const outstanding = waived || s.status === 'CANCELLED' ? 0 : Math.max(0, total - paid);
    return { ...pr, total, paid, outstanding, waived, pays };
  }
  function chargesOf(st: Store, s: SessionRec): ParkingCharges | null {
    const d = sessionDue(st, s);
    if (!d) return null;
    const last = d.pays[d.pays.length - 1];
    const status: ChargeStatus = d.waived ? 'WAIVED' : d.total === 0 && !d.pays.length ? 'NOT_APPLICABLE' : d.outstanding === 0 ? 'PAID'
      : last?.status === 'FAILED' ? 'FAILED' : 'PENDING';
    const lastPaid = [...d.pays].reverse().find((p) => p.status === 'PAID');
    return {
      rate: rateResponse(st, s.rate!), estimated: s.exitAt ? null : money(d.total, cur(st)), final: s.exitAt ? money(d.total, cur(st)) : null,
      paymentStatus: status, paymentId: last?.id ?? null, paidUntil: lastPaid?.paidAt ?? null, paid: money(d.paid, cur(st)), outstanding: money(d.outstanding, cur(st)),
    };
  }
  function makeQuote(st: Store, rate: RateRec, fromMs: number, untilMs: number, session: SessionRec | null, permitId: string | null = null): QuoteRec {
    const pr = price(st, rate, fromMs, untilMs, session?.validUntil ? ms(session.validUntil) : null);
    const alreadyPaid = session ? paidFor(st, 'sessionId', session.id) : 0;
    const q: QuoteRec = {
      id: uuid(), rateId: rate.id, sessionId: session?.id ?? null, permitId, from: iso(fromMs), until: iso(untilMs), billableMinutes: pr.billableMinutes,
      lines: pr.lines, subtotal: pr.subtotal, tax: pr.tax, taxLabel: rate.taxLabel, alreadyPaid, total: Math.max(0, pr.subtotal + pr.tax - alreadyPaid),
      calculatedAt: nowIso(), expiresAt: iso(Date.now() + 10 * MIN),
    };
    st.quotes.push(q);
    if (st.quotes.length > 200) st.quotes.splice(0, st.quotes.length - 200);
    return q;
  }
  const quoteResponse = (st: Store, q: QuoteRec): ParkingQuote => ({
    id: q.id, rate: q.rateId ? rateResponse(st, rateOf(st, q.rateId)!) : null, sessionId: q.sessionId, permitId: q.permitId, from: q.from, until: q.until,
    billableMinutes: q.billableMinutes, lines: q.lines.map((l) => ({ label: l.label, amount: money(l.p, cur(st)) })), subtotal: money(q.subtotal, cur(st)),
    tax: money(q.tax, cur(st)), taxLabel: q.taxLabel, alreadyPaid: money(q.alreadyPaid, cur(st)), total: money(q.total, cur(st)), calculatedAt: q.calculatedAt, expiresAt: q.expiresAt,
  });
  const rateResponse = (st: Store, r: RateRec): ParkingRatePlan => ({
    id: r.id, code: r.code, name: r.name, description: r.description, billingUnit: r.billingUnit, vehicleType: r.vehicleType, appliesTo: r.appliesTo,
    amount: money(r.amount, cur(st)), freeMinutes: r.freeMinutes, gracePeriodMinutes: r.gracePeriodMinutes,
    maxPerDay: r.maxPerDay == null ? null : money(r.maxPerDay, cur(st)), overstayHourlyRate: r.overstayHourlyRate == null ? null : money(r.overstayHourlyRate, cur(st)),
    taxPercent: r.taxPercent == null ? null : r.taxPercent.toFixed(2), taxLabel: r.taxLabel, area: r.areaId ? areaRef(areaOf(st, r.areaId)!) : null,
    effectiveFrom: r.effectiveFrom, effectiveUntil: r.effectiveUntil, active: r.active,
  });
  const inEffect = (r: RateRec) => r.active && (!r.effectiveFrom || ms(r.effectiveFrom) <= Date.now()) && (!r.effectiveUntil || ms(r.effectiveUntil) > Date.now());

  // -------------------------------------------------------------- payments
  function receiptResponse(st: Store, p: PaymentRec): ParkingReceipt | null {
    if (!p.receiptId) return null;
    return {
      id: p.receiptId, paymentId: p.id, receiptNumber: p.receiptNumber!, issuedAt: p.paidAt ?? p.createdAt, payerName: p.payerName, societyName: st.society.name,
      vehicleNumber: p.vehicleNumber, lines: p.lines.map((l) => ({ label: l.label, amount: money(l.p, cur(st)) })), subtotal: money(p.subtotal, cur(st)),
      tax: money(p.tax, cur(st)), taxLabel: p.taxLabel, total: money(p.amount, cur(st)), issuedBy: p.confirmedBy ?? p.recordedBy,
    };
  }
  const paymentResponse = (st: Store, p: PaymentRec): ParkingPayment => ({
    id: p.id, status: p.status, amount: money(p.amount, cur(st)), method: p.method, purpose: p.purpose, sessionId: p.sessionId, permitId: p.permitId,
    vehicleNumber: p.vehicleNumber, description: p.description, reference: p.reference, createdAt: p.createdAt, paidAt: p.paidAt, recordedBy: p.recordedBy,
    confirmedBy: p.confirmedBy, statusReason: p.statusReason, receipt: receiptResponse(st, p),
    history: p.history.map((h) => ({ ...h, amount: h.amount == null ? null : money(h.amount, cur(st)) })),
  });
  function issueReceipt(st: Store, p: PaymentRec) {
    if (p.receiptId) return;
    p.receiptId = uuid();
    p.receiptNumber = `${st.code}-R-${String(++st.seq.receipt).padStart(6, '0')}`;
  }
  function newPayment(st: Store, init: Partial<PaymentRec> & Pick<PaymentRec, 'purpose' | 'amount' | 'description'>, actor: string): PaymentRec {
    const p: PaymentRec = {
      id: uuid(), status: 'PENDING', method: null, sessionId: null, permitId: null, vehicleNumber: null, reference: null, createdAt: nowIso(), paidAt: null,
      recordedBy: actor, confirmedBy: null, statusReason: null, payerName: null, lines: [], subtotal: init.amount, tax: 0, taxLabel: null,
      receiptId: null, receiptNumber: null, history: [], ...init,
    };
    p.history.push({ type: 'CREATED', status: 'PENDING', amount: p.amount, method: p.method, reference: p.reference, reason: null, actor, at: p.createdAt });
    st.payments.push(p);
    return p;
  }
  function confirmPayment(st: Store, p: PaymentRec, actor: string, when = nowIso()) {
    p.status = 'PAID';
    p.paidAt = when;
    p.confirmedBy = actor;
    issueReceipt(st, p);
    p.history.push({ type: 'CONFIRMED', status: 'PAID', amount: p.amount, method: p.method, reference: p.reference, reason: null, actor, at: when });
    if (p.permitId) {
      const permit = permitOf(st, p.permitId);
      if (permit && permit.status === 'PENDING_PAYMENT') {
        permit.status = 'ACTIVE';
        for (const a of st.allocations) if (a.permitId === permit.id && a.status === 'PENDING') a.status = 'ACTIVE';
      }
    }
    if (p.sessionId) {
      const s = st.sessions.find((x) => x.id === p.sessionId);
      if (s) { s.history.push(ev('Payment recorded', when, actor, 'PAID', `${rupee(st, p.amount)} · ${p.method ? p.method.replace(/_/g, ' ').toLowerCase() : ''}`)); s.updatedAt = when; }
    }
  }
  /** Outstanding amount and description for a manual payment / waiver target. */
  function target(st: Store, body: Body) {
    if (!!body?.sessionId === !!body?.permitId) fieldError('sessionId', 'Choose a parking session or a permit.');
    if (body.sessionId) {
      const s = need(st.sessions, body.sessionId, 'PARKING_SESSION_NOT_FOUND', 'This parking session does not exist.');
      const d = sessionDue(st, s);
      if (!d) fail(409, 'RATE_NOT_APPLICABLE', 'This session has no parking charges.');
      return { key: 'sessionId' as const, id: s.id, outstanding: d!.outstanding, lines: d!.lines, tax: d!.tax, taxLabel: s.rate!.taxLabel, vehicleNumber: s.vehicleNumber,
        description: `Parking ${s.vehicleNumber} · ${slotOf(st, s.slotId)?.number ?? 'no slot'}` };
    }
    const permit = need(st.permits, body.permitId, 'PERMIT_NOT_FOUND', 'This parking permit does not exist.');
    const pending = st.payments.find((p) => p.permitId === permit.id && p.status === 'PENDING');
    return { key: 'permitId' as const, id: permit.id, outstanding: pending ? pending.amount : 0, lines: pending?.lines ?? [], tax: pending?.tax ?? 0, taxLabel: pending?.taxLabel ?? null,
      vehicleNumber: permit.vehicleNumber, description: `Permit ${permit.permitNumber}` };
  }

  // -------------------------------------------------------------- allocations & permits
  const allocationResponse = (st: Store, a: AllocationRec): ParkingAllocation => ({
    id: a.id, slot: slotRef(st, slotOf(st, a.slotId))!, allocationType: a.allocationType, status: a.status, flat: flatOf(st, a.flatId),
    vehicle: vehicleRef(vehicleOf(st, a.vehicleId)), validFrom: a.validFrom, validUntil: a.validUntil, permit: permitRef(permitOf(st, a.permitId)),
    requestId: a.requestId, notes: a.notes, endReason: a.endReason, createdAt: a.createdAt,
  });
  const permitResponse = (st: Store, p: PermitRec): ParkingPermit => ({
    id: p.id, permitNumber: p.permitNumber, type: p.type, status: p.status, holderName: p.holderName, vehicleNumber: p.vehicleNumber, vehicleType: p.vehicleType,
    vehicleId: p.vehicleId, flat: flatOf(st, p.flatId), slot: slotRef(st, slotOf(st, p.slotId)), area: p.areaId ? areaRef(areaOf(st, p.areaId)!) : null,
    validFrom: p.validFrom, validUntil: p.validUntil, issuedBy: p.issuedBy, conditions: p.conditions, revokedAt: p.revokedAt, revokeReason: p.revokeReason,
  });
  /** Backend checks: in service, area active, usage and vehicle type suitable, no overlapping live allocation. */
  function requireSlotFor(st: Store, slot: SlotRec, usages: ParkingUsage[] | null, vehicleType: VehicleType | null, fromMs: number, untilMs: number | null, exceptAllocationId?: string) {
    const area = areaOf(st, slot.areaId);
    if (slot.operationalStatus !== 'ACTIVE') fail(409, 'SLOT_OUT_OF_SERVICE', 'This parking slot is out of service.');
    if (!area || area.status !== 'ACTIVE') fail(409, 'PARKING_AREA_INACTIVE', 'This parking area is not active.');
    if ((usages && !usages.includes(slot.usage)) || !fits(vehicleType, slot.vehicleType)) fail(409, 'SLOT_NOT_SUITABLE', 'This slot is not meant for this vehicle or purpose.');
    if (st.allocations.some((a) => a.id !== exceptAllocationId && a.slotId === slot.id && LIVE.includes(a.status) && overlaps(ms(a.validFrom), a.validUntil ? ms(a.validUntil) : null, fromMs, untilMs)))
      fail(409, 'ALLOCATION_CONFLICT', 'The slot is already allocated for this period.');
  }
  function findFreeSlot(st: Store, usages: ParkingUsage[], vehicleType: VehicleType | null, fromMs: number, untilMs: number | null, preferredAreaId: string | null) {
    const candidates = st.slots.filter((s) => {
      const x = slotState(st, s);
      return !x.blocked && usages.includes(s.usage) && fits(vehicleType, s.vehicleType) && !(x.occupied && fromMs <= Date.now())
        && !st.allocations.some((a) => a.slotId === s.id && LIVE.includes(a.status) && overlaps(ms(a.validFrom), a.validUntil ? ms(a.validUntil) : null, fromMs, untilMs));
    });
    return candidates.find((s) => s.areaId === preferredAreaId) ?? candidates[0] ?? null;
  }
  function newPermit(st: Store, init: Partial<PermitRec> & Pick<PermitRec, 'type'>, actor: string): PermitRec {
    const p: PermitRec = {
      id: uuid(), permitNumber: `${st.code}-P-${String(++st.seq.permit).padStart(4, '0')}`, status: 'ACTIVE', holderName: null, vehicleNumber: null, vehicleType: null,
      vehicleId: null, flatId: null, slotId: null, areaId: null, validFrom: nowIso(), validUntil: null, issuedBy: actor, conditions: [], revokedAt: null, revokeReason: null, ...init,
    };
    st.permits.push(p);
    return p;
  }
  function newAllocation(st: Store, init: Partial<AllocationRec> & Pick<AllocationRec, 'slotId' | 'allocationType'>): AllocationRec {
    const a: AllocationRec = { id: uuid(), status: 'ACTIVE', flatId: null, vehicleId: null, validFrom: nowIso(), validUntil: null, permitId: null, requestId: null, notes: null, endReason: null, createdAt: nowIso(), ...init };
    st.allocations.push(a);
    return a;
  }

  // -------------------------------------------------------------- requests
  function requestResponse(st: Store, r: RequestRec): ParkingRequest {
    const rate = rateOf(st, r.rateId);
    let quote: ParkingQuote | null = null;
    if (rate && r.validFrom && r.validUntil) quote = quoteResponse(st, makeQuote(st, rate, ms(r.validFrom), ms(r.validUntil), null));
    return {
      id: r.id, referenceNumber: r.referenceNumber, type: r.type, status: r.status, flat: flatOf(st, r.flatId)!, vehicle: vehicleRef(vehicleOf(st, r.vehicleId)),
      vehicleNumber: r.vehicleNumber, vehicleType: r.vehicleType, preferredArea: r.preferredAreaId ? areaRef(areaOf(st, r.preferredAreaId)!) : null,
      rate: rate ? rateResponse(st, rate) : null, validFrom: r.validFrom, validUntil: r.validUntil, reason: r.reason, createdAt: r.createdAt, decidedAt: r.decidedAt,
      decidedBy: r.decidedBy, decisionRemarks: r.decisionRemarks, assignedSlot: slotRef(st, slotOf(st, r.slotId)), permit: permitRef(permitOf(st, r.permitId)),
      visitor: r.visitor, quote, requestedBy: r.requestedBy, autoApproved: r.autoApproved,
    };
  }
  function approveRequest(st: Store, r: RequestRec, slotId: string | null, remarks: string | null, actor: string) {
    if (r.status !== 'PENDING') fail(409, 'REQUEST_ALREADY_DECIDED', 'This request has already been handled.');
    const fromMs = r.validFrom ? Math.max(ms(r.validFrom), Date.now()) : Date.now();
    const untilMs = r.validUntil ? ms(r.validUntil) : null;
    const usages = requestUsages(r);
    let slot: SlotRec | null = null;
    if (slotId) {
      slot = need(st.slots, slotId, 'PARKING_SLOT_NOT_FOUND', 'This parking slot does not exist.');
      requireSlotFor(st, slot, usages, r.vehicleType, fromMs, untilMs);
    } else if (r.type !== 'TEMPORARY_PERMIT') {
      slot = findFreeSlot(st, usages, r.vehicleType, fromMs, untilMs, r.preferredAreaId);
      if (!slot && r.type !== 'PAID_PERMIT') fail(409, 'PARKING_UNAVAILABLE', 'No suitable parking slot is free for this time.');
    }
    const vehicle = vehicleOf(st, r.vehicleId);
    const flat = flatOf(st, r.flatId);
    const type: PermitType = r.type === 'ADDITIONAL_SLOT' ? 'RESIDENT' : r.type === 'TEMPORARY_PERMIT' ? 'TEMPORARY' : r.type === 'PAID_PERMIT' ? 'PAID_MONTHLY' : 'VISITOR';
    const paidPermit = r.type === 'PAID_PERMIT';
    const permit = newPermit(st, {
      type, status: paidPermit ? 'PENDING_PAYMENT' : 'ACTIVE', holderName: r.visitor?.name ?? vehicle?.ownerName ?? null,
      vehicleNumber: vehicle?.registrationNumber ?? r.vehicleNumber, vehicleType: vehicle?.vehicleType ?? r.vehicleType, vehicleId: vehicle?.id ?? null,
      flatId: r.flatId, slotId: slot?.id ?? null, areaId: slot?.areaId ?? r.preferredAreaId, validFrom: iso(fromMs), validUntil: r.validUntil,
      conditions: r.type === 'VISITOR_SLOT' ? [`Visiting ${flat?.label}`] : [],
    }, actor);
    if (slot) {
      newAllocation(st, {
        slotId: slot.id, allocationType: r.type === 'ADDITIONAL_SLOT' ? 'PERMANENT' : r.type === 'TEMPORARY_PERMIT' ? 'TEMPORARY' : paidPermit ? 'PAID' : r.rateId ? 'PAID' : 'VISITOR',
        status: paidPermit ? 'PENDING' : 'ACTIVE', flatId: r.flatId, vehicleId: vehicle?.id ?? null, validFrom: iso(fromMs), validUntil: r.validUntil,
        permitId: permit.id, requestId: r.id,
      });
    }
    if (paidPermit) {
      const rate = rateOf(st, r.rateId);
      if (rate && r.validFrom && r.validUntil) {
        const q = makeQuote(st, rate, ms(r.validFrom), ms(r.validUntil), null, permit.id);
        newPayment(st, { purpose: 'PERMIT', permitId: permit.id, amount: q.total, subtotal: q.subtotal, tax: q.tax, taxLabel: q.taxLabel, lines: q.lines,
          vehicleNumber: permit.vehicleNumber, description: `Monthly permit ${permit.permitNumber}`, payerName: vehicle?.ownerName ?? null }, actor);
      }
    }
    Object.assign(r, { status: 'APPROVED', decidedAt: nowIso(), decidedBy: actor, decisionRemarks: remarks, slotId: slot?.id ?? null, permitId: permit.id });
  }

  // -------------------------------------------------------------- sessions
  function displayStatus(st: Store, s: SessionRec) {
    if (s.status !== 'ACTIVE') return s.status;
    return s.validUntil && ms(s.validUntil) + st.settings.freeGraceMinutes * MIN < Date.now() ? 'OVERSTAY' : 'ACTIVE';
  }
  function sessionResponse(st: Store, s: SessionRec): ParkingSession {
    const charges = chargesOf(st, s);
    const blocked = s.status === 'ACTIVE' && st.settings.paymentRequiredBeforeExit && !!charges && Number(charges.outstanding?.amount ?? 0) > 0;
    const entryGate = gateOf(st, s.entryGateId);
    return {
      id: s.id, vehicleNumber: s.vehicleNumber, vehicleType: s.vehicleType, category: s.category, vehicle: vehicleRef(vehicleOf(st, s.vehicleId)),
      visitorId: s.visitorId, visitorName: s.visitorName, flat: flatOf(st, s.flatId), slot: slotRef(st, slotOf(st, s.slotId)), permit: permitRef(permitOf(st, s.permitId)),
      entryGate, entryAt: s.entryAt, exitGate: gateOf(st, s.exitGateId), exitAt: s.exitAt, validUntil: s.validUntil, status: displayStatus(st, s), charges,
      exitAllowed: s.status === 'ACTIVE' && !blocked, exitBlockedReason: blocked ? 'Parking charges are outstanding. Collect the payment before exit.' : null,
      recordedBy: s.recordedBy, emergencyOverride: s.emergencyOverride, overrideReason: s.overrideReason, parkingRequestId: s.parkingRequestId, history: s.history,
    };
  }
  function enterVehicle(st: Store, init: Omit<SessionRec, 'id' | 'exitGateId' | 'exitAt' | 'status' | 'history' | 'updatedAt' | 'recordedBy' | 'emergencyOverride' | 'overrideReason' | 'parkingRequestId'> & Partial<SessionRec>): SessionRec {
    const gate = gateOf(st, init.entryGateId);
    const slot = slotOf(st, init.slotId);
    const s: SessionRec = {
      id: uuid(), exitGateId: null, exitAt: null, status: 'ACTIVE', recordedBy: st.guard, emergencyOverride: false, overrideReason: null, parkingRequestId: null,
      history: [], updatedAt: init.entryAt, ...init,
    };
    s.history.push(ev('Vehicle verified', iso(ms(s.entryAt) - MIN), s.recordedBy, s.emergencyOverride ? 'DENIED' : 'ALLOWED', gate?.name ?? null));
    s.history.push(ev(s.emergencyOverride ? 'Emergency entry (override)' : 'Entered', s.entryAt, s.recordedBy, 'ACTIVE',
      [gate?.name, slot ? `slot ${slot.number}` : null, s.overrideReason].filter(Boolean).join(' · ') || null));
    st.sessions.push(s);
    return s;
  }
  function exitVehicle(st: Store, s: SessionRec, whenMs: number, method?: PaymentMethod) {
    s.exitAt = iso(whenMs);
    const due = sessionDue(st, s);
    if (due && due.outstanding > 0) {
      const m = method ?? pick<PaymentMethod>(['CASH', 'CASH', 'UPI_AT_GATE', 'UPI_AT_GATE', 'CARD_AT_GATE']);
      const p = newPayment(st, { purpose: 'SESSION', sessionId: s.id, amount: due.outstanding, subtotal: due.subtotal, tax: due.tax, taxLabel: s.rate!.taxLabel,
        lines: due.lines, method: m, vehicleNumber: s.vehicleNumber, description: `Parking ${s.vehicleNumber} · ${slotOf(st, s.slotId)?.number ?? ''}`,
        reference: m === 'CASH' ? null : `${m === 'CARD_AT_GATE' ? 'POS' : 'UPI'}${between(100000, 999999)}`, createdAt: iso(whenMs - MIN) }, st.guard);
      p.history[0].at = p.createdAt;
      confirmPayment(st, p, st.guard, iso(whenMs - MIN));
    }
    s.exitGateId = s.entryGateId;
    s.status = 'COMPLETED';
    s.history.push(ev('Exited', s.exitAt, st.guard, 'COMPLETED', gateOf(st, s.exitGateId)?.name ?? null));
    s.updatedAt = s.exitAt;
  }
  function filterSessions(st: Store, q: Q) {
    const scope = String(q.scope || 'HISTORY');
    const term = q.q ? normalizeNumber(q.q) : '';
    return st.sessions.filter((s) => {
      if (scope === 'ACTIVE' && s.status !== 'ACTIVE') return false;
      if (scope === 'OVERSTAY' && displayStatus(st, s) !== 'OVERSTAY') return false;
      if (q.vehicleId && s.vehicleId !== q.vehicleId) return false;
      if (q.category && s.category !== q.category) return false;
      if (isTrue(q.paid) && !s.rate) return false;
      if (q.from && ms(s.entryAt) < ms(String(q.from))) return false;
      if (q.to && ms(s.entryAt) >= ms(String(q.to))) return false;
      return !term || s.vehicleNumber.includes(term);
    }).sort((a, b) => ms(b.entryAt) - ms(a.entryAt));
  }

  // -------------------------------------------------------------- simulated guard (gate events while screens poll)
  function tick(st: Store) {
    if (Date.now() - st.lastTick < 45_000 || !st.gates.length || !st.slots.length) return;
    st.lastTick = Date.now();
    const active = st.sessions.filter((s) => s.status === 'ACTIVE');
    if (active.length && rand() < 0.45) {
      exitVehicle(st, pick(active), Date.now());
      return;
    }
    const inside = new Set(active.map((s) => s.vehicleNumber));
    const resident = st.vehicles.filter((v) => v.category === 'RESIDENT' && v.status === 'APPROVED' && v.active && !inside.has(v.registrationNumber));
    const v = resident.length ? pick(resident) : null;
    const alloc = v && st.allocations.find((a) => a.vehicleId === v.id && coversNow(a) && a.status === 'ACTIVE');
    if (v && alloc && !slotState(st, slotOf(st, alloc.slotId)!).occupied) {
      enterVehicle(st, { vehicleNumber: v.registrationNumber, vehicleType: v.vehicleType, category: 'RESIDENT', vehicleId: v.id, visitorId: null, visitorName: null,
        flatId: v.flatId, slotId: alloc.slotId, permitId: alloc.permitId, entryGateId: st.gates[0].id, entryAt: nowIso(), validUntil: null, rate: null });
    } else if (st.settings.paidParkingEnabled) {
      const rate = st.rates.find((r) => inEffect(r) && r.appliesTo === 'PUBLIC' && r.billingUnit === 'HOURLY');
      const slot = rate && findFreeSlot(st, servedBy('PAID'), 'CAR', Date.now(), Date.now() + 2 * HOUR, null);
      if (rate && slot) enterVehicle(st, { vehicleNumber: `MH${between(10, 14)}${String.fromCharCode(65 + between(0, 25))}${String.fromCharCode(65 + between(0, 25))}${between(1000, 9999)}`,
        vehicleType: 'CAR', category: 'PAID', vehicleId: null, visitorId: null, visitorName: null, flatId: null, slotId: slot.id, permitId: null,
        entryGateId: st.gates[0].id, entryAt: nowIso(), validUntil: null, rate: { ...rate } });
    }
  }

  // ==================================================================================================== seed
  const MAKES: { type: VehicleType; make: string; model: string }[] = [
    { type: 'CAR', make: 'Maruti Suzuki', model: 'Swift' }, { type: 'CAR', make: 'Hyundai', model: 'Creta' }, { type: 'CAR', make: 'Tata', model: 'Nexon' },
    { type: 'CAR', make: 'Honda', model: 'City' }, { type: 'CAR', make: 'Kia', model: 'Seltos' }, { type: 'CAR', make: 'Mahindra', model: 'XUV700' },
    { type: 'CAR', make: 'Toyota', model: 'Innova Crysta' }, { type: 'CAR', make: 'Maruti Suzuki', model: 'Baleno' }, { type: 'CAR', make: 'Tata', model: 'Punch EV' },
  ];
  const TWO: { type: VehicleType; make: string; model: string }[] = [
    { type: 'SCOOTER', make: 'Honda', model: 'Activa 6G' }, { type: 'SCOOTER', make: 'TVS', model: 'Jupiter' }, { type: 'SCOOTER', make: 'Ather', model: '450X' },
    { type: 'BIKE', make: 'Royal Enfield', model: 'Classic 350' }, { type: 'BIKE', make: 'Bajaj', model: 'Pulsar NS200' }, { type: 'BIKE', make: 'Hero', model: 'Splendor+' },
  ];
  const COLORS = ['White', 'Silver', 'Grey', 'Black', 'Red', 'Blue', 'Brown'];
  const OWNERS = ['Aarav Mehta', 'Neha Sharma', 'Rohan Gupta', 'Kavya Rao', 'Vikram Iyer', 'Ananya Joshi', 'Siddharth Nair', 'Pooja Kulkarni', 'Rahul Deshmukh',
    'Isha Patel', 'Karan Malhotra', 'Sneha Reddy', 'Aditya Banerjee', 'Ritika Sen', 'Manish Agarwal', 'Divya Menon', 'Harsh Vora', 'Nisha Pillai', 'Arjun Kapoor',
    'Tanvi Shah', 'Varun Khanna', 'Meera Iyer', 'Kunal Bhatt', 'Priya Chavan', 'Sameer Joshi', 'Aditi Rane', 'Nikhil Jain', 'Shreya Ghosh', 'Yash Thakur',
    'Lavanya Krishnan', 'Omkar Patil', 'Zara Khan', 'Dev Saxena', 'Riya Bose', 'Gaurav Sinha', 'Pallavi Dixit'];
  const VISITOR_NAMES = ['Sanjay Kulkarni', 'Pooja Shah', 'Farhan Ali', 'Divya Menon', 'Rahul Bose', 'Ayesha Khan', 'Kunal Bhatt', 'Meera Nair', 'Arjun Reddy', 'Tanvi Kapoor'];
  const usedNumbers = new Set<string>();
  const plate = (state = 'MH', districts = [12, 14]) => {
    for (;;) {
      const n = `${state}${pick(districts)}${String.fromCharCode(65 + between(0, 25))}${String.fromCharCode(65 + between(0, 25))}${between(1000, 9999)}`;
      if (!usedNumbers.has(n)) { usedNumbers.add(n); return n; }
    }
  };

  function addArea(st: Store, code: string, name: string, level: string | null, usage: ParkingUsage, vehicleTypes: VehicleType[], description: string | null,
    slots: { n: number; type: VehicleType; usage?: ParkingUsage; pad?: number }[]) {
    const a: AreaRec = { id: uuid(), code, name, level, description, usage, vehicleTypes, status: 'ACTIVE', createdAt: iso(at(-200, 10)), updatedAt: iso(at(-200, 10)) };
    st.areas.push(a);
    let i = 0;
    for (const group of slots) {
      for (let k = 0; k < group.n; k++) {
        i++;
        st.slots.push({ id: uuid(), areaId: a.id, number: `${code}-${String(i).padStart(group.pad ?? 3, '0')}`, vehicleType: group.type, usage: group.usage ?? usage,
          operationalStatus: 'ACTIVE', outOfServiceReason: null, notes: null, createdAt: a.createdAt, updatedAt: a.createdAt });
      }
    }
    return a;
  }
  const slotByNumber = (st: Store, n: string) => st.slots.find((s) => s.number === n)!;
  function addRate(st: Store, r: Omit<RateRec, 'id' | 'description' | 'freeMinutes' | 'gracePeriodMinutes' | 'maxPerDay' | 'overstayHourlyRate' | 'taxPercent' | 'taxLabel' | 'areaId' | 'effectiveFrom' | 'effectiveUntil' | 'active'> & Partial<RateRec>) {
    const rate: RateRec = { id: uuid(), description: null, freeMinutes: 0, gracePeriodMinutes: 10, maxPerDay: null, overstayHourlyRate: null, taxPercent: null, taxLabel: null,
      areaId: null, effectiveFrom: iso(at(-120, 0)), effectiveUntil: null, active: true, ...r };
    st.rates.push(rate);
    return rate;
  }
  function addVehicle(st: Store, v: Partial<VehicleRec> & Pick<VehicleRec, 'registrationNumber' | 'vehicleType' | 'category'>, createdDaysAgo: number) {
    usedNumbers.add(v.registrationNumber);
    const created = iso(Math.min(at(-createdDaysAgo, 10, between(0, 59)), Date.now() - 2 * HOUR));
    const rec: VehicleRec = { id: uuid(), make: null, model: null, color: null, flatId: null, ownerName: null, active: true, status: 'APPROVED', submittedAt: created,
      reviewedAt: iso(ms(created) + 5 * HOUR), reviewedBy: 'Anita Desai', remarks: null, createdAt: created, updatedAt: iso(ms(created) + 5 * HOUR), ...v };
    st.vehicles.push(rec);
    return rec;
  }
  function allocateSeed(st: Store, v: VehicleRec, slot: SlotRec, type: AllocationType, daysAgo: number, permitType?: PermitType) {
    const from = iso(at(-daysAgo, 11));
    const permit = newPermit(st, { type: permitType ?? permitTypeFor(type, v), holderName: v.ownerName, vehicleNumber: v.registrationNumber, vehicleType: v.vehicleType,
      vehicleId: v.id, flatId: v.flatId, slotId: slot.id, areaId: slot.areaId, validFrom: from, issuedBy: 'Anita Desai' }, 'Anita Desai');
    return newAllocation(st, { slotId: slot.id, allocationType: type, flatId: v.flatId, vehicleId: v.id, validFrom: from, permitId: permit.id, createdAt: from });
  }
  const nextRequestRef = (st: Store) => `${st.code}-PR-${String(++st.seq.request).padStart(4, '0')}`;
  /** Seed only: a request approved in the past keeps its original start on the allocation and permit. */
  const backdate = (st: Store, r: RequestRec) => {
    if (!r.validFrom) return;
    for (const a of st.allocations) if (a.requestId === r.id) Object.assign(a, { validFrom: r.validFrom, createdAt: r.decidedAt ?? r.validFrom });
    const p = permitOf(st, r.permitId);
    if (p) p.validFrom = r.validFrom;
  };

  /** Overnight resident trips, visitor and paid sessions for the last `days` days, plus who is inside now. */
  function seedTraffic(st: Store, days: number, visitorsPerDay: [number, number], paidPerDay: [number, number]) {
    const main = st.gates[0].id;
    const residentAllocs = st.allocations.filter((a) => a.status === 'ACTIVE' && a.allocationType === 'PERMANENT');
    for (const a of residentAllocs) {
      const v = vehicleOf(st, a.vehicleId)!;
      for (let d = days; d >= 1; d--) {
        if (rand() < 0.3) continue;
        const entry = at(-d, between(17, 21), between(0, 59));
        if (entry < ms(a.validFrom)) continue;
        const s = enterVehicle(st, { vehicleNumber: v.registrationNumber, vehicleType: v.vehicleType, category: 'RESIDENT', vehicleId: v.id, visitorId: null, visitorName: null,
          flatId: v.flatId, slotId: a.slotId, permitId: a.permitId, entryGateId: main, entryAt: iso(entry), validUntil: null, rate: null });
        const exit = at(-d + 1, between(7, 10), between(0, 59));
        if (d === 1 && rand() < 0.55) continue; // still inside since last evening
        if (exit < Date.now()) exitVehicle(st, s, exit);
      }
    }
    const visitorSlots = st.slots.filter((s) => s.usage === 'VISITOR' && s.operationalStatus === 'ACTIVE');
    const paidRate = st.rates.find((r) => r.appliesTo === 'PUBLIC' && r.billingUnit === 'HOURLY' && r.active);
    const paidSlots = st.slots.filter((s) => s.usage === 'PAID' && s.operationalStatus === 'ACTIVE');
    for (let d = days; d >= 1; d--) {
      for (let i = between(...visitorsPerDay); i > 0 && visitorSlots.length; i--) {
        const entry = at(-d, between(10, 19), between(0, 59));
        const flat = pick(st.flats);
        const s = enterVehicle(st, { vehicleNumber: plate(), vehicleType: rand() < 0.75 ? 'CAR' : 'BIKE', category: 'VISITOR', vehicleId: null, visitorId: null,
          visitorName: pick(VISITOR_NAMES), flatId: flat.id, slotId: pick(visitorSlots).id, permitId: null, entryGateId: main, entryAt: iso(entry),
          validUntil: iso(entry + st.settings.maxVisitorParkingHours * HOUR), rate: null });
        exitVehicle(st, s, entry + between(30, 260) * MIN);
      }
      for (let i = between(...paidPerDay); i > 0 && paidRate && paidSlots.length; i--) {
        const entry = at(-d, between(9, 18), between(0, 59));
        const s = enterVehicle(st, { vehicleNumber: plate('MH', [12, 14, 42]), vehicleType: 'CAR', category: 'PAID', vehicleId: null, visitorId: null, visitorName: null,
          flatId: null, slotId: pick(paidSlots).id, permitId: null, entryGateId: main, entryAt: iso(entry), validUntil: null, rate: { ...paidRate } });
        exitVehicle(st, s, entry + between(45, 320) * MIN);
      }
    }
  }

  // ------------------------------------------------------------ Greenwood Residency (full inventory)
  const gw = ctx.greenwood;
  const G = newStore(gw.society, 'GW', gw.flats(), gw.gates, 'Ramesh Yadav', {
    visitorParkingEnabled: true, visitorParkingAutoApprove: false, maxVisitorParkingHours: 6, paidParkingEnabled: true, externalPaidParkingAllowed: true,
    freeGraceMinutes: 15, maxVehiclesPerFlat: 3, maxTemporaryPermitDays: 30, paymentRequiredBeforeExit: true, emergencyOverrideAllowed: true,
    rules: ['Park only in your allotted slot.', 'Visitor vehicles must leave by 23:00.', 'No washing vehicles in the basement.', 'Speed limit inside the campus is 10 km/h.'],
    updatedAt: iso(at(-30, 12)),
  });
  stores[G.society.id] = G;
  addArea(G, 'B1', 'Basement 1', 'B1', 'RESIDENT', ['CAR'], 'Covered resident parking under Towers A and B.', [{ n: 38, type: 'CAR' }, { n: 2, type: 'CAR', usage: 'RESERVED' }]);
  addArea(G, 'B2', 'Basement 2', 'B2', 'RESIDENT', ['CAR'], 'Covered resident parking under Tower C.', [{ n: 30, type: 'CAR' }]);
  addArea(G, 'TW', 'Two-wheeler bay', 'G', 'RESIDENT', ['BIKE', 'SCOOTER'], 'Next to the service gate.', [{ n: 20, type: 'BIKE' }]);
  addArea(G, 'OP', 'Open parking', 'G', 'COMMON', ['CAR'], 'Uncovered spaces along the east boundary wall.', [{ n: 12, type: 'CAR', pad: 2 }]);
  addArea(G, 'VP', 'Visitor parking', 'G', 'VISITOR', ['CAR', 'BIKE', 'SCOOTER'], 'Near the main gate. Guards assign spaces on entry.', [{ n: 8, type: 'CAR', pad: 2 }, { n: 4, type: 'BIKE', pad: 2 }]);
  addArea(G, 'PP', 'Paid parking', 'G', 'PAID', ['CAR'], 'Pay-and-park for non-residents (clinic and shops).', [{ n: 10, type: 'CAR', pad: 2 }]);
  addArea(G, 'SR', 'Society reserved', 'G', 'SOCIETY', ['CAR', 'OTHER', 'BIKE', 'SCOOTER'], 'Society van, staff and service vehicles.',
    [{ n: 1, type: 'OTHER', pad: 2 }, { n: 1, type: 'OTHER', pad: 2, usage: 'SERVICE' }, { n: 1, type: 'BIKE', pad: 2, usage: 'STAFF' }, { n: 1, type: 'CAR', pad: 2, usage: 'EMERGENCY' }, { n: 2, type: 'CAR', pad: 2, usage: 'RESERVED' }]);
  Object.assign(slotByNumber(G, 'B1-017'), { operationalStatus: 'OUT_OF_SERVICE', outOfServiceReason: 'Pillar repair until month end' });
  Object.assign(slotByNumber(G, 'B2-009'), { operationalStatus: 'OUT_OF_SERVICE', outOfServiceReason: 'Water seepage from ceiling' });
  Object.assign(slotByNumber(G, 'VP-12'), { operationalStatus: 'OUT_OF_SERVICE', outOfServiceReason: 'Barrier damaged' });
  slotByNumber(G, 'B1-039').notes = 'EV charging point';
  slotByNumber(G, 'B1-040').notes = 'Committee guest car';

  const visCar = addRate(G, { code: 'VIS-CAR-HR', name: 'Visitor car · hourly', billingUnit: 'HOURLY', vehicleType: 'CAR', appliesTo: 'VISITOR', amount: 2000, freeMinutes: 120, maxPerDay: 20000, overstayHourlyRate: 5000, description: 'First 2 hours free for visitors.' });
  addRate(G, { code: 'VIS-2W-HR', name: 'Visitor two-wheeler · hourly', billingUnit: 'HOURLY', vehicleType: 'BIKE', appliesTo: 'VISITOR', amount: 1000, freeMinutes: 120, maxPerDay: 8000 });
  addRate(G, { code: 'PUB-CAR-HR', name: 'Public car · hourly', billingUnit: 'HOURLY', vehicleType: 'CAR', appliesTo: 'PUBLIC', amount: 4000, maxPerDay: 40000, taxPercent: 18, taxLabel: 'GST 18%', areaId: G.areas.find((a) => a.code === 'PP')!.id, description: 'Pay-and-park for clinic and shop visitors.' });
  addRate(G, { code: 'PUB-CAR-DAY', name: 'Public car · daily', billingUnit: 'DAILY', vehicleType: 'CAR', appliesTo: 'PUBLIC', amount: 30000, overstayHourlyRate: 5000, taxPercent: 18, taxLabel: 'GST 18%', areaId: G.areas.find((a) => a.code === 'PP')!.id });
  const resCarMonthly = addRate(G, { code: 'RES-CAR-MON', name: 'Extra resident car · monthly', billingUnit: 'MONTHLY', vehicleType: 'CAR', appliesTo: 'RESIDENT', amount: 150000, description: 'Second and further cars of a flat.' });
  const res2wMonthly = addRate(G, { code: 'RES-2W-MON', name: 'Extra two-wheeler · monthly', billingUnit: 'MONTHLY', vehicleType: 'BIKE', appliesTo: 'RESIDENT', amount: 50000 });
  addRate(G, { code: 'OLD-VIS-CAR', name: 'Visitor car · hourly (2025)', billingUnit: 'HOURLY', vehicleType: 'CAR', appliesTo: 'VISITOR', amount: 1500, active: false, effectiveFrom: iso(at(-400, 0)), effectiveUntil: iso(at(-120, 0)) });

  // resident vehicles: one car for 34 flats (A, B, C towers), a two-wheeler for 14 of them
  const residentFlats = G.flats.filter((_, i) => i % 5 === 0).slice(0, 34);
  const known: Record<string, string> = Object.fromEntries(gw.residents.map((r) => [r.flat.label, r.name]));
  for (const label of Object.keys(known)) if (!residentFlats.some((f) => f.label === label)) residentFlats.push(G.flats.find((f) => f.label === label)!);
  const carSlots = G.slots.filter((s) => (s.number.startsWith('B1-') || s.number.startsWith('B2-')) && s.usage === 'RESIDENT' && s.operationalStatus === 'ACTIVE');
  const bikeSlots = G.slots.filter((s) => s.number.startsWith('TW-'));
  residentFlats.forEach((flat, i) => {
    const owner = known[flat.label] ?? OWNERS[i % OWNERS.length];
    const m = MAKES[i % MAKES.length];
    const car = addVehicle(G, { registrationNumber: plate(), vehicleType: m.type, make: m.make, model: m.model, color: pick(COLORS), category: 'RESIDENT', flatId: flat.id, ownerName: owner }, between(60, 300));
    if (carSlots[i]) allocateSeed(G, car, carSlots[i], 'PERMANENT', between(40, 200));
    if (i % 5 < 2 || flat.label === 'A-1204') {
      const t = TWO[i % TWO.length];
      const bike = addVehicle(G, { registrationNumber: plate(), vehicleType: t.type, make: t.make, model: t.model, color: pick(COLORS), category: 'RESIDENT', flatId: flat.id, ownerName: owner }, between(60, 300));
      const bs = bikeSlots.find((s) => !G.allocations.some((a) => a.slotId === s.id));
      if (bs) allocateSeed(G, bike, bs, 'PERMANENT', between(40, 200));
    }
  });
  const flatByLabel = (st: Store, label: string) => st.flats.find((f) => f.label === label)!;
  // approval queue and other registration states
  const pendingSpecs: [string, string, VehicleType, string, string][] = [
    ['B-402', 'Ishaan Verma', 'CAR', 'Hyundai', 'Venue'], ['C-1101', 'Meera Pillai', 'SCOOTER', 'TVS', 'iQube'],
    ['A-1204', 'Aarav Mehta', 'CAR', 'Tata', 'Harrier'], ['C-304', 'Rohan Gupta', 'BIKE', 'KTM', 'Duke 250'],
  ];
  pendingSpecs.forEach(([label, owner, type, make, model], i) => addVehicle(G, {
    registrationNumber: plate(), vehicleType: type, make, model, color: pick(COLORS), category: 'RESIDENT', flatId: flatByLabel(G, label).id, ownerName: owner,
    status: 'PENDING', submittedAt: iso(Date.now() - (i * 7 + 2) * HOUR), reviewedAt: null, reviewedBy: null, remarks: null,
  }, 0));
  addVehicle(G, { registrationNumber: plate(), vehicleType: 'CAR', make: 'Skoda', model: 'Slavia', color: 'Red', category: 'RESIDENT', flatId: flatByLabel(G, 'B-703').id, ownerName: 'Neha Sharma',
    status: 'REJECTED', remarks: 'RC copy was unreadable. Please upload a clear photo and resubmit.' }, 9);
  const neha2 = addVehicle(G, { registrationNumber: plate(), vehicleType: 'CAR', make: 'MG', model: 'Astor', color: 'White', category: 'RESIDENT', flatId: flatByLabel(G, 'B-703').id, ownerName: 'Neha Sharma' }, 4);
  addVehicle(G, { registrationNumber: plate(), vehicleType: 'CAR', make: 'Renault', model: 'Kwid', color: 'Silver', category: 'RESIDENT', flatId: flatByLabel(G, 'A-802').id, ownerName: 'Kavya Rao', status: 'NOT_SUBMITTED', submittedAt: null, reviewedAt: null, reviewedBy: null }, 1);
  const suspended = G.vehicles.find((v) => v.category === 'RESIDENT' && v.status === 'APPROVED' && v.vehicleType === 'CAR' && v.flatId !== flatByLabel(G, 'A-1204').id)!;
  Object.assign(suspended, { status: 'SUSPENDED', remarks: 'Parking in the fire lane three times this month.', reviewedAt: iso(at(-3, 18)) });
  setVehicleLinks(G, suspended, ['ACTIVE'], 'SUSPENDED', ['ACTIVE'], 'SUSPENDED');
  // society / staff / service / emergency / visitor / paid registrations (no flat)
  const sr = (n: string) => slotByNumber(G, n);
  const van = addVehicle(G, { registrationNumber: 'MH12SV4410', vehicleType: 'OTHER', make: 'Tata', model: 'Winger', color: 'White', category: 'SOCIETY', ownerName: 'Society office', remarks: 'Registered by the society office' }, 210);
  allocateSeed(G, van, sr('SR-01'), 'SOCIETY', 200);
  const cart = addVehicle(G, { registrationNumber: 'MH12SE7781', vehicleType: 'OTHER', make: 'Mahindra', model: 'Jeeto', color: 'Green', category: 'SERVICE', ownerName: 'Clean City Services (garbage)', remarks: 'Registered by the society office' }, 150);
  allocateSeed(G, cart, sr('SR-02'), 'SOCIETY', 150);
  const staffBike = addVehicle(G, { registrationNumber: 'MH12ST2231', vehicleType: 'BIKE', make: 'Honda', model: 'Shine', color: 'Black', category: 'STAFF', ownerName: 'Prakash Jadhav (estate manager)', remarks: 'Registered by the society office' }, 120);
  allocateSeed(G, staffBike, sr('SR-03'), 'SOCIETY', 120);
  const amb = addVehicle(G, { registrationNumber: 'MH12EM1088', vehicleType: 'CAR', make: 'Force', model: 'Traveller ambulance', color: 'White', category: 'EMERGENCY', ownerName: 'City Care Hospital (tie-up)', remarks: 'Registered by the society office' }, 90);
  newPermit(G, { type: 'EMERGENCY', holderName: amb.ownerName, vehicleNumber: amb.registrationNumber, vehicleType: amb.vehicleType, vehicleId: amb.id, areaId: sr('SR-04').areaId, validFrom: iso(at(-90, 10)), conditions: ['Any gate, any time', 'Inform the guard on duty'] }, 'Anita Desai');
  addVehicle(G, { registrationNumber: 'MH14VG5521', vehicleType: 'CAR', make: 'Honda', model: 'Amaze', color: 'Grey', category: 'VISITOR', ownerName: 'Dr. S. Kulkarni (physiotherapist for A-1204)', remarks: 'Regular visitor' }, 45);
  addVehicle(G, { registrationNumber: 'MH12NR3307', vehicleType: 'SCOOTER', make: 'Suzuki', model: 'Access', color: 'Blue', category: 'VISITOR', ownerName: 'Ravi (newspaper delivery)', remarks: 'Regular visitor' }, 70);
  addVehicle(G, { registrationNumber: 'MH12PD9014', vehicleType: 'CAR', make: 'Maruti Suzuki', model: 'Ciaz', color: 'White', category: 'PAID', ownerName: 'Sharma Clinic (pay and park)', remarks: 'Registered by the society office' }, 60);
  // historic allocations
  const exFlat = flatByLabel(G, 'C-1101');
  const exCar = addVehicle(G, { registrationNumber: plate(), vehicleType: 'CAR', make: 'Ford', model: 'EcoSport', color: 'Blue', category: 'RESIDENT', flatId: exFlat.id, ownerName: 'Former tenant', active: false }, 400);
  const exAlloc = allocateSeed(G, exCar, slotByNumber(G, 'B2-030'), 'PERMANENT', 380);
  Object.assign(exAlloc, { status: 'REVOKED', validUntil: iso(at(-25, 18)), endReason: 'Tenant moved out' });
  Object.assign(permitOf(G, exAlloc.permitId)!, { status: 'REVOKED', revokedAt: iso(at(-25, 18)), revokeReason: 'Tenant moved out' });
  const tmp = newPermit(G, { type: 'TEMPORARY', holderName: 'Guest of A-602', vehicleNumber: 'KA05MJ8812', vehicleType: 'CAR', flatId: flatByLabel(G, 'A-602').id, validFrom: iso(at(-14, 10)), validUntil: iso(at(-7, 10)), status: 'EXPIRED' }, 'Anita Desai');
  newAllocation(G, { slotId: slotByNumber(G, 'OP-03').id, allocationType: 'TEMPORARY', status: 'EXPIRED', flatId: tmp.flatId, validFrom: tmp.validFrom, validUntil: tmp.validUntil, permitId: tmp.id, createdAt: tmp.validFrom });
  // active temporary allocation for a guest car
  const tmp2 = newPermit(G, { type: 'TEMPORARY', holderName: 'Parents of B-703', vehicleNumber: 'GJ01KP4410', vehicleType: 'CAR', flatId: flatByLabel(G, 'B-703').id, slotId: slotByNumber(G, 'OP-05').id, areaId: slotByNumber(G, 'OP-05').areaId, validFrom: iso(at(-2, 9)), validUntil: iso(at(5, 21)) }, 'Anita Desai');
  newAllocation(G, { slotId: tmp2.slotId!, allocationType: 'TEMPORARY', flatId: tmp2.flatId, validFrom: tmp2.validFrom, validUntil: tmp2.validUntil, permitId: tmp2.id, createdAt: tmp2.validFrom, notes: 'Visiting for a week' });

  // resident requests
  const A802Scooter = G.vehicles.find((v) => v.flatId === flatByLabel(G, 'A-802').id && v.vehicleType !== 'CAR' && v.status === 'APPROVED')
    ?? addVehicle(G, { registrationNumber: plate(), vehicleType: 'SCOOTER', make: 'Honda', model: 'Dio', color: 'Red', category: 'RESIDENT', flatId: flatByLabel(G, 'A-802').id, ownerName: 'Kavya Rao' }, 30);
  const req = (r: Partial<RequestRec> & Pick<RequestRec, 'type' | 'flatId'>, createdHoursAgo: number) => {
    const rec: RequestRec = { id: uuid(), referenceNumber: nextRequestRef(G), status: 'PENDING', vehicleId: null, vehicleNumber: null, vehicleType: null, preferredAreaId: null,
      rateId: null, validFrom: null, validUntil: null, reason: null, createdAt: iso(Date.now() - createdHoursAgo * HOUR), decidedAt: null, decidedBy: null, decisionRemarks: null,
      slotId: null, permitId: null, visitor: null, requestedBy: known[flatOf(G, r.flatId)?.label ?? ''] ?? 'Resident', autoApproved: false, ...r };
    G.requests.push(rec);
    return rec;
  };
  const area = (code: string) => G.areas.find((a) => a.code === code)!;
  req({ type: 'ADDITIONAL_SLOT', flatId: neha2.flatId!, vehicleId: neha2.id, vehicleNumber: neha2.registrationNumber, vehicleType: 'CAR', preferredAreaId: area('B2').id, reason: 'Second car; currently parked outside the gate.', requestedBy: 'Neha Sharma' }, 20);
  req({ type: 'TEMPORARY_PERMIT', flatId: flatByLabel(G, 'C-304').id, vehicleNumber: 'KA03MN4521', vehicleType: 'CAR', validFrom: iso(at(1, 9)), validUntil: iso(at(8, 21)), reason: 'Brother visiting from Bengaluru for a week.', requestedBy: 'Rohan Gupta' }, 6);
  req({ type: 'PAID_PERMIT', flatId: A802Scooter.flatId!, vehicleId: A802Scooter.id, vehicleNumber: A802Scooter.registrationNumber, vehicleType: A802Scooter.vehicleType, rateId: res2wMonthly.id, validFrom: iso(at(1, 0)), validUntil: iso(at(31, 0)), reason: 'Need a covered spot for a second two-wheeler.', requestedBy: 'Kavya Rao' }, 30);
  const rejected = req({ type: 'TEMPORARY_PERMIT', flatId: flatByLabel(G, 'A-1204').id, vehicleNumber: 'MH04GH7720', vehicleType: 'CAR', validFrom: iso(at(-10, 9)), validUntil: iso(at(50, 9)), reason: 'Cousin staying for two months.', requestedBy: 'Aarav Mehta' }, 14 * 24);
  Object.assign(rejected, { status: 'REJECTED', decidedAt: iso(at(-13, 12)), decidedBy: 'Anita Desai', decisionRemarks: 'Temporary permits are limited to 30 days. Please apply for a monthly paid permit.' });
  // approved paid monthly permits: one paid by bank transfer, one awaiting payment
  for (const [label, daysAgo, pay] of [['A-1204', 8, true], ['C-304', 2, false]] as const) {
    const flat = flatByLabel(G, label);
    const car = addVehicle(G, { registrationNumber: plate(), vehicleType: 'CAR', make: pick(MAKES).make, model: pick(MAKES).model, color: pick(COLORS), category: 'RESIDENT', flatId: flat.id, ownerName: known[label] }, daysAgo + 3);
    const r = req({ type: 'PAID_PERMIT', flatId: flat.id, vehicleId: car.id, vehicleNumber: car.registrationNumber, vehicleType: 'CAR', rateId: resCarMonthly.id, validFrom: iso(at(-daysAgo + 1, 0)), validUntil: iso(at(-daysAgo + 31, 0)), reason: 'Third car of the flat.' }, daysAgo * 24 + 4);
    approveRequest(G, r, null, 'Approved. Slot in open parking.', 'Anita Desai');
    r.decidedAt = iso(at(-daysAgo, 12));
    backdate(G, r);
    const p = G.payments.find((x) => x.permitId === r.permitId)!;
    Object.assign(p, { createdAt: iso(at(-daysAgo, 12)), method: 'BANK_TRANSFER', payerName: known[label] });
    p.history[0].at = p.createdAt;
    if (pay) { p.reference = 'NEFT UTIB0004821'; confirmPayment(G, p, 'Anita Desai', iso(at(-daysAgo + 1, 15))); }
    else p.reference = 'NEFT expected';
  }

  // visitor parking requests (linked to existing visitor records where they have a vehicle)
  const withVehicle = gw.visitors.filter((v) => v.vehicleNumber);
  const vreq = (i: number, arriveMs: number, hours: number, status: ParkingRequestStatus, createdHoursAgo: number, extra: Partial<RequestRec> = {}) => {
    const v = withVehicle[i % Math.max(1, withVehicle.length)];
    const flat = v ? v.flat : pick(G.flats);
    return req({ type: 'VISITOR_SLOT', status, flatId: flat.id, vehicleNumber: v?.vehicleNumber ?? plate(), vehicleType: i % 4 === 3 ? 'BIKE' : 'CAR',
      validFrom: iso(arriveMs), validUntil: iso(arriveMs + hours * HOUR), reason: null,
      visitor: { visitorId: v?.id ?? null, name: v?.name ?? pick(VISITOR_NAMES), mobile: v?.mobile ?? null, purpose: v?.purpose ?? 'Social visit', expectedArrival: iso(arriveMs), expectedDeparture: iso(arriveMs + hours * HOUR) },
      requestedBy: known[flat.label] ?? 'Resident', ...extra }, createdHoursAgo);
  };
  vreq(0, Date.now() + 1 * HOUR, 3, 'PENDING', 1);
  vreq(1, Date.now() + 4 * HOUR, 2, 'PENDING', 3);
  vreq(3, at(1, 11), 5, 'PENDING', 5);
  const usedVisitor = vreq(2, Date.now() - 2 * HOUR, 3, 'PENDING', 6);
  approveRequest(G, usedVisitor, slotByNumber(G, 'VP-02').id, null, 'Anita Desai');
  usedVisitor.decidedAt = iso(Date.now() - 5 * HOUR);
  backdate(G, usedVisitor);
  const laterVisitor = vreq(4, Date.now() + 6 * HOUR, 3, 'PENDING', 8);
  approveRequest(G, laterVisitor, slotByNumber(G, 'VP-05').id, 'Please park in VP-05.', 'Anita Desai');
  const paidVisitor = vreq(5, Date.now() - 3.5 * HOUR, 3, 'PENDING', 26, { rateId: visCar.id });
  approveRequest(G, paidVisitor, slotByNumber(G, 'OP-11').id, null, 'Anita Desai');
  paidVisitor.decidedAt = iso(Date.now() - 20 * HOUR);
  backdate(G, paidVisitor);
  vreq(6, at(-2, 18), 3, 'REJECTED', 60, { decidedAt: iso(at(-2, 9)), decidedBy: 'Anita Desai', decisionRemarks: 'Visitor parking is fully booked for the society event.' });
  vreq(7, at(-4, 18), 2, 'EXPIRED', 110);
  vreq(8, at(-6, 12), 2, 'CANCELLED', 150);

  // traffic history (3 weeks) and who is inside now
  seedTraffic(G, 21, [3, 7], [1, 4]);
  const main = G.gates[0].id;
  const inVisitor = (r: RequestRec, entryMs: number, rate: RateRec | null) => {
    const s = enterVehicle(G, { vehicleNumber: r.vehicleNumber!, vehicleType: r.vehicleType!, category: 'VISITOR', vehicleId: null, visitorId: r.visitor?.visitorId ?? null,
      visitorName: r.visitor?.name ?? null, flatId: r.flatId, slotId: r.slotId, permitId: r.permitId, entryGateId: main, entryAt: iso(entryMs), validUntil: r.validUntil,
      rate: rate ? { ...rate } : null, parkingRequestId: r.id });
    return s;
  };
  inVisitor(usedVisitor, Date.now() - 100 * MIN, null);
  inVisitor(paidVisitor, Date.now() - 4.8 * HOUR, visCar); // overstaying, paid visitor rate
  const vSlots = G.slots.filter((s) => s.usage === 'VISITOR' && s.operationalStatus === 'ACTIVE');
  for (const [k, minsAgo, hours] of [[0, 35, 3], [1, 150, 2]] as const) {
    enterVehicle(G, { vehicleNumber: plate(), vehicleType: 'CAR', category: 'VISITOR', vehicleId: null, visitorId: null, visitorName: VISITOR_NAMES[k], flatId: pick(G.flats).id,
      slotId: vSlots[6 + k].id, permitId: null, entryGateId: main, entryAt: iso(Date.now() - minsAgo * MIN), validUntil: iso(Date.now() - minsAgo * MIN + hours * HOUR), rate: null });
  }
  const pubHr = G.rates.find((r) => r.code === 'PUB-CAR-HR')!;
  const pubDay = G.rates.find((r) => r.code === 'PUB-CAR-DAY')!;
  enterVehicle(G, { vehicleNumber: 'MH12PD9014', vehicleType: 'CAR', category: 'PAID', vehicleId: G.vehicles.find((v) => v.registrationNumber === 'MH12PD9014')!.id, visitorId: null, visitorName: null, flatId: null, slotId: slotByNumber(G, 'PP-01').id, permitId: null, entryGateId: main, entryAt: iso(Date.now() - 95 * MIN), validUntil: null, rate: { ...pubHr } });
  enterVehicle(G, { vehicleNumber: plate('MH', [42]), vehicleType: 'CAR', category: 'PAID', vehicleId: null, visitorId: null, visitorName: null, flatId: null, slotId: slotByNumber(G, 'PP-04').id, permitId: null, entryGateId: main, entryAt: iso(Date.now() - 40 * MIN), validUntil: null, rate: { ...pubHr } });
  enterVehicle(G, { vehicleNumber: plate('GJ', [1, 5]), vehicleType: 'CAR', category: 'PAID', vehicleId: null, visitorId: null, visitorName: null, flatId: null, slotId: slotByNumber(G, 'PP-07').id, permitId: null, entryGateId: main, entryAt: iso(at(-1, 10)), validUntil: iso(at(-1, 10) + DAY), rate: { ...pubDay } });
  enterVehicle(G, { vehicleNumber: van.registrationNumber, vehicleType: van.vehicleType, category: 'SOCIETY', vehicleId: van.id, visitorId: null, visitorName: null, flatId: null, slotId: sr('SR-01').id, permitId: G.allocations.find((a) => a.vehicleId === van.id)!.permitId, entryGateId: G.gates[1].id, entryAt: iso(Math.min(at(0, 7, 40), Date.now() - 30 * MIN)), validUntil: null, rate: null });
  // special history: emergency override, a cancelled wrong entry, refund, waiver and a failed card payment
  const emer = enterVehicle(G, { vehicleNumber: amb.registrationNumber, vehicleType: 'CAR', category: 'EMERGENCY', vehicleId: amb.id, visitorId: null, visitorName: null, flatId: flatByLabel(G, 'C-1101').id, slotId: null, permitId: null, entryGateId: main, entryAt: iso(at(-5, 2, 14)), validUntil: null, rate: null, emergencyOverride: true, overrideReason: 'Ambulance called for C-1101 (medical emergency)' });
  exitVehicle(G, emer, at(-5, 3, 2));
  const wrong = enterVehicle(G, { vehicleNumber: 'MH12AB0001', vehicleType: 'CAR', category: 'VISITOR', vehicleId: null, visitorId: null, visitorName: 'Typo entry', flatId: flatByLabel(G, 'B-703').id, slotId: vSlots[3].id, permitId: null, entryGateId: main, entryAt: iso(at(-3, 16, 5)), validUntil: iso(at(-3, 19)), rate: null });
  Object.assign(wrong, { status: 'CANCELLED', exitAt: iso(at(-3, 16, 20)), updatedAt: iso(at(-3, 16, 20)) });
  wrong.history.push(ev('Entry cancelled', iso(at(-3, 16, 20)), 'Anita Desai', 'CANCELLED', 'Duplicate entry; the vehicle number was typed wrongly.'));
  const paidDone = G.payments.filter((p) => p.purpose === 'SESSION' && p.status === 'PAID');
  if (paidDone.length > 6) {
    const r = paidDone[2];
    r.status = 'REFUNDED'; r.statusReason = 'Charged twice at the gate; refunded in cash.';
    r.history.push({ type: 'REFUNDED', status: 'REFUNDED', amount: r.amount, method: r.method, reference: r.reference, reason: r.statusReason, actor: 'Anita Desai', at: iso(ms(r.paidAt!) + 3 * HOUR) });
    const f = paidDone[5];
    const failed = newPayment(G, { purpose: 'SESSION', sessionId: f.sessionId, amount: f.amount, subtotal: f.subtotal, tax: f.tax, taxLabel: f.taxLabel, lines: f.lines, method: 'CARD_AT_GATE', vehicleNumber: f.vehicleNumber, description: f.description, createdAt: iso(ms(f.createdAt) - 4 * MIN) }, 'Ramesh Yadav');
    failed.history[0].at = failed.createdAt;
    Object.assign(failed, { status: 'FAILED', statusReason: 'Card declined by the terminal' });
    failed.history.push({ type: 'FAILED', status: 'FAILED', amount: failed.amount, method: 'CARD_AT_GATE', reference: null, reason: 'Card declined by the terminal', actor: 'Ramesh Yadav', at: iso(ms(failed.createdAt) + MIN) });
  }
  const waiveSession = G.sessions.find((s) => s.rate && s.status === 'COMPLETED' && ms(s.entryAt) < at(-9, 0));
  if (waiveSession) {
    const p = G.payments.find((x) => x.sessionId === waiveSession.id && x.status === 'PAID');
    if (p) {
      Object.assign(p, { status: 'WAIVED', method: 'WAIVER', reference: null, statusReason: 'Exit barrier fault; customer waited 40 minutes.', receiptId: null, receiptNumber: null });
      p.history = [{ type: 'WAIVED', status: 'WAIVED', amount: p.amount, method: 'WAIVER', reference: null, reason: p.statusReason, actor: 'Anita Desai', at: p.paidAt ?? p.createdAt }];
    }
  }
  G.lastTick = Date.now();

  // ------------------------------------------------------------ Lakeview Towers (small inventory, paid parking off)
  const L = newStore(LAKEVIEW, 'LV', mkFlats(['L1', 'L2'], 4, 4), [{ id: uuid(), name: 'Lakeview Main Gate' }], 'Sunil More', {
    visitorParkingEnabled: true, visitorParkingAutoApprove: true, maxVisitorParkingHours: 4, maxVehiclesPerFlat: 2, rules: ['Visitor cars park in the visitor bay only.'], updatedAt: iso(at(-12, 10)),
  });
  stores[L.society.id] = L;
  addArea(L, 'LB', 'Basement', 'B1', 'RESIDENT', ['CAR'], null, [{ n: 20, type: 'CAR', pad: 2 }]);
  addArea(L, 'L2W', 'Two-wheeler shed', 'G', 'RESIDENT', ['BIKE', 'SCOOTER'], null, [{ n: 8, type: 'BIKE', pad: 2 }]);
  addArea(L, 'LV', 'Visitor bay', 'G', 'VISITOR', ['CAR', 'BIKE'], null, [{ n: 6, type: 'CAR', pad: 2 }]);
  Object.assign(slotByNumber(L, 'LB-14'), { operationalStatus: 'OUT_OF_SERVICE', outOfServiceReason: 'Storage of society furniture' });
  addRate(L, { code: 'VIS-CAR-HR', name: 'Visitor car · hourly', billingUnit: 'HOURLY', vehicleType: 'CAR', appliesTo: 'VISITOR', amount: 1500, freeMinutes: 180 });
  const lvCarSlots = L.slots.filter((s) => s.number.startsWith('LB-') && s.operationalStatus === 'ACTIVE');
  L.flats.slice(0, 10).forEach((flat, i) => {
    const m = MAKES[(i + 3) % MAKES.length];
    const v = addVehicle(L, { registrationNumber: plate('MH', [12]), vehicleType: m.type, make: m.make, model: m.model, color: pick(COLORS), category: 'RESIDENT', flatId: flat.id, ownerName: OWNERS[(i + 11) % OWNERS.length], reviewedBy: 'Sunita Kale',
      ...(i >= 8 ? { status: 'PENDING' as const, reviewedAt: null, reviewedBy: null, submittedAt: iso(Date.now() - (i - 6) * 5 * HOUR) } : {}) }, i >= 8 ? 0 : between(30, 200));
    if (i < 8) allocateSeed(L, v, lvCarSlots[i], 'PERMANENT', between(20, 150));
  });
  addVehicle(L, { registrationNumber: 'MH12LV0101', vehicleType: 'SCOOTER', make: 'Ather', model: 'Rizta', color: 'White', category: 'STAFF', ownerName: 'Lakeview facility manager', reviewedBy: 'Sunita Kale' }, 40);
  const lvExtra = addVehicle(L, { registrationNumber: plate('MH', [12]), vehicleType: 'CAR', make: 'Hyundai', model: 'i20', color: 'Grey', category: 'RESIDENT', flatId: L.flats[2].id, ownerName: OWNERS[13], reviewedBy: 'Sunita Kale' }, 6);
  L.requests.push({ id: uuid(), referenceNumber: nextRequestRef(L), type: 'ADDITIONAL_SLOT', status: 'PENDING', flatId: L.flats[2].id, vehicleId: lvExtra.id, vehicleNumber: lvExtra.registrationNumber, vehicleType: 'CAR',
    preferredAreaId: null, rateId: null, validFrom: null, validUntil: null, reason: 'Second car', createdAt: iso(Date.now() - 9 * HOUR), decidedAt: null, decidedBy: null, decisionRemarks: null,
    slotId: null, permitId: null, visitor: null, requestedBy: OWNERS[13], autoApproved: false });
  seedTraffic(L, 6, [1, 3], [0, 0]);
  L.lastTick = Date.now();

  // ------------------------------------------------------------ Palm Grove Enclave (nothing configured: empty states)
  stores[PALM_GROVE.id] = newStore(PALM_GROVE, 'PG', mkFlats(['P'], 3, 4), [{ id: uuid(), name: 'Front Gate' }], 'Guard', {});

  // ==================================================================================================== routes
  const actor = () => ctx.actor();
  const audit = (action: string, type: string, id: string | null, summary: string) => ctx.log(action, type, id, summary);
  const pageOf = <T,>(xs: T[], q: Q) => paginate(xs, q);

  // ---- settings & config
  const settingsResponse = (st: Store): ParkingSettings => {
    const c = st.slots.filter((s) => s.operationalStatus === 'ACTIVE');
    return {
      societyId: st.society.id, ...st.settings, onlinePaymentEnabled: false,
      capacity: { totalSlots: st.slots.length, residentSlots: c.filter((s) => s.usage === 'RESIDENT' || s.usage === 'COMMON').length, visitorSlots: c.filter((s) => s.usage === 'VISITOR').length,
        paidSlots: c.filter((s) => s.usage === 'PAID').length, reservedSlots: c.filter((s) => ['RESERVED', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY'].includes(s.usage)).length,
        outOfServiceSlots: st.slots.length - c.length },
    };
  };
  const settingsStore = (id: string) => {
    if (!ctx.memberOf().includes(id) || !stores[id]) fail(403, 'SOCIETY_ACCESS_DENIED', "You don't have access to this society.");
    return stores[id];
  };
  on('GET', '/societies/{id}/parking/settings', (m) => settingsResponse(settingsStore(m[1])));
  on('PUT', '/societies/{id}/parking/settings', (m, _q, body) => {
    const st = settingsStore(m[1]);
    const bools = ['visitorParkingEnabled', 'visitorParkingAutoApprove', 'paidParkingEnabled', 'externalPaidParkingAllowed', 'residentEntryRequiresPermit', 'paymentRequiredBeforeExit', 'emergencyOverrideAllowed'];
    const ints: [string, number, number][] = [['maxVisitorParkingHours', 1, 168], ['freeGraceMinutes', 0, 240], ['maxVehiclesPerFlat', 1, 20], ['maxTemporaryPermitDays', 1, 365]];
    const errors: FieldError[] = [
      ...bools.filter((k) => typeof body?.[k] !== 'boolean').map((field) => ({ field, message: 'must not be null' })),
      ...ints.filter(([k, lo, hi]) => !Number.isInteger(body?.[k]) || body[k] < lo || body[k] > hi).map(([field, lo, hi]) => ({ field, message: `Enter a whole number from ${lo} to ${hi}` })),
      ...(body?.currency && !/^[A-Z]{3}$/.test(body.currency) ? [{ field: 'currency', message: 'Use an ISO 4217 currency code such as INR' }] : []),
      ...((body?.acceptedPaymentMethods ?? []).some((x: PaymentMethod) => !MANUAL.includes(x)) ? [{ field: 'acceptedPaymentMethods', message: 'Online payments cannot be accepted yet' }] : []),
    ];
    if (errors.length) fail(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', errors);
    st.settings = { ...st.settings, ...Object.fromEntries(Object.keys(defaultSettings()).filter((k) => k in body).map((k) => [k, body[k]])), updatedAt: nowIso() } as SettingsRec;
    if (!st.settings.currency) st.settings.currency = 'INR';
    st.settings.rules = (st.settings.rules ?? []).map((r) => String(r).trim()).filter(Boolean);
    audit('PARKING_SETTINGS_UPDATED', 'SOCIETY', st.society.id, 'Updated parking settings');
    return settingsResponse(st);
  });
  on('GET', '/parking/config', (): ParkingConfig => {
    const st = store();
    const s = st.settings;
    return { visitorParkingEnabled: s.visitorParkingEnabled, paidParkingEnabled: s.paidParkingEnabled, onlinePaymentEnabled: false, visitorParkingAutoApprove: s.visitorParkingAutoApprove,
      maxVisitorParkingHours: s.maxVisitorParkingHours, maxVehiclesPerFlat: s.maxVehiclesPerFlat, maxTemporaryPermitDays: s.maxTemporaryPermitDays, vehicleNumberFormat: s.vehicleNumberFormat,
      allowedVehicleTypes: s.allowedVehicleTypes, acceptedPaymentMethods: s.acceptedPaymentMethods, currency: s.currency, rules: s.rules,
      areas: st.areas.filter((a) => a.status === 'ACTIVE').map((a) => areaResponse(st, a)) };
  });

  // ---- areas
  const byCode = (a: AreaRec, b: AreaRec) => a.code.localeCompare(b.code, undefined, { numeric: true });
  on('GET', '/parking/areas', (_m, q) => { const st = store(); return st.areas.filter((a) => isTrue(q.includeInactive) || a.status === 'ACTIVE').sort(byCode).map((a) => areaResponse(st, a)); });
  on('GET', '/parking/areas/{id}', (m) => { const st = store(); return areaResponse(st, need(st.areas, m[1], 'PARKING_AREA_NOT_FOUND', 'This parking area does not exist.')); });
  on('POST', '/parking/areas', (_m, _q, body) => {
    const st = store();
    required(body, { code: 'must not be blank', name: 'must not be blank', usage: 'must not be null' });
    if (!/^[A-Za-z0-9-]{1,20}$/.test(body.code)) fieldError('code', 'Code: 1-20 letters, digits or hyphens');
    if (!body.vehicleTypes?.length) fieldError('vehicleTypes', 'Choose at least one vehicle type');
    if (st.areas.some((a) => a.code.toUpperCase() === String(body.code).toUpperCase() || a.name.toLowerCase() === String(body.name).trim().toLowerCase()))
      fail(409, 'PARKING_AREA_TAKEN', 'A parking area with this code or name already exists.');
    const a: AreaRec = { id: uuid(), code: String(body.code).toUpperCase(), name: String(body.name).trim(), level: body.level || null, description: body.description || null,
      usage: body.usage, vehicleTypes: body.vehicleTypes, status: 'ACTIVE', createdAt: nowIso(), updatedAt: nowIso() };
    st.areas.push(a);
    audit('PARKING_AREA_CREATED', 'PARKING_AREA', a.id, `Created parking area ${a.name} (${a.code})`);
    return areaResponse(st, a);
  });
  on('PATCH', '/parking/areas/{id}', (m, _q, body) => {
    const st = store();
    const a = need(st.areas, m[1], 'PARKING_AREA_NOT_FOUND', 'This parking area does not exist.');
    if (body.name !== undefined && !String(body.name).trim()) fieldError('name', 'size must be between 1 and 60');
    if (body.name && st.areas.some((x) => x.id !== a.id && x.name.toLowerCase() === String(body.name).trim().toLowerCase())) fail(409, 'PARKING_AREA_TAKEN', 'A parking area with this code or name already exists.');
    if (body.vehicleTypes && !body.vehicleTypes.length) fieldError('vehicleTypes', 'Choose at least one vehicle type');
    for (const k of ['name', 'level', 'usage', 'vehicleTypes', 'status'] as const) if (body[k] !== undefined) (a as unknown as Record<string, unknown>)[k] = typeof body[k] === 'string' ? body[k].trim() || null : body[k];
    if (body.description !== undefined) a.description = body.description || null;
    a.updatedAt = nowIso();
    audit(body.status ? (body.status === 'ACTIVE' ? 'PARKING_AREA_ACTIVATED' : 'PARKING_AREA_DEACTIVATED') : 'PARKING_AREA_UPDATED', 'PARKING_AREA', a.id, `${body.status ? (body.status === 'ACTIVE' ? 'Activated' : 'Deactivated') : 'Updated'} parking area ${a.name}`);
    return areaResponse(st, a);
  });

  // ---- slots
  const slotNo = /^[A-Za-z0-9-]{1,20}$/;
  on('GET', '/parking/slots', (_m, q) => {
    const st = store();
    tick(st);
    const term = String(q.q ?? '').trim().toUpperCase();
    const xs = st.slots.filter((s) => (!q.areaId || s.areaId === q.areaId) && (!q.usage || s.usage === q.usage) && (!q.operationalStatus || s.operationalStatus === q.operationalStatus)
      && (!q.vehicleType || s.vehicleType === q.vehicleType) && (!term || s.number.includes(term)))
      .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
    const size = Math.min(Math.max(Number(q.size) || (q.areaId ? 500 : 20), 1), 500);
    const number = Number(q.page ?? 0) || 0;
    const content = xs.slice(number * size, number * size + size).map((s) => slotResponse(st, s));
    const totalPages = Math.max(1, Math.ceil(xs.length / size));
    return { content, number, size, totalElements: xs.length, totalPages, first: number === 0, last: number >= totalPages - 1, numberOfElements: content.length, empty: !content.length } as Page<ParkingSlot>;
  });
  on('GET', '/parking/slots/{id}', (m) => { const st = store(); return slotResponse(st, need(st.slots, m[1], 'PARKING_SLOT_NOT_FOUND', 'This parking slot does not exist.')); });
  const checkSlotType = (a: AreaRec, t: VehicleType) => {
    if (!a.vehicleTypes.some((x) => accepts(x).includes(t) || x === t)) fail(409, 'SLOT_NOT_SUITABLE', `${a.name} does not take this vehicle type. Allowed: ${a.vehicleTypes.join(', ')}.`);
  };
  on('POST', '/parking/slots', (_m, _q, body) => {
    const st = store();
    required(body, { areaId: 'must not be null', number: 'must not be blank', vehicleType: 'must not be null' });
    if (!slotNo.test(body.number)) fieldError('number', 'Slot number: 1-20 letters, digits or hyphens');
    const a = need(st.areas, body.areaId, 'PARKING_AREA_NOT_FOUND', 'This parking area does not exist.');
    checkSlotType(a, body.vehicleType);
    const number = String(body.number).toUpperCase();
    if (st.slots.some((s) => s.areaId === a.id && s.number === number)) fail(409, 'PARKING_SLOT_TAKEN', 'A slot with this number already exists in the area.');
    const s: SlotRec = { id: uuid(), areaId: a.id, number, vehicleType: body.vehicleType, usage: body.usage || a.usage, operationalStatus: 'ACTIVE', outOfServiceReason: null, notes: body.notes || null, createdAt: nowIso(), updatedAt: nowIso() };
    st.slots.push(s);
    audit('PARKING_SLOT_CREATED', 'PARKING_SLOT', s.id, `Created slot ${s.number} in ${a.name}`);
    return slotResponse(st, s);
  });
  on('POST', '/parking/slots/bulk', (_m, _q, body) => {
    const st = store();
    required(body, { areaId: 'must not be null', from: 'must not be null', to: 'must not be null', vehicleType: 'must not be null' });
    const a = need(st.areas, body.areaId, 'PARKING_AREA_NOT_FOUND', 'This parking area does not exist.');
    const from = Number(body.from), to = Number(body.to), pad = Number(body.padding || 3), prefix = String(body.prefix ?? '').toUpperCase();
    if (!/^[A-Za-z0-9-]{0,10}$/.test(prefix)) fieldError('prefix', 'Prefix: up to 10 letters, digits or hyphens');
    if (to < from) fieldError('to', 'Must not be lower than the first number');
    if (to - from + 1 > 500) fieldError('to', 'Create at most 500 slots at a time');
    checkSlotType(a, body.vehicleType);
    const numbers = Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${String(from + i).padStart(pad, '0')}`);
    const taken = numbers.filter((n) => st.slots.some((s) => s.areaId === a.id && s.number === n));
    if (taken.length) fail(409, 'PARKING_SLOT_TAKEN', `These slot numbers already exist in ${a.name}: ${taken.slice(0, 5).join(', ')}${taken.length > 5 ? '…' : ''}`);
    const created = numbers.map((n) => ({ id: uuid(), areaId: a.id, number: n, vehicleType: body.vehicleType, usage: body.usage || a.usage, operationalStatus: 'ACTIVE' as const, outOfServiceReason: null, notes: null, createdAt: nowIso(), updatedAt: nowIso() }));
    st.slots.push(...created);
    audit('PARKING_SLOTS_BULK_CREATED', 'PARKING_AREA', a.id, `Created ${created.length} slots in ${a.name}`);
    return created.map((s) => slotResponse(st, s));
  });
  on('PATCH', '/parking/slots/{id}', (m, _q, body) => {
    const st = store();
    const s = need(st.slots, m[1], 'PARKING_SLOT_NOT_FOUND', 'This parking slot does not exist.');
    const a = areaOf(st, s.areaId)!;
    if (body.number) {
      if (!slotNo.test(body.number)) fieldError('number', 'Slot number: 1-20 letters, digits or hyphens');
      const n = String(body.number).toUpperCase();
      if (st.slots.some((x) => x.id !== s.id && x.areaId === s.areaId && x.number === n)) fail(409, 'PARKING_SLOT_TAKEN', 'A slot with this number already exists in the area.');
      s.number = n;
    }
    if (body.vehicleType) { checkSlotType(a, body.vehicleType); s.vehicleType = body.vehicleType; }
    if (body.usage) s.usage = body.usage;
    if (body.operationalStatus === 'OUT_OF_SERVICE') {
      if (!String(body.outOfServiceReason ?? s.outOfServiceReason ?? '').trim()) fieldError('outOfServiceReason', 'Say why the slot is out of service');
      s.operationalStatus = 'OUT_OF_SERVICE';
      s.outOfServiceReason = String(body.outOfServiceReason ?? s.outOfServiceReason).trim();
    } else if (body.operationalStatus === 'ACTIVE') {
      s.operationalStatus = 'ACTIVE';
      s.outOfServiceReason = null;
    }
    if (body.notes !== undefined) s.notes = body.notes || null;
    s.updatedAt = nowIso();
    audit('PARKING_SLOT_UPDATED', 'PARKING_SLOT', s.id, `Updated slot ${s.number}${body.operationalStatus ? ` (${body.operationalStatus === 'ACTIVE' ? 'back in service' : 'out of service'})` : ''}`);
    return slotResponse(st, s);
  });
  on('GET', '/parking/availability', (_m, q): ParkingAvailability => {
    const st = store();
    const usage = (q.usage || 'VISITOR') as ParkingUsage;
    const vehicleType = (q.vehicleType || 'CAR') as VehicleType;
    const fromMs = q.from ? ms(String(q.from)) : Date.now();
    const untilMs = q.until ? ms(String(q.until)) : fromMs + 4 * HOUR;
    if (!(untilMs > fromMs)) fail(400, 'INVALID_PARKING_WINDOW', 'The parking time window is not valid.');
    const usages = servedBy(usage);
    const candidates = st.slots.filter((s) => usages.includes(s.usage) && fits(vehicleType, s.vehicleType) && st.areas.find((a) => a.id === s.areaId)?.status === 'ACTIVE');
    const free = (s: SlotRec) => {
      const x = slotState(st, s);
      return !x.blocked && !(x.occupied && fromMs <= Date.now() + 5 * MIN)
        && !st.allocations.some((a) => a.slotId === s.id && LIVE.includes(a.status) && overlaps(ms(a.validFrom), a.validUntil ? ms(a.validUntil) : null, fromMs, untilMs));
    };
    const areaIds = [...new Set(candidates.map((s) => s.areaId))];
    const areas = areaIds.map((id) => { const a = areaOf(st, id)!; const xs = candidates.filter((s) => s.areaId === id); return { area: areaRef(a), available: xs.filter(free).length, total: xs.length }; });
    const availableSlots = areas.reduce((n, a) => n + a.available, 0);
    const paidAlternativeAvailable = usage === 'VISITOR' && availableSlots === 0 && st.settings.paidParkingEnabled
      && st.slots.some((s) => servedBy('PAID').includes(s.usage) && fits(vehicleType, s.vehicleType) && free(s));
    return { usage, vehicleType, from: iso(fromMs), until: iso(untilMs), availableSlots, totalSlots: candidates.length, areas, nextAvailableAt: null, paidAlternativeAvailable };
  });

  // ---- vehicles
  const VEHICLE_SORTS = ['registrationNumber', 'createdAt', 'updatedAt', 'registrationStatus'];
  on('GET', '/vehicles', (_m, q) => {
    const st = store();
    const term = String(q.q ?? '').trim();
    const num = normalizeNumber(term);
    let xs = st.vehicles.filter((v) => (!q.category || v.category === q.category) && (!q.status || v.status === q.status) && (!q.flatId || v.flatId === q.flatId)
      && (q.active === undefined || q.active === '' || v.active === isTrue(q.active))
      && (!term || v.registrationNumber.includes(num) || [v.make, v.model, v.ownerName].some((f) => f?.toLowerCase().includes(term.toLowerCase()))));
    const [field, dir] = String(q.sort || 'createdAt,desc').split(',');
    if (!VEHICLE_SORTS.includes(field)) fieldError('sort', `Sorting by '${field}' is not supported. Allowed: [${VEHICLE_SORTS.join(', ')}]`);
    const key = (v: VehicleRec) => (field === 'registrationStatus' ? v.status : String(v[field as keyof VehicleRec] ?? ''));
    xs = xs.sort((a, b) => key(a).localeCompare(key(b)) * (dir === 'desc' ? -1 : 1));
    return pageOf(xs.map((v) => vehicleResponse(st, v)), q);
  });
  on('GET', '/vehicles/search', (_m, q) => search(q));
  on('GET', '/parking/vehicles/search', (_m, q) => search(q));
  function search(q: Q): VehicleSearchResult[] {
    const st = store();
    const term = String(q.q ?? '').trim();
    if (term.length < 2) fieldError('q', 'Enter at least 2 characters');
    const by = String(q.by || 'VEHICLE');
    const n = normalizeNumber(term);
    const activeBy = new Map(st.sessions.filter((s) => s.status === 'ACTIVE').map((s) => [s.vehicleNumber, s]));
    const result = (v: VehicleRec): VehicleSearchResult => {
      const vr = vehicleResponse(st, v);
      const s = activeBy.get(v.registrationNumber);
      return { vehicleNumber: v.registrationNumber, vehicleType: v.vehicleType, category: v.category, make: v.make, model: v.model, color: v.color,
        ownerLabel: v.category === 'RESIDENT' ? `Resident of ${vr.flat?.label}` : v.ownerName, flat: vr.flat, slot: vr.assignedSlot, permit: vr.activePermit,
        registrationStatus: v.status, insideNow: !!s, activeSessionId: s?.id ?? null, vehicleId: v.id };
    };
    let xs: VehicleSearchResult[];
    if (by === 'FLAT') xs = st.vehicles.filter((v) => flatOf(st, v.flatId)?.label.toUpperCase().replace(/-/g, '').includes(n)).map(result);
    else if (by === 'SLOT') xs = st.vehicles.filter((v) => vehicleResponse(st, v).assignedSlot?.number.replace(/-/g, '').includes(n)).map(result);
    else if (by === 'PERMIT') xs = st.vehicles.filter((v) => st.permits.some((p) => p.vehicleId === v.id && p.permitNumber.replace(/-/g, '').includes(n))).map(result);
    else {
      xs = st.vehicles.filter((v) => v.registrationNumber.includes(n)).map(result);
      for (const s of activeBy.values()) if (!s.vehicleId && s.vehicleNumber.includes(n)) xs.push({ vehicleNumber: s.vehicleNumber, vehicleType: s.vehicleType, category: s.category, make: null, model: null, color: null,
        ownerLabel: s.visitorName ? `Visitor of ${flatOf(st, s.flatId)?.label ?? '—'}` : s.category === 'PAID' ? 'Paid parking' : null, flat: flatOf(st, s.flatId), slot: slotRef(st, slotOf(st, s.slotId)),
        permit: permitRef(permitOf(st, s.permitId)), registrationStatus: null, insideNow: true, activeSessionId: s.id, vehicleId: null });
    }
    return xs.filter((x) => !q.category || x.category === q.category).slice(0, 20);
  }
  on('GET', '/vehicles/{id}', (m) => { const st = store(); return vehicleResponse(st, need(st.vehicles, m[1], 'VEHICLE_NOT_FOUND', 'This vehicle is not registered.')); });
  on('POST', '/vehicles', (_m, _q, body) => {
    const st = store();
    required(body, { registrationNumber: 'Enter the vehicle number', vehicleType: 'vehicleType is required' });
    const number = validNumber(st, body.registrationNumber, body.numberFormat);
    const category: VehicleCategory = body.category || 'RESIDENT';
    if (st.settings.allowedVehicleTypes.length && !st.settings.allowedVehicleTypes.includes(body.vehicleType)) fail(400, 'VEHICLE_TYPE_NOT_ALLOWED', 'This vehicle type is not allowed in the society.', [{ field: 'vehicleType', message: 'Not allowed in this society' }]);
    let flatId: string | null = null;
    if (category === 'RESIDENT') {
      if (!body.flatId) fieldError('flatId', 'Choose the flat this vehicle belongs to');
      if (!flatOf(st, body.flatId)) fail(400, 'INVALID_FLAT', 'This flat does not exist in the society.', [{ field: 'flatId', message: 'Choose a flat of this society' }]);
      flatId = body.flatId;
    }
    if (st.vehicles.some((v) => v.registrationNumber === number && v.active)) fail(409, 'VEHICLE_ALREADY_REGISTERED', 'This vehicle number is already registered in the society.', [{ field: 'registrationNumber', message: 'Already registered' }]);
    if (category === 'RESIDENT' && st.vehicles.filter((v) => v.flatId === flatId && v.active).length >= st.settings.maxVehiclesPerFlat)
      fail(422, 'VEHICLE_LIMIT_REACHED', `A flat can register at most ${st.settings.maxVehiclesPerFlat} vehicles.`);
    const t = nowIso();
    const v: VehicleRec = { id: uuid(), registrationNumber: number, vehicleType: body.vehicleType, make: body.make?.trim() || null, model: body.model?.trim() || null, color: body.color?.trim() || null,
      category, flatId, ownerName: body.ownerName?.trim() || null, active: true, status: 'APPROVED', submittedAt: t, reviewedAt: t, reviewedBy: actor(), remarks: 'Registered by the society office', createdAt: t, updatedAt: t };
    st.vehicles.push(v);
    audit('VEHICLE_REGISTERED', 'VEHICLE', v.id, `Registered ${v.registrationNumber} (${category.toLowerCase()})`);
    return vehicleResponse(st, v);
  });
  on('PATCH', '/vehicles/{id}', (m, _q, body) => {
    const st = store();
    const v = need(st.vehicles, m[1], 'VEHICLE_NOT_FOUND', 'This vehicle is not registered.');
    if (body.registrationNumber !== undefined) {
      const n = validNumber(st, body.registrationNumber, body.numberFormat);
      if (st.vehicles.some((x) => x.id !== v.id && x.registrationNumber === n && x.active)) fail(409, 'VEHICLE_ALREADY_REGISTERED', 'This vehicle number is already registered in the society.', [{ field: 'registrationNumber', message: 'Already registered' }]);
      v.registrationNumber = n;
    }
    for (const k of ['vehicleType', 'make', 'model', 'color', 'ownerName'] as const) if (body[k] !== undefined) (v as unknown as Record<string, unknown>)[k] = typeof body[k] === 'string' ? body[k].trim() || null : body[k];
    // Inactive vehicles keep their records but can't be allocated or approved.
    if (body.active !== undefined && body.active !== v.active) {
      if (body.active && v.category === 'RESIDENT' && st.vehicles.filter((x) => x.flatId === v.flatId && x.active).length >= st.settings.maxVehiclesPerFlat)
        fail(422, 'VEHICLE_LIMIT_REACHED', `A flat can register at most ${st.settings.maxVehiclesPerFlat} vehicles.`);
      v.active = !!body.active;
    }
    v.updatedAt = nowIso();
    audit('VEHICLE_UPDATED', 'VEHICLE', v.id, `Updated vehicle ${v.registrationNumber}${body.active === false ? ' (deactivated)' : body.active === true ? ' (reactivated)' : ''}`);
    return vehicleResponse(st, v);
  });
  const review = (v: VehicleRec, status: RegistrationStatus, remarks: string | null) => Object.assign(v, { status, reviewedAt: nowIso(), reviewedBy: actor(), remarks, updatedAt: nowIso() });
  on('POST', '/vehicles/{id}/approve', (m, _q, body) => {
    const st = store();
    const v = need(st.vehicles, m[1], 'VEHICLE_NOT_FOUND', 'This vehicle is not registered.');
    if (v.status === 'APPROVED') fail(409, 'VEHICLE_NOT_PENDING', 'This vehicle is already approved.');
    if (!v.active) fail(409, 'VEHICLE_INACTIVE', 'This vehicle is inactive.');
    const wasSuspended = v.status === 'SUSPENDED';
    review(v, 'APPROVED', body?.remarks?.trim() || null);
    if (wasSuspended) setVehicleLinks(st, v, ['SUSPENDED'], 'ACTIVE', ['SUSPENDED'], 'ACTIVE');
    audit('VEHICLE_APPROVED', 'VEHICLE', v.id, `Approved vehicle ${v.registrationNumber}`);
    return vehicleResponse(st, v);
  });
  on('POST', '/vehicles/{id}/reject', (m, _q, body) => {
    const st = store();
    const v = need(st.vehicles, m[1], 'VEHICLE_NOT_FOUND', 'This vehicle is not registered.');
    if (!body?.remarks?.trim()) fieldError('remarks', 'Tell the resident why the vehicle was rejected');
    if (v.status !== 'PENDING') fail(409, 'VEHICLE_NOT_PENDING', 'This vehicle is not waiting for approval.');
    review(v, 'REJECTED', body.remarks.trim());
    audit('VEHICLE_REJECTED', 'VEHICLE', v.id, `Rejected vehicle ${v.registrationNumber}`);
    return vehicleResponse(st, v);
  });
  on('POST', '/vehicles/{id}/suspend', (m, _q, body) => {
    const st = store();
    const v = need(st.vehicles, m[1], 'VEHICLE_NOT_FOUND', 'This vehicle is not registered.');
    if (!body?.remarks?.trim()) fieldError('remarks', 'Say why the vehicle is suspended');
    if (v.status !== 'APPROVED') fail(409, 'VEHICLE_NOT_APPROVED', 'This vehicle is not approved by the society office.');
    review(v, 'SUSPENDED', body.remarks.trim());
    setVehicleLinks(st, v, ['ACTIVE'], 'SUSPENDED', ['ACTIVE'], 'SUSPENDED');
    audit('VEHICLE_SUSPENDED', 'VEHICLE', v.id, `Suspended vehicle ${v.registrationNumber}`);
    return vehicleResponse(st, v);
  });

  // ---- allocations
  on('GET', '/parking/allocations', (_m, q) => {
    const st = store();
    const xs = st.allocations.filter((a) => (!q.status || a.status === q.status) && (!q.type || a.allocationType === q.type) && (!q.flatId || a.flatId === q.flatId)
      && (!q.slotId || a.slotId === q.slotId) && (!q.vehicleId || a.vehicleId === q.vehicleId)).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
    return pageOf(xs.map((a) => allocationResponse(st, a)), q);
  });
  on('GET', '/parking/allocations/{id}', (m) => { const st = store(); return allocationResponse(st, need(st.allocations, m[1], 'ALLOCATION_NOT_FOUND', 'This parking allocation does not exist.')); });
  on('POST', '/parking/allocations', (_m, _q, body) => {
    const st = store();
    required(body, { slotId: 'must not be null', allocationType: 'must not be null' });
    const type: AllocationType = body.allocationType;
    const slot = need(st.slots, body.slotId, 'PARKING_SLOT_NOT_FOUND', 'This parking slot does not exist.');
    const fromMs = body.validFrom ? ms(body.validFrom) : Date.now();
    const untilMs = body.validUntil ? ms(body.validUntil) : null;
    if (untilMs != null && !(untilMs > fromMs)) fail(400, 'INVALID_PARKING_WINDOW', 'The parking time window is not valid.', [{ field: 'validUntil', message: 'The end must be after the start.' }]);
    if ((type === 'PERMANENT' || type === 'TEMPORARY') && !body.flatId) fieldError('flatId', 'Resident allocations belong to a flat.');
    if (type === 'TEMPORARY' && !body.validUntil) fieldError('validUntil', 'Temporary allocations need an end date.');
    if (body.flatId && !flatOf(st, body.flatId)) fieldError('flatId', 'Choose a flat of this society');
    const vehicle = body.vehicleId ? need(st.vehicles, body.vehicleId, 'VEHICLE_NOT_FOUND', 'This vehicle is not registered.') : null;
    if (vehicle) {
      if (!vehicle.active) fail(409, 'VEHICLE_INACTIVE', 'This vehicle is inactive.');
      if (vehicle.status !== 'APPROVED') fail(409, 'VEHICLE_NOT_APPROVED', 'This vehicle is not approved by the society office.');
      if (body.flatId && vehicle.flatId && vehicle.flatId !== body.flatId) fieldError('vehicleId', 'This vehicle belongs to another flat.');
      if (st.allocations.some((a) => a.vehicleId === vehicle.id && LIVE.includes(a.status) && overlaps(ms(a.validFrom), a.validUntil ? ms(a.validUntil) : null, fromMs, untilMs)))
        fail(409, 'ALLOCATION_CONFLICT', 'This vehicle already has a slot for this period.');
    }
    requireSlotFor(st, slot, allocationUsages(type, vehicle), vehicle?.vehicleType ?? null, fromMs, untilMs);
    const issue = body.issuePermit ?? !!vehicle;
    const permit = issue && vehicle ? newPermit(st, { type: permitTypeFor(type, vehicle), holderName: vehicle.ownerName, vehicleNumber: vehicle.registrationNumber, vehicleType: vehicle.vehicleType,
      vehicleId: vehicle.id, flatId: body.flatId ?? vehicle.flatId, slotId: slot.id, areaId: slot.areaId, validFrom: iso(fromMs), validUntil: body.validUntil ?? null }, actor()) : null;
    const a = newAllocation(st, { slotId: slot.id, allocationType: type, status: fromMs > Date.now() + MIN ? 'PENDING' : 'ACTIVE', flatId: body.flatId ?? vehicle?.flatId ?? null,
      vehicleId: vehicle?.id ?? null, validFrom: iso(fromMs), validUntil: body.validUntil ?? null, permitId: permit?.id ?? null, notes: body.notes?.trim() || null });
    audit('PARKING_ALLOCATION_CREATED', 'PARKING_ALLOCATION', a.id, `Allocated ${slot.number}${vehicle ? ` to ${vehicle.registrationNumber}` : ''}${a.flatId ? ` (${flatOf(st, a.flatId)?.label})` : ''}`);
    return allocationResponse(st, a);
  });
  on('PATCH', '/parking/allocations/{id}', (m, _q, body) => {
    const st = store();
    const a = need(st.allocations, m[1], 'ALLOCATION_NOT_FOUND', 'This parking allocation does not exist.');
    if (!LIVE.includes(a.status)) fail(409, 'ALLOCATION_NOT_ACTIVE', 'This allocation is no longer active.');
    const permit = permitOf(st, a.permitId);
    if (body.validUntil !== undefined && body.validUntil !== null) {
      const u = ms(body.validUntil);
      if (!(u > ms(a.validFrom))) fail(400, 'INVALID_PARKING_WINDOW', 'The parking time window is not valid.', [{ field: 'validUntil', message: 'The end must be after the start.' }]);
      if (st.allocations.some((x) => x.id !== a.id && x.slotId === a.slotId && LIVE.includes(x.status) && overlaps(ms(x.validFrom), x.validUntil ? ms(x.validUntil) : null, ms(a.validFrom), u)))
        fail(409, 'ALLOCATION_CONFLICT', 'The slot is already allocated for this period.');
      a.validUntil = iso(u);
      if (permit) permit.validUntil = a.validUntil;
    }
    if (body.vehicleId) {
      const v = need(st.vehicles, body.vehicleId, 'VEHICLE_NOT_FOUND', 'This vehicle is not registered.');
      if (v.status !== 'APPROVED') fail(409, 'VEHICLE_NOT_APPROVED', 'This vehicle is not approved by the society office.');
      if (a.flatId && v.flatId && v.flatId !== a.flatId) fieldError('vehicleId', 'This vehicle belongs to another flat.');
      if (!fits(v.vehicleType, slotOf(st, a.slotId)!.vehicleType)) fail(409, 'SLOT_NOT_SUITABLE', 'This slot is not meant for this vehicle or purpose.');
      a.vehicleId = v.id;
      if (permit) Object.assign(permit, { vehicleId: v.id, vehicleNumber: v.registrationNumber, vehicleType: v.vehicleType });
    }
    if (body.status) {
      const reason = body.reason?.trim() || null;
      if (body.status === 'REVOKED') {
        Object.assign(a, { status: 'REVOKED', endReason: reason ?? 'Cancelled by the society office', validUntil: a.validUntil && ms(a.validUntil) < Date.now() ? a.validUntil : nowIso() });
        if (permit && permit.status !== 'REVOKED') Object.assign(permit, { status: 'REVOKED', revokedAt: nowIso(), revokeReason: a.endReason });
      } else if (body.status === 'SUSPENDED') {
        if (a.status !== 'ACTIVE') fail(409, 'ALLOCATION_NOT_ACTIVE', 'Only an active allocation can be suspended.');
        a.status = 'SUSPENDED';
        if (permit?.status === 'ACTIVE') permit.status = 'SUSPENDED';
      } else if (body.status === 'ACTIVE') {
        if (a.status !== 'SUSPENDED') fail(409, 'ALLOCATION_NOT_ACTIVE', 'Only a suspended allocation can be resumed.');
        a.status = 'ACTIVE';
        if (permit?.status === 'SUSPENDED') permit.status = 'ACTIVE';
      } else fieldError('status', 'Use REVOKED, SUSPENDED or ACTIVE.');
    }
    if (body.notes !== undefined) a.notes = body.notes?.trim() || null;
    const slot = slotOf(st, a.slotId)!;
    audit(body.status === 'REVOKED' ? 'PARKING_ALLOCATION_REVOKED' : 'PARKING_ALLOCATION_UPDATED', 'PARKING_ALLOCATION', a.id,
      `${body.status === 'REVOKED' ? 'Cancelled' : body.status === 'SUSPENDED' ? 'Suspended' : body.status === 'ACTIVE' ? 'Resumed' : 'Updated'} allocation of ${slot.number}`);
    return allocationResponse(st, a);
  });
  on('POST', '/parking/allocations/{id}/transfer', (m, _q, body) => {
    const st = store();
    required(body, { slotId: 'must not be null' });
    const old = need(st.allocations, m[1], 'ALLOCATION_NOT_FOUND', 'This parking allocation does not exist.');
    if (!LIVE.includes(old.status)) fail(409, 'ALLOCATION_NOT_ACTIVE', 'This allocation is no longer active.');
    const slot = need(st.slots, body.slotId, 'PARKING_SLOT_NOT_FOUND', 'This parking slot does not exist.');
    if (slot.id === old.slotId) fieldError('slotId', 'Choose a different slot.');
    const vehicle = vehicleOf(st, body.vehicleId ?? old.vehicleId);
    const fromMs = Math.max(Date.now(), ms(old.validFrom));
    requireSlotFor(st, slot, allocationUsages(old.allocationType, vehicle), vehicle?.vehicleType ?? null, fromMs, old.validUntil ? ms(old.validUntil) : null, old.id);
    const from = slotOf(st, old.slotId)!;
    Object.assign(old, { status: 'REVOKED', validUntil: iso(fromMs), endReason: `Moved to ${slot.number}${body.reason ? `: ${body.reason}` : ''}` });
    const a = newAllocation(st, { slotId: slot.id, allocationType: old.allocationType, flatId: body.flatId ?? old.flatId, vehicleId: vehicle?.id ?? null, validFrom: iso(fromMs),
      validUntil: old.validUntil && ms(old.validUntil) > fromMs ? old.validUntil : null, permitId: old.permitId, requestId: old.requestId, notes: old.notes });
    const permit = permitOf(st, old.permitId);
    if (permit) Object.assign(permit, { slotId: slot.id, areaId: slot.areaId });
    audit('PARKING_ALLOCATION_TRANSFERRED', 'PARKING_ALLOCATION', a.id, `Moved allocation from ${from.number} to ${slot.number}`);
    return allocationResponse(st, a);
  });

  // ---- permits
  on('GET', '/parking/permits', (_m, q) => {
    const st = store();
    const term = normalizeNumber(q.q);
    const xs = st.permits.filter((p) => (!q.status || p.status === q.status) && (!q.type || p.type === q.type)
      && (!term || p.permitNumber.replace(/-/g, '').includes(term) || (p.vehicleNumber ?? '').includes(term) || (p.holderName ?? '').toUpperCase().includes(String(q.q).toUpperCase())))
      .sort((a, b) => ms(b.validFrom) - ms(a.validFrom));
    return pageOf(xs.map((p) => permitResponse(st, p)), q);
  });
  on('GET', '/parking/permits/{id}', (m) => { const st = store(); return permitResponse(st, need(st.permits, m[1], 'PERMIT_NOT_FOUND', 'This parking permit does not exist.')); });
  on('POST', '/parking/permits', (_m, _q, body) => {
    const st = store();
    required(body, { type: 'must not be null' });
    const type: PermitType = body.type;
    if (type === 'PAID_MONTHLY') fieldError('type', 'Paid monthly permits are issued through a PAID_PERMIT request and payment.');
    const vehicle = body.vehicleId ? need(st.vehicles, body.vehicleId, 'VEHICLE_NOT_FOUND', 'This vehicle is not registered.') : null;
    if (!vehicle && !body.vehicleNumber) fieldError('vehicleNumber', 'Enter the vehicle number or choose a registered vehicle');
    const vehicleType: VehicleType | null = vehicle?.vehicleType ?? body.vehicleType ?? null;
    if (!vehicle && !vehicleType) fieldError('vehicleType', 'vehicleType is required for an unregistered vehicle.');
    const number = vehicle ? vehicle.registrationNumber : validNumber(st, body.vehicleNumber);
    const flatId = body.flatId ?? vehicle?.flatId ?? null;
    if (type === 'RESIDENT' && !flatId) fieldError('flatId', 'Resident permits belong to a flat.');
    const fromMs = body.validFrom ? ms(body.validFrom) : Date.now();
    if ((type === 'TEMPORARY' || type === 'VISITOR') && !body.validUntil) fieldError('validUntil', 'Temporary and visitor permits need an end time.');
    if (body.validUntil && !(ms(body.validUntil) > fromMs)) fail(400, 'INVALID_PARKING_WINDOW', 'The parking time window is not valid.', [{ field: 'validUntil', message: 'The end must be after the start.' }]);
    const allocType: AllocationType = type === 'RESIDENT' ? 'PERMANENT' : type === 'TEMPORARY' ? 'TEMPORARY' : type === 'VISITOR' ? 'VISITOR' : 'SOCIETY';
    const slot = body.slotId ? need(st.slots, body.slotId, 'PARKING_SLOT_NOT_FOUND', 'This parking slot does not exist.') : null;
    if (slot) requireSlotFor(st, slot, allocationUsages(allocType, vehicle), vehicleType, fromMs, body.validUntil ? ms(body.validUntil) : null);
    const p = newPermit(st, { type, holderName: body.holderName?.trim() || vehicle?.ownerName || null, vehicleNumber: number, vehicleType, vehicleId: vehicle?.id ?? null, flatId,
      slotId: slot?.id ?? null, areaId: slot?.areaId ?? body.areaId ?? null, validFrom: iso(fromMs), validUntil: body.validUntil ?? null,
      conditions: (body.conditions ?? []).map((c: string) => c.trim()).filter(Boolean) }, actor());
    if (slot) newAllocation(st, { slotId: slot.id, allocationType: allocType, flatId, vehicleId: vehicle?.id ?? null, validFrom: p.validFrom, validUntil: p.validUntil, permitId: p.id });
    audit('PARKING_PERMIT_ISSUED', 'PARKING_PERMIT', p.id, `Issued ${type.toLowerCase().replace('_', ' ')} permit ${p.permitNumber} for ${number}`);
    return permitResponse(st, p);
  });
  on('POST', '/parking/permits/{id}/revoke', (m, _q, body) => {
    const st = store();
    const p = need(st.permits, m[1], 'PERMIT_NOT_FOUND', 'This parking permit does not exist.');
    if (!body?.reason?.trim()) fieldError('reason', 'A reason is required');
    if (!['ACTIVE', 'PENDING_PAYMENT', 'SUSPENDED'].includes(p.status)) fail(409, 'PERMIT_NOT_ACTIVE', 'This permit is no longer active.');
    Object.assign(p, { status: 'REVOKED', revokedAt: nowIso(), revokeReason: body.reason.trim() });
    for (const a of st.allocations) if (a.permitId === p.id && LIVE.includes(a.status)) Object.assign(a, { status: 'REVOKED', endReason: `Permit revoked: ${p.revokeReason}`, validUntil: nowIso() });
    for (const pay of st.payments) if (pay.permitId === p.id && pay.status === 'PENDING') {
      Object.assign(pay, { status: 'FAILED', statusReason: 'Permit revoked' });
      pay.history.push({ type: 'FAILED', status: 'FAILED', amount: pay.amount, method: pay.method, reference: pay.reference, reason: 'Permit revoked', actor: actor(), at: nowIso() });
    }
    audit('PARKING_PERMIT_REVOKED', 'PARKING_PERMIT', p.id, `Revoked permit ${p.permitNumber}`);
    return permitResponse(st, p);
  });

  // ---- requests (resident and visitor)
  const listRequests = (q: Q, visitorOnly: boolean) => {
    const st = store();
    const xs = st.requests.filter((r) => (visitorOnly ? r.type === 'VISITOR_SLOT' : true) && (!q.status || r.status === q.status) && (!q.type || r.type === q.type))
      .sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
    return pageOf(xs.map((r) => requestResponse(st, r)), q);
  };
  on('GET', '/parking/requests', (_m, q) => listRequests(q, false));
  on('GET', '/parking/visitor-requests', (_m, q) => listRequests(q, true));
  for (const base of ['/parking/requests', '/parking/visitor-requests']) {
    on('GET', `${base}/{id}`, (m) => { const st = store(); return requestResponse(st, need(st.requests, m[1], 'PARKING_REQUEST_NOT_FOUND', 'This parking request does not exist.')); });
    on('POST', `${base}/{id}/approve`, (m, _q, body) => {
      const st = store();
      const r = need(st.requests, m[1], 'PARKING_REQUEST_NOT_FOUND', 'This parking request does not exist.');
      approveRequest(st, r, body?.slotId || null, body?.remarks?.trim() || null, actor());
      audit('PARKING_REQUEST_APPROVED', 'PARKING_REQUEST', r.id, `Approved ${r.referenceNumber}${r.slotId ? ` with slot ${slotOf(st, r.slotId)?.number}` : ''}`);
      return requestResponse(st, r);
    });
    on('POST', `${base}/{id}/reject`, (m, _q, body) => {
      const st = store();
      const r = need(st.requests, m[1], 'PARKING_REQUEST_NOT_FOUND', 'This parking request does not exist.');
      if (!body?.remarks?.trim()) fieldError('remarks', 'Tell the resident why the request was rejected');
      if (r.status !== 'PENDING') fail(409, 'REQUEST_ALREADY_DECIDED', 'This request has already been handled.');
      Object.assign(r, { status: 'REJECTED', decidedAt: nowIso(), decidedBy: actor(), decisionRemarks: body.remarks.trim() });
      audit('PARKING_REQUEST_REJECTED', 'PARKING_REQUEST', r.id, `Rejected ${r.referenceNumber}`);
      return requestResponse(st, r);
    });
  }

  // ---- sessions, dashboard
  on('GET', '/parking/sessions', (_m, q) => { const st = store(); tick(st); return pageOf(filterSessions(st, q).map((s) => sessionResponse(st, s)), q); });
  on('GET', '/parking/sessions/{id}', (m) => { const st = store(); return sessionResponse(st, need(st.sessions, m[1], 'PARKING_SESSION_NOT_FOUND', 'This parking session does not exist.')); });
  on('POST', '/parking/sessions/{id}/cancel', (m, _q, body) => {
    const st = store();
    const s = need(st.sessions, m[1], 'PARKING_SESSION_NOT_FOUND', 'This parking session does not exist.');
    if (!body?.reason?.trim()) fieldError('reason', 'A reason is required');
    if (s.status !== 'ACTIVE') fail(409, 'SESSION_ALREADY_CLOSED', 'This parking session is already closed.');
    Object.assign(s, { status: 'CANCELLED', exitAt: nowIso(), updatedAt: nowIso() });
    s.history.push(ev('Entry cancelled', nowIso(), actor(), 'CANCELLED', body.reason.trim()));
    audit('PARKING_SESSION_CANCELLED', 'PARKING_SESSION', s.id, `Cancelled the entry of ${s.vehicleNumber}`);
    return sessionResponse(st, s);
  });
  const todayRange = () => [startOfLocalDay(0), startOfLocalDay(1)] as const;
  on('GET', '/guards/parking/dashboard', (): GuardParkingDashboard => {
    const st = store();
    tick(st);
    const [t0, t1] = todayRange();
    const active = st.sessions.filter((s) => s.status === 'ACTIVE');
    return {
      vehiclesInside: active.length, todayEntries: st.sessions.filter((s) => ms(s.entryAt) >= t0 && ms(s.entryAt) < t1).length,
      todayExits: st.sessions.filter((s) => s.status === 'COMPLETED' && ms(s.exitAt) >= t0 && ms(s.exitAt) < t1).length,
      visitorVehiclesWaiting: st.requests.filter((r) => r.type === 'VISITOR_SLOT' && r.status === 'APPROVED' && !st.sessions.some((s) => s.parkingRequestId === r.id) && ms(r.validUntil) > Date.now()).length,
      pendingRequests: st.requests.filter((r) => r.status === 'PENDING').length, activePaidSessions: active.filter((s) => s.rate).length,
      overstayCount: active.filter((s) => displayStatus(st, s) === 'OVERSTAY').length, areas: st.areas.filter((a) => a.status === 'ACTIVE').sort(byCode).map((a) => areaResponse(st, a)),
      recentSessions: [...st.sessions].sort((a, b) => ms(b.updatedAt) - ms(a.updatedAt)).slice(0, 10).map((s) => sessionResponse(st, s)),
    };
  });

  // ---- rates & quotes
  on('GET', '/parking/rates', (_m, q) => {
    const st = store();
    return st.rates.filter((r) => (isTrue(q.includeInactive) || inEffect(r)) && (!q.vehicleType || r.vehicleType === q.vehicleType || r.vehicleType == null)
      && (!q.billingUnit || r.billingUnit === q.billingUnit) && (!q.appliesTo || r.appliesTo === q.appliesTo))
      .sort((a, b) => Number(b.active) - Number(a.active) || a.code.localeCompare(b.code)).map((r) => rateResponse(st, r));
  });
  on('GET', '/parking/rates/{id}', (m) => { const st = store(); return rateResponse(st, need(st.rates, m[1], 'RATE_NOT_FOUND', 'This parking rate does not exist.')); });
  const decimal = (body: Body, k: string, max?: number) => {
    if (body[k] === undefined || body[k] === null || body[k] === '') return null;
    const n = Number(body[k]);
    if (!Number.isFinite(n) || n < 0 || (max !== undefined && n > max) || !/^\d{1,10}(\.\d{1,2})?$/.test(String(body[k]))) fieldError(k, max !== undefined ? `Enter 0 to ${max} with up to 2 decimals` : 'Enter an amount with up to 2 decimals');
    return n;
  };
  const minutesField = (body: Body, k: string, max: number) => {
    if (body[k] === undefined || body[k] === null || body[k] === '') return null;
    if (!Number.isInteger(body[k]) || body[k] < 0 || body[k] > max) fieldError(k, `Enter 0 to ${max} minutes`);
    return body[k] as number;
  };
  on('POST', '/parking/rates', (_m, _q, body) => {
    const st = store();
    required(body, { code: 'must not be blank', name: 'must not be blank', appliesTo: 'must not be null', billingUnit: 'must not be null', amount: 'must not be null' });
    if (!/^[A-Za-z0-9-]{2,30}$/.test(body.code)) fieldError('code', 'Code: 2-30 letters, digits or hyphens');
    const code = String(body.code).toUpperCase();
    if (st.rates.some((r) => r.code === code)) fail(409, 'RATE_CODE_TAKEN', 'A rate with this code already exists.', [{ field: 'code', message: 'Already used' }]);
    const amount = decimal(body, 'amount')!;
    const maxPerDay = decimal(body, 'maxPerDay');
    if (maxPerDay != null && body.billingUnit !== 'HOURLY') fieldError('maxPerDay', 'A daily cap applies to hourly rates only.');
    if (body.areaId) need(st.areas, body.areaId, 'PARKING_AREA_NOT_FOUND', 'This parking area does not exist.');
    if (body.effectiveFrom && body.effectiveUntil && !(ms(body.effectiveUntil) > ms(body.effectiveFrom))) fieldError('effectiveUntil', 'Must be after the start date');
    const r: RateRec = { id: uuid(), code, name: String(body.name).trim(), description: body.description?.trim() || null, billingUnit: body.billingUnit, vehicleType: body.vehicleType || null,
      appliesTo: body.appliesTo, amount: Math.round(amount * 100), freeMinutes: minutesField(body, 'freeMinutes', 10080) ?? 0, gracePeriodMinutes: minutesField(body, 'gracePeriodMinutes', 240) ?? 10,
      maxPerDay: maxPerDay == null ? null : Math.round(maxPerDay * 100), overstayHourlyRate: ((v) => (v == null ? null : Math.round(v * 100)))(decimal(body, 'overstayHourlyRate')),
      taxPercent: decimal(body, 'taxPercent', 100), taxLabel: body.taxLabel?.trim() || null, areaId: body.areaId || null, effectiveFrom: body.effectiveFrom || nowIso(), effectiveUntil: body.effectiveUntil || null, active: true };
    st.rates.push(r);
    audit('PARKING_RATE_CREATED', 'PARKING_RATE', r.id, `Created rate ${r.code} (${rupee(st, r.amount)} per ${BILL_WORD[r.billingUnit]})`);
    return rateResponse(st, r);
  });
  on('PATCH', '/parking/rates/{id}', (m, _q, body) => {
    const st = store();
    const r = need(st.rates, m[1], 'RATE_NOT_FOUND', 'This parking rate does not exist.');
    if (body.name !== undefined && !String(body.name).trim()) fieldError('name', 'size must be between 1 and 80');
    if (body.name) r.name = String(body.name).trim();
    if (body.description !== undefined) r.description = body.description?.trim() || null;
    const amount = decimal(body, 'amount');
    if (amount != null) r.amount = Math.round(amount * 100);
    const free = minutesField(body, 'freeMinutes', 10080); if (free != null) r.freeMinutes = free;
    const grace = minutesField(body, 'gracePeriodMinutes', 240); if (grace != null) r.gracePeriodMinutes = grace;
    const cap = decimal(body, 'maxPerDay');
    if (cap != null) { if (r.billingUnit !== 'HOURLY') fieldError('maxPerDay', 'A daily cap applies to hourly rates only.'); r.maxPerDay = Math.round(cap * 100); }
    if (isTrue(body.clearMaxPerDay)) r.maxPerDay = null;
    const over = decimal(body, 'overstayHourlyRate'); if (over != null) r.overstayHourlyRate = Math.round(over * 100);
    const tax = decimal(body, 'taxPercent', 100); if (tax != null) r.taxPercent = tax;
    if (body.taxLabel !== undefined) r.taxLabel = body.taxLabel?.trim() || null;
    if (body.effectiveUntil != null) { // null = unchanged, as in the backend
      if (r.effectiveFrom && !(ms(body.effectiveUntil) > ms(r.effectiveFrom))) fieldError('effectiveUntil', 'Must be after the start date');
      r.effectiveUntil = body.effectiveUntil;
    }
    if (body.active !== undefined) r.active = !!body.active;
    audit(body.active === false ? 'PARKING_RATE_DEACTIVATED' : body.active === true ? 'PARKING_RATE_ACTIVATED' : 'PARKING_RATE_UPDATED', 'PARKING_RATE', r.id, `${body.active === false ? 'Deactivated' : body.active === true ? 'Activated' : 'Updated'} rate ${r.code}`);
    return rateResponse(st, r);
  });
  on('POST', '/parking/quotes', (_m, _q, body) => {
    const st = store();
    if (body?.sessionId) {
      const s = need(st.sessions, body.sessionId, 'PARKING_SESSION_NOT_FOUND', 'This parking session does not exist.');
      if (s.status !== 'ACTIVE') fail(409, 'SESSION_ALREADY_CLOSED', 'This parking session is already closed.');
      if (!s.rate) fail(409, 'RATE_NOT_APPLICABLE', 'This session has no parking charges.');
      return quoteResponse(st, makeQuote(st, s.rate!, ms(s.entryAt), Date.now(), s));
    }
    required(body, { rateId: 'Choose a rate or a session', from: 'must not be null', until: 'must not be null' });
    const rate = need(st.rates, body.rateId, 'RATE_NOT_FOUND', 'This parking rate does not exist.');
    if (body.vehicleType && rate.vehicleType && !accepts(rate.vehicleType).includes(body.vehicleType)) fail(409, 'RATE_NOT_APPLICABLE', 'This rate does not apply here.');
    if (!(ms(body.until) > ms(body.from))) fail(400, 'INVALID_PARKING_WINDOW', 'The parking time window is not valid.', [{ field: 'until', message: 'The end must be after the start.' }]);
    return quoteResponse(st, makeQuote(st, rate, ms(body.from), ms(body.until), null));
  });

  // ---- payments & receipts
  const methodOk = (st: Store, method: PaymentMethod, field = 'method') => {
    if (method === 'ONLINE') fail(409, 'PAYMENT_METHOD_NOT_ACCEPTED', 'Online payments are not available yet.', [{ field, message: 'Not available' }]);
    if (!MANUAL.includes(method)) fieldError(field, 'Choose cash, UPI, bank transfer or card');
    if (st.settings.acceptedPaymentMethods.length && !st.settings.acceptedPaymentMethods.includes(method)) fail(409, 'PAYMENT_METHOD_NOT_ACCEPTED', 'The society does not accept this payment method.', [{ field, message: 'Not accepted by the society' }]);
  };
  on('GET', '/parking/payments', (_m, q) => {
    const st = store();
    const xs = st.payments.filter((p) => (!q.status || p.status === q.status) && (!q.purpose || p.purpose === q.purpose) && (!q.sessionId || p.sessionId === q.sessionId)
      && (!q.permitId || p.permitId === q.permitId) && (!q.from || ms(p.createdAt) >= ms(String(q.from))) && (!q.to || ms(p.createdAt) < ms(String(q.to))))
      .sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
    return pageOf(xs.map((p) => paymentResponse(st, p)), q);
  });
  on('GET', '/parking/payments/{id}', (m) => { const st = store(); return paymentResponse(st, need(st.payments, m[1], 'PAYMENT_NOT_FOUND', 'This payment does not exist.')); });
  on('POST', '/parking/payments/manual', (_m, _q, body) => {
    const st = store();
    required(body, { method: 'method is required' });
    methodOk(st, body.method);
    const t = target(st, body);
    if (st.payments.some((p) => p[t.key] === t.id && p.status === 'PENDING')) fail(409, 'PAYMENT_INVALID_STATE', 'A payment is already pending for this. Confirm it instead of recording another.');
    if (t.outstanding <= 0) fail(409, 'PAYMENT_INVALID_STATE', 'Nothing is due for this.');
    if (body.amount !== undefined && body.amount !== null && body.amount !== '' && toPaise(body.amount) !== t.outstanding)
      fail(409, 'PAYMENT_AMOUNT_MISMATCH', `The amount due is ${rupee(st, t.outstanding)}.`, [{ field: 'amount', message: `Amount due: ${rupee(st, t.outstanding)}` }]);
    const p = newPayment(st, { purpose: t.key === 'sessionId' ? 'SESSION' : 'PERMIT', sessionId: t.key === 'sessionId' ? t.id : null, permitId: t.key === 'permitId' ? t.id : null,
      amount: t.outstanding, subtotal: t.outstanding - t.tax, tax: t.tax, taxLabel: t.taxLabel, lines: t.lines, method: body.method, reference: body.reference?.trim() || null, payerName: body.payerName?.trim() || null, vehicleNumber: t.vehicleNumber, description: t.description }, actor());
    if (body.confirm !== false) confirmPayment(st, p, actor());
    audit(body.confirm !== false ? 'PARKING_PAYMENT_RECORDED' : 'PARKING_PAYMENT_PENDING', 'PARKING_PAYMENT', p.id, `${body.confirm !== false ? 'Recorded' : 'Recorded pending'} ${rupee(st, p.amount)} (${String(body.method).toLowerCase().replace(/_/g, ' ')}) for ${t.description}`);
    return paymentResponse(st, p);
  });
  const paymentAction = (path: string, fn: (st: Store, p: PaymentRec, body: Body) => string) =>
    on('POST', `/parking/payments/{id}/${path}`, (m, _q, body) => {
      const st = store();
      const p = need(st.payments, m[1], 'PAYMENT_NOT_FOUND', 'This payment does not exist.');
      const summary = fn(st, p, body ?? {});
      audit(`PARKING_PAYMENT_${path.toUpperCase()}ED`, 'PARKING_PAYMENT', p.id, summary);
      return paymentResponse(st, p);
    });
  paymentAction('confirm', (st, p, body) => {
    if (p.status !== 'PENDING') fail(409, 'PAYMENT_INVALID_STATE', 'Only a pending payment can be confirmed.');
    if (body.method) { methodOk(st, body.method); p.method = body.method; }
    if (!p.method) fieldError('method', 'Choose how it was paid');
    if (body.reference) p.reference = String(body.reference).trim();
    confirmPayment(st, p, actor());
    return `Confirmed ${rupee(st, p.amount)} for ${p.description}`;
  });
  paymentAction('fail', (st, p, body) => {
    if (!body.reason?.trim()) fieldError('reason', 'A reason is required');
    if (p.status !== 'PENDING') fail(409, 'PAYMENT_INVALID_STATE', 'Only a pending payment can be marked as failed.');
    Object.assign(p, { status: 'FAILED', statusReason: body.reason.trim() });
    p.history.push({ type: 'FAILED', status: 'FAILED', amount: p.amount, method: p.method, reference: p.reference, reason: p.statusReason, actor: actor(), at: nowIso() });
    return `Marked ${rupee(st, p.amount)} for ${p.description} as failed`;
  });
  paymentAction('refund', (st, p, body) => {
    if (!body.reason?.trim()) fieldError('reason', 'A reason is required');
    if (p.status !== 'PAID') fail(409, 'PAYMENT_INVALID_STATE', 'Only a confirmed payment can be refunded.');
    Object.assign(p, { status: 'REFUNDED', statusReason: body.reason.trim() });
    p.history.push({ type: 'REFUNDED', status: 'REFUNDED', amount: p.amount, method: p.method, reference: p.reference, reason: p.statusReason, actor: actor(), at: nowIso() });
    return `Refunded ${rupee(st, p.amount)} for ${p.description}`;
  });
  on('POST', '/parking/payments/waivers', (_m, _q, body) => {
    const st = store();
    if (!body?.reason?.trim()) fieldError('reason', 'A reason is required');
    const t = target(st, body);
    if (t.outstanding <= 0) fail(409, 'PAYMENT_INVALID_STATE', 'Nothing is due for this.');
    const pending = st.payments.find((p) => p[t.key] === t.id && p.status === 'PENDING');
    const p = pending ?? newPayment(st, { purpose: t.key === 'sessionId' ? 'SESSION' : 'PERMIT', sessionId: t.key === 'sessionId' ? t.id : null, permitId: t.key === 'permitId' ? t.id : null,
      amount: t.outstanding, lines: t.lines, tax: t.tax, taxLabel: t.taxLabel,
      subtotal: t.outstanding - t.tax, vehicleNumber: t.vehicleNumber, description: t.description }, actor());
    Object.assign(p, { status: 'WAIVED', method: 'WAIVER', statusReason: body.reason.trim(), confirmedBy: actor(), paidAt: nowIso() });
    p.history.push({ type: 'WAIVED', status: 'WAIVED', amount: p.amount, method: 'WAIVER', reference: null, reason: p.statusReason, actor: actor(), at: nowIso() });
    if (p.permitId) { const permit = permitOf(st, p.permitId); if (permit?.status === 'PENDING_PAYMENT') { permit.status = 'ACTIVE'; for (const a of st.allocations) if (a.permitId === permit.id && a.status === 'PENDING') a.status = 'ACTIVE'; } }
    audit('PARKING_PAYMENT_WAIVED', 'PARKING_PAYMENT', p.id, `Waived ${rupee(st, p.amount)} for ${t.description}`);
    return paymentResponse(st, p);
  });
  on('GET', '/parking/receipts/{id}', (m) => {
    const st = store();
    const p = st.payments.find((x) => x.receiptId === m[1] || x.id === m[1]);
    const r = p && receiptResponse(st, p);
    if (!r) fail(404, 'PAYMENT_NOT_FOUND', 'This receipt does not exist.');
    return r;
  });

  // ---- reports
  const sumBy = (st: Store, pays: PaymentRec[], key: (p: PaymentRec) => string): AmountCount[] => {
    const map = new Map<string, { p: number; n: number }>();
    for (const p of pays) { const k = key(p); const e = map.get(k) ?? { p: 0, n: 0 }; e.p += p.amount; e.n++; map.set(k, e); }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, e]) => ({ key: k, amount: money(e.p, cur(st)), count: e.n }));
  };
  const collectedIn = (st: Store, fromMs: number, toMs: number) => st.payments.filter((p) => (p.status === 'PAID' || p.status === 'REFUNDED') && p.paidAt && ms(p.paidAt) >= fromMs && ms(p.paidAt) < toMs);
  const refundedIn = (st: Store, fromMs: number, toMs: number) => st.payments.filter((p) => p.status === 'REFUNDED' && p.history.some((h) => h.type === 'REFUNDED' && ms(h.at) >= fromMs && ms(h.at) < toMs));
  const net = (st: Store, fromMs: number, toMs: number) => collectedIn(st, fromMs, toMs).reduce((s, p) => s + p.amount, 0) - refundedIn(st, fromMs, toMs).reduce((s, p) => s + p.amount, 0);
  on('GET', '/parking/reports/overview', (): ParkingOverview => {
    const st = store();
    tick(st);
    const [t0, t1] = todayRange();
    const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
    const active = st.sessions.filter((s) => s.status === 'ACTIVE');
    const pending = st.payments.filter((p) => p.status === 'PENDING');
    return {
      generatedAt: nowIso(), slots: counts(st, st.slots), registeredVehicles: st.vehicles.filter((v) => v.active && v.status === 'APPROVED').length,
      pendingVehicles: st.vehicles.filter((v) => v.status === 'PENDING').length, vehiclesInside: active.length, activeAllocations: st.allocations.filter((a) => a.status === 'ACTIVE').length,
      activePermits: st.permits.filter((p) => p.status === 'ACTIVE').length, expiredPermits: st.permits.filter((p) => p.status === 'EXPIRED').length,
      pendingRequests: st.requests.filter((r) => r.status === 'PENDING').length, overstays: active.filter((s) => displayStatus(st, s) === 'OVERSTAY').length,
      todayEntries: st.sessions.filter((s) => ms(s.entryAt) >= t0 && ms(s.entryAt) < t1).length,
      todayExits: st.sessions.filter((s) => s.status === 'COMPLETED' && ms(s.exitAt) >= t0 && ms(s.exitAt) < t1).length,
      pendingPayments: pending.length, pendingAmount: money(pending.reduce((s, p) => s + p.amount, 0), cur(st)),
      revenueToday: money(net(st, t0, t1), cur(st)), revenueThisMonth: money(net(st, month.getTime(), t1), cur(st)),
    };
  });
  on('GET', '/parking/reports/occupancy', () => {
    const st = store();
    const areas = st.areas.slice().sort(byCode).map((a) => {
      const c = counts(st, st.slots.filter((s) => s.areaId === a.id));
      return { area: areaRef(a), code: a.code, usage: a.usage, active: a.status === 'ACTIVE', slots: c, occupancyPercent: c.inService ? Math.round((c.occupied / c.inService) * 1000) / 10 : 0 };
    });
    const usages = [...new Set(st.slots.map((s) => s.usage))].map((u) => ({ usage: u, slots: counts(st, st.slots.filter((s) => s.usage === u)) }));
    return { generatedAt: nowIso(), total: counts(st, st.slots), areas, usages };
  });
  const dateRange = (q: Q, defaultDays: number) => {
    const to = String(q.to || localDate(new Date()));
    const fromDefault = new Date(`${to}T00:00:00`); fromDefault.setDate(fromDefault.getDate() - (defaultDays - 1));
    const from = String(q.from || localDate(fromDefault));
    if (from > to) fieldError('from', 'The start must not be after the end');
    const toEnd = new Date(`${to}T00:00:00`); toEnd.setDate(toEnd.getDate() + 1);
    return { from, to, fromMs: new Date(`${from}T00:00:00`).getTime(), toMs: toEnd.getTime() };
  };
  on('GET', '/parking/reports/sessions', (_m, q) => {
    const st = store();
    const r = dateRange(q, 7);
    const xs = st.sessions.filter((s) => ms(s.entryAt) >= r.fromMs && ms(s.entryAt) < r.toMs && (!q.category || s.category === q.category) && (!q.status || s.status === q.status))
      .sort((a, b) => ms(b.entryAt) - ms(a.entryAt));
    const done = xs.filter((s) => s.status === 'COMPLETED' && s.exitAt);
    const byCategory: Record<string, number> = {};
    for (const s of xs) byCategory[s.category] = (byCategory[s.category] ?? 0) + 1;
    const overstayed = xs.filter((s) => s.validUntil && (s.exitAt ? ms(s.exitAt) : Date.now()) > ms(s.validUntil) + st.settings.freeGraceMinutes * MIN).length;
    return { from: r.from, to: r.to, totalSessions: xs.length, byCategory, paidSessions: xs.filter((s) => s.rate).length, overrideEntries: xs.filter((s) => s.emergencyOverride).length,
      overstays: overstayed, averageDurationMinutes: done.length ? Math.round(done.reduce((n, s) => n + (ms(s.exitAt) - ms(s.entryAt)) / MIN, 0) / done.length) : 0,
      sessions: pageOf(xs.map((s) => sessionResponse(st, s)), q) };
  });
  on('GET', '/parking/reports/revenue', (_m, q) => {
    const st = store();
    const r = dateRange(q, 30);
    const collected = collectedIn(st, r.fromMs, r.toMs);
    const refunded = refundedIn(st, r.fromMs, r.toMs);
    const waived = st.payments.filter((p) => p.status === 'WAIVED' && ms(p.paidAt ?? p.createdAt) >= r.fromMs && ms(p.paidAt ?? p.createdAt) < r.toMs);
    const pending = st.payments.filter((p) => p.status === 'PENDING');
    const sum = (xs: PaymentRec[]) => xs.reduce((s, p) => s + p.amount, 0);
    return { from: r.from, to: r.to, currency: cur(st), collected: money(sum(collected), cur(st)), collectedCount: collected.length, refunded: money(sum(refunded), cur(st)),
      waived: money(sum(waived), cur(st)), net: money(sum(collected) - sum(refunded), cur(st)), pendingAmount: money(sum(pending), cur(st)), pendingCount: pending.length,
      byMethod: sumBy(st, collected, (p) => p.method ?? 'UNKNOWN'), byPurpose: sumBy(st, collected, (p) => p.purpose),
      daily: sumBy(st, collected, (p) => localDate(new Date(p.paidAt!))), monthly: sumBy(st, collected, (p) => localDate(new Date(p.paidAt!)).slice(0, 7)) };
  });

  return {
    /** Flat list for /society/flats in societies other than Greenwood. */
    flatsFor: (societyId: string | null) => (societyId && societyId !== gw.society.id ? stores[societyId]?.flats ?? null : null),
  };
}
