import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { HOUSE, TREE } from '../src/around';
import { ECLIPSES, localEclipse, pathMargin } from '../src/eclipse';
import { HILL, type Answer, type Thing } from '../src/judge';
import { Atlas, type Place } from '../src/places';

vi.stubGlobal('navigator', { language: 'en-GB' });
const {
  always,
  clock,
  dayAt,
  dayIn,
  distance,
  glasses,
  lasting,
  lasts,
  metres,
  percent,
  ruler,
  say,
  titled,
  was,
  wear,
} = await import('../src/words');

type Known = import('../src/words').Known;
const of = (date: string) => ECLIPSES.find((e) => e.date === date)!;
const estepona = localEclipse(of('2027-08-02'), 36.4234, -5.1472);
const free: Answer = { sight: 'clear', thing: null, hill: null, open: true, blind: false, on: 'ground' };
const tell = (answer: Partial<Answer>, known: Known = 'yes', local = estepona, eclipse = of('2027-08-02')) =>
  say(local, eclipse, { ...free, ...answer }, known, 'Europe/Madrid', 70, 18, null);

describe('where we have no map of houses and trees', () => {
  const hill: Thing = { kind: HILL, far: 4000, tall: 300 } as Thing;
  const ring = of('2028-01-26');
  it('never says that you will see it, whatever the hills', () => {
    for (const answer of [{}, { thing: hill }]) {
      const { big, line, act } = tell(answer, 'hills');
      expect(big).toBe('It goes dark here.');
      expect(line).toMatch(/^Dark for about .* We don’t know yet how tall houses and trees are here\.$/);
      expect(act).toBe('sure');
    }
    const { big } = tell({}, 'hills', { ...estepona, kind: 'ring' }, ring);
    expect(big).toBe('You get the ring here.');
  });
  it('does not make up a hill when the Sun is on the horizon', () => {
    const lagos = { ...estepona, kind: 'ring' as const, altitude: 0.2, azimuth: 254 };
    expect(tell({ sight: 'hidden', thing: hill }, 'hills', lagos, ring)).toMatchObject({
      big: 'The Sun is too low here.',
      line: 'It’s right on the horizon, in the west.',
    });
    expect(tell({ sight: 'close', thing: hill }, 'hills', lagos, ring).line).toMatch(
      /^The Sun is right on the horizon, in the west\. Ring for about/,
    );
  });
  it('still knows a hill in the way', () => {
    expect(tell({ sight: 'hidden', thing: hill }, 'hills').big).toBe('A hill is in the way.');
  });
});
it('says so when too many people ask at once', () => {
  expect(tell({}, 'queue')).toMatchObject({ big: 'It’s busy. Hold on…', act: 'wait' });
});

describe('once it is over', () => {
  const past = of('2026-08-12');
  const from = (lat: number, lon: number, answer: Partial<Answer> = {}, known: Known = 'hills') =>
    was(localEclipse(past, lat, lon), past, { ...free, ...answer }, known, 'Europe/Madrid', 214);
  const [oviedo, bilbao, limit, madrid, palma] = [
    [43.3619, -5.8494],
    [43.263, -2.935],
    [43.263, -2.835],
    [40.4168, -3.7038],
    [39.5696, 2.6502],
  ] as const;
  const thing = (kind: number) => ({ kind, far: 1900, tall: 9 });
  it('tells what one saw', () => {
    expect(from(...oviedo)).toEqual({
      big: 'It went dark here.',
      line: 'The dark lasted about 1 min 50, from 20:27. No hill was in the way.',
      act: 'next',
    });
    expect(from(...oviedo, {}, 'yes').line).toMatch(/Nothing was in the way\.$/);
    expect(from(...bilbao).line).toMatch(/^The dark lasted about 30 s, from 20:27\./);
    expect(from(...limit)).toMatchObject({
      big: 'Right on the edge.',
      line: 'The dark lasted under a minute here, if it came at all.',
    });
    expect(from(...madrid)).toEqual({
      big: 'It didn’t go dark here.',
      line: '99% covered at 20:32, low in the west.',
      act: 'next',
    });
    expect(from(-33.87, 151.21)).toMatchObject({ big: 'You couldn’t see it here.', act: 'next' });
  });
  it('or why not', () => {
    expect(from(...oviedo, { sight: 'hidden', thing: thing(HILL) })).toMatchObject({
      big: 'A hill was in the way.',
      line: '1.9 km away. The dark lasted about 1 min 50, from 20:27.',
    });
    expect(from(...oviedo, { sight: 'close', thing: thing(HILL) }).line).toMatch(
      /from 20:27\. A hill may have hidden it\.$/,
    );
    expect(from(...palma, { sight: 'close', thing: thing(HILL) }).big).toBe('It went dark here.');
  });
  it('claims nothing it does not know', () => {
    expect(from(...oviedo, {}, 'soon')).toMatchObject({ big: 'Looking…', act: 'wait' });
    for (const [answer, known] of [
      [{}, 'no'],
      [{ blind: true }, 'yes'],
      [{ sight: 'close' as const, blind: true, thing: thing(TREE) }, 'yes'],
    ] as [Partial<Answer>, Known][])
      expect(from(...oviedo, answer, known).line).toBe('The dark lasted about 1 min 50, from 20:27.');
  });
  it('never sounds as if it were still to come', () => {
    for (const lat of [-60, -30, 0, 30, 39.6, 41.6, 43.4, 60, 66, 75])
      for (let lon = -180; lon < 180; lon += 3)
        for (const sight of ['clear', 'close', 'hidden'] as const)
          for (const known of ['yes', 'hills', 'no'] as const) {
            const { big, line, act } = from(lat, lon, { sight, thing: thing(HOUSE) }, known);
            expect(big + line).not.toMatch(/\b(will|get|goes|is|sunny|glasses)\b/i);
            expect(act).toBe('next');
          }
  });
  it('has a title of its own', () => {
    expect(titled(past.date, undefined, true)).toBe('The eclipse of 12 August 2026 | Eclipse Spot');
    expect(titled(past.date, 'Oviedo', true)).toBe('Oviedo, eclipse of 12 August 2026 | Eclipse Spot');
  });
});

