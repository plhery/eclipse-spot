// What a phone's camera looks at, and where on the screen a place in the sky is then. The iPhone app counts the same
// way, in Gaze.swift.
import { turn } from './geo.ts';

const RAD = Math.PI / 180;

/** A place in the sky, in degrees: azimuth clockwise from true north, altitude up from the horizon. */
export type Bearing = { azimuth: number; altitude: number };
export type Point = { x: number; y: number };
/** North, west, up. */
export type Ray = [number, number, number];
/** Where the screen's right, its top, and what comes out of it towards the face point to. */
export type Held = [Ray, Ray, Ray];

const round = (a: number) => ((a % 360) + 360) % 360;
const dot = (a: Ray, b: Ray) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Ray, b: Ray): Ray => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const minus = (a: Ray): Ray => [-a[0], -a[1], -a[2]];

const ray = ({ azimuth, altitude }: Bearing): Ray => {
  const [a, h] = [azimuth * RAD, altitude * RAD];
  return [Math.cos(h) * Math.cos(a), -Math.cos(h) * Math.sin(a), Math.sin(h)];
};
const toBearing = (v: Ray): Bearing => ({
  azimuth: round(Math.atan2(-v[1], v[0]) / RAD),
  altitude: Math.asin(Math.max(-1, Math.min(1, v[2] / Math.hypot(...v)))) / RAD,
});

/** Where the Sun stands on any day, to a few hundredths of a degree: good for setting a compass by it, not for an eclipse. */
export function sunAt(lat: number, lon: number, when: number): Bearing {
  const n = when / 864e5 + 2440587.5 - 2451545;
  const g = (357.528 + 0.9856003 * n) * RAD;
  const long = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const tilt = (23.439 - 0.0000004 * n) * RAD;
  const right = Math.atan2(Math.cos(tilt) * Math.sin(long), Math.cos(long));
  const up = Math.asin(Math.sin(tilt) * Math.sin(long));
  const h = (280.46061837 + 360.98564736629 * n + lon) * RAD - right;
  const f = lat * RAD;
  return toBearing([
    Math.cos(f) * Math.sin(up) - Math.sin(f) * Math.cos(up) * Math.cos(h),
    Math.cos(up) * Math.sin(h),
    Math.sin(f) * Math.sin(up) + Math.cos(f) * Math.cos(up) * Math.cos(h),
  ]);
}

/** From the phone's own right, top and face to the screen's, when the page has turned to the right by so many quarters. */
export function held([x, y, z]: Held, turned: number): Held {
  const [right, up] = (
    [
      [x, y],
      [y, minus(x)],
      [minus(x), minus(y)],
      [minus(y), x],
    ] as const
  )[turned & 3];
  return [right, up, z];
}

/** Held upright and looking there. */
export function towards(b: Bearing): Held {
  const up = ray({ azimuth: b.azimuth, altitude: b.altitude + 90 });
  const face = minus(ray(b));
  return [cross(up, face), up, face];
}

export type Gaze = {
  held: Held;
  /** Degrees from the north of `held` to the true one. */
  off: number;
  /** Pixels on the screen for a slope of one, and the middle of the picture. */
  focal: number;
  middle: Point;
};

const seen = (g: Gaze, b: Bearing): Ray => {
  const v = ray({ azimuth: b.azimuth - g.off, altitude: b.altitude });
  return [dot(g.held[0], v), dot(g.held[1], v), dot(g.held[2], v)];
};

/** Nothing for what is behind, or almost beside. */
export function point(g: Gaze, b: Bearing): Point | null {
  const [x, y, z] = seen(g, b);
  return z < -0.1 ? { x: g.middle.x - (g.focal * x) / z, y: g.middle.y + (g.focal * y) / z } : null;
}

export function bearing(g: Gaze, p: Point): Bearing {
  const [x, y] = [(p.x - g.middle.x) / g.focal, (g.middle.y - p.y) / g.focal];
  const [r, u, f] = g.held;
  const b = toBearing([x * r[0] + y * u[0] - f[0], x * r[1] + y * u[1] - f[1], x * r[2] + y * u[2] - f[2]]);
  return { azimuth: round(b.azimuth + g.off), altitude: b.altitude };
}

/** Which way to turn the phone for it: clockwise from the top of the screen, in radians. */
export function way(g: Gaze, b: Bearing) {
  const [x, y] = seen(g, b);
  return Math.atan2(x, y);
}

/**
 * Degrees the compass is wrong by when the Sun stands at `sun`, and on the screen at `p`; `already` is what it was
 * corrected by before. Nothing if that cannot be the Sun, for the height above the horizon needs no compass and is
 * right within a few degrees.
 */
export function wrongBy(g: Gaze, sun: Bearing, p: Point, already = 0): number | null {
  const there = bearing(g, p);
  if (Math.abs(there.altitude - sun.altitude) >= 6) return null;
  const by = already + turn(sun.azimuth - there.azimuth);
  // Compasses are bad, but not that bad.
  return Math.abs(by) < 50 ? by : null;
}
