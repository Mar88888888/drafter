import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let own: object;
let final: object | null;

function fakeApi(path: string) {
  if (path.endsWith('/events')) return Promise.resolve(new Response(new ReadableStream()));
  const squad = { formation: '4-4-2', cards: [] };
  return Promise.resolve(
    json(200, {
      roomId: 'abc',
      status: 'player',
      opponent: 'Sam',
      creator: true,
      mode: 'own',
      started: true,
      score: { final, entered: null },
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

async function openRoom(claim?: string) {
  own = { dealt: ['E01', 'H01'], kept: 'H01', ...(claim && { claim }) };
  render(<App />);
  await screen.findByText('Opponent: Sam');
}

beforeEach(() => {
  final = { own: 2, opponent: 1 };
  window.history.replaceState(null, '', '/rooms/abc');
  localStorage.clear();
  localStorage.setItem('drafter.token.abc', 'mine');
  vi.stubGlobal('fetch', vi.fn(fakeApi));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const DONE = 'I completed it';
const NOT_DONE = 'I did not complete it';
const changes = () => vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === 'PUT');

/** The browser's confirmation dialog, answered with OK or Cancel. */
function dialog(answer: boolean) {
  const confirm = vi.fn((question?: string) => question !== undefined && answer);
  vi.stubGlobal('confirm', confirm);
  return confirm;
}

describe('marking your own task', () => {
  it.each([
    ['FTR-TASK-3-S1-T1', DONE, 'completed'],
    ['FTR-TASK-3-S1-T2', NOT_DONE, 'not-completed'],
  ])('%s sends the claim after the dialog', async (_, button, claim) => {
    const confirm = dialog(true);
    await openRoom();

    click(button);

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith('/api/rooms/abc/task/claim', {
        method: 'PUT',
        headers: { authorization: 'Bearer mine', 'content-type': 'application/json' },
        body: JSON.stringify({ claim }),
      }),
    );
    expect(confirm).toHaveBeenCalledOnce();
  });

  it('FTR-TASK-3-S6-T1 sends nothing if you cancel the dialog', async () => {
    const confirm = dialog(false);
    await openRoom();

    click(DONE);

    expect(confirm).toHaveBeenCalledOnce();
    expect(changes()).toEqual([]);
    // You can still choose.
    expect(screen.getByRole('button', { name: DONE })).toBeDefined();
  });

  it('FTR-TASK-3-S2-T1 is not offered until the score is final', async () => {
    final = null;
    await openRoom();
    expect(screen.queryByRole('button', { name: DONE })).toBeNull();

    cleanup();
    final = { own: 2, opponent: 1 };
    await openRoom();
    expect(screen.getByRole('button', { name: DONE })).toBeDefined();
  });

  it.each([
    ['completed', 'You marked it as completed.'],
    ['not-completed', 'You marked it as not completed.'],
  ])('FTR-TASK-3-S5-T1 shows %s with nothing left to choose', async (claim, text) => {
    await openRoom(claim);

    expect(screen.getByText(text)).toBeDefined();
    expect(screen.queryByRole('button', { name: DONE })).toBeNull();
    expect(screen.queryByRole('button', { name: NOT_DONE })).toBeNull();
  });
});
