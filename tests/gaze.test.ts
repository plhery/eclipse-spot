// The same as the iPhone app's own tests, in GazeTests.swift.
import { describe, expect, it } from 'vitest';
import { ECLIPSES, skyAt, spanOf } from '../src/eclipse.ts';
import { bearing, held, point, sunAt, towards, way, wrongBy, type Gaze, type Held } from '../src/gaze.ts';
import { turn } from '../src/geo.ts';
import { declination } from '../src/north.ts';
import NOAA from './north.json' with { type: 'json' };

/** Held upright and looked through to the south: its right is west, its top is up, and the face is north of it. */
const south: Gaze = {
  held: [
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 0],
  ],
  off: 0,
  focal: 1000,
  middle: { x: 200, y: 400 },
};

describe('the way a compass needle points', () => {
  it("agrees with every one of NOAA's own test values", () => {
    expect(NOAA.length).toBeGreaterThan(90);
    for (const [year, height, lat, lon, lean] of NOAA) {
      const when = Date.UTC(2025, 0, 1) + (year - 2025) * 365.25 * 864e5;
      expect(
        Math.abs(turn(declination(lat, lon, when, height) - lean)),
        `${lat} ${lon} ${year}`,
      ).toBeLessThan(0.02);
    }
  });
  it('is known at the poles too, and changes slowly', () => {
    expect(declination(90, 0, Date.now())).toBeTypeOf('number');
    const [a, b] = [Date.UTC(2027, 0), Date.UTC(2028, 0)].map((t) => declination(43.6, 1.44, t));
    expect(Math.abs(a - b)).toBeLessThan(0.4);
  });
});

describe('where the Sun is today', () => {
  it('is where it is for an eclipse', () => {
    for (const e of ECLIPSES)
      for (const [lat, lon] of [
        [36.7, -4.4],
        [-33.9, 18.4],
        [64.1, -21.9],
        [1.3, 103.8],
      ])
        for (const part of [0.2, 0.35, 0.5, 0.65, 0.8]) {
          const [from, to] = spanOf(e);
          const when = from + part * (to - from);
          const [easy, exact] = [sunAt(lat, lon, when), skyAt(e, lat, lon, when)];
          expect(Math.abs(easy.altitude - exact.altitude)).toBeLessThan(0.05);
          // Overhead every way is north.
          const beside = turn(easy.azimuth - exact.azimuth) * Math.cos((exact.altitude * Math.PI) / 180);
          expect(Math.abs(beside)).toBeLessThan(0.05);
        }
  });
});

describe('what the camera looks at', () => {
  it('puts the sky on the screen', () => {
    const ahead = point(south, { azimuth: 180, altitude: 0 })!;
    expect(ahead.x).toBeCloseTo(200);
    expect(ahead.y).toBeCloseTo(400);
    const right = point(south, { azimuth: 190, altitude: 0 })!;
    expect(right.x).toBeCloseTo(200 + 1000 * Math.tan(Math.PI / 18));
    expect(right.y).toBeCloseTo(400);
    const up = point(south, { azimuth: 180, altitude: 10 })!;
    expect(up.x).toBeCloseTo(200);
    expect(up.y).toBeCloseTo(400 - 1000 * Math.tan(Math.PI / 18));
    expect(point(south, { azimuth: 0, altitude: 10 })).toBeNull();
    // Behind and to the left, as east is for whoever looks south.
    expect(way(south, { azimuth: 80, altitude: 0 })).toBeLessThan(0);
    expect(way(south, { azimuth: 280, altitude: 0 })).toBeGreaterThan(0);
  });
  it('goes there and back', () => {
    const g = { ...south, held: towards({ azimuth: 63, altitude: 34 }), off: 12 };
    for (const [x, y] of [
      [200, 400],
      [0, 0],
      [390, 800],
      [-50, 300],
    ]) {
      const p = point(g, bearing(g, { x, y }))!;
      expect(p.x).toBeCloseTo(x);
      expect(p.y).toBeCloseTo(y);
    }
  });
  it('is set by the Sun, but not by a lamp', () => {
    const real = { azimuth: 172, altitude: 20 };
    // The compass is 9 degrees off: the Sun shows elsewhere than where it would be drawn.
    const shown = point({ ...south, off: 9 }, real)!;
    expect(Math.abs(point(south, real)!.x - shown.x)).toBeGreaterThan(100);
    expect(wrongBy(south, real, shown)).toBeCloseTo(9);
    // Once more, with what is known by now.
    expect(wrongBy({ ...south, off: 9 }, real, shown, 9)).toBeCloseTo(9);
    expect(wrongBy(south, real, { x: 200, y: 400 })).toBeNull();
    // And no compass is wrong by a quarter.
    expect(wrongBy({ ...south, off: 100 }, real, shown)).toBeNull();
  });
  it('works on its side', () => {
    const there = { azimuth: 137, altitude: 41 };
    const upright = towards(there);
    // The page has turned to the right by a quarter: the screen's right is the phone's own top, and so on.
    const [r, u, f] = upright;
    const own: Held[] = [upright, [u.map((v) => -v) as typeof u, r, f]];
    for (const [turned, o] of own.entries()) {
      const g = { held: held(o, turned), off: 0, focal: 800, middle: { x: 200, y: 400 } };
      const middle = point(g, there)!;
      expect(middle.x).toBeCloseTo(200);
      expect(middle.y).toBeCloseTo(400);
      expect(point(g, { azimuth: 137, altitude: 46 })!.y).toBeLessThan(340);
      expect(point(g, { azimuth: 142, altitude: 41 })!.x).toBeGreaterThan(240);
    }
  });
});
