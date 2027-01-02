import { CARD_VALUES, type Card, type Condition } from '@drafter/domain';
import type { Pose } from './Figure.tsx';
import { SHIRTS } from './flags.tsx';

/** The letters on a league's pennant. */
export const LEAGUES: Record<string, string> = {
  'premier-league': 'PL',
  'laliga-ea-sports': 'LL',
  bundesliga: 'BL',
  'serie-a': 'SA',
  'ligue-1': 'L1',
  'liga-portugal': 'LP',
  eredivisie: 'ERE',
  'super-lig': 'SL',
  mls: 'MLS',
  'roshn-saudi-league': 'RSL',
  'womens-super-league': 'WSL',
  'liga-f': 'LF',
  'frauen-bundesliga': 'FBL',
  'premiere-ligue': 'PRL',
  nwsl: 'NWS',
};

const { leagues, nations, playstyles } = CARD_VALUES;
const named = [
  ...leagues.male,
  ...leagues.female,
  ...nations,
  ...playstyles.outfield,
  ...playstyles.goalkeeper,
];
const nameOf = (id: string) => named.find((value) => value.id === id)?.name ?? id;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A condition as it is printed on the card. `long` is for the big cards you choose from. */
export function printCondition(condition: Condition, long = false): string {
  switch (condition.type) {
    case 'gender':
    case 'quality':
      return capital(condition.value);
    case 'league':
    case 'nation':
    case 'playstyle':
      return nameOf(condition.value);
    case 'rating':
      return long ? `Rated ${condition.max} or lower` : `Max rating ${condition.max}`;
    case 'stat': {
      const { stat, bound, value } = condition;
      if (long) return `${stat} ${value} or ${bound === 'min' ? 'higher' : 'lower'}`;
      return bound === 'min' ? `${stat} ${value}+` : `Max ${stat} ${value}`;
    }
    case 'height': {
      const { bound, value } = condition;
      if (long) return `${value} cm or ${bound === 'min' ? 'taller' : 'shorter'}`;
      return `${capital(bound)} ${value} cm`;
    }
  }
}

/** The same card always gets the same paper and the same player. */
function seedOf(card: Card): number {
  let seed = 7;
  for (const char of JSON.stringify(card.conditions))
    seed = (seed * 31 + char.charCodeAt(0)) % 9973;
  return seed;
}

const POSES: Record<string, Pose> = {
  acrobatic: 'flip',
  'slide-tackle': 'slide',
  'precision-header': 'header',
  'long-throw': 'throw',
  'far-throw': 'throw',
  'cross-claimer': 'throw',
};

export function faceOf(card: Card) {
  const find = <T extends Condition['type']>(type: T) =>
    card.conditions.find((one): one is Extract<Condition, { type: T }> => one.type === type);
  const height = find('height');
  const league = find('league');
  const pose: Pose = height
    ? height.bound === 'min'
      ? 'tall'
      : 'short'
    : (POSES[find('playstyle')?.value ?? ''] ?? 'plain');
  return {
    seed: seedOf(card),
    pose,
    woman:
      find('gender')?.value === 'female' || leagues.female.some(({ id }) => id === league?.value),
    shirt: SHIRTS[find('nation')?.value ?? ''],
    quality: find('quality')?.value,
  };
}
