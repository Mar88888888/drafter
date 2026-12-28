import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

/** A stand-in for the API that knows the rooms it created. */
function fakeApi() {
  let count = 0;
  return vi.fn((path: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      count += 1;
      return Promise.resolve(json(201, { roomId: `room-${count}`, token: `token-${count}` }));
    }
    const roomId = path.replace('/api/rooms/', '');
    return Promise.resolve(json(200, { roomId }));
  });
}

async function createRoomAs(nickname: string) {
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: nickname } });
  fireEvent.click(screen.getByRole('button', { name: 'Create room' }));
  return screen.findByRole<HTMLAnchorElement>('link', { name: /\/rooms\// });
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  localStorage.clear();
  vi.stubGlobal('fetch', fakeApi());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('shows the app name', () => {
  render(<App />);

  expect(screen.getByRole('heading', { name: 'Drafter' })).toBeDefined();
});

describe('creating a room', () => {
  it('FTR-ROOM-1-S2-T1 shows the creator a link to their room', async () => {
    render(<App />);

    const link = await createRoomAs('Alex');

    expect(link.href).toBe(`${window.location.origin}/rooms/room-1`);
    expect(window.location.pathname).toBe('/rooms/room-1');
  });

  it('FTR-ROOM-1-S2-T1 opens the room that the link names', async () => {
    window.history.replaceState(null, '', '/rooms/first');

    render(<App />);

    const link = await screen.findByRole<HTMLAnchorElement>('link', { name: /\/rooms\// });
    expect(link.href).toBe(`${window.location.origin}/rooms/first`);
    expect(fetch).toHaveBeenCalledWith('/api/rooms/first');
  });

  it('FTR-ROOM-1-S4-T1 keeps a token for each room in the browser', async () => {
    render(<App />);
    await createRoomAs('Alex');
    cleanup();
    window.history.replaceState(null, '', '/');
    render(<App />);
    await createRoomAs('Alex');

    expect(localStorage.getItem('drafter.token.room-1')).toBe('token-1');
    expect(localStorage.getItem('drafter.token.room-2')).toBe('token-2');
  });

  it('FTR-ROOM-1-S3-T1 says why a nickname was rejected and stays on the form', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(400, {})));
    render(<App />);

    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

    expect((await screen.findByRole('alert')).textContent).toContain('1 to 20 characters');
    expect(window.location.pathname).toBe('/');
  });
});
