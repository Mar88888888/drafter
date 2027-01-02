import { TASKS, type Claim, type OwnTasks } from '@drafter/domain';
import { useState } from 'react';
import { describeClaim } from './describeClaim.ts';
import { describeTask } from './describeTask.ts';
import { sendToRoom } from './sendToRoom.ts';

interface Props {
  roomId: string;
  own: OwnTasks;
  /** Whether both players have confirmed a score. */
  scoreFinal: boolean;
  onChanged: () => void;
}

export function Tasks({ roomId, own, scoreFinal, onChanged }: Props) {
  const [failed, setFailed] = useState(false);

  async function send(path: string, body: object) {
    setFailed(false);
    if (!(await sendToRoom(roomId, path, 'PUT', body))) setFailed(true);
    onChanged();
  }

  function mark(claim: Claim) {
    const question = `Mark your task as ${describeClaim(claim)}? You can't change it later.`;
    if (window.confirm(question)) void send('task/claim', { claim });
  }

  return (
    <section className={own.kept === null ? 'panel tasks choosing' : 'panel tasks'}>
      {own.kept === null ? (
        <>
          <h2>Choose your task</h2>
          <div className="task-cards">
            {own.dealt.map((id) => {
              const task = TASKS.find((other) => other.id === id);
              return (
                <button
                  key={id}
                  className={`task ${task?.difficulty}`}
                  aria-label={describeTask(id)}
                  onClick={() => void send('task', { task: id })}
                >
                  <b>{task?.difficulty === 'easy' ? 'Easy' : 'Hard'}</b>
                  <span>{task?.text}</span>
                  <i>{task?.difficulty === 'easy' ? '+1 goal' : '+3 goals'}</i>
                </button>
              );
            })}
          </div>
          <p>You can't change it later.</p>
        </>
      ) : (
        <>
          <h2>Your task</h2>
          <p className="task-text">{describeTask(own.kept)}</p>
          {own.claim && <p>You marked it as {describeClaim(own.claim)}.</p>}
          {scoreFinal && !own.claim && (
            <div className="buttons">
              <button className="do" onClick={() => mark('completed')}>
                I completed it
              </button>
              <button className="do second" onClick={() => mark('not-completed')}>
                I did not complete it
              </button>
            </div>
          )}
        </>
      )}
      {failed && <p role="alert">That did not work. Try again.</p>}
    </section>
  );
}
