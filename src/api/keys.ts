// Query-key factory for features added after the parking module. Keys are society-scoped like the parking ones
// (see parkingApi.ts) so a society switch never shows another society's rows. Invalidate with the `all` key; the
// optional last part of a key turns it into a prefix that matches every variant.
import type { EventScope, PollScope } from './types/community';
import type { PassScope } from './types/passes';

type SocietyId = string | null;

export const queryKeys = {
  sos: {
    all: (societyId: SocietyId) => ['sos', societyId] as const,
    active: (societyId: SocietyId) => ['sos', societyId, 'active'] as const,
  },
  community: {
    all: (societyId: SocietyId) => ['community', societyId] as const,
    polls: (societyId: SocietyId, scope?: PollScope) => ['community', societyId, 'polls', ...(scope ? [scope] : [])] as const,
    events: (societyId: SocietyId, scope?: EventScope) => ['community', societyId, 'events', ...(scope ? [scope] : [])] as const,
  },
  amenities: {
    all: (societyId: SocietyId) => ['amenities', societyId] as const,
    list: (societyId: SocietyId) => ['amenities', societyId, 'list'] as const,
    bookings: (societyId: SocietyId) => ['amenities', societyId, 'bookings'] as const,
  },
  billing: {
    all: (societyId: SocietyId) => ['billing', societyId] as const,
    config: (societyId: SocietyId) => ['billing', societyId, 'config'] as const,
    preview: (societyId: SocietyId, month: string) => ['billing', societyId, 'preview', month] as const,
    bills: (societyId: SocietyId) => ['billing', societyId, 'bills'] as const,
    defaulters: (societyId: SocietyId) => ['billing', societyId, 'defaulters'] as const,
  },
  passes: {
    all: (societyId: SocietyId) => ['passes', societyId] as const,
    gate: (societyId: SocietyId, scope?: PassScope) => ['passes', societyId, 'gate', ...(scope ? [scope] : [])] as const,
    kid: (societyId: SocietyId, scope?: PassScope) => ['passes', societyId, 'kid', ...(scope ? [scope] : [])] as const,
  },
};
