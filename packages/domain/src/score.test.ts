import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { startDraft } from './lobby.ts';
import type { Slot } from './picking.ts';
import { createRoom, joinRoom, viewRoom, type Room } from './room.ts';
import { confirmScore, enterScore, type Score } from './score.ts';
import { keepTask } from './tasks.ts';

const A = 0;
const B = 1;

const lobby = joinRoom(createRoom('Alex')!, 'Sam') as Room;
const room = startDraft(lobby, A) as Room;

const squadsOf = (...counts: [number, number]) =>
  counts.map((count) => {
    const offered = [{ position: 'CB' as const, conditions: [] }];
    return new Map(
      Array.from({ length: count }, (_, slot): [number, Slot] => [slot, { offered, picked: 0 }]),
    );
  });
const full = squadsOf(11, 11);

/** A room with tasks on, where both players were dealt theirs. */
const withTasks: Room = {
  ...room,
  tasksOn: true,
  players: room.players.map((player) => ({ ...player, dealtTasks: ['E01', 'H01'] })),
};

const score = (own: number, opponent: number, shootout?: Score['shootout']): Score => ({
  own,
  opponent,
  ...(shootout && { shootout }),
});

const enter = (from: Room, viewer: number, entry: Score) => enterScore(from, viewer, full, entry);
const entered = (from: Room, viewer: number, entry: Score) => enter(from, viewer, entry) as Room;
const confirmed = (from: Room, viewer: number, entry: Score) =>
  confirmScore(from, viewer, entry) as Room;

const seen = (from: Room, viewer: number, squads = full) => {
  const view = viewRoom(from, viewer, new Set(), squads);
  return view.status === 'player' ? view.score : undefined;
};

/** 2-1 for Alex, entered by Alex and confirmed by Sam. */
const final = () => confirmed(entered(room, A, score(2, 1)), B, score(1, 2));

