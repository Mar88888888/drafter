import type { Claim, OwnTasks } from '@drafter/domain';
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
    <>
      {own.kept === null ? (
        <>
          <h2>Choose your task</h2>
          {own.dealt.map((id) => (
            <button key={id} onClick={() => void send('task', { task: id })}>
              {describeTask(id)}
            </button>
          ))}
          <p>You can't change it later.</p>
        </>
      ) : (
        <>
          <h2>Your task</h2>
          <p>{describeTask(own.kept)}</p>
          {own.claim && <p>You marked it as {describeClaim(own.claim)}.</p>}
          {scoreFinal && !own.claim && (
            <>
              <button onClick={() => mark('completed')}>I completed it</button>
              <button onClick={() => mark('not-completed')}>I did not complete it</button>
            </>
          )}
        </>
      )}
      {failed && <p role="alert">That did not work. Try again.</p>}
    </>
  );
}
