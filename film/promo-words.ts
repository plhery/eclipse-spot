// Every word of the film for elsewhere. Another language: one more of these, and node film/render.mjs "promo.html?lang=…".
import type { Code } from '../src/lang/list';

/** Where people are sent at the end. */
export const ADDRESS = 'eclipsespot.com';

type Words = {
  check: string;
  /** What comes after it, one for each place of the cut, and the street. */
  what: [string, string, string, string, string];
  /** What the phone in the street says of the day. */
  day: string;
  /** The last one, in the black Sun. */
  line: [string, string, string];
};
export const WORDS: Partial<Record<Code, Words>> & { en: Words } = {
  en: {
    check: 'Check your',
    what: ['spot.', 'beach.', 'mountain.', 'rooftop.', 'street.'],
    day: '2 August 2027',
    line: ['Find your', 'best eclipse', 'spot'],
  },
};
