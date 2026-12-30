import type { PlayerResult, ResultView } from '@drafter/domain';

interface Props {
  result: ResultView;
  opponent: string | null;
}

/** The goals of a player, and what the extra ones are for. */
function describe({ scored, task, shootout }: PlayerResult): string {
  return [
    `${scored} scored`,
    // The goals of a task say how hard it was: an easy one is worth 1.
    ...(task ? [`${task} for ${task === 1 ? 'an easy' : 'a hard'} task`] : []),
    ...(shootout ? [`${shootout} for the shoot-out`] : []),
  ].join(', ');
}

export function Result({ result: { own, opponent: other, winner }, opponent }: Props) {
  return (
    <>
      <h2>Result</h2>
      <p>You: {describe(own)}</p>
      <p>
        {opponent}: {describe(other)}
      </p>
      <p>
        Total: You {own.total}–{other.total} {opponent}
      </p>
      <p>
        {winner === null ? "It's a draw." : winner === 'own' ? 'You win!' : `${opponent} wins!`}
      </p>
    </>
  );
}
