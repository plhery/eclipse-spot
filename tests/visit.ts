// A visitor with a keyboard and a screen reader, then one with a phone, in a real browser: node tests/visit.ts [address]
// and once more as an iPhone sees it: node tests/visit.ts [address] safari (npx playwright install webkit).
// Not part of `npm test`: it needs a browser and a running site. Keep it off the public address, it would be counted.
import assert from 'node:assert/strict';
import { chromium, webkit, type BrowserContextOptions, type Page } from 'playwright';
import sharp from 'sharp';
import { sunAt } from '../src/gaze.ts';

const home = process.argv[2] ?? 'http://localhost:4180/';
const safari = process.argv[3] === 'safari';
const browser = await (safari ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
let failed = 0;
async function visit(
  what: string,
  { isNew, ...options }: BrowserContextOptions & { isNew?: boolean },
  steps: (p: Page) => Promise<void>,
  path = '',
) {
  const context = await browser.newContext({ timezoneId: 'Europe/Paris', locale: 'en-GB', ...options });
  // Everybody else has seen the film already.
  if (!isNew) await context.addInitScript(() => localStorage.setItem('intro', '1'));
  const p = await context.newPage();
  p.setDefaultTimeout(20000);
  try {
    await p.goto(home + path);
    if (!path.includes('/')) await p.waitForSelector('.map[data-ready]');
    await steps(p);
    console.log('  ok', what);
  } catch (e) {
    failed++;
    console.log('FAIL', what, '\n    ', (e as Error).message.split('\n').slice(0, 6).join('\n     '));
  }
  await context.close();
}
const wide = { viewport: { width: 1280, height: 800 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/** What has the focus: "h1 Málaga". */
const on = (p: Page) =>
  p.evaluate(() => {
    const { tagName, className, textContent, ariaLabel } = document.activeElement as HTMLElement;
    return `${tagName.toLowerCase()}${className ? `.${className.split(' ')[0]}` : ''} ${ariaLabel || textContent}`;
  });
const until = async (p: Page, want: RegExp) => {
  for (let i = 0; i < 100 && !want.test(await on(p)); i++) await p.waitForTimeout(100);
  assert.match(await on(p), want);
};
const type = async (p: Page, words: string) => {
  await p.locator('form input').focus();
  await p.keyboard.type(words, { delay: 40 });
  await p.waitForSelector('.found');
};
const answered = (p: Page) => p.waitForSelector('.main:not(:disabled)');

/** Whether the film's window opens by itself, given the time. */
const greeted = (p: Page) =>
  p.waitForSelector('.intro[open]', { timeout: 6000 }).then(
    () => true,
    () => false,
  );
await visit(
  'somebody new: a film once, and one tap from it to the dark',
  { ...phone, isNew: true },
  async (p) => {
    assert.equal(await greeted(p), true);
    await p.waitForFunction(
      () => document.querySelector<HTMLVideoElement>('.intro video')!.currentTime > 0.5,
    );
    // Paused where a button says so.
    await p.getByRole('button', { name: 'Pause' }).tap();
    await p.getByRole('button', { name: 'Play', exact: true }).waitFor();
    await p.locator('.intro .main').tap();
    await answered(p);
    assert.match(await p.locator('.top').innerText(), /Chefchaouen/);
    assert.match(await p.locator('.sheet h1').innerText(), /You’ll see it/);
    await p.goto(home);
    await p.waitForSelector('.map[data-ready]');
    assert.equal(await greeted(p), false);
  },
);
await visit(
  'the film: Escape, the cross and a tap beside it close it',
  { ...wide, isNew: true },
  async (p) => {
    assert.equal(await greeted(p), true);
    assert.match(await on(p), /^dialog\.intro How it works/);
    const gone = () => p.waitForSelector('.intro', { state: 'detached' });
    await p.keyboard.press('Escape');
    await gone();
    // With the keyboard: a click leaves no button chosen in Safari.
    await p.getByRole('button', { name: 'How it works' }).focus();
    await p.keyboard.press('Enter');
    await p.locator('.intro .close').click();
    await gone();
    await until(p, /^button\.how/);
    await p.keyboard.press('Enter');
    await p.waitForSelector('.intro[open]');
    await p.mouse.click(20, 780);
    await gone();
    assert.equal(await p.locator('.spot').count(), 0);
  },
);
await visit(
  'less motion: a picture instead of the film, and nothing of it fetched',
  { ...phone, isNew: true, reducedMotion: 'reduce' },
  async (p) => {
    const films: string[] = [];
    p.on('request', (r) => r.url().includes('.mp4') && films.push(r.url()));
    assert.equal(await greeted(p), true);
    await p.waitForTimeout(1500);
    assert.deepEqual(films, []);
    assert.match(await p.locator('.intro li.on').innerText(), /go dark/);
  },
);
await visit('already busy when the map comes: no film', { ...wide, isNew: true }, async (p) => {
  await p.locator('form input').focus();
  await p.keyboard.type('mal');
  assert.equal(await greeted(p), false);
});
for (const path of ['#2027-08-02/36.71711,-4.40964/Playa%20de%20La%20Malagueta', '#2027-08-02'])
  await visit(
    `sent here by somebody (${path.slice(0, 14)}…): no film, and none on the way back`,
    { ...phone, isNew: true },
    async (p) => {
      assert.equal(await greeted(p), false);
      if (!path.includes('/')) return;
      await p.locator('.leave').tap();
      await p.waitForSelector('.map[data-ready]');
      assert.equal(await greeted(p), false);
    },
    path,
  );
await visit('a tap in the desert goes closer, and the path stays in sight', phone, async (p) => {
  /** How much of the picture has the dark violet of the path, in thousandths. */
  const violet = async () => {
    const { data } = await sharp(await p.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let n = 0;
    for (let i = 0; i < data.length; i += 3)
      if (data[i] > 50 && data[i] < 125 && data[i + 1] < data[i] && data[i + 2] > data[i] + 28) n++;
    return Math.round((n / data.length) * 3000);
  };
  await p.waitForTimeout(1500);
  const was = await p.screenshot();
  await p.touchscreen.tap(100, 540);
  await p.waitForTimeout(5000);
  assert.ok(!was.equals(await p.screenshot()), 'nothing moved');
  assert.ok((await violet()) > 8, `only ${await violet()} thousandths of the path`);
});
await visit('another eclipse: the keyboard stays with the date', wide, async (p) => {
  await p.locator('.date').focus();
  await p.keyboard.press('Enter');
  assert.match(await p.locator('.dates li.over').innerText(), /^12 August 2026\n.*\nover$/i);
  await p.locator('.dates li:not(.over) button').first().focus();
  await p.keyboard.press('Enter');
  await until(p, /^button\.date .*6 Feb 2027/);
});
await visit(
  'an eclipse that is over: told in the past, no film, no way there, and one tap to the next one at the same place',
  { ...phone, isNew: true },
  async (p) => {
    await p.waitForSelector('.map[data-ready]');
    assert.equal(await p.locator('h1').innerText(), 'This one is over.');
    assert.equal(await greeted(p), false);
    await type(p, 'oviedo');
    await p.locator('.found button').first().tap();
    await answered(p);
    assert.match(
      await p.locator('.sheet').innerText(),
      /It went dark here\.\s+The dark lasted about 1\smin\s50, from/,
    );
    assert.equal(await p.locator('.way').count(), 0);
    assert.equal(await p.locator('button.wear').count(), 0);
    await p.locator('.main').tap();
    await p.waitForFunction(() => location.hash.startsWith('#2027-08-02/43.36'));
    await answered(p);
    assert.match(await p.locator('.sheet').innerText(), /It won’t go dark here/);
    await p.locator('.leave').tap();
    await p.waitForFunction(() => location.hash === '#2027-08-02');
    await p.goBack();
    await p.waitForFunction(() => location.hash.startsWith('#2026-08-12/43.36'));
  },
  '#2026-08-12',
);
await visit(
  'a search: said aloud, Escape ends it, Enter takes the first and leaves the field',
  wide,
  async (p) => {
    await type(p, 'malaga');
    assert.match(await p.locator('[role=status]').innerText(), /^Málaga, Spain, \d min/);
    await p.keyboard.press('Escape');
    await p.waitForSelector('.found', { state: 'detached' });
    assert.equal(await p.locator('form input').inputValue(), '');
    await type(p, 'malaga');
    await p.keyboard.press('Enter');
    await until(p, /^h1 Málaga/);
    await p.waitForFunction(() => /^Málaga, eclipse of 2 August 2027 \| Eclipse Spot$/.test(document.title));
  },
);
await visit(
  'a spot: the map behind it is out of reach, and the way back leads to the card',
  wide,
  async (p) => {
    await type(p, 'ronda');
    await p.keyboard.press('Enter');
    const card = p.locator('.cards button').nth(1);
    await card.focus();
    const name = await card.locator('bdi').innerText();
    await p.keyboard.press('Enter');
    await until(p, new RegExp(`^main\\.spot ${name}`));
    await answered(p);
    for (let i = 0; i < 14; i++) {
      await p.keyboard.press('Tab');
      assert.equal(await p.evaluate(() => !!document.activeElement?.closest('.where')), false);
    }
    // Only Chrome tells what a screen reader is given.
    if (!safari) {
      const { nodes } = await (await p.context().newCDPSession(p)).send('Accessibility.getFullAXTree');
      const heard = nodes.filter((n) => !n.ignored).map((n) => n.role?.value);
      assert.equal(heard.filter((role) => role === 'main').length, 1);
      assert.equal(heard.filter((role) => role === 'heading').length, 1);
    }
    await p.keyboard.press('Escape');
    await until(p, new RegExp(`^button\\.on ${name}`));
  },
);
await visit(
  'a good spot: the way there, and a file for the calendar',
  phone,
  async (p) => {
    await answered(p);
    // The sky ends where the time begins, and the ground where the page does.
    const [sky, time, ground] = await Promise.all(
      ['.spot > canvas', '.time', '.floor'].map(async (c) => (await p.locator(c).first().boundingBox())!),
    );
    assert.ok(Math.abs(sky.y + sky.height - time.y) < 1 && Math.abs(ground.y + ground.height - 844) < 1);
    assert.match((await p.locator('.do a').getAttribute('href'))!, /destination=36\.717\d+%2C-4\.409\d+$/);
    await p.locator('.main').tap();
    const day = p.locator('dialog[open] a[download]');
    await day.waitFor();
    const ics = await day.evaluate(async (a: HTMLAnchorElement) => (await fetch(a.href)).text());
    assert.match(ics, /DTSTART:20270802T074\d{3}Z/);
    assert.match(ics, /LOCATION:Playa de La Malagueta/);
  },
  '#2027-08-02/36.71711,-4.40964/Playa%20de%20La%20Malagueta',
);
await visit(
  'spots looked at: marked on the map behind them, and one tap from it',
  phone,
  async (p) => {
    const marks = () =>
      p.evaluate(() =>
        (JSON.parse(localStorage.getItem('looked-at') ?? '[]') as { sees: string }[]).map((s) => s.sees),
      );
    await answered(p);
    assert.match(await p.locator('.sheet h1').innerText(), /You’ll see it/);
    await p.waitForTimeout(800);
    assert.deepEqual(await marks(), ['yes']);
    await p.locator('.leave').tap();
    await p.waitForSelector('.map[data-ready]');
    await p.waitForTimeout(2500);
    // Beside its middle: only the mark leads to the very same spot.
    const { width, height } = p.viewportSize()!;
    await p.touchscreen.tap(width / 2 + 9, height / 2 + 6);
    await answered(p);
    assert.match(p.url(), /#2027-08-02\/36\.71711,-4\.40964\/Playa%20de%20La%20Malagueta$/);
    await p.waitForTimeout(800);
    assert.deepEqual(await marks(), ['yes']);
  },
  '#2027-08-02/36.71711,-4.40964/Playa%20de%20La%20Malagueta',
);
await visit(
  'a phone is turned, and its parts are resized later than its window: nothing is squeezed',
  phone,
  async (p) => {
    await answered(p);
    // Until the last photo is in: each of them has everything drawn again.
    await p.waitForTimeout(3000);
    const squeezed = () =>
      p.evaluate(
        () =>
          [...document.querySelectorAll('canvas')].filter(
            (c) => c.clientWidth && Math.abs(c.width / c.clientWidth - c.height / c.clientHeight) > 0.02,
          ).length,
      );
    await p.evaluate(() => (document.querySelector<HTMLElement>('main.spot')!.style.maxWidth = '300px'));
    await p.waitForTimeout(1200);
    assert.equal(await p.locator('canvas.floor').evaluate((c) => c.clientWidth), 300);
    assert.equal(await squeezed(), 0);
  },
  '#2027-08-02/36.71711,-4.40964/Playa%20de%20La%20Malagueta',
);
for (const [where, path] of [
  ['where it stays light', '#2027-08-02/48.85837,2.29448/Tour%20Eiffel'],
  ['on a path without a copy', '#2028-07-22/-33.86880,151.20930/Sydney'],
])
  await visit(
    `${where}: the map with its houses below, to move about on, and nothing asked of our own`,
    phone,
    async (p) => {
      const asked: string[] = [];
      p.on('request', (r) => r.url().includes('/around/') && asked.push(r.url()));
      await answered(p);
      assert.match(await p.locator('.by').innerText(), /OpenMapTiles/);
      /** How much of the lower half has the colour of a house, in thousandths: a little darker under the path. */
      const houses = async () => {
        const { data } = await sharp(await p.locator('.floor').screenshot())
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        let n = 0;
        for (let i = 0; i < data.length; i += 3)
          if (Math.abs(data[i] - 226) + Math.abs(data[i + 1] - 207) + Math.abs(data[i + 2] - 174) < 36) n++;
        return Math.round((n / data.length) * 3000);
      };
      for (let i = 0; i < 40 && (await houses()) < 30; i++) await p.waitForTimeout(250);
      assert.ok((await houses()) >= 30, `only ${await houses()} thousandths of houses`);
      const was = p.url();
      const { x, y } = (await p.locator('.floor').boundingBox())!;
      await p.touchscreen.tap(x + 90, y + 120);
      await p.waitForFunction((was) => location.href !== was, was);
      await answered(p);
      assert.deepEqual(asked, []);
    },
    path,
  );
/** Which of these lie on top of each other. */
const crossed = (p: Page, ...parts: string[]) =>
  p.evaluate((parts) => {
    const at = parts.map((q) => document.querySelector(q)!.getBoundingClientRect());
    return parts.flatMap((a, i) =>
      parts
        .slice(i + 1)
        .filter((_, j) => {
          const [r, o] = [at[i]!, at[i + 1 + j]!];
          return r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom;
        })
        .map((b) => `${a} ${b}`),
    );
  }, parts);
const small = { ...phone, viewport: { width: 568, height: 320 } };
await visit(
  'a small phone on its side: the map beside the panel, and what is found on the screen',
  small,
  async (p) => {
    await p.waitForTimeout(1500);
    assert.deepEqual(await crossed(p, '.ask', '.maplibregl-marker.dark-sun', '.maplibregl-ctrl-attrib'), []);
    await type(p, 'malaga');
    // A keyboard leaves this much.
    const seen = 125;
    await p.locator('.where').evaluate((e, seen) => e.style.setProperty('--seen', `${seen}px`), seen);
    const [first, list] = await Promise.all(
      ['.found button >> nth=0', '.found'].map((q) => p.locator(q).boundingBox()),
    );
    assert.ok(first!.y + first!.height <= list!.y + list!.height + 1 && list!.y + list!.height < seen);
    await p.locator('.ask input').fill('zzqqxx');
    await p.locator('.ask .note').waitFor();
    const none = (await p.locator('.ask .note').boundingBox())!;
    assert.ok(none.y + none.height < seen, `${none.y}`);
    // It goes away once something is chosen, and the title is read out.
    await p.locator('.ask input').fill('');
    await type(p, 'malaga');
    await p.locator('.found button').first().click();
    assert.equal(await p.evaluate(() => document.activeElement?.tagName), 'H1');
  },
);
await visit(
  'a small phone on its side, an eclipse that is over: the way to the next one can be read',
  small,
  async (p) => {
    await p.locator('.how').waitFor();
    assert.ok(parseFloat(await p.locator('.how').evaluate((b) => getComputedStyle(b).fontSize)) > 12);
    assert.deepEqual(await crossed(p, '.ask', '.maplibregl-ctrl-attrib'), []);
  },
  '#2026-08-12',
);
await visit(
  'a small phone on its side: Sun, hour, answer and ground, none on top of another',
  small,
  async (p) => {
    await answered(p);
    assert.deepEqual(await crossed(p, '.sheet', '.top p', '.wear', '.rail', '.tools', '.by'), []);
    const [floor, sheet] = await Promise.all(['.floor', '.sheet'].map((q) => p.locator(q).boundingBox()));
    assert.ok(floor!.height > 90 && sheet!.x + sheet!.width < floor!.width / 2);
  },
  '#2027-08-02/36.71711,-4.40964/Playa%20de%20La%20Malagueta',
);
await visit(
  'a computer has no sky behind it',
  wide,
  async (p) => {
    await answered(p);
    await p.getByRole('button', { name: 'Share' }).waitFor();
    assert.equal(await p.getByRole('button', { name: 'See it in the sky' }).count(), 0);
  },
  '#2027-08-02/36.71950,-4.40720/Playa%20de%20La%20Malagueta',
);
await visit('a town without checked spots: Enter on the map takes the middle', wide, async (p) => {
  await type(p, 'velez malaga');
  await p.keyboard.press('Enter');
  await until(p, /^h1 Tap your spot/);
  await p.waitForTimeout(3000);
  await p.locator('.maplibregl-canvas').first().focus();
  await p.keyboard.press('Enter');
  await until(p, /^main\.spot/);
  await answered(p);
});
await visit('a city out of the dark: back is the map as it was, with its cards', phone, async (p) => {
  await type(p, 'paris');
  await p.keyboard.press('Enter');
  await answered(p);
  assert.match(await p.locator('.sheet h1').innerText(), /won’t go dark/);
  await p.locator('.leave').tap();
  await until(p, /^h1\.line Find your best eclipse spot/);
  assert.equal(await p.title(), 'Where to see the eclipse of 2 August 2027 | Eclipse Spot');
  await p.waitForTimeout(1500);
  assert.equal(await p.locator('.cards button').first().isVisible(), true);
});
await visit('a city half a world away is found, and shown the way', phone, async (p) => {
  await type(p, 'new york');
  await p.waitForTimeout(2500);
  assert.match(
    await p.locator('.found button').first().innerText(),
    /^New York\s+United States\s+No eclipse/,
  );
  await p.locator('.found button').first().tap();
  await answered(p);
  assert.match(await p.locator('.main').innerText(), /^Take me to /);
});
await visit(
  'near the ring: the first card is a town on the map, a beach keeps the town it was chosen from',
  { ...phone, timezoneId: 'Africa/Abidjan' },
  async (p) => {
    assert.match(await p.locator('.date').innerText(), /6 Feb 2027/);
    assert.match(await p.locator('.cards button').first().innerText(), /Ghana|Côte d/);
    await type(p, 'abidjan');
    await p.keyboard.press('Enter');
    await p.waitForSelector('.cards button svg');
    await p.locator('.cards button').first().tap();
    await answered(p);
    assert.match(await p.locator('.top').innerText(), /Abidjan/);
  },
);
await visit(
  'a line that hiccups: the towns and the map come after all',
  { ...phone, serviceWorkers: 'block' },
  async (p) => {
    const lost = new Set<string>();
    await p.route(/assets\/(places|maplibre-gl-)/, (r) => {
      const url = r.request().url();
      return lost.has(url) ? r.continue() : (lost.add(url), r.abort('connectionreset'));
    });
    await p.reload();
    await p.waitForSelector('.cards button');
    await p.waitForSelector('.map[data-ready]');
    assert.ok(lost.size >= 3);
    assert.equal(
      await p.locator('.maplibregl-canvas').evaluate((e) => getComputedStyle(e).position),
      'absolute',
    );
  },
);
await visit(
  'a slow line: best seats and map without the long list of towns, a search and a spot wait for it',
  { ...phone, serviceWorkers: 'block' },
  async (p) => {
    let [asked, go] = [0, () => {}];
    const line = new Promise<void>((ok) => (go = ok));
    await p.route(/assets\/places-/, async (r) => (asked++, await line, r.continue()));
    await p.reload();
    const card = p.locator('.cards button').first();
    const seat = await card.innerText();
    await p.waitForSelector('.map[data-ready]');
    await p.locator('form input').tap();
    await p.keyboard.type('malaga');
    await p.waitForTimeout(2000);
    // What the server finds has no town in it: shown now, it would be the first of the list for a moment.
    assert.equal(await p.locator('.note').innerText(), 'Looking…');
    assert.equal(await p.locator('.found').count(), 0);
    await p.locator('form button').tap();
    await card.tap();
    await p.locator('.cards button svg').first().waitFor();
    await p.locator('.cards button').first().tap();
    assert.equal(await p.locator('.sheet h1').innerText(), 'Looking…');
    await p.locator('.leave').tap();
    assert.equal(asked, 1);
    go();
    await p.locator('.cards button').first().tap();
    await answered(p);
    await p.locator('.leave').tap();
    await p.locator('.back').tap();
    await p.waitForTimeout(1500);
    assert.equal(await card.innerText(), seat);
    await type(p, 'zahara');
    assert.match(await p.locator('.found button').first().innerText(), /^Zahara/);
  },
);
await visit(
  'a shared spot: the photo waits until the answer has what it needs',
  { ...phone, serviceWorkers: 'block' },
  async (p) => {
    let [open, early, photos] = [0, 0, 0];
    const ours = (url: string) => /\/(around|hills)\//.test(url);
    p.on('request', (r) => {
      if (ours(r.url())) open++;
      if (!r.url().includes('ign.es')) return;
      photos++;
      if (open) early++;
    });
    p.on('requestfinished', (r) => ours(r.url()) && open--);
    await p.reload();
    await answered(p);
    await p.waitForTimeout(1000);
    assert.ok(photos > 0);
    assert.equal(early, 0);
  },
  '#2027-08-02/36.7213,-4.4214',
);
await visit('a map that lost its line gets the rest of itself later', phone, async (p) => {
  const tiles: string[] = [];
  p.on('response', (r) => r.ok() && /openfreemap.*\.pbf/.test(r.url()) && tiles.push(r.url()));
  await p.touchscreen.tap(200, 450);
  await p.waitForTimeout(2500);
  await p.context().setOffline(true);
  // Closer still, where nothing has been fetched yet.
  await p.touchscreen.tap(200, 450);
  await p.waitForTimeout(3000);
  const before = tiles.length;
  await p.context().setOffline(false);
  await p.waitForTimeout(3000);
  assert.ok(tiles.length > before);
});
await visit('no line, then a line again: the answer comes by itself', phone, async (p) => {
  await type(p, 'ronda');
  await p.locator('.found button').first().tap();
  await p.waitForSelector('.cards button svg');
  await p.context().setOffline(true);
  await p.locator('.cards button').first().tap();
  await answered(p);
  assert.match(await p.locator('.sheet h1').innerText(), /offline/);
  await p.context().setOffline(false);
  await p.waitForFunction(() => /You’ll see it/.test(document.querySelector('.sheet h1')?.textContent ?? ''));
});
await visit(
  'inside the iPhone app: the star keeps the spot, the map leads back to it, links are for anybody',
  phone,
  async (p) => {
    // What the app answers with, as far as the pages can tell.
    await p.addInitScript(() => {
      const said: { do: string; date: string; lat: number; lon: number }[] = [];
      const postMessage = async (what: (typeof said)[number]) => {
        said.push(what);
        if (what.do !== 'mine') return;
        window.mine = { [what.date]: { lat: what.lat, lon: what.lon } };
        dispatchEvent(new Event('mine'));
      };
      Object.assign(window, { said, webkit: { messageHandlers: { app: { postMessage } } } });
      Object.assign(navigator, {
        share: async (what: object) => said.push({ do: 'share', ...what } as never),
      });
    });
    const said = () => p.evaluate(() => (window as unknown as { said: Record<string, unknown>[] }).said);
    await p.goto(`${home}#2027-08-02/36.71950,-4.40720/Playa%20de%20La%20Malagueta`);
    await p.reload();
    await answered(p);
    const star = p.getByRole('button', { name: 'My spot' });
    assert.equal(await star.getAttribute('aria-pressed'), 'false');
    await star.tap();
    await p.waitForSelector('.share[aria-pressed="true"]');
    const [kept] = await said();
    assert.deepEqual(
      [kept.do, kept.date, kept.zone, kept.says, kept.whole],
      ['mine', '2027-08-02', 'Europe/Madrid', 'You’ll see it.', true],
    );
    assert.match(`${kept.place}`, /^Playa de La Malagueta, Málaga, /);
    await p.getByRole('button', { name: 'Share' }).tap();
    assert.match(`${(await said()).at(-1)!.url}`, /^https:\/\/eclipsespot\.com\/#2027-08-02\/36\.7/);
    await p.locator('.leave').tap();
    await p.locator('.back').tap();
    await p.locator('.how', { hasText: 'My spot' }).tap();
    assert.deepEqual((await said()).at(-1), { do: 'open', date: '2027-08-02' });
    assert.equal(await p.locator('.tongues').count(), 0);
  },
);
const april = new Date('2027-04-10T10:00:00Z');
const malaga = { latitude: 36.72, longitude: -4.41 };
await visit(
  'the sky behind the phone: the camera, one tap on the Sun, and all off again',
  { ...phone, timezoneId: 'Europe/Madrid', geolocation: malaga, permissions: ['geolocation'] },
  async (p) => {
    // A phone that looks straight at the Sun, with a compass ten degrees off.
    const sun = sunAt(malaga.latitude, malaga.longitude, +april);
    const held = { alpha: 370 - sun.azimuth, beta: 90 + sun.altitude, gamma: 0 };
    await p.clock.setFixedTime(april);
    await p.addInitScript((held) => {
      const asked: string[] = [];
      Object.assign(window, { asked });
      const canvas = document.createElement('canvas');
      delete (DeviceOrientationEvent as { requestPermission?: unknown }).requestPermission;
      setInterval(() => {
        const e = Object.assign(new Event('deviceorientationabsolute'), held, { absolute: true });
        dispatchEvent(e);
        // A camera never holds still.
        canvas.getContext('2d')!.fillRect(0, 0, 9, 9);
      }, 20);
      const getUserMedia = async () => {
        asked.push('camera');
        return canvas.captureStream(20);
      };
      const { stop } = MediaStreamTrack.prototype;
      MediaStreamTrack.prototype.stop = function () {
        asked.push('off');
        stop.call(this);
      };
      Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia } });
    }, held);
    await p.reload();
    await answered(p);
    const asked = () => p.evaluate(() => (window as unknown as { asked: string[] }).asked);
    assert.deepEqual(await asked(), []);
    await p.getByRole('button', { name: 'See it in the sky' }).tap();
    await p.waitForSelector('.look video:not([hidden])');
    await p.locator('.look', { hasText: 'Is the real Sun on the screen?' }).waitFor();
    assert.match(await p.locator('.look').innerText(), /Don’t look at the Sun/);
    // The street is not the Sun.
    await p.touchscreen.tap(195, 640);
    await p.locator('.look', { hasText: 'That isn’t the Sun.' }).waitFor();
    await p.touchscreen.tap(195, 422);
    await p.waitForFunction(() => document.querySelectorAll('.look .said p').length === 1);
    assert.deepEqual(await asked(), ['camera']);
    await p.locator('.look .close').tap();
    await p.waitForSelector('.look', { state: 'detached' });
    await p.waitForFunction(() => `${(window as unknown as { asked: string[] }).asked}` === 'camera,off');
    // Safari gives a button nothing for a tap: there the place itself has the focus again.
    await until(p, safari ? /^main\.spot/ : /See it in the sky/);
  },
  '#2027-08-02/36.71950,-4.40720/Playa%20de%20La%20Malagueta',
);
await browser.close();
process.exit(failed ? 1 : 0);
