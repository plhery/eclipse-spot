import { km, turn } from './geo.ts';

export type Place = {
  id: number;
  /** In addresses, and in English. */
  name: string;
  /** On the page, in the reader's language. */
  called: string;
  lat: number;
  lon: number;
  /** ISO country code. */
  country: string;
  zone: string;
  people: number;
  /** Lower case, no accents, with other names people use. */
  search: string;
};

export type Packed = {
  /** Only in the short list: which of all the towns these are. */
  ids?: number[];
  zones: string[];
  names: string;
  countries: string;
  lat: number[];
  lon: number[];
  zone: number[];
  people: number[];
};

/** Names in another language, where they differ from the English ones: of towns by number, of places to stand by name. */
export type Said = { towns: Record<number, string>; stands: Record<string, string> };

/** One spelling for everybody: no capitals, no accents, no vowel marks. */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\p{M}\u0640‘’'`]/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase()
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');

const CLOCKS = new Map<string, { name: string; hours: string }>();
/** What this browser calls a time zone, often by its old name, and what its clock says in winter and in summer. */
function clockOf(timeZone: string) {
  const known = CLOCKS.get(timeZone);
  if (known) return known;
  const at = new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' });
  const hours = [Date.UTC(2027, 0), Date.UTC(2027, 6)].map((t) => at.format(t)).join();
  const clock = { name: at.resolvedOptions().timeZone, hours };
  CLOCKS.set(timeZone, clock);
  return clock;
}

/**
 * Two hours of difference across a street: the borders of Ceuta and Melilla as OpenStreetMap has them, 25 metres
 * simpler, latitude and longitude.
 */
const SPANISH = [
  [
    35.9125, -5.382, 35.9107, -5.3798, 35.9091, -5.3799, 35.9084, -5.3783, 35.9066, -5.3784, 35.9059, -5.3772,
    35.9053, -5.3769, 35.9028, -5.3766, 35.9026, -5.3775, 35.902, -5.3777, 35.8995, -5.377, 35.8989, -5.3765,
    35.898, -5.3773, 35.8969, -5.3771, 35.8957, -5.3777, 35.8948, -5.3759, 35.8938, -5.3749, 35.8932, -5.3751,
    35.8923, -5.3746, 35.8893, -5.3754, 35.8886, -5.3753, 35.8864, -5.3743, 35.8858, -5.3732, 35.8838,
    -5.3729, 35.8817, -5.3714, 35.8811, -5.3703, 35.8811, -5.3692, 35.8798, -5.3682, 35.8797, -5.3657, 35.879,
    -5.3643, 35.8791, -5.3629, 35.8777, -5.3601, 35.8772, -5.3597, 35.8757, -5.3597, 35.8756, -5.3586,
    35.8745, -5.3582, 35.8744, -5.3567, 35.8732, -5.3561, 35.873, -5.3552, 35.8736, -5.3539, 35.8732, -5.3517,
    35.8755, -5.3506, 35.8757, -5.35, 35.8748, -5.3488, 35.8723, -5.348, 35.8709, -5.3431, 35.866, -5.335,
    35.866, -5.26, 35.94, -5.26, 35.94, -5.386,
  ],
  [
    35.3201, -2.952, 35.3159, -2.96, 35.3027, -2.9671, 35.2938, -2.9698, 35.2887, -2.9702, 35.2885, -2.9652,
    35.287, -2.9648, 35.2859, -2.9677, 35.2849, -2.9682, 35.282, -2.9683, 35.2815, -2.9662, 35.2805, -2.9659,
    35.2768, -2.9613, 35.2727, -2.9542, 35.2656, -2.9505, 35.2661, -2.9469, 35.2658, -2.9458, 35.2665,
    -2.9449, 35.2675, -2.9389, 35.2719, -2.9294, 35.275, -2.927, 35.29, -2.9115, 35.3, -2.888, 35.35, -2.88,
    35.35, -2.91, 35.34, -2.9265, 35.325, -2.9455,
  ],
];
const within = (ring: number[], lat: number, lon: number) => {
  let odd = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [a, b, c, d] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (a > lat !== c > lat && lon < ((d - b) * (lat - a)) / (c - a) + b) odd = !odd;
  }
  return odd;
};
/** The clock on the ground there. The nearest town is often the one over the border. */
export function zoneAt(lat: number, lon: number, town: Place) {
  if (lat < 35.2 || lat > 35.95 || lon < -5.6 || lon > -2.7) return town.zone;
  return SPANISH.some((ring) => within(ring, lat, lon)) ? 'Africa/Ceuta' : 'Africa/Casablanca';
}

const CELL = 2;
const cell = (lat: number, lon: number) =>
  `${Math.floor(lat / CELL)},${Math.floor((turn(lon) + 180) / CELL)}`;

/** Every town the site knows, or the few it opens with, biggest first. */
export class Atlas {
  readonly places: Place[];
  /** Whether it knows them all: only then the nearest town is the nearest, and a name it doesn't know is unknown. */
  readonly whole: boolean;
  private numbered: Place[] = [];
  private cells = new Map<string, Place[]>();

