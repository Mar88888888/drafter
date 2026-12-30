import type { RoomView } from '@drafter/domain';
import { useCallback, useEffect, useState } from 'react';
import { CompletedDraft } from './CompletedDraft.tsx';
import { Formations } from './Formations.tsx';
import { JoinRoom } from './JoinRoom.tsx';
import { Lobby } from './Lobby.tsx';
import { OpponentTasks } from './OpponentTasks.tsx';
import { Result } from './Result.tsx';
import { Score } from './Score.tsx';
import { Tasks } from './Tasks.tsx';
import { loadToken } from './token.ts';
import { watchRoom } from './watchRoom.ts';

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

  const isPlayer = room.status === 'player';

  useEffect(load, [load]);

  // A page that the browser restores is opened again, so ask the server for the room again.
  useEffect(() => {
    const reopen = (event: PageTransitionEvent) => {
      if (event.persisted) load();
    };
    window.addEventListener('pageshow', reopen);
    return () => window.removeEventListener('pageshow', reopen);
  }, [load]);

  // A player's page stays connected: the server sends changes, and knows that the page is open.
  useEffect(() => {
    const token = loadToken(roomId);
    if (!isPlayer || !token) return;
    return watchRoom(roomId, token, setRoom);
  }, [isPlayer, roomId]);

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
          {room.opponentOffline && <p>Your opponent is offline.</p>}
          <Lobby roomId={roomId} room={room} onChanged={load} />
          {room.tasks?.own && (
            <Tasks
              roomId={roomId}
              own={room.tasks.own}
              scoreFinal={!!room.score?.final}
              onChanged={load}
            />
          )}
          {room.tasks?.opponent && (
            <OpponentTasks tasks={room.tasks.opponent} opponent={room.opponent} />
          )}
          {room.result && <Result result={room.result} opponent={room.opponent} />}
          {room.score && (
            <Score roomId={roomId} score={room.score} opponent={room.opponent} onChanged={load} />
          )}
          {room.draft?.completed ? (
            <CompletedDraft
              roomId={roomId}
              completed={room.draft.completed}
              opponent={room.opponent}
              onChanged={load}
            />
          ) : (
            room.draft && (
              <Formations
                roomId={roomId}
                draft={room.draft}
                mode={room.mode}
                opponent={room.opponent}
                onChanged={load}
              />
            )
          )}
        </>
      );
  }
}
