import type { ParkingArea, SlotCounts } from '../../api/types';
import { USAGE_LABELS } from '../../api/parkingApi';
import { Tag } from '../ui';

/** Single-measure meter: one hue (chart series 1) on a recessive track; numbers stay in ink colours. */
export function Meter({ label, value, total, hint }: { label: string; value: number; total: number; hint?: string }) {
  const pct = total ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div className="meter" title={`${label}: ${value} of ${total} (${pct}%)`}>
      <div className="meter-head">
        <span className="meter-label">{label}</span>
        <span className="meter-value"><strong>{value}</strong><span className="muted"> / {total}</span></span>
      </div>
      <div className="meter-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}>
        <span className="meter-fill" style={{ width: `${pct}%` }} />
      </div>
      {hint && <div className="muted small">{hint}</div>}
    </div>
  );
}

/** Allocation and physical occupancy shown as separate measures (an allocated slot may be empty). */
export function SlotDimensions({ counts }: { counts: SlotCounts }) {
  return (
    <div className="meters">
      <Meter label="Allocated" value={counts.allocated} total={counts.total} hint={`${counts.unallocated} not allocated`} />
      <Meter label="Physically occupied" value={counts.occupied} total={counts.inService} hint={`${Math.max(0, counts.inService - counts.occupied)} in-service slots empty`} />
      <Meter label="Available now" value={counts.available} total={counts.inService} hint="Free, unallocated and not reserved" />
      <Meter label="Out of service" value={counts.outOfService} total={counts.total} />
    </div>
  );
}

/** Availability per area (live counts from the server). */
export function AreaAvailabilityList({ areas, onSelect }: { areas: ParkingArea[]; onSelect?: (a: ParkingArea) => void }) {
  if (!areas.length) return <p className="muted small">No parking areas yet.</p>;
  return (
    <ul className="area-avail">
      {areas.map((a) => {
        const inService = a.totalSlots - a.outOfServiceSlots;
        const pct = inService ? Math.round((a.availableSlots / inService) * 100) : 0;
        const content = (
          <>
            <div className="area-avail-head">
              <span><strong>{a.name}</strong> <span className="muted small">{a.code}{a.level ? ` · level ${a.level}` : ''}</span></span>
              <Tag>{USAGE_LABELS[a.usage]}</Tag>
            </div>
            <div className="meter-track" role="meter" aria-label={`${a.name} available`} aria-valuemin={0} aria-valuemax={inService} aria-valuenow={a.availableSlots}>
              <span className="meter-fill" style={{ width: `${pct}%` }} />
            </div>
            <div className="muted small">
              <strong className="ink">{a.availableSlots}</strong> available of {inService} in service · {a.occupiedSlots} occupied
              {a.outOfServiceSlots ? ` · ${a.outOfServiceSlots} out of service` : ''}
            </div>
          </>
        );
        return <li key={a.id}>{onSelect ? <button type="button" className="area-avail-btn" onClick={() => onSelect(a)}>{content}</button> : content}</li>;
      })}
    </ul>
  );
}
