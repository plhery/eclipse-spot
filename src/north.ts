// How far a compass needle points beside true north, from the World Magnetic Model 2025 (NOAA and the British
// Geological Survey), good until 2030: it moves by a fraction of a degree a year.
import rows from './data/north.json' with { type: 'json' };

const RAD = Math.PI / 180;
const FROM = Date.UTC(2025, 0, 1);
const YEAR = 365.25 * 864e5;
const TOP = 12;

/** Degrees to add to what a compass says: positive where the needle points east of north. */
export function declination(lat: number, lon: number, when: number, height = 0) {
  const years = (when - FROM) / YEAR;
  // From the height above the ellipsoid to the distance from the Earth's middle.
  const phi = Math.max(-89.99, Math.min(89.99, lat)) * RAD;
  const e2 = 0.00669437999014;
  const n = 6378.137 / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const out = (n + height) * Math.cos(phi);
  const up = (n * (1 - e2) + height) * Math.sin(phi);
  const r = Math.hypot(out, up);
  const cos = up / r;
  const sin = out / r;
  // Schmidt's half-normalised Legendre functions and their slopes, order by order.
  const p = [[1]];
  const d = [[0]];
  let [north, east, down] = [0, 0, 0];
  let row = 0;
  for (let n = 1; n <= TOP; n++) {
    p[n] = [];
    d[n] = [];
    const far = (6371.2 / r) ** (n + 2);
    for (let m = 0; m <= n; m++) {
      if (m === n) {
        const k = n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n));
        p[n][m] = k * sin * p[n - 1][m - 1];
        d[n][m] = k * (sin * d[n - 1][m - 1] + cos * p[n - 1][m - 1]);
      } else {
        const [a, b] = [2 * n - 1, Math.sqrt((n - 1) ** 2 - m * m)];
        const c = Math.sqrt(n * n - m * m);
        p[n][m] = (a * cos * p[n - 1][m] - b * (p[n - 2]?.[m] ?? 0)) / c;
        d[n][m] = (a * (cos * d[n - 1][m] - sin * p[n - 1][m]) - b * (d[n - 2]?.[m] ?? 0)) / c;
      }
      const [g0, h0, g1, h1] = rows[row++];
      const [g, h] = [g0 + years * g1, h0 + years * h1];
      const [c, s] = [Math.cos(m * lon * RAD), Math.sin(m * lon * RAD)];
      north += far * (g * c + h * s) * d[n][m];
      east += (far * m * (g * s - h * c) * p[n][m]) / sin;
      down -= (n + 1) * far * (g * c + h * s) * p[n][m];
    }
  }
  const lean = Math.atan2(up, out) - phi;
  return Math.atan2(east, north * Math.cos(lean) - down * Math.sin(lean)) / RAD;
}
