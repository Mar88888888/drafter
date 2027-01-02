import type { Position } from '@drafter/domain';

/** A place on the pitch: its line from the back, and how far it is from the middle, -1 to 1. */
export interface Place {
  line: number;
  across: number;
}

const LINES: readonly (readonly Position[])[] = [
  ['GK'],
  ['RB', 'CB', 'LB'],
  ['CDM'],
  ['RM', 'CM', 'LM'],
  ['CAM'],
  ['RW', 'ST', 'LW'],
];
const HOLDING = 2;
const MIDFIELD = 3;
const ATTACKING = 4;

/** How far apart neighbours in a line of one to five stand, when the middle to the edge is 1. */
const GAP = [0, 0, 0.6, 0.7, 0.58, 0.44];

/** Where each position of a formation stands. Positions are listed from right to left. */
export function layOut(positions: readonly Position[]): Place[] {
  const has = (position: Position) => positions.filter((one) => one === position).length;
  const lineOf = (position: Position) => {
    const line = LINES.findIndex((names) => names.includes(position));
    // Wide midfielders without a CM between them join the line that has someone in the middle.
    if (line !== MIDFIELD || has('CM') > 0) return line;
    if (has('CAM') === 0) return HOLDING;
    return has('CAM') === 1 && has('CDM') > 1 ? ATTACKING : line;
  };
  const lines = positions.map(lineOf);
  const used = [...new Set(lines)].sort();

  return positions.map((_, index) => {
    const line = lines[index]!;
    // In the order that they stand, because a CAM between RM and LM is listed between them or after.
    const row = positions
      .map((position, at) => ({ at, side: sideOf(position) }))
      .filter(({ at }) => lines[at] === line)
      .sort((a, b) => b.side - a.side || a.at - b.at);
    const place = row.findIndex(({ at }) => at === index);
    const wide = row.length === 2 && row.every(({ side }) => side !== 0);
    const gap = wide ? 1.6 : GAP[row.length]!;
    return { line: used.indexOf(line), across: ((row.length - 1) / 2 - place) * gap };
  });
}

function sideOf(position: Position): number {
  if (position === 'RB' || position === 'RM' || position === 'RW') return 1;
  if (position === 'LB' || position === 'LM' || position === 'LW') return -1;
  return 0;
}
