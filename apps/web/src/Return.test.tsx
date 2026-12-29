import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const me = { roomId: 'abc', status: 'player', opponent: 'Sam', opponentOffline: false };

/** The streams that pages have open. */
let streams: { signal: AbortSignal; push: (view: object) => void; end: () => void }[] = [];

function fakeApi(path: string, init?: RequestInit) {
  const mine = new Headers(init?.headers).get('authorization') === 'Bearer creator';
  if (!path.endsWith('/events')) {
    return Promise.resolve(json(200, mine ? me : { roomId: 'abc', status: 'full' }));
  }
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      streams.push({
        signal: init!.signal!,
        push: (view) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(view)}\n\n`)),
        end: () => controller.close(),
      });
    },
  });
  return Promise.resolve(new Response(body, { status: 200 }));
}

const OFFLINE = 'Your opponent is offline.';

async function openRoom() {
  render(<App />);
  await screen.findByText('Opponent: Sam');
  await waitFor(() => expect(streams.length).toBeGreaterThan(0));
  return streams.at(-1)!;
}

beforeEach(() => {
  streams = [];
  window.history.replaceState(null, '', '/rooms/abc');
  localStorage.clear();
  localStorage.setItem('drafter.token.abc', 'creator');
  vi.stubGlobal('fetch', vi.fn(fakeApi));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('returning to a room', () => {
  it('FTR-ROOM-3-S1-T1 shows the same place after a reload', async () => {
    await openRoom();
    cleanup();

    await openRoom();

    expect(screen.queryByRole('button', { name: 'Join room' })).toBeNull();
  });

  it('FTR-ROOM-3-S2-T1 says "Room is full" to a player who lost their token', async () => {
    localStorage.clear();

    render(<App />);

    await screen.findByText('Room is full');
  });
});

describe('an offline opponent', () => {
  it('FTR-ROOM-3-S4-T1 is shown, and FTR-ROOM-3-S4-T2 no longer once they return', async () => {
    const stream = await openRoom();

    stream.push({ ...me, opponentOffline: true });
    await screen.findByText(OFFLINE);

    stream.push(me);
    await waitFor(() => expect(screen.queryByText(OFFLINE)).toBeNull());
  });

  it('FTR-ROOM-3-S4-T1 closes its stream when the page is left, so the server knows', async () => {
    const stream = await openRoom();

    window.dispatchEvent(new Event('pagehide'));

    expect(stream.signal.aborted).toBe(true);
  });

  it('FTR-ROOM-3-S4-T2 opens a new stream when the page comes back', async () => {
    await openRoom();
    window.dispatchEvent(new Event('pagehide'));

    window.dispatchEvent(new Event('pageshow'));

    await waitFor(() => expect(streams).toHaveLength(2));
  });

  it('FTR-ROOM-3-S4-T2 reconnects if the stream drops', async () => {
    const stream = await openRoom();

    stream.end();

    await waitFor(() => expect(streams).toHaveLength(2), { timeout: 3000 });
  });
});

describe('a page restored by the browser', () => {
  it('FTR-ROOM-4-S3-T1 opens the room again, so the server counts it', async () => {
    await openRoom();
    const opened = () =>
      vi.mocked(fetch).mock.calls.filter(([path]) => path === '/api/rooms/abc').length;
    const before = opened();

    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));

    await waitFor(() => expect(opened()).toBe(before + 1));
  });
});
