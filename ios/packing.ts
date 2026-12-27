// What the app takes from the site: its pages, the Sun's crown, and all its words.
import { execFileSync } from 'node:child_process';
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

/** Its pages, without what only browsers and search engines want. */
export function site(folder: string) {
  execFileSync(
    'node_modules/.bin/vite',
    ['build', '--outDir', folder, '--emptyOutDir', '--logLevel', 'warn'],
    { cwd: new URL('..', import.meta.url).pathname, stdio: 'inherit' },
  );
  const names = ['share*.jpg', 'sw.js', '*.webmanifest', '*.txt', 'icon*'];
  const some = names.flatMap((name) => ['-o', '-name', name]).slice(1);
  execFileSync('find', [folder, '(', ...some, ')', '-delete']);
}

/** The Sun's pale crown, for the app's own drawings. */
export function crown() {
  const { size, data } = streamers(90);
  return sharp(data, { raw: { width: size, height: size, channels: 4 } })
    .png()
    .toBuffer();
}

/** The phones' name of a language, its words, and those of the app itself. Latin America has its own word for the glasses. */
export const PACKS: [string, Lang, Code][] = [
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
export const own = (said: string, l: Lang) => {
  const theirs = /lentes|anteojos/.exec(l.wear.on)?.[0];
  if (!theirs) return said;
  return said
    .replace('gafas', theirs)
    .replace('Gafas', `${theirs[0].toUpperCase()}${theirs.slice(1)}`)
    .replace('puestas', 'puestos');
};
export const words = (l: Lang, code: Code): Record<string, string> => {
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
    stay,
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
    stay: own(stay, l),
    'before %@': `${l.before[1]}%@${l.before[2]}`,
    pick: l.intro.steps(false)[0],
    mine: l.mine,
    way: l.way,
    close: l.close,
    'wear.always': l.wear.always,
    'wear.on': l.wear.on,
    'wear.off': l.wear.off,
    over: l.past.over,
    'keep.total': l.keep.total,
    'keep.ring': l.keep.ring,
    'keep.none': l.keep.none,
    'keep.edge': l.keep.edge,
  };
};
