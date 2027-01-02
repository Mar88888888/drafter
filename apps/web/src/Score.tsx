import type { Score as Result, ScoreView } from '@drafter/domain';
import { useState } from 'react';
import { sendToRoom } from './sendToRoom.ts';

interface Props {
  roomId: string;
  score: ScoreView;
  opponent: string | null;
  onChanged: () => void;
}

export function Score({ roomId, score: { final, entered }, opponent, onChanged }: Props) {
  const [own, setOwn] = useState('');
  const [other, setOther] = useState('');
  const [shootout, setShootout] = useState('');
  const [failed, setFailed] = useState(false);

  const complete = own !== '' && other !== '';
  const level = complete && Number(own) === Number(other);

  async function send(path: string, method: string, score: Result) {
    setFailed(false);
    if (!(await sendToRoom(roomId, path, method, score))) setFailed(true);
    onChanged();
  }

  function enter() {
    const winner = shootout === 'own' || shootout === 'opponent' ? shootout : undefined;
    void send('score', 'PUT', {
      own: Number(own),
      opponent: Number(other),
      ...(level && winner && { shootout: winner }),
    });
  }

  const describe = (result: Result) => {
    const winner = result.shootout === 'own' ? 'you' : opponent;
    const suffix = result.shootout ? `, ${winner} won the shoot-out` : '';
    return `You ${result.own}–${result.opponent} ${opponent}${suffix}`;
  };

  const goals = (label: string, value: string, change: (value: string) => void) => (
    <label>
      {label}
      <input
        type="number"
        min={0}
        max={99}
        value={value}
        onChange={(event) => change(event.target.value)}
      />
    </label>
  );

  return (
    <section className="panel score">
      <h2>Score</h2>
      {final && <p className="big-line">Final score: {describe(final)}</p>}
      {entered &&
        (entered.byYou ? (
          <p className="big-line">
            Waiting for {opponent} to confirm: {describe(entered.score)}
          </p>
        ) : (
          <>
            <p className="big-line">
              {opponent} {final ? 'suggests a correction' : 'entered'}: {describe(entered.score)}
            </p>
            <button
              className="do"
              onClick={() => void send('score/confirmation', 'POST', entered.score)}
            >
              Confirm score
            </button>
          </>
        ))}
      <fieldset className="goals">
        <legend>After extra time, without a shoot-out</legend>
        {goals('Your goals', own, setOwn)}
        {goals(`${opponent}'s goals`, other, setOther)}
        {level && (
          <label className="shoot-out">
            Penalty shoot-out
            <select value={shootout} onChange={(event) => setShootout(event.target.value)}>
              <option value="">None</option>
              <option value="own">You won</option>
              <option value="opponent">{opponent} won</option>
            </select>
          </label>
        )}
        <button
          className={entered && !entered.byYou ? 'do second' : 'do'}
          disabled={!complete}
          onClick={enter}
        >
          {final ? 'Suggest a correction' : entered ? 'Enter a different score' : 'Enter score'}
        </button>
      </fieldset>
      {failed && <p role="alert">That did not work. Try again.</p>}
    </section>
  );
}
