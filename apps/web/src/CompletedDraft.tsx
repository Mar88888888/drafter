import { FORMATIONS, type DraftView, type SquadView } from '@drafter/domain';
import { useState } from 'react';
import { describeCard } from './describeCard.ts';
import { sendToRoom } from './sendToRoom.ts';

interface Props {
  roomId: string;
  completed: NonNullable<DraftView['completed']>;
  opponent: string | null;
  onChanged: () => void;
}

type Send = (path: string, method: string, body?: object) => void;

interface SquadProps {
  title: string;
  squad: SquadView;
  /** Whether this is the player's own squad, or the other player's. */
  owned: boolean;
  opponent: string | null;
  send: Send;
}

function Swap({ squad, owned, opponent, send, index }: SquadProps & { index: number }) {
  const swap = squad.swaps?.[index];
  const path = `swaps/${index}`;

  if (!swap) {
    return owned ? <button onClick={() => send(path, 'POST')}>Ask to swap</button> : null;
  }
  if (owned) {
    return swap.cards ? (
      <fieldset>
        <legend>New cards for {squad.cards[index]!.position}</legend>
        {swap.cards.map((card, choice) => (
          <button key={choice} onClick={() => send(`${path}/card`, 'PUT', { card: choice })}>
            {describeCard(card)}
          </button>
        ))}
      </fieldset>
    ) : (
      <p>Waiting for {opponent} to answer.</p>
    );
  }
  return swap.approved ? (
    <p>{opponent} is choosing a new card.</p>
  ) : (
    <>
      <p>{opponent} asks to swap this card.</p>
      <button onClick={() => send(`${path}/approval`, 'POST', { offer: 'five' })}>
        Offer five cards
      </button>
      <button onClick={() => send(`${path}/approval`, 'POST', { offer: 'one' })}>
        Offer one random card
      </button>
      <button onClick={() => send(`${path}/refusal`, 'POST')}>Refuse</button>
    </>
  );
}

function FullSquad(props: SquadProps) {
  const { title, squad } = props;
  const label = `${title}: ${FORMATIONS.find(({ id }) => id === squad.formation)?.name}`;
  return (
    <>
      <h2>{label}</h2>
      <ul aria-label={label}>
        {squad.cards.map((card, index) => (
          <li key={index}>
            {card.position}: <span>{describeCard(card)}</span> <Swap {...props} index={index} />
          </li>
        ))}
      </ul>
    </>
  );
}

export function CompletedDraft({ roomId, completed, opponent, onChanged }: Props) {
  const [failed, setFailed] = useState(false);

  const send: Send = (path, method, body) => {
    setFailed(false);
    void sendToRoom(roomId, path, method, body).then((done) => {
      if (!done) setFailed(true);
      onChanged();
    });
  };

  return (
    <>
      <FullSquad title="Your squad" squad={completed.own} owned {...{ opponent, send }} />
      <FullSquad
        title={`${opponent}'s squad`}
        squad={completed.opponent}
        owned={false}
        {...{ opponent, send }}
      />
      {failed && <p role="alert">That did not work. Try again.</p>}
    </>
  );
}
