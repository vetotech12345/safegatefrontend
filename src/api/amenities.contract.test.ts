// Contract test for the amenities API proposed in docs/contracts/amenities.md, run against the demo API
// (src/mock/amenitiesData.ts) through the real HTTP client. No other contract exists yet, so this pins the proposal.
import { beforeEach, describe, expect, it } from 'vitest';
import { http } from './client';
import { ApiError } from './errors';
import type { Money, Page } from './types';
import {
  BOOKING_STATUSES, WEEKDAYS, type Amenity, type AmenityBooking, type AmenityRequest, type Blackout,
} from './types/amenities';
import { arrayOf, flatRefRule, nullable, object, pageRule, shapeProblems } from '../test/contract';
import { signInAsAdmin } from '../test/render';

const moneyRule = object<Money>({ amount: 'string', currency: 'string' });
const amenityRule = object<Amenity>({
  id: 'string', name: 'string', description: nullable('string'), capacity: 'number', openTime: 'string', closeTime: 'string',
  slotMinutes: 'number', closedWeekdays: arrayOf(WEEKDAYS), advanceBookingDays: 'number', charge: moneyRule, active: 'boolean',
  blackouts: arrayOf(object<Blackout>({ date: 'string', reason: 'string' })), upcomingBookings: 'number', totalBookings: 'number',
  createdAt: 'instant', updatedAt: 'instant',
});
const bookingRule = object<AmenityBooking>({
  id: 'string', amenity: object<AmenityBooking['amenity']>({ id: 'string', name: 'string' }), flat: flatRefRule,
  bookedBy: object<AmenityBooking['bookedBy']>({ name: 'string', mobile: 'string' }), date: 'string', startTime: 'string', endTime: 'string',
  guests: 'number', purpose: nullable('string'), charge: moneyRule, status: BOOKING_STATUSES, requestedAt: 'instant',
  decidedAt: nullable('instant'), decidedBy: nullable('string'), rejectionReason: nullable('string'), conflictsWith: nullable('string'),
});

const valid: AmenityRequest = {
  name: 'Squash court', description: null, capacity: 2, openTime: '06:00', closeTime: '22:00', slotMinutes: 45,
  closedWeekdays: ['TUE'], advanceBookingDays: 7, chargeAmount: '150.50',
};
const amenities = () => http.get<Amenity[]>('/amenities', { includeInactive: true });
const byName = async (name: string) => {
  const a = (await amenities()).find((x) => x.name === name);
  if (!a) throw new Error(`No amenity ${name}`);
  return a;
};
const bookings = (q: Record<string, string> = {}) => http.get<Page<AmenityBooking>>('/amenity-bookings', { size: 100, ...q });
async function apiError(p: Promise<unknown>): Promise<ApiError> {
  try { await p; } catch (e) { if (e instanceof ApiError) return e; throw e; }
  throw new Error('Expected the request to fail');
}
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

