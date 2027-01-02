import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

const offered = [81, 82, 83, 84, 85].map((max) => ({
  position: 'GK',
  conditions: [{ type: 'rating', max }],
}));
const league = {
  position: 'GK',
  conditions: [
    { type: 'gender', value: 'female' },
    { type: 'league', value: 'liga-f' },
  ],
};

let slots: { offered?: object[]; card?: object }[];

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
      draft: { offered: [], formation: '4-4-2', opponentFormation: null, slots },
    }),
  );
}

async function openRoom(goalkeeper: (typeof slots)[number] = {}) {
  slots = [goalkeeper, ...Array.from({ length: 10 }, () => ({}))];
  render(<App />);
  await screen.findByRole('list', { name: 'Your formation: 4-4-2' });
}

const sent = { authorization: 'Bearer mine' };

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

describe('drafting a squad', () => {
  it('FTR-DRAFT-2-S4-T1 asks for the cards of the position that is chosen', async () => {
    await openRoom();

    fireEvent.click(screen.getByRole('button', { name: 'Choose GK' }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith('/api/rooms/abc/slots/0/cards', {
        method: 'POST',
        headers: sent,
      }),
    );
  });

  it('FTR-DRAFT-2-S5-T1 shows the five cards and sends the one picked', async () => {
    await openRoom({ offered });
    fireEvent.click(screen.getByRole('button', { name: 'Choose GK' }));

    const cards = within(await screen.findByRole('group', { name: 'Cards for GK' }));
    expect(cards.getAllByRole('button')).toHaveLength(5);
    fireEvent.click(cards.getByRole('button', { name: 'max rating 83' }));
    fireEvent.click(screen.getByRole('button', { name: 'Put it in your squad' }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith('/api/rooms/abc/slots/0/card', {
        method: 'PUT',
        headers: { ...sent, 'content-type': 'application/json' },
        body: JSON.stringify({ card: 2 }),
      }),
    );
  });

  it('FTR-DRAFT-2-S15-T1 picks nothing until the selected card is confirmed', async () => {
    await openRoom({ offered });
    fireEvent.click(screen.getByRole('button', { name: 'Choose GK' }));
    const cards = within(await screen.findByRole('group', { name: 'Cards for GK' }));

    fireEvent.click(cards.getByRole('button', { name: 'max rating 83' }));

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetch).not.toHaveBeenCalledWith('/api/rooms/abc/slots/0/card', expect.anything());
    expect(screen.getByRole('button', { name: 'Choose GK' })).toBeDefined();
  });

  it('FTR-DRAFT-2-S15-T2 picks the card that was selected last', async () => {
    await openRoom({ offered });
    fireEvent.click(screen.getByRole('button', { name: 'Choose GK' }));
    const cards = within(await screen.findByRole('group', { name: 'Cards for GK' }));

    fireEvent.click(cards.getByRole('button', { name: 'max rating 81' }));
    fireEvent.click(cards.getByRole('button', { name: 'max rating 84' }));
    fireEvent.click(screen.getByRole('button', { name: 'Put it in your squad' }));

    const picks = () =>
      vi.mocked(fetch).mock.calls.filter(([path]) => path === '/api/rooms/abc/slots/0/card');
    await waitFor(() => expect(picks()).toHaveLength(1));
    expect(picks()[0]![1]!.body).toBe(JSON.stringify({ card: 3 }));
  });

  it('FTR-DRAFT-2-S8-T1 shows the picked card and offers no other', async () => {
    await openRoom({ card: league });

    expect(screen.getByText('female, Liga F')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Choose GK' })).toBeNull();
  });
});
