// Data access for amenity administration. Keys come from queryKeys.amenities; every change re-reads the whole
// 'amenities' prefix (catalogue and bookings move together) through the app's useAction.
import { useQuery } from '@tanstack/react-query';
import { http } from './client';
import { useAction } from './hooks';
import { queryKeys } from './keys';
import { useScopedPaged } from './paged';
import type {
  Amenity, AmenityBooking, AmenityRequest, BookingStatus, RejectBookingRequest, Weekday,
} from './types/amenities';
import { useAuth } from '../auth/AuthContext';

const INVALIDATE = ['amenities'];

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled',
};
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  MON: 'Mon', TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri', SAT: 'Sat', SUN: 'Sun',
};

/** Every amenity, inactive ones included (the catalogue manages both). */
export function useAmenities() {
  const { societyId } = useAuth();
  return useQuery({
    queryKey: queryKeys.amenities.list(societyId),
    queryFn: () => http.get<Amenity[]>('/amenities', { includeInactive: true }),
  });
}

/** Booking requests, paged on the server. `status: ''` means every status. */
export function useBookings(filters: { status: BookingStatus | ''; amenityId: string }) {
  const { societyId } = useAuth();
  return useScopedPaged<AmenityBooking>(queryKeys.amenities.bookings(societyId), '/amenity-bookings',
    { status: filters.status || undefined, amenityId: filters.amenityId || undefined });
}

export const useSaveAmenity = () => useAction(
  ({ id, request }: { id: string | null; request: AmenityRequest }) => (id
    ? http.put<Amenity>(`/amenities/${id}`, request)
    : http.post<Amenity>('/amenities', request)),
  { invalidate: INVALIDATE, success: (a) => `${a.name} saved` },
);

export const useSetAmenityActive = () => useAction(
  ({ amenity, active }: { amenity: Amenity; active: boolean }) => http.patch<Amenity>(`/amenities/${amenity.id}/status`, { active }),
  { invalidate: INVALIDATE, success: (a) => `${a.name} ${a.active ? 'activated' : 'deactivated'}` },
);

/** Only for amenities that never had a booking; the server answers 409 otherwise. */
export const useDeleteAmenity = () => useAction(
  (amenity: Amenity) => http.del<void>(`/amenities/${amenity.id}`).then(() => amenity),
  { invalidate: INVALIDATE, success: (a) => `${a.name} deleted` },
);

export const useAddBlackout = () => useAction(
  ({ amenity, date, reason }: { amenity: Amenity; date: string; reason: string }) =>
    http.post<Amenity>(`/amenities/${amenity.id}/blackouts`, { date, reason }),
  { invalidate: INVALIDATE, success: (a) => `${a.name} blocked on the chosen date` },
);

export const useRemoveBlackout = () => useAction(
  ({ amenity, date }: { amenity: Amenity; date: string }) => http.del<Amenity>(`/amenities/${amenity.id}/blackouts/${date}`),
  { invalidate: INVALIDATE, success: (a) => `${a.name} unblocked` },
);

/** The server refuses (409 SLOT_TAKEN) when another approved booking holds the slot. */
export const useApproveBooking = () => useAction(
  (booking: AmenityBooking) => http.post<AmenityBooking>(`/amenity-bookings/${booking.id}/approve`),
  { invalidate: INVALIDATE, success: (b) => `${b.amenity.name} booked for ${b.flat.label}` },
);

export const useRejectBooking = () => useAction(
  ({ booking, reason }: { booking: AmenityBooking; reason: string }) => {
    const body: RejectBookingRequest = { reason };
    return http.post<AmenityBooking>(`/amenity-bookings/${booking.id}/reject`, body);
  },
  { invalidate: INVALIDATE, success: (b) => `Booking for ${b.flat.label} rejected` },
);
