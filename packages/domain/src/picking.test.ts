import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { chooseFormation, dealFormations } from './formation-choice.ts';
import { changeMode, startDraft, type DraftMode } from './lobby.ts';
import { offerCards, pickCard, type Slot } from './picking.ts';
import { createRoom, joinRoom, type Room } from './room.ts';

const first = () => 0;
let seed = 0;
/** Different numbers on every call, the same in every run. */
const random = (count: number) => (seed = (seed * 48271 + 1) % 2147483647) % count;

function drafting(mode: DraftMode = 'own', chosen = true): Room {
  const full = joinRoom(createRoom('Alex')!, 'Sam') as Room;
  let room = dealFormations(startDraft(changeMode(full, 0, mode) as Room, 0) as Room, first);
  if (chosen) {
    for (const seat of [0, 1]) {
      room = chooseFormation(room, seat, room.players[seat]!.offeredFormations![0]!) as Room;
    }
  }
  return room;
}

const offered = (room: Room, slot: number, current?: Slot) =>
  offerCards(room, 0, slot, current, random) as Slot;

describe('picking a rule card', () => {
  it('FTR-DRAFT-2-S4-T1 offers cards for whichever empty position is chosen', () => {
    // The goalkeeper is first in every formation, and the last position is a forward or winger.
    const room = drafting();

    expect(offered(room, 0).offered.every((card) => card.position === 'GK')).toBe(true);
    expect(offered(room, 10).offered.every((card) => card.position !== 'GK')).toBe(true);
    expect(offerCards(room, 0, 11, undefined, random)).toBe('no-position');
  });

  it('FTR-DRAFT-2-S6-T1 keeps the cards of a position until one is picked', () => {
    const room = drafting();
    const slot = offered(room, 3);

    expect(offered(room, 3, slot)).toEqual(slot);
  });

  it('FTR-DRAFT-2-S7-T1 rejects a card that is not one of the five', () => {
    const room = drafting();
    const slot = offered(room, 3);

    expect(pickCard(room, 0, slot, 5)).toBe('not-offered');
    expect(pickCard(room, 0, slot, -1)).toBe('not-offered');
    expect(pickCard(room, 0, undefined, 0)).toBe('not-offered');
  });

  it('FTR-DRAFT-2-S8-T1 rejects a second card for a position', () => {
    const room = drafting();
    const picked = pickCard(room, 0, offered(room, 3), 2) as Slot;

    expect(picked.picked).toBe(2);
    expect(pickCard(room, 0, picked, 1)).toBe('filled');
    expect(offerCards(room, 0, 3, picked, random)).toBe('filled');
  });

  it('FTR-DRAFT-2-S8-T1 never gives a squad more than 11 rule cards', async () => {
    const action = fc.record({
      slot: fc.integer({ min: -2, max: 14 }),
      index: fc.integer({ min: -2, max: 7 }),
      pick: fc.boolean(),
    });

    await fc.assert(
      fc.property(fc.array(action, { maxLength: 60 }), (actions) => {
        const room = drafting();
        const squad = new Map<number, Slot>();
        for (const { slot, index, pick } of actions) {
          const next = pick
            ? pickCard(room, 0, squad.get(slot), index)
            : offerCards(room, 0, slot, squad.get(slot), random);
          if (typeof next !== 'string') squad.set(slot, next);
        }
        const cards = [...squad.values()].filter((slot) => slot.picked !== undefined);
        expect(cards.length).toBeLessThanOrEqual(11);
      }),
    );
  });

  it("FTR-DRAFT-4-S4-T1 deals nothing until the squad's owner has a formation", () => {
    expect(offerCards(drafting('own', false), 0, 0, undefined, random)).toBe('no-formation');
    expect(offerCards(drafting('opponent', false), 0, 0, undefined, random)).toBe('no-formation');
  });
});
