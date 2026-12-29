import { FORMATIONS, type DraftView, type SquadView } from '@drafter/domain';
import { describeCard } from './describeCard.ts';

interface Props {
  completed: NonNullable<DraftView['completed']>;
  opponent: string | null;
}

function FullSquad({ title, squad }: { title: string; squad: SquadView }) {
  const label = `${title}: ${FORMATIONS.find(({ id }) => id === squad.formation)?.name}`;
  return (
    <>
      <h2>{label}</h2>
      <ul aria-label={label}>
        {squad.cards.map((card, index) => (
          <li key={index}>
            {card.position}: <span>{describeCard(card)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function CompletedDraft({ completed, opponent }: Props) {
  return (
    <>
      <FullSquad title="Your squad" squad={completed.own} />
      <FullSquad title={`${opponent}'s squad`} squad={completed.opponent} />
    </>
  );
}
