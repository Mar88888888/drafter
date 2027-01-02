/** Draws the printed stadium: a crowd without faces around a pitch in the colour of its squad. */
const INK = '#23123a';

type Point = readonly [x: number, y: number];
/** On the ground. x is -1 to 1 between the touchlines, z is 0 at the near goal line and 1 at the far one. */
type Ground = readonly [x: number, z: number];

interface Camera {
  near: number;
  far: number;
  /** Half the width of the pitch, at both ends. */
  wNear: number;
  wFar: number;
}

/** Random, but the same on every draw. */
function randomFrom(seed: number) {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

/** The edge of the ground at some distance from the pitch: up one side, along the far end and back. */
function bowl(distance: number, steps: number): Ground[] {
  const x = 1.1 + distance;
  const z = 1.06 + distance * 0.6;
  const r = 0.3;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const mirrored = i > steps / 2;
    const t = (mirrored ? steps - i : i) / steps;
    const side = mirrored ? 1 : -1;
    if (t < 0.38) return [side * x, ((z - r * 0.65) * t) / 0.38 - 0.02];
    if (t < 0.44) {
      const angle = (((t - 0.38) / 0.06) * Math.PI) / 2;
      return [side * (x - r + r * Math.cos(angle)), z - r * 0.65 + r * 0.65 * Math.sin(angle)];
    }
    return [(side * (x - r) * (0.5 - t)) / 0.06, z];
  });
}

function markings(): Ground[][] {
  const arc = (z: number, from: number, to: number): Ground[] =>
    Array.from({ length: 41 }, (_, i) => {
      const angle = from + ((to - from) * i) / 40;
      return [Math.cos(angle) * 0.27, z + Math.sin(angle) * 0.175];
    });
  const box = (x: number, depth: number, end: 0 | 1): Ground[] => {
    const z = end ? 1 - depth : depth;
    return [[-x, end], [-x, z], [x, z], [x, end]]; // prettier-ignore
  };
  return [
    [[-1, 0], [-1, 1], [1, 1], [1, 0], [-1, 0]], // prettier-ignore
    [[-1, 0.5], [1, 0.5]], // prettier-ignore
    arc(0.5, 0, 2 * Math.PI),
    arc(0.11, 0.42, 2.72),
    arc(0.89, -2.72, -0.42),
    box(0.6, 0.16, 0),
    box(0.27, 0.055, 0),
    box(0.6, 0.16, 1),
    box(0.27, 0.055, 1),
  ];
}

