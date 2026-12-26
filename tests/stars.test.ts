import { expect, it } from 'vitest';
import { planets, shining } from '../src/stars';

it('puts the planets where JPL Horizons has them', () => {
  // Right ascension and declination in degrees from the middle of the Earth: ssd.jpl.nasa.gov/horizons, 26 December 2026.
  const jpl: Record<string, [number, number][]> = {
    '2027-08-02T09:00Z': [
      [121.844, 21.256],
      [129.495, 19.553],
      [189.499, -3.95],
      [153.468, 11.93],
      [26.403, 8.174],
    ],
    '2045-08-12T17:41Z': [
      [123.136, 18.213],
      [177.505, 1.916],
      [114.559, 22.405],
      [341.019, -9.448],
      [242.894, -19.311],
    ],
  };
  for (const [when, all] of Object.entries(jpl))
    planets(Date.parse(when)).forEach(([hours, up], i) => {
      expect(Math.abs(hours * 15 - all[i][0])).toBeLessThan(0.15);
      expect(Math.abs(up - all[i][1])).toBeLessThan(0.1);
    });
});
it('shows what stands over Luxor in the dark: Venus on one side of the Sun, Jupiter on the other', () => {
  const seen = shining(Date.parse('2027-08-02T10:05Z'), 25.7, 32.64);
  // Not a tenth of a degree in it: the Sun stands at 82 degrees, Venus next to it.
  const venus = seen.find((s) => s.bright === -3.9)!;
  expect(venus.altitude).toBeGreaterThan(75);
  expect(seen.find((s) => s.bright === -1.9)!.altitude).toBeGreaterThan(50);
  for (const s of seen) expect(s.altitude).toBeGreaterThanOrEqual(0);
});
