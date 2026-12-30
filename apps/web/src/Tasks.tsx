import type { OwnTasks } from '@drafter/domain';
import { useState } from 'react';
import { describeTask } from './describeTask.ts';
import { sendToRoom } from './sendToRoom.ts';

interface Props {
  roomId: string;
  own: OwnTasks;
  onChanged: () => void;
}

export function Tasks({ roomId, own, onChanged }: Props) {
  const [failed, setFailed] = useState(false);

  async function keep(task: string) {
    setFailed(false);
    if (!(await sendToRoom(roomId, 'task', 'PUT', { task }))) setFailed(true);
    onChanged();
  }

  return (
    <>
      {own.kept === null ? (
        <>
          <h2>Choose your task</h2>
          {own.dealt.map((id) => (
            <button key={id} onClick={() => void keep(id)}>
              {describeTask(id)}
            </button>
          ))}
          <p>You can't change it later.</p>
        </>
      ) : (
        <>
          <h2>Your task</h2>
          <p>{describeTask(own.kept)}</p>
        </>
      )}
      {failed && <p role="alert">That did not work. Try again.</p>}
    </>
  );
}
