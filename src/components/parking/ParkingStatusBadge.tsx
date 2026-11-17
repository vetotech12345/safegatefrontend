import { humanize } from '../../format';

type Tone = 'neutral' | 'info' | 'good' | 'warning' | 'critical';

// Status tones for vehicle & parking states. Same markup and tone classes as ui.tsx StatusBadge;
// a separate map keeps parking states (PAID, OVERSTAY, SUSPENDED…) out of the shared one.
const TONES: Record<string, Tone> = {
  // registration / allocation / permit / request
  NOT_SUBMITTED: 'neutral', PENDING: 'warning', APPROVED: 'good', REJECTED: 'critical', SUSPENDED: 'critical',
  ACTIVE: 'good', INACTIVE: 'neutral', EXPIRED: 'neutral', REVOKED: 'neutral', CANCELLED: 'neutral', PENDING_PAYMENT: 'warning',
  // slots
  AVAILABLE: 'good', OCCUPIED: 'info', RESERVED: 'warning', BLOCKED: 'neutral', OUT_OF_SERVICE: 'neutral', ALLOCATED: 'info',
  // sessions
  INSIDE: 'info', OVERSTAY: 'critical', COMPLETED: 'neutral',
  // payments and charges
  PAID: 'good', FAILED: 'critical', REFUNDED: 'info', WAIVED: 'neutral', NOT_APPLICABLE: 'neutral',
};
const LABELS: Record<string, string> = {
  NOT_SUBMITTED: 'Not submitted', PENDING_PAYMENT: 'Awaiting payment', OUT_OF_SERVICE: 'Out of service', BLOCKED: 'Out of service',
  NOT_APPLICABLE: 'No charge', OVERSTAY: 'Overstay',
};

export function ParkingStatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = TONES[status] ?? 'neutral';
  return <span className={`badge tone-${tone}`}><span className="dot" />{label ?? LABELS[status] ?? humanize(status)}</span>;
}

/** Session status as residents and guards say it: ACTIVE = inside. */
export function SessionStatusBadge({ status }: { status: string }) {
  return <ParkingStatusBadge status={status === 'ACTIVE' ? 'INSIDE' : status} label={status === 'ACTIVE' ? 'Inside' : status === 'COMPLETED' ? 'Exited' : undefined} />;
}
