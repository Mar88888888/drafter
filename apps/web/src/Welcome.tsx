import type { ReactNode } from 'react';
import { PlayerSticker } from './art/Sticker.tsx';
import { Stadium } from './art/Stadium.tsx';

/** The page before you are in a room. */
export function Welcome({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="lobby">
      <Stadium own={false} sign="Drafter">
        <div className="face-off">
          <PlayerSticker name="You" seed={4} paper="#19b5c4" pose="throw" />
          <span aria-hidden="true">v</span>
          <PlayerSticker name="Them" seed={3} paper="#ff6b3d" pose="flip" />
        </div>
      </Stadium>
      <section className="packet settings">
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
}
