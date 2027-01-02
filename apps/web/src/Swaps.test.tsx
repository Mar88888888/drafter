import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

const card = (max: number) => ({ position: 'CB', conditions: [{ type: 'rating', max }] });
const squad = () => ({ formation: '4-4-2', cards: Array.from({ length: 11 }, () => card(80)) });

type Swaps = Record<number, { approved: boolean; cards?: object[] }>;
let own: Swaps | undefined;
let theirs: Swaps | undefined;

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
          own: { ...squad(), ...(own && { swaps: own }) },
          opponent: { ...squad(), ...(theirs && { swaps: theirs }) },
        },
      },
    }),
  );
}

async function openRoom() {
  render(<App />);
  const item = async (name: string) =>
    within(within(await screen.findByRole('list', { name })).getAllByRole('listitem')[0]!);
  return { mine: await item('Your squad: 4-4-2'), sams: await item("Sam's squad: 4-4-2") };
}

const sent = { authorization: 'Bearer mine' };
const sentBody = (body: object) => ({
  headers: { ...sent, 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
const asks = (path: string, init: object) =>
  waitFor(() => expect(fetch).toHaveBeenCalledWith(`/api/rooms/abc/${path}`, init));

beforeEach(() => {
  own = undefined;
  theirs = undefined;
  window.history.replaceState(null, '', '/rooms/abc');
  localStorage.clear();
  localStorage.setItem('drafter.token.abc', 'mine');
  vi.stubGlobal('fetch', vi.fn(fakeApi));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('swapping a rule card', () => {
  it('FTR-DRAFT-5-S1-T1 asks to swap one of your own cards', async () => {
    const { mine, sams } = await openRoom();

    fireEvent.click(mine.getByRole('button', { name: 'Ask to swap' }));

    await asks('swaps/0', { method: 'POST', headers: sent });
    expect(sams.queryByRole('button')).toBeNull();
  });

  it('FTR-DRAFT-5-S6-T1 lets you answer with five cards or one', async () => {
    theirs = { 0: { approved: false } };
    const { sams } = await openRoom();

    fireEvent.click(sams.getByRole('button', { name: 'Offer five cards' }));
    await asks('swaps/0/approval', { method: 'POST', ...sentBody({ offer: 'five' }) });
    fireEvent.click(sams.getByRole('button', { name: 'Offer one random card' }));
    await asks('swaps/0/approval', { method: 'POST', ...sentBody({ offer: 'one' }) });
  });

  it('FTR-DRAFT-5-S5-T1 lets you refuse', async () => {
    theirs = { 0: { approved: false } };
    const { sams } = await openRoom();

    fireEvent.click(sams.getByRole('button', { name: 'Refuse' }));

    await asks('swaps/0/refusal', { method: 'POST', headers: sent });
  });

  it('FTR-DRAFT-5-S4-T1 says that your request is waiting for an answer', async () => {
    own = { 0: { approved: false } };
    const { mine } = await openRoom();

    expect(mine.getByText('Waiting for Sam to answer.')).toBeDefined();
    expect(mine.queryByRole('button')).toBeNull();
  });

  it('FTR-DRAFT-5-S7-T1 shows the five new cards and sends the one picked', async () => {
    own = { 0: { approved: true, cards: [81, 82, 83, 84, 85].map(card) } };
    const { mine } = await openRoom();

    expect(mine.getAllByRole('button')).toHaveLength(5);
    fireEvent.click(mine.getByRole('button', { name: 'max rating 83' }));
    fireEvent.click(mine.getByRole('button', { name: 'Put it in your squad' }));

    await asks('swaps/0/card', { method: 'PUT', ...sentBody({ card: 2 }) });
  });

  it('FTR-DRAFT-5-S9-T1 keeps the swapped card until the new one is confirmed', async () => {
    own = { 0: { approved: true, cards: [81, 82, 83, 84, 85].map(card) } };
    const { mine } = await openRoom();

    fireEvent.click(mine.getByRole('button', { name: 'max rating 83' }));

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetch).not.toHaveBeenCalledWith('/api/rooms/abc/swaps/0/card', expect.anything());
    expect(mine.getByText('max rating 80')).toBeDefined();
  });
});
