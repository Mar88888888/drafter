import { describe, expect, it } from 'vitest';
import { joinRoom, viewRoom } from './room.ts';

const alone = { players: [{ nickname: 'Alex' }], mode: 'own' as const, started: false };
const full = {
  players: [{ nickname: 'Alex' }, { nickname: 'Sam' }],
  mode: 'own' as const,
  started: false,
};

describe('joinRoom', () => {
  it('FTR-ROOM-2-S1-T1 adds the second player after the creator', () => {
    expect(joinRoom(alone, ' Sam ')).toEqual(full);
  });

  it('FTR-ROOM-2-S1-T2 lets both players have the same nickname', () => {
    expect(joinRoom(alone, 'Alex')).toEqual({
      players: [{ nickname: 'Alex' }, { nickname: 'Alex' }],
      mode: 'own',
      started: false,
    });
  });

  it('FTR-ROOM-2-S2-T1 refuses a third player', () => {
    expect(joinRoom(full, 'Kim')).toBe('room-full');
  });

  it('FTR-ROOM-2-S4-T1 refuses a nickname of only spaces', () => {
    expect(joinRoom(alone, '   ')).toBe('invalid-nickname');
  });

  it('FTR-ROOM-2-S4-T2 refuses a nickname of 21 code points and accepts 20', () => {
    expect(joinRoom(alone, '🏆'.repeat(21))).toBe('invalid-nickname');
    expect(joinRoom(alone, '🏆'.repeat(20))).toHaveProperty('players.length', 2);
  });
});

describe('viewRoom', () => {
  it('FTR-ROOM-2-S7-T1 shows each player the other one', () => {
    expect(viewRoom(full, 0)).toMatchObject({ status: 'player', opponent: 'Sam' });
    expect(viewRoom(full, 1)).toMatchObject({ status: 'player', opponent: 'Alex' });
    expect(viewRoom(alone, 0)).toMatchObject({ status: 'player', opponent: null });
  });

  it('FTR-ROOM-2-S3-T1 tells anyone else that a room with two players is full', () => {
    expect(viewRoom(full, undefined)).toEqual({ status: 'full' });
    expect(viewRoom(alone, undefined)).toEqual({ status: 'open' });
  });
});
