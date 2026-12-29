import type { Room } from './room.ts';

/** Whose squad each player drafts: their own, or the other player's. */
export type DraftMode = 'own' | 'opponent';

export type ModeRefusal = 'not-creator' | 'started';
export type StartRefusal = 'not-creator' | 'started' | 'no-opponent';

const CREATOR = 0;

export const isDraftMode = (value: unknown): value is DraftMode =>
  value === 'own' || value === 'opponent';

/** The room with the chosen mode. `viewer` is as in `viewRoom`. */
export function changeMode(
  room: Room,
  viewer: number | undefined,
  mode: DraftMode,
): Room | ModeRefusal {
  if (viewer !== CREATOR) return 'not-creator';
  return room.started ? 'started' : { ...room, mode };
}

/** The room with its draft started. */
export function startDraft(room: Room, viewer: number | undefined): Room | StartRefusal {
  if (viewer !== CREATOR) return 'not-creator';
  if (room.started) return 'started';
  return room.players.length < 2 ? 'no-opponent' : { ...room, started: true };
}

export type TaskVisibilityRefusal = ModeRefusal | 'tasks-off';

/** The room with tasks on or off. The choice between secret and revealed is kept either way. */
export function setTasks(room: Room, viewer: number | undefined, on: boolean): Room | ModeRefusal {
  if (viewer !== CREATOR) return 'not-creator';
  return room.started ? 'started' : { ...room, tasksOn: on };
}

/** The room with secret or revealed tasks. */
export function setTaskVisibility(
  room: Room,
  viewer: number | undefined,
  revealed: boolean,
): Room | TaskVisibilityRefusal {
  if (viewer !== CREATOR) return 'not-creator';
  if (room.started) return 'started';
  return room.tasksOn ? { ...room, tasksRevealed: revealed } : 'tasks-off';
}

/** Whether this room's players get tasks at all. */
export function mayDealTasks(room: Room): boolean {
  return room.tasksOn === true;
}