describe('glasses', () => {
  it('come off in full darkness only', () => {
    expect(glasses({ kind: 'total', edge: true })).toBe(
      'Keep them on the whole time. It may not go fully dark here.',
    );
    expect(glasses({ kind: 'total', edge: false })).toMatch(/^Off only while it’s fully dark/);
    for (const kind of ['ring', 'partial', 'none'] as const) {
      expect(glasses({ kind, edge: false })).toMatch(/^Keep them on the whole time/);
      expect(glasses({ kind, edge: false })).not.toMatch(/off/i);
    }
  });
  it('never stay out of a total eclipse’s own path, whatever the place', () => {
    for (const e of ECLIPSES)
      for (let lat = -80; lat <= 80; lat += 10)
        for (let lon = -180; lon < 180; lon += 15) {
          const local = localEclipse(e, lat, lon);
          const { kind, dark } = local;
          if (e.kind === 'ring' || !dark) expect(kind).not.toBe('total');
          const off = kind === 'total' && !local.edge;
          expect(/^Off/.test(glasses(local))).toBe(off);
          // The label on the picture, "Get ready" and a shared text all say the same.
          expect(always(local)).toBe(!off);
          if (!off) expect(glasses(local)).toMatch(/^Keep them on the whole time\./);
          if (!off && kind !== 'none') expect(wear(local, local.max)!.text).toMatch(/on all the time$/);
        }
  });
  it('come off for the dark minutes only, and never where the dark is not sure', () => {
    const { max, start, dark } = estepona;
    const off = (when: number, local = estepona) => !!wear(local, when)?.off;
    expect([off(max), off(start - 1), off(start + 1000), off(start + dark * 1000 - 1000)]).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(off(max, { ...estepona, edge: true })).toBe(false);
    for (const e of ECLIPSES)
      for (let lat = -80; lat <= 80; lat += 10)
        for (let lon = -180; lon < 180; lon += 15) {
          const local = localEclipse(e, lat, lon);
          for (let m = -90; m <= 90; m += 3)
            if (off(local.max + m * 60e3, local)) {
              expect(local.kind).toBe('total');
              expect(Math.abs(m * 60)).toBeLessThan(local.dark);
            }
        }
  });
  it('no answer tells anyone to look up', () => {
    const things = [TREE, HOUSE, HILL].map((kind) => ({ kind, far: 12, tall: 9 }));
    for (const e of [of('2027-08-02'), of('2028-01-26')]) {
      const local = localEclipse(e, 36.4234, -5.1472);
      for (const sight of ['clear', 'close', 'hidden'] as const)
        for (const thing of [null, ...things])
          for (const on of ['ground', 'roof', 'water', 'tree'] as const)
            for (const known of ['yes', 'soon', 'no'] as const)
              for (const blind of [true, false]) {
                const { big, line } = tell({ sight, thing, on, blind }, known, local, e);
                expect(big + line).not.toMatch(/look (up|at)|stare|watch the sun/i);
              }
    }
  });
});

