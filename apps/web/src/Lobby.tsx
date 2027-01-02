import type { DraftMode, RoomView } from '@drafter/domain';
import { useId, useState } from 'react';
import { PlayerSticker } from './art/Sticker.tsx';
import { Stadium } from './art/Stadium.tsx';
import { sendToRoom } from './sendToRoom.ts';

interface Props {
  roomId: string;
  room: Extract<RoomView, { status: 'player' }>;
  /** Called after a change, so that the page shows the room as it is now. */
  onChanged: () => void;
}

const MODES: Record<DraftMode, string> = { own: 'Own team', opponent: "Opponent's team" };
const MODE_MEANS: Record<DraftMode, string> = {
  own: 'You each choose the rules for your own squad.',
  opponent: "You each choose the rules for the other one's squad.",
};

export function Lobby({ roomId, room, onChanged }: Props) {
  const [failed, setFailed] = useState(false);
  const modeHelp = useId();

  async function send(path: string, method: string, body?: object) {
    setFailed(false);
    if (!(await sendToRoom(roomId, path, method, body))) setFailed(true);
    onChanged();
  }

  const tasks = room.tasks ? (room.tasks.revealed ? 'revealed' : 'secret') : 'off';

  if (room.started) return <p className="sr-only">The draft has started.</p>;

  const taskHelp = {
    off: 'Just the match.',
    secret:
      "You each get a task that is worth extra goals. You see the other one's once the score is final.",
    revealed:
      "You each get a task that is worth extra goals, and you see each other's from the start.",
  }[tasks];

  return (
    <div className="lobby">
      <Stadium own={false} sign="Drafter">
        <div className="face-off">
          <PlayerSticker name="You" seed={4} paper="#19b5c4" />
          <span aria-hidden="true">v</span>
          <PlayerSticker
            name={room.opponent ?? 'Nobody yet'}
            seed={3}
            paper="#ff6b3d"
            faded={room.opponent === null || room.opponentOffline}
          />
        </div>
      </Stadium>
      <section className="packet settings" aria-label="Settings">
        {room.creator ? (
          <>
            <fieldset aria-describedby={modeHelp}>
              <legend>Mode</legend>
              <div className="choice">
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
              </div>
              <p id={modeHelp}>{MODE_MEANS[room.mode]}</p>
            </fieldset>
            <fieldset>
              <legend>Extra goals</legend>
              <div className="choice">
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
              </div>
              <p>{taskHelp}</p>
            </fieldset>
            <button
              className="do"
              disabled={room.opponent === null}
              onClick={() => void send('start', 'POST')}
            >
              Start
            </button>
          </>
        ) : (
          <>
            <h2>Mode: {MODES[room.mode]}</h2>
            <p>{MODE_MEANS[room.mode]}</p>
            <h2>Tasks: {tasks}</h2>
            <p>{taskHelp}</p>
            <p className="note">{room.opponent} chooses the settings and starts the draft.</p>
          </>
        )}
        {failed && <p role="alert">That did not work. Try again.</p>}
      </section>
    </div>
  );
}
