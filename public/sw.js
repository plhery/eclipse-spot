// The beach may have no signal that day: whatever was opened once opens again without one.
const SITE = 'site';
const LAND = 'land';
/** Kept beside a page that asked for a part that is gone: it is an old one. */
const OLD = new URL('./old', location.href).href;
/** The oldest go first. A spot takes about ten squares and twenty to forty pieces of hill. */
const MOST = { [SITE]: 60, [LAND]: 1500 };

addEventListener('install', () => skipWaiting());
addEventListener('activate', (e) => e.waitUntil(clients.claim()));

async function keep(name, request, response) {
  const cache = await caches.open(name);
  await cache.put(request, response);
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
      const had = await caches.match(key, { cacheName: name });
      if (had && !page) return had;
      const keeping = (fresh) => {
        if (good(fresh, land)) e.waitUntil(keep(name, key, fresh.clone()).catch(() => {}));
        return fresh;
      };
      if (!had) {
        const fresh = await fetch(request).catch((e) => e);
        // A square as it was before is better than none.
        const before =
          land && !good(fresh, land) && (await caches.match(key, { cacheName: name, ignoreSearch: true }));
        if (before) return before;
        if (fresh instanceof Error) throw fresh;
        if (fresh.status === 404 && !page && !land)
          e.waitUntil(caches.open(SITE).then((site) => site.put(OLD, new Response())));
        return keeping(fresh);
      }
      // Nobody waits long for news of a page they have, or gets a gateway's excuse in its place. News that is
      // late is not kept: nobody fetched its parts, and without a line it would open empty. An old page that
      // misses a part is worth a longer wait.
      const old = await caches.match(OLD, { cacheName: SITE });
      const late = new Promise((r) => setTimeout(r, old ? 20000 : 4000, had));
      const first = await Promise.race([fetch(request).catch(() => had), late]);
      if (first === had || first.status >= 500) return had;
      if (old && good(first)) e.waitUntil(caches.open(SITE).then((site) => site.delete(OLD)));
      return keeping(first);
    })(),
  );
});
