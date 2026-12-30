import { describe, expect, it } from 'vitest';
import { isClaim, markTask } from './claims.ts';
import { startDraft } from './lobby.ts';
import type { Slot } from './picking.ts';
import { createRoom, joinRoom, viewRoom, type Room } from './room.ts';
import { confirmScore, enterScore } from './score.ts';
import { keepTask } from './tasks.ts';

const A = 0;
const B = 1;

const started = startDraft(joinRoom(createRoom('Alex')!, 'Sam') as Room, A) as Room;

const offered = [{ position: 'CB' as const, conditions: [] }];
const squads = [A, B].map(
  () =>
    new Map(
      Array.from({ length: 11 }, (_, slot): [number, Slot] => [slot, { offered, picked: 0 }]),
    ),
);

const dealt: Room = {
  ...started,
  tasksOn: true,
  players: started.players.map((player) => ({ ...player, dealtTasks: ['E01', 'H01'] })),
};
const kept = keepTask(keepTask(dealt, A, 'E01') as Room, B, 'H01') as Room;

/** Alex enters 2-1. */
const entered = (room: Room) => enterScore(room, A, squads, { own: 2, opponent: 1 }) as Room;
/** Alex enters 2-1 and Sam confirms it. */
const final = (room: Room) => confirmScore(entered(room), B, { own: 1, opponent: 2 }) as Room;

const own = (room: Room, viewer: number) => {
  const view = viewRoom(room, viewer, new Set(), squads);
  return view.status === 'player' ? view.tasks?.own : undefined;
};

describe('marking your own task', () => {
  it('FTR-TASK-3-S1-T1 records it as completed', () => {
    const room = markTask(final(kept), A, 'completed') as Room;

    expect(own(room, A)).toEqual({ dealt: ['E01', 'H01'], kept: 'E01', claim: 'completed' });
    expect(own(room, B)).toEqual({ dealt: ['E01', 'H01'], kept: 'H01' });
  });

  it('FTR-TASK-3-S1-T2 records it as not completed', () => {
    const room = markTask(final(kept), B, 'not-completed') as Room;

    expect(own(room, B)!.claim).toBe('not-completed');
    expect(own(room, A)!.claim).toBeUndefined();
  });

  it('FTR-TASK-3-S2-T1 is rejected until both players have confirmed the score', () => {
    expect(markTask(kept, A, 'completed')).toBe('score-not-final');
    expect(markTask(entered(kept), A, 'completed')).toBe('score-not-final');
    expect(markTask(entered(kept), B, 'completed')).toBe('score-not-final');
  });

  it('FTR-MATCH-1-S12-T1 is still possible while a correction waits', () => {
    const correcting = enterScore(final(kept), B, squads, { own: 2, opponent: 2 }) as Room;

    expect(own(markTask(correcting, A, 'completed') as Room, A)!.claim).toBe('completed');
  });

  it('FTR-TASK-3-S5-T1 cannot be changed once it is recorded', () => {
    const room = markTask(final(kept), A, 'completed') as Room;

    expect(markTask(room, A, 'not-completed')).toBe('already-marked');
    expect(own(room, A)!.claim).toBe('completed');
  });

  it('FTR-TASK-3-S7-T1 is rejected without a task', () => {
    expect(markTask(final(started), A, 'completed')).toBe('no-task');
    expect(markTask(final(kept), undefined, 'completed')).toBe('not-player');
  });

  it('FTR-TASK-3-S1-T1 FTR-TASK-3-S1-T2 has only these two answers', () => {
    expect(['completed', 'not-completed', 'maybe', true, undefined].map(isClaim)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });
});
