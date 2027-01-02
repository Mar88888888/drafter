import type { PlayerResult, ResultView } from '@drafter/domain';
import { PlayerSticker } from './art/Sticker.tsx';
import { Name } from './Name.tsx';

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
  /** The winner has both arms up, and the loser is stuck on upside down. */
  const pose = (side: 'own' | 'opponent') =>
    winner === null ? 'plain' : winner === side ? 'throw' : 'flip';

  return (
    <section className={`result ${winner ?? 'draw'}`}>
      <h2 className="sr-only">Result</h2>
      <p className="verdict">
        {winner === null ? (
          "It's a draw."
        ) : winner === 'own' ? (
          'You win!'
        ) : (
          <>
            <Name>{opponent}</Name> wins!
          </>
        )}
      </p>
      <p className="sr-only">
        Total: You {own.total}–{other.total} {opponent}
      </p>
      <div className="half own">
        <PlayerSticker name="You" seed={4} paper="#7ed957" pose={pose('own')} />
        <b aria-hidden="true">{own.total}</b>
        <p>You: {describe(own)}</p>
      </div>
      <div className="half theirs">
        <PlayerSticker name={opponent ?? ''} seed={3} paper="#ff6b3d" pose={pose('opponent')} />
        <b aria-hidden="true">{other.total}</b>
        <p>
          {opponent}: {describe(other)}
        </p>
      </div>
    </section>
  );
}
