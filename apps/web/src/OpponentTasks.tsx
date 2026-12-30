import type { OpponentTasks as Tasks } from '@drafter/domain';
import { describeClaim } from './describeClaim.ts';
import { describeTask } from './describeTask.ts';

interface Props {
  tasks: Tasks;
  opponent: string | null;
}

export function OpponentTasks({ tasks, opponent }: Props) {
  const { difficulty, dealt, kept, claim } = tasks;
  const title = `${opponent}'s tasks`;
  return (
    <>
      <h2>{title}</h2>
      {difficulty && (
        <p>
          {opponent} has {difficulty === 'easy' ? 'an easy' : 'a hard'} task.
        </p>
      )}
      {dealt && (
        <ul aria-label={title}>
          {dealt.map((id) => (
            <li key={id}>
              {describeTask(id)}
              {id === kept && ': kept'}
            </li>
          ))}
        </ul>
      )}
      {claim && (
        <p>
          {opponent} marked their task as {describeClaim(claim)}.
        </p>
      )}
    </>
  );
}
