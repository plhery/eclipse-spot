// Takes the pictures of a film one by one, however long each takes, and hands them to ffmpeg.
//   node film/render.mjs intro.html?story=total 360x450@2 out.mkv [from] [to] [step]
// Needs `npx vite --port 4190` beside it. With a .png as output: one sheet of small pictures instead, every `step` seconds.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import sharp from 'sharp';

const [page, size, out, from = '0', to = '999', step = '0.5'] = process.argv.slice(2);
const [, w, h, dpr = 1] = /(\d+)x(\d+)(?:@([\d.]+))?/.exec(size);
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--force-color-profile=srgb'],
});
const tab = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
tab.on('pageerror', (e) => console.error('page:', e.message));
tab.on('console', (m) => ['log', 'error'].includes(m.type()) && console.log('page:', m.text()));
await tab.goto(`${process.env.FILM ?? 'http://localhost:4190'}/film/${page}`);
await tab.waitForFunction(() => window.frames > 1 || window.broken, null, { timeout: 180000 });
if (await tab.evaluate(() => window.broken)) process.exit(1);
const FPS = 30;
const all = Math.min(await tab.evaluate(() => Math.round(film.seconds * 30)), Math.round(+to * FPS));
const first = Math.round(+from * FPS);
const one = async (t) => {
  await tab.evaluate((t) => film.frame(t), t);
  return tab.screenshot({ type: 'png' });
};
/** Half of the time between two pictures the eye is open: what moves fast is blurred along its way. */
const shoot = async (i) => {
  const many = process.env.SHARP ? 1 : await tab.evaluate((t) => film.many?.(t) ?? 1, i / FPS);
  if (many === 1) return one(i / FPS);
  const open = await tab.evaluate(() => film.open ?? 0.55);
  let sum;
  let info;
  for (let k = 0; k < many; k++) {
    const shot = await sharp(await one((i + (open * k) / many) / FPS))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    ({ info } = shot);
    sum ??= new Uint16Array(shot.data.length);
    for (let n = 0; n < sum.length; n++) sum[n] += shot.data[n];
  }
  const mean = Buffer.alloc(sum.length);
  for (let n = 0; n < sum.length; n++) mean[n] = (sum[n] / many + 0.5) | 0;
  return sharp(mean, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .png({ compressionLevel: 1 })
    .toBuffer();
};
const t0 = Date.now();
if (out.endsWith('.png')) {
  const width = +(process.env.WIDE ?? 200);
  const shots = [];
  for (let i = first; i < all; i += Math.max(1, Math.round(+step * FPS))) {
    const tag = Buffer.from(
      `<svg width="60" height="20"><rect width="60" height="20" fill="#000a"/><text x="4" y="15" font-size="14" font-family="Arial" fill="#fff">${(i / FPS).toFixed(2)}</text></svg>`,
    );
    shots.push(
      await sharp(
        await sharp(await shoot(i))
          .resize(width)
          .toBuffer(),
      )
        .composite([{ input: tag, left: 0, top: 0 }])
        .png()
        .toBuffer(),
    );
  }
  const height = (await sharp(shots[0]).metadata()).height;
  const cols = +(process.env.COLS ?? Math.floor(1960 / (width + 4)));
  await sharp({
    create: {
      width: cols * (width + 4),
      height: Math.ceil(shots.length / cols) * (height + 4),
      channels: 3,
      background: '#fff',
    },
  })
    .composite(
      shots.map((input, i) => ({
        input,
        left: (i % cols) * (width + 4),
        top: Math.floor(i / cols) * (height + 4),
      })),
    )
    .png()
    .toFile(out);
} else {
  const ff = spawn(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-c:v',
      'png',
      '-framerate',
      String(FPS),
      '-i',
      '-',
      '-c:v',
      'libx264rgb',
      '-preset',
      'veryfast',
      '-qp',
      '4',
      out,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  for (let i = first; i < all; i++) {
    if (!ff.stdin.write(await shoot(i))) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 60 === 0) console.log(`${i}/${all} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
}
console.log(`${out} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
await browser.close();
