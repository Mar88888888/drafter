import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let result: object | undefined;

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
      result,
      draft: {
        offered: [],
        formation: '4-4-2',
        opponentFormation: null,
        completed: { own: squad, opponent: squad },
      },
    }),
  );
}

async function openRoom(view?: object) {
  result = view;
  render(<App />);
  await screen.findByText('Opponent: Sam');
}

beforeEach(() => {
  window.history.replaceState(null, '', '/rooms/abc');
  localStorage.clear();
  localStorage.setItem('drafter.token.abc', 'mine');
  vi.stubGlobal('fetch', vi.fn(fakeApi));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const plain = (scored: number) => ({ scored, task: 0, shootout: 0, total: scored });

describe('the result', () => {
  it('FTR-MATCH-2-S8-T1 is not shown before there is one', async () => {
    await openRoom();
    expect(screen.queryByRole('heading', { name: 'Result' })).toBeNull();

    cleanup();
    await openRoom({ own: plain(1), opponent: plain(1), winner: null });
    expect(screen.getByRole('heading', { name: 'Result' })).toBeDefined();
  });

  it('FTR-MATCH-2-S18-T1 shows the extra goals and their reasons, the totals and the winner', async () => {
    await openRoom({
      own: { scored: 1, task: 3, shootout: 0, total: 4 },
      opponent: plain(2),
      winner: 'own',
    });

    expect(screen.getByText('You: 1 scored, 3 for a hard task')).toBeDefined();
    expect(screen.getByText('Sam: 2 scored')).toBeDefined();
    expect(screen.getByText('Total: You 4–2 Sam')).toBeDefined();
    expect(screen.getByText('You win!')).toBeDefined();
  });

  it('FTR-MATCH-2-S16-T1 FTR-MATCH-2-S18-T1 shows the goals for an easy task and a shoot-out', async () => {
    await openRoom({
      own: plain(1),
      opponent: { scored: 1, task: 1, shootout: 1, total: 3 },
      winner: 'opponent',
    });

    expect(
      screen.getByText('Sam: 1 scored, 1 for an easy task, 1 for the shoot-out'),
    ).toBeDefined();
    expect(screen.getByText('Sam wins!')).toBeDefined();
  });

  it('FTR-MATCH-2-S17-T2 shows a draw', async () => {
    await openRoom({ own: plain(2), opponent: plain(2), winner: null });

    expect(screen.getByText("It's a draw.")).toBeDefined();
  });
});
