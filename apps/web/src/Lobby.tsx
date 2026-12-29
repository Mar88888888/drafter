import type { DraftMode, RoomView } from '@drafter/domain';
import { useState } from 'react';
import { loadToken } from './token.ts';

interface Props {
  roomId: string;
  room: Extract<RoomView, { status: 'player' }>;
  /** Called after a change, so that the page shows the room as it is now. */
  onChanged: () => void;
}

const MODES: Record<DraftMode, string> = { own: 'Own team', opponent: "Opponent's team" };

export function Lobby({ roomId, room, onChanged }: Props) {
  const [failed, setFailed] = useState(false);

  async function send(path: string, method: string, body?: object) {
    setFailed(false);
    const headers: Record<string, string> = { authorization: `Bearer ${loadToken(roomId)}` };
    if (body) headers['content-type'] = 'application/json';
    const init = { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) };
    const response = await fetch(`/api/rooms/${roomId}/${path}`, init).catch(() => undefined);
    if (!response?.ok) setFailed(true);
    onChanged();
  }

  if (room.started) return <p>The draft has started.</p>;

  return (
    <>
      {room.creator ? (
        <>
          <fieldset>
            <legend>Mode</legend>
            {(Object.keys(MODES) as DraftMode[]).map((mode) => (
              <label key={mode}>
                <input
                  type="radio"
                  name="mode"
                  checked={room.mode === mode}
                  onChange={() => void send('mode', 'PUT', { mode })}
                />
                {MODES[mode]}
              </label>
            ))}
          </fieldset>
          <button disabled={room.opponent === null} onClick={() => void send('start', 'POST')}>
            Start
          </button>
        </>
      ) : (
        <p>Mode: {MODES[room.mode]}</p>
      )}
      {failed && <p role="alert">That did not work. Try again.</p>}
    </>
  );
}
