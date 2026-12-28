import type { RoomView } from '@drafter/domain';
import { useCallback, useEffect, useState } from 'react';
import { JoinRoom } from './JoinRoom.tsx';
import { loadToken } from './token.ts';

const POLL_MS = 2000;

type State = RoomView | { status: 'loading' } | { status: 'gone' };

/** The room as this browser may see it, or undefined if the server couldn't say. */
async function fetchRoom(roomId: string): Promise<State | undefined> {
  const token = loadToken(roomId);
  const response = await fetch(`/api/rooms/${roomId}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  if (response.status === 404) return { status: 'gone' };
  return response.ok ? ((await response.json()) as RoomView) : undefined;
}

export function RoomPage({ roomId }: { roomId: string }) {
  const [room, setRoom] = useState<State>({ status: 'loading' });
  const link = `${window.location.origin}/rooms/${roomId}`;

  const load = useCallback(
    () =>
      void fetchRoom(roomId).then((next) => {
        if (next) setRoom(next);
      }),
    [roomId],
  );

  const waiting = room.status === 'player' && room.opponent === null;

  useEffect(load, [load]);

  // Until the opponent arrives, ask again, so that the creator sees them without reloading.
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, load]);

  switch (room.status) {
    case 'loading':
      return null;
    case 'gone':
      return <p>Room not found or expired</p>;
    case 'full':
      return <p>Room is full</p>;
    case 'open':
      return (
        <JoinRoom roomId={roomId} onJoined={load} onRefused={(status) => setRoom({ status })} />
      );
    case 'player':
      return (
        <>
          <p>
            Send this link to your friend: <a href={link}>{link}</a>
          </p>
          <p>
            {room.opponent === null ? 'Waiting for your opponent.' : `Opponent: ${room.opponent}`}
          </p>
        </>
      );
  }
}
