// Emergency alerts (SOS). Mirrors the proposed contract in docs/contracts/admin-proposed.md ("Emergency alerts (SOS)").
// Admin acknowledge / resolve are additions the dashboard needs: see docs/ADMIN_MISSING_BACKEND_APIS.md (S1–S3).
import type { FlatRef, TimelineEvent, UUID } from '../types';

export const ALERT_CATEGORIES = ['MEDICAL', 'FIRE', 'SECURITY', 'LIFT_STUCK', 'ANIMAL', 'OTHER'] as const;
export type AlertCategory = (typeof ALERT_CATEGORIES)[number];

export const ALERT_STATUSES = ['RAISED', 'ACKNOWLEDGED', 'RESPONDING', 'RESOLVED', 'CANCELLED'] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

/** `active=true` on the list means one of these. */
export const OPEN_ALERT_STATUSES: readonly AlertStatus[] = ['RAISED', 'ACKNOWLEDGED', 'RESPONDING'];

export interface AlertPerson { name: string; mobile: string }

export interface EmergencyAlert {
  id: UUID;
  category: AlertCategory;
  status: AlertStatus;
  flat: FlatRef;
  raisedBy: AlertPerson;
  raisedAt: string;
  note: string | null;
  acknowledgedBy: AlertPerson | null;
  acknowledgedAt: string | null;
  closedAt: string | null;
  closingNote: string | null;
  notifiedFamily: string[];
  history: TimelineEvent[];
}

/** POST /emergency-alerts/{id}/resolve. The contract makes `note` optional; the admin dashboard always sends one. */
export interface ResolveAlertRequest { note: string }

export const RESOLVE_NOTE_MAX = 200;
