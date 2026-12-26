// Looks around a town for the best picture: the Sun in sight, houses and trees below it, mountains behind them.
import { HOUSE, TREE } from '../src/around';
import { judge, look } from '../src/judge';
import { eclipseOf, Place } from './kit';

type Found = {
  lat: number;
  lon: number;
  score: number;
  walls: number;
  leaves: number;
  hills: number;
  dark: number;
};
export async function seek(lat: number, lon: number, cells: number, date = '2027-08-02') {
  const eclipse = eclipseOf(date);
  const found: Found[] = [];
  let lost = 0;
  const STEP = 300;
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const at = {
        lat: lat + ((j - (cells - 1) / 2) * STEP) / 111132,
        lon: lon + ((i - (cells - 1) / 2) * STEP) / (111320 * Math.cos((lat * Math.PI) / 180)),
      };
      const place = await new Place(eclipse, at).load().catch(() => null);
      if (!place) {
        lost++;
        continue;
      }
      const { around: a, day, hills } = place.scene;
      if (!day.local.dark) continue;
      const { azimuth: az, altitude } = day.local;
      for (let dy = -150; dy < 150; dy += 12)
        for (let dx = -150; dx < 150; dx += 12) {
          const [x, y] = [place.from.x + dx, place.from.y + dy];
          const k = a.cell(x, y);
          if (k < 0 || a.kind[k] || a.use[k] === 2) continue;
          let [walls, leaves, high, sum, open] = [0, 0, 0, 0, 0];
          for (let o = -24; o <= 24; o += 2) {
            const l = look(a, x, y, az + o);
            const up = hills!.angle(az + o);
            sum += up;
            high = Math.max(high, l.angle);
            if (l.angle > up + 1 && l.thing) {
              if (l.thing.kind === HOUSE) walls += l.thing.far > 14 ? 1 : 0.3;
              else if (l.thing.kind === TREE) leaves++;
            } else if (up > 5) open++;
          }
          if (high > altitude - 6) continue;
          const mean = sum / 25;
          const balance = Math.min(walls, 10) / 10 + Math.min(leaves, 5) / 10 + Math.min(open, 9) / 9;
          const score = balance * Math.min(1.2, mean / 10);
          if (score < 0.9) continue;
          // A plain yes, as the site says it: nothing hides the Sun, and no house is missing from the map.
          const { sight, blind, on } = judge(a, hills, day, x, y);
          if (sight !== 'clear' || blind || on !== 'ground') continue;
          found.push({ ...a.place(x, y), score, walls, leaves, hills: mean, dark: day.local.dark });
        }
    }
  found.sort((p, q) => q.score - p.score);
  const out: Found[] = [];
  for (const f of found)
    if (!out.some((o) => Math.hypot((o.lat - f.lat) * 111132, (o.lon - f.lon) * 90000) < 45)) out.push(f);
  return { lost, of: found.length, best: out.slice(0, 40) };
}
Object.assign(window, { seek });
document.title = 'ready';
/** Points close by where a house hides the Sun, with an open way from there to the spot. */
Object.assign(window, {
  async before(lat: number, lon: number, date = '2027-08-02') {
    const place = await new Place(eclipseOf(date), { lat, lon }).load();
    const { around: a, hills, day } = place.scene;
    const { x, y } = place.from;
    const out: unknown[] = [];
    for (let far = 14; far <= 70; far += 4)
      for (let k = 0; k < 24; k++) {
        const [sin, cos] = [Math.sin((k * Math.PI) / 12), Math.cos((k * Math.PI) / 12)];
        const [X, Y] = [x + sin * far, y - cos * far];
        let open = true;
        for (let d = 0; d <= far; d += 1) {
          const c = a.cell(x + sin * d, y - cos * d);
          if (c < 0 || a.kind[c] === HOUSE) open = false;
        }
        const j = judge(a, hills, day, X, Y);
        const l = look(a, X, Y, day.local.azimuth);
        if (
          open &&
          j.sight !== 'clear' &&
          l.thing?.kind === HOUSE &&
          l.thing.far > 3 &&
          l.angle > day.local.altitude + 4
        )
          out.push([
            k * 15,
            far,
            l.angle.toFixed(0),
            l.thing?.kind === HOUSE ? 'house' : 'tree',
            l.thing?.far.toFixed(0),
          ]);
      }
    return out;
  },
});
