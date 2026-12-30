import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let own: { dealt: string[]; kept: string | null } | undefined;
let refuse: boolean;

function fakeApi(path: string, init?: RequestInit) {
  if (path.endsWith('/events')) return Promise.resolve(new Response(new ReadableStream()));
  if (init?.method === 'PUT')
    return Promise.resolve(new Response(null, { status: refuse ? 409 : 200 }));
  const squad = { formation: '4-4-2', cards: [] };
  return Promise.resolve(
    json(200, {
      roomId: 'abc',
      status: 'player',
      opponent: 'Sam',
      creator: true,
      mode: 'own',
      started: true,
      tasks: { revealed: false, own },
      draft: {
        offered: [],
        formation: '4-4-2',
        opponentFormation: null,
        completed: { own: squad, opponent: squad },
      },
    }),
  );
}

async function openRoom() {
  render(<App />);
  await screen.findByText('Opponent: Sam');
}

const EASY = 'Score the first goal of the match (easy)';
const HARD = 'Score with a chip shot (hard)';

beforeEach(() => {
  own = { dealt: ['E01', 'H01'], kept: null };
  refuse = false;
  window.history.replaceState(null, '', '/rooms/abc');
  localStorage.clear();
  localStorage.setItem('drafter.token.abc', 'mine');
  vi.stubGlobal('fetch', vi.fn(fakeApi));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('choosing a task', () => {
  it('FTR-TASK-1-S8-T1 shows both tasks with their difficulty', async () => {
    await openRoom();

    expect(screen.getByRole('button', { name: EASY })).toBeDefined();
    expect(screen.getByRole('button', { name: HARD })).toBeDefined();
  });

  it('FTR-TASK-1-S10-T1 sends the task the player keeps', async () => {
    await openRoom();

    fireEvent.click(screen.getByRole('button', { name: HARD }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith('/api/rooms/abc/task', {
        method: 'PUT',
        headers: { authorization: 'Bearer mine', 'content-type': 'application/json' },
        body: JSON.stringify({ task: 'H01' }),
      }),
    );
  });

  it('FTR-TASK-1-S6-T1 shows only the kept task, with nothing left to choose', async () => {
    own = { dealt: ['E01', 'H01'], kept: 'H01' };
    await openRoom();

    expect(screen.getByText(HARD)).toBeDefined();
    expect(screen.queryByText(EASY)).toBeNull();
    expect(screen.queryByRole('button', { name: HARD })).toBeNull();
  });

  it('FTR-TASK-1-S6-T1 says so when the choice is rejected', async () => {
    refuse = true;
    await openRoom();

    fireEvent.click(screen.getByRole('button', { name: EASY }));

    expect((await screen.findByRole('alert')).textContent).toBe('That did not work. Try again.');
  });
});
