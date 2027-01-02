import type { Position, SlotView } from '@drafter/domain';
import { useEffect, useRef, useState } from 'react';
import { Pitch } from './art/Pitch.tsx';
import { Stadium } from './art/Stadium.tsx';
import { EmptySlot, Sticker } from './art/Sticker.tsx';
import { Name } from './Name.tsx';
import { sendToRoom } from './sendToRoom.ts';

interface Props {
  roomId: string;
  formation: string;
  positions: readonly Position[];
  /** Given for the squad this player drafts. */
  slots: readonly SlotView[] | undefined;
  /** Whether the squad is the player's own. */
  own: boolean;
  opponent: string | null;
  onChanged: () => void;
}

const NAMES: Record<Position, string> = {
  GK: 'goalkeeper',
  RB: 'right back',
  CB: 'centre back',
  LB: 'left back',
  CDM: 'defensive midfielder',
  CM: 'centre midfielder',
  CAM: 'attacking midfielder',
  RM: 'right midfielder',
  LM: 'left midfielder',
  RW: 'right winger',
  LW: 'left winger',
  ST: 'striker',
};

export function Squad({ roomId, formation, positions, slots, own, opponent, onChanged }: Props) {
  const [chosen, setChosen] = useState<number>();
  /** The card that waits to be confirmed. */
  const [selected, setSelected] = useState<number>();
  /** The card under the pointer, shown on the pitch instead of the selected one. */
  const [preview, setPreview] = useState<number>();
  const [failed, setFailed] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const packet = useRef<HTMLElement>(null);

  const offered = chosen === undefined ? undefined : slots?.[chosen]?.offered;
  const open = offered !== undefined;
  const left = slots?.filter(({ card }) => !card).length;
  const label = `${own ? 'Your' : `${opponent}'s`} formation: ${formation}`;
  const whose = own ? 'your' : `${opponent}'s`;

  // The cards come up away from the button that asked for them, so take the keyboard there and back.
  useEffect(() => {
    if (!open) return;
    packet.current?.focus({ preventScroll: true });
    const pitch = stage.current;
    return () => pitch?.querySelector<HTMLElement>('li button')?.focus({ preventScroll: true });
  }, [open, chosen]);

  async function send(path: string, method: string, body?: object) {
    setFailed(false);
    if (!(await sendToRoom(roomId, path, method, body))) setFailed(true);
    onChanged();
  }

  function choose(index: number) {
    setChosen(index);
    setSelected(undefined);
    setPreview(undefined);
    void send(`slots/${index}/cards`, 'POST');
  }

  return (
    <div className={own ? 'drafting own-squad' : 'drafting'} ref={stage}>
      <Stadium own={own} sign={own ? 'Your squad' : `${opponent}'s squad`}>
        <header className="sign">
          <h2>
            {own ? (
              'Your squad'
            ) : (
              <>
                <Name>{opponent}</Name>'s squad
              </>
            )}{' '}
            <span>{formation}</span>
          </h2>
          {left !== undefined && <p>{left === 0 ? 'Full' : `${left} of 11 still empty`}</p>}
        </header>
        <Pitch label={label} positions={positions}>
          {(position, index) => {
            const card = slots?.[index]?.card;
            if (card) {
              return (
                <>
                  <span className="sr-only">{position}: </span>
                  <Sticker card={card} />
                </>
              );
            }
            const empty = <EmptySlot number={index + 1} label={position} />;
            if (!slots) {
              return (
                <>
                  <span className="sr-only">{position}</span>
                  {empty}
                </>
              );
            }
            const shown = preview ?? selected;
            const tried = index === chosen && shown !== undefined ? offered?.[shown] : undefined;
            return (
              <button
                className={index === chosen ? 'slot now' : 'slot'}
                aria-label={`Choose ${position}`}
                onClick={() => choose(index)}
              >
                {tried ? <Sticker card={tried} /> : empty}
              </button>
            );
          }}
        </Pitch>
      </Stadium>

      {slots && (
        <section
          className={open ? 'packet open' : 'packet'}
          ref={packet}
          tabIndex={-1}
          aria-label="Rule cards"
        >
          {offered ? (
            <>
              <h3>
                {own ? (
                  `Who is your ${NAMES[positions[chosen!]!]}?`
                ) : (
                  <>
                    Which one gets stuck on <Name>{opponent}</Name>?
                  </>
                )}
              </h3>
              <fieldset className="five">
                <legend className="sr-only">Cards for {positions[chosen!]}</legend>
                {offered.map((card, index) => (
                  <button
                    key={index}
                    aria-pressed={index === selected}
                    onClick={() => setSelected(index)}
                    onPointerEnter={() => setPreview(index)}
                    onPointerLeave={() => setPreview(undefined)}
                    onFocus={() => setPreview(index)}
                    onBlur={() => setPreview(undefined)}
                  >
                    <Sticker card={card} big />
                  </button>
                ))}
              </fieldset>
              <p>
                It becomes {whose} {NAMES[positions[chosen!]!]}. You can't change it later.
              </p>
              <button
                className="do confirm"
                disabled={selected === undefined}
                onClick={() => void send(`slots/${chosen}/card`, 'PUT', { card: selected })}
              >
                {own ? (
                  'Put it in your squad'
                ) : (
                  <>
                    Force it on <Name>{opponent}</Name>
                  </>
                )}
              </button>
              <button className="back" onClick={() => setChosen(undefined)}>
                Back to the pitch
              </button>
            </>
          ) : left === 0 ? (
            <>
              <h3>
                {own ? (
                  'Your squad is full.'
                ) : (
                  <>
                    <Name>{opponent}</Name>'s squad is full.
                  </>
                )}
              </h3>
              <p>You both see both squads as soon as {opponent} is done too.</p>
            </>
          ) : (
            <>
              <h3>
                {own ? (
                  'Fill your squad'
                ) : (
                  <>
                    Fill <Name>{opponent}</Name>'s squad
                  </>
                )}
              </h3>
              <p>
                Pick an empty place on the pitch. You get five rule cards for it, and one of them
                sticks.
              </p>
              {!own && <p>{opponent} is in charge of yours. You see it when you're both done.</p>}
            </>
          )}
          {failed && <p role="alert">That did not work. Try again.</p>}
        </section>
      )}
    </div>
  );
}
