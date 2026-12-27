// Puts the site and its words into the iPhone app: node ios/pack.ts, before every build in Xcode.
import { writeFileSync } from 'node:fs';
import { crown, logo } from '../data/logo.ts';
import { APP } from '../src/lang/app.ts';
import type { Lang } from '../src/lang/en.ts';
import type { Code } from '../src/lang/list.ts';
import { own, PACKS, site, words } from './packing.ts';

const here = new URL('./', import.meta.url).pathname;
site(`${here}site`);
writeFileSync(`${here}Shared/crown.png`, await crown());
writeFileSync(`${here}EclipseSpot/Assets.xcassets/AppIcon.appiconset/icon.png`, await logo(1024));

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
