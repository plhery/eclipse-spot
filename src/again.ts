/** For a line that hiccups: asks again, each time a little later, and at once when the line is back. */
export async function again<T>(ask: () => Promise<T>, times = 3): Promise<T> {
  for (let n = 1; ; n++)
    try {
      return await ask();
    } catch (e) {
      if (n >= times) throw e;
      await new Promise<void>((go) => {
        setTimeout(go, Math.min(1000 * 2 ** (n - 1), 15000));
        addEventListener('online', () => go(), { once: true });
      });
    }
}
/**
 * From our own server. In a crowd it says 503 and is asked again, and not all of it back at the same moment,
 * for as long as somebody waits for it.
 */
export async function ours(url: URL, waiting = () => true, turns = 8): Promise<Response> {
  // One that never comes is asked for again too.
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 60e3);
  const r = await fetch(url, { signal: stop.signal });
  if (r.status !== 503 || !turns) return r;
  waiting();
  await new Promise((r) => setTimeout(r, 4000 + Math.random() * 5000));
  if (!waiting()) throw new Error('nobody waits');
  return ours(url, waiting, turns - 1);
}
