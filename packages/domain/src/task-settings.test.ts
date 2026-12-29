import { describe, expect, it } from 'vitest';
import { mayDealTasks, setTasks, setTaskVisibility, startDraft } from './lobby.ts';
import { createRoom, joinRoom, viewRoom, type Room } from './room.ts';

const CREATOR = 0;
const SECOND = 1;

const full = joinRoom(createRoom('Alex')!, 'Sam') as Room;
const on = setTasks(full, CREATOR, true) as Room;
const started = (room: Room) => startDraft(room, CREATOR) as Room;

const seen = (room: Room, viewer: number) => {
  const view = viewRoom(room, viewer);
  return view.status === 'player' ? view.tasks : 'not a player';
};

describe('the task settings', () => {
  it('FTR-TASK-6-S1-T1 are off for a new room', () => {
    expect(seen(createRoom('Alex')!, CREATOR)).toBeUndefined();
  });

  it('FTR-TASK-6-S2-T1 let the creator turn tasks on, which both players see', () => {
    expect(seen(on, CREATOR)).toBeDefined();
    expect(seen(on, SECOND)).toBeDefined();
    expect(seen(setTasks(on, CREATOR, false) as Room, SECOND)).toBeUndefined();
  });

  it('FTR-TASK-6-S2-T2 reject turning tasks on or off once the draft has started', () => {
    expect(setTasks(started(full), CREATOR, true)).toBe('started');
    expect(setTasks(started(on), CREATOR, false)).toBe('started');
  });

  it('FTR-TASK-6-S3-T1 reject a change from the second player', () => {
    expect(setTasks(full, SECOND, true)).toBe('not-creator');
    expect(setTasks(full, undefined, true)).toBe('not-creator');
  });

  it('FTR-TASK-6-S4-T1 deal no task while tasks are off', () => {
    expect(mayDealTasks(started(full))).toBe(false);
    expect(mayDealTasks(started(on))).toBe(true);
  });

  it('FTR-TASK-6-S5-T1 make tasks secret when they are first turned on', () => {
    expect(seen(on, CREATOR)).toEqual({ revealed: false });
  });

  it('FTR-TASK-6-S6-T1 let the creator choose revealed tasks, which both players see', () => {
    const revealed = setTaskVisibility(on, CREATOR, true) as Room;

    expect(seen(revealed, CREATOR)).toEqual({ revealed: true });
    expect(seen(revealed, SECOND)).toEqual({ revealed: true });
    expect(setTaskVisibility(full, CREATOR, true)).toBe('tasks-off');
  });

  it('FTR-TASK-6-S6-T2 reject a change of visibility once the draft has started', () => {
    expect(setTaskVisibility(started(on), CREATOR, true)).toBe('started');
  });

  it('FTR-TASK-6-S7-T1 reject a change of visibility from the second player', () => {
    expect(setTaskVisibility(on, SECOND, true)).toBe('not-creator');
  });
});
