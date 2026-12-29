import { describe, expect, it } from 'vitest';
import { expiryCutoff } from './expiry.ts';

const now = new Date('2027-01-02T12:00:00Z');

describe('expiryCutoff', () => {
  it('FTR-ROOM-4-S1-T1 expires a room whose last activity was 24 hours ago', () => {
    expect(new Date('2027-01-01T12:00:00Z') <= expiryCutoff(now)).toBe(true);
  });

  it('FTR-ROOM-4-S1-T2 keeps a room whose last activity was a minute later', () => {
    expect(new Date('2027-01-01T12:01:00Z') <= expiryCutoff(now)).toBe(false);
  });
});
