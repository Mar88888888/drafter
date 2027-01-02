import { FORMATIONS, type DraftMode, type DraftView } from '@drafter/domain';
import { useState } from 'react';
import { layOut } from './art/pitchLayout.ts';
import { Name } from './Name.tsx';
import { sendToRoom } from './sendToRoom.ts';
import { Squad } from './Squad.tsx';

interface Props {
  roomId: string;
  draft: DraftView;
  mode: DraftMode;
  opponent: string | null;
  onChanged: () => void;
}

const formationById = (id: string) => FORMATIONS.find((formation) => formation.id === id);

/** A formation as 11 dots on a small pitch. */
function Shape({ id }: { id: string }) {
  const places = layOut(formationById(id)?.positions ?? []);
  const lines = Math.max(...places.map(({ line }) => line));
  return (
    <svg viewBox="0 0 120 150" aria-hidden="true">
      <path d="M4 4h112v142H4zM4 75h112M36 4v22h48V4M36 146v-22h48v22" />
      <circle className="middle" cx="60" cy="75" r="17" />
      {places.map(({ line, across }, index) => (
        <circle key={index} cx={60 + across * 50} cy={134 - (line / lines) * 116} r="7.5" />
      ))}
    </svg>
  );
}

export function Formations({ roomId, draft, mode, opponent, onChanged }: Props) {
  const [failed, setFailed] = useState(false);

  async function choose(formation: string) {
    setFailed(false);
    if (!(await sendToRoom(roomId, 'formation', 'PUT', { formation }))) setFailed(true);
    onChanged();
  }

  function squad(own: boolean, id: string) {
    const formation = formationById(id);
    if (!formation) return null;
    return (
      <Squad
        roomId={roomId}
        formation={formation.name}
        positions={formation.positions}
        slots={own === (mode === 'own') ? draft.slots : undefined}
        own={own}
        opponent={opponent}
        onChanged={onChanged}
      />
    );
  }

  return (
    <>
      {draft.formation === null ? (
        <section className="panel formations">
          <h2>Choose your formation</h2>
          <div className="shapes">
            {draft.offered.map((id) => (
              <button key={id} onClick={() => void choose(id)}>
                <Shape id={id} />
                {formationById(id)?.name}
              </button>
            ))}
          </div>
          <p>You can't change it later.</p>
        </section>
      ) : mode === 'own' ? (
        squad(true, draft.formation)
      ) : draft.opponentFormation === null ? (
        <section className="panel formations">
          <h2>
            <Name>{opponent}</Name> is still choosing a formation
          </h2>
          <div className="shapes">
            <figure>
              <Shape id={draft.formation} />
              <figcaption>
                Yours: <span>{formationById(draft.formation)?.name}</span>
              </figcaption>
            </figure>
          </div>
          <p>Then you fill it with rules.</p>
        </section>
      ) : (
        <p className="note">Your formation: {formationById(draft.formation)?.name}</p>
      )}
      {draft.opponentFormation !== null && squad(false, draft.opponentFormation)}
      {failed && <p role="alert">That did not work. Try again.</p>}
    </>
  );
}
