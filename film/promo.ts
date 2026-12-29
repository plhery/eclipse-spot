// The film for elsewhere: seen without the site around it, so it shows what the site does and says hardly a word.
//   promo.html?lang=en — four wide and five high, or tall, or square: their numbers are in LAYOUT.
// Two things never move: the black Sun above and the pin on the map below. The world runs through between them, always
// downwards, from one place to the next. Then a phone comes up in a street and shows the Sun's path, and in the end the
// Sun in it holds the last words.
import '@fontsource-variable/familjen-grotesk';
import { EYE, TREE } from '../src/around';
import { loadGround } from '../src/ground';
import { Hills, judge } from '../src/judge';
import { code, speak, type Code } from '../src/lang';
import { height as rock } from './crag';
import { COME, CUT, DIVE, END, FALL, GO, SECONDS, STARTS, type Shot } from './promo-cut';
import { ADDRESS, WORDS } from './promo-words';
import { phoneIn, type Look } from './street';
import { and, drop, jump, kick, shutter, spring, Word } from './type';
import { fit } from '../src/scene';
import { pinned, plan, trail } from './plan';
import {
  drawSky,
  ease,
  eclipseOf,
  el,
  finger,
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
/** A way for the camera, and for the pin on the map: metres east and south of the middle, by the clock of its shot. */
type Way = {
  middle: Spot;
  x: Line;
  y: Line;
  /** Metres above the ground. */
  high: Line;
  /** Seconds since the start of the dark. */
  clock: Line;
  /** Pixels to a metre on the map. */
  zoom: number;
  /** Metres up from where one sees nothing but the horizon: the camera comes down from there, and leaves that way. */
  crane: number;
  /** Bare slopes: the map shows them, and the ground is rock. */
  bare?: boolean;
};
const EYES: Line = [[0, EYE], [9, EYE]]; // prettier-ignore
const NIGHT: Line = [[0, 8], [6, 40]]; // prettier-ignore
/** All of them real, and each one's answer is the site's own: see `says`. Gibraltar, Tangier, Jebel Musa, Cádiz. */
const WAYS: Way[] = [
  {
    middle: { lat: 36.1405, lon: -5.3535 },
    x: [[0, -305.4], [0.7, -304.8], [1.6, -301], [2.7, -291]], // prettier-ignore
    y: [[0, -251.2], [0.7, -252], [1.6, -260.6], [2.7, -262.5]], // prettier-ignore
    high: EYES,
    clock: [[0, -400], [0.25, -60], [0.4, -9], [0.5, 0.2], [1, 14], [4, 50]], // prettier-ignore
    zoom: 7.5,
    crane: 40,
  },
  {
    middle: { lat: 35.79435, lon: -5.8352 },
    x: [[-0.3, -78], [0, -62], [1.6, 10]], // prettier-ignore
    y: [[-0.3, -13], [0, -11], [1.6, 0.4]], // prettier-ignore
    high: EYES,
    clock: NIGHT,
    zoom: 3.4,
    crane: 40,
  },
  {
    middle: { lat: 35.9002, lon: -5.4185 },
    x: [[0, -190], [0.4, -182], [1.04, -20], [1.7, 30]], // prettier-ignore
    y: [[0, -118], [0.4, -112], [1.04, -44], [1.7, -24]], // prettier-ignore
    high: [[0, 8], [0.5, 9], [0.79, 22], [0.97, 22], [1.5, 11], [9, 11]], // prettier-ignore
    clock: NIGHT,
    zoom: 1.7,
    crane: 420,
    bare: true,
  },
  {
    middle: { lat: 36.5291, lon: -6.2935 },
    x: [[0, 61.5], [0.36, 61.8], [0.9, 70], [1.4, 76], [1.8, 77.5]], // prettier-ignore
    y: [[0, 19], [0.36, 19.2], [0.9, 21], [1.4, 24.2], [1.8, 24.8]], // prettier-ignore
    high: [[0, EYE], [0.4, 2], [0.9, 14.6], [1.25, 21], [1.8, 22]], // prettier-ignore
    clock: NIGHT,
    zoom: 7,
    crane: 45,
  },
];
/** Chefchaouen, from above its roofs: what lies under the last words. */
const LAST: Way = {
  middle: { lat: 35.1705, lon: -5.2655 },
  x: [[0, -30], [0.5, -4], [2, 0], [5.5, 5]], // prettier-ignore
  y: [[0, -2], [5, 0]], // prettier-ignore
  high: [[0, 30], [9, 30]], // prettier-ignore
  clock: NIGHT,
  zoom: 1,
  crane: 0,
};

/** The Sun of the street is that of the old town of Cádiz, as on the last roof. */
const CADIZ = {
  date: '2027-08-02',
  spot: { lat: 36.5291, lon: -6.2935 },
  zone: 'Europe/Madrid',
  right: -2.9,
};

/** How things sit in the picture, in parts of its height: the Sun, and how much of it the sky takes above the map. */
const LAYOUT = {
  tall: { deg: 87, sun: 0.27, share: 0.56 },
  portrait: { deg: 80, sun: 0.27, share: 0.6 },
  square: { deg: 60, sun: 0.25, share: 0.58 },
};

const query = new URLSearchParams(location.search);
await speak((query.get('lang') ?? 'en') as Code);
document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
document.documentElement.lang = code;
const T = { ...WORDS.en, ...WORDS[code] };
const GOLD = '#ffd58a';

show(async () => {
  const film = document.querySelector<HTMLElement>('#film')!;
  const [W, H] = [innerWidth, innerHeight];
  const side = Math.min(W, H);
  const at = LAYOUT[H > W * 1.6 ? 'tall' : H > W * 1.1 ? 'portrait' : 'square'];
  const eclipse = eclipseOf('2027-08-02');
  const DISC = side * 0.066;
  const DEG = H / at.deg;

  /** A place, with its hills measured finely, and the site's own answer for any point of the way. */
  const stage = async (way: Way) => {
    const place = await new Place(eclipse, way.middle).load();
    const { scene, from } = place;
    const { around } = scene;
    const coarse = scene.hills!;
    const ground = await loadGround(way.middle.lat, way.middle.lon, 900, 30);
    const hills = (scene.hills = new Hills(ground));
    scene.sure = true;
    const [x, y, high, clock] = [way.x, way.y, way.high, way.clock].map(through);
    if (way.bare) {
      // The wood on that slope is drawn with it, as scrub.
      const { kind, tall, crown } = around;
      kind.forEach((k, i) => k === TREE && (kind[i] = tall[i] = crown[i] = 0));
    }
    const point = (t: number) => ({ x: from.x + x(t), y: from.y + y(t) });
    const floor = (x: number, y: number) => (way.bare ? rock(around, x, y) : around.land(x, y));
    /** Not up and down with every stone. */
    const under = (t: number) =>
      [-0.2, -0.1, 0, 0.1, 0.2].reduce((sum, d) => sum + floor(point(t + d).x, point(t + d).y), 0) / 5;
    const stand = (t: number) => {
      Object.assign(scene, point(t));
      const { lat, lon } = around.place(scene.x, scene.y);
      Object.assign(hills, ground.local(lat, lon));
      return { lat, lon };
    };
    return {
      scene,
      way,
      point,
      start: point(0),
      stand,
      /** What the site says of the point under the camera. */
      says(t: number) {
        const { lat, lon } = stand(t);
        coarse.from(lat, lon);
        const { sight, hill, thing, on } = judge(around, coarse, scene.day, scene.x, scene.y);
        return `${sight}${hill ? ' hill' : thing ? ` ${thing.kind}` : ''} on ${on}, land ${around.land(scene.x, scene.y).toFixed(1)}`;
      },
      /** `deg`: pixels to a degree; `sun`: where the Sun of the dark stands; `lift`: metres higher than the way. */
      set(t: number, deg: number, sun: number, disc: number, hid: boolean, { lift = 0 } = {}) {
        stand(t);
        const { local } = scene.day;
        scene.when = local.start + clock(t) * 1000;
        scene.lens = {
          below: (H - sun) / deg - local.altitude,
          span: H / deg,
          disc,
          way: 0,
          hold: false,
          eye: under(t) + high(t) + lift,
          turn: 0,
          hid,
        };
        const now = scene.day.sun(scene.when);
        return W / 2 + (now.azimuth - local.azimuth) * deg;
      },
    };
  };
  const stages = [];
  for (const way of WAYS) stages.push(await stage(way));
  const last = await stage(LAST);
  for (const { at: i, len } of CUT)
    if (i !== undefined)
      for (let t = 0; t <= len; t += 0.25) console.log(WORDS.en.what[i], t, stages[i].says(t));

  await document.fonts.load('700 40px "Familjen Grotesk Variable"');
  await document.fonts.load('600 40px "Familjen Grotesk Variable"');
  const sky = el('canvas', `left:0;top:0;width:${W}px;height:${H}px`, film);
  const split = Math.round(H * at.share);
  const low = H - split;
  const street = await phoneIn(film, W, H, side * 0.61, T.day, CADIZ);
  const paper = el('div', `top:${split}px;height:${low + 160}px`, film, 'atlas');
  const floor = el('canvas', `left:0;top:0;width:${W}px;height:${low + 160}px`, paper);
  el('div', `bottom:${160 + side * 0.016}px`, paper, 'owner').textContent = '© OpenStreetMap';
  const point = finger(el('div', 'left:0;top:0', paper));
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
  const check = word(T.check, 'big lead', split - side * 0.285);
  const what = T.what.map((s) => word(s, 'big what', split - side * 0.135));
  /** How far both of them go up, pixels, to make room for the phone. */
  const UP = split - side * (0.285 + 0.085);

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
  const SUN = { x: W / 2, y: H * at.sun };
  const inks = (k: (i: number) => number) => (i: number) =>
    `color-mix(in srgb, ${GOLD} ${100 * k(i)}%, #fff9ee)`;

  const LOW = { deg: DEG * 0.87, sun: split * at.sun };
  const PIN = { x: W / 2, y: low * 0.5 };
  const u = side / 540;

  /** The map of each place, drawn once and large enough for all of the way. */
  const maps = stages.map(({ scene, way, point }) => {
    const z = (scene.zoom = way.zoom * u);
    const turn = (-scene.up * Math.PI) / 180;
    const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
    const mid = point(1.5);
    /** Pixels from the middle of the way. */
    const flat = ({ x, y }: { x: number; y: number }) => ({
      x: ((x - mid.x) * cs - (y - mid.y) * sn) * z,
      y: ((x - mid.x) * sn + (y - mid.y) * cs) * z,
    });
    const steps = Array.from({ length: 50 }, (_, i) => flat(point(-0.4 + i * 0.1)));
    const [xs, ys] = [steps.map((p) => p.x), steps.map((p) => p.y)];
    const [left, up] = [30 - Math.min(...xs), 30 - Math.min(...ys)];
    const [w, h] = [left + Math.max(...xs) + 30 + W, up + Math.max(...ys) + 30 + low + 160];
    // Where the middle of the way is drawn in it.
    const zero = { x: PIN.x + left, y: PIN.y + up };
    scene.when = scene.day.local.start;
    const paper = plan(scene, mid.x, mid.y, zero, w, h, Math.min(devicePixelRatio, 2), !!way.bare);
    return { paper, w, h, zero, flat };
  });
  const run = low + 160;
  /** One map with its pin's way, `down` pixels too low. */
  const lay = (
    q: CanvasRenderingContext2D,
    i: number,
    t: number,
    down: number,
    grown: number,
    faded: number,
  ) => {
    const { scene, start, stand } = stages[i];
    const { paper, w, h, zero, flat } = maps[i];
    stand(t);
    const here = flat(scene);
    const by = { x: PIN.x - zero.x - here.x, y: PIN.y - zero.y - here.y + down };
    q.drawImage(paper, by.x, by.y, w, h);
    const old = flat(start);
    trail(q, scene, { x: PIN.x, y: PIN.y + down }, { x: PIN.x + old.x - here.x, y: PIN.y + old.y - here.y + down }, u, grown, faded); // prettier-ignore
  };
  /** Always downwards: the map runs on, and the next place comes in after it. The pin hops over the seam. */
  const map = (t: number, i: number, { len, go, out = 0 }: Shot) => {
    const next = i + 1 < stages.length;
    const gone = next ? 0.5 * part(t, len - GO, len) ** 2 : 0;
    const come = i ? 0.5 * (1 - part(t, 0, COME)) ** 3 : 0;
    const { c: q, w, h } = fit(floor);
    q.fillStyle = '#e8cf95';
    q.fillRect(0, 0, w, h);
    const grown = settle(t, i ? 0.22 : 0.35, i ? 0.45 : 0.6);
    lay(q, i, t, (gone - come) * run, grown, 1 - part(gone, 0, 0.2));
    if (come) lay(q, i - 1, CUT[i - 1].len, (1 - come) * run, 1, 0);
    if (gone) lay(q, i + 1, 0, (gone - 1) * run, 0, 1);
    const hop = Math.sin(Math.PI * (come ? 1 - come : gone));
    const land = i ? spring(t - COME, 3, 12) : spring(t - 0.3, 2.6, 9);
    pinned(q, PIN, u, i || t > 0.3 ? hop : 0, i ? 1 : land);
    paper.style.visibility = 'visible';
    ring(t - out, PIN.x, split + PIN.y, side * 0.03, side * 0.3);
    ring(t - out - 0.12, PIN.x, split + PIN.y, side * 0.03, side * 0.2);
    // The hand that pulls it.
    if (go === undefined) return point(0, 0, 0, 0, -1);
    const { flat } = maps[i];
    const { point: on } = stages[i];
    const [a, b] = [flat(on(go)), flat(on(Math.min(t, out + 0.2)))];
    const grip = { x: W * 0.5 + side * 0.24, y: low * 0.32 };
    const seen = part(t, go - 0.25, go - 0.1) * (1 - part(t, out + 0.2, out + 0.4));
    const held = part(t, go - 0.12, go) * (1 - part(t, out + 0.15, out + 0.3));
    const on1 = t > go;
    point(grip.x + (on1 ? a.x - b.x : 0), grip.y + (on1 ? a.y - b.y : 0), seen, held, t - go);
  };

  /** The Sun at the end, and where the horizon comes to lie. */
  const r = side * 0.41;
  const END_SUN = { y: Math.max(H * 0.36, r + side * 0.05), r, low: Math.max(0.82, 1 - (side * 0.13) / H) };
  const lines = T.line.map((text, i) => word(text, 'big title', END_SUN.y + (i - 1) * side * 0.133));
  const address = word(ADDRESS, 'address', END_SUN.y + r + side * 0.13);

  /** Through the whole shot with the phone: the camera, and where the best Sun is then. */
  const WIDE = side * 0.78;
  const gaze = (t: number, { go = 0, out = 0 }: Shot): Look => ({
    x: W / 2,
    y: H / 2,
    focal: WIDE,
    // Down out of the sky, as from place to place; then up with the phone.
    up: 12 + 38 * (1 - part(t, 0, 0.36)) ** 3 + (AIM - 12) * ease(t, go - 0.05, out - 0.05),
    side: mix(1, -1, ease(t, go, out)) + 1.2 * part(t, out, 4),
  });
  /** So that the best Sun stands where the last one will. */
  const AIM = 41;

  /** What all of the names do when the next one comes. */
  const leave = (away: number) => () => ({ y: 3.2 * away, seen: 1 - part(away, 0.6, 1) });

  const shots: Record<Shot['kind'], (t: number, shot: Shot) => void> = {
    check(t, shot) {
      const { at: n = 0, len, go, out = 0, dark } = shot;
      const s = stages[n];
      const final = n === stages.length - 1;
      const down = final ? part(t, len - FALL, len) ** 2 : 0;
      const k = (n ? 1 : spring(t + 0.02, 1.5, 8)) * (1 - down);
      const lift = s.way.crane * ((n ? (1 - part(t, 0, COME)) ** 3 : 0) + part(t, len - GO, len) ** 2);
      const hit = kick(t - out, 10);
      const felt = Math.max(hit, dark === undefined ? 0 : 0.6 * kick(t - dark, 10));
      const sun = mix(SUN.y, LOW.sun, k);
      const hid = go !== undefined && t > (n ? COME * 0.8 : 0) && t < out - 0.1;
      const x = s.set(t, mix(DEG, LOW.deg, k) * (1 + 0.03 * felt), sun, DISC * (1 + 0.28 * hit), hid, { lift }); // prettier-ignore
      drawSky(sky, s.scene);
      map(t, n, shot);
      paper.style.transform = `perspective(${H}px) translateY(${(1 - k) * (low + 60)}px) rotateX(${28 * (1 - Math.min(1, k))}deg)`;
      const away = part(t, len - GO, len) ** 2;
      const land = n ? kick(t - 0.16, 14) : 0;
      check.show(n ? () => ({ y: 0.09 * land, tall: 1 - 0.1 * land }) : jump(t, -0.1, 0.012));
      what[n].show(
        and(n ? drop(t, 0, 0.014) : jump(t, 0.1, 0.02), leave(away)),
        inks((i) => part(t, out + i * 0.02, out + 0.1 + i * 0.02)),
      );
      burst(t - out, x, sun, DISC);
    },
    /** Morning in a street: a phone comes up, pushes the words out of its way, and shows where the Sun will go. */
    phone(t, shot) {
      const { len, go = 0, out = 0 } = shot;
      const look = gaze(t, shot);
      const wide = side * 0.61;
      const top = side * 0.335;
      const come = spring(t - go, 1.15, 6.5);
      const y = mix(H + side * 0.08, top, come);
      const still = part(t, go, out);
      // Nobody holds it quite still.
      const [a, b] = [1.7, 2.3].map((quick) => Math.sin(t * quick + 1) * still);
      const x = (W - wide) / 2 + a * side * 0.004;
      street.show(x, y + b * side * 0.003, 0.5 * a - 7 * (1 - come), 34 * (1 - Math.min(1, come)), 5 * ease(t, go, out), look); // prettier-ignore
      const best = street.best(look);
      // Into it: the Sun on the phone becomes the last one.
      const dive = part(t, len - DIVE, len);
      const size = 1 + 8 * dive ** 3;
      const to = { x: mix(best.x, W / 2, dive ** 3), y: mix(best.y, END_SUN.y, dive ** 3) };
      street.world.style.transform = `translate(${to.x - best.x * size}px, ${to.y - best.y * size}px) scale(${size})`;
      const ringed = 24 * (wide / 390) * size;
      if (dive) {
        c.fillStyle = '#0d0a2a';
        c.beginPath();
        c.arc(to.x, to.y, ringed * settle(dive, 0, 0.7), 0, 7);
        c.fill();
      }
      ring(t - out, best.x, best.y, side * 0.035, side * 0.3);
      ring(t - out - 0.12, best.x, best.y, side * 0.035, side * 0.2);
      burst(t - out, best.x, best.y, side * 0.03, side * 0.4);
      // The words lie on the upper edge of the phone.
      const push = Math.min(0, Math.max(-UP * 1.04, y - split + side * 0.035)) * (still ? 1 : 0);
      const gone = 1 - part(dive, 0.1, 0.6);
      const land = kick(t - 0.16, 14);
      check.show(() => ({ y: push / check.em + 0.09 * land - 3 * dive, tall: 1 - 0.1 * land, seen: gone }));
      what[4].show(
        and(drop(t, 0, 0.014), () => ({ y: push / what[4].em - 1.6 * dive, seen: gone })),
        inks((i) => part(t, out + i * 0.02, out + 0.1 + i * 0.02)),
      );
    },
    /** The Sun of the phone, large: it is dark, and all of the words are there at once and stay. */
    end(t, { len }) {
      const { scene } = last;
      const { local } = scene.day;
      const grow = settle(t, -0.05, 0.4);
      const deg = mix(DEG * 1.5, (END_SUN.low * H - END_SUN.y) / local.altitude, grow);
      const hit = kick(t - END.word, 9);
      const felt = t < END.word ? 1 : 1 + 0.05 * hit;
      last.set(Math.min(1.2, t) + 0.5, deg, END_SUN.y, mix(END_SUN.r * 0.8, END_SUN.r, grow) * felt, false);
      // The first light comes back at the very end, and the film begins again in it.
      const left = len - t;
      const back = Math.max(0, left - END.light) + mix(0.05, 1.5, Math.min(1, left / END.light));
      scene.when = local.start + 1000 * (local.dark - back);
      document.body.dataset.crown = String(0.05 * t);
      drawSky(sky, scene);
      dusk.style.visibility = 'visible';
      dusk.style.opacity = String(ease(t, 0, 0.5));
      const s = t - END.word;
      const pose = () => (s < 0 ? { seen: 0 } : { size: 1 + 0.16 * kick(s, 26) });
      lines.forEach((w, k) => w.show(pose, () => (k === 2 ? GOLD : '#fff9ee')));
      address.show(pose, () => GOLD);
      burst(s, SUN.x, END_SUN.y, END_SUN.r, side * 0.8);
    },
  };

  /** Where a picture is made of many: things move too fast for one. */
  const OPEN = 0.55;
  const quick: [from: number, to: number, many: number][] = [];
  CUT.forEach(({ kind, at: n = 0, len, go, out = 0, dark = 0 }, i) => {
    const a = STARTS[i];
    const add = (from: number, to: number, many: number) => quick.push([a + from, a + to, many]);
    if (kind === 'end') add(0, 1.2, 8);
    else if (kind === 'phone') (add(0, 0.4, 16), add(0.4, out + 0.4, 8), add(len - DIVE, len, 24));
    else {
      add(0, n ? 0.45 : 0.9, n ? 16 : 8);
      add(len - 0.27, len, 16);
      if (dark) add(dark, dark + 0.3, 5);
      add(go ?? out, out + 0.6, 8);
      add(0, len, 4);
    }
  });
  const many = (t: number) =>
    Math.max(1, ...quick.filter(([a, b]) => t >= a - 0.01 && t < b).map((q) => q[2]));

  const frame = (t: number) => {
    const i = STARTS.findLastIndex((from) => t >= from - 1e-6);
    c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    c.clearRect(0, 0, W, H);
    paper.style.visibility = dusk.style.visibility = street.world.style.visibility = 'hidden';
    street.world.style.transform = '';
    Object.assign(shutter, { t, step: OPEN / 30 / many(t) });
    document.body.dataset.crown = '0';
    for (const w of all) w.hide();
    shots[CUT[i].kind](t - STARTS[i], CUT[i]);
  };
  [fx.width, fx.height] = [W * devicePixelRatio, H * devicePixelRatio];
  frame(STARTS[1]);
  await wait(200);
  return { seconds: SECONDS, frame, many, open: OPEN };
});
