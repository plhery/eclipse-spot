// What comes out in the dark: the planets and the brightest stars, where they really are at that minute.
import { RAD } from './scene';

/** Right ascension in hours, declination in degrees, magnitude: the smaller, the brighter. */
const STARS = [
  [6.752, -16.72, -1.46],
  [6.399, -52.7, -0.74],
  [14.66, -60.83, -0.27],
  [14.261, 19.18, -0.05],
  [18.616, 38.78, 0.03],
  [5.278, 46, 0.08],
  [5.242, -8.2, 0.13],
  [7.655, 5.22, 0.34],
  [1.629, -57.24, 0.46],
  [5.919, 7.41, 0.5],
  [14.064, -60.37, 0.61],
  [19.846, 8.87, 0.77],
  [12.443, -63.1, 0.76],
  [4.599, 16.51, 0.86],
  [16.49, -26.43, 0.96],
  [13.42, -11.16, 0.97],
  [7.755, 28.03, 1.14],
  [22.961, -29.62, 1.16],
  [20.69, 45.28, 1.25],
  [12.795, -59.69, 1.25],
  [10.14, 11.97, 1.4],
];

/**
 * The planets' orbits: size, roundness, tilt, place, nearest point, node, and what a century adds to each. From
 * E. M. Standish, "Keplerian elements for approximate positions of the major planets": good to a tenth of a degree.
 */
const ORBITS: [number, number[], number[]][] = [
  [
    -0.4,
    [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  ],
  [
    -3.9,
    [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  ],
  [
    1.2,
    [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  ],
  [
    -1.9,
    [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  ],
  [
    0.6,
    [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  ],
];
const EARTH = [
  [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
  [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
];

/** Around the Sun, in the plane the Earth goes round in. */
function orbit([at, more]: number[][], century: number) {
  const [a, e, tilt, place, near, node] = at.map((v, i) => v + more[i] * century);
  const M = (place - near) * RAD;
  let E = M;
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const [x, y] = [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E)];
  const [w, n, i] = [(near - node) * RAD, node * RAD, tilt * RAD];
  const [u, v] = [x * Math.cos(w) - y * Math.sin(w), x * Math.sin(w) + y * Math.cos(w)];
  return [
    u * Math.cos(n) - v * Math.sin(n) * Math.cos(i),
    u * Math.sin(n) + v * Math.cos(n) * Math.cos(i),
    v * Math.sin(i),
  ];
}

/** The planets as seen from the Earth: right ascension in hours, declination in degrees, magnitude. */
export function planets(when: number) {
  const century = (when / 86400e3 + 2440587.5 - 2451545) / 36525;
  const home = orbit(EARTH, century);
  const slant = 23.4393 * RAD;
  return ORBITS.map(([bright, ...of]) => {
    const [x, y, z] = orbit(of, century).map((v, i) => v - home[i]);
    const [n, up] = [y * Math.cos(slant) - z * Math.sin(slant), y * Math.sin(slant) + z * Math.cos(slant)];
    return [(Math.atan2(n, x) / RAD / 15 + 24) % 24, Math.atan2(up, Math.hypot(x, n)) / RAD, bright];
  });
}

/** Everything bright above the horizon, in degrees from north and up. */
export function shining(when: number, lat: number, lon: number) {
  const days = when / 86400e3 + 2440587.5 - 2451545;
  const phi = lat * RAD;
  return [...planets(when), ...STARS].flatMap(([ra, dec, bright]) => {
    const H = (280.46062 + 360.98564737 * days + lon - ra * 15) * RAD;
    const d = dec * RAD;
    const up = Math.asin(Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H));
    if (up < 0) return [];
    const az = Math.atan2(
      -Math.sin(H) * Math.cos(d),
      Math.sin(d) * Math.cos(phi) - Math.cos(d) * Math.cos(H) * Math.sin(phi),
    );
    return [{ azimuth: (az / RAD + 360) % 360, altitude: up / RAD, bright }];
  });
}
