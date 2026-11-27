import { describe, expect, it } from 'vitest';
import { fmtMoney, isZeroMoney } from './money';

describe('fmtMoney', () => {
  it('formats rupees with Indian grouping and two decimals', () => {
    expect(fmtMoney({ amount: '858480.00', currency: 'INR' })).toBe('₹8,58,480.00');
    expect(fmtMoney({ amount: '3.5', currency: 'INR' })).toBe('₹3.50');
  });
  it('falls back to the raw value for an unknown currency or a missing amount', () => {
    expect(fmtMoney({ amount: '12.00', currency: 'NOPE' })).toBe('12.00 NOPE');
    expect(fmtMoney(null)).toBe('—');
  });
});

describe('isZeroMoney', () => {
  it('compares the decimal string', () => {
    expect(isZeroMoney({ amount: '0.00', currency: 'INR' })).toBe(true);
    expect(isZeroMoney({ amount: '0', currency: 'INR' })).toBe(true);
    expect(isZeroMoney({ amount: '0.01', currency: 'INR' })).toBe(false);
    expect(isZeroMoney({ amount: '100.00', currency: 'INR' })).toBe(false);
    expect(isZeroMoney(undefined)).toBe(true);
  });
});
