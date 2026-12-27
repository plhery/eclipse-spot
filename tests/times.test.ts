import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ECLIPSES, eclipseFor, isAhead, localEclipse, skyAt } from '../src/eclipse';
import * as places from '../src/places';
import { packTree, packWall, SIDE, USE } from '../src/tiles';

type Cell = { tree?: number; wall?: number; sure?: number; use?: number } | null;
const world = vi.hoisted(() => ({ at: (_i: number, _j: number): unknown => null, corner: [0, 0] }));
vi.mock('../src/ground', () => ({
  slopes: async (_x: number, _y: number, _z: number, n: number) => new Float32Array(n * n),
  pixels: async (r: { url: string }) => {
    const [x, y] = /(\d+)\/(\d+)\.webp/.exec(r.url)!.slice(1).map(Number);
    const data = new Uint8Array(SIDE * SIDE * 4);
    for (let j = 0; j < SIDE; j++)
      for (let i = 0; i < SIDE; i++) {
        const c = world.at((x - world.corner[0]) * SIDE + i, (y - world.corner[1]) * SIDE + j) as Cell;
        if (!c) continue;
        const k = (j * SIDE + i) * 4;
        if (c.tree) data[k] = packTree(c.tree);
        if (c.wall) data[k + 1] = packWall(c.wall);
        data[k + 2] = c.wall ? (c.sure ?? 0) : (c.use ?? 0);
      }
    return { data };
  },
}));
// Two sheets of heights, edge to edge, 12.5 km each, built up all over: ten metres in the west, twenty in the east.
vi.mock('geotiff', () => ({
  fromUrl: async (url: string) => {
    const east = url.endsWith('east.tif');
    const x0 = 802428 + (east ? 12500 : 0);
    return {
      getImage: async () => ({
        getGeoKeys: () => ({ ProjectedCSTypeGeoKey: 32630 }),
        getBoundingBox: () => [x0, 609104, x0 + 12500, 621604],
        getResolution: () => [0.5],
        getWidth: () => 25000,
        getHeight: () => 25000,
        readRasters: async ({ window: [a, b, c, d] }: { window: number[] }) => {
          const n = (c - a) * (d - b);
          return [new Float32Array(n).fill(east ? 20 : 10), new Float32Array(n).fill(1)];
        },
      }),
    };
  },
}));
const { Around } = await import('../src/around');
const { dayAt, judge, nearest } = await import('../src/judge');
const { placeOf, squareAt } = await import('../src/tiles');
beforeEach(() => {
  vi.stubGlobal('document', { baseURI: 'http://x/', documentElement: { dataset: {} } });
  vi.stubGlobal('fetch', async (url: URL) => ({
    url: String(url),
    ok: true,
    json: async () => ({ items: [{ name: 'west.tif' }, { name: 'east.tif' }] }),
  }));
});
const on = (date: string) => ECLIPSES.find((e) => e.date === date)!;
let turn = 0;
async function there(date: string, lat: number, from: number, at: (east: number, south: number) => Cell) {
  // Each world on its own square, and on the side of it away from the evening Sun.
  const lon = placeOf(Math.floor(squareAt(lat, from + ++turn * 0.02).x) + 0.8, 0).lon;
  const day = dayAt(on(date), lat, lon);
  const p = squareAt(lat, lon);
  world.corner = [Math.floor(p.x), Math.floor(p.y)];
  let left = 9;
  let done = () => {};
  const ready = new Promise<void>((r) => (done = r));
  const a = new Around(lat, lon, () => --left || done());
  const me = a.metres(lat, lon);
  world.at = (i, j) => at((i + 0.5) * a.res - me.x, (j + 0.5) * a.res - me.y);
  a.follow(me.x, me.y, day.local.azimuth);
  await ready;
  return { a, day, ...me };
}
const sight = async (...of: Parameters<typeof there>) => {
  const { a, day, x, y } = await there(...of);
  return judge(a, null, day, x, y).sight;
};

