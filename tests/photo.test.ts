import { afterEach, expect, it, vi } from 'vitest';
import { Around } from '../src/around';
import { Photos } from '../src/photo';

afterEach(() => vi.unstubAllGlobals());
const [LAT, LON] = [36.71711, -4.40964]; // Málaga
const wait = () => new Promise((r) => setTimeout(r, 5));

for (const [what, width, height] of [
  ['a 14-inch MacBook Pro', 1512, 982],
  ['a 27-inch screen', 2560, 1315],
] as const)
  it(`fills the window of ${what} once, at any zoom, and then asks for nothing`, async () => {
    let [asked, made, closed] = [0, 0, 0];
    vi.stubGlobal('fetch', async () => (asked++, new Response('x')));
    vi.stubGlobal('createImageBitmap', async () => (made++, { width: 256, close: () => closed++ }));
    const c = { drawImage: () => {} } as unknown as CanvasRenderingContext2D;
    const a = new Around(LAT, LON, () => {});
    const { x, y } = a.metres(LAT, LON);
    for (let zoom = 0.4; zoom < 12; zoom *= 1.1) {
      const photos = new Photos(() => {});
      photos.wanted = true;
      const draw = () => photos.draw(c, a, x, y, Math.hypot(width / 2, height * 0.62) / zoom, zoom * 2);
      for (let n = 0; n < 4; n++) (draw(), await wait());
      asked = 0;
      draw();
      await wait();
      expect(asked, `at ${zoom.toFixed(2)} pixels a metre`).toBe(0);
      photos.close();
      await wait();
      expect(closed).toBe(made);
    }
  });
