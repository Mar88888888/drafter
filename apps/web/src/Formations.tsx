import { FORMATIONS, type DraftMode, type DraftView } from '@drafter/domain';
import { useState } from 'react';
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

export function Formations({ roomId, draft, mode, opponent, onChanged }: Props) {
  const [failed, setFailed] = useState(false);

  async function choose(formation: string) {
    setFailed(false);
    if (!(await sendToRoom(roomId, 'formation', 'PUT', { formation }))) setFailed(true);
    onChanged();
  }

  function squad(title: string, id: string, drafted: boolean) {
    const formation = formationById(id);
    if (!formation) return null;
    return (
      <Squad
        roomId={roomId}
        label={`${title}: ${formation.name}`}
        positions={formation.positions}
        slots={drafted ? draft.slots : undefined}
        onChanged={onChanged}
      />
    );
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
        squad('Your formation', draft.formation, mode === 'own')
      )}
      {draft.opponentFormation !== null &&
        squad(`${opponent}'s formation`, draft.opponentFormation, mode === 'opponent')}
      {failed && <p role="alert">That did not work. Try again.</p>}
    </>
  );
}