it('knows the clock on both sides of a border', () => {
  const atlas = new places.Atlas(JSON.parse(readFileSync('src/data/places.json', 'utf8')));
  const zone = (lat: number, lon: number) => {
    const { place } = atlas.nearest(lat, lon);
    return (places as any).zoneAt?.(lat, lon, place) ?? place.zone;
  };
  expect(zone(35.27474, -2.93079)).toBe('Africa/Ceuta'); // Playa de la Hípica, Melilla
  expect(zone(35.8772, -5.3574)).toBe('Africa/Ceuta'); // Fuerte Mendizábal, Ceuta
  expect(zone(35.8841, -5.3708)).toBe('Africa/Ceuta'); // Two hundred metres from the fence
  expect(zone(35.2692, -2.9478)).toBe('Africa/Ceuta'); // The corner of Melilla
  expect(zone(35.9095, -5.3936)).toBe('Africa/Casablanca'); // Belyounech
  expect(zone(35.3928, -3.0051)).toBe('Africa/Casablanca'); // Playa de Charrana
  expect(zone(36.01, -5.6)).toBe('Europe/Madrid');
});
describe('a Sun on the horizon', () => {
  const west = (far: number, tall: number) => (e: number) =>
    e < -far && e > -far - 10 ? { wall: tall } : null;
  it('is not promised over a house just past what is looked at', async () => {
    expect(await sight('2027-02-06', 6.1319, 1.2228, west(340, 12))).not.toBe('clear');
    expect(await sight('2027-02-06', 6.1319, 1.2228, () => null)).not.toBe('clear');
  });
  it('is hidden by a tower further down the street', async () => {
    expect(await sight('2027-02-06', 5.55, -0.2, west(340, 30))).toBe('hidden');
    expect(await sight('2027-02-06', 5.55, -0.2, () => null)).toBe('clear');
  });
});
it('looks for no better place where none can be clear', async () => {
  // In Valencia the Sun is half a degree up when the ring ends: every step for 400 metres took half a minute.
  const { a, day, x, y } = await there('2028-01-26', 39.466, -0.323, () => null);
  const known = vi.spyOn(a, 'known');
  expect(nearest(a, null, day, x, y)).toBe(null);
  // And as long in Nueva-Carteya, with a ridge half a degree under the Sun.
  const inland = await there('2027-08-02', 36.7, -4.5, () => null);
  const ridge = (under: number) =>
    ({
      towards: (azimuth: number) => ({ angle: inland.day.local.altitude - under, far: 9000, azimuth }),
      angle: () => inland.day.local.altitude - under,
    }) as never;
  const found = (under: number) => nearest(inland.a, ridge(under), inland.day, inland.x, inland.y);
  expect(found(20)).not.toBe(null);
  const seen = vi.spyOn(inland.a, 'known');
  expect(found(0.5)).toBe(null);
  expect(seen).not.toHaveBeenCalled();
  expect(known).not.toHaveBeenCalled();
});
it('does not count a tree nobody measured as a small one', async () => {
  const tree = (use: number) => (e: number, s: number) =>
    Math.hypot(e - 12, s) < 2 ? { tree: 5, use } : null;
  expect(await sight('2027-08-02', 36.42342, -5.14723, tree(0))).toBe('clear');
  expect(await sight('2027-08-02', 36.42342, -5.14723, tree(USE.leafy))).toBe('close');
});
it('counts no dark with the Sun under the horizon', () => {
  const e = on('2027-02-06');
  const l = localEclipse(e, 7.39, 3.9); // Ibadan
  expect(skyAt(e, 7.39, 3.9, l.end).altitude).toBeGreaterThan(-0.85);
  expect(l.dark).toBeLessThan(200);
});
it('goes on to the next one the evening it is over', () => {
  expect(isAhead(on('2027-02-06'), Date.parse('2027-02-06T18:55Z'))).toBe(true);
  expect(isAhead(on('2027-02-06'), Date.parse('2027-02-06T20:00Z'))).toBe(false);
  expect(eclipseFor('America/Argentina/Buenos_Aires', Date.parse('2027-02-06T23:00Z')).date).toBe(
    '2027-08-02',
  );
});
it('reads the heights on both sides of a seam', async () => {
  const { seen } = await import('../server/sources');
  const [x, y] = [65478, 63506]; // Accra, where a seam runs through
  const got = (await seen(512, placeOf(x, y), placeOf(x + 1, y), placeOf(x, y + 1)))!;
  const row = Array.from({ length: 512 }, (_, i) => got.height[256 * 512 + i]);
  expect(row[10]).toBe(10);
  expect(row[500]).toBe(20);
  expect(got.there.every((v) => v === 1)).toBe(true);
});
