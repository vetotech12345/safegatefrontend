import type { ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { can, type Capability } from '../utils/permissions';
import { EmptyState } from './ui';

/** Route guard: renders children only when the signed-in user has `capability`. */
export function RequireCapability({ capability, children }: { capability: Capability; children: ReactNode }) {
  const { user } = useAuth();
  if (!can(user, capability)) {
    return <EmptyState icon="shield" title="You don't have access to this page">Ask your society admin if you need it.</EmptyState>;
  }
  return <>{children}</>;
}
