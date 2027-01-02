import type { Card, Condition } from '@drafter/domain';
import { useId, type ReactNode } from 'react';
import { describeCard } from '../describeCard.ts';
import { Name } from '../Name.tsx';
import { faceOf, LEAGUES, printCondition } from './cardFace.ts';
import { FigureShape } from './Figure.tsx';
import { FLAGS } from './flags.tsx';
import { PLAYSTYLES } from './playstyles.ts';

export const SHIELD =
  'M100 4Q148 24 190 12L196 26V206Q196 230 172 239L100 266 28 239Q4 230 4 206V26L10 12Q52 24 100 4z';
const PICTURE = 'M14 24H186V166H14z';
const INK = '#23123a';
const PAPER = ['#ffb000', '#7ed957', '#ff6b3d', '#8fd3ff', '#ffe14d', '#c9a5ff'];
const METAL = { bronze: '#c98147', silver: '#b9c0c8', gold: '#e0b02c' };

const DOTS = Array.from({ length: 180 }, (_, i) => {
  const row = Math.floor(i / 15);
  return <circle key={i} cx={(i % 15) * 14 + (row % 2) * 7} cy={row * 14} r={0.3 + row * 0.42} />;
});

/** What a condition puts in the corner of the picture, and how high it is. */
function mark(condition: Condition, big: boolean): { height: number; drawing: ReactNode } | null {
  const size = big ? 37 : 42;
  const number = (value: string, unit: string) => ({
    height: size + (big ? 22 : 2),
    drawing: (
      <>
        <text
          className="mark-number"
          y={size * 0.76}
          fontSize={value.length > 2 ? size * 0.84 : size}
        >
          {value}
        </text>
        {/* On the pitch the unit would be too small to read. The text below has it. */}
        {big && (
          <text className="mark-unit" x="1" y={size * 0.76 + 20} fontSize="19">
            {unit}
          </text>
        )}
      </>
    ),
  });
  switch (condition.type) {
    case 'quality':
      return null;
    case 'rating':
      return number(String(condition.max), 'MAX');
    case 'stat':
      return condition.bound === 'min'
        ? number(`${condition.value}+`, condition.stat)
        : number(String(condition.value), `${condition.stat} MAX`);
    case 'height':
      return number(String(condition.value), condition.bound === 'min' ? 'CM MIN' : 'CM MAX');
    case 'gender':
      return {
        height: 57,
        drawing: (
          <g fill="none" stroke={INK} strokeWidth="6">
            {condition.value === 'female' ? (
              <path d="M8 15a12 12 0 1 0 24 0a12 12 0 1 0-24 0M20 27v21M10 38h20" />
            ) : (
              <path d="M5 29a12 12 0 1 0 24 0a12 12 0 1 0-24 0M26 20L40 6M27 5h14v14" />
            )}
          </g>
        ),
      };
    case 'league':
      return {
        height: 42,
        drawing: (
          <>
            <path d="M0 0h52v26l-26 10L0 26z" fill={INK} />
            <text className="mark-league" x="26" y="22" fontSize="21" textAnchor="middle">
              {LEAGUES[condition.value]}
            </text>
          </>
        ),
      };
    case 'nation':
      return {
        height: 44,
        drawing: (
          <>
            <svg width="52" height="35" viewBox="0 0 48 32">
              {FLAGS[condition.value]}
            </svg>
            <path d="M0 0h52v35H0z" fill="none" stroke={INK} strokeWidth="2" />
          </>
        ),
      };
    case 'playstyle':
      return {
        height: 58,
        drawing: (
          <>
            <path d="M26 0l26 26-26 26L0 26z" fill={INK} />
            <path
              d={PLAYSTYLES[condition.value]}
              transform="translate(12 12) scale(.58)"
              fill="none"
              stroke="#fff"
              strokeWidth="5"
              strokeLinejoin="round"
            />
          </>
        ),
      };
  }
}

interface Props {
  card: Card;
  /** The big cards to choose from have room for the full wording. */
  big?: boolean;
}

