import { describe, expect, it } from 'vitest';
import { createRoom } from './room.ts';

describe('createRoom', () => {
  it('FTR-ROOM-1-S1-T1 puts only the creator in the new room', () => {
    expect(createRoom('Alex')).toEqual({
      players: [{ nickname: 'Alex' }],
      mode: 'own',
      started: false,
    });
  });

  it('FTR-ROOM-1-S3-T1 rejects a nickname of only spaces', () => {
    expect(createRoom('   ')).toBeNull();
  });

  it('FTR-ROOM-1-S3-T2 rejects a nickname of 21 characters', () => {
    expect(createRoom('a'.repeat(21))).toBeNull();
  });

  it('FTR-ROOM-1-S3-T3 accepts 20 characters and drops the spaces around them', () => {
    expect(createRoom(` ${'a'.repeat(20)} `)).toEqual({
      players: [{ nickname: 'a'.repeat(20) }],
      mode: 'own',
      started: false,
    });
  });

  it('FTR-ROOM-1-S3-T4 accepts 20 emoji of one code point each', () => {
    expect(createRoom('🏆'.repeat(20))).toEqual({
      players: [{ nickname: '🏆'.repeat(20) }],
      mode: 'own',
      started: false,
    });
  });

  it('FTR-ROOM-1-S3-T5 rejects 21 emoji', () => {
    expect(createRoom('🏆'.repeat(21))).toBeNull();
  });
});
