// In-browser amenities API (VITE_USE_MOCK=true). No backend or Flutter contract exists yet, so this module and
// docs/contracts/amenities.md ARE the proposal; src/api/amenities.contract.test.ts pins it down.
// Not society-aware (like the other non-parking demo modules).
import type { FlatRef, Money, Page } from '../api/types';
import {
  REASON_MAX, WEEKDAYS, type Amenity, type AmenityBooking, type AmenityRequest, type Blackout, type BookingStatus, type Weekday,
} from '../api/types/amenities';
import { slotsFor, toMinutes } from '../utils/slots';

type Q = Record<string, string | number | boolean | null | undefined>;
type FieldError = { field: string; message: string };
type Handler = (m: RegExpMatchArray, q: Q, body: unknown) => unknown;

export interface AmenitiesMockContext {
  on: (method: string, pattern: string, handler: Handler) => void;
  fail: (status: number, code: string, message: string, errors?: FieldError[]) => never;
  paginate: <T>(items: T[], q: Q) => Page<T>;
  uuid: () => string;
  actor: () => string;
  log: (action: string, entityType: string, entityId: string | null, summary: string) => void;
  residents: { name: string; mobile: string; flat: FlatRef }[];
}

interface AmenityRec extends Omit<AmenityRequest, 'chargeAmount'> {
  id: string; chargePaise: number; active: boolean; blackouts: Blackout[]; createdAt: string; updatedAt: string;
}
type BookingRec = Omit<AmenityBooking, 'amenity' | 'conflictsWith'> & { amenityId: string };

const CURRENCY = 'INR';
const DECIMAL = /^\d{1,6}(\.\d{1,2})?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const money = (paise: number): Money => ({ amount: (paise / 100).toFixed(2), currency: CURRENCY });
const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayFromToday = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return localDate(d); };
const field = (body: unknown, name: string): unknown => (typeof body === 'object' && body !== null ? Reflect.get(body, name) : undefined);
const text = (body: unknown, name: string) => { const v = field(body, name); return typeof v === 'string' ? v.trim() : ''; };
const int = (body: unknown, name: string) => { const v = field(body, name); return typeof v === 'number' && Number.isInteger(v) ? v : NaN; };
const isWeekday = (v: unknown): v is Weekday => typeof v === 'string' && WEEKDAYS.some((d) => d === v);

