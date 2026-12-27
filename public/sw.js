// The beach may have no signal that day: whatever was opened once opens again without one.
const SITE = 'site';
const LAND = 'land';
/** The oldest go first. A spot takes about ten squares and twenty to forty pieces of hill. */
const MOST = { [SITE]: 60, [LAND]: 1500 };

addEventListener('install', () => skipWaiting());
addEventListener('activate', (e) => e.waitUntil(clients.claim()));

/** What is on its way into a cache, by address. */
const coming = new Map();
async function keep(name, key, response, page) {
  const cache = await caches.open(name);
  if (page) {
    // Together with its parts, or not at all: without a line it would open empty.
    // The page asks for them itself.
    await new Promise((r) => setTimeout(r, 1000));
    const parts = (await response.clone().text()).match(/[^"]*assets\/[^"]+\.(js|css)(?=")/g) ?? [];
    await Promise.all(
      parts.map(async (part) => {
        const { href } = new URL(part, key);
        await coming.get(href);
        if (!(await cache.match(href))) await cache.add(href);
      }),
    );
  }
  await cache.put(key, response);
  const all = await cache.keys();
  await Promise.all(all.slice(0, Math.max(0, all.length - MOST[name])).map((old) => cache.delete(old)));
}
/** Only what is ours and complete. */
const good = (r, land) =>
  r.status === 200 &&
  r.type === 'basic' &&
  // A page in place of a square is an excuse.
  (!land || /^image/.test(r.headers.get('content-type') ?? '')) &&
  !r.redirected &&
  !/no-store/.test(r.headers.get('cache-control') ?? '');

addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  const root = new URL('./', location.href);
  if (request.method !== 'GET' || url.origin !== root.origin) return;
  const path = url.pathname.slice(root.pathname.length);
  const page = request.mode === 'navigate';
  // The map, in any of its languages.
  if (page && !/^([a-z-]+\/)?$/.test(path)) return;
  // The page itself comes fresh whenever it can; its parts and the land never change under the same name.
  const land = /^(around|hills)\//.test(path);
  // Films come in pieces, which cannot be kept: the browser asks for those itself.
  if (!page && !land && (!/^assets\/|\.(svg|png)$/.test(path) || path.endsWith('.mp4'))) return;
  const name = land ? LAND : SITE;
  const key = page ? root.href + path : request;
  e.respondWith(
    (async () => {
      const cache = await caches.open(name);
      const had = await cache.match(key);
      if (had && !page) return had;
      const asked = fetch(request);
      let over = false;
      const kept = asked
        .then((r) => !over && good(r, land) && keep(name, key, r.clone(), page))
        .catch(() => {});
      coming.set(request.url, kept);
      e.waitUntil(kept.then(() => coming.delete(request.url)));
      // Squares get corrected, and then have another number: one as it was before is better than none.
      const before = land ? (await cache.matchAll(key, { ignoreSearch: true })).at(-1) : had;
      if (!before) return asked;
      // Nobody waits long for news of what they have, or gets an excuse in its place. A square that is late is there
      // the next time. A page is not: the towns and the map load later, and nobody would have asked for the new ones.
      const late = new Promise((r) => setTimeout(r, 4000)).then(() => void (over = page));
      const news = await Promise.race([asked.catch(() => null), late]);
      return news && (land ? good(news, land) : news.status < 500) ? news : before;
    })(),
  );
});
