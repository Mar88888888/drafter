import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Card } from './cards.ts';
import { chooseFormation, dealFormations } from './formation-choice.ts';
import { startDraft } from './lobby.ts';
import { offerCards, pickCard, type Slot } from './picking.ts';
import { createRoom, joinRoom, type Room } from './room.ts';
import { approveSwap, refuseSwap, requestSwap, takeSwapCard } from './swaps.ts';

let seed = 1;
const random = (count: number) => (seed = (seed * 48271) % 2147483647) % count;

function drafting(): Room {
  const full = joinRoom(createRoom('Alex')!, 'Sam') as Room;
  let room = dealFormations(startDraft(full, 0) as Room, () => 0);
  for (const seat of [0, 1]) {
    room = chooseFormation(room, seat, room.players[seat]!.offeredFormations![0]!) as Room;
  }
  return room;
}

/** Both squads in own-team mode, with the given numbers of picked cards. */
function squadsOf(room: Room, ...counts: [number, number]) {
  return counts.map((count, seat) => {
    const squad = new Map<number, Slot>();
    for (let slot = 0; slot < count; slot += 1) {
      const offered = offerCards(room, seat, slot, undefined, random) as Slot;
      squad.set(slot, pickCard(room, seat, offered, 0) as Slot);
    }
    return squad;
  });
}

function completed() {
  const room = drafting();
  return { room, squads: squadsOf(room, 11, 11) };
}

const cardAt = (squad: Map<number, Slot>, slot: number) => {
  const { offered, picked } = squad.get(slot)!;
  return offered[picked!]!;
};

const written = (card: Card) =>
  card.conditions.map((condition) => JSON.stringify(condition)).join();

/** Player 0 asks to swap a card, which the returned squads remember. */
function asked(slot = 3) {
  const { room, squads } = completed();
  squads[0]!.set(slot, requestSwap(room, 0, squads, slot) as Slot);
  return { room, squads, before: cardAt(squads[0]!, slot) };
}

describe('asking for a swap', () => {
  it('FTR-DRAFT-5-S1-T1 can be done for any card, again after earlier swaps', () => {
    const { room, squads } = completed();
    for (const slot of [0, 5, 0]) {
      squads[0]!.set(slot, requestSwap(room, 0, squads, slot) as Slot);
      expect(squads[0]!.get(slot)!.swap).toEqual({});
      squads[0]!.set(slot, approveSwap(room, 1, squads, slot, 'one', random) as Slot);
    }

    expect(requestSwap(room, 0, squads, 10)).toMatchObject({ swap: {} });
    expect(requestSwap(room, 0, squads, 11)).toBe('no-position');
  });

  it('FTR-DRAFT-5-S2-T1 is rejected while the other squad is not full', () => {
    const room = drafting();

    expect(requestSwap(room, 0, squadsOf(room, 11, 10), 3)).toBe('not-completed');
  });

  it('FTR-DRAFT-5-S3-T1 is rejected once a score has been entered', () => {
    const { room, squads } = completed();

    expect(requestSwap({ ...room, scoreEntered: true }, 0, squads, 3)).toBe('score-entered');
  });

  it('FTR-DRAFT-5-S3-T2 cannot be approved once a score has been entered', () => {
    const { room, squads } = asked();

    expect(approveSwap({ ...room, scoreEntered: true }, 1, squads, 3, 'one', random)).toBe(
      'score-entered',
    );
  });
});

