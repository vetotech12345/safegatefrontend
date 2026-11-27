// Data access for the SOS monitor. Every call goes through these hooks; keys come from queryKeys.sos.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from './client';
import { queryKeys } from './keys';
import type { CurrentUser, Page } from './types';
import type { AlertCategory, AlertPerson, AlertStatus, EmergencyAlert, ResolveAlertRequest } from './types/sos';
import { useAuth } from '../auth/AuthContext';
import { useToast } from '../components/ui';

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

interface Rollback { previous: Page<EmergencyAlert> | undefined }

/**
 * Mutation on one open alert: applies `optimistic` to the cached list at once, restores the previous list if the
 * server refuses (e.g. 409 when a guard already acknowledged it), and always re-reads the list afterwards.
 */
function useAlertMutation<V extends { alert: EmergencyAlert }>(opts: {
  send: (v: V) => Promise<EmergencyAlert>;
  optimistic: (page: Page<EmergencyAlert>, v: V, actor: AlertPerson) => Page<EmergencyAlert>;
  success: (a: EmergencyAlert) => string;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const { societyId, user } = useAuth();
  const key = queryKeys.sos.active(societyId);
  return useMutation<EmergencyAlert, Error, V, Rollback>({
    mutationFn: opts.send,
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Page<EmergencyAlert>>(key);
      if (previous) qc.setQueryData(key, opts.optimistic(previous, v, actorOf(user)));
      return { previous };
    },
    onError: (e, _v, rollback) => {
      if (rollback?.previous) qc.setQueryData(key, rollback.previous);
      toast(e.message, 'critical');
    },
    onSuccess: (a) => toast(opts.success(a)),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.sos.all(societyId) });
      void qc.invalidateQueries({ queryKey: ['audit'] });
    },
  });
}

/** Records the signed-in admin as the responder. Only a RAISED alert can be acknowledged. */
export function useAcknowledgeAlert() {
  return useAlertMutation<{ alert: EmergencyAlert }>({
    send: ({ alert }) => http.post<EmergencyAlert>(`/emergency-alerts/${alert.id}/acknowledge`),
    optimistic: (page, { alert }, actor) => replaceRow(page, alert.id, (a) => ({
      ...a, status: 'ACKNOWLEDGED', acknowledgedBy: actor, acknowledgedAt: new Date().toISOString(),
    })),
    success: (a) => `SOS from ${a.flat.label} acknowledged`,
  });
}

/** Closes an open alert with a resolution note; it leaves the open list straight away. */
export function useResolveAlert() {
  return useAlertMutation<{ alert: EmergencyAlert; note: string }>({
    send: ({ alert, note }) => {
      const body: ResolveAlertRequest = { note };
      return http.post<EmergencyAlert>(`/emergency-alerts/${alert.id}/resolve`, body);
    },
    optimistic: (page, { alert }) => removeRow(page, alert.id),
    success: (a) => `SOS from ${a.flat.label} resolved`,
  });
}
