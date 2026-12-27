// Puts the site and its words into the iPhone app: node ios/pack.ts, before every build in Xcode.
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { APP } from '../src/lang/app.ts';
import type { Lang } from '../src/lang/en.ts';
import type { Code } from '../src/lang/list.ts';
import { crown, own, PACKS, site, words } from './packing.ts';

const here = new URL('./', import.meta.url).pathname;
site(`${here}site`);
const corona = await crown();
writeFileSync(`${here}Shared/crown.png`, corona);

// The app's own sign: the dark Sun as the head of a pin.
const wide = 2500;
await sharp(
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
    <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1D1747"/><stop offset=".6" stop-color="#49306F"/><stop offset="1" stop-color="#F0935A"/>
    </linearGradient>
    <path fill="url(#dusk)" d="M0 0h1024v1024H0z"/>
    <image href="data:image/png;base64,${corona.toString('base64')}" x="${512 - wide / 2}" y="${430 - wide / 2}" width="${wide}" height="${wide}"/>
    <path d="M293 573A262 262 0 1 1 731 573L512 910Z" fill="#FFF9EE" stroke="#FFF9EE" stroke-width="20" stroke-linejoin="round"/>
    <circle cx="512" cy="430" r="226" fill="#120D2B"/>
  </svg>`),
)
  .flatten({ background: '#1D1747' })
  .png({ palette: false })
  .toFile(`${here}EclipseSpot/Assets.xcassets/AppIcon.appiconset/icon.png`);

const catalog = (pick: (l: Lang, code: Code) => Record<string, string>) => {
  const all = PACKS.map(([tag, l, code]) => [tag, pick(l, code)] as const);
  const strings = Object.fromEntries(
    Object.keys(all[0][1])
      .sort()
      .map((key) => [
        key,
        {
          extractionState: 'manual',
          localizations: Object.fromEntries(
            all.map(([tag, said]) => [tag, { stringUnit: { state: 'translated', value: said[key] } }]),
          ),
        },
      ]),
  );
  return `${JSON.stringify({ sourceLanguage: 'en', strings, version: '1.0' }, null, 1)}\n`;
};
writeFileSync(`${here}Shared/Localizable.xcstrings`, catalog(words));
writeFileSync(
  `${here}EclipseSpot/InfoPlist.xcstrings`,
  catalog((l, code) => ({
    NSLocationWhenInUseUsageDescription: APP[code].where,
    NSAlarmKitUsageDescription: own(APP[code].wake, l),
    NSCameraUsageDescription: APP[code].see,
  })),
);
