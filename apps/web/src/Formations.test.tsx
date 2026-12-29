import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const offered = ['3-4-3', '4-4-2', '4-3-3', '5-3-2', '4-5-1'];

let draft: { offered: string[]; formation: string | null; opponentFormation: string | null };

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
      draft,
    }),
  );
}

async function openRoom(changes: Partial<typeof draft> = {}) {
  draft = { ...draft, ...changes };
  render(<App />);
  await screen.findByText('The draft has started.');
}

beforeEach(() => {
  draft = { offered, formation: null, opponentFormation: null };
  window.history.replaceState(null, '', '/rooms/abc');
  localStorage.clear();
  localStorage.setItem('drafter.token.abc', 'mine');
  vi.stubGlobal('fetch', vi.fn(fakeApi));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('choosing a formation', () => {
  it('FTR-DRAFT-4-S1-T1 shows the five offered formations', async () => {
    await openRoom();

    for (const name of offered) expect(screen.getByRole('button', { name })).toBeDefined();
  });

  it('FTR-DRAFT-4-S1-T1 sends the chosen one', async () => {
    await openRoom();

    fireEvent.click(screen.getByRole('button', { name: '4-4-2' }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith('/api/rooms/abc/formation', {
        method: 'PUT',
        headers: { authorization: 'Bearer mine', 'content-type': 'application/json' },
        body: JSON.stringify({ formation: '4-4-2' }),
      }),
    );
  });

  it('FTR-DRAFT-4-S3-T1 offers no change once chosen, and lists the positions', async () => {
    await openRoom({ formation: '4-4-2' });

    expect(screen.queryByRole('button', { name: '4-3-3' })).toBeNull();
    expect(screen.getByRole('list', { name: 'Your formation: 4-4-2' }).children).toHaveLength(11);
  });

  it("FTR-DRAFT-4-S5-T1 shows the owner's formation and its positions", async () => {
    await openRoom({ opponentFormation: '4-3-3' });

    const list = screen.getByRole('list', { name: "Sam's formation: 4-3-3" });
    expect(list.children).toHaveLength(11);
  });
});
