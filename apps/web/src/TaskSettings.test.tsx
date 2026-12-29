import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let room: { creator: boolean; tasks?: { revealed: boolean } };

function fakeApi(path: string) {
  if (path.endsWith('/events')) return Promise.resolve(new Response(new ReadableStream()));
  return Promise.resolve(
    json(200, {
      roomId: 'abc',
      status: 'player',
      opponent: 'Sam',
      mode: 'own',
      started: false,
      ...room,
    }),
  );
}

async function openRoom(changes: Partial<typeof room> = {}) {
  room = { ...room, ...changes };
  render(<App />);
  await screen.findByText('Opponent: Sam');
}

const tasksBox = () => screen.getByRole<HTMLInputElement>('checkbox', { name: 'Tasks' });
const radio = (name: string) => screen.queryByRole<HTMLInputElement>('radio', { name });
const sends = (body: object) =>
  waitFor(() =>
    expect(fetch).toHaveBeenCalledWith('/api/rooms/abc/tasks', {
      method: 'PUT',
      headers: { authorization: 'Bearer mine', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  room = { creator: true };
  window.history.replaceState(null, '', '/rooms/abc');
  localStorage.clear();
  localStorage.setItem('drafter.token.abc', 'mine');
  vi.stubGlobal('fetch', vi.fn(fakeApi));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the task settings', () => {
  it('FTR-TASK-6-S1-T1 show tasks as off, with no visibility to choose', async () => {
    await openRoom();

    expect(tasksBox().checked).toBe(false);
    expect(radio('Secret')).toBeNull();
  });

  it('FTR-TASK-6-S2-T1 send that the creator turns tasks on', async () => {
    await openRoom();

    fireEvent.click(tasksBox());

    await sends({ on: true });
  });

  it('FTR-TASK-6-S6-T1 send that the creator chooses revealed tasks', async () => {
    await openRoom({ tasks: { revealed: false } });
    expect(radio('Secret')!.checked).toBe(true);

    fireEvent.click(radio('Revealed')!);

    await sends({ revealed: true });
  });

  it('FTR-TASK-6-S3-T1 show the second player the setting without letting them change it', async () => {
    await openRoom({ creator: false, tasks: { revealed: true } });

    expect(screen.getByText('Tasks: revealed')).toBeDefined();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
  });
});
