// Puts the site and its words into the iPhone app: node ios/pack.ts, before every build in Xcode.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { streamers } from '../src/corona.ts';
import { APP } from '../src/lang/app.ts';
import { ar } from '../src/lang/ar.ts';
import { de } from '../src/lang/de.ts';
import { en, type Lang } from '../src/lang/en.ts';
import { es, spanish } from '../src/lang/es.ts';
import { fr } from '../src/lang/fr.ts';
import { it } from '../src/lang/it.ts';
import type { Code } from '../src/lang/list.ts';
import { pt } from '../src/lang/pt.ts';

const here = new URL('./', import.meta.url).pathname;
execFileSync(
  'node_modules/.bin/vite',
  ['build', '--outDir', `${here}site`, '--emptyOutDir', '--logLevel', 'warn'],
  {
    cwd: `${here}..`,
    stdio: 'inherit',
  },
);
// For browsers and search engines only.
execFileSync('find', [
  `${here}site`,
  ...'( -name share*.jpg -o -name sw.js -o -name *.webmanifest -o -name *.txt -o -name icon* ) -delete'.split(
    ' ',
  ),
]);

// The Sun's pale crown, for the app's own drawings.
const { size, data } = streamers(90);
await sharp(data, { raw: { width: size, height: size, channels: 4 } })
  .png()
  .toFile(`${here}Shared/crown.png`);

/** Apple's name of a language, its words, and those of the app itself. Latin America has its own word for the glasses. */
const PACKS: [string, Lang, Code][] = [
  ['en', en, 'en'],
  ['es', es, 'es'],
  ['es-419', spanish('lentes', 'o'), 'es'],
  ['es-AR', spanish('anteojos', 'o'), 'es'],
  ['pt-BR', pt, 'pt'],
  ['fr', fr, 'fr'],
  ['de', de, 'de'],
  ['it', it, 'it'],
  ['ar', ar, 'ar'],
];
/** The same short order with that country's word for them. */
const own = (said: string, l: Lang) => {
  const theirs = /lentes|anteojos/.exec(l.wear.on)?.[0];
  if (!theirs) return said;
  return said
    .replace('gafas', theirs)
    .replace('Gafas', `${theirs[0].toUpperCase()}${theirs.slice(1)}`)
    .replace('puestas', 'puestos');
};
const words = (l: Lang, code: Code): Record<string, string> => {
  const {
    dark,
    ring,
    soon,
    soonRing,
    soonMost,
    away,
    where: _,
    wake: __,
    see: ___,
    off,
    on,
    ...plain
  } = APP[code];
  return {
    ...plain,
    // With something in it, SwiftUI looks for it under this name.
    'dark %@': dark,
    'ring %@': ring,
    'soon.dark %@': soon,
    'soon.ring %@': soonRing,
    'soon.most %@': soonMost,
    'away %@': away,
    'off!': own(off, l),
    'on!': own(on, l),
    'before %@': `${l.before[1]}%@${l.before[2]}`,
    pick: l.intro.steps(false)[0],
    mine: l.mine,
    way: l.way,
    close: l.close,
    'wear.always': l.wear.always,
    'wear.on': l.wear.on,
    'wear.off': l.wear.off,
    'keep.total': l.keep.total,
    'keep.ring': l.keep.ring,
    'keep.none': l.keep.none,
    'keep.edge': l.keep.edge,
  };
};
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
  catalog((_, code) => ({
    NSLocationWhenInUseUsageDescription: APP[code].where,
    NSAlarmKitUsageDescription: APP[code].wake,
    NSCameraUsageDescription: APP[code].see,
  })),
);
