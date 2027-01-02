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
      return <Dead>Room not found or expired</Dead>;
    case 'full':
      return <Dead>Room is full</Dead>;
    case 'open':
      return (
        <JoinRoom roomId={roomId} onJoined={load} onRefused={(status) => setRoom({ status })} />
      );
    case 'player':
      return <PlayerRoom {...{ roomId, room, load }} />;
  }
}

/** A link that leads nowhere for this person. */
function Dead({ children }: { children: string }) {
  return (
    <section className="dead">
      <p>{children}</p>
      <a href="/">Create a new room</a>
    </section>
  );
}

interface PlayerRoomProps {
  roomId: string;
  room: Extract<RoomView, { status: 'player' }>;
  load: () => void;
}

function PlayerRoom({ roomId, room, load }: PlayerRoomProps) {
  const { opponent, draft, score, tasks, result } = room;
  const link = `${window.location.origin}/rooms/${roomId}`;
  // You need your squad until the match is played, and the score after that.
  const played = !!(score?.final ?? score?.entered);

  const squads = draft?.completed && (
    <CompletedDraft
      key="squads"
      roomId={roomId}
      completed={draft.completed}
      opponent={opponent}
      onChanged={load}
    />
  );
  const match = (
    <div className="match" key="match">
      {tasks?.own && (
        <Tasks roomId={roomId} own={tasks.own} scoreFinal={!!score?.final} onChanged={load} />
      )}
      {tasks?.opponent && <OpponentTasks tasks={tasks.opponent} opponent={opponent} />}
      {score && <Score roomId={roomId} score={score} opponent={opponent} onChanged={load} />}
    </div>
  );
  const matchFirst = played || (tasks?.own && tasks.own.kept === null);

  return (
    <>
      <div className="room-bar">
        <p>{opponent === null ? 'Waiting for your opponent.' : `Opponent: ${opponent}`}</p>
        {room.opponentOffline && <p className="offline">Your opponent is offline.</p>}
      </div>
      <p className={opponent === null ? 'invite' : 'invite small'}>
        {opponent === null ? 'Send this link to your friend: ' : 'Link to this room: '}
        <a href={link}>{link}</a>
      </p>
      <Lobby roomId={roomId} room={room} onChanged={load} />
      {result && <Result result={result} opponent={opponent} />}
      {matchFirst ? [match, squads] : [squads, match]}
      {draft && !draft.completed && (
        <Formations
          roomId={roomId}
          draft={draft}
          mode={room.mode}
          opponent={opponent}
          onChanged={load}
        />
      )}
    </>
  );
}
