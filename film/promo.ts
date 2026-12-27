// The film for elsewhere: seen without the site around it, so it says in a few words what the site is for.
//   promo.html?lang=en — tall; square and wide have their numbers in LAYOUT.
// The black Sun leads from one shot to the next: one goes through it, it waits in the same place from cut to cut, and in the end it is a letter.
import '@fontsource-variable/familjen-grotesk';
import { EYE, TREE } from '../src/around';
import { loadGround } from '../src/ground';
import { Hills, judge } from '../src/judge';
import { code, speak, type Code } from '../src/lang';
import { CUT, DIVE, END, FALL, SECONDS, STARTS, WHIP, type Shot } from './promo-cut';
import { ADDRESS, WORDS } from './promo-words';
import { and, drop, fling, jump, kick, leave, shutter, slam, Smear, spring, Word } from './type';
import { fit } from '../src/scene';
import { mark, plan } from './plan';
import {
  drawSky,
  ease,
  eclipseOf,
  el,
  mix,
  part,
  Place,
  settle,
  show,
  through,
  wait,
  type Spot,
} from './kit';

type Line = [t: number, v: number][];
/** A way for the camera: metres east and south of the middle, degrees to the side of the Sun. It walks, or flies at so many metres above the sea or above the ground. */
type Way = {
  middle: Spot;
  name: string;
  country: string;
  x: Line;
  y: Line;
  fly?: Line;
  over?: number;
  turn: Line;
  /** Seconds since the start of the dark. */
  clock: Line;
};
const NIGHT: Line = [[0, 8], [6, 40]]; // prettier-ignore
const WAYS: Record<'street' | 'hill' | 'map', Way> = {
  street: {
    middle: { lat: 36.5291, lon: -6.2935 },
    name: 'Cádiz',
    country: 'ES',
    x: [[0, -17], [1, -13.6], [1.5, -12.9], [2.2, -10.6], [2.8, -6.5], [4.5, 6.5]], // prettier-ignore
    y: [[0, -11.8], [1, -11.8], [1.5, -11.6], [2.2, -9.2], [2.8, -7], [4.5, -4.8]], // prettier-ignore
    turn: [[0, 14], [0.9, 0], [1.5, 0], [2.1, 18], [2.9, 0], [4.5, 0]], // prettier-ignore
    clock: [[0, -500], [0.5, -70], [0.8, -10], [1, 0.2], [1.5, 14], [4.5, 50]], // prettier-ignore
  },
  hill: {
    middle: { lat: 35.9002, lon: -5.4185 },
    name: 'Jebel Musa',
    country: 'MA',
    x: [[0, -235], [0.35, -215], [1.4, -70], [2, 65], [2.8, 200], [4, 290]], // prettier-ignore
    y: [[0, -178], [0.35, -166], [1.4, -72], [2, 23], [2.8, 74], [4, 100]], // prettier-ignore
    fly: [[0, 250], [0.35, 262], [1.4, 488], [2, 660], [2.8, 735], [4, 760]], // prettier-ignore
    turn: [[0, 6], [1, 0], [5, 0]], // prettier-ignore
    clock: [[0, -700], [0.8, -90], [1.5, -9], [2, 0.2], [4, 25]], // prettier-ignore
  },
  map: {
    middle: { lat: 36.1405, lon: -5.3535 },
    name: 'Gibraltar',
    country: '',
    x: [[0, -305.4], [0.7, -304.4], [1.85, -301], [3.2, -291]], // prettier-ignore
    y: [[0, -251.2], [0.7, -252.4], [1.85, -260.6], [3.2, -262.5]], // prettier-ignore
    turn: [[0, 9], [1, 4], [1.7, 0], [4, 0]], // prettier-ignore
    clock: [[0, 20], [4, 45]], // prettier-ignore
  },
};
/** Tangier, Málaga, Chefchaouen. Towards the Sun, which is in the east. */
const STOPS: Way[] = [
  { middle: { lat: 35.79435, lon: -5.8352 }, over: 5, x: [[0, -14], [0.5, 0], [1, 3]], y: [[0, -1], [1, 0]] }, // prettier-ignore
  { middle: { lat: 36.722, lon: -4.42 }, over: 28, x: [[0, -26], [0.5, -2], [1, 4]], y: [[0, -3], [1, 0]] },
  { middle: { lat: 35.1705, lon: -5.2655 }, over: 30, x: [[0, -30], [0.5, -4], [2, 0], [5.5, 5]], y: [[0, -2], [5, 0]] }, // prettier-ignore
].map((s) => ({ name: '', country: '', turn: [[0, 0], [9, 0]], clock: NIGHT, ...s }) as Way); // prettier-ignore

