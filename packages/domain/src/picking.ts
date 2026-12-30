import { generateCards, type Card } from './cards.ts';
import { squadPickRefusal, type RandomIndex } from './formation-choice.ts';
import { FORMATIONS } from './formations.ts';
import type { Room, Squads } from './room.ts';

/** One position of a squad: the cards offered for it, and which of them was picked. */
export interface Slot {
  offered: readonly Card[];
  /** An open swap request. `cards` are there once it was approved with five. */
  swap?: { cards?: readonly Card[] };
  picked?: number;
}

/** What the drafter sees of a position: the cards to choose from, or the one picked. */
export interface SlotView {
  offered?: readonly Card[];
  card?: Card;
}

export type PickRefusal =
  'not-player' | 'not-started' | 'no-formation' | 'no-position' | 'filled' | 'not-offered';

/** Whose squad the viewer drafts. */
export function draftedSeat(room: Room, viewer: number): number {
  return room.mode === 'own' ? viewer : 1 - viewer;
}

export const isPicked = (slot: Slot): slot is Slot & { picked: number } =>
  slot.picked !== undefined;

/** Whether both squads have 11 rule cards. */
export function areFull(squads: Squads): boolean {
  return [0, 1].every((seat) => [...(squads[seat]?.values() ?? [])].filter(isPicked).length === 11);
}

function positionAt(room: Room, viewer: number | undefined, slot: number) {
  if (viewer === undefined || !room.players[viewer]) return 'not-player';
  if (!room.started) return 'not-started';
  const owner = draftedSeat(room, viewer);
  const refusal = squadPickRefusal(room, owner);
  if (refusal) return refusal;
  const formation = FORMATIONS.find(({ id }) => id === room.players[owner]!.formation);
  return { position: formation?.positions[slot] };
}

/** The cards for a position of the squad the viewer drafts. Once offered, they stay the same. */
export function offerCards(
  room: Room,
  viewer: number | undefined,
  slot: number,
  current: Slot | undefined,
  random: RandomIndex,
): Slot | PickRefusal {
  const at = positionAt(room, viewer, slot);
  if (typeof at === 'string') return at;
  if (at.position === undefined) return 'no-position';
  if (current?.picked !== undefined) return 'filled';
  return current ?? { offered: generateCards(at.position, random) };
}

/** The position with one of its offered cards picked. */
export function pickCard(
  room: Room,
  viewer: number | undefined,
  current: Slot | undefined,
  index: number,
): Slot | PickRefusal {
  // Which position it is doesn't matter here: cards were only ever offered for real ones.
  const at = positionAt(room, viewer, 0);
  if (typeof at === 'string') return at;
  if (current?.picked !== undefined) return 'filled';
  if (!current || !Number.isInteger(index) || !current.offered[index]) return 'not-offered';
  return { ...current, picked: index };
}
