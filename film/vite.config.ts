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
  // A camera that says where it looks may look away from the Sun.
  [
    'src/view.ts',
    'const room = lens?.hold ? 0 :',
    'const room = lens?.hold ? 0 : lens?.turn !== undefined ? 999 :',
  ],
  // It grows and shrinks at every picture: one soft crown is enough for all large ones.
  ['src/corona.ts', 'const canvas = crown(r * sharp);', 'const canvas = crown(Math.min(r * sharp, 170));'],
  // Close by, a thin bright rim and long soft light instead of a thick band.
  [
    'src/corona.ts',
    'const light = Math.exp(-out * 5.2) + 0.72 * Math.exp((-out * 1.4) / (ray * 1.25));',
    `const near = clamp((r - 80) / 90, 0, 1);
      const light = mix(1, 0.75, near) * Math.exp(-out * mix(5.2, 15, near)) +
        mix(0.72, 0.66, near) * Math.exp((-out * mix(1.4, 2.1, near)) / (ray * 1.25));`,
  ],
  [
    'src/corona.ts',
    'clamp(out / 1.7, 0, 1)',
    'clamp(out / mix(1.7, 0.45, clamp((r - 80) / 90, 0, 1)), 0, 1)',
  ],
  // Its light plays while the picture stands still.
  [
    'src/corona.ts',
    'c.drawImage(canvas, x - half, y - half, half * 2, half * 2);',
    'c.translate(x, y); c.rotate(Number(document.body.dataset.crown ?? 0)); c.drawImage(canvas, -half, -half, half * 2, half * 2); c.rotate(-Number(document.body.dataset.crown ?? 0)); c.translate(-x, -y);',
  ],
  // The first light on a Sun as wide as the picture: a jewel on a ring, not a searchlight.
  [
    'src/corona.ts',
    'const far = r * (1.2 + 2.6 * much);',
    'const q = Math.min(r, 50);\n  const far = q * (1.2 + 2.6 * much);',
  ],
  ['src/corona.ts', 'shine(r * 0.62 * much', 'shine(q * 0.62 * much'],
  ['src/corona.ts', 'r * 0.07 * much', 'q * 0.07 * much'],
  // Its rays stay out of the black, where the words are.
  [
    'src/corona.ts',
    'c.moveTo(-l, 0);\n    c.quadraticCurveTo(0, -thin, l, 0);\n    c.quadraticCurveTo(0, thin, -l, 0);',
    `const out = Math.cos(turn + 0.2 - Math.atan2(py - y, px - x));
    const [ahead, behind] = [out, -out].map((o) => l * (r < 80 ? 1 : mix(0.13, 1, clamp(0.5 + 1.2 * o, 0, 1))));
    c.moveTo(-behind, 0);
    c.quadraticCurveTo(0, -thin, ahead, 0);
    c.quadraticCurveTo(0, thin, -behind, 0);`,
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
