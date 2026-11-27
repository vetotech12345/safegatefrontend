// What each signed-in role may do in the dashboard. Pages and actions ask `can(user, capability)`; nothing else
// compares role strings. The backend still decides: a 403 from the API is shown as-is.
//
// `/users/me` does not return fine-grained permissions yet (docs/PARKING_MISSING_BACKEND_APIS.md, M12), so this maps
// roles to capabilities. When it does, replace ROLE_CAPABILITIES with the server's list.
import type { CurrentUser, Role } from '../api/types';

export const CAPABILITIES = [
  'sos.view',
  'sos.acknowledge',
  'sos.resolve',
  'community.view',
  'community.closePoll',
  'community.cancelEvent',
  'passes.view',
  'passes.export',
  'amenities.view',
  'amenities.manage',
  'amenities.decide',
  'billing.view',
  'billing.configure',
  'billing.generate',
  'billing.collect',
  'billing.export',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

const ALL: readonly Capability[] = CAPABILITIES;

const ROLE_CAPABILITIES: Record<Role, readonly Capability[]> = {
  SOCIETY_ADMIN: ALL,
  SUPER_ADMIN: ALL,
  // Residents and guards use the mobile app and cannot sign in here (AuthContext). Listed so the map is complete.
  RESIDENT: [],
  GUARD: [],
};

export function can(user: Pick<CurrentUser, 'roles'> | null | undefined, capability: Capability): boolean {
  return !!user && user.roles.some((r) => ROLE_CAPABILITIES[r].includes(capability));
}
