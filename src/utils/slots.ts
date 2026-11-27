// Booking slots of an amenity: from openTime in steps of slotMinutes, while a slot still ends by closeTime.
// Shared by the demo API and the amenity form's preview so both always agree.

/** "HH:mm" → minutes after midnight, or NaN when malformed. */
export function toMinutes(hhmm: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

export const fromMinutes = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

export interface Slot { start: string; end: string }

export function slotsFor(openTime: string, closeTime: string, slotMinutes: number): Slot[] {
  const open = toMinutes(openTime);
  const close = toMinutes(closeTime);
  if (!Number.isFinite(open) || !Number.isFinite(close) || !Number.isInteger(slotMinutes) || slotMinutes <= 0) return [];
  const slots: Slot[] = [];
  for (let t = open; t + slotMinutes <= close; t += slotMinutes) slots.push({ start: fromMinutes(t), end: fromMinutes(t + slotMinutes) });
  return slots;
}