describe('Amenities API contract (mock)', () => {
  beforeEach(signInAsAdmin);

  it('GET /amenities lists active amenities by name; includeInactive adds the rest', async () => {
    const all = await amenities();
    expect(shapeProblems(all, arrayOf(amenityRule))).toEqual([]);
    expect(all.map((a) => a.name)).toEqual(all.map((a) => a.name).sort());
    const active = await http.get<Amenity[]>('/amenities');
    expect(active.length).toBeLessThan(all.length);
    expect(active.every((a) => a.active)).toBe(true);
  });

  it('POST /amenities validates every field at once (400 with field errors), then creates', async () => {
    const e = await apiError(http.post('/amenities', {
      ...valid, name: 'C', capacity: 0, openTime: '22:00', closeTime: '06:00', slotMinutes: 20, advanceBookingDays: 0, chargeAmount: '-1',
    }));
    expect([e.status, e.code]).toEqual([400, 'VALIDATION_FAILED']);
    expect(Object.keys(e.fieldErrors).sort()).toEqual(['advanceBookingDays', 'capacity', 'chargeAmount', 'closeTime', 'name', 'slotMinutes']);
    expect((await apiError(http.post('/amenities', { ...valid, slotMinutes: 600, openTime: '09:00', closeTime: '12:00' }))).fieldErrors.slotMinutes)
      .toBe('A slot must fit within the opening hours');
    expect((await apiError(http.post('/amenities', { ...valid, closedWeekdays: [...WEEKDAYS] }))).fieldErrors.closedWeekdays).toBeTruthy();

    const created = await http.post<Amenity>('/amenities', valid);
    expect(shapeProblems(created, amenityRule)).toEqual([]);
    expect(created).toMatchObject({ name: 'Squash court', active: true, charge: { amount: '150.50', currency: 'INR' }, totalBookings: 0 });
    expect((await apiError(http.post('/amenities', { ...valid, name: 'squash COURT' }))).fieldErrors.name).toBe('Another amenity has this name');
  });

  it('PUT updates; PATCH …/status deactivates and reactivates', async () => {
    const hall = await byName('Clubhouse hall');
    const updated = await http.put<Amenity>(`/amenities/${hall.id}`, { ...valid, name: 'Clubhouse hall', capacity: 90, chargeAmount: '2500' });
    expect([updated.capacity, updated.charge.amount]).toEqual([90, '2500.00']);
    expect((await http.patch<Amenity>(`/amenities/${hall.id}/status`, { active: false })).active).toBe(false);
    expect((await http.patch<Amenity>(`/amenities/${hall.id}/status`, { active: true })).active).toBe(true);
  });

  it('DELETE refuses an amenity with bookings (409 AMENITY_HAS_BOOKINGS) and removes one without', async () => {
    const hall = await byName('Clubhouse hall');
    const e = await apiError(http.del(`/amenities/${hall.id}`));
    expect([e.status, e.code]).toEqual([409, 'AMENITY_HAS_BOOKINGS']);

    const theatre = await byName('Mini theatre');
    expect(theatre.totalBookings).toBe(0);
    await http.del(`/amenities/${theatre.id}`);
    expect((await amenities()).map((a) => a.name)).not.toContain('Mini theatre');
  });

  it('blackout dates: add, refuse past / duplicate / dates with approved bookings, remove', async () => {
    const hall = await byName('Clubhouse hall');
    const added = await http.post<Amenity>(`/amenities/${hall.id}/blackouts`, { date: inDays(20), reason: 'Painting' });
    expect(added.blackouts.map((b) => b.date)).toContain(inDays(20));
    expect((await apiError(http.post(`/amenities/${hall.id}/blackouts`, { date: inDays(-1), reason: 'Past' }))).fieldErrors.date).toBeTruthy();
    expect((await apiError(http.post(`/amenities/${hall.id}/blackouts`, { date: inDays(20), reason: 'Again' }))).code).toBe('BLACKOUT_EXISTS');
    expect((await apiError(http.post(`/amenities/${hall.id}/blackouts`, { date: inDays(3), reason: 'Booked day' }))).code).toBe('BLACKOUT_HAS_BOOKINGS');
    const removed = await http.del<Amenity>(`/amenities/${hall.id}/blackouts/${inDays(20)}`);
    expect(removed.blackouts.map((b) => b.date)).not.toContain(inDays(20));
  });

  it('GET /amenity-bookings pages bookings; PENDING soonest first and flags taken slots', async () => {
    const pending = await bookings({ status: 'PENDING' });
    expect(shapeProblems(pending, pageRule(bookingRule))).toEqual([]);
    expect(pending.content.every((b) => b.status === 'PENDING')).toBe(true);
    const keys = pending.content.map((b) => `${b.date} ${b.startTime}`);
    expect(keys).toEqual([...keys].sort());
    const conflicted = pending.content.find((b) => b.conflictsWith);
    expect(conflicted?.purpose).toBe('Kitty party');
  });

  it('approve guards against double-booking: 409 SLOT_TAKEN, and the twin request becomes conflicted', async () => {
    const pending = (await bookings({ status: 'PENDING' })).content;
    const kitty = pending.find((b) => b.purpose === 'Kitty party');
    const tennis = pending.filter((b) => b.amenity.name === 'Tennis court');
    if (!kitty || tennis.length !== 2) throw new Error('Unexpected seed');

    expect((await apiError(http.post(`/amenity-bookings/${kitty.id}/approve`))).code).toBe('SLOT_TAKEN');
    const approved = await http.post<AmenityBooking>(`/amenity-bookings/${tennis[0].id}/approve`);
    expect(shapeProblems(approved, bookingRule)).toEqual([]);
    expect([approved.status, approved.decidedBy, approved.conflictsWith]).toEqual(['APPROVED', 'Anita Desai', null]);
    const twin = (await bookings({ status: 'PENDING' })).content.find((b) => b.id === tennis[1].id);
    expect(twin?.conflictsWith).toBe(approved.id);
    expect((await apiError(http.post(`/amenity-bookings/${tennis[0].id}/approve`))).code).toBe('BOOKING_DECIDED');
  });

  it('reject requires a reason; approving on a deactivated amenity is 409 AMENITY_INACTIVE', async () => {
    const [first, second] = (await bookings({ status: 'PENDING' })).content.filter((b) => !b.conflictsWith);
    expect((await apiError(http.post(`/amenity-bookings/${first.id}/reject`, { reason: '' }))).fieldErrors.reason).toBeTruthy();
    const rejected = await http.post<AmenityBooking>(`/amenity-bookings/${first.id}/reject`, { reason: 'Clashes with the AGM' });
    expect([rejected.status, rejected.rejectionReason]).toEqual(['REJECTED', 'Clashes with the AGM']);

    await http.patch(`/amenities/${second.amenity.id}/status`, { active: false });
    expect((await apiError(http.post(`/amenity-bookings/${second.id}/approve`))).code).toBe('AMENITY_INACTIVE');
  });
});
