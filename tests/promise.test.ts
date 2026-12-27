import { readFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { ECLIPSES, localEclipse } from '../src/eclipse';
import type { Answer } from '../src/judge';
import { LANGS, speak } from '../src/lang';
import { say, wear } from '../src/words';

const of = (date: string) => ECLIPSES.find((e) => e.date === date)!;
const read = (file: string) => JSON.parse(readFileSync(`tests/${file}`, 'utf8'));

type Town = { name: string; lat: number; lon: number; events: Record<string, [string]> };
/** Where the Paris Observatory, which knows the Moon's valleys, says when it is dark: the day, the town, from, to. */
const towns = [
  ...Object.entries<Town[]>(read('imcce.json')).flatMap(([date, all]) =>
    all.filter((t) => t.events.U1).map((t) => ({ date, ...t, U1: t.events.U1[0], U4: t.events.U4[0] })),
  ),
  ...(read('imcce-more.json') as (Omit<Town, 'events'> & { U1: string; U4: string })[]).map((t) => ({
    date: '2027-08-02',
    ...t,
  })),
];
describe('the glasses', () => {
  it.each(towns)('are on again in $name on $date five seconds before the Sun is back', (t) => {
    const local = localEclipse(of(t.date), t.lat, t.lon);
    const [from, to] = [t.U1, t.U4].map((s) => Date.parse(`${s}Z`));
    for (let when = from - 30e3; when < to + 30e3; when += 250)
      if (when <= from || when >= to - 5000) expect(wear(local, when)!.off).toBe(false);
  });
});

describe('where only the hills are known', () => {
  afterAll(() => speak('en'));
  const seville = localEclipse(of('2028-01-26'), 37.3891, -5.9845);
  const free: Answer = { sight: 'clear', thing: null, hill: null, open: true, blind: false, on: 'ground' };
  it.each(LANGS)('nobody is promised the ring: $code', async ({ code }) => {
    await speak(code);
    const { big, line } = say(seville, of('2028-01-26'), free, 'hills', 'Europe/Madrid', 70, 18, null);
    expect(`${big} ${line}`).not.toMatch(
      /you’ll see|verás|siehst du|vedrai|si vede|dá para ver|você verá|verrez|voyez|سترى/i,
    );
  });
});
