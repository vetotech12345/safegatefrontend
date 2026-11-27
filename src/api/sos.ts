// Data access for the SOS monitor. Every call goes through these hooks; keys come from queryKeys.sos.
import { useQuery } from '@tanstack/react-query';
import { http } from './client';
import { queryKeys } from './keys';
import { useOptimisticMutation } from './optimistic';
import type { CurrentUser, Page } from './types';
import type { AlertCategory, AlertPerson, AlertStatus, EmergencyAlert, ResolveAlertRequest } from './types/sos';
import { useAuth } from '../auth/AuthContext';

/** Poll interval for open alerts (the contract's guard dashboard polls `?active=true` every 10 s). */
export const SOS_REFRESH_MS = 10_000;
/** Open alerts are few; one page of the contract's maximum size covers them. */
export const SOS_PAGE_SIZE = 100;

export const ALERT_CATEGORY_LABELS: Record<AlertCategory, string> = {
  MEDICAL: 'Medical', FIRE: 'Fire', SECURITY: 'Security', LIFT_STUCK: 'Stuck in lift', ANIMAL: 'Animal', OTHER: 'Other',
};
export const ALERT_STATUS_LABELS: Record<AlertStatus, string> = {
  RAISED: 'Raised', ACKNOWLEDGED: 'Acknowledged', RESPONDING: 'Responding', RESOLVED: 'Resolved', CANCELLED: 'Cancelled',
};

/**
 * Open alerts, refreshed every 10 s. Polling stops while the tab is hidden (refetchIntervalInBackground: false) and
 * the app's refetchOnWindowFocus catches up when it is shown again.
 */
export function useActiveAlerts() {
  const { societyId } = useAuth();
  return useQuery({
    queryKey: queryKeys.sos.active(societyId),
    queryFn: () => http.get<Page<EmergencyAlert>>('/emergency-alerts', { active: true, size: SOS_PAGE_SIZE }),
    refetchInterval: SOS_REFRESH_MS,
    refetchIntervalInBackground: false,
  });
}

// ---------------------------------------------------------------- optimistic helpers
const replaceRow = (page: Page<EmergencyAlert>, id: string, change: (a: EmergencyAlert) => EmergencyAlert): Page<EmergencyAlert> =>
  ({ ...page, content: page.content.map((a) => (a.id === id ? change(a) : a)) });

function removeRow(page: Page<EmergencyAlert>, id: string): Page<EmergencyAlert> {
  const content = page.content.filter((a) => a.id !== id);
  const removed = page.content.length - content.length;
  return { ...page, content, numberOfElements: content.length, totalElements: page.totalElements - removed, empty: content.length === 0 };
}

const actorOf = (user: CurrentUser | null): AlertPerson => ({ name: user?.name ?? user?.mobile ?? 'Society office', mobile: user?.mobile ?? '' });

/** Records the signed-in admin as the responder. Only a RAISED alert can be acknowledged (else 409, rolled back). */
export function useAcknowledgeAlert() {
  const { societyId, user } = useAuth();
  return useOptimisticMutation<Page<EmergencyAlert>, { alert: EmergencyAlert }, EmergencyAlert>({
    queryKey: queryKeys.sos.active(societyId),
    send: ({ alert }) => http.post<EmergencyAlert>(`/emergency-alerts/${alert.id}/acknowledge`),
    update: (page, { alert }) => replaceRow(page, alert.id, (a) => ({
      ...a, status: 'ACKNOWLEDGED', acknowledgedBy: actorOf(user), acknowledgedAt: new Date().toISOString(),
    })),
    success: (a) => `SOS from ${a.flat.label} acknowledged`,
    invalidate: [queryKeys.sos.all(societyId)],
  });
}

/** Closes an open alert with a resolution note; it leaves the open list straight away. */
export function useResolveAlert() {
  const { societyId } = useAuth();
  return useOptimisticMutation<Page<EmergencyAlert>, { alert: EmergencyAlert; note: string }, EmergencyAlert>({
    queryKey: queryKeys.sos.active(societyId),
    send: ({ alert, note }) => {
      const body: ResolveAlertRequest = { note };
      return http.post<EmergencyAlert>(`/emergency-alerts/${alert.id}/resolve`, body);
    },
    update: (page, { alert }) => removeRow(page, alert.id),
    success: (a) => `SOS from ${a.flat.label} resolved`,
    invalidate: [queryKeys.sos.all(societyId)],
  });
}
