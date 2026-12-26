// Mountains close by, for a camera that flies up them: rock where it is steep, scrub where it is not.
import type { Around } from '../src/around';
import { clamp, mix } from '../src/scene';

const DOTS = Float32Array.from({ length: 4096 }, (_, n) => {
  const v = Math.sin(n * 91.7 + 11) * 24634.6345;
  return v - Math.floor(v);
});
/** Soft lumps, one to a unit. */
function lump(x: number, y: number) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const at = (u: number, v: number) => DOTS[((v & 63) << 6) | (u & 63)];
  const [f, g] = [x - i, y - j].map((k) => k * k * (3 - 2 * k));
  return mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), g);
}
const E = 14;
/** 0 in a town, 1 on a wall of rock. High up there is rock on the flat as well. */
const steep = (a: Around, x: number, y: number) => {
  const slope =
    Math.hypot(a.land(x + E, y) - a.land(x - E, y), a.land(x, y + E) - a.land(x, y - E)) / (2 * E);
  return clamp((slope - 0.3) / 0.45, clamp((a.land(x, y) - 200) / 60, 0, 0.75), 1);
};
/** The ground as measured every 30 m, and what lies in between made up. */
export function height(a: Around, x: number, y: number) {
  const k = steep(a, x, y);
  const z = a.land(x, y);
  if (!k) return z;
  const ridge = (u: number, v: number) => 1 - Math.abs(2 * lump(u, v) - 1);
  return (
    z +
    k *
      ((ridge(x / 34, y / 34 + 7) - 0.6) * 13 +
        (ridge(x / 13 + 5, y / 13) - 0.6) * 6 +
        (lump(x / 5 + 3, y / 5) - 0.5) * 2.6 +
        (lump(x / 1.7, y / 1.7) - 0.5) * 0.9)
  );
}
const ROCK = [
  [205, 190, 166],
  [96, 84, 120],
];
const SCRUB = [
  [112, 134, 78],
  [38, 54, 80],
];
/** Its colour, lit from the left like every hill of the site. `night`: 0 to 1. */
export function crag(
  a: Around,
  x: number,
  y: number,
  s: number,
  n: number,
  d: number,
  plain: number[],
  night: number,
) {
  const k = steep(a, x, y);
  if (!k) return plain;
  const e = Math.max(0.8, d * 0.01);
  const left = height(a, x + n * e, y - s * e);
  const right = height(a, x - n * e, y + s * e);
  const far = height(a, x + s * e, y + n * e);
  const near = height(a, x - s * e, y - n * e);
  const lean = clamp(0.5 + (right - left) / (2 * e) / 2.4, 0, 1);
  const face = clamp((far - near) / (2 * e) / 2.4, 0, 1);
  // Bushes stand in the hollows, alone or a few together.
  const wild =
    lump(x / 17, y / 17 + 31) * 0.45 + lump(x / 5 + 9, y / 5) * 0.3 + lump(x / 2 + 4, y / 2) * 0.25;
  const green = clamp((wild - 0.44 - 0.12 * face) * 9, 0, 1);
  const grain = 0.9 + 0.2 * lump(x / 0.9, y / 0.9 + 3);
  return plain.map((v, i) => {
    const rock = mix(ROCK[0][i], ROCK[1][i], night);
    const scrub = mix(SCRUB[0][i], SCRUB[1][i], night);
    return mix(v, mix(rock, scrub, green), k) * mix(1, (0.55 + 0.8 * lean) * grain, k);
  });
}
