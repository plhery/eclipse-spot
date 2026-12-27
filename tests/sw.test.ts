import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
/** The service worker with the page kept, and a line that answers as told. */
function open(fetch: () => Promise<unknown>, part = '') {
  let hear: (e: unknown) => void;
  const kept = { kept: true };
  const cache = {
    put: async () => void put++,
    keys: async () => [],
    delete: async () => true,
  };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    addEventListener: (what: string, f: typeof hear) => what === 'fetch' && (hear = f),
    location: { href: 'https://x/sw.js' },
    caches: {
      match: async () => (part ? undefined : kept),
      open: async () => cache,
      delete: async (name: string) => void (gone = name),
    },
    fetch,
    setTimeout,
    URL,
  });
  return new Promise((answer) =>
    hear({
      request: { url: `https://x/${part}`, method: 'GET', mode: part ? 'no-cors' : 'navigate' },
      respondWith: (p: Promise<unknown>) => p.then(answer),
      waitUntil: () => {},
    }),
  );
}
let put = 0;
let gone = '';
const reply = (status: number) => ({
  status,
  type: 'basic',
  headers: new Headers(),
  clone: () => ({}),
});

it('opens the page that is kept when the site is down behind its gateway', async () => {
  expect(await open(async () => reply(502))).toEqual({ kept: true });
});
it('and when the line says nothing for long, and forgets the page that comes too late', async () => {
  put = 0;
  const got = open(() => new Promise((r) => setTimeout(r, 6000, reply(200))));
  await vi.advanceTimersByTimeAsync(4000);
  expect(await got).toEqual({ kept: true });
  await vi.advanceTimersByTimeAsync(9000);
  expect(put).toBe(0);
}, 1000);
it('but the fresh one when there is one', async () => {
  expect(await open(async () => reply(200))).toMatchObject({ status: 200 });
});
it('lets go of an old page whose parts are gone', async () => {
  await open(async () => reply(200), 'assets/map-1.js');
  expect(gone).toBe('');
  expect(await open(async () => reply(404), 'assets/map-0.js')).toMatchObject({ status: 404 });
  expect(gone).toBe('site');
});
