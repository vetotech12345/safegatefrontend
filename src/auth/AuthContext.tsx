import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, setSessionExpiredHandler, societyContext, tokens } from '../api/client';
import type { CurrentUser, Membership, OtpRequestResponse, TokenResponse } from '../api/types';

const ADMIN_ROLES = ['SOCIETY_ADMIN', 'SUPER_ADMIN'];

interface AuthState {
  user: CurrentUser | null;
  loading: boolean;
  societies: Membership[];
  societyId: string | null;
  setSocietyId: (id: string) => void;
  requestOtp: (mobile: string) => Promise<OtpRequestResponse>;
  verifyOtp: (mobile: string, otp: string, requestId: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function isAdmin(user: CurrentUser) {
  return user.roles.some((r) => ADMIN_ROLES.includes(r));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(!!tokens.access);
  const [societyId, setSocietyIdState] = useState<string | null>(societyContext.id);

  const adopt = useCallback((u: CurrentUser) => {
    const ids = u.memberships.map((m) => m.societyId);
    const chosen = societyContext.id && ids.includes(societyContext.id) ? societyContext.id : u.activeSocietyId ?? ids[0] ?? null;
    societyContext.set(chosen);
    setSocietyIdState(chosen);
    setUser(u);
  }, []);

  const signOutLocally = useCallback(() => {
    tokens.clear();
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setSessionExpiredHandler(signOutLocally);
    if (!tokens.access) return;
    api<CurrentUser>('GET', '/users/me')
      .then((u) => (isAdmin(u) ? adopt(u) : signOutLocally()))
      .catch(signOutLocally)
      .finally(() => setLoading(false));
  }, [adopt, signOutLocally]);

  const value = useMemo<AuthState>(() => ({
    user,
    loading,
    societies: user?.memberships.filter((m) => ADMIN_ROLES.includes(m.role)) ?? [],
    societyId,
    setSocietyId(id) {
      societyContext.set(id);
      setSocietyIdState(id);
      queryClient.invalidateQueries();
    },
    requestOtp: (mobile) => api('POST', '/auth/request-otp', { body: { mobile, countryCode: '+91' }, auth: false }),
    async verifyOtp(mobile, otp, requestId) {
      const res = await api<TokenResponse>('POST', '/auth/verify-otp', { body: { mobile, otp, requestId }, auth: false });
      if (!isAdmin(res.user)) {
        await api('POST', '/auth/logout', { body: { refreshToken: res.refreshToken }, auth: false }).catch(() => {});
        throw new Error('This dashboard is for society administrators. Residents and guards use the SafeGate mobile app.');
      }
      tokens.save(res);
      adopt(res.user);
    },
    async logout() {
      const refreshToken = tokens.refresh;
      if (refreshToken) await api('POST', '/auth/logout', { body: { refreshToken }, auth: false }).catch(() => {});
      signOutLocally();
    },
  }), [user, loading, societyId, adopt, signOutLocally, queryClient]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
