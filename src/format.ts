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

/** UPPER_SNAKE → "Upper snake" */
export const humanize = (s?: string | null) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '—');

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoDate(d);
};
