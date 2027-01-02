import { FORMATIONS, type Card, type DraftView, type SquadView } from '@drafter/domain';
import { useState } from 'react';
import { Pitch } from './art/Pitch.tsx';
import { Stadium } from './art/Stadium.tsx';
import { Sticker } from './art/Sticker.tsx';
import { Name } from './Name.tsx';
import { sendToRoom } from './sendToRoom.ts';

interface Props {
  roomId: string;
  completed: NonNullable<DraftView['completed']>;
  opponent: string | null;
  onChanged: () => void;
}

type Send = (path: string, method: string, body?: object) => void;

/** A swap that waits for something this player has to do. */
interface Todo {
  owned: boolean;
  index: number;
}

interface SquadProps {
  title: string;
  squad: SquadView;
  /** Whether this is the player's own squad, or the other player's. */
  owned: boolean;
  opponent: string | null;
  send: Send;
  /** The one swap whose answers are open. Two would cover each other. */
  open: Todo | undefined;
  onOpen: (todo: Todo) => void;
}

/** The swaps that this player has to answer, or has to pick a card for. */
const todosIn = (squad: SquadView, owned: boolean): Todo[] =>
  Object.entries(squad.swaps ?? {})
    .filter(([, swap]) => (owned ? swap.cards : !swap.approved))
    .map(([index]) => ({ owned, index: Number(index) }));

const same = (a: Todo | undefined, b: Todo) => a?.owned === b.owned && a.index === b.index;

/** The five new cards for a swap. One is selected first, then confirmed. */
function NewCards({
  position,
  cards,
  onPick,
}: {
  position: string;
  cards: readonly Card[];
  onPick: (index: number) => void;
}) {
  const [selected, setSelected] = useState<number>();
  return (
    <>
      <fieldset className="five">
        <legend>New cards for {position}</legend>
        {cards.map((card, index) => (
          <button key={index} aria-pressed={index === selected} onClick={() => setSelected(index)}>
            <Sticker card={card} big />
          </button>
        ))}
      </fieldset>
      {selected === undefined ? (
        <p className="hint">Choose one. It replaces your card for good.</p>
      ) : (
        <button className="do" onClick={() => onPick(selected)}>
          Put it in your squad
        </button>
      )}
    </>
  );
}

function Swap(props: SquadProps & { index: number }) {
  const { squad, owned, opponent, send, index, open, onOpen } = props;
  const swap = squad.swaps?.[index];
  const path = `swaps/${index}`;

  if (!swap) {
    return owned ? (
      <button className="tag" onClick={() => send(path, 'POST')}>
        Ask to swap
      </button>
    ) : null;
  }
  if (owned ? !swap.cards : swap.approved) {
    return (
      <p className="tag">
        {owned ? `Waiting for ${opponent} to answer.` : `${opponent} is choosing a new card.`}
      </p>
    );
  }
  if (!same(open, { owned, index })) {
    return (
      <button className="tag todo" onClick={() => onOpen({ owned, index })}>
        {owned ? 'Pick a new card' : 'Answer'}
      </button>
    );
  }
  const card = squad.cards[index]!;
  return (
    <div className={owned ? 'answer' : 'answer request'}>
      {owned ? (
        <NewCards
          position={card.position}
          cards={swap.cards!}
          onPick={(choice) => send(`${path}/card`, 'PUT', { card: choice })}
        />
      ) : (
        <>
          <Sticker card={card} big />
          <div>
            <p>{opponent} asks to swap this card.</p>
            <button
              className="do"
              onClick={() => send(`${path}/approval`, 'POST', { offer: 'five' })}
            >
              Offer five cards
            </button>
            <button
              className="do"
              onClick={() => send(`${path}/approval`, 'POST', { offer: 'one' })}
            >
              Offer one random card
            </button>
            <button className="do refuse" onClick={() => send(`${path}/refusal`, 'POST')}>
              Refuse
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function FullSquad(props: SquadProps) {
  const { title, squad, owned, opponent } = props;
  const formation = FORMATIONS.find(({ id }) => id === squad.formation)?.name;
  const label = `${title}: ${formation}`;
  return (
    <Stadium own={owned} sign={title} className="full">
      <header className="sign">
        <h2>
          {owned ? (
            title
          ) : (
            <>
              <Name>{opponent}</Name>'s squad
            </>
          )}{' '}
          <span>{formation}</span>
        </h2>
      </header>
      <Pitch label={label} positions={squad.cards.map(({ position }) => position)}>
        {(position, index) => (
          <>
            <span className="sr-only">{position}: </span>
            <Sticker card={squad.cards[index]!} />
            <span className="position" aria-hidden="true">
              {position}
            </span>
            <Swap {...props} index={index} />
          </>
        )}
      </Pitch>
    </Stadium>
  );
}

export function CompletedDraft({ roomId, completed, opponent, onChanged }: Props) {
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState<Todo>();

  const send: Send = (path, method, body) => {
    setFailed(false);
    void sendToRoom(roomId, path, method, body).then((done) => {
      if (!done) setFailed(true);
      onChanged();
    });
  };

  const todos = [...todosIn(completed.own, true), ...todosIn(completed.opponent, false)];
  const open = todos.find((todo) => same(asked, todo)) ?? todos[0];
  const shared = { opponent, send, open, onOpen: setAsked };

  return (
    <div className={open ? 'squads answering' : 'squads'}>
      <FullSquad title="Your squad" squad={completed.own} owned {...shared} />
      <FullSquad
        title={`${opponent}'s squad`}
        squad={completed.opponent}
        owned={false}
        {...shared}
      />
      {failed && <p role="alert">That did not work. Try again.</p>}
    </div>
  );
}