/** A rule card as a printed sticker. Screen readers get the rule in words. */
export function Sticker({ card, big = false }: Props) {
  const id = useId();
  const face = faceOf(card);
  const text = card.conditions.map((condition) => printCondition(condition, big));
  const tight = text.join(' ').length > 22 || text.some((line) => line.length > 16);
  const marks = card.conditions.map((condition) => mark(condition, big));
  const paper = face.quality ? METAL[face.quality] : PAPER[face.seed % PAPER.length];

  return (
    <span className="sticker">
      <svg viewBox="0 0 200 270" aria-hidden="true">
        <clipPath id={id}>
          <path d={PICTURE} />
        </clipPath>
        <path className="sticker-paper" d={SHIELD} />
        <g clipPath={`url(#${id})`}>
          <path d={PICTURE} fill={paper} />
          {face.quality ? (
            <path d="M0 120L130 0h34L0 156zM60 170L200 30v26L90 170z" fill="#fff" opacity=".55" />
          ) : (
            <>
              <g fill={INK} opacity=".85">
                {DOTS}
              </g>
              <path d="M14 24H78V166H14z" fill={paper} />
            </>
          )}
          <svg x="66" y="28" width="138" height="138" viewBox="0 4 200 198">
            <FigureShape {...face} seed={Math.floor(face.seed / PAPER.length)} />
          </svg>
        </g>
        <path d={PICTURE} fill="none" stroke={INK} strokeWidth="3" />
        <path
          d="M164 15Q180 15 190 12L196 26V46Q172 44 164 15z"
          fill="#d9d2e2"
          stroke={INK}
          strokeWidth="2.5"
        />
        {marks.map((one, index) => {
          const above = marks
            .slice(0, index)
            .reduce((sum, other) => sum + (other?.height ?? 0), 33);
          return (
            one && (
              <g key={index} transform={`translate(20 ${above})`}>
                {one.drawing}
              </g>
            )
          );
        })}
      </svg>
      <span className={tight ? 'sticker-text tight' : 'sticker-text'} aria-hidden="true">
        {text.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </span>
      <span className="sr-only">{describeCard(card)}</span>
    </span>
  );
}

/** A numbered place in the album that waits for its sticker. */
export function EmptySlot({ number, label }: { number?: number; label: string }) {
  return (
    <span className="sticker empty">
      <svg viewBox="0 0 200 270" aria-hidden="true">
        <path d={SHIELD} />
        {number !== undefined && (
          <text className="slot-number" x="100" y="148" textAnchor="middle" fontSize="86">
            {number}
          </text>
        )}
        <text
          className={number === undefined ? 'slot-number' : 'slot-position'}
          x="100"
          y={number === undefined ? 168 : 206}
          textAnchor="middle"
          fontSize={number === undefined ? 100 : 44}
        >
          {label}
        </text>
      </svg>
    </span>
  );
}

/** A player in the lobby or the result: a big sticker with a name instead of a rule. */
export function PlayerSticker({
  name,
  seed,
  paper,
  pose = 'plain',
  faded = false,
}: {
  name: string;
  seed: number;
  paper: string;
  pose?: 'plain' | 'flip' | 'throw';
  faded?: boolean;
}) {
  const id = useId();
  return (
    <span className={faded ? 'sticker player faded' : 'sticker player'} aria-hidden="true">
      <svg viewBox="0 0 200 270">
        <clipPath id={id}>
          <path d={PICTURE} />
        </clipPath>
        <path className="sticker-paper" d={SHIELD} />
        <g clipPath={`url(#${id})`}>
          <path d={PICTURE} fill={paper} />
          <g fill={INK} opacity=".85">
            {DOTS}
          </g>
          <svg x="26" y="28" width="148" height="138" viewBox="0 4 200 198">
            <FigureShape seed={seed} pose={pose} />
          </svg>
        </g>
        <path d={PICTURE} fill="none" stroke={INK} strokeWidth="3" />
      </svg>
      <span className={[...name].length > 11 ? 'sticker-text name tight' : 'sticker-text name'}>
        <span>
          <Name>{name}</Name>
        </span>
      </span>
    </span>
  );
}
