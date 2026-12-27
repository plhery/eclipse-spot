import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.useFakeTimers();
  kept = new Map([
    ['site', new Map<string, unknown>([['https://x/', { kept: true }]])],
    ['land', new Map()],
  ]);
});
afterEach(() => void vi.useRealTimers());
/** What is kept, by address. The page is, at first. */
let kept: Map<string, Map<string, unknown>>;
const caches = {
  match: async (
    key: string | { url: string },
    { cacheName, ignoreSearch }: { cacheName: string; ignoreSearch?: boolean },
  ) => {
    const plain = (url: string) => (ignoreSearch ? url.split('?')[0] : url);
    const url = plain(typeof key === 'string' ? key : key.url);
    return [...kept.get(cacheName)!].find(([had]) => plain(had) === url)?.[1];
  },
  open: async (name: string) => ({
    put: async (key: string | { url: string }, one: unknown) =>
      void kept.get(name)!.set(typeof key === 'string' ? key : key.url, one),
    keys: async () => [],
    delete: async (key: string) => kept.get(name)!.delete(key),
  }),
};
/** The service worker, and a line that answers as told. */
async function open(fetch: () => Promise<unknown>, part = '') {
  let hear: (e: unknown) => void;
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    addEventListener: (what: string, f: typeof hear) => what === 'fetch' && (hear = f),
    location: { href: 'https://x/sw.js' },
    caches,
    fetch,
    setTimeout,
    URL,
    Error,
    Response,
  });
  const after: Promise<unknown>[] = [];
  const answer = await new Promise((yes, no) =>
    hear({
      request: { url: `https://x/${part}`, method: 'GET', mode: part ? 'no-cors' : 'navigate' },
      respondWith: (p: Promise<unknown>) => p.then(yes, no),
      waitUntil: (p: Promise<unknown>) => after.push(p),
    }),
  );
  await Promise.all(after);
  return answer;
}
const reply = (status: number, type = 'text/html') => ({
  status,
  type: 'basic',
  headers: new Headers({ 'content-type': type }),
  clone: () => ({ fresh: true }),
});
/** The page, on a line that takes six seconds. */
const slowly = async () => {
  const got = open(() => new Promise((r) => setTimeout(r, 6000, reply(200))));
  await vi.advanceTimersByTimeAsync(9000);
  return got;
};
const none = async () => {
  throw new Error('no line');
};

it('opens the page that is kept when the site is down behind its gateway', async () => {
  expect(await open(async () => reply(502))).toEqual({ kept: true });
  expect(await open(none)).toEqual({ kept: true });
});
it('and when the line says nothing for long, and forgets the page that comes too late', async () => {
  expect(await slowly()).toEqual({ kept: true });
  expect(kept.get('site')!.get('https://x/')).toEqual({ kept: true });
});
it('but the fresh one when there is one', async () => {
  expect(await open(async () => reply(200))).toMatchObject({ status: 200 });
  expect(kept.get('site')!.get('https://x/')).toEqual({ fresh: true });
});
it('waits longer for news of an old page whose parts are gone, and keeps it until then', async () => {
  expect(await open(async () => reply(404), 'assets/map-0.js')).toMatchObject({ status: 404 });
  expect(await open(none)).toEqual({ kept: true });
  expect(await slowly()).toMatchObject({ status: 200 });
  // That was the new one: back to nobody waits long.
  expect(await slowly()).toEqual({ fresh: true });
});
it('hands out a square as it was before when the new one does not come', async () => {
  kept.get('land')!.set('https://x/around/1/2.webp?11', { before: true });
  const square = 'around/1/2.webp?12';
  expect(await open(none, square)).toEqual({ before: true });
  expect(await open(async () => reply(503), square)).toEqual({ before: true });
  expect(await open(async () => reply(200, 'image/webp'), square)).toMatchObject({ status: 200 });
  expect(await open(none, square)).toEqual({ fresh: true });
  await expect(open(none, 'around/3/4.webp?12')).rejects.toThrow('no line');
});
