import type { Position, SlotView } from '@drafter/domain';
import { useState } from 'react';
import { describeCard } from './describeCard.ts';
import { sendToRoom } from './sendToRoom.ts';

interface Props {
  roomId: string;
  label: string;
  positions: readonly Position[];
  /** Given for the squad this player drafts. */
  slots: readonly SlotView[] | undefined;
  onChanged: () => void;
}

export function Squad({ roomId, label, positions, slots, onChanged }: Props) {
  const [chosen, setChosen] = useState<number>();
  const [failed, setFailed] = useState(false);

  async function send(path: string, method: string, body?: object) {
    setFailed(false);
    if (!(await sendToRoom(roomId, path, method, body))) setFailed(true);
    onChanged();
  }

  function choose(index: number) {
    setChosen(index);
    void send(`slots/${index}/cards`, 'POST');
  }

  const offered = chosen === undefined ? undefined : slots?.[chosen]?.offered;

  return (
    <>
      <h2>{label}</h2>
      <ul aria-label={label}>
        {positions.map((position, index) => {
          const card = slots?.[index]?.card;
          return (
            <li key={index}>
              {card ? (
                <>
                  {position}: <span>{describeCard(card)}</span>
                </>
              ) : slots ? (
                <button onClick={() => choose(index)}>Choose {position}</button>
              ) : (
                position
              )}
            </li>
          );
        })}
      </ul>
      {offered && (
        <fieldset>
          <legend>Cards for {positions[chosen!]}</legend>
          {offered.map((card, index) => (
            <button
              key={index}
              onClick={() => void send(`slots/${chosen}/card`, 'PUT', { card: index })}
            >
              {describeCard(card)}
            </button>
          ))}
        </fieldset>
      )}
      {failed && <p role="alert">That did not work. Try again.</p>}
    </>
  );
}
