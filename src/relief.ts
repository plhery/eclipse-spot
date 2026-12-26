// The mountains towards the Sun as they lie there: every ridge a little paler than the one before it.
import type { Ground } from './ground';
import { clamp, RAD } from './scene';

/** Shades of a slope, from the far side of the light to the near one, and steps into the haze. */
const SHADES = 32;
const DEPTHS = 32;
const SEA = SHADES * DEPTHS;
/** Half of the haze that there can be, in metres. */
const HAZE = 14000;

/** How a view lies on the screen: its first column in degrees, degrees to a column, the row of the horizon, rows to a degree. */
type Lie = { cols: number; rows: number; first: number; each: number; flat: number; deg: number };
type Relief = Lie & { ground: Ground; x: number; y: number; eye: number; dots: Uint16Array };

function shape(ground: Ground, x: number, y: number, eye: number, lie: Lie): Relief {
  const { cols, rows, first, each, flat, deg } = lie;
  const dots = new Uint16Array(cols * rows);
  const { step } = ground;
  for (let i = 0; i < cols; i++) {
    const az = (first + (i + 0.5) * each) * RAD;
    const [s, c] = [Math.sin(az), Math.cos(az)];
    let best = -Infinity;
    let free = rows;
    for (let d = 180; d < 125000 && free > 0; d += Math.max(step / 3, d * 0.008)) {
      const [X, Y] = [x + s * d, y + c * d];
      const up = ground.height(X, Y);
      const t = (up - eye) / d - (d * 0.87) / (2 * 6371000);
      if (t <= best) continue;
      best = t;
      const row = clamp(Math.round(flat - (Math.atan(t) / RAD) * deg), 0, rows);
      if (row >= free) continue;
      // Lit from the left and a little from above, like any map: it brings out the valleys.
      const e = Math.max((step * 7) / 12, d * 0.006);
      const left = ground.height(X - c * e, Y + s * e);
      const right = ground.height(X + c * e, Y - s * e);
      const wet = up < 0.5 && left < 0.5 && right < 0.5;
      const lean = clamp(0.5 + (right - left) / (2 * e) / 1.3, 0, 0.999);
      const deep = clamp(1 - HAZE / (HAZE + d), 0, 0.999);
      const dot = wet ? SEA + ((deep * DEPTHS) | 0) : ((deep * DEPTHS) | 0) * SHADES + ((lean * SHADES) | 0);
      for (let j = row; j < free; j++) dots[j * cols + i] = dot + 1;
      free = row;
    }
  }
  return { ...lie, ground, x, y, eye, dots };
}

let last: Relief | null = null;
let page: HTMLCanvasElement | null = null;

/** Drawn anew when one moves; by the hour only its colours change. */
export function relief(
  ground: Ground,
  x: number,
  y: number,
  lie: Lie,
  /** What a slope looks like so deep in the haze, both 0 to 1; or the sea. */
  paint: (deep: number, light: number, sea: boolean) => number[],
  eye = Math.max(0, ground.height(x, y)) + 2,
) {
  const same =
    last?.ground === ground &&
    last.x === x &&
    last.y === y &&
    last.eye === eye &&
    (Object.keys(lie) as (keyof Lie)[]).every((k) => Math.abs(last![k] - lie[k]) < 1e-6);
  if (!same) last = shape(ground, x, y, eye, lie);
  const { cols, rows, dots } = last!;
  page ??= document.createElement('canvas');
  if (page.width !== cols || page.height !== rows) [page.width, page.height] = [cols, rows];
  const q = page.getContext('2d')!;
  const inks = new Uint32Array(SEA + DEPTHS + 1);
  for (let k = 0; k < SEA + DEPTHS; k++) {
    const sea = k >= SEA;
    const deep = ((sea ? k - SEA : (k / SHADES) | 0) + 0.5) / DEPTHS;
    const [r, g, b] = paint(deep, ((k % SHADES) + 0.5) / SHADES, sea).map((v) => clamp(v, 0, 255) | 0);
    inks[k + 1] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
  const img = q.createImageData(cols, rows);
  const px = new Uint32Array(img.data.buffer);
  for (let k = 0; k < px.length; k++) px[k] = inks[dots[k]];
  q.putImageData(img, 0, 0);
  return page;
}
