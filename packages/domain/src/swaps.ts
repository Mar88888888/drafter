import { generateCards, type Card } from './cards.ts';
import type { RandomIndex } from './formation-choice.ts';
import type { Slot } from './picking.ts';
import type { Room, Squads } from './room.ts';

export type SwapRefusal =
  'not-player' | 'not-completed' | 'score-entered' | 'no-position' | 'no-request' | 'not-offered';

/** How the other player answers a swap request: with five cards to choose from, or one. */
export type SwapOffer = 'five' | 'one';

type Result = Slot | SwapRefusal;

interface PickedCard {
  slot: Slot;
  card: Card;
}

/** The picked card at a position, once both squads are full. `owner` is whose squad it is. */
function pickedAt(
  room: Room,
  viewer: number,
  squads: Squads,
  owner: number,
  index: number,
): PickedCard | SwapRefusal {
  if (!room.players[viewer]) return 'not-player';
  const full = [0, 1].every(
    (seat) => [...(squads[seat]?.values() ?? [])].filter(isPicked).length === 11,
  );
  if (!full) return 'not-completed';
  const slot = squads[owner]?.get(index);
  return slot && isPicked(slot) ? { slot, card: slot.offered[slot.picked]! } : 'no-position';
}

const isPicked = (slot: Slot): slot is Slot & { picked: number } => slot.picked !== undefined;

/** The position with another card picked, and no request left. */
function replace({ offered, picked }: Slot, card: Card): Slot {
  return { offered: offered.map((old, index) => (index === picked ? card : old)), picked: picked! };
}

/** The owner asks to swap one of their cards. Asking again changes nothing. */
export function requestSwap(room: Room, viewer: number, squads: Squads, slot: number): Result {
  const at = pickedAt(room, viewer, squads, viewer, slot);
  if (typeof at === 'string') return at;
  if (room.scoreEntered) return 'score-entered';
  return at.slot.swap ? at.slot : { ...at.slot, swap: {} };
}

/** The other player's request that waits for an answer. */
function waiting(room: Room, viewer: number, squads: Squads, slot: number) {
  const at = pickedAt(room, viewer, squads, 1 - viewer, slot);
  if (typeof at === 'string') return at;
  return at.slot.swap && !at.slot.swap.cards ? at : 'no-request';
}

/** The other player approves a request, with five cards to choose from or one random card. */
export function approveSwap(
  room: Room,
  viewer: number,
  squads: Squads,
  slot: number,
  offer: SwapOffer,
  random: RandomIndex,
): Result {
  const at = waiting(room, viewer, squads, slot);
  if (typeof at === 'string') return at;
  if (room.scoreEntered) return 'score-entered';
  const cards = generateCards(at.card.position, random, at.card);
  return offer === 'one' ? replace(at.slot, cards[0]!) : { ...at.slot, swap: { cards } };
}

export function refuseSwap(room: Room, viewer: number, squads: Squads, slot: number): Result {
  const at = waiting(room, viewer, squads, slot);
  if (typeof at === 'string') return at;
  return { offered: at.slot.offered, picked: at.slot.picked! };
}

/** The owner picks one of the five cards that were offered. */
export function takeSwapCard(
  room: Room,
  viewer: number,
  squads: Squads,
  slot: number,
  index: number,
): Result {
  const at = pickedAt(room, viewer, squads, viewer, slot);
  if (typeof at === 'string') return at;
  const cards = at.slot.swap?.cards;
  if (!cards) return 'no-request';
  const card = Number.isInteger(index) ? cards[index] : undefined;
  return card ? replace(at.slot, card) : 'not-offered';
}
