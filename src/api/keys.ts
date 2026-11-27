// Query-key factory for features added after the parking module. Keys are society-scoped like the parking ones
// (see parkingApi.ts) so a society switch never shows another society's rows. Invalidate with the `all` key.
type SocietyId = string | null;

export const queryKeys = {
  sos: {
    all: (societyId: SocietyId) => ['sos', societyId] as const,
    active: (societyId: SocietyId) => ['sos', societyId, 'active'] as const,
  },
};
