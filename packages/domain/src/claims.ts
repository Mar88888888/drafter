import type { Claim, Room } from './room.ts';

export type ClaimRefusal = 'not-player' | 'no-task' | 'score-not-final' | 'already-marked';

export const isClaim = (value: unknown): value is Claim =>
  value === 'completed' || value === 'not-completed';

/** The room with the viewer's own task marked. `viewer` is as in `viewRoom`. */
export function markTask(
  room: Room,
  viewer: number | undefined,
  claim: Claim,
): Room | ClaimRefusal {
  const marker = viewer === undefined ? undefined : room.players[viewer];
  if (!marker) return 'not-player';
  if (marker.task === undefined) return 'no-task';
  if (!room.finalScore) return 'score-not-final';
  if (marker.claim) return 'already-marked';
  return {
    ...room,
    players: room.players.map((player, seat) => (seat === viewer ? { ...player, claim } : player)),
  };
}
