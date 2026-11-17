import type { ParkingSlot } from '../../api/types';
import { USAGE_LABELS, fmtPlate } from '../../api/parkingApi';
import { Icon } from '../icons';

export type SlotVisual = 'available' | 'allocated' | 'occupied' | 'reserved' | 'out';
export const SLOT_VISUALS: SlotVisual[] = ['available', 'allocated', 'occupied', 'reserved', 'out'];
export const SLOT_VISUAL_LABELS: Record<SlotVisual, string> = {
  available: 'Available', allocated: 'Allocated', occupied: 'Occupied', reserved: 'Reserved', out: 'Out of service',
};

/**
 * One display state per tile. Allocation and physical occupancy are independent on the server: an occupied slot
 * that is also allocated is drawn as occupied with an "allocated" marker, never merged into one meaning.
 */
export function slotVisual(s: ParkingSlot): SlotVisual {
  if (s.status === 'BLOCKED' || s.operationalStatus === 'OUT_OF_SERVICE') return 'out';
  if (s.occupied) return 'occupied';
  if (s.allocated) return 'allocated';
  if (s.usage === 'RESERVED' || s.reserved) return 'reserved';
  return 'available';
}

/** Status filter. Dimensions overlap: an allocated slot that is occupied matches both filters. */
export function slotMatches(s: ParkingSlot, f: SlotVisual | '') {
  switch (f) {
    case '': return true;
    case 'out': return slotVisual(s) === 'out';
    case 'occupied': return s.occupied;
    case 'allocated': return s.allocated;
    case 'reserved': return s.usage === 'RESERVED' && !s.allocated && slotVisual(s) !== 'out';
    case 'available': return s.status === 'AVAILABLE';
  }
}

function tileText(s: ParkingSlot, v: SlotVisual) {
  switch (v) {
    case 'occupied': return s.occupiedBy ? fmtPlate(s.occupiedBy) : 'Occupied';
    case 'allocated': return s.currentAllocation?.flat?.label ?? (s.currentAllocation?.vehicleNumber ? fmtPlate(s.currentAllocation.vehicleNumber) : 'Allocated');
    case 'reserved': return 'Reserved';
    case 'out': return 'Out of service';
    case 'available': return 'Free';
  }
}

/** Slots of one area in number order (not a floor plan: the API has no positions). */
export function ParkingSlotGrid({ slots, onSelect, selectedId }: { slots: ParkingSlot[]; onSelect?: (s: ParkingSlot) => void; selectedId?: string }) {
  const counts = slots.reduce<Record<string, number>>((acc, s) => ((acc[slotVisual(s)] = (acc[slotVisual(s)] ?? 0) + 1), acc), {});
  return (
    <div className="slot-grid-wrap">
      <ul className="slot-legend" aria-label="Legend">
        {SLOT_VISUALS.map((v) => (
          <li key={v}><span className={`slot-swatch s-${v}`} aria-hidden="true" />{SLOT_VISUAL_LABELS[v]} <span className="muted">{counts[v] ?? 0}</span></li>
        ))}
        <li><span className="slot-swatch s-occupied with-flag" aria-hidden="true" />Occupied and allocated</li>
      </ul>
      <ul className="slot-grid">
        {slots.map((s) => {
          const v = slotVisual(s);
          const both = v === 'occupied' && s.allocated;
          const label = `Slot ${s.number}, ${SLOT_VISUAL_LABELS[v]}${both ? ' and allocated' : ''}, ${USAGE_LABELS[s.usage]}, ${tileText(s, v)}`;
          return (
            <li key={s.id}>
              <button type="button" className={`slot s-${v} ${both ? 'with-flag' : ''} ${selectedId === s.id ? 'selected' : ''}`}
                onClick={() => onSelect?.(s)} aria-label={label} title={label}>
                <span className="slot-top">
                  <strong>{s.number}</strong>
                  <Icon name={s.vehicleType === 'BIKE' || s.vehicleType === 'SCOOTER' ? 'bike' : 'car'} size={14} />
                </span>
                <span className="slot-sub">{tileText(s, v)}</span>
                <span className="slot-state">{SLOT_VISUAL_LABELS[v]}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="muted small">Slots are listed in number order. This is not a floor plan: the server stores no positions.</p>
    </div>
  );
}
