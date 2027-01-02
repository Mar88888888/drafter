import { type FormEvent, useState } from 'react';

interface Props {
  button: string;
  /** Returns the message to show, or nothing on success. */
  onSubmit: (nickname: string) => Promise<string | void>;
  /** Shown if the request itself fails. */
  failure: string;
}

export const INVALID_NICKNAME = 'A nickname must be 1 to 20 characters long.';

export function NicknameForm({ button, onSubmit, failure }: Props) {
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError('');
    try {
      setError((await onSubmit(nickname)) ?? '');
    } catch {
      setError(failure);
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="nickname" onSubmit={(event) => void submit(event)}>
      <label>
        Nickname <input value={nickname} onChange={(event) => setNickname(event.target.value)} />
      </label>
      <button className="do" type="submit" disabled={sending}>
        {button}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

export const postNickname = (path: string, nickname: string) =>
  fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nickname }),
  });
