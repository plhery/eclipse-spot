// The short film behind "How it works": pick a place, step out from behind the house, watch it go dark, and hold the phone
// up in the street. No words in it: the site writes the day on that phone, in every language.
import { judge } from '../src/judge';
import { turn } from '../src/geo';
import {
  atlas,
  cast,
  clamp,
  drawFloor,
  drawSky,
  ease,
  eclipseOf,
  el,
  finger,
  hours,
  lookAt,
  mix,
  part,
  Place,
  scaleOf,
  settle,
  show,
  through,
  wait,
  zoomOf,
  type Spot,
} from './kit';
import { phoneIn } from './street';
import { spring } from './type';

type Story = {
  date: string;
  /** The clock on the ground there that day. */
  zone: string;
  /** The street: how far the best Sun is to the right of its middle, and how far up the phone looks. */
  right: number;
  up: number;
  /** Where the Sun is in sight, and where a house still hides it: metres and degrees from there. */
  spot: Spot;
  before: [far: number, towards: number];
  /** What the map shows first. */
  wide: Spot & { zoom: number };
  /** Other places in the path. */
  towns: Spot[];
  /** When the shadow comes past, in minutes from the middle of the dark at the spot. */
  shadow: [from: number, to: number];
  /** The hours of the last part: seconds of film, seconds from the start (or the end) of the dark. */
  hours: (dark: number) => [number, number][];
};
const STORIES: Record<string, Story> = {
  total: {
    date: '2027-08-02',
    zone: 'UTC',
    right: -2.9,
    up: 38,
    spot: { lat: 35.17579, lon: -5.2727 },
    before: [18, 30],
    wide: { lat: 33.4, lon: 4.5, zoom: 3.35 },
    towns: [
      { lat: 36.53, lon: -6.29 },
      { lat: 36.72, lon: -4.42 },
      { lat: 35.7, lon: -0.63 },
      { lat: 34.74, lon: 10.76 },
      { lat: 32.12, lon: 20.07 },
      { lat: 25.69, lon: 32.64 },
    ],
    shadow: [-16, 58],
    hours: (dark) => [
      [6.3, -dark / 2 - 2050],
      [8.5, -dark / 2 - 150],
      [9.1, -dark / 2 - 14],
      [9.55, -dark / 2 + 1],
      [9.9, -dark / 2 + 9],
      [12.1, dark / 2 - 5],
      [12.4, dark / 2 + 2],
      [12.7, dark / 2 + 16],
      [13.5, dark / 2 + 500],
    ],
  },
  ring: {
    date: '2027-02-06',
    zone: 'America/Argentina/Buenos_Aires',
    right: -8,
    up: 47,
    spot: { lat: -42.91397, lon: -71.31186 },
    before: [22, 315],
    wide: { lat: -22, lon: -46, zoom: 1.75 },
    towns: [
      { lat: -38.72, lon: -62.27 },
      { lat: -38, lon: -57.56 },
      { lat: -34.95, lon: -54.93 },
      { lat: 5.35, lon: -4 },
      { lat: 5.56, lon: -0.2 },
    ],
    shadow: [-14, 150],
    hours: (ring) => [
      [6.3, -ring / 2 - 2400],
      [8.6, -ring / 2 - 150],
      [9.5, -ring / 2 - 5],
      [10.0, -ring / 2 + 20],
      [12.0, ring / 2 - 20],
      [12.5, ring / 2 + 10],
      [13.5, ring / 2 + 700],
    ],
  },
};
const query = new URLSearchParams(location.search);
const story = STORIES[query.get('story') ?? 'total'];
const END = 16;
/** The sky goes up, and there is the street; the phone comes up in it; the street goes up too, and there is the map again. */
const UP = [12.95, 13.45] as const;
const PHONE = 13.15;
const GONE = [15.4, 15.95] as const;
const RAIL = 48;

