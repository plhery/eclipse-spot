// Tells the search engines that listen to IndexNow (Bing, Yandex, Seznam, Naver…) which of our own pages say something
// new: node data/tell.ts https://eclipsespot.com [--dry]
// It reads the pages in the site's own list, and sends only the ones whose words changed since the last time. The key
// is the name of the .txt file in public/, open to everybody: it only proves that the site is ours.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const [home, dry] = process.argv.slice(2);
if (!home) throw new Error('Which site?');
const host = new URL(home).host;
const file = `data/build/told-${host}.json`;
const key = (await readdir('public')).find((f) => /^[0-9a-f]{32}\.txt$/.test(f))!.slice(0, -4);

const read = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answers ${res.status}`);
  return res.text();
};
if ((await read(`${home}/${key}.txt`)).trim() !== key) throw new Error('The key is not there');

const pages = [...(await read(`${home}/sitemap.xml`)).matchAll(/<loc>([^<]+)/g)].map(([, url]) => url);
const told: Record<string, string> = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
const now: Record<string, string> = {};
for (const url of pages) {
  // Every build gives its files new names: that is not news.
  const words = (await read(url)).replace(/[^"]*assets\/[^"]*/g, '');
  now[url] = createHash('sha256').update(words).digest('hex');
}
const urlList = pages.filter((url) => new URL(url).host === host && now[url] !== told[url]);
if (!urlList.length || dry) {
  console.log(urlList.length ? `Would tell about ${urlList.join(' ')}` : 'Nothing new to tell.');
} else {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key, keyLocation: `${home}/${key}.txt`, urlList }),
  });
  // 200: thanks. 202: thanks, the key is looked at later.
  if (![200, 202].includes(res.status)) throw new Error(`IndexNow answers ${res.status} ${await res.text()}`);
  await mkdir('data/build', { recursive: true });
  await writeFile(file, JSON.stringify(now, null, 1));
  console.log(`${res.status}: told about ${urlList.join(' ')}`);
}
