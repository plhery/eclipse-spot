// Every word of the film for elsewhere. Another language: one more of these, and node film/render.mjs "promo.html?lang=…".
import type { Code } from '../src/lang/list';

/** Where people are sent at the end. */
export const ADDRESS = 'eclipsespot.com';

type Words = {
  date: string;
  wrong: string;
  right: string;
  check: string;
  /** The quick ones: a beach, a roof, an old town. */
  stops: [string, string, string];
  /** The last one stands on its own, and its letter o is the Sun. */
  line: string[];
};
export const WORDS: Partial<Record<Code, Words>> & { en: Words } = {
  en: {
    date: 'Solar eclipse, 2 August 2027',
    wrong: 'Wrong spot.',
    right: 'Right spot.',
    check: 'Check your spot.',
    stops: ['Beach.', 'Rooftop.', 'Old town.'],
    line: ['Find your', 'best eclipse', 'spot'],
  },
};
