// Every word of the film for elsewhere. Another language: one more of these, and node film/render.mjs "promo.html?lang=…".
import type { Code } from '../src/lang/list';

/** Where people are sent at the end. */
export const ADDRESS = 'eclipsespot.com';

type Words = {
  date: string;
  wrong: string;
  right: string;
  check: string;
  line: string;
  glasses: string;
};
export const WORDS: Partial<Record<Code, Words>> & { en: Words } = {
  en: {
    date: 'Solar eclipse, 2 August 2027',
    wrong: 'Wrong spot.',
    right: 'Right spot.',
    check: 'Check your spot.',
    line: 'Find your best eclipse spot',
    glasses: 'Eclipse glasses on, except while it’s fully dark.',
  },
};
