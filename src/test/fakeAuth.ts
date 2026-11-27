// Stand-in for src/auth/AuthContext in page tests that need a signed-in user with a particular role:
//   vi.mock('../auth/AuthContext', () => import('../test/fakeAuth'));
// then call signInAs(...) in the test. Tests share this module with the page under test.
import type { useAuth as realUseAuth } from '../auth/AuthContext';
import type { CurrentUser, Role } from '../api/types';

type AuthState = ReturnType<typeof realUseAuth>;

export const SOCIETY_ID = 'f45efde6-558c-4cc0-89be-b8fa1370d453';

export function userWithRole(role: Role, name = 'Anita Desai', mobile = '9876500100'): CurrentUser {
  return {
    id: `user-${role}`, name, mobile, countryCode: '+91', email: null, role, roles: [role], status: 'ACTIVE',
    activeSocietyId: SOCIETY_ID, memberships: [{ societyId: SOCIETY_ID, societyName: 'Greenwood Residency', role, status: 'ACTIVE' }],
  };
}

let current: CurrentUser | null = userWithRole('SOCIETY_ADMIN');

export function signInAs(user: CurrentUser | null) {
  current = user;
  // The real client reads the token from storage; the mock API accepts `mock.<mobile>`.
  if (user) localStorage.setItem('safegate.accessToken', `mock.${user.mobile}`);
}

export function useAuth(): AuthState {
  return {
    user: current,
    loading: false,
    societies: current?.memberships ?? [],
    societyId: current ? SOCIETY_ID : null,
    setSocietyId: () => {},
    requestOtp: async () => ({ requestId: 'test', resendAfterSeconds: 30, expiresInSeconds: 300 }),
    verifyOtp: async () => {},
    logout: async () => {},
  };
}

export const isAdmin = (user: CurrentUser) => user.roles.includes('SOCIETY_ADMIN') || user.roles.includes('SUPER_ADMIN');
