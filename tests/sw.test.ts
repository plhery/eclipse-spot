import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Key = string | { url: string };
const at = (key: Key) => (typeof key === 'string' ? key : key.url);
/** What is kept, by address. */
class Kept extends Map<string, unknown> {
  static parts: () => Promise<boolean>;
  async match(key: Key) {
    return this.get(at(key));
  }
  async matchAll(key: Key) {
    return [...this].filter(([had]) => had.split('?')[0] === at(key).split('?')[0]).map(([, one]) => one);
  }
  async put(key: Key, one: unknown) {
    this.set(at(key), one);
  }
  async add(key: string) {
    if (!(await Kept.parts())) throw new TypeError('gone');
    this.set(key, 'part');
  }
}
let kept: { site: Kept; land: Kept };
beforeEach(() => {
  vi.useFakeTimers();
  // The page is there, from the last visit.
  kept = { site: new Kept([['https://x/', 'old page']]), land: new Kept() };
  Kept.parts = async () => true;
});
afterEach(() => void vi.useRealTimers());

const reply = (status: number, type = 'text/html') => ({
  status,
  type: 'basic',
  headers: new Headers({ 'content-type': type }),
  text: async () => '<script src="./assets/index-2.js"></script><link href="./assets/index-2.css">',
  clone: () => reply(status, type),
});
type Line = () => Promise<unknown>;
const none: Line = async () => {
  throw new Error('no line');
};
const dead: Line = () => new Promise(() => {});
const quick =
  (status = 200, type?: string): Line =>
  async () =>
    reply(status, type);
const slow =
  (status = 200, type?: string): Line =>
  () =>
    new Promise((r) => setTimeout(r, 6000, reply(status, type)));

/** What the service worker answers within ten seconds, on a line that does as told. */
async function open(fetch: Line, part = '') {
  let hear: (e: unknown) => void;
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    addEventListener: (what: string, f: typeof hear) => what === 'fetch' && (hear = f),
    location: { href: 'https://x/sw.js' },
    caches: { open: async (name: 'site' | 'land') => kept[name] },
    fetch,
    setTimeout,
    URL,
  });
  let answer: unknown = 'nothing';
  hear!({
    request: { url: `https://x/${part}`, method: 'GET', mode: part ? 'no-cors' : 'navigate' },
    respondWith: (p: Promise<unknown>) =>
      p.then(
        (a) => (answer = a),
        () => (answer = 'no line'),
      ),
    waitUntil: () => {},
  });
  await vi.advanceTimersByTimeAsync(5000);
  const soon = answer;
  await vi.advanceTimersByTimeAsync(5000);
  return soon;
}

it('opens the page that is kept when there is no line, or the site is down behind its gateway', async () => {
  for (const line of [none, dead, quick(502)]) expect(await open(line)).toBe('old page');
  expect(kept.site.size).toBe(1);
});
it('but the fresh one when there is one, and keeps it with its parts', async () => {
  expect(await open(quick())).toMatchObject({ status: 200 });
  expect([...kept.site.keys()].sort()).toEqual([
    'https://x/',
    'https://x/assets/index-2.css',
    'https://x/assets/index-2.js',
  ]);
  expect(await open(none)).toMatchObject({ status: 200 });
});
it('waits for nobody long, and forgets a page that comes too late: nobody asked for its towns and its map', async () => {
  expect(await open(slow())).toBe('old page');
  expect(await open(none)).toBe('old page');
});
it('keeps the old page as long as the new one is not whole', async () => {
  Kept.parts = async () => false;
  expect(await open(quick())).toMatchObject({ status: 200 });
  expect(await open(none)).toBe('old page');
});
it('hands out a square as it was before when the new one does not come', async () => {
  kept.land.set('https://x/around/1/2.webp', 'first').set('https://x/around/1/2.webp?11', 'before');
  const square = 'around/1/2.webp?12';
  for (const line of [none, dead, quick(503), quick(200, 'text/html'), slow(200, 'image/webp')]) {
    expect(await open(line, square)).toBe('before');
  }
  // The last one came late, and is there now.
  expect(await open(none, square)).toMatchObject({ status: 200 });
  expect(await open(none, 'around/3/4.webp?12')).toBe('no line');
});
it('asks for a square it never had, and says so when it is gone', async () => {
  expect(await open(quick(200, 'image/webp'), 'around/5/6.webp?12')).toMatchObject({ status: 200 });
  expect(await open(quick(404), 'assets/map-0.js')).toMatchObject({ status: 404 });
  expect([kept.land.size, kept.site.size]).toEqual([1, 1]);
});
