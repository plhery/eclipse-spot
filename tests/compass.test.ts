import { describe, expect, it } from 'vitest';
import { axes, Compass, type Reading } from '../src/compass.ts';
import { bearing, held } from '../src/gaze.ts';
import { turn } from '../src/geo.ts';

const RAD = Math.PI / 180;
/** What the camera looks at for angles that count from magnetic north. */
const looks = (alpha: number, beta: number, gamma: number) =>
  bearing(
    { held: held(axes(alpha, beta, gamma), 0), off: 0, focal: 1, middle: { x: 0, y: 0 } },
    { x: 0, y: 0 },
  );
/** And what the page makes of it: from magnetic north too. */
const says = (c: Compass) =>
  bearing({ held: c.own!, off: -c.north!, focal: 1, middle: { x: 0, y: 0 } }, { x: 0, y: 0 });

/** As measured on real iPhones: a heading by the shortest way to level, and the opposite once the camera looks up. */
function iphone(alpha: number, beta: number, gamma: number, start: number): Reading {
  const [b, g] = [(beta * RAD) / 2, (gamma * RAD) / 2];
  const twist = (2 * Math.atan2(Math.sin(b) * Math.sin(g), Math.cos(b) * Math.cos(g))) / RAD;
  const high = -Math.asin(axes(alpha, beta, gamma)[2][2]) / RAD;
  const heading = 360 - (alpha + twist) + (high > 45 ? 180 : 0);
  return {
    alpha: (((alpha - start) % 360) + 360) % 360,
    beta,
    gamma,
    webkitCompassHeading: ((heading % 360) + 360) % 360,
    webkitCompassAccuracy: 10,
  };
}
/** Seconds of holding it so, sixty times a second. */
function hold(c: Compass, from: number, seconds: number, tell: (t: number) => Reading) {
  for (let i = 0; i < seconds * 60; i++) c.hear(tell(i / 60), from + (i * 1000) / 60);
  return from + seconds * 1000;
}
const off = (c: Compass, alpha: number, beta: number, gamma: number) => {
  const [a, b] = [says(c), looks(alpha, beta, gamma)];
  expect(a.altitude).toBeCloseTo(b.altitude);
  return Math.abs(turn(a.azimuth - b.azimuth));
};

describe('the angles of a phone', () => {
  it('are read as the standard says', () => {
    // Flat on a table with its top to the north, and stood up from there.
    expect(looks(0, 0, 0).altitude).toBeCloseTo(-90);
    expect(looks(0, 90, 0).altitude).toBeCloseTo(0);
    expect(Math.abs(turn(looks(0, 90, 0).azimuth))).toBeLessThan(1e-6);
    // Alpha counts the other way round than a compass.
    expect(looks(90, 90, 0).azimuth).toBeCloseTo(270);
    expect(looks(0, 130, 0).altitude).toBeCloseTo(40);
  });
});

