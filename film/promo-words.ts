// Every word of the film for elsewhere. Another language: one more of these, and node film/render.mjs "promo.html?lang=…".
import type { Code } from '../src/lang/list';

/** Where people are sent at the end. */
export const ADDRESS = 'eclipsespot.com';

type Words = {
  date: string;
  out: string;
  where: string;
  dark: string;
  wrong: string;
  right: string;
  line: string;
  glasses: string;
  credit: string;
};
export const WORDS: Partial<Record<Code, Words>> & { en: Words } = {
  en: {
    date: '2 August 2027',
    out: 'The Sun goes out.',
    where: 'Where will you stand?',
    dark: 'of darkness',
    wrong: 'Wrong spot.',
    right: 'Right spot.',
    line: 'Find your best eclipse spot',
    glasses: 'Eclipse glasses on until it’s fully dark.',
    credit:
      'Map © OpenStreetMap contributors, Overture Maps, OpenMapTiles. Trees: Meta, WRI. Hills: Terrain Tiles.',
  },
};