/** How things sit in the picture, in parts of its height: the Sun, the words, and how much of it the sky takes above the map. */
const LAYOUT = {
  tall: { deg: 87, sun: 0.27, words: 0.555, share: 0.56 },
  square: { deg: 60, sun: 0.25, words: 0.62, share: 0.58 },
  wide: { deg: 60, sun: 0.28, words: 0.62, share: 1 },
};

const query = new URLSearchParams(location.search);
await speak((query.get('lang') ?? 'en') as Code);
document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
document.documentElement.lang = code;
const T = { ...WORDS.en, ...WORDS[code] };
const land = new Intl.DisplayNames([code], { type: 'region' });
const GOLD = '#ffd58a';
const DISC_INK = '#120d2b';

show(async () => {
  const film = document.querySelector<HTMLElement>('#film')!;
  const [W, H] = [innerWidth, innerHeight];
  const side = Math.min(W, H);
  const at = LAYOUT[H > W * 1.2 ? 'tall' : W > H * 1.2 ? 'wide' : 'square'];
  const eclipse = eclipseOf('2027-08-02');
  const DISC = side * 0.066;
  const DEG = H / at.deg;

  /** A place to fly through, with its hills measured finely, and the site's own answer for any point of the way. */
  const stage = async (way: Way) => {
    const place = await new Place(eclipse, way.middle).load();
    const { scene, from } = place;
    const coarse = scene.hills!;
    const ground = await loadGround(way.middle.lat, way.middle.lon, 900, 30);
    const hills = (scene.hills = new Hills(ground));
    scene.sure = true;
    const [x, y, turn, clock] = [way.x, way.y, way.turn, way.clock].map(through);
    const height = way.fly && through(way.fly);
    const base = scene.around.land(from.x, from.y);
    const eye = (t: number) =>
      height?.(t) ?? (way.over ? base + way.over : scene.around.land(scene.x, scene.y) + EYE);
    const stand = (t: number) => {
      [scene.x, scene.y] = [from.x + x(t), from.y + y(t)];
      const { lat, lon } = scene.around.place(scene.x, scene.y);
      Object.assign(hills, ground.local(lat, lon));
      return { lat, lon };
    };
    return {
      place,
      way,
      start: { x: from.x + x(0), y: from.y + y(0) },
      middle: { x: from.x + (x(0) + x(3)) / 2, y: from.y + (y(0) + y(3)) / 2 },
      /** What the site says of the point under the camera. */
      says(t: number) {
        const { lat, lon } = stand(t);
        coarse.from(lat, lon);
        const { sight, hill, thing, on } = judge(scene.around, coarse, scene.day, scene.x, scene.y);
        return `${sight}${hill ? ' hill' : thing ? ` ${thing.kind}` : ''} on ${on}, land ${scene.around.land(scene.x, scene.y).toFixed(1)}, eye ${eye(t).toFixed(1)}`;
      },
      /** `deg`: pixels to a degree; `sun` and `aside`: where the Sun of the dark stands; `more`: turned further away from it. */
      set(t: number, deg: number, sun: number, disc: number, hid: boolean, { more = 0, aside = 0 } = {}) {
        stand(t);
        const { local } = scene.day;
        scene.when = local.start + clock(t) * 1000;
        const side = turn(t) + more - aside / deg;
        scene.lens = {
          below: (H - sun) / deg - local.altitude,
          span: H / deg,
          disc,
          way: 0,
          hold: false,
          eye: eye(t),
          turn: side,
          hid,
        };
        const now = scene.day.sun(scene.when);
        return W / 2 + (now.azimuth - local.azimuth - side) * deg;
      },
    };
  };
  type Stage = Awaited<ReturnType<typeof stage>>;
  const stages = {
    street: await stage(WAYS.street),
    hill: await stage(WAYS.hill),
    map: await stage(WAYS.map),
  };
  const stops = [await stage(STOPS[0]), await stage(STOPS[1]), await stage(STOPS[2])];
  // The wood on that slope is drawn with it, as scrub.
  const { kind, tall, crown } = stages.hill.place.scene.around;
  kind.forEach((k, i) => k === TREE && (kind[i] = tall[i] = crown[i] = 0));
  for (const [name, s, to] of [
    ...Object.entries(stages).map(([n, s]) => [n, s, 3.5] as const),
    ...stops.map((s, i) => [`stop ${i}`, s, i < 2 ? 0.5 : 5] as const),
  ])
    // prettier-ignore
    for (let t = 0; t <= to; t += 0.25) console.log(name, t, s.says(t));

  await document.fonts.load('700 40px "Familjen Grotesk Variable"');
  await document.fonts.load('600 40px "Familjen Grotesk Variable"');
  const sky = el('canvas', `left:0;top:0;width:${W}px;height:${H}px`, film);
  const split = Math.round(H * at.share);
  const low = H - split;
  const paper = el('div', `top:${split}px;height:${low + 160}px`, film, 'atlas');
  const floor = el('canvas', `left:0;top:0;width:${W}px;height:${low + 160}px`, paper);
  el('div', `bottom:${160 + side * 0.016}px`, paper, 'owner').textContent = '© OpenStreetMap';
  const dusk = el('div', 'visibility:hidden', film, 'dusk');
  const fx = el('canvas', `left:0;top:0;width:${W}px;height:${H}px;pointer-events:none`, film);
  const words = el('div', '', film, 'letters');
  const all: Word[] = [];
  const whole = code === 'ar';
  const word = (text: string, name: string, top: number) => {
    const w = new Word(words, text, name, whole);
    w.box.style.top = `${top}px`;
    all.push(w);
    return w;
  };
  const top = H * at.words;
  const under = top + side * 0.125;
  const placed = (w: Way) => (w.country ? `${w.name}, ${land.of(w.country)}` : w.name);
  const W1 = {
    wrong: word(T.wrong, 'big', top),
    right: word(T.right, 'big', top),
    date: word(T.date, 'small', under),
    street: word(placed(WAYS.street), 'small', under),
    hill: word(placed(WAYS.hill), 'small', under),
    check: word(T.check, 'big line', split - side * 0.13),
    stops: T.stops.map((s) => word(s, 'big stop', top - side * 0.03)),
  };

  /** What flies off when the light goes: seconds, how far and where to. */
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dust = Array.from({ length: 46 }, (_, i) => {
    const a = random() * Math.PI * 2;
    const far = 0.35 + random() * 0.75;
    return { a, far, big: 0.4 + random(), long: 0.55 + random() * 0.6, ink: ['#ffd58a', '#fff9ee', '#ff9d5c', '#ffc35c'][i % 4] }; // prettier-ignore
  });
  const c = fx.getContext('2d')!;
  const burst = (s: number, x: number, y: number, from: number, reach = side * 0.62) => {
    if (s <= 0 || s > 1.2) return;
    for (const { a, far, big, long, ink } of dust) {
      const k = s / long;
      if (k >= 1) continue;
      const d = from + reach * far * (1 - (1 - k) ** 3);
      c.fillStyle = ink;
      c.globalAlpha = 1 - k ** 3;
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d + side * 0.16 * k * k, side * 0.0085 * big * (1 - k * 0.7), 0, 7); // prettier-ignore
      c.fill();
    }
    c.globalAlpha = 1;
  };
  /** A ring of light that opens. */
  const ring = (s: number, x: number, y: number, from: number, to: number, long = 0.55) => {
    const k = part(s, 0, long);
    if (s <= 0 || k >= 1) return;
    c.strokeStyle = GOLD;
    c.globalAlpha = (1 - k) ** 1.5;
    c.lineWidth = side * 0.02 * (1 - k) + 1;
    c.beginPath();
    c.arc(x, y, mix(from, to, settle(k)), 0, 7);
    c.stroke();
    c.globalAlpha = 1;
  };
  /** Everything black but a hole that opens round the Sun of the next shot. */
  const iris = (t: number, long: number, x: number, y: number) => {
    if (t >= long) return;
    const r = Math.hypot(W, H) * part(t, 0, long) ** 1.6;
    // As soft as it is fast.
    const soft = Math.max(side * 0.02, Math.hypot(W, H) * part(t + shutter.step, 0, long) ** 1.6 - r);
    const from = Math.max(0, r - soft * 5);
    const glow = c.createRadialGradient(x, y, from, x, y, r + soft);
    const edge = (r - from) / (r + soft - from);
    glow.addColorStop(0, 'rgb(255 226 168 / 0)');
    glow.addColorStop(edge * 0.8, 'rgb(255 236 200 / 0.35)');
    glow.addColorStop(edge, '#fff3d8');
    glow.addColorStop(1, DISC_INK);
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);
  };
  const turned = new Smear();

  const SUN = { x: W / 2, y: H * at.sun };
  const inks = (k: (i: number) => number) => (i: number) =>
    `color-mix(in srgb, ${GOLD} ${100 * k(i)}%, #fff9ee)`;

  /** Out from behind it, at the speed of the camera. */
  const move = (t: number, { kind, len, go = 0, out = 0, dark = 0 }: Shot) => {
    const s = stages[kind as 'street' | 'hill'];
    const street = kind === 'street';
    // The light that goes, and the Sun that is there again, are felt.
    const hit = Math.max(kick(t - dark, 10), street ? kick(t - out - 0.22, 10) : 0);
    const dive = street ? part(t, len - DIVE, len) ** 3 : 0;
    const whip = street ? 0 : part(t, len - WHIP, len) ** 2;
    const deg = DEG * (1 + 0.035 * hit) * (1 + 7 * dive);
    const wide = (k: number) => mix(DISC * (1 + 0.28 * (t > out ? hit : 0)), Math.hypot(W, H) * 1.05, k);
    const disc = wide(dive);
    const x = s.set(t, deg, SUN.y, disc, t < out - 0.1, { more: 55 * whip });
    drawSky(sky, s.place.scene);
    sky.style.filter = whip ? turned.at(x) : '';
    const side1 = street ? -1 : 1;
    if (street) {
      // No lit window is to be taken for a letter.
      const calm = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [k, much] of [[0, 0.62], [0.55, 0.5], [1, 0]]) calm.addColorStop(k, `rgb(29 23 71 / ${much})`); // prettier-ignore
      c.save();
      c.globalAlpha = part(t, out + 0.05, out + 0.3) * (1 - part(dive, 0, 0.3));
      c.translate(W / 2, top + side * 0.05);
      c.scale(W * 0.72, side * 0.27);
      c.fillStyle = calm;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
      if (dive) {
        const soft = Math.max(1, wide(part(t + shutter.step, len - DIVE, len) ** 3) - disc);
        const black = c.createRadialGradient(W / 2, SUN.y, disc, W / 2, SUN.y, disc + soft * 2);
        black.addColorStop(0, DISC_INK);
        black.addColorStop(1, `${DISC_INK}00`);
        c.fillStyle = black;
        c.fillRect(0, 0, W, H);
      }
      W1.wrong.show(and(drop(t, -0.66), and(() => ({ y: -0.1 * Math.sin(Math.PI * part(t, dark, dark + 0.18)) }), leave(t, go + 0.02, side1)))); // prettier-ignore
      W1.date.show(and((i) => jump(t, 0.3, 0.008)(i), leave(t, go, side1)));
      const gone = () => ({ size: 1 + 5 * dive, seen: 1 - part(t, len - DIVE, len - 0.1) });
      W1.right.show(and(jump(t, out + 0.2), gone), () => GOLD);
      W1.street.show(and(jump(t, out + 0.4, 0.012), gone));
      burst(t - out - 0.22, x, SUN.y, DISC);
    } else {
      const away = leave(t, len - WHIP, -1, WHIP);
      W1.wrong.show(and(drop(t, 0.12, 0.018), leave(t, 1.12, 0, 0.2)));
      W1.right.show(and(jump(t, dark), away), () => GOLD);
      W1.hill.show(and(jump(t, dark + 0.2, 0.01), away));
      // Up, and over: they stay below.
      const over = part(t, 1.1, 1.36) ** 2;
      W1.wrong.box.style.transform = `translateY(${H * 0.55 * over}px)`;
      burst(t - dark, x, SUN.y, DISC, side * 0.8);
      iris(t, DIVE + 0.05, SUN.x, SUN.y);
    }
  };
  const near = 7.5;
  const LOW = { deg: DEG * 0.87, sun: split * 0.27 };
  let drawn: HTMLCanvasElement | undefined;
  /** The map keeps still and the spot goes over it. */
  const map = (t: number, out: number) => {
    const s = stages.map;
    const { scene } = s.place;
    const z = (scene.zoom = near * (side / 540));
    const a = (-scene.up * Math.PI) / 180;
    const mid = { x: W / 2, y: low * 0.47 };
    const on = (p: { x: number; y: number }) => {
      const [x, y] = [(p.x - s.middle.x) * z, (p.y - s.middle.y) * z];
      return { x: mid.x + x * Math.cos(a) - y * Math.sin(a), y: mid.y + x * Math.sin(a) + y * Math.cos(a) };
    };
    const { c: q, w, h, r } = fit(floor);
    drawn ??= plan(scene, s.middle.x, s.middle.y, mid, w, h, r);
    q.drawImage(drawn, 0, 0, w, h);
    const pin = on(scene);
    mark(q, scene, pin, on(s.start), side / 540);
    paper.style.visibility = 'visible';
    ring(t - out, pin.x, split + pin.y, side * 0.03, side * 0.3);
    ring(t - out - 0.12, pin.x, split + pin.y, side * 0.03, side * 0.2);
  };

  /** The Sun at the end, and where the horizon comes to lie. */
  const style = query.get('end') ?? 'disc';
  const title = style === 'o' ? T.line.slice(0, 2) : T.line;
  const ys = { o: [0.17, 0.252], disc: [0.315, 0.39, 0.465], poster: [0.15, 0.235, 0.32] }[style]!;
  const last = title.map((text, i) => word(text, `big title ${style}`, H * ys[i]));
  const spot = word(T.line[2], 'huge', H * 0.41);
  const address = word(ADDRESS, 'address', H * { o: 0.6, disc: 0.705, poster: 0.79 }[style]!);
  const O = T.line[2].indexOf('o');
  const o = spot.middle(O);
  const END_SUN = {
    // The hole of a round letter is lower than the middle of its box.
    o: { x: o.x, y: o.y + spot.em * 0.082, r: spot.em * 0.262, low: 0.79 },
    disc: { x: W / 2, y: H * 0.39, r: W * 0.41, low: 0.82 },
    poster: { x: W / 2, y: H * 0.515, r: W * 0.13, low: 0.86 },
  }[style]!;

  const shots: Record<Shot['kind'], (t: number, shot: Shot) => void> = {
    street: move,
    hill: move,
    map(t, { out = 0, len }) {
      const s = stages.map;
      const up = spring(t + 0.02, 1.5, 8);
      const down = part(t, len - FALL, len) ** 2;
      const k = up * (1 - down);
      const whip = 1 - settle(t, 0, 0.3);
      const hit = kick(t - out - 0.1, 10);
      const sun = mix(SUN.y, LOW.sun, k);
      const x = s.set(t, mix(DEG, LOW.deg, k) * (1 + 0.03 * hit), sun, DISC * (1 + 0.28 * hit), t < out, { more: -55 * whip ** 2 }); // prettier-ignore
      drawSky(sky, s.place.scene);
      sky.style.filter = whip ? turned.at(x) : '';
      map(t, out);
      paper.style.transform = `perspective(${H}px) translateY(${(1 - k) * (low + 60)}px) rotateX(${28 * (1 - Math.min(1, k))}deg)`;
      W1.check.show(and(jump(t, 0.2, 0.022), () => ({ y: 5 * down })), inks((i) => part(t, out + i * 0.025, out + 0.12 + i * 0.025))); // prettier-ignore
      burst(t - out - 0.14, x, sun, DISC);
    },
    stop(t, { at: i = 0 }) {
      stop(stops[i], t);
      W1.stops[i].show(slam(t, 0));
    },
    /** The Sun waits where it was; the town sinks, and the words come out of the light. */
    end(t, { len }) {
      const s = stops[2];
      const { scene } = s.place;
      const { local } = scene.day;
      const go = ease(t, -0.03, 0.72);
      const sun = mix(SUN.y, END_SUN.y, go);
      const deg = mix(DEG, (END_SUN.low * H - END_SUN.y) / local.altitude, go);
      const pop =
        1 +
        0.1 * (spring(t - END.word, 2.4, 7) - part(t, END.word, END.word + 0.1)) +
        0.012 * part(t, 1, len);
      s.set(t + 0.5, deg, sun, mix(DISC, END_SUN.r, go) * pop, false, { aside: (END_SUN.x - W / 2) * go });
      // The first light comes back at the very end, and the film begins again in it.
      const left = len - t;
      const back = Math.max(0, left - END.light) + mix(0.05, 1.5, Math.min(1, left / END.light));
      scene.when = local.start + 1000 * (local.dark - back);
      document.body.dataset.crown = String(0.05 * t);
      drawSky(sky, scene);
      dusk.style.visibility = 'visible';
      dusk.style.opacity = String(ease(t, 0, 0.9));
      W1.stops[2].show(fling(t));
      const drift = (i: number, n: number) => ({
        y: -0.02 * part(t, 1, len),
        x: (i - n / 2) * 0.004 * part(t, 1, len),
      });
      last.forEach((w, k) =>
        w.show(and(jump(t, (style === 'o' ? END.line : END.word) + k * 0.14, 0.018, 12), drift), () =>
          k === 2 ? GOLD : '#fff9ee',
        ),
      );
      if (style === 'o')
        spot.show((i) => {
          if (i === O) return { seen: 0 };
          const k = spring(t - END.word - Math.abs(i - O) * 0.03, 2.4, 8.5);
          const { x } = homes[i];
          return { x: ((END_SUN.x - x) / spot.em) * (1 - k), size: mix(0.3, 1, k), lean: (i - O) * -14 * (1 - k), seen: part(k, 0.15, 0.45) }; // prettier-ignore
        });
      address.show(and(jump(t, END.address, 0.016), drift), () => GOLD);
      burst(t - END.word, mix(SUN.x, END_SUN.x, go), sun, END_SUN.r, side * 0.8);
    },
  };
  const homes = spot.letters.map((_, i) => spot.middle(i));
  /** Always the same Sun in the same place, and the world rushes in under it. */
  const stop = (s: Stage, t: number) => {
    const hit = kick(t, 13);
    s.set(t, DEG * (1 + 0.16 * hit), SUN.y, DISC * (1 + 0.2 * hit), false);
    drawSky(sky, s.place.scene);
  };

  /** Where a picture is made of many: things move too fast for one. */
  const OPEN = 0.55;
  const quick: [from: number, to: number, many: number][] = [];
  CUT.forEach(({ kind, len, go = 0, out = 0, dark = 0 }, i) => {
    const a = STARTS[i];
    const add = (from: number, to: number, many: number) => quick.push([a + from, a + to, many]);
    if (kind === 'street') (add(0, 0.6, 6), add(go, out + 0.9, 12), add(len - DIVE, len, 16));
    if (kind === 'hill') (add(0, 0.35, 14), add(0.35, 1.45, 6), add(dark, dark + 0.5, 6), add(len - WHIP, len, 20)); // prettier-ignore
    if (kind === 'map') (add(0, 0.35, 20), add(0.35, 0.8, 6), add(go, len - FALL, 8), add(len - FALL, len, 14)); // prettier-ignore
    if (kind === 'stop') add(0, 0.27, 12);
    if (kind === 'end') (add(0, 0.9, 10), add(0.9, 2, 6));
  });
  const many = (t: number) =>
    Math.max(1, ...quick.filter(([a, b]) => t >= a - 0.01 && t < b).map((q) => q[2]));

  const frame = (t: number) => {
    const i = STARTS.findLastIndex((from) => t >= from - 1e-6);
    c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    c.clearRect(0, 0, W, H);
    paper.style.visibility = dusk.style.visibility = 'hidden';
    sky.style.filter = '';
    Object.assign(shutter, { t, step: OPEN / 30 / many(t) });
    document.body.dataset.crown = '0';
    for (const w of all) w.hide();
    W1.wrong.box.style.transform = '';
    shots[CUT[i].kind](t - STARTS[i], CUT[i]);
  };
  [fx.width, fx.height] = [W * devicePixelRatio, H * devicePixelRatio];
  frame(STARTS[2]);
  await wait(200);
  return { seconds: SECONDS, frame, many, open: OPEN };
});
