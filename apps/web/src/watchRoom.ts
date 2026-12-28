import type { RoomView } from '@drafter/domain';

const RECONNECT_MS = 1000;

/**
 * Keeps a stream of the room open while the page is open, and returns the function that stops it.
 * It uses fetch rather than EventSource, which can't send the token in a header.
 */
export function watchRoom(
  roomId: string,
  token: string,
  onView: (view: RoomView) => void,
): () => void {
  let connection: AbortController | undefined;

  async function read(signal: AbortSignal) {
    const response = await fetch(`/api/rooms/${roomId}/events`, {
      headers: { authorization: `Bearer ${token}` },
      signal,
    });
    if (!response.ok || !response.body) return;
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) return;
      const messages = (buffer + value).split('\n\n');
      buffer = messages.pop() ?? '';
      for (const message of messages) {
        const data = message.split('\n').find((line) => line.startsWith('data: '));
        if (data) onView(JSON.parse(data.slice('data: '.length)) as RoomView);
      }
    }
  }

  async function keepOpen(signal: AbortSignal) {
    while (!signal.aborted) {
      // A dropped connection is expected now and then, for example when the API restarts.
      await read(signal).catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, RECONNECT_MS));
    }
  }

  function start() {
    stop();
    connection = new AbortController();
    void keepOpen(connection.signal);
  }

  function stop() {
    connection?.abort();
  }

  // A browser can keep a page it has left, so say when it goes and when it comes back.
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', start);
  start();

  return () => {
    window.removeEventListener('pagehide', stop);
    window.removeEventListener('pageshow', start);
    stop();
  };
}
