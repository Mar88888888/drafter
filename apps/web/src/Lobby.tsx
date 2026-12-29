import type { DraftMode, RoomView } from '@drafter/domain';
import { useState } from 'react';
import { sendToRoom } from './sendToRoom.ts';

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
    if (!(await sendToRoom(roomId, path, method, body))) setFailed(true);
    onChanged();
  }

  const tasks = room.tasks ? (room.tasks.revealed ? 'revealed' : 'secret') : 'off';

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
          <fieldset>
            <legend>Tasks</legend>
            <label>
              <input
                type="checkbox"
                checked={room.tasks !== undefined}
                onChange={(event) => void send('tasks', 'PUT', { on: event.target.checked })}
              />
              Tasks
            </label>
            {room.tasks &&
              [false, true].map((revealed) => (
                <label key={String(revealed)}>
                  <input
                    type="radio"
                    name="visibility"
                    checked={room.tasks?.revealed === revealed}
                    onChange={() => void send('tasks', 'PUT', { revealed })}
                  />
                  {revealed ? 'Revealed' : 'Secret'}
                </label>
              ))}
          </fieldset>
          <button disabled={room.opponent === null} onClick={() => void send('start', 'POST')}>
            Start
          </button>
        </>
      ) : (
        <>
          <p>Mode: {MODES[room.mode]}</p>
          <p>Tasks: {tasks}</p>
        </>
      )}
      {failed && <p role="alert">That did not work. Try again.</p>}
    </>
  );
}
