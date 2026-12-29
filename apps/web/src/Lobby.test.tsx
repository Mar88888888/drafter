import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let room: {
  roomId: string;
  status: 'player';
  opponent: string | null;
  creator: boolean;
  mode: 'own' | 'opponent';
  started: boolean;
};

function fakeApi(path: string) {
  // The stream stays open and says nothing: these tests look at what the page asks for and shows.
  if (path.endsWith('/events')) return Promise.resolve(new Response(new ReadableStream()));
  return Promise.resolve(json(200, room));
}

async function openRoom(changes: Partial<typeof room> = {}) {
  room = { ...room, ...changes };
  render(<App />);
  await screen.findByRole('link', { name: /\/rooms\/abc$/ });
}

const ownTeam = () => screen.getByRole<HTMLInputElement>('radio', { name: 'Own team' });
const opponents = () => screen.getByRole<HTMLInputElement>('radio', { name: "Opponent's team" });
const startButton = () => screen.queryByRole<HTMLButtonElement>('button', { name: 'Start' });

beforeEach(() => {
  room = {
    roomId: 'abc',
    status: 'player',
    opponent: 'Sam',
    creator: true,
    mode: 'own',
    started: false,
  };
  window.history.replaceState(null, '', '/rooms/abc');
  localStorage.clear();
  localStorage.setItem('drafter.token.abc', 'mine');
  vi.stubGlobal('fetch', vi.fn(fakeApi));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the lobby', () => {
  it('FTR-DRAFT-6-S1-T1 shows own team as selected', async () => {
    await openRoom();

    expect(ownTeam().checked).toBe(true);
    expect(opponents().checked).toBe(false);
  });

  it('FTR-DRAFT-6-S2-T1 sends the mode that the creator chooses', async () => {
    await openRoom();

    fireEvent.click(opponents());

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith('/api/rooms/abc/mode', {
        method: 'PUT',
        headers: { authorization: 'Bearer mine', 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'opponent' }),
      }),
    );
  });

  it('FTR-DRAFT-6-S3-T1 shows the second player the mode without letting them change it', async () => {
    await openRoom({ creator: false, mode: 'opponent' });

    expect(screen.getByText("Mode: Opponent's team")).toBeDefined();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(startButton()).toBeNull();
  });

  it('FTR-DRAFT-6-S4-T1 asks to start the draft', async () => {
    await openRoom();

    fireEvent.click(startButton()!);

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith('/api/rooms/abc/start', {
        method: 'POST',
        headers: { authorization: 'Bearer mine' },
      }),
    );
  });

  it('FTR-DRAFT-6-S4-T1 says that the draft has started, and offers no changes', async () => {
    await openRoom({ started: true });

    expect(screen.getByText('The draft has started.')).toBeDefined();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(startButton()).toBeNull();
  });

  it('FTR-DRAFT-6-S4-T3 does not let the creator start alone', async () => {
    await openRoom({ opponent: null });

    expect(startButton()!.disabled).toBe(true);
  });
});
