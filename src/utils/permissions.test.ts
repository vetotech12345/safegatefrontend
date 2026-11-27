import { describe, expect, it } from 'vitest';
import { CAPABILITIES, can } from './permissions';

describe('can', () => {
  it('gives society and platform admins every capability', () => {
    for (const capability of CAPABILITIES) {
      expect(can({ roles: ['SOCIETY_ADMIN'] }, capability)).toBe(true);
      expect(can({ roles: ['SUPER_ADMIN'] }, capability)).toBe(true);
    }
  });

  it('gives residents, guards and signed-out users nothing', () => {
    for (const capability of CAPABILITIES) {
      expect(can({ roles: ['RESIDENT'] }, capability)).toBe(false);
      expect(can({ roles: ['GUARD'] }, capability)).toBe(false);
      expect(can(null, capability)).toBe(false);
    }
  });
});
