import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let score: object | undefined;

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
      score,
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
  score = view;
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

const input = (name: string) => screen.getByRole<HTMLInputElement>('spinbutton', { name });
const type = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const sends = (path: string, method: string, body: object) =>
  waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(`/api/rooms/abc/${path}`, {
      method,
      headers: { authorization: 'Bearer mine', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

const NOTHING = { final: null, entered: null };

describe('the score', () => {
  it('FTR-MATCH-1-S6-T1 cannot be entered before the server allows it', async () => {
    await openRoom();
    expect(screen.queryByRole('button', { name: 'Enter score' })).toBeNull();

    cleanup();
    await openRoom(NOTHING);
    expect(screen.getByRole('button', { name: 'Enter score' })).toBeDefined();
  });

  it('FTR-MATCH-1-S2-T1 is sent when you enter it', async () => {
    await openRoom(NOTHING);

    type('Your goals', '2');
    type("Sam's goals", '1');
    click('Enter score');

    await sends('score', 'PUT', { own: 2, opponent: 1 });
  });

  it('FTR-MATCH-1-S9-T1 FTR-MATCH-1-S10-T1 has a shoot-out winner only if it is level', async () => {
    await openRoom(NOTHING);
    const shootout = () => screen.queryByRole('combobox', { name: 'Penalty shoot-out' });
    type('Your goals', '1');
    type("Sam's goals", '2');
    expect(shootout()).toBeNull();

    type("Sam's goals", '1');
    fireEvent.change(shootout()!, { target: { value: 'opponent' } });
    click('Enter score');

    await sends('score', 'PUT', { own: 1, opponent: 1, shootout: 'opponent' });
  });

  it('FTR-MATCH-1-S9-T2 is sent without a shoot-out if there was none', async () => {
    await openRoom(NOTHING);

    type('Your goals', '1');
    type("Sam's goals", '1');
    click('Enter score');

    await sends('score', 'PUT', { own: 1, opponent: 1 });
  });

  it('FTR-MATCH-1-S3-T1 can be confirmed when the other player entered it', async () => {
    const entry = { own: 1, opponent: 1, shootout: 'own' };
    await openRoom({ final: null, entered: { score: entry, byYou: false } });

    expect(screen.getByText('Sam entered: You 1–1 Sam, you won the shoot-out')).toBeDefined();
    click('Confirm score');

    await sends('score/confirmation', 'POST', entry);
  });

  it('FTR-MATCH-1-S1-T2 waits for the other player when you entered it', async () => {
    const entry = { own: 2, opponent: 1 };
    await openRoom({ final: null, entered: { score: entry, byYou: true } });

    expect(screen.getByText('Waiting for Sam to confirm: You 2–1 Sam')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Confirm score' })).toBeNull();
  });

  it('FTR-MATCH-1-S11-T1 FTR-MATCH-1-S12-T1 shows the final score next to a correction', async () => {
    await openRoom({
      final: { own: 2, opponent: 1 },
      entered: { score: { own: 2, opponent: 2 }, byYou: false },
    });

    expect(screen.getByText('Final score: You 2–1 Sam')).toBeDefined();
    expect(screen.getByText('Sam suggests a correction: You 2–2 Sam')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Suggest a correction' })).toBeDefined();
  });
});
