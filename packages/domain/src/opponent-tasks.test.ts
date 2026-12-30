import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { setTasks, setTaskVisibility, startDraft } from './lobby.ts';
import { createRoom, joinRoom, viewRoom, type Claim, type Player, type Room } from './room.ts';
import { keepTask, TASKS } from './tasks.ts';

const A = 0;
const B = 1;

const EASY = TASKS.filter(({ difficulty }) => difficulty === 'easy').map(({ id }) => id);
const HARD = TASKS.filter(({ difficulty }) => difficulty === 'hard').map(({ id }) => id);

const KNOWN: [string, string][] = [
  ['E01', 'H01'],
  ['E02', 'H02'],
];

function dealt(revealed: boolean, tasks = KNOWN): Room {
  const lobby = setTasks(joinRoom(createRoom('Alex')!, 'Sam') as Room, 0, true) as Room;
  const room = startDraft(setTaskVisibility(lobby, 0, revealed) as Room, 0) as Room;
  return {
    ...room,
    players: room.players.map((player, seat) => ({ ...player, dealtTasks: tasks[seat]! })),
  };
}

const change = (room: Room, seat: number, changes: Partial<Player>): Room => ({
  ...room,
  players: room.players.map((player, index) =>
    index === seat ? { ...player, ...changes } : player,
  ),
});

const opponentOf = (room: Room, viewer: number) => {
  const view = viewRoom(room, viewer);
  return view.status === 'player' ? view.tasks?.opponent : undefined;
};

const secret = dealt(false);
const revealed = dealt(true);

const pair = fc.tuple(fc.constantFrom(...EASY), fc.constantFrom(...HARD));
const claims = fc.constantFrom<Claim>('completed', 'not-completed');
const steps = fc.array(
  fc.record({
    seat: fc.constantFrom(A, B),
    action: fc.oneof(fc.record({ keep: fc.constantFrom(0, 1) }), fc.record({ claim: claims })),
  }),
  { maxLength: 8 },
);

/** Every state of a room with secret tasks while players keep and mark their tasks, in any order. */
const states = fc.tuple(pair, pair, steps).map(([ofA, ofB, actions]) => {
  const all = [dealt(false, [ofA, ofB])];
  for (const { seat, action } of actions) {
    const room = all.at(-1)!;
    const { dealtTasks, task, claim } = room.players[seat]!;
    if ('keep' in action) {
      const next = keepTask(room, seat, dealtTasks![action.keep]!);
      if (typeof next !== 'string') all.push(next);
    } else if (task !== undefined && claim === undefined) {
      all.push(change(room, seat, action));
    }
  }
  return all;
});

/** What a player is told of the opponent, whatever the opponent's task, options or claim. */
const allowed = ({ players }: Room, viewer: number) => {
  const { task } = players[1 - viewer]!;
  return task === undefined ? undefined : { difficulty: EASY.includes(task) ? 'easy' : 'hard' };
};

/** The same room, where the opponent of `viewer` has other tasks of the same difficulties. */
const withOtherTasks = (room: Room, viewer: number, other: readonly [string, string]): Room => {
  const { dealtTasks, task } = room.players[1 - viewer]!;
  return change(room, 1 - viewer, {
    dealtTasks: other,
    ...(task !== undefined && { task: other[dealtTasks!.indexOf(task)]! }),
  });
};

describe("the opponent's secret tasks", () => {
  it('FTR-TASK-2-S4-T1 are announced once one is kept', () => {
    expect(opponentOf(secret, A)).toBeUndefined();

    expect(opponentOf(keepTask(secret, B, 'E02') as Room, A)).toBeDefined();
  });

  it('FTR-TASK-2-S5-T1 show the difficulty of the kept one, and nothing else', () => {
    expect(opponentOf(keepTask(secret, B, 'H02') as Room, A)).toEqual({ difficulty: 'hard' });
    expect(opponentOf(keepTask(secret, B, 'E02') as Room, A)).toEqual({ difficulty: 'easy' });
  });

  it('FTR-TASK-2-S6-T1 FTR-TASK-2-S12-T1 are the same to a player whichever they are', async () => {
    await fc.assert(
      fc.property(states, pair, (rooms, other) => {
        for (const room of rooms) {
          for (const viewer of [A, B]) {
            expect(opponentOf(room, viewer)).toEqual(allowed(room, viewer));
            expect(viewRoom(withOtherTasks(room, viewer, other), viewer)).toEqual(
              viewRoom(room, viewer),
            );
          }
        }
      }),
    );
  });

  it('FTR-TASK-2-S8-T1 never show how the opponent marked theirs', async () => {
    await fc.assert(
      fc.property(states, claims, (rooms, claim) => {
        for (const room of rooms) {
          for (const viewer of [A, B]) {
            if (room.players[1 - viewer]!.task === undefined) continue;
            const marked = change(room, 1 - viewer, { claim });
            expect(opponentOf(marked, viewer)).toEqual(allowed(room, viewer));
            expect(viewRoom(marked, viewer)).toEqual(viewRoom(room, viewer));
          }
        }
      }),
    );
  });
});

describe("the opponent's revealed tasks", () => {
  it('FTR-TASK-2-S13-T1 are shown as soon as they are dealt', () => {
    expect(opponentOf(revealed, A)).toEqual({ difficulty: null, dealt: ['E02', 'H02'] });
    expect(opponentOf(revealed, B)).toEqual({ difficulty: null, dealt: ['E01', 'H01'] });
  });

  it('FTR-TASK-2-S10-T1 show which one was kept', () => {
    expect(opponentOf(keepTask(revealed, B, 'H02') as Room, A)).toEqual({
      difficulty: 'hard',
      dealt: ['E02', 'H02'],
      kept: 'H02',
    });
  });

  it('FTR-TASK-2-S11-T1 show the claim to a player who has not marked theirs', () => {
    const kept = keepTask(keepTask(revealed, A, 'E01') as Room, B, 'H02') as Room;

    expect(opponentOf(change(kept, B, { claim: 'completed' }), A)).toMatchObject({
      claim: 'completed',
    });
    expect(opponentOf(change(kept, B, { claim: 'not-completed' }), A)).toMatchObject({
      claim: 'not-completed',
    });
  });
});