show(async () => {
  const film = document.querySelector<HTMLElement>('#film')!;
  const [W, H] = [innerWidth, innerHeight];
  const wide = W > H;
  const eclipse = eclipseOf(story.date);
  const place = await new Place(eclipse, story.spot).load();
  const { scene, from } = place;
  const { local } = scene.day;
  const [far, towards] = story.before;
  const start = {
    x: from.x + far * Math.sin((towards * Math.PI) / 180),
    y: from.y - far * Math.cos((towards * Math.PI) / 180),
  };
  const answers = [start, from].map(
    (p) => (place.stand(p.x, p.y), judge(scene.around, scene.hills, scene.day, p.x, p.y).sight),
  );
  console.log('sight', answers.join(' then '), 'dark', local.dark);

  const ground = el('div', `left:0;top:0;width:${W}px;height:${H}px`, film, 'map');
  const first = { ...story.wide, zoom: story.wide.zoom + (wide ? 0.15 : 0) };
  const map = await atlas(ground, eclipse, first, first.zoom);
  // The scale of the ground is left out of the picture: it says "m", and that is a word.
  const CUT = 54;
  const floor = el('canvas', `left:0;top:${-CUT}px;width:${W}px;height:${H + CUT}px`, film);
  const suns = story.towns.map(() => el('i', 'left:-22px;top:-22px', film, `dark-sun ${eclipse.kind}`));
  const pin = el('i', 'left:-22px;top:-22px', film, `dark-sun ${eclipse.kind}`);
  const screen = Math.min(W * 0.66, H * 0.6);
  const street = await phoneIn(film, W, H, screen, '', story);
  street.world.querySelector<HTMLElement>('.veil')!.style.opacity = '0.45';
  const deck = el('div', `left:0;top:0;width:${W}px;background:#221a3a;overflow:hidden`, film);
  const sky = el('canvas', `position:absolute;left:0;top:0;width:${W}px`, deck);
  const row = el('div', `position:absolute;left:0;right:0;height:${RAIL}px`, deck, 'time');
  const rail = el('div', '', row, 'rail');
  const track = el('canvas', '', rail);
  const thumb = el('input', '', rail);
  Object.assign(thumb, {
    type: 'range',
    min: String(scene.day.from),
    max: String(scene.day.to),
    step: '1000',
  });
  const touch = finger(film);

  /** The sky takes so much of the picture beside the ground, as on the site. */
  const share = Math.round(H * (wide ? 0.44 : 0.5));
  const near = wide ? 4.6 : 5.2;
  const hour = through(story.hours(local.dark));
  const when = (t: number) => local.max + 1000 * hour(t);
  const target = {
    lat: scene.around.place(start.x, start.y).lat,
    lon: scene.around.place(start.x, start.y).lon,
  };
  const last = zoomOf(near, target.lat);
  hours(track, scene);
  await place.still();

  const frame = async (t: number) => {
    // The sky comes down over the map, opens all the way, and goes up again for the next round.
    const open =
      t < UP[0]
        ? mix(ease(t, 2.9, 3.6) * share, H - RAIL, ease(t, 5.55, 6.3))
        : (H - RAIL) * (1 - ease(t, ...UP));
    const deckH = t < UP[0] ? open + RAIL * ease(t, 2.9, 3.6) : open + RAIL * (1 - ease(t, ...UP));
    const back = t >= UP[0];
    const top = open + RAIL;
    const low = H;
    const pinY = mix(H / 2, share + RAIL + (H - share - RAIL) * 0.42, ease(t, 2.9, 3.6));

    // Pick a place.
    const e = back ? 0 : ease(t, 1.35, 3.5);
    const zoom = mix(first.zoom, last, e);
    const left = ((1 - e) * 2 ** first.zoom) / 2 ** zoom;
    const walk = settle(t, 4.45, 5.4);
    const [x, y] = [mix(start.x, from.x, walk), mix(start.y, from.y, walk)];
    const here = scene.around.place(x, y);
    const seen = open < H - RAIL - 1;
    const on = (p: Spot) => map.project([map.getCenter().lng + turn(p.lon - map.getCenter().lng), p.lat]);
    if (seen) {
      const mid =
        back || e < 1
          ? {
              lat: target.lat + (first.lat - target.lat) * left,
              lon: target.lon + (first.lon - target.lon) * left,
            }
          : here;
      const up = scene.up * ease(e, 0.25, 1);
      ground.style.transform = `translateY(${back ? 0 : pinY - H / 2}px)`;
      const minutes = mix(story.shadow[0], story.shadow[1], part(t, 0.1, 2.0));
      cast(map, eclipse, !back && t > 0.1 && t < 2.0 ? local.max + minutes * 60e3 : null);
      await lookAt(map, { center: [mid.lon, mid.lat], zoom, bearing: up });
      const small = 1 - ease(t, 1.4, 1.9);
      const k = back ? 1 : small;
      suns.forEach((s, i) => {
        const at = on(story.towns[i]);
        s.style.transform = `translate(${at.x}px, ${at.y}px) scale(${0.42 * k})`;
      });
      const at = on(story.spot);
      const grown = back ? 0.42 : mix(0.42, 1, settle(t, 1.05, 1.35)) * (1 - ease(t, 2.5, 3.0));
      pin.style.transform = `translate(${at.x}px, ${at.y}px) scale(${grown})`;
    }

    // Walk out from behind the house.
    place.stand(x, y);
    scene.when = when(t);
    scene.sure = walk < 1 ? true : undefined;
    scene.zoom = back ? near : scaleOf(zoom, target.lat);
    const shown = back ? 0 : ease(t, 2.6, 3.2);
    floor.style.opacity = String(shown);
    if (shown && seen) {
      const real = clamp((scene.zoom / near - 0.25) / 0.5, 0, 1);
      scene.zoom = Math.max(scene.zoom, near * 0.2);
      drawFloor(floor, scene, place.photos, { x: W / 2, y: pinY + CUT, low: low + CUT }, start, real);
    }

    // Watch it go dark.
    deck.style.height = `${deckH}px`;
    row.style.top = `${open}px`;
    if (open > 2) {
      // Drawn at its full height while it slides in and out: a sheet of paper, not a rubber one.
      const full = t < 3.6 ? share : t >= UP[0] ? H - RAIL : open;
      sky.style.height = `${full}px`;
      sky.style.top = `${open - full}px`;
      drawSky(sky, scene);
      thumb.value = String(scene.when);
    }

    // Hold the phone up in the street.
    street.world.style.visibility = 'hidden';
    if (t > UP[0] && t < GONE[1]) {
      const come = spring(t - PHONE, 1.1, 7.5);
      const y = mix(H * 1.08, H * 0.09, come);
      street.show(
        (W - screen) / 2,
        y,
        -0.5 - 6 * (1 - come),
        30 * (1 - Math.min(1, come)),
        3.5 * ease(t, PHONE, PHONE + 0.5),
        // The camera looks up along with it, and never stands quite still.
        {
          x: W / 2,
          y: H * 0.46,
          focal: screen * 1.26,
          up: mix(20, story.up, ease(t, PHONE - 0.1, PHONE + 0.75)),
          side: mix(1.5, -1, settle(t, PHONE, PHONE + 0.8)) - 0.8 * part(t, PHONE + 0.8, END),
        },
      );
      street.drawn.style.opacity = String(ease(t, PHONE + 0.3, PHONE + 0.6));
      street.world.style.transform = `translateY(${-H * ease(t, ...GONE)}px)`;
    }

    // The finger that does it.
    const at = on(story.spot);
    const railY = top - RAIL / 2;
    const k = (scene.when - scene.day.from) / (scene.day.to - scene.day.from);
    const thumbX = 18 + 13 + k * (W - 36 - 26);
    if (t < 2.4) {
      const go = ease(t, 0.35, 1.0);
      touch(
        mix(W * 0.8, at.x, go),
        mix(H * 0.86, at.y, go),
        ease(t, 0.3, 0.6) * (1 - ease(t, 1.35, 1.7)),
        part(t, 1.0, 1.08) * (1 - part(t, 1.15, 1.25)),
        t - 1.08,
      );
    } else if (t < 5.6) {
      // From where the spot will be on the ground: the ground moves under it afterwards.
      const go = ease(t, 3.7, 4.25);
      const a = (-scene.up * Math.PI) / 180;
      const [dx, dy] = [(from.x - x) * near, (from.y - y) * near];
      const [px, py] = [
        W / 2 + dx * Math.cos(a) - dy * Math.sin(a),
        pinY + dx * Math.sin(a) + dy * Math.cos(a),
      ];
      touch(
        mix(W * 0.82, px, go),
        mix(H * 0.97, py, go),
        ease(t, 3.65, 3.95) * (1 - ease(t, 4.6, 4.9)),
        part(t, 4.25, 4.33) * (1 - part(t, 4.4, 4.5)),
        t - 4.33,
      );
    } else {
      const go = ease(t, 5.75, 6.3);
      touch(
        mix(thumbX + 60, thumbX, go),
        mix(H - 90, railY, go),
        ease(t, 5.75, 6.1) * (1 - ease(t, 9.0, 9.35)),
        ease(t, 6.25, 6.35),
        t - 6.35,
      );
    }
  };
  // All of the way down once, for the map to have it.
  for (let t = 1.3; t < 3.6; t += 0.1) await frame(t);
  await wait(200);
  return { seconds: END, frame };
});
