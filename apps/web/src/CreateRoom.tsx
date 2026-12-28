import { type FormEvent, useState } from 'react';
import { saveToken } from './token.ts';

export function CreateRoom({ onCreated }: { onCreated: (roomId: string) => void }) {
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  async function create(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nickname }),
      });
      if (response.status === 400) {
        setError('A nickname must be 1 to 20 characters long.');
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { roomId, token } = (await response.json()) as { roomId: string; token: string };
      saveToken(roomId, token);
      onCreated(roomId);
    } catch {
      setError('The room could not be created. Try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={(event) => void create(event)}>
      <label>
        Nickname <input value={nickname} onChange={(event) => setNickname(event.target.value)} />
      </label>
      <button type="submit" disabled={sending}>
        Create room
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
