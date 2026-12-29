import { CARD_VALUES, type Value } from './card-values.ts';
import type { Position } from './formations.ts';
import type { RandomIndex } from './formation-choice.ts';

const CARDS = 5;
/** The order in which a card lists its conditions. Gender comes before league, which follows it. */
const TYPES = [
  'gender',
  'quality',
  'league',
  'nation',
  'rating',
  'stat',
  'height',
  'playstyle',
] as const;

type Gender = (typeof CARD_VALUES.genders)[number];
type Bound = 'min' | 'max';

export type Condition =
  | { type: 'gender'; value: Gender }
  | { type: 'quality'; value: (typeof CARD_VALUES.qualities)[number] }
  | { type: 'league'; value: string }
  | { type: 'nation'; value: string }
  | { type: 'rating'; max: number }
  | { type: 'stat'; stat: (typeof CARD_VALUES.stats)[number]; bound: Bound; value: number }
  | { type: 'height'; bound: Bound; value: number }
  | { type: 'playstyle'; value: string };

export interface Card {
  position: Position;
  conditions: readonly Condition[];
}

function generate(position: Position, random: RandomIndex): Card {
  const any = <T>(list: readonly T[]): T => list[random(list.length)]!;
  const within = ([from, to]: readonly [number, number]) => from + random(to - from + 1);
  const bound = () => any<Bound>(['min', 'max']);
  const keeper = position === 'GK';

  const left = TYPES.filter((type) => !(keeper && type === 'stat'));
  const count = 1 + random(2);
  const chosen = Array.from({ length: count }, () => left.splice(random(left.length), 1)[0]!);
  chosen.sort((a, b) => TYPES.indexOf(a) - TYPES.indexOf(b));

  let gender: Gender | undefined;
  const conditions = chosen.map((type): Condition => {
    switch (type) {
      case 'gender':
        gender = any(CARD_VALUES.genders);
        return { type, value: gender };
      case 'quality':
        return { type, value: any(CARD_VALUES.qualities) };
      case 'league': {
        const { male, female } = CARD_VALUES.leagues;
        return {
          type,
          value: any(gender ? CARD_VALUES.leagues[gender] : [...male, ...female]).id,
        };
      }
      case 'nation':
        return { type, value: any(CARD_VALUES.nations).id };
      case 'rating':
        return { type, max: within(CARD_VALUES.maxRating) };
      case 'stat':
        return {
          type,
          stat: any(CARD_VALUES.stats),
          bound: bound(),
          value: within(CARD_VALUES.statLimit),
        };
      case 'height': {
        const side = bound();
        const range = side === 'min' ? CARD_VALUES.minHeight : CARD_VALUES.maxHeight;
        return { type, bound: side, value: within(range) };
      }
      case 'playstyle': {
        const list: readonly Value[] = CARD_VALUES.playstyles[keeper ? 'goalkeeper' : 'outfield'];
        return { type, value: any(list).id };
      }
    }
  });
  return { position, conditions };
}

/** The same for two cards with the same conditions, however their fields are ordered. */
const key = (card: Card): string =>
  JSON.stringify(card.conditions.map((condition) => Object.entries(condition).sort()));

/** Five different rule cards for a position, none of them the same as `without`. */
export function generateCards(position: Position, random: RandomIndex, without?: Card): Card[] {
  // A stored card comes back with its fields in another order, hence the key.
  const excluded = without && key(without);
  const cards = new Map<string, Card>();
  while (cards.size < CARDS) {
    const card = generate(position, random);
    if (key(card) !== excluded) cards.set(key(card), card);
  }
  return [...cards.values()];
}
