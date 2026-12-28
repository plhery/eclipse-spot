import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { LANGS } from '../src/lang/list';
import { allowance, Busy, line, shelf, trim } from '../server/limits';
import { SQUARES } from '../src/tiles';

it('does so many things at a time and refuses a line that is too long', async () => {
  const turn = line(2, 3);
  let [now, most] = [0, 0];
  const work = async () => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 5));
    now--;
  };
  const all = await Promise.allSettled(Array.from({ length: 7 }, () => turn('me', work)));
  expect(most).toBe(2);
  expect(all.filter((r) => r.status === 'rejected' && r.reason instanceof Busy)).toHaveLength(2);
  // And goes on after somebody failed.
  await expect(turn('me', () => Promise.reject(new Error('no')))).rejects.toThrow('no');
  await turn('me', work);
  expect(most).toBe(2);
});
it('does not let one crowd hold up somebody else', async () => {
  const turn = line(1, 50);
  const order: string[] = [];
  const ask = (who: string) => turn(who, async () => void order.push(who));
  await Promise.all([...Array.from({ length: 9 }, () => ask('a')), ask('b'), ask('c'), ask('b')]);
  expect(order.slice(0, 5).sort()).toEqual(['a', 'a', 'b', 'b', 'c']);
});
it('gives everybody their share, and lets it grow back', () => {
  let t = 0;
  const may = allowance(3, 0.5, () => t);
  expect([may('a'), may('a'), may('a'), may('a'), may('b')]).toEqual([true, true, true, false, true]);
  t = 2100;
  expect([may('a'), may('a')]).toEqual([true, false]);
  // Six seconds after they last came they have it all back: nobody's address is kept longer than that.
  t = 6000;
  expect(may.forget()).toBe(1);
  t = 8100;
  expect(may.forget()).toBe(0);
});
it('keeps what it has at hand under a weight, whatever kind it is', async () => {
  const keep = shelf(10000);
  let made: string[] = [];
  const kind = (name: string, bytes: number) =>
    keep(
      name,
      async (key) => {
        made.push(name + key);
        return bytes;
      },
      (b) => b,
    );
  const [small, big] = [kind('small', 1000), kind('big', 5000)];
  // Asked for twice, made once, also while it is still on its way.
  await Promise.all([small('1'), small('1'), small('2')]);
  await small('1');
  expect(made).toEqual(['small1', 'small2']);
  expect(keep.weight()).toBe(3000);
  // The one nobody asked for the longest makes room, and no more than that.
  await big('1');
  await small('3');
  await small('1');
  made = [];
  expect(keep.weight()).toBe(10000);
  await big('2');
  expect(keep.weight()).toBeLessThanOrEqual(10000);
  await small('1');
  await small('3');
  expect(made).toEqual(['big2']);
  // Many at once, and things bigger than the whole of it: still under the weight in the end.
  await Promise.all(Array.from({ length: 200 }, (_, i) => (i % 9 ? small : big)(`many ${i}`)));
  await kind('huge', 50000)('1');
  expect(keep.weight()).toBeLessThanOrEqual(10000);
});
it('forgets what failed, and what is empty counts too', async () => {
  const keep = shelf(10000);
  let times = 0;
  const kept = keep(
    'once',
    async () => {
      if (!times++) throw new Error('no');
      return null;
    },
    () => 0,
  );
  await expect(kept('a')).rejects.toThrow('no');
  expect(await kept('a')).toBe(null);
  expect(times).toBe(2);
  for (let i = 0; i < 100; i++) await kept(`${i}`);
  expect(keep.weight()).toBe(10000);
});
it('throws the oldest away when the folder is full', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'trim-'));
  await mkdir(join(dir, 'a'));
  for (let i = 0; i < 5; i++) {
    await writeFile(join(dir, 'a', `${i}`), new Uint8Array(40960));
    await utimes(join(dir, 'a', `${i}`), i, i);
  }
  expect(await trim(dir, 1e6)).toBe(5 * 40960);
  expect(await readdir(join(dir, 'a'))).toHaveLength(5);
  await trim(dir, 3 * 40960);
  expect(await readdir(join(dir, 'a'))).toEqual(['3', '4']);
  await rm(dir, { recursive: true });
});
it('has one address: its other names lead there, page by page, and search engines are told', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'site-'));
  await mkdir(join(dir, 'fr'));
  const page = '<link rel="canonical" href="./" /><link rel="alternate" hreflang="fr" href="../fr/" />';
  for (const file of ['index.html', 'fr/index.html']) await writeFile(join(dir, file), page);
  await writeFile(join(dir, 'film.mp4'), '0123456789');
  const port = 41800 + Math.floor(Math.random() * 1000);
  const env = {
    ...process.env,
    PORT: `${port}`,
    SITE_DIR: dir,
    CACHE_DIR: join(dir, 'cache'),
    SITE_URL: 'https://new.org',
    OTHER_NAMES: 'www.new.org,old.org',
  };
  const server = spawn(process.execPath, ['server/index.ts'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await once(server.stdout, 'data');
    // fetch() won't let anybody choose the name it asks for.
    const ask = async (host: string, path: string) => {
      const [res] = await once(get({ port, path, headers: { host } }), 'response');
      let body = '';
      for await (const some of res) body += some;
      return { status: res.statusCode, to: res.headers.location, body };
    };
    for (const old of ['www.new.org', 'old.org']) {
      expect(await ask(old, '/fr/?e=2027-08-02&lat=36.7')).toMatchObject({
        status: 301,
        to: 'https://new.org/fr/?e=2027-08-02&lat=36.7',
      });
      expect((await ask(old, '/share.jpg')).to).toBe('https://new.org/share.jpg');
      expect((await ask(old, '//evil.org/')).to).toBe('https://new.org//evil.org/');
      expect((await ask(old, '/assets/gone.js')).status).toBe(404);
    }
    const { status, body } = await ask('new.org', '/fr/');
    expect([status, body]).toEqual([
      200,
      page.replace('"./"', '"https://new.org/fr/"').replace('../fr/', 'https://new.org/fr/'),
    ]);
    expect((await ask('new.org', '/robots.txt')).body).toContain('Sitemap: https://new.org/sitemap.xml');
    const map = (await ask('new.org', '/sitemap.xml')).body;
    for (const { path } of LANGS) expect(map).toContain(`<loc>https://new.org/${path}</loc>`);
    expect(map.match(/hreflang/g)).toHaveLength(LANGS.length * (LANGS.length + 1));

    // The app learns from here that squares were corrected.
    expect((await ask('new.org', '/around/number')).body).toBe(`${SQUARES}`);

    // A film comes in pieces, or iPhones don't play it. Nothing else does.
    const part = async (path: string, range: string) => {
      const [res] = await once(get({ port, path, headers: { host: 'new.org', range } }), 'response');
      let body = '';
      for await (const some of res) body += some;
      return [res.statusCode, res.headers['content-range'], body];
    };
    expect(await part('/film.mp4', 'bytes=0-1')).toEqual([206, 'bytes 0-1/10', '01']);
    expect(await part('/film.mp4', 'bytes=4-')).toEqual([206, 'bytes 4-9/10', '456789']);
    expect(await part('/film.mp4', 'bytes=7-99')).toEqual([206, 'bytes 7-9/10', '789']);
    expect(await part('/film.mp4', 'bytes=-3')).toEqual([206, 'bytes 7-9/10', '789']);
    expect(await part('/film.mp4', 'bytes=10-')).toEqual([416, 'bytes */10', '']);
    expect(await part('/film.mp4', 'bytes=1-2,4-5')).toEqual([200, undefined, '0123456789']);
    expect((await part('/robots.txt', 'bytes=0-1'))[0]).toBe(200);
  } finally {
    server.kill();
    await rm(dir, { recursive: true, force: true });
  }
});
