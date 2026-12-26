// The film for elsewhere: seen without the site around it, so it says in a few words what the site is for.
//   promo.html?cut=out|wall&lang=en — any size: tall, square or wide.
import '@fontsource-variable/familjen-grotesk';
import { judge } from '../src/judge';
import { code, speak, type Code } from '../src/lang';
import { shadow } from '../src/path';
import { ancient } from '../src/stands';
import { lasting } from '../src/words';
import { CUTS, DARK, startsOf, STEP, type Shot } from './promo-cut';
import { ADDRESS, WORDS } from './promo-words';
import {
  atlas,
  cast,
  drawSky,
  ease,
  eclipseOf,
  el,
  lookAt,
  mix,
  part,
  Place,
  settle,
  show,
  through,
  wait,
  type Spot,
} from './kit';

/** Where the camera ends up, and how far to the side it starts: every one of them a plain yes on the site. */
type Stop = Spot & { name: string; country: string; slide: [metres: number, towards: number] };
const PLACES: Stop[] = [
  { name: 'Cádiz', country: 'ES', lat: 36.52867, lon: -6.29669, slide: [3, 90] },
  { name: 'Chefchaouen', country: 'MA', lat: 35.17579, lon: -5.2727, slide: [3, 270] },
  { name: 'Gibraltar', country: '', lat: 36.11, lon: -5.346, slide: [3, 0] },
  { name: 'Tangier', country: 'MA', lat: 35.79037, lon: -5.82339, slide: [3, 90] },
  { name: 'Siwa', country: 'EG', lat: 29.20122, lon: 25.52152, slide: [2, 320] },
  { name: 'Luxor', country: 'EG', lat: 25.72007, lon: 32.60365, slide: [3, 90] },
];
const HERO = PLACES[1];
const WALL: Stop = { name: 'Tarifa', country: 'ES', lat: 36.01221, lon: -5.60689, slide: [14, 195] };

const query = new URLSearchParams(location.search);
for (const [i, stop] of [WALL, ...PLACES].entries()) {
  // To try another one: ?at0=lat,lon,metres,towards
  const at = query.get(`at${i}`)?.split(',').map(Number);
  if (at) Object.assign(stop, { lat: at[0], lon: at[1], slide: [at[2], at[3]] });
}
await speak((query.get('lang') ?? 'en') as Code);
document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
document.documentElement.lang = code;
const T = { ...WORDS.en, ...WORDS[code] };
const land = new Intl.DisplayNames([code], { type: 'region' });

/** Where things are, in parts of the height: the Sun, the foot of the houses, the words; on the map the shadow and the words. */
const LAYOUT = {
  tall: {
    cx: 0.5,
    sun: 0.25,
    foot: 0.87,
    words: 0.56,
    out: 0.56,
    place: 0.52,
    map: [0.4, 0.7],
    end: [0.27, 0.2],
    card: 0.6,
  },
  square: {
    cx: 0.5,
    sun: 0.2,
    foot: 0.93,
    words: 0.53,
    out: 0.5,
    place: 0.48,
    map: [0.3, 0.8],
    end: [0.22, 0.155],
    card: 0.63,
  },
  /** The words beside the Sun. */
  wide: {
    cx: 0.76,
    sun: 0.32,
    foot: 0.88,
    words: 0.42,
    out: 0.3,
    place: 0.35,
    map: [0.36, 0.74],
    end: [0.46, 0.25],
    card: 0.46,
  },
};

