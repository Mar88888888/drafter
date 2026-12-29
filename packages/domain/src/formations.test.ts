import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { chooseFormation, dealFormations, squadPickRefusal } from './formation-choice.ts';
import { FORMATIONS } from './formations.ts';
import { changeMode, startDraft, type DraftMode } from './lobby.ts';
import { createRoom, joinRoom, viewRoom, type Room } from './room.ts';

const full = joinRoom(createRoom('Alex')!, 'Sam') as Room;

/** Always takes the first of what is left, so a test knows what is offered. */
const first = () => 0;
const last = (count: number) => count - 1;

function started(mode: DraftMode = 'own'): Room {
  const room = startDraft(changeMode(full, 0, mode) as Room, 0) as Room;
  return { ...room, players: dealFormations(room, first).players };
}

const offeredTo = (room: Room, seat: number) => room.players[seat]!.offeredFormations!;
const choose = (room: Room, seat: number, index = 0) =>
  chooseFormation(room, seat, offeredTo(room, seat)[index]!) as Room;

describe('the formation pool', () => {
  it('FTR-DRAFT-4-S1-T1 has 29 formations of 11 positions, one of them the goalkeeper', () => {
    expect(FORMATIONS).toHaveLength(29);
    expect(new Set(FORMATIONS.map((formation) => formation.id)).size).toBe(29);
    for (const { positions } of FORMATIONS) {
      expect(positions).toHaveLength(11);
      expect(positions.filter((position) => position === 'GK')).toHaveLength(1);
    }
  });

  it('FTR-DRAFT-4-S1-T1 offers each player five different ones, chosen separately', () => {
    let calls = 0;
    const room = startDraft(full, 0) as Room;
    const dealt = dealFormations(room, (count) => (calls++ < 5 ? 0 : last(count)));

    const [mine, theirs] = [offeredTo(dealt, 0), offeredTo(dealt, 1)];

    expect(new Set(mine).size).toBe(5);
    expect(new Set(theirs).size).toBe(5);
    expect(mine).not.toEqual(theirs);
    const pool = FORMATIONS.map((formation) => formation.id);
    expect(pool).toEqual(expect.arrayContaining([...mine, ...theirs]));
  });
});

describe('choosing a formation', () => {
  it('FTR-DRAFT-4-S2-T1 rejects a formation that was not offered', () => {
    const room = started();
    const other = FORMATIONS.find(({ id }) => !offeredTo(room, 0).includes(id))!.id;

    expect(chooseFormation(room, 0, other)).toBe('not-offered');
  });

  it('FTR-DRAFT-4-S3-T1 rejects a change of formation', () => {
    const room = choose(started(), 0);

    expect(chooseFormation(room, 0, offeredTo(room, 0)[1]!)).toBe('already-chosen');
  });

  it('FTR-DRAFT-4-S4-T1 refuses a pick for a squad until its owner has a formation', () => {
    const room = choose(started('opponent'), 0);

    expect(squadPickRefusal(room, 1)).toBe('no-formation');
    expect(squadPickRefusal(room, 0)).toBeNull();
  });

  it("FTR-DRAFT-4-S5-T1 shows the drafter the owner's formation in opponent's-team mode", () => {
    const room = choose(started('opponent'), 1);

    expect(viewRoom(room, 0)).toMatchObject({
      draft: { opponentFormation: offeredTo(room, 1)[0] },
    });
  });

  it('FTR-DRAFT-4-S6-T1 rejects a choice until the draft has started', () => {
    expect(chooseFormation(full, 0, FORMATIONS[0]!.id)).toBe('not-started');
  });

  it("FTR-DRAFT-4-S7-T1 does not show the other player's formation in own-team mode", () => {
    const room = choose(started(), 1);

    expect(viewRoom(room, 0)).toMatchObject({ draft: { opponentFormation: null } });
  });

  it('FTR-DRAFT-4-S7-T1 never shows it, whatever the players do in own-team mode', async () => {
    const action = fc.record({
      seat: fc.constantFrom(0, 1),
      formation: fc.nat(4),
      kind: fc.constantFrom('choose' as const, 'start' as const, 'mode' as const),
    });

    await fc.assert(
      fc.property(fc.array(action, { maxLength: 20 }), (actions) => {
        let room = full;
        for (const { seat, formation, kind } of actions) {
          if (kind === 'mode') {
            const changed = changeMode(room, seat, 'own');
            if (typeof changed !== 'string') room = changed;
          } else if (kind === 'start') {
            const next = startDraft(room, seat);
            if (typeof next !== 'string') room = dealFormations(next, first);
          } else {
            const offered = room.players[seat]!.offeredFormations;
            const chosen = chooseFormation(room, seat, offered?.[formation] ?? 'none');
            if (typeof chosen !== 'string') room = chosen;
          }
          for (const viewer of [0, 1]) {
            const view = viewRoom(room, viewer);
            if (view.status === 'player') {
              expect(view.draft?.opponentFormation ?? null).toBeNull();
            }
          }
        }
      }),
    );
  });
});
