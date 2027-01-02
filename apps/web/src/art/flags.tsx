import type { ReactNode } from 'react';

/** Flags in a box of 48 by 32, simplified to what is still clear at 20 pixels. */
type Stripe = readonly [colour: string, from: number, size: number];

const down = (...stripes: Stripe[]) =>
  stripes.map(([fill, y, height]) => <rect key={y} y={y} width="48" height={height} fill={fill} />);
const across = (...stripes: Stripe[]) =>
  stripes.map(([fill, x, width]) => <rect key={x} x={x} width={width} height="32" fill={fill} />);

/** A cross through the whole flag, in one or two colours. */
const cross = (ground: string, x: number, ...lines: [colour: string, width: number][]) => (
  <>
    {down([ground, 0, 32])}
    {lines.map(([stroke, width]) => (
      <path key={width} d={`M${x} 0v32M0 16h48`} stroke={stroke} strokeWidth={width} />
    ))}
  </>
);

export const FLAGS: Record<string, ReactNode> = {
  spain: down(['#aa151b', 0, 8], ['#f1bf00', 8, 16], ['#aa151b', 24, 8]),
  argentina: (
    <>
      {down(['#74acdf', 0, 11], ['#fff', 11, 10], ['#74acdf', 21, 11])}
      <circle cx="24" cy="16" r="4" fill="#f6b40e" />
    </>
  ),
  france: across(['#0055a4', 0, 16], ['#fff', 16, 16], ['#ef4135', 32, 16]),
  england: cross('#fff', 24, ['#ce1124', 7]),
  portugal: (
    <>
      {across(['#046a38', 0, 19], ['#da291c', 19, 29])}
      <circle cx="19" cy="16" r="6.5" fill="#ffe900" />
      <circle cx="19" cy="16" r="3.5" fill="#fff" />
    </>
  ),
  brazil: (
    <>
      {down(['#009739', 0, 32])}
      <path d="M24 3l20 13-20 13L4 16z" fill="#fedd00" />
      <circle cx="24" cy="16" r="6.5" fill="#012169" />
    </>
  ),
  morocco: (
    <>
      {down(['#c1272d', 0, 32])}
      <path d="M24 7l5 16-14-10h18L19 23z" fill="none" stroke="#006233" strokeWidth="2.4" />
    </>
  ),
  belgium: across(['#000', 0, 16], ['#fdda24', 16, 16], ['#ef3340', 32, 16]),
  netherlands: down(['#ae1c28', 0, 11], ['#fff', 11, 10], ['#21468b', 21, 11]),
  colombia: down(['#fcd116', 0, 16], ['#003893', 16, 8], ['#ce1126', 24, 8]),
  germany: down(['#000', 0, 11], ['#dd0000', 11, 10], ['#ffce00', 21, 11]),
  switzerland: (
    <>
      {down(['#da291c', 0, 32])}
      <path d="M24 6v20M14 16h20" stroke="#fff" strokeWidth="6.5" />
    </>
  ),
  mexico: (
    <>
      {across(['#006847', 0, 16], ['#fff', 16, 16], ['#ce1126', 32, 16])}
      <circle cx="24" cy="16" r="4.5" fill="#8c6a2f" />
    </>
  ),
  italy: across(['#008c45', 0, 16], ['#f4f5f0', 16, 16], ['#cd212a', 32, 16]),
  croatia: (
    <>
      {down(['#e0202c', 0, 11], ['#fff', 11, 10], ['#1f2f86', 21, 11])}
      <path d="M19 8h10v13q-5 5-10 0z" fill="#e0202c" />
      <path d="M19 8h5v5h-5zM24 13h5v5h-5z" fill="#fff" />
    </>
  ),
  usa: (
    <>
      {down(['#fff', 0, 32])}
      <path d="M0 2.5h48M0 11.5h48M0 20.5h48M0 29.5h48" stroke="#b31942" strokeWidth="4.6" />
      <path d="M0 0h22v18H0z" fill="#0a3161" />
      <path d="M4 5h15M4 9h15M4 13h15" stroke="#fff" strokeWidth="2" strokeDasharray="2 4" />
    </>
  ),
  japan: (
    <>
      {down(['#fff', 0, 32])}
      <circle cx="24" cy="16" r="9" fill="#bc002d" />
    </>
  ),
  senegal: (
    <>
      {across(['#00853f', 0, 16], ['#fdef42', 16, 16], ['#e31b23', 32, 16])}
      <path d="M24 9l4 13-10-8h12l-10 8z" fill="#00853f" />
    </>
  ),
  norway: cross('#ba0c2f', 17, ['#fff', 9], ['#00205b', 4.5]),
  uruguay: (
    <>
      {down(['#fff', 0, 32])}
      <path d="M0 6h48M0 14h48M0 22h48M0 30h48" stroke="#4a90d0" strokeWidth="4" />
      <path d="M0 0h18v16H0z" fill="#fff" />
      <circle cx="9" cy="8" r="5" fill="#f5b400" />
    </>
  ),
  denmark: cross('#c8102e', 17, ['#fff', 5]),
  austria: down(['#c8102e', 0, 11], ['#fff', 11, 10], ['#c8102e', 21, 11]),
  iran: down(['#239f40', 0, 11], ['#fff', 11, 10], ['#da0000', 21, 11]),
  ecuador: down(['#ffd100', 0, 16], ['#0033a0', 16, 8], ['#ce1126', 24, 8]),
  canada: (
    <>
      {across(['#d80621', 0, 12], ['#fff', 12, 24], ['#d80621', 36, 12])}
      <path d="M24 6l3 6 5-2-2 7 3 1-6 5h-2v4h-2v-4h-2l-6-5 3-1-2-7 5 2z" fill="#d80621" />
    </>
  ),
  ukraine: down(['#0057b7', 0, 16], ['#ffd700', 16, 16]),
};