show(async () => {
  const film = document.querySelector<HTMLElement>('#film')!;
  const [W, H] = [innerWidth, innerHeight];
  const side = Math.min(W, H);
  const shape = H > W * 1.2 ? 'tall' : W > H * 1.2 ? 'wide' : 'square';
  const at = LAYOUT[shape];
  film.classList.add(shape);
  const eclipse = eclipseOf('2027-08-02');
  const cut = CUTS[query.get('cut') ?? 'out'];
  const starts = startsOf(cut);
  const seconds = starts.at(-1)! + cut.at(-1)!.len;
  const hook = cut[0].kind;

  const stopOf = (shot: Shot) =>
    shot.kind === 'place' ? PLACES[shot.at] : shot.kind === 'wall' ? WALL : shot.kind === 'out' ? HERO : null;
  const stops = new Map<Stop, Place>();
  for (const stop of cut.map(stopOf)) {
    if (!stop || stops.has(stop)) continue;
    const place = await new Place(eclipse, stop, await ancient(eclipse, stop.lat, stop.lon)).load();
    stops.set(stop, place);
    const { scene, from } = place;
    scene.sure = true;
    const { sight, blind, on } = judge(scene.around, scene.hills, scene.day, from.x, from.y);
    const long = lasting(scene.day.local.dark, eclipse);
    console.log(stop.name, sight, blind ? 'BLIND' : '', on, scene.old ? 'old' : '', long);
  }

  const ground = el('div', `left:0;top:0;width:${W}px;height:${H}px`, film, 'map');
  const map = await atlas(ground, eclipse, { lat: 34, lon: 0 }, 4);
  const towns = el('div', 'inset:0', film, 'dots');
  // The Sun is in the middle of this, so it reaches out of the picture when the Sun stands to the side.
  const cx = document.dir === 'rtl' ? 1 - at.cx : at.cx;
  const reach = Math.max(cx, 1 - cx);
  const sky = el('canvas', `left:${(cx - reach) * W}px;top:0;width:${2 * reach * W}px;height:${H}px`, film);
  const words = el('div', '', film, 'words');
  const [first, second, third] = [el('p', '', words), el('p', '', words), el('p', '', words)];
  const card = el('div', '', film, 'words');
  const small = el('div', '', film, 'words fine');

  /** How the sky is framed: pixels to a degree, how far down the Sun of the dark stands, how big it is. */
  const frameIt = (place: Place, deg: number, y: number, disc: number, way = 1, hold = false) => {
    const { altitude } = place.scene.day.local;
    place.scene.lens = { below: (H - y) / deg - altitude, span: H / deg, disc, way, hold };
  };
  const DISC = side * 0.075;
  /** The Sun high up and the foot of the houses, both in the picture. */
  const usual = ({ scene }: Place) => {
    const y = H * at.sun;
    return { deg: (H * at.foot - y) / scene.day.local.altitude, y };
  };
  const slid = (stop: Stop, place: Place, left: number) => {
    const [far, towards] = stop.slide;
    const a = (towards * Math.PI) / 180;
    place.stand(place.from.x + Math.sin(a) * far * left, place.from.y - Math.cos(a) * far * left);
  };
  const say = (e: HTMLElement, name: string, text: string, seen = 1, size = 1) => {
    e.className = name;
    if (e.textContent !== text) e.textContent = text;
    e.style.opacity = String(seen);
    e.style.transform = `scale(${size})`;
  };
  /** Comes in with a small jump. */
  const pop = (t: number, at: number) =>
    [part(t, at, at + 0.08), mix(0.82, 1, settle(t, at, at + 0.3))] as const;
  /** Seconds from the start of the dark. */
  const paint = (place: Place, s: number) => {
    place.scene.when = place.scene.day.local.start + s * 1000;
    drawSky(sky, place.scene);
  };

  const dots = PLACES.map(() => el('i', 'left:-22px;top:-22px', towns, 'dark-sun total'));
  const passing = PLACES.map((stop) => stops.get(stop)!.scene.day.local.max);
  say(card.appendChild(document.createElement('p')), 'big', T.line);
  el('b', '', card.appendChild(document.createElement('p')), 'pill').textContent = ADDRESS;
  small.append(
    ...[T.glasses, T.credit].map((text) => Object.assign(document.createElement('p'), { textContent: text })),
  );
  card.style.top = `${H * at.card}px`;
  const lines = [...card.children, ...small.children] as HTMLElement[];

  type Draw = (t: number, shot: Shot, before?: Shot) => Promise<void> | void;
  const shots: Record<Shot['kind'], Draw> = {
    out(t, { len }) {
      const place = stops.get(HERO)!;
      const { deg, y } = usual(place);
      const near = mix(1.16, 1, settle(t, 0, len));
      frameIt(place, deg * near, y, DISC * near);
      slid(HERO, place, 1 - part(t, 0, len));
      paint(
        place,
        through([
          [0, -1500],
          [0.55, -300],
          [0.85, -14],
          [DARK.out, 0.2],
          [1.4, 5],
          [len, 12],
        ])(t),
      );
      say(first, 'big', T.date);
      say(second, 'big gold line', T.out, ...pop(t, DARK.out + 0.25));
      words.style.top = `${H * at.out}px`;
    },
    async map(t, { len }) {
      sky.style.visibility = 'hidden';
      ground.style.visibility = towns.style.visibility = 'visible';
      // Along with the shadow, from the ocean to the Nile.
      const when = mix(Date.UTC(2027, 7, 2, 8, 38), Date.UTC(2027, 7, 2, 10, 4), part(t, 0, len));
      const ring = shadow(eclipse, when)!;
      const mid = ring.reduce(([a, b], [x, y]) => [a + x / ring.length, b + y / ring.length], [0, 0]);
      cast(map, eclipse, when);
      const zoom = 3.8 + Math.log2(side / 540);
      const lat = mid[1] - ((0.5 - at.map[0]) * H * 360) / (512 * 2 ** zoom);
      await lookAt(map, { center: [mid[0], lat], zoom });
      dots.forEach((dot, i) => {
        const p = map.project([PLACES[i].lon, PLACES[i].lat]);
        const lit = settle(when, passing[i], passing[i] + 260e3);
        dot.style.transform = `translate(${p.x}px, ${p.y}px) scale(${mix(0.35, 0.9, lit) * (side / 540)})`;
      });
      say(first, 'big ink', T.where, ...pop(t, 0.1));
      words.style.top = `${H * at.map[1]}px`;
    },
    place(t, shot) {
      const stop = stopOf(shot)!;
      const place = stops.get(stop)!;
      const { deg, y } = usual(place);
      const high = place.scene.day.local.altitude > 70;
      const near = mix(1, 1.05, part(t, 0, shot.len));
      frameIt(place, deg * near, y, DISC * near);
      slid(stop, place, 1 - part(t, 0, shot.len));
      paint(
        place,
        through([
          [0, high ? -400 : -700],
          [0.28, -90],
          [0.42, -10],
          [DARK.place, 0.2],
          [0.8, 5],
          [2, 11],
        ])(t),
      );
      say(first, 'small', stop.name + (stop.country && `, ${land.of(stop.country)}`));
      say(second, 'big gold', lasting(place.scene.day.local.dark, eclipse), ...pop(t, DARK.place));
      say(third, 'small', T.dark, part(t, DARK.place, DARK.place + 0.08));
      words.style.top = `${H * at.place}px`;
    },
    wall(t, { len }) {
      const place = stops.get(WALL)!;
      const { deg, y } = usual(place);
      frameIt(place, deg, y, DISC);
      slid(WALL, place, 1 - ease(t, STEP[0], STEP[1]));
      paint(
        place,
        through([
          [0, -900],
          [0.8, -120],
          [1.1, -12],
          [DARK.wall, 0.2],
          [2, 10],
          [len, 30],
        ])(t),
      );
      const there = STEP[0] + 0.55;
      if (hook === 'wall') say(second, 'small', T.date);
      if (t < there) {
        const [seen, size] = hook === 'wall' ? [1, 1] : pop(t, 0.2);
        say(first, 'big', T.wrong, seen * (1 - part(t, STEP[0], STEP[0] + 0.25)), size);
      } else say(first, 'big gold', T.right, ...pop(t, there));
    },
    end(t, { len }, before) {
      const stop = stopOf(before!)!;
      const place = stops.get(stop)!;
      const { deg, y } = usual(place);
      const go = ease(t, 0, 1.1);
      const near = before!.kind === 'place' ? 1.05 : 1;
      const big = side * at.end[1] * mix(1, 1.05, part(t, 1, len));
      frameIt(
        place,
        deg * near * (52 / (deg * near)) ** go,
        mix(y, H * at.end[0], go),
        mix(DISC * near, big, go),
        1 - ease(t, 0, 0.5),
        go > 0,
      );
      slid(stop, place, 0);
      // The light comes back at the very end, and the film begins again in it.
      const left = len - t;
      const { dark } = place.scene.day.local;
      paint(
        place,
        left < 0.7 ? dark + mix(4, -1.2, left / 0.7) : (before!.kind === 'wall' ? 30 : 11) + t * 4,
      );
      card.style.visibility = small.style.visibility = 'visible';
      lines.forEach((line, i) => {
        const from = 0.75 + i * 0.16;
        line.style.opacity = String(part(t, from, from + 0.25));
        line.style.transform = `translateY(${(1 - settle(t, from, from + 0.5)) * side * 0.05}px)`;
      });
    },
  };

  await document.fonts.load('700 40px "Familjen Grotesk Variable"');
  const frame = async (t: number) => {
    const i = starts.findLastIndex((from) => t >= from - 1e-6);
    for (const e of [ground, towns, card, small]) e.style.visibility = 'hidden';
    sky.style.visibility = 'visible';
    words.style.top = `${H * at.words}px`;
    first.style.opacity = second.style.opacity = third.style.opacity = '0';
    await shots[cut[i].kind](t - starts[i], cut[i], cut[i - 1]);
  };
  const way = cut.findIndex((s) => s.kind === 'map');
  for (let t = 0; t < 3; t += 0.1) await frame(starts[way] + t);
  await wait(200);
  return { seconds, frame };
});
