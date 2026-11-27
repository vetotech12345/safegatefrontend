import { describe, expect, it } from 'vitest';
import { slicePage } from './clientPage';
import { csvFilename, toCsv } from './csv';

describe('toCsv', () => {
  it('writes CRLF rows, quotes commas / quotes / newlines and leaves empty cells for null', () => {
    expect(toCsv(['Name', 'Items', 'Note'], [['Raju', 'Carton box ×6, Study table ×1', null], ['Sai "Appliances"', 'Fan', 'line 1\nline 2']]))
      .toBe('Name,Items,Note\r\nRaju,"Carton box ×6, Study table ×1",\r\n"Sai ""Appliances""",Fan,"line 1\nline 2"');
  });

  it('neutralises text that a spreadsheet would run as a formula, but not numbers', () => {
    expect(toCsv(['a', 'b', 'c'], [['=HYPERLINK("x")', '+91 98', -5]])).toBe('a,b,c\r\n"\'=HYPERLINK(""x"")",\'+91 98,-5');
  });
});

describe('csvFilename', () => {
  it('uses the date range when one is set, otherwise today', () => {
    expect(csvFilename('gate-passes', '2026-11-27')).toBe('gate-passes-2026-11-27.csv');
    expect(csvFilename('gate-passes', '2026-11-27', '2026-11-01', '2026-11-15')).toBe('gate-passes-2026-11-01-to-2026-11-15.csv');
    expect(csvFilename('kid-exit-passes', '2026-11-27', '2026-11-01')).toBe('kid-exit-passes-2026-11-01-to-2026-11-27.csv');
    expect(csvFilename('kid-exit-passes', '2026-11-27', '', '2026-11-15')).toBe('kid-exit-passes-start-to-2026-11-15.csv');
  });
});

describe('slicePage', () => {
  const rows = Array.from({ length: 45 }, (_, i) => i);
  it('returns the requested page in the server Page shape', () => {
    const p = slicePage(rows, 1, 20);
    expect(p.content).toEqual(rows.slice(20, 40));
    expect([p.number, p.totalElements, p.totalPages, p.first, p.last, p.numberOfElements]).toEqual([1, 45, 3, false, false, 20]);
  });
  it('clamps a page past the end to the last page, and handles no rows', () => {
    expect(slicePage(rows, 9, 20).content).toEqual(rows.slice(40));
    expect(slicePage([], 3, 20)).toMatchObject({ number: 0, totalPages: 1, empty: true, totalElements: 0 });
  });
});
