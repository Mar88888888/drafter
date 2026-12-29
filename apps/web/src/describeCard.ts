import { CARD_VALUES, type Card, type Condition, type Value } from '@drafter/domain';

const nameOf = (values: readonly Value[], id: string): string =>
  values.find((value) => value.id === id)?.name ?? id;

const { leagues, nations, playstyles } = CARD_VALUES;

function describeCondition(condition: Condition): string {
  switch (condition.type) {
    case 'gender':
    case 'quality':
      return condition.value;
    case 'league':
      return nameOf([...leagues.male, ...leagues.female], condition.value);
    case 'nation':
      return nameOf(nations, condition.value);
    case 'rating':
      return `max rating ${condition.max}`;
    case 'stat':
      return `${condition.stat} ${condition.bound} ${condition.value}`;
    case 'height':
      return `${condition.bound} height ${condition.value} cm`;
    case 'playstyle':
      return `PlayStyle: ${nameOf([...playstyles.outfield, ...playstyles.goalkeeper], condition.value)}`;
  }
}

/** The card's conditions in words. Its position is shown next to it. */
export const describeCard = (card: Card): string =>
  card.conditions.map(describeCondition).join(', ');
