/** Nobody's portrait: a player without a face. The pose and the shirt act out the rule. */
export type Pose = 'plain' | 'tall' | 'short' | 'flip' | 'slide' | 'header' | 'throw';

interface Props {
  seed: number;
  pose?: Pose;
  woman?: boolean;
  shirt?: readonly [string, string, string] | undefined;
}

const INK = '#23123a';
const PLAIN = [INK, INK, INK] as const;

const MOVES: Record<Pose, string | undefined> = {
  plain: undefined,
  tall: 'translate(-38 -52) scale(1.38)',
  short: 'translate(46 92) scale(.54)',
  flip: 'rotate(180 100 104)',
  slide: 'rotate(34 100 130)',
  header: 'rotate(14 100 190)',
  throw: 'translate(18 42) scale(.82)',
};

const HAIR = [
  'M68 76Q64 34 101 34t32 42q-4-20-14-25-22 8-40 0-8 7-11 25z',
  'M66 84Q48 66 58 46 66 20 100 20t42 26q10 20-8 38-2-22-12-28-22 6-44 0-10 6-12 28z',
  'M69 72Q68 42 100 42t31 30q-6-12-12-15H81q-8 3-12 15zM84 44Q86 18 104 14q12 10 12 30z',
  'M69 70Q70 41 100 41t31 29q-12-14-31-14t-31 14zM70 88q2 31 30 31t30-31q-6 14-14 14-16-6-32 0-8 0-14-14z',
  'M68 78Q60 30 108 30q34 4 24 48-4-16-8-22-26 2-38-10-8 12-18 32z',
];
const LONG_HAIR = 'M67 86Q58 32 101 32t33 54q-4-24-12-31-24 4-36-8-12 12-19 39z';

/** The figure in a box of 200, for use inside a larger drawing. */
export function FigureShape({ seed, pose = 'plain', woman = false, shirt = PLAIN }: Props) {
  return (
    <g transform={MOVES[pose]} stroke={INK} strokeWidth="6" strokeLinejoin="round">
      {woman && <path d="M126 44q36 2 30 52-2 26-14 34-2-40-20-56z" fill={INK} />}
      {pose === 'throw' && (
        <g fill="#fff">
          <path d="M40 176Q18 110 66 22l18 8Q58 100 74 160z" />
          <path d="M160 176Q182 110 134 22l-18 8q26 70 10 130z" />
          <circle cx="100" cy="6" r="25" />
          <path d="M100-6l11 8-4 13H93l-4-13z" fill={INK} />
        </g>
      )}
      <path d="M14 240Q16 152 74 137h52q58 15 60 103z" fill={shirt[1]} />
      <path d="M14 240Q16 152 74 137l-4 103z" fill={shirt[0]} />
      <path d="M186 240Q184 152 126 137l4 103z" fill={shirt[2]} />
      <path d="M82 104h36v32q-18 26-36 0z" fill="#fff" />
      <path d="M74 137q26 38 52 0" fill="none" stroke="#fff" strokeWidth="7" />
      <ellipse cx="68" cy="84" rx="6" ry="9" fill="#fff" />
      <ellipse cx="132" cy="84" rx="6" ry="9" fill="#fff" />
      <path d="M69 72Q69 42 100 42t31 30q2 50-31 50T69 72z" fill="#fff" />
      <path d={woman ? LONG_HAIR : HAIR[seed % HAIR.length]} fill={INK} />
    </g>
  );
}
