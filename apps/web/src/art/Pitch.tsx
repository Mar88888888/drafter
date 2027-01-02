import type { Position } from '@drafter/domain';
import type { CSSProperties, ReactNode } from 'react';
import { layOut } from './pitchLayout.ts';

interface Props {
  label: string;
  positions: readonly Position[];
  children: (position: Position, index: number) => ReactNode;
}

/** The 11 positions where they stand, as a list in the order of the formation. */
export function Pitch({ label, positions, children }: Props) {
  const places = layOut(positions);
  const lines = Math.max(...places.map(({ line }) => line)) + 1;
  return (
    <ul className="pitch" aria-label={label} style={{ '--lines': lines } as CSSProperties}>
      {positions.map((position, index) => {
        const { line, across } = places[index]!;
        // Lines further away are narrower.
        const spread = 1 - 0.14 * (line / (lines - 1));
        const style = { gridRow: lines - line, zIndex: lines - line, '--across': across * spread };
        return (
          <li key={index} style={style as CSSProperties}>
            {children(position, index)}
          </li>
        );
      })}
    </ul>
  );
}
