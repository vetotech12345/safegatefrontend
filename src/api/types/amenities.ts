// Amenities and their bookings. There is no backend or Flutter contract for these yet: this file and
// docs/contracts/amenities.md are the proposal, and src/mock/amenitiesData.ts implements it.
import type { FlatRef, Money, UUID } from '../types';

export const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface Blackout { date: string; reason: string }

export interface Amenity {
  id: UUID;
  name: string;
  description: string | null;
  /** Most people one booking may bring. */
  capacity: number;
  /** Local "HH:mm". Slots run from openTime in steps of slotMinutes while they end by closeTime. */
  openTime: string;
  closeTime: string;
  slotMinutes: number;
  /** Days on which the amenity cannot be booked. */
  closedWeekdays: Weekday[];
  /** How many days ahead residents may book. */
  advanceBookingDays: number;
  /** Charge per slot; "0.00" means free. */
  charge: Money;
  active: boolean;
  blackouts: Blackout[];
  /** Approved bookings from today on. */
  upcomingBookings: number;
  /** Every booking ever made; an amenity with any can be deactivated but never deleted. */
  totalBookings: number;
  createdAt: string;
  updatedAt: string;
}

/** POST /amenities, PUT /amenities/{id}. The currency is the society's. */
export interface AmenityRequest {
  name: string;
  description: string | null;
  capacity: number;
  openTime: string;
  closeTime: string;
  slotMinutes: number;
  closedWeekdays: Weekday[];
  advanceBookingDays: number;
  /** Decimal string, e.g. "500.00". */
  chargeAmount: string;
}

export const BOOKING_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export interface AmenityBooking {
  id: UUID;
  amenity: { id: UUID; name: string };
  flat: FlatRef;
  bookedBy: { name: string; mobile: string };
  /** Local date and "HH:mm" slot. */
  date: string;
  startTime: string;
  endTime: string;
  guests: number;
  purpose: string | null;
  charge: Money;
  status: BookingStatus;
  requestedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  rejectionReason: string | null;
  /** For a PENDING request: the approved booking already holding this slot, if any (approving it would be refused). */
  conflictsWith: UUID | null;
}

export interface RejectBookingRequest { reason: string }
export const REASON_MAX = 200;
