import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

const cards = (max: number) =>
  Array.from({ length: 11 }, () => ({ position: 'CB', conditions: [{ type: 'rating', max }] }));

function fakeApi(path: string) {
  if (path.endsWith('/events')) return Promise.resolve(new Response(new ReadableStream()));
  return Promise.resolve(
    json(200, {
      roomId: 'abc',
      status: 'player',
      opponent: 'Sam',
      creator: true,
      mode: 'own',
      started: true,
      draft: {
        offered: [],
        formation: '4-4-2',
        opponentFormation: null,
        completed: {
          own: { formation: '4-4-2', cards: cards(80) },
          opponent: { formation: '4-3-3', cards: cards(85) },
        },
      },
    }),
  );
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

describe('a completed draft', () => {
  it('FTR-DRAFT-1-S13-T1 shows both squads', async () => {
    render(<App />);

    const mine = await screen.findByRole('list', { name: 'Your squad: 4-4-2' });
    const theirs = screen.getByRole('list', { name: "Sam's squad: 4-3-3" });

    expect(within(mine).getAllByText('max rating 80')).toHaveLength(11);
    expect(within(theirs).getAllByText('max rating 85')).toHaveLength(11);
    expect(screen.queryByRole('button', { name: /^Choose/ })).toBeNull();
  });
});
