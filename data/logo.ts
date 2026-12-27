// The sign of the site and of the iPhone app, the dark Sun as the head of a pin: node data/logo.ts
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { streamers } from '../src/corona.ts';

const draw = (glow: string, corners = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1D1747"/><stop offset=".6" stop-color="#49306F"/><stop offset="1" stop-color="#F0935A"/>
  </linearGradient>
  <rect width="1024" height="1024"${corners} fill="url(#dusk)"/>
  ${glow}
  <path d="M293 573A262 262 0 1 1 731 573L512 910Z" fill="#FFF9EE" stroke="#FFF9EE" stroke-width="20" stroke-linejoin="round"/>
  <circle cx="512" cy="430" r="226" fill="#120D2B"/>
</svg>
`;

/** The Sun's pale crown, for drawings elsewhere. */
export function crown() {
  const { size, data } = streamers(90);
  return sharp(data, { raw: { width: size, height: size, channels: 4 } })
    .png()
    .toBuffer();
}

/** As a picture, without round corners: phones cut them themselves. */
export async function logo(size: number) {
  const wide = 2500;
  const glow = `<image href="data:image/png;base64,${(await crown()).toString('base64')}" x="${512 - wide / 2}" y="${430 - wide / 2}" width="${wide}" height="${wide}"/>`;
  const whole = await sharp(Buffer.from(draw(glow)), { density: 72 })
    .resize(1024)
    .toBuffer();
  return sharp(whole).resize(size).flatten({ background: '#1D1747' }).png({ palette: false }).toBuffer();
}

if (import.meta.main) {
  const out = (name: string) => new URL(`../public/${name}`, import.meta.url).pathname;
  // Small enough for a tab: the crown without its streamers.
  const glow = `<radialGradient id="crown" gradientUnits="userSpaceOnUse" cx="512" cy="430" r="680">
    <stop offset=".35" stop-color="#FFF7E6" stop-opacity=".95"/><stop offset=".45" stop-color="#FFEFD2" stop-opacity=".55"/>
    <stop offset=".62" stop-color="#FFE4C0" stop-opacity=".18"/><stop offset="1" stop-color="#FFE0B8" stop-opacity="0"/>
  </radialGradient>
  <rect width="1024" height="1024" rx="230" fill="url(#crown)"/>`;
  writeFileSync(out('logo.svg'), draw(glow, ' rx="230"'));
  for (const size of [180, 512]) writeFileSync(out(`logo-${size}.png`), await logo(size));
  writeFileSync(
    out('logo-48.png'),
    await sharp(out('logo.svg'), { density: 72 }).resize(48).png().toBuffer(),
  );
}
