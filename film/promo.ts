// The film for elsewhere: seen without the site around it, so it says in a few words what the site is for.
//   promo.html?lang=en — any size: tall, square or wide.
import '@fontsource-variable/familjen-grotesk';
import { EYE, TREE } from '../src/around';
import { loadGround } from '../src/ground';
import { Hills, judge } from '../src/judge';
import { code, speak, type Code } from '../src/lang';
import { CUT, SECONDS, STARTS, type Shot } from './promo-cut';
import { ADDRESS, WORDS } from './promo-words';
import {
  drawFloor,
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
/** A way for the camera: metres east and south of the middle, degrees to the side of the Sun. It walks, or flies at so many metres above the sea. */
type Way = {
  middle: Spot;
  name: string;
  country: string;
  x: Line;
  y: Line;
  fly?: Line;
  turn: Line;
  /** Seconds since the start of the dark. */
  clock: Line;
};
const WAYS: Record<'street' | 'hill' | 'map', Way> = {
  street: {
    middle: { lat: 36.5291, lon: -6.2935 },
    name: 'Cádiz',
    country: 'ES',
    x: [[0, -17], [1.1, -13.5], [2, -12.9], [2.7, -10.6], [3.3, -6.5], [5, 6.5]], // prettier-ignore
    y: [[0, -11.8], [1.1, -11.8], [2, -11.6], [2.7, -9.2], [3.3, -7], [5, -4.8]], // prettier-ignore
    turn: [[0, 14], [1.2, 0], [2, 0], [2.7, 26], [3.5, 0], [5, 0]], // prettier-ignore
    clock: [[0, -500], [0.5, -70], [0.8, -10], [1, 0.2], [2, 14], [5, 40]], // prettier-ignore
  },
  hill: {
    middle: { lat: 35.9002, lon: -5.4185 },
    name: 'Jebel Musa',
    country: 'MA',
    x: [[0, -235], [1, -210], [1.9, -70], [2.6, 65], [3.6, 220], [5, 320]], // prettier-ignore
    y: [[0, -178], [1, -164], [1.9, -72], [2.6, 23], [3.6, 80], [5, 110]], // prettier-ignore
    fly: [[0, 250], [1, 265], [1.9, 488], [2.6, 660], [3.6, 740], [5, 765]], // prettier-ignore
    turn: [[0, 6], [1, 0], [5, 0]], // prettier-ignore
    clock: [[0, -700], [1.2, -90], [2.4, -9], [3, 0.2], [5, 25]], // prettier-ignore
  },
  map: {
    middle: { lat: 36.1405, lon: -5.3535 },
    name: 'Gibraltar',
    country: '',
    x: [[0, -305.4], [1, -304.4], [2.4, -301], [4, -291]], // prettier-ignore
    y: [[0, -251.2], [1, -252.4], [2.4, -260.6], [4, -262.5]], // prettier-ignore
    turn: [[0, 9], [1.4, 4], [2.2, 0], [4, 0]], // prettier-ignore
    clock: [[0, 20], [4, 45]], // prettier-ignore
  },
};

/** How things sit in the picture, in parts of its height: the Sun, the words, the Sun and the words at the end, and how much of it the sky takes above the map. */
const LAYOUT = {
  tall: { deg: 87, sun: 0.27, words: 0.56, end: 0.27, card: 0.6, share: 0.58, big: 0.2 },
  square: { deg: 60, sun: 0.25, words: 0.62, end: 0.22, card: 0.63, share: 0.58, big: 0.155 },
  wide: { deg: 60, sun: 0.28, words: 0.62, end: 0.46, card: 0.46, share: 1, big: 0.25 },
};

const query = new URLSearchParams(location.search);
await speak((query.get('lang') ?? 'en') as Code);
document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
document.documentElement.lang = code;
const T = { ...WORDS.en, ...WORDS[code] };
const land = new Intl.DisplayNames([code], { type: 'region' });

show(async () => {
  const film = document.querySelector<HTMLElement>('#film')!;
  const [W, H] = [innerWidth, innerHeight];
  const side = Math.min(W, H);
  const shape = H > W * 1.2 ? 'tall' : W > H * 1.2 ? 'wide' : 'square';
  const at = LAYOUT[shape];
  film.classList.add(shape);
  const eclipse = eclipseOf('2027-08-02');
  const DISC = side * 0.066;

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
    const eye = (t: number) => height?.(t) ?? scene.around.land(scene.x, scene.y) + EYE;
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
      middle: { x: from.x + (x(0) + x(4)) / 2, y: from.y + (y(0) + y(4)) / 2 },
      /** What the site says of the point under the camera. */
      says(t: number) {
        const { lat, lon } = stand(t);
        coarse.from(lat, lon);
        const { sight, hill, thing, on } = judge(scene.around, coarse, scene.day, scene.x, scene.y);
        return `${sight}${hill ? ' hill' : thing ? ` ${thing.kind}` : ''} on ${on}, land ${scene.around.land(scene.x, scene.y).toFixed(1)}, eye ${eye(t).toFixed(1)}`;
      },
      set(t: number, h: number, deg: number, sun: number, disc: number, hid: boolean, hold = false) {
        stand(t);
        const { local } = scene.day;
        scene.when = local.start + clock(t) * 1000;
        scene.lens = {
          below: (h - sun) / deg - local.altitude,
          span: h / deg,
          disc,
          way: 0,
          hold,
          eye: eye(t),
          turn: turn(t),
          hid,
        };
      },
    };
  };
  const stages = {
    street: await stage(WAYS.street),
    hill: await stage(WAYS.hill),
    map: await stage(WAYS.map),
  };
  // The wood on that slope is drawn with it, as scrub.
  const { kind, tall, crown } = stages.hill.place.scene.around;
  kind.forEach((k, i) => k === TREE && (kind[i] = tall[i] = crown[i] = 0));
  for (const [name, s] of Object.entries(stages))
    for (let t = 0; t <= 5; t += 0.5) console.log(name, t, s.says(t));

  const deck = el('div', `left:0;top:0;width:${W}px;overflow:hidden`, film, 'deck');
  const sky = el('canvas', `position:absolute;left:0;top:0;width:${W}px`, deck);
  // The scale of the ground says "m": it is cut off above.
  const CUTOFF = 54;
  const floor = el('canvas', `left:0;top:${-CUTOFF}px;width:${W}px;height:${H + CUTOFF}px`, film);
  film.insertBefore(floor, deck);
  const owner = el('div', '', film, 'owner');
  owner.textContent = '© OpenStreetMap';
  const words = el('div', '', film, 'words');
  const [first, second] = [el('p', '', words), el('p', '', words)];
  const card = el('div', '', film, 'words');
  const small = el('div', '', film, 'words fine');

  const say = (e: HTMLElement, name: string, text: string, seen = 1, size = 1) => {
    e.className = name;
    if (e.textContent !== text) e.textContent = text;
    e.style.opacity = String(seen);
    e.style.transform = `scale(${size})`;
  };
  /** Comes in with a small jump. */
  const pop = (t: number, at: number) =>
    [part(t, at, at + 0.08), mix(0.82, 1, settle(t, at, at + 0.3))] as const;
  say(card.appendChild(document.createElement('p')), 'big', T.line);
  el('b', '', card.appendChild(document.createElement('p')), 'pill').textContent = ADDRESS;
  say(small.appendChild(document.createElement('p')), '', T.glasses);
  card.style.top = `${H * at.card}px`;
  const lines = [...card.children, ...small.children] as HTMLElement[];

  const paint = (s: typeof stages.street, h: number) => {
    deck.style.height = sky.style.height = `${h}px`;
    drawSky(sky, s.place.scene);
  };
  const DEG = H / at.deg;

  /** Out from behind it, at the speed of the camera. */
  const move = (t: number, { kind, go = 0, out = 0 }: Shot) => {
    const s = stages[kind as 'street' | 'hill'];
    s.set(t, H, DEG, H * at.sun, DISC, t < out - 0.1);
    paint(s, H);
    const { name, country } = s.way;
    if (t < out) {
      const seen = 1 - part(t, go + 0.1, go + 0.35);
      if (kind === 'street') say(first, 'big', T.wrong, seen);
      else say(first, 'big', T.wrong, seen * pop(t, 0.1)[0], pop(t, 0.1)[1]);
    } else say(first, 'big gold', T.right, ...pop(t, out + 0.1));
    say(second, 'small', kind === 'street' && t < out ? T.date : `${name}, ${land.of(country)}`);
  };
  const near = 7.5;
  /** The map keeps still and the spot goes over it. */
  const map = (t: number, open: number) => {
    const s = stages.map;
    const { scene, photos } = s.place;
    const h = Math.round(open);
    if (h >= H) return;
    const z = (scene.zoom = near * (side / 540));
    const a = (-scene.up * Math.PI) / 180;
    const [x, y] = [scene.x - s.middle.x, scene.y - s.middle.y].map((m) => m * z);
    const pin = {
      x: W / 2 + x * Math.cos(a) - y * Math.sin(a),
      y: h + (H - h) * 0.45 + CUTOFF + x * Math.sin(a) + y * Math.cos(a),
      low: H + CUTOFF,
    };
    drawFloor(floor, scene, photos, pin, s.start, 1);
  };
  const split = Math.round(H * at.share);
  const LOW = { deg: DEG * 0.87, sun: split * 0.25 };

  const shots: Record<Shot['kind'], (t: number, shot: Shot) => void> = {
    street: move,
    hill: move,
    map(t, { out = 0 }) {
      const s = stages.map;
      s.set(t, split, LOW.deg, LOW.sun, DISC, t < out);
      map(t, split);
      paint(s, split);
      floor.style.visibility = owner.style.visibility = 'visible';
      say(first, 'big line', T.check, ...pop(t, 0.1));
      words.style.top = `${split - side * 0.09}px`;
    },
    end(t, { len }) {
      const s = stages.map;
      const last = CUT.find((c) => c.kind === 'map')!.len;
      const go = ease(t, 0, 0.9);
      const h = Math.round(mix(split, H, go));
      const deg = LOW.deg * (52 / LOW.deg) ** go;
      s.set(
        last,
        h,
        deg,
        mix(LOW.sun, H * at.end, go),
        mix(DISC, side * at.big, go) * mix(1, 1.05, part(t, 0.9, len)),
        false,
        go > 0,
      );
      // The light comes back at the very end, and the film begins again in it.
      const left = len - t;
      const { scene } = s.place;
      const { start, dark } = scene.day.local;
      scene.when = start + 1000 * (left < 0.7 ? dark + mix(4, -1.2, left / 0.7) : 45 + t * 5);
      if (h < H) floor.style.visibility = 'visible';
      map(last, h);
      paint(s, h);
      card.style.visibility = small.style.visibility = 'visible';
      lines.forEach((line, i) => {
        const from = 0.6 + i * 0.16;
        line.style.opacity = String(part(t, from, from + 0.25));
        line.style.transform = `translateY(${(1 - settle(t, from, from + 0.5)) * side * 0.05}px)`;
      });
    },
  };

  await document.fonts.load('700 40px "Familjen Grotesk Variable"');
  const frame = (t: number) => {
    const i = STARTS.findLastIndex((from) => t >= from - 1e-6);
    for (const e of [floor, owner, card, small]) e.style.visibility = 'hidden';
    words.style.top = `${H * at.words}px`;
    first.style.opacity = second.style.opacity = '0';
    shots[CUT[i].kind](t - STARTS[i], CUT[i]);
  };
  frame(STARTS[2]);
  await wait(200);
  return { seconds: SECONDS, frame };
});
