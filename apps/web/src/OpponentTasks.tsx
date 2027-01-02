import type { OpponentTasks as Tasks } from '@drafter/domain';
import { describeClaim } from './describeClaim.ts';
import { describeTask } from './describeTask.ts';
import { Name } from './Name.tsx';

interface Props {
  tasks: Tasks;
  opponent: string | null;
}

export function OpponentTasks({ tasks, opponent }: Props) {
  const { difficulty, dealt, kept, claim } = tasks;
  const title = `${opponent}'s tasks`;
  return (
    <section className="panel tasks theirs">
      <h2>
        <Name>{opponent}</Name>'s tasks
      </h2>
      {difficulty ? (
        <p>
          {opponent} has {difficulty === 'easy' ? 'an easy' : 'a hard'} task.
        </p>
      ) : (
        <p>{opponent} hasn't kept one yet.</p>
      )}
      {dealt && (
        <ul aria-label={title}>
          {dealt.map((id) => (
            <li key={id} className={id === kept ? 'kept' : undefined}>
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
    </section>
  );
}