  constructor(p: Packed, said: Said['towns'] = {}, few?: Atlas | null) {
    this.whole = !p.ids;
    this.places = p.names.split('\n').map((line, i) => {
      const id = p.ids?.[i] ?? i;
      // One and the same as before, or the page would think it is another one.
      const same = few?.at(id);
      if (same) return same;
      const [name, also = ''] = line.split('|');
      return {
        id,
        name,
        called: said[id]?.split('|')[0] || name,
        lat: p.lat[i] / 1000,
        lon: p.lon[i] / 1000,
        country: p.countries.slice(i * 2, i * 2 + 2),
        zone: p.zones[p.zone[i]],
        people: p.people[i],
        search: ` ${fold(name)} ${fold(also)}${said[id] ? ` ${fold(said[id])}` : ''}`,
      };
    });
    for (const place of this.places) {
      this.numbered[place.id] = place;
      const key = cell(place.lat, place.lon);
      const list = this.cells.get(key);
      if (list) list.push(place);
      else this.cells.set(key, [place]);
    }
  }

  /** The town of that number. */
  at(id: number): Place | undefined {
    return this.numbered[id];
  }

  /** Towns within about `degrees` of a point, biggest first within each cell. */
  around(lat: number, lon: number, degrees: number) {
    const found: Place[] = [];
    const wide = Math.min(90, degrees / Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    for (let a = lat - degrees; a < lat + degrees + CELL; a += CELL)
      for (let o = lon - wide; o < lon + wide + CELL; o += CELL) {
        const list = this.cells.get(cell(a, o));
        if (list) found.push(...list);
      }
    return found;
  }

  nearest(lat: number, lon: number): { place: Place; km: number } {
    for (const reach of [1, 4, 12, 40, 90]) {
      let best: Place | null = null;
      let distance = Infinity;
      for (const p of this.around(lat, lon, reach)) {
        const d = km(lat, lon, p.lat, p.lon);
        if (d < distance) [best, distance] = [p, d];
      }
      if (best && distance < reach * 111) return { place: best, km: distance };
    }
    return { place: this.places[0], km: km(lat, lon, this.places[0].lat, this.places[0].lon) };
  }

  find(name: string, country?: string) {
    return this.places.find((p) => p.name === name && (!country || p.country === country));
  }

  /** The biggest town that shares the device's clock: a guess good enough to start from, with nothing to ask. */
  fromZone(zone: string) {
    const city = fold(zone.split('/').pop()!.replace(/_/g, ' '));
    let same = this.places.filter((p) => p.zone === zone);
    // Chrome still says Asia/Calcutta. And on an island without a town, one as far from Greenwich will do.
    if (!same.length && /^(?!Etc)\w+\//.test(zone)) {
      const { name, hours } = clockOf(zone);
      const area = zone.split('/')[0];
      const known = [...new Set(this.places.map((p) => p.zone))].map((z) => ({ z, ...clockOf(z) }));
      const alike = known.filter((k) => k.hours === hours);
      const by = [
        known.filter((k) => k.name === name),
        alike.filter((k) => k.z.startsWith(area)),
        alike,
      ].find((some) => some.length);
      same = this.places.filter((p) => by?.some((k) => k.z === p.zone));
    }
    return (
      same.find((p) => p.search.includes(` ${city} `)) ??
      same[0] ??
      this.places.find((p) => fold(p.name) === city) ??
      this.find('Lyon', 'FR')!
    );
  }

  search(query: string, limit = 7) {
    const words = fold(query);
    if (!words) return [];
    const exact: Place[] = [];
    const starts: Place[] = [];
    const inside: Place[] = [];
    for (const p of this.places) {
      if (p.search.includes(` ${words} `) || p.search.endsWith(` ${words}`)) exact.push(p);
      else if (p.search.startsWith(` ${words}`)) starts.push(p);
      else if (p.search.includes(` ${words}`)) inside.push(p);
    }
    return [...exact, ...starts, ...inside].slice(0, limit);
  }

  /** The city named somewhere in "colosseum rome", for when nobody knows the colosseum. */
  within(query: string) {
    const words = fold(query).split(' ');
    for (let long = Math.min(3, words.length); long; long--)
      for (let from = words.length - long; from >= 0; from--) {
        const said = words.slice(from, from + long).join(' ');
        const is = (p: Place) => {
          const name = ` ${fold(p.name)} `;
          return name === ` ${said} ` || p.search === `${name}${said}`;
        };
        // Small towns are called "Beach" or "Tower".
        const city = said.length > 2 && this.places.find((p) => p.people > 50e3 && is(p));
        if (city) return city;
      }
    return null;
  }
}

let few: Atlas | null = null;
/** The towns the opening needs, a tenth of all: data/few.ts. */
export async function loadFew(code: string) {
  const files = import.meta.glob<{ default: Packed & { said: Said['towns'] } }>('./data/few/*.json');
  const { said, ...towns } = (await files[`./data/few/${code}.json`]()).default;
  return (few = new Atlas(towns, said));
}
/** All of them: a big file on a slow line. */
export async function loadAtlas(code = 'en') {
  const said = import.meta.glob<{ default: Said }>('./data/said/*.json');
  const [towns, other] = await Promise.all([
    import('./data/places.json'),
    // In English rather than not at all.
    said[`./data/said/${code}.json`]?.().catch(() => null),
  ]);
  return new Atlas(towns.default as Packed, other?.default.towns, few);
}