describe('entering a score', () => {
  it('FTR-MATCH-1-S2-T1 can be done by the second player, and both see it', () => {
    const next = entered(room, B, score(2, 1));

    expect(seen(room, A)).toEqual({ final: null, entered: null });
    expect(seen(next, B)).toEqual({ final: null, entered: { score: score(2, 1), byYou: true } });
    expect(seen(next, A)).toEqual({ final: null, entered: { score: score(1, 2), byYou: false } });
    expect(enterScore(room, undefined, full, score(2, 1))).toBe('not-player');
  });

  it('FTR-MATCH-1-S4-T1 replaces the other score with a different one', () => {
    const next = entered(entered(room, A, score(2, 1)), B, score(2, 2));

    expect(seen(next, A)).toEqual({ final: null, entered: { score: score(2, 2), byYou: false } });
    // The shoot-out is part of the score.
    const shootout = entered(next, A, score(2, 2, 'own'));
    expect(seen(shootout, B)!.entered).toEqual({
      score: score(2, 2, 'opponent'),
      byYou: false,
    });
  });

  it('FTR-MATCH-1-S6-T1 is rejected until both squads are full', () => {
    for (const squads of [squadsOf(11, 10), squadsOf(10, 11)]) {
      expect(enterScore(room, A, squads, score(2, 1))).toBe('not-completed');
      expect(seen(room, A, squads)).toBeUndefined();
    }
    expect(enter(room, A, score(2, 1))).toBeTypeOf('object');
  });

  it('FTR-MATCH-1-S7-T1 is rejected while a player has not kept a task', () => {
    const one = keepTask(withTasks, A, 'E01') as Room;

    expect(enter(one, A, score(2, 1))).toBe('task-missing');
    expect(enter(one, B, score(2, 1))).toBe('task-missing');
    expect(seen(one, A)).toBeUndefined();
  });

  it('FTR-MATCH-1-S7-T2 is accepted once both players have kept a task', () => {
    const both = keepTask(keepTask(withTasks, A, 'E01') as Room, B, 'H01') as Room;

    expect(seen(entered(both, A, score(2, 1)), A)!.entered!.score).toEqual(score(2, 1));
  });

  it('FTR-MATCH-1-S8-T1 is rejected for goals that are not a whole number from 0 to 99', () => {
    for (const wrong of [100, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(enter(room, A, score(wrong, 0))).toBe('invalid-score');
      expect(enter(room, A, score(0, wrong))).toBe('invalid-score');
    }
  });

  it('FTR-MATCH-1-S8-T2 is accepted for 0-99', () => {
    expect(seen(entered(room, A, score(0, 99)), A)!.entered!.score).toEqual(score(0, 99));
  });

  it('FTR-MATCH-1-S9-T1 takes the winner of a shoot-out with a level score', () => {
    const next = entered(room, A, score(1, 1, 'opponent'));

    expect(seen(next, A)!.entered!.score).toEqual(score(1, 1, 'opponent'));
    expect(seen(next, B)!.entered!.score).toEqual(score(1, 1, 'own'));
  });

  it('FTR-MATCH-1-S9-T2 takes a level score without a shoot-out', () => {
    expect(seen(entered(room, A, score(1, 1)), A)!.entered!.score).toEqual(score(1, 1));
  });

  it('FTR-MATCH-1-S10-T1 is rejected with a shoot-out winner if it is not level', () => {
    expect(enter(room, A, score(2, 1, 'own'))).toBe('invalid-score');
  });

  it('FTR-DRAFT-5-S3-T1 marks the room, so that no more cards are swapped', () => {
    expect(entered(room, A, score(2, 1)).scoreEntered).toBe(true);
  });
});

describe('a final score', () => {
  it('FTR-MATCH-1-S1-T1 FTR-MATCH-1-S3-T1 needs only the other player to confirm it', () => {
    expect(seen(final(), A)).toEqual({ final: score(2, 1), entered: null });
    expect(seen(final(), B)).toEqual({ final: score(1, 2), entered: null });
  });

  it('FTR-MATCH-1-S1-T2 is not there after one player entered it', () => {
    const one = entered(room, A, score(2, 1));

    expect(seen(one, A)).toEqual({ final: null, entered: { score: score(2, 1), byYou: true } });
    expect(confirmScore(one, A, score(2, 1))).toBe('own-score');
    expect(seen(entered(one, A, score(2, 1)), A)!.final).toBeNull();
  });

  it('FTR-MATCH-1-S3-T2 is there when both players enter the same', () => {
    const next = entered(entered(room, A, score(2, 1)), B, score(1, 2));

    expect(seen(next, A)).toEqual({ final: score(2, 1), entered: null });
  });

  it('FTR-MATCH-1-S5-T1 does not come from confirming a replaced score', () => {
    const next = entered(entered(room, A, score(2, 1)), B, score(2, 2));

    expect(confirmScore(next, B, score(1, 2))).toBe('outdated');
    expect(confirmScore(next, A, score(2, 1))).toBe('outdated');
    expect(confirmScore(room, A, score(2, 1))).toBe('outdated');
    expect(confirmScore(next, undefined, score(2, 2))).toBe('not-player');
    expect(seen(next, A)!.entered).toEqual({ score: score(2, 2), byYou: false });
  });

  it('FTR-MATCH-1-S11-T1 FTR-MATCH-1-S12-T1 stays while a correction waits', () => {
    const next = entered(final(), B, score(2, 2));

    expect(seen(next, A)).toEqual({
      final: score(2, 1),
      entered: { score: score(2, 2), byYou: false },
    });
    expect(seen(next, B)).toEqual({
      final: score(1, 2),
      entered: { score: score(2, 2), byYou: true },
    });
  });

  it('FTR-MATCH-1-S12-T2 is replaced once the correction is confirmed', () => {
    const next = confirmed(entered(final(), B, score(2, 2)), A, score(2, 2));

    expect(seen(next, A)).toEqual({ final: score(2, 2), entered: null });
  });

  it('FTR-MATCH-1-S11-T1 is not corrected by entering the same score again', () => {
    expect(seen(entered(final(), B, score(1, 2)), A)).toEqual({
      final: score(2, 1),
      entered: null,
    });
  });

  it('FTR-MATCH-1-S1-T1 is always one that both players entered or confirmed', async () => {
    // Few different scores, so that the players often agree.
    const scores = fc.constantFrom(
      score(1, 1),
      score(1, 1, 'own'),
      score(1, 1, 'opponent'),
      score(2, 1),
      score(1, 2),
    );
    const steps = fc.array(
      fc.record({ viewer: fc.constantFrom(A, B), entry: scores, confirm: fc.boolean() }),
      { maxLength: 12 },
    );
    const mirrored = ({ own, opponent, shootout }: Score) =>
      score(opponent, own, shootout && (shootout === 'own' ? 'opponent' : 'own'));
    /** The score as Alex sees it, in words. */
    const key = (viewer: number, entry: Score) =>
      JSON.stringify(viewer === A ? entry : mirrored(entry));
    let finals = 0;

    await fc.assert(
      fc.property(steps, (actions) => {
        const agreed = [new Set<string>(), new Set<string>()];
        let current = room;
        for (const { viewer, entry, confirm } of actions) {
          const next = confirm
            ? confirmScore(current, viewer, entry)
            : enter(current, viewer, entry);
          if (typeof next !== 'string') {
            current = next;
            agreed[viewer]!.add(key(viewer, entry));
          }
          const { final: result } = seen(current, A)!;
          if (!result) continue;
          finals += 1;
          for (const theirs of agreed) expect([...theirs]).toContain(key(A, result));
        }
      }),
    );
    // Otherwise the property would hold without ever being checked.
    expect(finals).toBeGreaterThan(0);
  });
});
