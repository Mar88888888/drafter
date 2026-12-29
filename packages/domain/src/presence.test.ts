import { describe, expect, it } from 'vitest';
import { viewRoom } from './room.ts';

const alone = { players: [{ nickname: 'Alex' }], mode: 'own' as const, started: false };
const full = {
  players: [{ nickname: 'Alex' }, { nickname: 'Sam' }],
  mode: 'own' as const,
  started: false,
};

describe('opponentOffline', () => {
  it('FTR-ROOM-3-S4-T1 is true when the opponent has no page open', () => {
    expect(viewRoom(full, 0, new Set([0]))).toHaveProperty('opponentOffline', true);
  });

  it('FTR-ROOM-3-S4-T2 is false once the opponent is back', () => {
    expect(viewRoom(full, 0, new Set([0, 1]))).toHaveProperty('opponentOffline', false);
  });

  it('FTR-ROOM-3-S4-T1 is false while there is no opponent', () => {
    expect(viewRoom(alone, 0, new Set([0]))).toHaveProperty('opponentOffline', false);
  });
});
