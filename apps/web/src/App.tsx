import { useEffect, useState } from 'react';
import { CreateRoom } from './CreateRoom.tsx';
import { RoomPage } from './RoomPage.tsx';

const roomIdIn = (path: string): string | undefined => /^\/rooms\/([\w-]+)$/.exec(path)?.[1];

export function App() {
  const [roomId, setRoomId] = useState(() => roomIdIn(window.location.pathname));

  useEffect(() => {
    const follow = () => setRoomId(roomIdIn(window.location.pathname));
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, []);

  function open(id: string) {
    window.history.pushState(null, '', `/rooms/${id}`);
    setRoomId(id);
  }

  return (
    <main className="app">
      <h1>Drafter</h1>
      {roomId ? <RoomPage key={roomId} roomId={roomId} /> : <CreateRoom onCreated={open} />}
    </main>
  );
}
