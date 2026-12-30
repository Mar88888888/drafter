import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let tasks: object;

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
      tasks,
      draft: {
        offered: [],
        formation: '4-4-2',
        opponentFormation: null,
        completed: { own: squad, opponent: squad },
      },
    }),
  );
}

async function openRoom(changes: object) {
  tasks = { own: { dealt: ['E01', 'H01'], kept: null }, ...changes };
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

const items = () =>
  within(screen.getByRole('list', { name: "Sam's tasks" }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe("the opponent's tasks", () => {
  it('FTR-TASK-2-S4-T1 FTR-TASK-2-S5-T1 say that the opponent has a task, and how hard it is', async () => {
    await openRoom({ revealed: false, opponent: { difficulty: 'hard' } });

    expect(screen.getByText('Sam has a hard task.')).toBeDefined();
    expect(screen.queryByRole('list', { name: "Sam's tasks" })).toBeNull();
  });

  it('FTR-TASK-2-S13-T1 show both dealt tasks while revealed', async () => {
    await openRoom({ revealed: true, opponent: { difficulty: null, dealt: ['E02', 'H02'] } });

    expect(items()).toEqual([
      'Score with a midfielder (CDM, CM, CAM, RM or LM in your formation) (easy)',
      'Score directly from a free kick (hard)',
    ]);
    expect(screen.queryByText(/^Sam has a/)).toBeNull();
  });

  it('FTR-TASK-2-S10-T1 mark the kept one while revealed', async () => {
    await openRoom({
      revealed: true,
      opponent: { difficulty: 'hard', dealt: ['E02', 'H02'], kept: 'H02' },
    });

    expect(items()[1]).toBe('Score directly from a free kick (hard): kept');
    expect(items()[0]).not.toContain('kept');
  });

  it.each([
    ['completed', 'Sam marked their task as completed.'],
    ['not-completed', 'Sam marked their task as not completed.'],
  ])('FTR-TASK-2-S11-T1 show the claim %s while revealed', async (claim, text) => {
    await openRoom({
      revealed: true,
      opponent: { difficulty: 'hard', dealt: ['E02', 'H02'], kept: 'H02', claim },
    });

    expect(screen.getByText(text)).toBeDefined();
  });
});
