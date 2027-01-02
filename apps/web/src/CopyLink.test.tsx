import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const writeText = vi.fn<(text: string) => Promise<void>>();

function fakeApi(path: string) {
  if (path.endsWith('/events')) return Promise.resolve(new Response(new ReadableStream()));
  const room = { roomId: 'abc', status: 'player', opponent: null };
  return Promise.resolve(new Response(JSON.stringify(room)));
}

async function pressCopy() {
  render(<App />);
  const button = await screen.findByRole('button', { name: 'Copy link' });
  vi.useFakeTimers();
  await act(async () => {
    fireEvent.click(button);
    await Promise.resolve();
  });
  return button;
}

beforeEach(() => {
  window.history.replaceState(null, '', '/rooms/abc');
  localStorage.clear();
  localStorage.setItem('drafter.token.abc', 'mine');
  writeText.mockReset().mockResolvedValue();
  vi.stubGlobal('fetch', vi.fn(fakeApi));
  vi.stubGlobal('navigator', { clipboard: { writeText } });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('copying the room link', () => {
  it('FTR-ROOM-1-S7-T1 copies exactly the link', async () => {
    await pressCopy();

    expect(writeText.mock.calls).toEqual([[`${window.location.origin}/rooms/abc`]]);
  });

  it('FTR-ROOM-1-S8-T1 says "Copied" for 2 seconds', async () => {
    const button = await pressCopy();

    expect(button.textContent).toBe('Copied');
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(button.textContent).toBe('Copied');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(button.textContent).toBe('Copy link');
  });

  it('FTR-ROOM-1-S9-T1 asks to copy by hand if the browser refuses', async () => {
    writeText.mockRejectedValue(new Error('NotAllowedError'));
    const button = await pressCopy();

    expect(button.textContent).toBe('Copy link');
    expect(screen.getByRole('alert').textContent).toContain('by hand');
  });

  it('FTR-ROOM-1-S9-T1 asks to copy by hand if the browser has no clipboard', async () => {
    vi.stubGlobal('navigator', {});
    const button = await pressCopy();

    expect(button.textContent).toBe('Copy link');
    expect(screen.getByRole('alert').textContent).toContain('by hand');
  });
});
