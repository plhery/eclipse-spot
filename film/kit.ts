// What both films are made of: the site's own drawings, but at a moment that is asked for instead of the clock's.
import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as Atlasmap } from 'maplibre-gl';
import '../src/style.css';
import { Around } from '../src/around';
import { style } from '../src/atlas-style';
import { mapmaker } from '../src/chart';
import { ECLIPSES, type Coming } from '../src/eclipse';
import { drawFloor } from '../src/floor';
import { loadGround } from '../src/ground';
import { dayAt, Hills, look } from '../src/judge';
import { centreLine, outline, shadow } from '../src/path';
import { Photos } from '../src/photo';
import { clamp, fit, mix, type Scene } from '../src/scene';
import { lengthOf } from '../src/tiles';
import { drawSky } from '../src/view';

export { clamp, mix };
export type Spot = { lat: number; lon: number };

/** 0 before a, 1 after b. */
export const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
/** The same, with a soft start and a soft end. */
export const ease = (t: number, a = 0, b = 1) => {
  const k = part(t, a, b);
  return k * k * k * (k * (k * 6 - 15) + 10);
};
/** Quick to go, slow to arrive. */
export const settle = (t: number, a = 0, b = 1) => 1 - (1 - part(t, a, b)) ** 3;

/** A smooth way through points in time that never turns back between two of them. */
export function through(keys: [t: number, v: number][]) {
  const n = keys.length;
  const slope = keys.slice(1).map(([t, v], i) => (v - keys[i][1]) / (t - keys[i][0]));
  const lean = keys.map((_, i) => {
    if (!i) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (t: number) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    const i = keys.findIndex(([at]) => at > t) - 1;
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    const h = t1 - t0;
    const k = (t - t0) / h;
    return (
      v0 * (1 + 2 * k) * (1 - k) ** 2 +
      h * lean[i] * k * (1 - k) ** 2 +
      v1 * k * k * (3 - 2 * k) +
      h * lean[i + 1] * k * k * (k - 1)
    );
  };
}

export const eclipseOf = (date: string) => ECLIPSES.find((e) => e.date === date)!;
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A place to stand, with everything around it. */
export class Place {
  scene!: Scene;
  /** The middle, in metres. */
  from = { x: 0, y: 0 };
  photos = new Photos(() => (this.news = performance.now()));
  private news = 0;
  constructor(
    readonly eclipse: Coming,
    readonly at: Spot,
    readonly old = false,
  ) {}
  async load() {
    const { lat, lon } = this.at;
    const day = dayAt(this.eclipse, lat, lon);
    const around = new Around(lat, lon, () => {});
    const { x, y } = around.metres(lat, lon);
    this.from = { x, y };
    around.follow(x, y, day.local.azimuth);
    const hills = new Hills(await loadGround(lat, lon));
    hills.from(lat, lon);
    const all = 1 + Math.round(around.held().size / around.size) ** 2;
    for (let i = 0; around.version < all && i < 1200; i++) await wait(100);
    if (around.version < all) throw new Error(`Not all of ${lat}, ${lon} arrived`);
    this.photos.wanted = true;
    const { azimuth } = day.local;
    this.scene = {
      around,
      hills,
      day,
      x,
      y,
      zoom: 3.4,
      up: azimuth > 180 ? azimuth - 360 : azimuth,
      when: day.local.max,
      busy: false,
      old: this.old,
      ready: true,
    };
    return this;
  }
  metres({ lat, lon }: Spot) {
    return this.scene.around.metres(lat, lon);
  }
  stand(x: number, y: number) {
    const s = this.scene;
    [s.x, s.y] = [x, y];
    const { lat, lon } = s.around.place(x, y);
    s.hills!.from(lat, lon);
  }
  /** Milliseconds from the middle of the dark. */
  hour(off: number) {
    this.scene.when = this.scene.day.local.max + off;
  }
  /** The photos the last picture asked for. */
  async still() {
    while (performance.now() - this.news < 400) await wait(50);
  }
}

export function el<K extends keyof HTMLElementTagNameMap>(kind: K, css: string, into: Element, name = '') {
  const e = into.appendChild(document.createElement(kind));
  e.style.cssText = css;
  e.className = name;
  return e;
}

/** The site's map without a word on it. */
export async function atlas(box: HTMLElement, eclipse: Coming, at: Spot, zoom: number) {
  const gl = await mapmaker();
  const ring = eclipse.kind === 'ring';
  const look = style(ring);
  look.layers = look.layers.filter((l) => l.type !== 'symbol');
  const map = new gl.Map({
    container: box,
    style: look,
    attributionControl: false,
    interactive: false,
    fadeDuration: 0,
    center: [at.lon, at.lat],
    zoom,
    maxZoom: 20,
    canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true },
  });
  await map.once('load');
  const line = centreLine(eclipse);
  (map.getSource('path') as GeoJSONSource).setData({
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [outline(eclipse, line)] },
  });
  await map.once('idle');
  return map;
}
/** The Moon's shadow on the map at one moment. */
export function cast(map: Atlasmap, eclipse: Coming, when: number | null) {
  const ring = when === null ? null : shadow(eclipse, when);
  (map.getSource('shadow') as GeoJSONSource).setData({
    type: 'FeatureCollection',
    features: ring
      ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }]
      : [],
  });
}
/** Moves the map and waits until all of it is there. */
export function lookAt(map: Atlasmap, to: Parameters<Atlasmap['jumpTo']>[0]) {
  const done = new Promise<void>((r) => map.once('idle', () => r()));
  map.jumpTo(to);
  map.triggerRepaint();
  return done;
}
/** Pixels to a metre on the map, and back. */
export const scaleOf = (zoom: number, lat: number) => (512 * 2 ** zoom) / lengthOf(lat, 0);
export const zoomOf = (perMetre: number, lat: number) => Math.log2((perMetre * lengthOf(lat, 0)) / 512);

