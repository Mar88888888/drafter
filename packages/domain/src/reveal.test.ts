import { describe, expect, it } from 'vitest';
import { markTask } from './claims.ts';
import { startDraft } from './lobby.ts';
import type { Slot } from './picking.ts';
import { createRoom, joinRoom, viewRoom, type Room } from './room.ts';
import { confirmScore, enterScore } from './score.ts';
import { keepTask } from './tasks.ts';

const A = 0;
const B = 1;

const offered = [{ position: 'CB' as const, conditions: [] }];
const squads = [A, B].map(
  () =>
    new Map(
      Array.from({ length: 11 }, (_, slot): [number, Slot] => [slot, { offered, picked: 0 }]),
    ),
);

const started = startDraft(joinRoom(createRoom('Alex')!, 'Sam') as Room, A) as Room;
/** Tasks are secret. Alex kept E01 of E01 and H01, and Sam kept H02 of E02 and H02. */
const kept: Room = [[A, 'E01'] as const, [B, 'H02'] as const].reduce<Room>(
  (room, [seat, task]) => keepTask(room, seat, task) as Room,
  {
    ...started,
    tasksOn: true,
    players: [
      { ...started.players[A]!, dealtTasks: ['E01', 'H01'] },
      { ...started.players[B]!, dealtTasks: ['E02', 'H02'] },
    ],
  },
);

const entered = enterScore(kept, A, squads, { own: 2, opponent: 1 }) as Room;
const final = confirmScore(entered, B, { own: 1, opponent: 2 }) as Room;

const opponentOf = (room: Room, viewer: number) => {
  const view = viewRoom(room, viewer, new Set(), squads);
  return view.status === 'player' ? view.tasks?.opponent : undefined;
};

const ALEX = { difficulty: 'easy', dealt: ['E01', 'H01'], kept: 'E01' };
const SAM = { difficulty: 'hard', dealt: ['E02', 'H02'], kept: 'H02' };

describe('revealing secret tasks', () => {
  it('FTR-TASK-5-S7-T1 FTR-TASK-5-S6-T1 happens once both players have confirmed the score', () => {
    expect(opponentOf(final, A)).toEqual(SAM);
    expect(opponentOf(final, B)).toEqual(ALEX);
  });

  it('FTR-TASK-5-S7-T2 does not happen when only one player has entered a score', () => {
    expect(opponentOf(entered, A)).toEqual({ difficulty: 'hard' });
    expect(opponentOf(entered, B)).toEqual({ difficulty: 'easy' });
  });

  it('FTR-TASK-5-S8-T1 shows a claim to a player who has not marked theirs', () => {
    const marked = markTask(final, B, 'not-completed') as Room;

    expect(opponentOf(marked, A)).toEqual({ ...SAM, claim: 'not-completed' });
    expect(opponentOf(marked, B)).toEqual(ALEX);
  });

  it('FTR-TASK-5-S7-T1 is not undone while a correction waits', () => {
    const correcting = enterScore(final, B, squads, { own: 2, opponent: 2 }) as Room;

    expect(opponentOf(correcting, A)).toEqual(SAM);
    expect(opponentOf(correcting, B)).toEqual(ALEX);
  });
});