export function registerAmenitiesMocks(ctx: AmenitiesMockContext) {
  const { on, fail, uuid } = ctx;
  const invalid = (errors: FieldError[]) => fail(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', errors);
  const nowIso = () => new Date().toISOString();

  // ---------------------------------------------------------------- validation (the contract's rules)
  function parseAmenity(body: unknown, others: AmenityRec[]): Omit<AmenityRec, 'id' | 'active' | 'blackouts' | 'createdAt' | 'updatedAt'> {
    const errors: FieldError[] = [];
    const name = text(body, 'name');
    if (name.length < 2 || name.length > 60) errors.push({ field: 'name', message: 'Use 2–60 characters' });
    else if (others.some((a) => a.name.toLowerCase() === name.toLowerCase())) errors.push({ field: 'name', message: 'Another amenity has this name' });
    const description = text(body, 'description') || null;
    if (description && description.length > 300) errors.push({ field: 'description', message: 'Use at most 300 characters' });
    const capacity = int(body, 'capacity');
    if (!(capacity >= 1 && capacity <= 500)) errors.push({ field: 'capacity', message: 'Enter a whole number from 1 to 500' });
    const openTime = text(body, 'openTime');
    const closeTime = text(body, 'closeTime');
    const open = toMinutes(openTime);
    const close = toMinutes(closeTime);
    if (Number.isNaN(open)) errors.push({ field: 'openTime', message: 'Enter a time as HH:mm' });
    if (Number.isNaN(close)) errors.push({ field: 'closeTime', message: 'Enter a time as HH:mm' });
    else if (!Number.isNaN(open) && close <= open) errors.push({ field: 'closeTime', message: 'Must be after the opening time' });
    const slotMinutes = int(body, 'slotMinutes');
    if (!(slotMinutes >= 15 && slotMinutes <= 720 && slotMinutes % 15 === 0)) errors.push({ field: 'slotMinutes', message: 'Use 15 to 720 minutes, in steps of 15' });
    else if (close > open && slotMinutes > close - open) errors.push({ field: 'slotMinutes', message: 'A slot must fit within the opening hours' });
    const rawDays = field(body, 'closedWeekdays');
    const closedWeekdays = Array.isArray(rawDays) ? rawDays.filter(isWeekday) : [];
    if (!Array.isArray(rawDays) || closedWeekdays.length !== rawDays.length) errors.push({ field: 'closedWeekdays', message: 'Use MON … SUN' });
    else if (new Set(closedWeekdays).size === 7) errors.push({ field: 'closedWeekdays', message: 'Leave at least one day open' });
    const advanceBookingDays = int(body, 'advanceBookingDays');
    if (!(advanceBookingDays >= 1 && advanceBookingDays <= 180)) errors.push({ field: 'advanceBookingDays', message: 'Enter 1 to 180 days' });
    const chargeAmount = text(body, 'chargeAmount');
    const chargePaise = DECIMAL.test(chargeAmount) ? Math.round(Number(chargeAmount) * 100) : NaN;
    if (!(chargePaise >= 0 && chargePaise <= 10_000_000)) errors.push({ field: 'chargeAmount', message: 'Enter an amount from 0 to 100000, up to 2 decimals' });
    if (errors.length) invalid(errors);
    return { name, description, capacity, openTime, closeTime, slotMinutes, closedWeekdays: [...new Set(closedWeekdays)], advanceBookingDays, chargePaise };
  }

  // ---------------------------------------------------------------- seed
  const amenity = (name: string, description: string, capacity: number, openTime: string, closeTime: string, slotMinutes: number,
    advanceBookingDays: number, rupees: number, active = true, closedWeekdays: Weekday[] = []): AmenityRec => ({
    id: uuid(), name, description, capacity, openTime, closeTime, slotMinutes, closedWeekdays, advanceBookingDays, chargePaise: rupees * 100,
    active, blackouts: [], createdAt: '2026-02-01T06:00:00Z', updatedAt: '2026-02-01T06:00:00Z',
  });
  const hall = amenity('Clubhouse hall', 'Air-conditioned hall with kitchenette', 80, '09:00', '21:00', 240, 30, 2000);
  const tennis = amenity('Tennis court', 'Synthetic court with floodlights', 4, '06:00', '21:00', 60, 7, 200, true, ['MON']);
  const lawn = amenity('Party lawn', 'Open lawn next to the pool', 150, '10:00', '22:00', 360, 60, 5000);
  const theatre = amenity('Mini theatre', '20 recliners and a projector', 20, '10:00', '22:00', 180, 14, 500, false);
  hall.blackouts.push({ date: dayFromToday(10), reason: 'Annual maintenance' });
  const amenities: AmenityRec[] = [hall, tennis, lawn, theatre];

  const r = (i: number) => ctx.residents[i % ctx.residents.length];
  const booking = (a: AmenityRec, who: number, day: number, start: string, guests: number, purpose: string | null, status: BookingStatus,
    rejectionReason: string | null = null): BookingRec => {
    const slot = slotsFor(a.openTime, a.closeTime, a.slotMinutes).find((s) => s.start === start);
    const decided = status === 'APPROVED' || status === 'REJECTED';
    return {
      id: uuid(), amenityId: a.id, flat: r(who).flat, bookedBy: { name: r(who).name, mobile: r(who).mobile }, date: dayFromToday(day),
      startTime: start, endTime: slot?.end ?? start, guests, purpose, charge: money(a.chargePaise), status,
      requestedAt: new Date(Date.now() - (3 - Math.min(day, 2)) * 86_400_000).toISOString(),
      decidedAt: decided ? new Date(Date.now() - 86_400_000).toISOString() : null, decidedBy: decided ? 'Anita Desai' : null, rejectionReason,
    };
  };
  const bookings: BookingRec[] = [
    booking(hall, 0, 3, '17:00', 40, 'Birthday party', 'APPROVED'),
    booking(hall, 1, 3, '17:00', 25, 'Kitty party', 'PENDING'),
    booking(tennis, 2, 1, '07:00', 4, null, 'PENDING'),
    booking(tennis, 3, 1, '07:00', 2, null, 'PENDING'),
    booking(lawn, 0, 12, '16:00', 120, 'Anniversary dinner', 'PENDING'),
    booking(hall, 3, 5, '09:00', 30, 'Yoga workshop', 'PENDING'),
    booking(tennis, 1, 2, '18:00', 2, null, 'APPROVED'),
    booking(lawn, 2, -5, '16:00', 90, 'Housewarming', 'APPROVED'),
    booking(hall, 1, -8, '13:00', 20, 'Book club', 'REJECTED', 'Hall already reserved for the society AGM'),
    booking(tennis, 3, -3, '06:00', 2, null, 'CANCELLED'),
  ];

  // ---------------------------------------------------------------- responses
  const holder = (b: BookingRec) => bookings.find((o) => o.id !== b.id && o.status === 'APPROVED' && o.amenityId === b.amenityId
    && o.date === b.date && o.startTime === b.startTime);
  const toAmenity = (a: AmenityRec): Amenity => {
    const { chargePaise, ...rest } = a;
    const mine = bookings.filter((b) => b.amenityId === a.id);
    return {
      ...rest, charge: money(chargePaise), blackouts: [...a.blackouts].sort((x, y) => x.date.localeCompare(y.date)),
      upcomingBookings: mine.filter((b) => b.status === 'APPROVED' && b.date >= dayFromToday(0)).length, totalBookings: mine.length,
    };
  };
  const toBooking = (b: BookingRec): AmenityBooking => {
    const { amenityId, ...rest } = b;
    const a = amenities.find((x) => x.id === amenityId);
    return { ...rest, amenity: { id: amenityId, name: a?.name ?? 'Amenity' }, conflictsWith: b.status === 'PENDING' ? holder(b)?.id ?? null : null };
  };
  const findAmenity = (id: string) => amenities.find((a) => a.id === id) ?? fail(404, 'NOT_FOUND', 'Amenity not found.');
  const findBooking = (id: string) => bookings.find((b) => b.id === id) ?? fail(404, 'NOT_FOUND', 'Booking not found.');
  const touch = (a: AmenityRec) => { a.updatedAt = nowIso(); };

  // ---------------------------------------------------------------- amenities
  on('GET', '/amenities', (_m, q) => amenities
    .filter((a) => a.active || q.includeInactive === true || q.includeInactive === 'true')
    .sort((a, b) => a.name.localeCompare(b.name)).map(toAmenity));
  on('GET', '/amenities/{id}', (m) => toAmenity(findAmenity(m[1])));
  on('POST', '/amenities', (_m, _q, body) => {
    const a: AmenityRec = { ...parseAmenity(body, amenities), id: uuid(), active: true, blackouts: [], createdAt: nowIso(), updatedAt: nowIso() };
    amenities.push(a);
    ctx.log('AMENITY_CREATED', 'AMENITY', a.id, `Added the amenity ${a.name}`);
    return toAmenity(a);
  });
  on('PUT', '/amenities/{id}', (m, _q, body) => {
    const a = findAmenity(m[1]);
    Object.assign(a, parseAmenity(body, amenities.filter((o) => o.id !== a.id)));
    touch(a);
    ctx.log('AMENITY_UPDATED', 'AMENITY', a.id, `Updated the amenity ${a.name}`);
    return toAmenity(a);
  });
  on('PATCH', '/amenities/{id}/status', (m, _q, body) => {
    const a = findAmenity(m[1]);
    const active = field(body, 'active');
    if (typeof active !== 'boolean') invalid([{ field: 'active', message: 'Send true or false' }]);
    a.active = active === true;
    touch(a);
    ctx.log(a.active ? 'AMENITY_ACTIVATED' : 'AMENITY_DEACTIVATED', 'AMENITY', a.id, `${a.active ? 'Activated' : 'Deactivated'} the amenity ${a.name}`);
    return toAmenity(a);
  });
  on('DELETE', '/amenities/{id}', (m) => {
    const a = findAmenity(m[1]);
    const count = bookings.filter((b) => b.amenityId === a.id).length;
    if (count) fail(409, 'AMENITY_HAS_BOOKINGS', `${a.name} has ${count} booking${count === 1 ? '' : 's'}. Deactivate it instead; bookings history is kept.`);
    amenities.splice(amenities.indexOf(a), 1);
    ctx.log('AMENITY_DELETED', 'AMENITY', a.id, `Deleted the amenity ${a.name}`);
    return undefined;
  });

  // ---------------------------------------------------------------- blackout dates
  on('POST', '/amenities/{id}/blackouts', (m, _q, body) => {
    const a = findAmenity(m[1]);
    const date = text(body, 'date');
    const reason = text(body, 'reason');
    const errors: FieldError[] = [];
    if (!DATE.test(date)) errors.push({ field: 'date', message: 'Pick a date' });
    else if (date < dayFromToday(0)) errors.push({ field: 'date', message: 'Pick today or a later date' });
    if (reason.length < 2 || reason.length > 100) errors.push({ field: 'reason', message: 'Use 2–100 characters' });
    if (errors.length) invalid(errors);
    if (a.blackouts.some((b) => b.date === date)) fail(409, 'BLACKOUT_EXISTS', 'This date is already blocked.');
    const booked = bookings.filter((b) => b.amenityId === a.id && b.date === date && b.status === 'APPROVED').length;
    if (booked) fail(409, 'BLACKOUT_HAS_BOOKINGS', `${booked} approved booking${booked === 1 ? ' is' : 's are'} on this date. Reject or move them first.`);
    a.blackouts.push({ date, reason });
    touch(a);
    ctx.log('AMENITY_BLACKOUT_ADDED', 'AMENITY', a.id, `Blocked ${a.name} on ${date}`);
    return toAmenity(a);
  });
  on('DELETE', '/amenities/{id}/blackouts/{id}', (m) => {
    const a = findAmenity(m[1]);
    const i = a.blackouts.findIndex((b) => b.date === m[2]);
    if (i < 0) fail(404, 'NOT_FOUND', 'This date is not blocked.');
    a.blackouts.splice(i, 1);
    touch(a);
    ctx.log('AMENITY_BLACKOUT_REMOVED', 'AMENITY', a.id, `Unblocked ${a.name} on ${m[2]}`);
    return toAmenity(a);
  });

  // ---------------------------------------------------------------- bookings
  on('GET', '/amenity-bookings', (_m, q) => {
    const rows = bookings.filter((b) => (!q.status || b.status === q.status) && (!q.amenityId || b.amenityId === q.amenityId));
    const key = (b: BookingRec) => `${b.date} ${b.startTime}`;
    rows.sort(q.status === 'PENDING' ? (a, b) => key(a).localeCompare(key(b)) : (a, b) => key(b).localeCompare(key(a)));
    return ctx.paginate(rows.map(toBooking), q);
  });
  on('POST', '/amenity-bookings/{id}/approve', (m) => {
    const b = findBooking(m[1]);
    const a = findAmenity(b.amenityId);
    if (b.status !== 'PENDING') fail(409, 'BOOKING_DECIDED', `This booking is already ${b.status.toLowerCase()}.`);
    if (!a.active) fail(409, 'AMENITY_INACTIVE', `${a.name} is deactivated. Activate it before approving bookings.`);
    if (a.blackouts.some((x) => x.date === b.date)) fail(409, 'BLACKOUT_DATE', `${a.name} is blocked on ${b.date}.`);
    const taken = holder(b);
    if (taken) fail(409, 'SLOT_TAKEN', `This slot is already booked by ${taken.flat.label} (${taken.date}, ${taken.startTime}–${taken.endTime}).`);
    Object.assign(b, { status: 'APPROVED', decidedAt: nowIso(), decidedBy: ctx.actor() });
    ctx.log('AMENITY_BOOKING_APPROVED', 'AMENITY_BOOKING', b.id, `Approved ${a.name} for ${b.flat.label} on ${b.date} ${b.startTime}`);
    return toBooking(b);
  });
  on('POST', '/amenity-bookings/{id}/reject', (m, _q, body) => {
    const b = findBooking(m[1]);
    const reason = text(body, 'reason');
    if (!reason || reason.length > REASON_MAX) invalid([{ field: 'reason', message: `Tell the resident why (up to ${REASON_MAX} characters)` }]);
    if (b.status !== 'PENDING') fail(409, 'BOOKING_DECIDED', `This booking is already ${b.status.toLowerCase()}.`);
    Object.assign(b, { status: 'REJECTED', decidedAt: nowIso(), decidedBy: ctx.actor(), rejectionReason: reason });
    ctx.log('AMENITY_BOOKING_REJECTED', 'AMENITY_BOOKING', b.id, `Rejected a booking for ${b.flat.label} on ${b.date}`);
    return toBooking(b);
  });
}
