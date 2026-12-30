import type { RandomIndex } from './formation-choice.ts';
import { mayDealTasks } from './lobby.ts';
import { areFull } from './picking.ts';
import type { Room, Squads } from './room.ts';
import { TASKS, type Task } from './task-list.ts';

export { TASKS, TASKS_VERSION, type Task } from './task-list.ts';

export type TaskRefusal =
  'not-player' | 'not-dealt' | 'already-kept' | 'score-entered' | 'not-offered';

/**
 * The room with one easy and one hard task dealt to each player, chosen separately. Null if it isn't
 * time to deal, or the tasks were dealt before.
 */
export function dealTasks(room: Room, squads: Squads, random: RandomIndex): Room | null {
  if (!mayDealTasks(room) || !areFull(squads)) return null;
  if (room.players.some(({ dealtTasks }) => dealtTasks)) return null;
  const any = (difficulty: Task['difficulty']) => {
    const tasks = TASKS.filter((task) => task.difficulty === difficulty);
    return tasks[random(tasks.length)]!.id;
  };
  return {
    ...room,
    players: room.players.map((player) => ({ ...player, dealtTasks: [any('easy'), any('hard')] })),
  };
}

/** The room with the task the viewer keeps. `viewer` is as in `viewRoom`. */
export function keepTask(room: Room, viewer: number | undefined, task: string): Room | TaskRefusal {
  const keeper = viewer === undefined ? undefined : room.players[viewer];
  if (!keeper) return 'not-player';
  if (!keeper.dealtTasks) return 'not-dealt';
  if (keeper.task !== undefined) return 'already-kept';
  if (room.scoreEntered) return 'score-entered';
  if (!keeper.dealtTasks.includes(task)) return 'not-offered';
  return {
    ...room,
    players: room.players.map((player, seat) => (seat === viewer ? { ...player, task } : player)),
  };
}
