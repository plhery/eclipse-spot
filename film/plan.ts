// The map of the film: the site's own ground from above, but cut along smooth lines. The site shows it as small squares.
import { HOUSE, TREE } from '../src/around';
import { inFront, shaded } from '../src/judge';
import { clamp, cross, INK, mix, PAPER, RAD, type Scene } from '../src/scene';
import { USE } from '../src/tiles';

type Ink = readonly [number, number, number];
const GROUND: Ink = [240, 212, 158];
const ROAD: Ink = [250, 238, 214];
const SEA: Ink = [138, 192, 216];
const ROOF: Ink = [206, 164, 130];
const LEAVES: Ink = [126, 165, 104];
const SHADE: Ink = [52, 34, 128];
const ROCK: Ink = [238, 212, 166];
const SCRUB: Ink = [178, 200, 142];
const CONTOUR: Ink = [138, 84, 66];
/** Metres from one line of height to the next. Every fifth is a strong one. */
const LINES = 20;
/** How far a corner is rounded, in cells. */
const ROUND = 1.1;

/** Drawn once, however the map moves: `x`, `y` in metres lie at `pin`. */
export function plan(
  scene: Scene,
  x: number,
  y: number,
  pin: { x: number; y: number },
  w: number,
  h: number,
  r: number,
  /** A mountain: slopes and lines of height instead of plain ground. */
  steep = false,
) {
  const { around: a, zoom: z, up } = scene;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.round(w * r), Math.round(h * r)];
  const c = canvas.getContext('2d')!;
  // A square of cells large enough for all of it, whichever way it is turned.
  const half = Math.ceil(Math.hypot(w, h) / z / a.res) + 6;
  const n = half * 2;
  const mask = (is: (k: number, x: number, y: number) => boolean) => {
    const m = new Float32Array(n * n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const [X, Y] = [x + (i - half) * a.res, y + (j - half) * a.res];
        const k = a.cell(X, Y);
        if (k >= 0 && is(k, X, Y)) m[j * n + i] = 1;
      }
    return m;
  };
  const soft = (m: Float32Array, by = ROUND) => {
    const reach = Math.ceil(by * 3);
    const share = Array.from({ length: reach * 2 + 1 }, (_, i) =>
      Math.exp(-((i - reach) ** 2) / (2 * by * by)),
    );
    const all = share.reduce((p, q) => p + q);
    let from = m;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
    ]) {
      const to = new Float32Array(n * n);
      for (let j = reach; j < n - reach; j++)
        for (let i = reach; i < n - reach; i++) {
          let sum = 0;
          for (let d = -reach; d <= reach; d++) sum += from[(j + d * dy) * n + i + d * dx] * share[d + reach];
          to[j * n + i] = sum / all;
        }
      from = to;
    }
    return from;
  };
  const roofs = mask((k) => a.kind[k] === HOUSE);
  const leaves = soft(mask((k) => a.kind[k] === TREE), 1.6); // prettier-ignore
  const road = soft(mask((k) => a.use[k] === USE.road), 1.6); // prettier-ignore
  const sea = soft(mask((k) => a.use[k] === USE.water));
  const now = scene.day.sun(scene.when);
  const slope = Math.tan(now.altitude * RAD);
  const [e, f] = [Math.sin(now.azimuth * RAD), -Math.cos(now.azimuth * RAD)];
  const end = Math.min(400, (a.top + 8) / slope);
  const dark = mask((k, X, Y) => a.kind[k] !== HOUSE && shaded(a, X, Y, e, f, slope, end, a.res));
  // It goes on under the houses, or a line of light would lie along their walls.
  for (let round = 0; round < 5; round++) {
    const was = dark.slice();
    for (let k = n; k < was.length - n; k++)
      if (roofs[k] && !was[k] && (was[k - 1] || was[k + 1] || was[k - n] || was[k + n])) dark[k] = 1;
  }
  // On a mountain it is the mountain itself that casts the longest one.
  let land = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) land[j * n + i] = a.land(x + (i - half) * a.res, y + (j - half) * a.res);
  if (steep) {
    land = soft(land, 9);
    for (let j = 30; j < n - 30; j++)
      for (let i = 30; i < n - 30; i++)
        for (let d = 6; d < 420; d += 4) {
          const [u, v] = [Math.round(i + e * d), Math.round(j + f * d)];
          if (u < 30 || v < 30 || u >= n - 30 || v >= n - 30) break;
          if (land[v * n + u] - land[j * n + i] - 2 > d * a.res * slope) {
            dark[j * n + i] = 1;
            break;
          }
        }
  }
  const [roof, shade] = [soft(roofs), soft(dark, steep ? 3 : ROUND)];

  const img = c.createImageData(canvas.width, canvas.height);
  const [cs, sn] = [Math.cos(up * RAD), Math.sin(up * RAD)];
  // How quickly a line changes from one side to the other: over about one pixel.
  const crisp = (z * r * a.res) / 0.45;
  const by = (m: Float32Array, k: number, p: number, q: number) =>
    mix(mix(m[k], m[k + 1], p), mix(m[k + n], m[k + n + 1], p), q);
  const over = (v: number) => clamp((v - 0.5) * crisp + 0.5, 0, 1);
  /** Bare ground on a slope: lit from the upper left, with its lines of height. */
  const relief = (k: number, p: number, q: number) => {
    const z = by(land, k, p, q);
    const g = 7;
    const [gx, gy] = [k + g, k + g * n].map((m, i) => (by(land, m, p, q) - by(land, k - (i ? g * n : g), p, q)) / (2 * g * a.res)); // prettier-ignore
    const tilt = Math.hypot(gx, gy);
    const [right, down] = [gx * cs + gy * sn, -gx * sn + gy * cs];
    const light = 1 + clamp((right + down) * 0.34, -0.34, 0.16);
    const near = Math.abs(z / LINES - Math.round(z / LINES)) * (LINES / Math.max(0.02, tilt));
    const strong = Math.round(z / LINES) % 5 === 0;
    const line = clamp(1.1 - (near * scene.zoom) / (strong ? 2.4 : 1.3), 0, 1) * (strong ? 0.75 : 0.45);
    const bare = clamp((tilt - 0.55) * 3, 0, 1);
    return (b: number) => mix(mix(SCRUB[b], ROCK[b], bare) * light, CONTOUR[b], line * clamp(tilt * 6, 0, 1));
  };
  for (let j = 0, o = 0; j < canvas.height; j++)
    for (let i = 0; i < canvas.width; i++, o += 4) {
      const [u, v] = [((i + 0.5) / r - pin.x) / z, ((j + 0.5) / r - pin.y) / z];
      const [s, t] = [(u * cs - v * sn) / a.res + half, (u * sn + v * cs) / a.res + half];
      const k = (t | 0) * n + (s | 0);
      const [p, q] = [s % 1, t % 1];
      const [isRoad, isSea, isDark, isLeaves, isRoof] = [road, sea, shade, leaves, roof].map((m) => over(by(m, k, p, q))); // prettier-ignore
      const bare = steep ? relief(k, p, q) : (b: number) => GROUND[b];
      for (let b = 0; b < 3; b++) {
        let ink = mix(mix(bare(b), ROAD[b], isRoad), SEA[b], isSea);
        ink = mix(ink, LEAVES[b], isLeaves);
        ink = mix(ink, SHADE[b], 0.72 * isDark);
        img.data[o + b] = mix(ink, ROOF[b], isRoof);
      }
      img.data[o + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  return canvas;
}

/** Where one came from, and what is in the way of the Sun. `grown`: how much of the line to it is there yet, `faded`: how much of all this is still. */
export function trail(
  c: CanvasRenderingContext2D,
  scene: Scene,
  pin: { x: number; y: number },
  from: { x: number; y: number },
  u: number,
  grown = 1,
  faded = 1,
) {
  if (!faded) return;
  const { thing } = inFront(scene.around, null, scene.day, scene.x, scene.y, scene.when);
  const reach = (thing ? thing.far * scene.zoom : 420 * u) * grown;
  const { azimuth } = scene.day.sun(scene.when);
  const t = (azimuth - scene.up) * RAD;
  const tip = [pin.x + Math.sin(t) * reach, pin.y - Math.cos(t) * reach] as const;
  c.save();
  c.globalAlpha = faded;
  c.lineCap = 'round';
  const line = (to: readonly [number, number], inks: [string, number][]) => {
    for (const [color, width] of inks) {
      c.strokeStyle = color;
      c.lineWidth = width * u;
      c.beginPath();
      c.moveTo(pin.x, pin.y);
      c.lineTo(...to);
      c.stroke();
    }
  };
  if (grown) line(tip, [['#221a3a', 8], ['#ffb84d', 4.5]]); // prettier-ignore
  if (thing && grown === 1) {
    c.save();
    c.translate(...tip);
    c.scale(1.35 * u, 1.35 * u);
    cross(c, 0, 0);
    c.restore();
  }
  if (Math.hypot(from.x - pin.x, from.y - pin.y) > 14 * u) {
    c.setLineDash([0.1, 11 * u]);
    line([from.x, from.y], [['#221a3a', 9], [PAPER, 5.5]]); // prettier-ignore
    c.setLineDash([]);
    c.fillStyle = INK;
    c.strokeStyle = PAPER;
    c.lineWidth = 3.5 * u;
    c.beginPath();
    c.arc(from.x, from.y, 8 * u, 0, 7);
    c.fill();
    c.stroke();
  }
  c.restore();
}

/** Where one stands. `hop`: how high it is above the map just now, `size`: as it lands for the first time. */
export function pinned(
  c: CanvasRenderingContext2D,
  at: { x: number; y: number },
  u: number,
  hop = 0,
  size = 1,
) {
  if (size <= 0) return;
  c.save();
  c.fillStyle = `rgb(34 26 58 / ${0.35 * Math.min(1, hop * 3)})`;
  c.beginPath();
  c.arc(at.x, at.y + 4 * u, 14 * u * (1 - 0.35 * hop), 0, 7);
  c.fill();
  c.fillStyle = PAPER;
  c.strokeStyle = INK;
  c.lineWidth = 5 * u;
  c.beginPath();
  c.arc(at.x, at.y - 26 * u * hop, 14 * u * size * (1 + 0.3 * hop), 0, 7);
  c.fill();
  c.stroke();
  c.restore();
}