/** A finger: where it is, and how long ago it touched, in seconds. */
export function finger(into: Element) {
  const dot = el('i', '', into, 'finger');
  const wave = el('i', '', into, 'finger wave');
  return (x: number, y: number, seen: number, down: number, since: number) => {
    dot.style.transform = `translate(${x}px, ${y}px) scale(${mix(1, 0.78, down)})`;
    dot.style.opacity = String(seen);
    const k = clamp(since / 0.55, 0, 1);
    wave.style.transform = `translate(${x}px, ${y}px) scale(${mix(0.8, 2.6, settle(k))})`;
    wave.style.opacity = String(since < 0 || k >= 1 ? 0 : (1 - k) * 0.9);
  };
}

/** The line of hours under the sky: gold while the Sun can be seen from here. */
export function hours(canvas: HTMLCanvasElement, { day, around, x, y, hills }: Scene) {
  const { c, w, h } = fit(canvas);
  c.fillStyle = '#ffb84d';
  c.fillRect(0, 0, w, h);
  const n = 90;
  for (let i = 0; i < n; i++) {
    const s = day.sun(mix(day.from, day.to, (i + 0.5) / n));
    if (s.altitude > Math.max(look(around, x, y, s.azimuth).angle, hills?.angle(s.azimuth) ?? 0)) continue;
    c.fillStyle = '#6a57b8';
    c.fillRect((i / n) * w, 0, w / n + 1, h);
  }
  const at = ((day.local.max - day.from) / (day.to - day.from)) * w;
  c.fillStyle = '#fff9ee';
  c.fillRect(at - 1.5, 0, 3, h);
}

export { drawFloor, drawSky };

/** How the machine that takes the pictures gets them. */
export type Film = {
  seconds: number;
  frame(t: number): Promise<void> | void;
  /** Of how many moments one picture is made, where things move too fast for one. */
  many?(t: number): number;
};
export const FPS = 30;
export function show(make: () => Promise<Film>) {
  make().then(
    (film) => Object.assign(window, { film, frames: Math.round(film.seconds * FPS) }),
    (e) => {
      console.error(e);
      Object.assign(window, { broken: String(e) });
    },
  );
}
