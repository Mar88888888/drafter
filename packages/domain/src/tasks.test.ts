import { describe, expect, it } from 'vitest';
import { setTasks, startDraft } from './lobby.ts';
import type { Slot } from './picking.ts';
import { createRoom, joinRoom, viewRoom, type Room } from './room.ts';
import { dealTasks, keepTask, TASKS } from './tasks.ts';

let seed = 1;
const random = (count: number) => (seed = (seed * 48271) % 2147483647) % count;

const lobby = joinRoom(createRoom('Alex')!, 'Sam') as Room;
const drafting = startDraft(setTasks(lobby, 0, true) as Room, 0) as Room;

/** Squads with the given numbers of picked cards. The next position has cards but no pick. */
const squadsOf = (...counts: [number, number]) =>
  counts.map((count) => {
    const offered = [{ position: 'CB' as const, conditions: [] }];
    const slots = Array.from({ length: Math.min(count + 1, 11) }, (_, slot): [number, Slot] => [
      slot,
      slot < count ? { offered, picked: 0 } : { offered },
    ]);
    return new Map(slots);
  });

const deal = () => dealTasks(drafting, squadsOf(11, 11), random);

/** Alex was dealt E01 and H01, and Sam E02 and H02. */
const dealt: Room = {
  ...drafting,
  players: [
    { ...drafting.players[0]!, dealtTasks: ['E01', 'H01'] },
    { ...drafting.players[1]!, dealtTasks: ['E02', 'H02'] },
  ],
};

const own = (room: Room, viewer: number) => {
  const view = viewRoom(room, viewer);
  return view.status === 'player' ? view.tasks?.own : undefined;
};

describe('dealing tasks', () => {
  it('FTR-TASK-1-S5-T1 waits until both squads are full', () => {
    expect(dealTasks(drafting, squadsOf(11, 10), random)).toBeNull();
    expect(dealTasks(drafting, squadsOf(10, 11), random)).toBeNull();
    expect(own(drafting, 0)).toBeUndefined();

    expect(own(deal()!, 0)).toBeDefined();
  });

  it('FTR-TASK-1-S9-T1 gives each player one easy and one hard task', () => {
    const difficultyOf = (id: string) => TASKS.find((task) => task.id === id)?.difficulty;
    for (let round = 0; round < 100; round += 1) {
      const room = deal()!;
      for (const viewer of [0, 1]) {
        const { dealt: ids, kept } = own(room, viewer)!;
        expect(ids.map(difficultyOf)).toEqual(['easy', 'hard']);
        expect(kept).toBeNull();
      }
    }
  });

  it('FTR-TASK-1-S9-T1 never deals again', () => {
    expect(dealTasks(deal()!, squadsOf(11, 11), random)).toBeNull();
  });

  it('FTR-TASK-6-S4-T1 deals nothing while tasks are off', () => {
    const off = startDraft(lobby, 0) as Room;

    expect(dealTasks(off, squadsOf(11, 11), random)).toBeNull();
  });
});

describe('keeping a task', () => {
  it("FTR-TASK-1-S10-T1 makes it the player's only task", () => {
    const room = keepTask(dealt, 0, 'H01') as Room;

    expect(own(room, 0)).toEqual({ dealt: ['E01', 'H01'], kept: 'H01' });
    expect(own(room, 1)).toEqual({ dealt: ['E02', 'H02'], kept: null });
  });

  it('FTR-TASK-1-S10-T2 is rejected for a task the player was not dealt', () => {
    expect(keepTask(dealt, 0, 'H02')).toBe('not-offered');
    expect(keepTask(dealt, 0, 'nonsense')).toBe('not-offered');
    expect(keepTask(drafting, 0, 'E01')).toBe('not-dealt');
    expect(keepTask(dealt, undefined, 'E01')).toBe('not-player');
  });

  it('FTR-TASK-1-S6-T1 is rejected once the player has kept one', () => {
    const room = keepTask(dealt, 0, 'E01') as Room;

    expect(keepTask(room, 0, 'H01')).toBe('already-kept');
    expect(own(room, 0)!.kept).toBe('E01');
  });

  it('FTR-TASK-1-S7-T1 is rejected once a score has been entered', () => {
    const room = { ...dealt, scoreEntered: true };

    expect(keepTask(room, 0, 'E01')).toBe('score-entered');
    expect(own(room, 0)!.kept).toBeNull();
  });
});

describe('the list of tasks', () => {
  it('FTR-TASK-1-S11-T1 has only easy and hard ones', () => {
    const idsOf = (letter: string) =>
      Array.from({ length: 12 }, (_, index) => `${letter}${String(index + 1).padStart(2, '0')}`);

    expect(TASKS.map(({ id }) => id)).toEqual([...idsOf('E'), ...idsOf('H')]);
    for (const { id, difficulty } of TASKS) {
      expect(difficulty).toBe(id.startsWith('E') ? 'easy' : 'hard');
    }
  });
});
