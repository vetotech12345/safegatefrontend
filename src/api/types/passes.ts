// Gate passes (items leaving a flat) and kid exit passes. Mirrors the proposed contract in
// docs/contracts/admin-proposed.md ("Gate passes", "Kid exit passes"). The admin log is read-only.
import type { FlatRef, GateRef, TimelineEvent, UUID } from '../types';

export interface PassPerson { name: string; mobile: string }

export const GATE_PASS_PURPOSES = ['SHIFTING', 'REPAIR', 'SALE', 'DONATION', 'OTHER'] as const;
export type GatePassPurpose = (typeof GATE_PASS_PURPOSES)[number];

/** ACTIVE → EXITED or REJECTED (one use); ACTIVE → CANCELLED (resident) or EXPIRED (window ended unused). */
export const GATE_PASS_STATUSES = ['ACTIVE', 'EXITED', 'REJECTED', 'CANCELLED', 'EXPIRED'] as const;
export type GatePassStatus = (typeof GATE_PASS_STATUSES)[number];

export interface GatePassItem { name: string; quantity: number }

export interface GatePass {
  id: UUID;
  /** 6-digit code the carrier shows at the gate. */
  code: string;
  flat: FlatRef;
  purpose: GatePassPurpose;
  items: GatePassItem[];
  carrier: { name: string; mobile: string | null };
  vehicleNumber: string | null;
  validFrom: string;
  validUntil: string;
  status: GatePassStatus;
  createdBy: PassPerson;
  createdAt: string;
  /** When and by which guard the pass was let out or rejected. */
  checkedAt: string | null;
  checkedBy: string | null;
  gate: GateRef | null;
  rejectionReason: string | null;
  history: TimelineEvent[];
}

/** ACTIVE → EXITED → RETURNED; ACTIVE → CANCELLED (parent) or EXPIRED (window ended unused). */
export const KID_PASS_STATUSES = ['ACTIVE', 'EXITED', 'RETURNED', 'CANCELLED', 'EXPIRED'] as const;
export type KidPassStatus = (typeof KID_PASS_STATUSES)[number];

export interface KidExitPass {
  id: UUID;
  flat: FlatRef;
  child: { memberId: UUID; name: string };
  validFrom: string;
  validUntil: string;
  status: KidPassStatus;
  createdBy: PassPerson;
  createdAt: string;
  /** Who the child leaves with; null means alone. */
  companion: string | null;
  note: string | null;
  exitAt: string | null;
  exitGate: GateRef | null;
  exitRecordedBy: string | null;
  returnAt: string | null;
  returnRecordedBy: string | null;
  history: TimelineEvent[];
}

export const PASS_SCOPES = ['CURRENT', 'PAST'] as const;
export type PassScope = (typeof PASS_SCOPES)[number];
