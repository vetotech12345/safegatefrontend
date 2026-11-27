import { useCallback, useState } from 'react';
import type { EmergencyAlert } from '../../api/types/sos';

/**
 * Alerts that appeared since the page started watching. The first successful load only records what is already
 * open (no banner for alerts the admin can already see); every later refresh reports RAISED alerts with unseen ids.
 * Compared during render on each new response (`updatedAt`), so no effect is needed.
 */
export function useAlertArrivals(alerts: EmergencyAlert[] | undefined, updatedAt: number) {
  const [seen, setSeen] = useState<ReadonlySet<string> | null>(null);
  const [checkedAt, setCheckedAt] = useState(0);
  const [arrivals, setArrivals] = useState<EmergencyAlert[]>([]);

  if (alerts && updatedAt !== checkedAt) {
    setCheckedAt(updatedAt);
    const fresh = seen ? alerts.filter((a) => !seen.has(a.id) && a.status === 'RAISED') : [];
    setSeen(new Set([...(seen ?? []), ...alerts.map((a) => a.id)]));
    if (fresh.length) setArrivals((prev) => [...fresh, ...prev]);
  }

  const dismiss = useCallback(() => setArrivals([]), []);
  return { arrivals, dismiss };
}
