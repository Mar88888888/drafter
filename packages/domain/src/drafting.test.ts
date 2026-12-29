import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { chooseFormation, dealFormations } from './formation-choice.ts';
import { changeMode, startDraft, type DraftMode } from './lobby.ts';
import { draftedSeat, offerCards, pickCard, type Slot } from './picking.ts';
import { createRoom, joinRoom, viewRoom, type Room, type Squads } from './room.ts';

let seed = 1;
const random = (count: number) => (seed = (seed * 48271) % 2147483647) % count;

function drafting(mode: DraftMode): Room {
  const full = joinRoom(createRoom('Alex')!, 'Sam') as Room;
  let room = dealFormations(startDraft(changeMode(full, 0, mode) as Room, 0) as Room, () => 0);
  for (const seat of [0, 1]) {
    room = chooseFormation(room, seat, room.players[seat]!.offeredFormations![0]!) as Room;
  }
  return room;
}

const emptySquads = () => [new Map<number, Slot>(), new Map<number, Slot>()];

/** The viewer deals and picks the first card for a position of the squad they draft. */
function fill(room: Room, squads: Map<number, Slot>[], viewer: number, slot: number) {
  const squad = squads[draftedSeat(room, viewer)]!;
  const offered = offerCards(room, viewer, slot, squad.get(slot), random) as Slot;
  squad.set(slot, pickCard(room, viewer, offered, 0) as Slot);
}

function fillAll(room: Room, squads: Map<number, Slot>[], viewer: number, count = 11) {
  for (let slot = 0; slot < count; slot += 1) fill(room, squads, viewer, slot);
}

const draftView = (room: Room, viewer: number, squads: Squads) => {
  const view = viewRoom(room, viewer, new Set(), squads);
  return view.status === 'player' ? view.draft! : undefined;
};

const modes = fc.constantFrom<DraftMode>('own', 'opponent');
const actions = fc.array(
  fc.record({ viewer: fc.constantFrom(0, 1), slot: fc.nat(10), pick: fc.boolean() }),
  { maxLength: 40 },
);

describe('drafting in parallel', () => {
  it('FTR-DRAFT-1-S12-T1 never shows a pick by the other player before both squads are full', async () => {
    await fc.assert(
      fc.property(modes, actions, (mode, steps) => {
        const room = drafting(mode);
        const squads = emptySquads();
        for (const { viewer, slot, pick } of steps) {
          const squad = squads[draftedSeat(room, viewer)]!;
          const next = pick
            ? pickCard(room, viewer, squad.get(slot), 0)
            : offerCards(room, viewer, slot, squad.get(slot), random);
          if (typeof next !== 'string') squad.set(slot, next);

          for (const looking of [0, 1]) {
            // What a player is sent is the same as if the other player had done nothing.
            const mine = draftedSeat(room, looking);
            const alone = squads.map((other, seat) => (seat === mine ? other : new Map()));
            expect(draftView(room, looking, squads)).toEqual(draftView(room, looking, alone));
          }
        }
      }),
    );
  });

  it('FTR-DRAFT-1-S13-T1 shows both players both squads once both have 11 cards', () => {
    for (const mode of ['own', 'opponent'] as const) {
      const room = drafting(mode);
      const squads = emptySquads();
      fillAll(room, squads, 0);
      fillAll(room, squads, 1, 10);
      expect(draftView(room, 0, squads)!.completed).toBeUndefined();
      expect(draftView(room, 1, squads)!.completed).toBeUndefined();

      fill(room, squads, 1, 10);

      const cardsOf = (seat: number) =>
        Array.from({ length: 11 }, (_, slot) => squads[seat]!.get(slot)!.offered[0]);
      for (const viewer of [0, 1]) {
        const { completed } = draftView(room, viewer, squads)!;
        expect(completed!.own).toEqual({
          formation: room.players[viewer]!.formation,
          cards: cardsOf(viewer),
        });
        expect(completed!.opponent).toEqual({
          formation: room.players[1 - viewer]!.formation,
          cards: cardsOf(1 - viewer),
        });
      }
    }
  });
});