export function drawStadium(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  { own, sign }: { own: boolean; sign: string },
) {
  const wide = w > 560;
  const camera: Camera = wide
    ? { near: h * 1.03, far: h * 0.2, wNear: w * 0.58, wFar: w * 0.36 }
    : { near: h, far: h * 0.15, wNear: w * 0.6, wFar: w * 0.41 };
  const random = randomFrom(41);
  const slope = camera.wNear / camera.wFar - 1;
  const scale = (z: number) => 1 / (1 + slope * z);
  const end = 1 - scale(1);
  const at = ([x, z]: Ground, height = 0): Point => [
    w / 2 + x * camera.wNear * scale(z),
    camera.near -
      ((camera.near - camera.far) * (1 - scale(z))) / end -
      height * camera.wNear * scale(z),
  ];
  const line = (points: readonly Point[]) => {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  };
  /** Everything in front of a line that runs around the ground. */
  const inside = (points: readonly Point[], colour: string) => {
    line([...points, [w * 3, h * 3], [-w * 2, h * 3]]);
    g.closePath();
    g.fillStyle = colour;
    g.fill();
  };

  const team = own ? '#19b5c4' : '#ff7fa8';
  const coats = [team, '#fff', '#ffe14d', team];
  g.fillStyle = INK;
  g.fillRect(0, 0, w, h);

  // The crowd, from the top row down.
  for (let row = 9; row >= 0; row--) {
    const path = bowl(0.13 + row * 0.085, 1600);
    const points = path.map((ground) => at(ground, 0.08 + row * 0.047));
    inside(points, row % 2 ? '#33204f' : INK);
    let last: Point | undefined;
    points.forEach((point, i) => {
      const [x, y] = point;
      const size = (wide ? 0.0185 : 0.036) * w * scale(path[i]![1]);
      if (last && Math.hypot(x - last[0], y - last[1]) < size * 2.5) return;
      last = point;
      if (x < -40 || x > w + 40 || y < -40 || random() < 0.07) return;
      const jump = random() < 0.16 ? size * 0.7 : 0;
      const head = y - size * 0.2 - jump;
      const outline = Math.max(1, size * 0.16);
      g.strokeStyle = INK;
      g.lineWidth = outline;
      g.fillStyle = coats[Math.floor(random() * coats.length)]!;
      g.beginPath();
      g.ellipse(x, head + size * 1.9, size * 1.15, size * 1.25, 0, Math.PI, 0);
      g.lineTo(x + size * 1.15, head + size * 4);
      g.lineTo(x - size * 1.15, head + size * 4);
      g.closePath();
      g.fill();
      g.stroke();
      if (jump) {
        g.lineWidth = size * 0.5;
        g.strokeStyle = '#fff';
        g.beginPath();
        for (const arm of [-1, 1]) {
          g.moveTo(x + arm * size, head + size);
          g.lineTo(x + arm * size * 1.25, head - size * 1.1);
        }
        g.stroke();
        g.strokeStyle = INK;
        g.lineWidth = outline;
      }
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x, head, size * 0.72, 0, 7);
      g.fill();
      g.stroke();
      g.fillStyle = INK;
      g.beginPath();
      g.arc(x, head - size * 0.1, size * 0.74, Math.PI, 0);
      g.fill();
    });
  }

  // The boards around the ground say whose squad this is.
  const edge = bowl(0, 300);
  const board = wide ? 0.055 : 0.08;
  g.lineWidth = 4;
  g.strokeStyle = INK;
  inside(
    edge.map((ground) => at(ground, board)),
    '#ffe14d',
  );
  g.stroke();
  inside(
    edge.map((ground) => at(ground)),
    own ? '#0f97a5' : '#f05f8e',
  );
  g.stroke();
  const farEnd = edge.filter(([, z]) => z >= 1.0599);
  const [left, bottom] = at(farEnd[0]!);
  const [right] = at(farEnd.at(-1)!);
  const height = bottom - at(farEnd[0]!, board)[1];
  g.save();
  g.beginPath();
  g.rect(left, bottom - height, right - left, height);
  g.clip();
  g.fillStyle = INK;
  g.font = `400 ${height * 0.66}px 'Dela Gothic One', sans-serif`;
  g.fillText(`${sign}    `.repeat(12), left + 6, bottom - height * 0.25);
  g.restore();

  // The grass, in two mown colours.
  const grass = own ? ['#19b5c4', '#3cc5d1'] : ['#ff7fa8', '#ff94b7'];
  for (let band = 0; band < 12; band++) {
    const [a, b] = [band / 12, (band + 1) / 12];
    line([at([-1.03, a]), at([-1.03, b]), at([1.03, b]), at([1.03, a])]);
    g.fillStyle = grass[band % 2]!;
    g.fill();
  }

  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  for (const marking of markings()) {
    for (let i = 1; i < marking.length; i++) {
      const [a, b] = [marking[i - 1]!, marking[i]!];
      // In short pieces, because a line gets thinner with distance.
      const pieces = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 12);
      const point = (t: number): Ground => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      for (let piece = 0; piece < pieces; piece++) {
        const from = point(piece / pieces);
        g.lineWidth = (wide ? 8 : 5) * scale(from[1]);
        line([at(from), at(point((piece + 1) / pieces))]);
        g.stroke();
      }
    }
  }

  g.strokeStyle = INK;
  g.lineWidth = wide ? 5 : 3;
  g.lineCap = 'square';
  line([at([-0.13, 1]), at([-0.13, 1], 0.1), at([0.13, 1], 0.1), at([0.13, 1])]);
  g.stroke();
}
