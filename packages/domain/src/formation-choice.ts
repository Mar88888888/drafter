import { FORMATIONS } from './formations.ts';
import type { Room } from './room.ts';

const OFFERS = 5;

export type FormationRefusal = 'not-player' | 'not-started' | 'already-chosen' | 'not-offered';

/** `randomIndex(count)` returns a whole number from 0 up to, but not including, `count`. */
export type RandomIndex = (count: number) => number;

function offer(randomIndex: RandomIndex): string[] {
  const left = FORMATIONS.map((formation) => formation.id);
  return Array.from({ length: OFFERS }, () => left.splice(randomIndex(left.length), 1)[0]!);
}

/** The room with five formations offered to each player, chosen separately. */
export function dealFormations(room: Room, randomIndex: RandomIndex): Room {
  return {
    ...room,
    players: room.players.map((player) => ({ ...player, offeredFormations: offer(randomIndex) })),
  };
}

/** The room with the viewer's formation chosen. `viewer` is as in `viewRoom`. */
export function chooseFormation(
  room: Room,
  viewer: number | undefined,
  formation: string,
): Room | FormationRefusal {
  const chooser = viewer === undefined ? undefined : room.players[viewer];
  if (!chooser) return 'not-player';
  if (!room.started) return 'not-started';
  if (chooser.formation !== undefined) return 'already-chosen';
  if (!chooser.offeredFormations?.includes(formation)) return 'not-offered';
  return {
    ...room,
    players: room.players.map((player, seat) =>
      seat === viewer ? { ...player, formation } : player,
    ),
  };
}

/** Why no rule card can be picked for the squad of the player at `owner`, or null if it can. */
export function squadPickRefusal(room: Room, owner: number): 'no-formation' | null {
  return room.players[owner]?.formation === undefined ? 'no-formation' : null;
}
