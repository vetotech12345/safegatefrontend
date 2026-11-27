const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit' });
const shortDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });

export const fmtDate = (s?: string | null) => (s ? dateFmt.format(new Date(s.length === 10 ? s + 'T00:00:00' : s)) : '—');
export const fmtTime = (s?: string | null) => (s ? timeFmt.format(new Date(s)) : '—');
export const fmtDay = (s: string) => shortDay.format(new Date(s.length === 10 ? s + 'T00:00:00' : s));

export function fmtDateTime(s?: string | null) {
  if (!s) return '—';
  const d = new Date(s);
  const isToday = d.toDateString() === new Date().toDateString();
  return isToday ? `Today, ${timeFmt.format(d)}` : `${shortDay.format(d)}, ${timeFmt.format(d)}`;
}

export function fmtRelative(s?: string | null) {
  if (!s) return '—';
  const mins = Math.round((Date.now() - Date.parse(s)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)} h ago`;
  return fmtDate(s);
}

/** Live elapsed time from `fromIso` to `nowMs`: "42 s", "7 min 05 s", "2 h 14 min", "3 d 4 h". */
export function fmtDuration(fromIso: string, nowMs: number) {
  const s = Math.max(0, Math.floor((nowMs - Date.parse(fromIso)) / 1000));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  return `${Math.floor(s / 86400)} d ${Math.floor((s % 86400) / 3600)} h`;
}

const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' });
/** "2026-11" → "November 2026" (anything else is returned unchanged). */
export const fmtMonth = (ym: string) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(ym) ? monthFmt.format(new Date(`${ym}-01T00:00:00`)) : ym);
/** The local "YYYY-MM" of a date. */
export const isoMonth = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** UPPER_SNAKE → "Upper snake" */
export const humanize = (s?: string | null) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '—');

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoDate(d);
};
