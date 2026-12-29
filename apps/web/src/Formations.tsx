import { FORMATIONS, type DraftView } from '@drafter/domain';
import { useState } from 'react';
import { sendToRoom } from './sendToRoom.ts';

interface Props {
  roomId: string;
  draft: DraftView;
  opponent: string | null;
  onChanged: () => void;
}

const formationById = (id: string) => FORMATIONS.find((formation) => formation.id === id);

function Positions({ title, id }: { title: string; id: string }) {
  const formation = formationById(id);
  if (!formation) return null;
  const label = `${title}: ${formation.name}`;
  return (
    <>
      <h2>{label}</h2>
      <ul aria-label={label}>
        {formation.positions.map((position, index) => (
          <li key={index}>{position}</li>
        ))}
      </ul>
    </>
  );
}

export function Formations({ roomId, draft, opponent, onChanged }: Props) {
  const [failed, setFailed] = useState(false);

  async function choose(formation: string) {
    setFailed(false);
    if (!(await sendToRoom(roomId, 'formation', 'PUT', { formation }))) setFailed(true);
    onChanged();
  }

  return (
    <>
      {draft.formation === null ? (
        <>
          <h2>Choose your formation</h2>
          {draft.offered.map((id) => (
            <button key={id} onClick={() => void choose(id)}>
              {formationById(id)?.name}
            </button>
          ))}
          <p>You can't change it later.</p>
        </>
      ) : (
        <Positions title="Your formation" id={draft.formation} />
      )}
      {draft.opponentFormation !== null && (
        <Positions title={`${opponent}'s formation`} id={draft.opponentFormation} />
      )}
      {failed && <p role="alert">That did not work. Try again.</p>}
    </>
  );
}
