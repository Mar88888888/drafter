import { CARD_VALUES, FORMATIONS } from '@drafter/domain';
import { describe, expect, it } from 'vitest';
import { LEAGUES } from './cardFace.ts';
import { FLAGS, SHIRTS } from './flags.tsx';
import { layOut } from './pitchLayout.ts';
import { PLAYSTYLES } from './playstyles.ts';

const ids = (values: readonly { id: string }[]) => values.map(({ id }) => id).sort();
const { leagues, nations, playstyles } = CARD_VALUES;

describe('the drawings of the rule cards', () => {
  it('cover every nation, league and PlayStyle that a card can name', () => {
    expect(Object.keys(FLAGS).sort()).toEqual(ids(nations));
    expect(Object.keys(SHIRTS).sort()).toEqual(ids(nations));
    expect(Object.keys(LEAGUES).sort()).toEqual(ids([...leagues.male, ...leagues.female]));
    expect(Object.keys(PLAYSTYLES).sort()).toEqual(
      ids([...playstyles.outfield, ...playstyles.goalkeeper]),
    );
  });
});

describe('the pitch', () => {
  it.each(FORMATIONS.map(({ name, positions }) => [name, positions] as const))(
    'has room for everyone in a %s',
    (_, positions) => {
      const places = layOut(positions);

      for (const { across } of places) expect(Math.abs(across)).toBeLessThanOrEqual(0.9);
      places.forEach((a, i) => {
        for (const b of places.slice(i + 1)) {
          if (a.line === b.line) expect(Math.abs(a.across - b.across)).toBeGreaterThan(0.43);
        }
      });
      // Right is right and left is left, seen from behind the goalkeeper.
      positions.forEach((position, i) => {
        if (position.startsWith('R')) expect(places[i]!.across).toBeGreaterThan(0);
        if (position.startsWith('L')) expect(places[i]!.across).toBeLessThan(0);
      });
      expect(places[0]).toEqual({ line: 0, across: 0 });
    },
  );
});
