import { useEffect, useState } from 'react';

export function RoomPage({ roomId }: { roomId: string }) {
  const [exists, setExists] = useState(false);
  const link = `${window.location.origin}/rooms/${roomId}`;

  useEffect(() => {
    void fetch(`/api/rooms/${roomId}`).then((response) => setExists(response.ok));
  }, [roomId]);

  if (!exists) return null;
  return (
    <p>
      Send this link to your friend: <a href={link}>{link}</a>
    </p>
  );
}
