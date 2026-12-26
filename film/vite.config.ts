// The site's own code for the films, but with more of the town around the camera: it flies further than anyone walks.
import { resolve } from 'node:path';
import type { Plugin, UserConfig } from 'vite';
import site from '../vite.config.ts';

const MORE = [
  ['src/around.ts', 'const HELD = 3;', 'const HELD = 5;'],
  // Drawn like the rest of the film, and no other credit to show.
  ['src/floor.ts', '!photographed(here.lat, here.lon)', 'true'],
  ['src/view.ts', 'd < 620', 'd < 1400'],
  // Up in the air there is little but ground to see: look at it more closely.
  [
    'src/view.ts',
    'step = Math.max(0.4, d * 0.011);',
    'step = eye > 100 ? Math.max(0.3, d * 0.004) : Math.max(0.4, d * 0.011);',
  ],
  ['src/view.ts', 'import { EYE,', "import { crag, height } from '../film/crag';\nimport { EYE,"],
  [
    'src/view.ts',
    'const z = a.land(X, Y);\n      const haze',
    'const z = height(a, X, Y);\n      const haze',
  ],
  [
    'src/view.ts',
    'ink(lit[UNDER[a.use[k]]], 0.95',
    'ink(crag(a, X, Y, s, n, d, lit[UNDER[a.use[k]]], night), 0.95',
  ],
];
const further: Plugin = {
  name: 'further',
  enforce: 'pre',
  transform(code, id) {
    const all = MORE.filter(([file]) => id.split('?')[0].endsWith(`/${file}`));
    for (const [file, from, to] of all) {
      if (!code.includes(from)) throw new Error(`${file} no longer says ${from}`);
      code = code.replace(from, to);
    }
    return all.length ? code : null;
  },
};
export default {
  ...(site as UserConfig),
  root: resolve(import.meta.dirname, '..'),
  cacheDir: 'node_modules/.vite-film',
  plugins: [further, ...((site as UserConfig).plugins ?? [])],
} satisfies UserConfig;
