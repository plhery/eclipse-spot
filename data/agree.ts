// Writes what the app's own sums have to agree on with the site's: node data/agree.ts
// Places in and around every path, with what src/eclipse.ts says about them.
import { writeFileSync } from 'node:fs';
import { axisAt, ECLIPSES, localEclipse, skyAt, spanOf } from '../src/eclipse.ts';
import { turn } from '../src/geo.ts';

const OUT = new URL('../ios/EclipseTimes/Tests/EclipseTimesTests/same.json', import.meta.url);
/** Where along the path, and how far beside it, north and east: on it, at its edge, far out, at sunrise and sunset, at night. */
const PLACES = [
  [0.08, 0, 0],
  [0.25, 0.6, 0],
  [0.42, -1.1, 0],
  [0.58, 4, 0],
  [0.75, -9, 0],
  [0.92, 30, 0],
  [0, 0, -5],
  [1, 0, 6],
  [0.5, 0, 180],
];
/** Where the Sun sets in the middle of it: Ibadan and Barcelona. */
const EVENINGS: Record<string, number[]> = { '2027-02-06': [7.3775, 3.947], '2028-01-26': [41.3874, 2.1686] };

// Plus zero, or a file and a sum differ on -0.
const to = (n: number, digits: number) => +n.toFixed(digits) + 0;
export const rows = ECLIPSES.flatMap((e) => {
  const [from, till] = spanOf(e);
  const line = Array.from({ length: 200 }, (_, i) => axisAt(e, from + ((till - from) * i) / 199)).filter(
    (p) => p !== null,
  );
  const places = PLACES.map(([along, north, east]) => {
    const p = line[Math.round((line.length - 1) * along)];
    return [to(Math.max(-89, Math.min(89, p.lat + north)), 4), to(turn(p.lon + east), 4)];
  });
  if (EVENINGS[e.date]) places.push(EVENINGS[e.date]);
  return places.map(([lat, lon]) => {
    const l = localEclipse(e, lat, lon);
    const early = skyAt(e, lat, lon, l.first + 600e3);
    return {
      date: e.date,
      lat,
      lon,
      kind: l.kind,
      edge: l.edge,
      cover: to(l.cover, 6),
      dark: to(l.dark, 3),
      times: [l.first, l.start, l.max, l.end, l.last].map((t) => to(t / 1000, 3)),
      sun: [to(l.altitude, 4), to(l.azimuth, 4)],
      /** Ten minutes after the first bite. */
      early: [early.x, early.y, early.moon, early.cover, early.altitude, early.azimuth].map((n) => to(n, 5)),
    };
  });
});
if (import.meta.main) {
  writeFileSync(OUT, `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
  const count = (kind: string) => rows.filter((r) => r.kind === kind).length;
  console.log(
    rows.length,
    'places:',
    ['total', 'ring', 'partial', 'none'].map((k) => `${k} ${count(k)}`).join(', '),
  );
}
