// The picture people see under a shared link, one for each language, and the icon on a phone:
// node data/share.mjs [only these languages: de it], with the site running.
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { LANGS, NAME } from '../src/lang/list.ts';

const SITE = process.env.SITE ?? 'http://localhost:4180';
const SPOT = process.env.SPOT ?? '#2027-08-02/35.78367,-5.81146';
const out = (name) => new URL(`../public/${name}`, import.meta.url).pathname;

const browser = await chromium.launch({ channel: 'chrome' });
// Wider than the picture, so that the Sun stands right of the words, or left of them in Arabic.
const page = await browser.newPage({ viewport: { width: 1740, height: 1300 }, reducedMotion: 'reduce' });
const only = process.argv.slice(2);
for (const { code, path, tag } of LANGS) {
  if (only.length && !only.includes(code)) continue;
  const { line } = (await import(`../src/lang/${code}.ts`))[code];
  await page.goto('about:blank');
  await page.goto(`${SITE}/${path}${path ? '' : '?lang=en'}${SPOT}`);
  await page.waitForSelector('.main:not(:disabled)');
  await page.addStyleTag({
    content: `
      .spot { grid-template-rows: 630px auto 1fr !important }
      .spot > :not(canvas[role='img']), .where { visibility: hidden }
      #says { position: fixed; inset-inline-start: 72px; top: 0; display: grid; align-content: center; grid-template-columns: 100%;
        width: 610px; height: 500px; color: #fff9ee; font-weight: 700; line-height: 0.96; letter-spacing: -0.04em }
      #says b { text-wrap: balance }
      #says small { display: block; margin-top: 30px; color: #ffc163; font-size: 42px; font-weight: 700; line-height: 1.1;
        letter-spacing: -0.02em }
      [dir='rtl'] #says { line-height: 1.15 }
    `,
  });
  await page.evaluate(
    (words) => {
      const says = document.createElement('div');
      says.id = 'says';
      const [line, name] = words.map((word, i) => {
        const one = says.appendChild(document.createElement(i ? 'small' : 'b'));
        one.textContent = word;
        return one;
      });
      document.body.append(says);
      // As large as its longest word and three lines let it be.
      for (let size = document.dir === 'rtl' ? 100 : 94; size > 50; size--) {
        line.style.fontSize = `${size}px`;
        if (line.scrollWidth <= says.clientWidth && line.offsetHeight < size * 3.8) break;
      }
      name.lang = 'en';
      dispatchEvent(new Event('resize'));
    },
    [line, NAME],
  );
  await page.waitForTimeout(1500);
  const shot = await page.screenshot({
    clip: { x: tag === 'ar' ? 540 : 0, y: 0, width: 1200, height: 630 },
  });
  await sharp(shot)
    .jpeg({ quality: 88 })
    .toFile(out(path ? `share-${code}.jpg` : 'share.jpg'));
}
await browser.close();
// A phone rounds the corners itself.
const icon = (await readFile(out('icon.svg'), 'utf8')).replace('rx="15" ', '');
await sharp(Buffer.from(icon), { density: 300 }).resize(180).png().toFile(out('icon-180.png'));
await sharp(Buffer.from(icon), { density: 600 }).resize(512).png().toFile(out('icon-512.png'));
