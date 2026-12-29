import { describe, expect, it } from 'vitest';
import { changeMode, startDraft } from './lobby.ts';
import { createRoom, joinRoom, viewRoom, type Room } from './room.ts';

const CREATOR = 0;
const SECOND = 1;

const alone = createRoom('Alex')!;
const full = joinRoom(alone, 'Sam') as Room;
const started = () => startDraft(full, CREATOR) as Room;

describe('the lobby', () => {
  it('FTR-DRAFT-6-S1-T1 selects own-team mode for a new room', () => {
    expect(alone).toMatchObject({ mode: 'own', started: false });
  });

  it('FTR-DRAFT-6-S2-T1 lets the creator choose the mode, and shows it to both players', () => {
    const changed = changeMode(full, CREATOR, 'opponent') as Room;

    expect(viewRoom(changed, CREATOR)).toMatchObject({ mode: 'opponent', creator: true });
    expect(viewRoom(changed, SECOND)).toMatchObject({ mode: 'opponent', creator: false });
    expect(changeMode(changed, CREATOR, 'own')).toMatchObject({ mode: 'own' });
  });

  it('FTR-DRAFT-6-S2-T2 rejects a change of mode once the draft has started', () => {
    expect(changeMode(started(), CREATOR, 'opponent')).toBe('started');
  });

  it('FTR-DRAFT-6-S3-T1 rejects a change of mode from anyone but the creator', () => {
    expect(changeMode(full, SECOND, 'opponent')).toBe('not-creator');
    expect(changeMode(full, undefined, 'opponent')).toBe('not-creator');
  });

  it('FTR-DRAFT-6-S4-T1 starts the draft for both players', () => {
    expect(viewRoom(started(), CREATOR)).toMatchObject({ started: true });
    expect(viewRoom(started(), SECOND)).toMatchObject({ started: true });
  });

  it('FTR-DRAFT-6-S4-T2 does not let the second player start the draft', () => {
    expect(startDraft(full, SECOND)).toBe('not-creator');
  });

  it('FTR-DRAFT-6-S4-T3 does not start the draft with one player', () => {
    expect(startDraft(alone, CREATOR)).toBe('no-opponent');
  });
});