describe('answering a swap request', () => {
  it('FTR-DRAFT-5-S4-T1 leaves the card while there is no answer', () => {
    const { squads, before } = asked();

    expect(cardAt(squads[0]!, 3)).toEqual(before);
  });

  it('FTR-DRAFT-5-S4-T1 never changes a card without an approval by the other player', async () => {
    const action = fc.record({
      viewer: fc.constantFrom(0, 1),
      slot: fc.nat(2),
      kind: fc.constantFrom('ask' as const, 'approve' as const, 'refuse' as const, 'take' as const),
      offer: fc.constantFrom('five' as const, 'one' as const),
    });

    await fc.assert(
      fc.property(fc.array(action, { maxLength: 30 }), (actions) => {
        const { room, squads } = completed();
        const approved = new Set<string>();
        for (const { viewer, slot, kind, offer } of actions) {
          const owner = kind === 'approve' || kind === 'refuse' ? 1 - viewer : viewer;
          const before = squads.map((squad) => written(cardAt(squad, slot)));
          const next =
            kind === 'ask'
              ? requestSwap(room, viewer, squads, slot)
              : kind === 'approve'
                ? approveSwap(room, viewer, squads, slot, offer, random)
                : kind === 'refuse'
                  ? refuseSwap(room, viewer, squads, slot)
                  : takeSwapCard(room, viewer, squads, slot, 0);
          if (typeof next === 'string') continue;
          squads[owner]!.set(slot, next);
          if (kind === 'approve') approved.add(`${owner}-${slot}`);

          for (const seat of [0, 1]) {
            if (written(cardAt(squads[seat]!, slot)) !== before[seat]) {
              expect(approved.delete(`${seat}-${slot}`)).toBe(true);
            }
          }
        }
      }),
    );
  });

  it('FTR-DRAFT-5-S4-T2 does not let the owner approve their own request', () => {
    const { room, squads } = asked();

    expect(approveSwap(room, 0, squads, 3, 'one', random)).toBe('no-request');
  });

  it('FTR-DRAFT-5-S5-T1 closes a refused request and keeps the card', () => {
    const { room, squads, before } = asked();

    const next = refuseSwap(room, 1, squads, 3) as Slot;

    expect(next.swap).toBeUndefined();
    expect(next.offered[next.picked!]).toEqual(before);
  });

  it('FTR-DRAFT-5-S6-T1 is answered with five cards or with one', () => {
    const { room, squads, before } = asked();

    const five = approveSwap(room, 1, squads, 3, 'five', random) as Slot;
    const one = approveSwap(room, 1, squads, 3, 'one', random) as Slot;

    expect(five.swap!.cards).toHaveLength(5);
    expect(one.swap).toBeUndefined();
    expect(one.offered[one.picked!]).not.toEqual(before);
  });

  it('FTR-DRAFT-5-S7-T1 lets the owner pick one of five other cards', () => {
    const { room, squads, before } = asked();
    squads[0]!.set(3, approveSwap(room, 1, squads, 3, 'five', random) as Slot);
    const offered = squads[0]!.get(3)!.swap!.cards!;

    expect(new Set(offered.map(written)).size).toBe(5);
    expect(offered.map(written)).not.toContain(written(before));
    expect(offered.every((card) => card.position === before.position)).toBe(true);
    expect(takeSwapCard(room, 0, squads, 3, 5)).toBe('not-offered');
    const next = takeSwapCard(room, 0, squads, 3, 2) as Slot;
    expect(next.offered[next.picked!]).toEqual(offered[2]);
    expect(next.swap).toBeUndefined();
  });

  it('FTR-DRAFT-5-S7-T2 keeps the card until one of the five is picked', () => {
    const { room, squads, before } = asked();

    squads[0]!.set(3, approveSwap(room, 1, squads, 3, 'five', random) as Slot);

    expect(cardAt(squads[0]!, 3)).toEqual(before);
  });

  it('FTR-DRAFT-5-S8-T1 replaces the card at once with a different one for the position', () => {
    for (let run = 0; run < 50; run += 1) {
      const { room, squads, before } = asked();

      const next = approveSwap(room, 1, squads, 3, 'one', random) as Slot;

      const card = next.offered[next.picked!]!;
      expect(card.position).toBe(before.position);
      expect(written(card)).not.toBe(written(before));
    }
  });
});
