// The one currency formatter for the dashboard. Money is a decimal string from the server ("5875.00"): format it for
// display, never add, subtract or multiply it in the browser — totals, balances and ageing come from the API.
import type { Money } from '../api/types';

const moneyFormats = new Map<string, Intl.NumberFormat | null>();

export function fmtMoney(m?: Money | null) {
  if (!m) return '—';
  if (!moneyFormats.has(m.currency)) {
    try {
      moneyFormats.set(m.currency, new Intl.NumberFormat('en-IN', { style: 'currency', currency: m.currency, minimumFractionDigits: 2 }));
    } catch {
      moneyFormats.set(m.currency, null);
    }
  }
  const f = moneyFormats.get(m.currency);
  const n = Number(m.amount);
  return f && Number.isFinite(n) ? f.format(n) : `${m.amount} ${m.currency}`;
}

/** True for a missing or zero amount (compares the decimal string, no arithmetic). */
export const isZeroMoney = (m?: Money | null) => !m || /^0+(\.0+)?$/.test(m.amount);