describe('the answer in words', () => {
  it('promises only what is known', () => {
    expect(tell({}).big).toBe('You’ll see it.');
    expect(tell({}).line).toMatch(/from 10:4\d\. Sunny 18 years out of 20\.$/);
    // More clouds than Sun: that goes first.
    const grey = (clear: number) =>
      say(estepona, of('2027-08-02'), free, 'yes', 'Europe/Madrid', 0, clear, null);
    expect(grey(7).big).toBe('Yes, if the clouds let you.');
    expect([1, 0, 20].map((n) => grey(n).line.split('. ')[1])).toEqual([
      'Sunny 1 year out of 20.',
      'Hardly ever sunny.',
      'Sunny nearly every year.',
    ]);
    // The tide takes the place of the clouds, and says nothing where one can't stand and see anyway.
    const beach = (answer: Partial<Answer>) =>
      say(
        estepona,
        of('2027-08-02'),
        { ...free, ...answer },
        'yes',
        'Europe/Madrid',
        0,
        13,
        null,
        null,
        null,
        null,
        true,
      );
    expect(beach({}).line).toMatch(/from 10:4\d\. High tide: the beach may be narrow\.$/);
    expect(beach({ on: 'water' }).line).not.toMatch(/tide/);
    expect(tell({}, 'soon')).toMatchObject({ big: 'Looking…', act: 'wait' });
    for (const said of [
      tell({}, 'no'),
      tell({ blind: true }),
      tell({ sight: 'close', thing: { kind: HOUSE, far: 9, tall: 7, untold: true } }),
    ])
      expect(said.big).toBe('Can’t tell from here.');
    expect(tell({ sight: 'close', thing: { kind: HOUSE, far: 9, tall: 7 } }).big).toBe('Too close to call.');
  });
  it('says what is in the way', () => {
    const by = (kind: number) => tell({ sight: 'hidden', thing: { kind, far: 12, tall: 9 } });
    expect(by(TREE).big).toBe('A tree is in the way.');
    expect(by(HOUSE).line).toBe('9 m tall, 12 m away.');
    expect(by(HILL).line).toBe('12 m away.');
    expect(tell({ on: 'water' }).act).toBe('move');
    const hill = { kind: HILL, far: 1900, tall: 0 };
    const both = tell({ sight: 'hidden', thing: { kind: HOUSE, far: 12, tall: 9 }, hill });
    expect([both.big, both.line]).toEqual([
      'A building is in the way.',
      'And a hill behind it, 1.9 km away.',
    ]);
  });
  it('gives the clear spot first, then what nobody knows', () => {
    const found = (answer: Partial<Answer>) =>
      say(estepona, of('2027-08-02'), { ...free, ...answer }, 'yes', 'Europe/Madrid', 0, 18, null, null, 28);
    const flats = { kind: HOUSE, far: 9, tall: 7, untold: true };
    expect(found({ sight: 'close', thing: flats })).toEqual({
      big: 'Walk 28 m to be sure.',
      line: expect.stringMatching(
        /^The building next door may be taller than it looks\. Dark for about .*, from 10:4\d\.$/,
      ),
      act: 'move',
    });
    // Where the picture already shows it in front of the Sun, that would make no sense.
    expect(found({ sight: 'close', thing: flats, open: false }).line).toContain(
      'next door may hide it here.',
    );
    expect(found({ sight: 'close', thing: { ...flats, far: 31 } }).line).toContain(
      'The building 31 m away may',
    );
    expect(found({ sight: 'close', thing: { kind: TREE, far: 3, tall: 6 } }).line).toMatch(
      /^A tree may hide it here\. Dark/,
    );
    expect(found({ blind: true }).big).toBe('Walk 28 m to be sure.');
    // A plain no stays a no, and a plain yes a yes.
    expect(found({ sight: 'hidden', thing: flats }).big).toBe('A building is in the way.');
    expect(found({}).big).toBe('You’ll see it.');
  });
  it('names the nearest good place when there is no such spot within a walk', () => {
    const park = { name: 'Corniche Park', far: 1.2 };
    const far = (answer: Partial<Answer>) =>
      say(
        estepona,
        of('2027-08-02'),
        { ...free, ...answer },
        'yes',
        'Europe/Madrid',
        0,
        18,
        null,
        null,
        null,
        park,
      );
    expect(far({ sight: 'close', thing: { kind: HOUSE, far: 9, tall: 7, untold: true } })).toEqual({
      big: 'Go 1.2 km to be sure.',
      line: 'To Corniche Park. The building next door may be taller than it looks.',
      act: 'stand',
    });
    expect(far({ sight: 'hidden', thing: { kind: HOUSE, far: 12, tall: 9 } })).toEqual({
      big: 'A building is in the way.',
      line: '9 m tall, 12 m away. You’ll see it at Corniche Park, 1.2 km away.',
      act: 'stand',
    });
    expect(far({}).act).toBe('sure');
  });
  it('sends people down from a roof first', () => {
    expect(tell({ on: 'roof' })).toMatchObject({ big: 'From the roof, yes.', act: 'move' });
  });
  it('is honest outside the path', () => {
    const seville = localEclipse(of('2027-08-02'), 37.386, -5.992);
    expect(tell({}, 'yes', seville)).toMatchObject({ big: 'It won’t go dark here.', act: 'map' });
    expect(tell({}, 'yes', seville).line).toContain('98%');
    const place = { name: 'Cádiz' } as Place;
    const away = say(seville, of('2027-08-02'), free, 'yes', 'Europe/Madrid', 70, null, null, {
      place,
      far: 99,
      dark: 175,
      clear: 17,
    });
    expect(away.line).toBe('98% covered at 10:47, in the east.');
    expect(away.act).toBe('away');
    const lima = localEclipse(of('2027-08-02'), -12, -77);
    expect(tell({}, 'yes', lima).big).toBe('You won’t see it here.');
  });
  it('does not promise the dark on the very edge', () => {
    for (const sight of ['clear', 'close', 'hidden'] as const) {
      const local = { ...estepona, dark: 41, edge: true };
      expect(tell({ sight }, 'yes', local)).toMatchObject({ big: 'Right on the edge.', act: 'map' });
    }
  });
  it('never calls a ring dark', () => {
    const e = of('2028-01-26');
    const local = localEclipse(e, 37.386, -5.992);
    expect(local.kind).toBe('ring');
    expect(tell({}, 'yes', local, e).line).toMatch(/^Ring for about/);
  });
});

