import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { startDraft } from './lobby.ts';
import type { Slot } from './picking.ts';
import type { ResultView } from './result.ts';
import { createRoom, joinRoom, viewRoom, type Claim, type Room } from './room.ts';
import { confirmScore, enterScore, type StoredScore } from './score.ts';

const A = 0;
const B = 1;

const started = startDraft(joinRoom(createRoom('Alex')!, 'Sam') as Room, A) as Room;

type Marked = readonly [task: string, claim?: Claim];
const EASY_DONE: Marked = ['E01', 'completed'];
const HARD_DONE: Marked = ['H01', 'completed'];
const EASY_FAILED: Marked = ['E01', 'not-completed'];
const HARD_FAILED: Marked = ['H01', 'not-completed'];

/** A room with a final score, and tasks if the players have any. */
function room(goals: [number, number], tasks?: [Marked, Marked], shootout?: 0 | 1): Room {
  const finalScore: StoredScore = { goals, ...(shootout !== undefined && { shootout }) };
  return {
    ...started,
    scoreEntered: true,
    finalScore,
    tasksOn: tasks !== undefined,
    players: started.players.map((player, seat) => {
      if (!tasks) return player;
      const [task, claim] = tasks[seat]!;
      return { ...player, dealtTasks: ['E01', 'H01'], task, ...(claim && { claim }) };
    }),
  };
}

const resultOf = (from: Room, viewer = A) => {
  const view = viewRoom(from, viewer);
  return view.status === 'player' ? view.result : undefined;
};
const totals = (result: ResultView | undefined) => [result?.own.total, result?.opponent.total];

describe('the result', () => {
  it('FTR-MATCH-2-S8-T1 is not there until every task is marked', () => {
    for (const viewer of [A, B]) {
      expect(resultOf(room([2, 1], [EASY_DONE, ['H01']]), viewer)).toBeUndefined();
      expect(resultOf(room([2, 1], [['E01'], HARD_FAILED]), viewer)).toBeUndefined();
      expect(resultOf(room([2, 1], [EASY_DONE, HARD_FAILED]), viewer)).toBeDefined();
    }
  });

  it('FTR-MATCH-2-S8-T2 is there without tasks once the score is final', () => {
    expect(resultOf(started)).toBeUndefined();
    expect(resultOf(room([2, 1]))).toBeDefined();
  });

  it('FTR-MATCH-2-S11-T1 is calculated again after a correction', () => {
    const offered = [{ position: 'CB' as const, conditions: [] }];
    const squads = [A, B].map(
      () =>
        new Map(
          Array.from({ length: 11 }, (_, slot): [number, Slot] => [slot, { offered, picked: 0 }]),
        ),
    );
    const before = room([2, 1], [EASY_DONE, EASY_FAILED]);
    const proposed = enterScore(before, B, squads, { own: 2, opponent: 2 }) as Room;
    expect(totals(resultOf(proposed))).toEqual([3, 1]);

    const corrected = confirmScore(proposed, A, { own: 2, opponent: 2 }) as Room;

    expect(totals(resultOf(corrected))).toEqual([3, 2]);
  });

  it('FTR-MATCH-2-S12-T1 is the final score without extra goals', () => {
    expect(totals(resultOf(room([2, 1], [EASY_FAILED, HARD_FAILED])))).toEqual([2, 1]);
    expect(totals(resultOf(room([2, 1])))).toEqual([2, 1]);
  });

  it('FTR-MATCH-2-S13-T1 has 1 extra goal for an easy task', () => {
    const result = resultOf(room([1, 1], [EASY_DONE, HARD_FAILED]));

    expect(result!.own).toEqual({ scored: 1, task: 1, shootout: 0, total: 2 });
    expect(result!.opponent).toEqual({ scored: 1, task: 0, shootout: 0, total: 1 });
  });

  it('FTR-MATCH-2-S14-T1 FTR-MATCH-2-S17-T1 has 3 extra goals for a hard task, which can turn a loss into a win', () => {
    const lost = room([1, 2], [HARD_DONE, EASY_FAILED]);

    expect(resultOf(lost, A)).toEqual({
      own: { scored: 1, task: 3, shootout: 0, total: 4 },
      opponent: { scored: 2, task: 0, shootout: 0, total: 2 },
      winner: 'own',
    });
    expect(resultOf(lost, B)!.winner).toBe('opponent');
  });

  it('FTR-MATCH-2-S15-T1 has no extra goals for a task that was not completed', () => {
    expect(resultOf(room([0, 0], [HARD_FAILED, EASY_FAILED]))!.own.task).toBe(0);
  });

  it('FTR-MATCH-2-S16-T1 has 1 extra goal for a won shoot-out', () => {
    const result = resultOf(room([1, 1], [HARD_FAILED, EASY_FAILED], A));

    expect(result!.own).toEqual({ scored: 1, task: 0, shootout: 1, total: 2 });
    expect(result!.opponent.total).toBe(1);
    expect(result!.winner).toBe('own');
  });

  it('FTR-MATCH-2-S16-T2 FTR-MATCH-2-S17-T2 is a draw when an easy task makes up for the shoot-out', () => {
    const result = resultOf(room([1, 1], [HARD_FAILED, EASY_DONE], A));

    expect(totals(result)).toEqual([2, 2]);
    expect(result!.winner).toBeNull();
  });

  it('FTR-MATCH-2-S12-T1 always adds up, and is the same for both players', async () => {
    const goals = fc.nat(99);
    const scores = fc.oneof(
      fc.record({ a: goals, b: goals, shootout: fc.constant(undefined) }),
      fc.record({ a: goals, shootout: fc.constantFrom(A, B) }).map((level) => ({
        ...level,
        b: level.a,
      })),
    );
    const marked = fc.constantFrom(EASY_DONE, HARD_DONE, EASY_FAILED, HARD_FAILED);
    const extra = ([task, claim]: Marked) =>
      claim === 'completed' ? (task.startsWith('E') ? 1 : 3) : 0;

    await fc.assert(
      fc.property(scores, fc.option(fc.tuple(marked, marked)), ({ a, b, shootout }, tasks) => {
        const played = room([a, b], tasks ?? undefined, shootout);
        const alex = a + (tasks ? extra(tasks[A]) : 0) + (shootout === A ? 1 : 0);
        const sam = b + (tasks ? extra(tasks[B]) : 0) + (shootout === B ? 1 : 0);

        expect(totals(resultOf(played, A))).toEqual([alex, sam]);
        expect(totals(resultOf(played, B))).toEqual([sam, alex]);
      }),
    );
  });
});