type Shirt = readonly [left: string, middle: string, right: string];
const plain = (colour: string): Shirt => [colour, colour, colour];

/** The colours that a nation's player wears: left sleeve, body, right sleeve. */
export const SHIRTS: Record<string, Shirt> = {
  spain: plain('#aa151b'),
  argentina: ['#74acdf', '#fff', '#74acdf'],
  france: ['#0055a4', '#0055a4', '#ef4135'],
  england: ['#fff', '#fff', '#ce1124'],
  portugal: ['#da291c', '#da291c', '#046a38'],
  brazil: ['#fedd00', '#fedd00', '#009739'],
  morocco: ['#c1272d', '#c1272d', '#006233'],
  belgium: ['#fdda24', '#ef3340', '#fdda24'],
  netherlands: plain('#f36c21'),
  colombia: ['#fcd116', '#fcd116', '#003893'],
  germany: ['#dd0000', '#fff', '#ffce00'],
  switzerland: plain('#da291c'),
  mexico: ['#006847', '#006847', '#ce1126'],
  italy: plain('#1f5fb8'),
  croatia: ['#e0202c', '#fff', '#e0202c'],
  usa: ['#b31942', '#fff', '#0a3161'],
  japan: plain('#1f2f86'),
  senegal: ['#00853f', '#fff', '#fdef42'],
  norway: ['#ba0c2f', '#ba0c2f', '#00205b'],
  uruguay: plain('#6bb3ea'),
  denmark: ['#c8102e', '#c8102e', '#fff'],
  austria: ['#c8102e', '#fff', '#c8102e'],
  iran: ['#239f40', '#fff', '#da0000'],
  ecuador: ['#ffd100', '#ffd100', '#0033a0'],
  canada: ['#d80621', '#fff', '#d80621'],
  ukraine: ['#ffd700', '#ffd700', '#0057b7'],
};