describe('north on an iPhone', () => {
  it('is found while the phone is lifted, and kept when its heading turns round', () => {
    const c = new Compass();
    let t = hold(c, 1000, 2, () => iphone(200, 50, 3, 77));
    expect(off(c, 200, 50, 3)).toBeLessThan(0.1);
    // Up to a Sun 60 degrees high, a little askew.
    t = hold(c, t, 3, (s) => iphone(200 + 5 * s, 50 + 35 * s, 3 + 4 * s, 77));
    t = hold(c, t, 10, () => iphone(215, 155, 15, 77));
    expect(off(c, 215, 155, 15)).toBeLessThan(0.5);
  });
  it('is found on its side, and where the phone starts high up', () => {
    for (const [alpha, beta, gamma] of [
      [120, 5, 80],
      [310, -8, -75],
      [40, 120, 10],
      [40, 160, -5],
    ]) {
      const c = new Compass();
      hold(c, 0, 3, () => iphone(alpha, beta, gamma, 200));
      expect(off(c, alpha, beta, gamma), `${beta} ${gamma}`).toBeLessThan(0.5);
    }
  });
  it('is not taken from a compass that cannot tell yet', () => {
    const c = new Compass();
    hold(c, 0, 1, () => ({ ...iphone(90, 60, 0, 10), webkitCompassHeading: 0, webkitCompassAccuracy: -1 }));
    expect(c.own).not.toBeNull();
    expect(c.north).toBeNull();
    hold(c, 1000, 1, () => iphone(90, 60, 0, 10));
    expect(off(c, 90, 60, 0)).toBeLessThan(0.1);
    expect(c.doubt).toBe(10);
  });
  it('gets calmer than what it hears', () => {
    const c = new Compass();
    const shaky = (s: number) => {
      const r = iphone(300, 70, 2, 5);
      return { ...r, webkitCompassHeading: r.webkitCompassHeading! + 6 * Math.sin(s * 40) };
    };
    hold(c, 0, 6, shaky);
    expect(off(c, 300, 70, 2)).toBeLessThan(0.7);
  });
  it('is looked for again when the page was away, for the phone may count from another start', () => {
    const c = new Compass();
    let t = hold(c, 0, 5, () => iphone(200, 120, 3, 77));
    c.shown = true;
    c.forget();
    t += 20e3;
    c.hear({ ...iphone(200, 120, 3, 177), webkitCompassAccuracy: -1 }, t);
    expect(c.north).toBeNull();
    expect(c.shown).toBe(false);
    hold(c, t, 1, () => iphone(200, 120, 3, 177));
    expect(off(c, 200, 120, 3)).toBeLessThan(0.5);
  });
  it('gets over a bad start, as beside a car, even with the camera up', () => {
    const c = new Compass();
    const t = hold(c, 0, 2, () => {
      const r = iphone(200, 50, 3, 77);
      return { ...r, webkitCompassHeading: r.webkitCompassHeading! + 60 };
    });
    hold(c, t, 60, () => iphone(200, 150, 3, 77));
    expect(off(c, 200, 150, 3)).toBeLessThan(8);
  });
});

describe('north on an Android phone', () => {
  const tell = (c: Compass, t: number, a: number, b: number, g: number, start: number) => {
    c.hear({ alpha: (a - start + 720) % 360, beta: b, gamma: g }, t);
    c.hear({ alpha: a, beta: b, gamma: g, absolute: true }, t + 3);
  };
  it('comes from the second set of angles', () => {
    const c = new Compass();
    for (let i = 0; i < 200; i++) tell(c, i * 16, 140 + i / 10, 60 + i / 4, -4, 33);
    expect(off(c, 140 + 19.9, 60 + 49.75, -4)).toBeLessThan(0.2);
  });
  it('is there without the smooth half too, and survives its coming late', () => {
    const c = new Compass();
    for (let i = 0; i < 120; i++) c.hear({ alpha: 250, beta: 80, gamma: 5, absolute: true }, i * 16);
    expect(c.north).toBe(0);
    expect(off(c, 250, 80, 5)).toBeLessThan(0.1);
    for (let i = 0; i < 60; i++) tell(c, 2000 + i * 16, 250, 80, 5, 101);
    expect(off(c, 250, 80, 5)).toBeLessThan(0.1);
  });
  it('is looked for again when the page was away', () => {
    const c = new Compass();
    for (let i = 0; i < 200; i++) tell(c, i * 16, 140, 60, -4, 33);
    c.forget();
    for (let i = 0; i < 10; i++) tell(c, 60e3 + i * 16, 140, 60, -4, 96);
    expect(off(c, 140, 60, -4)).toBeLessThan(0.1);
  });
  it('stays where the Sun was shown while the phone lies still and says nothing', () => {
    const c = new Compass();
    for (let i = 0; i < 2000; i++) tell(c, i * 16, 140, 60, -4, 33);
    c.shown = true;
    for (let i = 0; i < 100; i++) c.hear({ alpha: 170, beta: 60, gamma: -4, absolute: true }, 60e3 + i * 16);
    expect(c.shown).toBe(true);
    expect(off(c, 140, 60, -4)).toBeLessThan(9);
    for (let i = 0; i < 400; i++) tell(c, 62e3 + i * 16, 140, 60, -4, 33);
    expect(off(c, 140, 60, -4)).toBeLessThan(9);
  });
  it('is nowhere on a phone that has no compass', () => {
    const c = new Compass();
    for (let i = 0; i < 60; i++) c.hear({ alpha: 20, beta: 80, gamma: 5, absolute: false }, i * 16);
    expect(c.own).not.toBeNull();
    expect(c.north).toBeNull();
    c.hear({ alpha: null, beta: null, gamma: null }, 2000);
    expect(c.north).toBeNull();
  });
});