it('writes numbers people read', () => {
  const [near, late, ring] = ['2027-08-02', '2045-08-12', '2028-01-26'].map(of);
  expect([lasting(278.6, near), lasting(242, near)]).toEqual(['4 min 40', '4 min']);
  expect([lasting(343.4, late), lasting(418.2, ring)]).toEqual(['5 min 40', '7 min']);
  expect([lasting(59.4, near), lasting(37, near), lasting(1, near)]).toEqual(['1 min', '35 s', '5 s']);
  expect(lasts({ dark: 41, edge: true }, near)).toBe('under 1 min');
  // All but a sliver is not all.
  expect([percent(0.9999), percent(0.984), percent(0)]).toEqual(['99%', '98%', '0%']);
  expect([metres(11.4), metres(1200), distance(69.6)]).toEqual(['11 m', '1.2 km', '70 km']);
  expect(clock(Date.parse('2027-08-02T08:46:00Z'), 'Europe/Madrid')).toBe('10:46');
  // Whatever the phone still believes: Morocco has been on GMT since September 2026.
  expect(clock(Date.parse('2027-08-02T08:45:00Z'), 'Africa/Casablanca')).toBe('08:45');
  expect(clock(Date.parse('2033-03-30T18:00:00Z'), 'America/Vancouver')).toBe('11:00');
  expect(clock(Date.parse('2030-06-01T06:00:00Z'), 'Asia/Almaty')).toBe('11:00');
});

it('measures the map in what the words use', () => {
  const all = () => [0.4, 14, 20, 210, 480, 700, 3000, 61000].map((least) => ruler(least)[1]);
  expect(all()).toEqual(['1 m', '20 m', '50 m', '500 m', '500 m', '1 km', '5 km', '100 km']);
  vi.stubGlobal('navigator', { language: 'en-US' });
  expect(all()).toEqual(['2 ft', '50 ft', '100 ft', '1000 ft', '1 mi', '1 mi', '2 mi', '50 mi']);
  expect(ruler(14)[0]).toBeCloseTo(15.24);
  vi.stubGlobal('navigator', { language: 'en-GB' });
});

describe('the day it is there', () => {
  const atlas = new Atlas(
    JSON.parse(readFileSync(new URL('../src/data/places.json', import.meta.url), 'utf8')),
  );
  it('is the one most towns in the path have', () => {
    for (const e of ECLIPSES) {
      const days = new Map<string, number>();
      for (const t of atlas.places)
        if (pathMargin(e, t.lat, t.lon) > 0) {
          const day = dayIn(e, t);
          days.set(day, (days.get(day) ?? 0) + 1);
        }
      const most = [...days].sort((a, b) => b[1] - a[1])[0]?.[0] ?? e.date;
      expect(e.day, e.date).toBe(most);
    }
  });
  it('is the evening before in Montana, and the morning after in New Zealand', () => {
    expect(dayIn(of('2044-08-23'), atlas.find('Great Falls', 'US'))).toBe('2044-08-22');
    expect(dayIn(of('2035-03-09'), atlas.find('Napier', 'NZ'))).toBe('2035-03-10');
    expect(dayIn(of('2035-03-09'))).toBe('2035-03-10');
    expect(dayAt(Date.parse('2027-08-02T22:30:00Z'), 'Africa/Casablanca')).toBe('2027-08-02');
  });
});
