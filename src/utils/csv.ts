// CSV export, built in the browser from data the API already returned for this admin and society.
// Filename convention: `<what>-<YYYY-MM-DD>.csv` for a snapshot, `<what>-<from>-to-<to>.csv` for a date range
// (local dates), e.g. `gate-passes-2026-11-01-to-2026-11-27.csv`.
import { http } from '../api/client';
import type { Page } from '../api/types';

export type Cell = string | number | boolean | null | undefined;
type Filters = Record<string, string | number | boolean | undefined>;

/** Reads every page of a list. Stops at maxPages (default 2 000 rows) and reports `truncated`. */
export async function fetchAllPages<T>(path: string, filters: Filters, maxPages = 20, size = 100) {
  const rows: T[] = [];
  let total = 0;
  for (let page = 0; page < maxPages; page++) {
    const p = await http.get<Page<T>>(path, { ...filters, page, size });
    rows.push(...p.content);
    total = p.totalElements;
    if (p.last || p.content.length === 0) return { rows, total, truncated: false };
  }
  return { rows, total, truncated: rows.length < total };
}

/** RFC 4180 text (CRLF rows, quoted where needed). Text cells starting with = + - @ are prefixed with ' so
 * spreadsheets do not run them as formulas. */
export function toCsv(header: string[], rows: Cell[][]): string {
  const cell = (v: Cell) => {
    let s = v == null ? '' : String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}

/** Saves the rows as a UTF-8 CSV file (with a BOM so Excel reads non-ASCII names correctly). */
export function downloadCsv(filename: string, header: string[], rows: Cell[][]) {
  const url = URL.createObjectURL(new Blob(['﻿' + toCsv(header, rows)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** `<what>-<from>-to-<to>.csv` when a range is set (an open end uses `start` / `today`), else `<what>-<today>.csv`. */
export function csvFilename(what: string, today: string, from?: string, to?: string) {
  return from || to ? `${what}-${from || 'start'}-to-${to || today}.csv` : `${what}-${today}.csv`;
}
