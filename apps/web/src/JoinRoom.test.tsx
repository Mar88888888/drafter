import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

/** A stand-in for the API with one room. Tests change `room` to move time on. */
let room: { creator: string; second: string | null } | null;

/** Sends the creator's open page the room as it is now. */
let tellCreator: (() => void) | undefined;

function fakeApi(path: string, init?: RequestInit) {
  if (path.endsWith('/events')) {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        tellCreator = () => {
          const view = { status: 'player', opponent: room?.second };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(view)}\n\n`));
        };
      },
    });
    return Promise.resolve(new Response(body));
  }
  if (!room) return Promise.resolve(json(404, {}));
  if (init?.method === 'POST') {
    const { nickname } = JSON.parse(init.body as string) as { nickname: string };
    if (room.second) return Promise.resolve(json(409, {}));
    if (!nickname.trim()) return Promise.resolve(json(400, {}));
    room.second = nickname;
    return Promise.resolve(json(201, { token: 'second' }));
  }
  const token = new Headers(init?.headers).get('authorization')?.replace('Bearer ', '');
  const view =
    token === 'creator'
      ? { status: 'player', opponent: room.second }
      : token === 'second'
        ? { status: 'player', opponent: room.creator }
        : { status: room.second ? 'full' : 'open' };
  return Promise.resolve(json(200, { roomId: 'abc', ...view }));
}

async function joinAs(nickname: string) {
  fireEvent.change(await screen.findByLabelText('Nickname'), { target: { value: nickname } });
  fireEvent.click(screen.getByRole('button', { name: 'Join room' }));
}

beforeEach(() => {
  tellCreator = undefined;
  room = { creator: 'Alex', second: null };
  window.history.replaceState(null, '', '/rooms/abc');
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(fakeApi));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('opening the link of a room', () => {
  it('FTR-ROOM-2-S1-T1 lets someone join with a nickname', async () => {
    render(<App />);
    await joinAs('Sam');

    await screen.findByText('Opponent: Alex');
    expect(room?.second).toBe('Sam');
  });

  it('FTR-ROOM-2-S5-T1 keeps the token in the browser', async () => {
    render(<App />);
    await joinAs('Sam');

    await screen.findByText('Opponent: Alex');
    expect(localStorage.getItem('drafter.token.abc')).toBe('second');
  });

  it('FTR-ROOM-2-S4-T1 says why a nickname was rejected', async () => {
    render(<App />);
    await joinAs('   ');

    expect((await screen.findByRole('alert')).textContent).toContain('1 to 20 characters');
  });

  it('FTR-ROOM-2-S7-T1 shows the creator the player who joins later', async () => {
    localStorage.setItem('drafter.token.abc', 'creator');
    render(<App />);
    await screen.findByText('Waiting for your opponent.');

    room = { creator: 'Alex', second: 'Sam' };

    // The page opens its stream after it shows the room, so wait for that.
    await waitFor(() => expect(tellCreator).toBeDefined());
    tellCreator!();

    await screen.findByText('Opponent: Sam');
  });

  it('FTR-ROOM-2-S3-T1 says "Room is full" to a third person', async () => {
    room = { creator: 'Alex', second: 'Sam' };
    render(<App />);

    await screen.findByText('Room is full');
    expect(screen.queryByLabelText('Nickname')).toBeNull();
  });

  it('FTR-ROOM-2-S9-T1 says "Room is full" when someone else was faster', async () => {
    render(<App />);
    await screen.findByLabelText('Nickname');

    room = { creator: 'Alex', second: 'Sam' };
    await joinAs('Kim');

    await screen.findByText('Room is full');
  });

  it('FTR-ROOM-2-S8-T1 says "Room not found or expired" for an unknown link', async () => {
    room = null;
    render(<App />);

    await screen.findByText('Room not found or expired');
  });

  it('FTR-ROOM-2-S8-T2 says the same for a deleted room, even with its token', async () => {
    localStorage.setItem('drafter.token.abc', 'creator');
    room = null;
    render(<App />);

    await screen.findByText('Room not found or expired');
  });

  it('FTR-ROOM-2-S10-T1 says "Room not found or expired" when joining a deleted room', async () => {
    render(<App />);
    await screen.findByLabelText('Nickname');

    room = null;
    await joinAs('Sam');

    await screen.findByText('Room not found or expired');
  });
});
