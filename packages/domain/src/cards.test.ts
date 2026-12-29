import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CARD_VALUES } from './card-values.ts';
import { generateCards, type Card, type Condition } from './cards.ts';
import { FORMATIONS, type Position } from './formations.ts';

const POSITIONS = [...new Set(FORMATIONS.flatMap((formation) => formation.positions))];
const positions = fc.constantFrom(...POSITIONS);
/** Any seed of a random number sequence. */
const seeds = fc.integer({ min: 1, max: 2_147_483_646 });

const generate = (position: Position, seed: number) =>
  generateCards(position, (count) => (seed = (seed * 48271) % 2147483647) % count);

/** Checks a claim about every condition of every generated card. */
async function everyCard(claim: (card: Card) => void, from = positions) {
  await fc.assert(
    fc.property(from, seeds, (position, seed) => {
      for (const card of generate(position, seed)) claim(card);
    }),
    { numRuns: 500 },
  );
}

const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);
const leagueIds = [...ids(CARD_VALUES.leagues.male), ...ids(CARD_VALUES.leagues.female)];

function expectInRange(value: number, [from, to]: readonly [number, number]) {
  expect(Number.isInteger(value)).toBe(true);
  expect(value).toBeGreaterThanOrEqual(from);
  expect(value).toBeLessThanOrEqual(to);
}

function expectKnownValue(condition: Condition, position: Position) {
  switch (condition.type) {
    case 'gender':
      return expect(['male', 'female']).toContain(condition.value);
    case 'quality':
      return expect(['gold', 'silver', 'bronze']).toContain(condition.value);
    case 'league':
      return expect(leagueIds).toContain(condition.value);
    case 'nation':
      return expect(ids(CARD_VALUES.nations)).toContain(condition.value);
    case 'rating':
      return expectInRange(condition.max, [74, 90]);
    case 'stat':
      expect(['PAC', 'SHO', 'PAS', 'DRI', 'DEF', 'PHY']).toContain(condition.stat);
      expect(['min', 'max']).toContain(condition.bound);
      return expectInRange(condition.value, [74, 90]);
    case 'height':
      return expectInRange(condition.value, condition.bound === 'min' ? [185, 196] : [165, 175]);
    case 'playstyle': {
      const list = position === 'GK' ? 'goalkeeper' : 'outfield';
      return expect(ids(CARD_VALUES.playstyles[list])).toContain(condition.value);
    }
  }
}

describe('generated rule cards', () => {
  it('FTR-DRAFT-2-S5-T1 come five at a time, for the position, no two the same', async () => {
    await fc.assert(
      fc.property(positions, seeds, (position, seed) => {
        const cards = generate(position, seed);
        const written = cards.map((card) =>
          card.conditions
            .map((condition) => JSON.stringify(condition))
            .sort()
            .join(),
        );

        expect(cards).toHaveLength(5);
        expect(cards.every((card) => card.position === position)).toBe(true);
        expect(new Set(written).size).toBe(5);
      }),
    );
  });

  it('FTR-DRAFT-2-S9-T1 have one or two conditions', async () => {
    await everyCard((card) => expect([1, 2]).toContain(card.conditions.length));
  });

  it('FTR-DRAFT-2-S10-T1 never have two conditions of the same type', async () => {
    await everyCard((card) => {
      const types = card.conditions.map(({ type }) => type);
      expect(new Set(types).size).toBe(types.length);
    });
  });

  it('FTR-DRAFT-2-S11-T1 only have values from the card values', async () => {
    await everyCard((card) => {
      for (const condition of card.conditions) expectKnownValue(condition, card.position);
    });
  });

  it('FTR-DRAFT-2-S12-T1 keep goalkeeper and outfield PlayStyles apart', async () => {
    await everyCard((card) => {
      const list = card.position === 'GK' ? 'goalkeeper' : 'outfield';
      for (const condition of card.conditions) {
        if (condition.type === 'playstyle') {
          expect(ids(CARD_VALUES.playstyles[list])).toContain(condition.value);
        }
      }
    });
  });

  it('FTR-DRAFT-2-S13-T1 never give a goalkeeper a stat limit', async () => {
    await everyCard(
      (card) => expect(card.conditions.map(({ type }) => type)).not.toContain('stat'),
      fc.constant('GK' as const),
    );
  });

  it('FTR-DRAFT-2-S14-T1 take the league of the gender on the card', async () => {
    await everyCard((card) => {
      const gender = card.conditions.find((condition) => condition.type === 'gender');
      const league = card.conditions.find((condition) => condition.type === 'league');
      if (gender && league) {
        expect(ids(CARD_VALUES.leagues[gender.value])).toContain(league.value);
      }
    });
  });
});
