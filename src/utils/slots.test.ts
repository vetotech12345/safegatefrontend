import { describe, expect, it } from 'vitest';
import { slotsFor, toMinutes } from './slots';

describe('slotsFor', () => {
  it('steps from opening time while a whole slot still ends by closing time', () => {
    expect(slotsFor('09:00', '21:00', 240)).toEqual([
      { start: '09:00', end: '13:00' }, { start: '13:00', end: '17:00' }, { start: '17:00', end: '21:00' },
    ]);
    expect(slotsFor('06:00', '08:00', 45)).toEqual([{ start: '06:00', end: '06:45' }, { start: '06:45', end: '07:30' }]);
  });

  it('returns no slots for malformed or impossible settings', () => {
    expect(slotsFor('22:00', '06:00', 60)).toEqual([]);
    expect(slotsFor('9am', '21:00', 60)).toEqual([]);
    expect(slotsFor('09:00', '10:00', 90)).toEqual([]);
    expect(slotsFor('09:00', '21:00', Number.NaN)).toEqual([]);
    expect(toMinutes('24:00')).toBeNaN();
  });
});
