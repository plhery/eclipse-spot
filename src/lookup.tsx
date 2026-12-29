// What is behind the phone, and over it the way the Sun takes that day: the iPhone app's LookUp.swift, on a page.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { skyAt, type Eclipse, type Local, type Sky } from './eclipse';
import { Eyes } from './eyes';
import { bearing, point, way, type Bearing, type Gaze, type Point } from './gaze';
import { km } from './geo';
import { Close, Glasses, NoEyes } from './icons';
import { code, L } from './lang';
import { SKY } from './lang/sky';
import './lookup.css';
import { fit, INK, PAPER } from './scene';
import { show } from './show';
import { always, clock, distance, tight, upper, where } from './words';

const SUN = '#ffb84d';
const SHADE = '#221a3a59';
/** Pixels from the edge of the screen where a finger only holds the phone. */
const EDGE = 24;
const MINUTE = 60e3;
const RAD = Math.PI / 180;

type Stop = Bearing & { when: number; sky: Sky };
type Way = { trail: Bearing[]; stops: Stop[]; best: Stop; around: Bearing[]; start: number };

/** The Sun's way from the first bite to the last, and the Sun as it is every twenty minutes of it. */
export function wayOf(eclipse: Eclipse, local: Local, lat: number, lon: number): Way {
  const stop = (when: number): Stop => {
    const sky = skyAt(eclipse, lat, lon, when);
    return { when, sky, azimuth: sky.azimuth, altitude: sky.altitude };
  };
  const { first, last, max } = local;
  const up = (s: Stop) => s.altitude > -0.8;
  const between = Array.from({ length: 19 }, (_, i) => max + (i - 9) * 20 * MINUTE).filter(
    (t) => t !== max && t > first + 10 * MINUTE && t < last - 10 * MINUTE,
  );
  return {
    trail: Array.from({ length: 61 }, (_, i) => stop(first + ((last - first) * i) / 60)).filter(up),
    stops: [first, ...between, last].map(stop).filter(up),
    best: stop(max),
    around: [stop(max - 10 * MINUTE), stop(max + 10 * MINUTE)],
    /** What the big label says: dark from then on, or as little Sun as it gets. */
    start: local.kind === 'partial' || local.edge ? max : local.start,
  };
}

type Props = {
  eclipse: Eclipse;
  local: Local;
  lat: number;
  lon: number;
  zone: string;
  name: string;
  day: string;
  /** Whether the page may know how the phone is held. */
  turns: Promise<boolean>;
  onClose(): void;
};

export function LookUp({ eclipse, local, lat, lon, zone, name, day, turns, onClose }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const eyes = useRef<Eyes | null>(null);
  const [, again] = useState(0);
  /** Somebody has just said that something else is the Sun. */
  const [missed, setMissed] = useState(0);
  /** A finger has looked around. */
  const [round, setRound] = useState(false);
  const path = useMemo(() => wayOf(eclipse, local, lat, lon), []);
  const words = SKY[code];

  useEffect(() => {
    const redo = () => again((n) => n + 1);
    // Where the phone's clock is the spot's, it is near enough to it. Elsewhere there is only the hour to go by.
    const same = Intl.DateTimeFormat().resolvedOptions().timeZone === zone;
    const east = -new Date().getTimezoneOffset() / 4;
    const guesses = same ? [{ lat, lon }] : [-45, 0, 45].map((lat) => ({ lat, lon: east }));
    const e = (eyes.current = new Eyes(video.current!, path.best, guesses, redo));
    show(box.current);
    e.open(turns);
    let frame = 0;
    const draw = () => {
      // Closed, a moment before this is told to end.
      if (!canvas.current) return;
      frame = requestAnimationFrame(draw);
      const { c, w, h } = fit(canvas.current);
      c.clearRect(0, 0, w, h);
      const gaze = e.gaze(w, h);
      if (!gaze) return;
      if (!e.sees) ground(c, gaze);
      paint(c, gaze, w, h, path, zone, e.doubt);
    };
    draw();
    // The Sun goes up and down, and the glasses on and off, while somebody looks.
    const tick = setInterval(redo, 5000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(tick);
      e.shut();
      eyes.current = null;
    };
  }, []);
  useEffect(() => {
    if (!missed) return;
    const t = setTimeout(() => setMissed(0), 2500);
    return () => clearTimeout(t);
  }, [missed]);

  // A finger says where the Sun is, or looks around where nothing else can.
  const drag = useRef<{ from: Point; turned: Bearing; far: boolean } | null>(null);
  const at = (e: PointerEvent) => ({ x: e.offsetX, y: e.offsetY });
  const down = (e: PointerEvent) => {
    if (!e.isPrimary || !eyes.current) return;
    canvas.current!.setPointerCapture(e.pointerId);
    drag.current = { from: at(e), turned: eyes.current.turned, far: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    const { clientWidth: w, clientHeight: h } = canvas.current!;
    const [x, y] = [at(e).x - d.from.x, at(e).y - d.from.y];
    d.far ||= Math.hypot(x, y) > 8;
    if (!d.far || !eyes.current!.byHand) return;
    setRound(true);
    const each = Math.max(w, h) / 69;
    eyes.current!.turned = {
      azimuth: (d.turned.azimuth - x / each + 360) % 360,
      altitude: Math.min(80, Math.max(-20, d.turned.altitude + y / each)),
    };
  };
  const up = async (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.far || !e.isPrimary) return;
    const { clientWidth: w, clientHeight: h } = canvas.current!;
    if (Math.min(d.from.x, d.from.y, w - d.from.x, h - d.from.y) < EDGE) return;
    const right = await eyes.current?.set(d.from, w, h);
    if (right === false) setMissed((n) => n + 1);
    else if (right) setMissed(0);
  };

  const e = eyes.current;
  const far = e?.here ? km(e.here.lat, e.here.lon, lat, lon) : null;
  const within = e?.here?.within ?? 0;
  const there = far !== null && far + within <= 1;
  const now = Date.now();
  const during = local.kind !== 'none' && now > local.first - 30 * MINUTE && now < local.last;
  const suns = e?.suns() ?? [];
  /** The Sun has set for sure where the phone is. */
  const night = !!e?.here && suns.every((s) => s.altitude < -1);
  const bright = suns.length > 0 && suns.every((s) => s.altitude > 3);
  const hint = () => {
    if (e?.byHand) return round ? '' : words.drag;
    if (missed) return words.wrong;
    if (!e?.gaze(1, 1) || e.exact) return '';
    if (e.place === 'asked') return words.place;
    return e.sees && bright && !e.place ? words.tap : words.rough;
  };
  const said = !during && !e?.refused && hint();

  return (
    <dialog ref={box} class="look" aria-label={L.look} tabIndex={-1} onClose={onClose}>
      <video ref={video} playsInline muted hidden={!e?.sees} />
      <canvas
        ref={canvas}
        aria-hidden="true"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => (drag.current = null)}
      />
      <p class="title">
        <bdi>{name}</bdi>
        <small>{day}</small>
        {e?.byHand && <small>{upper(where(path.best))}</small>}
        {/* What is behind the phone is not what one will see there. */}
        {far !== null && far - within > 1 && <small>{tight(words.away.replace('%@', distance(far)))}</small>}
      </p>
      <button class="close" aria-label={L.close} onClick={() => box.current?.close()}>
        <Close />
      </button>
      {(during || said || e?.refused || !night) && (
        <div class="said" aria-live="polite">
          {during && (
            // They only come off where it gets dark.
            <p>
              <Glasses />
              {always(local) ? L.wear.always : there ? L.wear.off : L.wear.on}
            </p>
          )}
          {e?.refused &&
            (e.blocked ? (
              <p>{words.settings}</p>
            ) : (
              <button onClick={() => e.look(true)}>{words.camera}</button>
            ))}
          {said && <p key={said}>{said}</p>}
          {!during && !night && (
            <p class="never">
              <NoEyes />
              {words.never}
            </p>
          )}
        </div>
      )}
    </dialog>
  );
}

/** Without a camera there is at least a horizon. */
function ground(c: CanvasRenderingContext2D, gaze: Gaze) {
  const ahead = bearing(gaze, gaze.middle).azimuth;
  const along = Array.from({ length: 31 }, (_, i) => ahead - 60 + 4 * i);
  const line = (altitude: number, all: number[]) =>
    all.map((azimuth) => point(gaze, { azimuth, altitude })).filter((p) => p !== null);
  c.fillStyle = '#7fa98b';
  shape(c, [...line(0, along), ...line(-50, along.reverse())]);
  c.fill();
}
function shape(c: CanvasRenderingContext2D, all: Point[]) {
  c.beginPath();
  for (const p of all) c.lineTo(p.x, p.y);
}

export function paint(
  c: CanvasRenderingContext2D,
  gaze: Gaze,
  w: number,
  h: number,
  { trail, stops, best, around, start }: Way,
  zone: string,
  doubt: number,
) {
  // Where it may as well be, for all the compass knows.
  const beside = (by: number) =>
    trail
      .map((b) => point(gaze, { azimuth: b.azimuth + by, altitude: b.altitude }))
      .filter((p) => p !== null);
  c.fillStyle = `${SUN}1a`;
  for (let k = 1; doubt && k <= 4; k++) {
    shape(c, [...beside((-doubt * k) / 4), ...beside((doubt * k) / 4).reverse()]);
    c.fill();
  }
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  let open = false;
  for (const b of trail) {
    const p = point(gaze, b);
    if (p) c[open ? 'lineTo' : 'moveTo'](p.x, p.y);
    open = !!p;
  }
  stroke(c, 5, SHADE);
  stroke(c, 2.5, SUN);

  for (const stop of stops) {
    const p = point(gaze, stop);
    if (!p) continue;
    face(c, stop.sky, p, 9, tilt(gaze, stop, p));
    const end = stop === stops[0] ? 2 : stop === stops[stops.length - 1] ? trail.length - 3 : -1;
    if (end < 0 || trail.length < 3) continue;
    // Past the end of the line.
    const inner = point(gaze, trail[end]) ?? p;
    time(c, clock(stop.when, zone), p, 9, { x: p.x - inner.x, y: p.y - inner.y }, w, h);
  }
  const p = point(gaze, best);
  if (!p || p.x < 10 || p.y < 10 || p.x > w - 10 || p.y > h - 10) return arrow(c, way(gaze, best), w, h);
  // As big as it really is, with room around it: what stands there stays in sight.
  face(c, best.sky, p, gaze.focal * Math.tan(0.2666 * RAD), tilt(gaze, best, p));
  c.beginPath();
  c.arc(p.x, p.y, 24, 0, 7);
  stroke(c, 7, SHADE);
  stroke(c, 4, SUN);
  // Beside the line, on the right as long as there is room.
  const [a, b] = around.map((x) => point(gaze, x));
  let to = a && b ? { x: b.y - a.y, y: a.x - b.x } : { x: 0, y: 1 };
  if (to.x < 0 !== p.x > w - 130) to = { x: -to.x, y: -to.y };
  time(c, clock(start, zone), p, 24, to, w, h, true);
}
function stroke(c: CanvasRenderingContext2D, wide: number, colour: string) {
  c.lineWidth = wide;
  c.strokeStyle = colour;
  c.stroke();
}

/** How far the sky there is turned on the screen, in radians. */
function tilt(gaze: Gaze, b: Bearing, p: Point) {
  const above = point(gaze, { azimuth: b.azimuth, altitude: b.altitude + 0.5 });
  return above ? Math.atan2(above.x - p.x, p.y - above.y) : 0;
}

/** The Sun with the Moon's bite out of it, on a dark disc. */
function face(c: CanvasRenderingContext2D, sky: Sky, p: Point, r: number, turned: number) {
  c.save();
  c.translate(p.x, p.y);
  c.rotate(turned);
  c.fillStyle = INK;
  c.beginPath();
  c.arc(0, 0, r + 1.5, 0, 7);
  c.fill();
  c.beginPath();
  c.rect(-3 * r, -3 * r, 6 * r, 6 * r);
  c.moveTo((sky.x + sky.moon) * r, -sky.y * r);
  c.arc(sky.x * r, -sky.y * r, sky.moon * r, 0, 2 * Math.PI);
  c.clip('evenodd');
  c.fillStyle = SUN;
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fill();
  c.restore();
}

/** A time beside it, on that side. */
function time(
  c: CanvasRenderingContext2D,
  said: string,
  p: Point,
  r: number,
  to: Point,
  wide: number,
  high: number,
  big = false,
) {
  c.font = `700 ${big ? 19 : 15}px 'Familjen Grotesk Variable', 'Readex Pro Variable', sans-serif`;
  const [w, h] = [c.measureText(said).width + 18, big ? 30 : 25];
  const box = (v: Point) => {
    const long = Math.max(0.001, Math.hypot(v.x, v.y));
    const [x, y] = [v.x / long, v.y / long];
    const far = r + 8 + (Math.abs(x) * w) / 2 + (Math.abs(y) * h) / 2;
    return { x: p.x + x * far, y: p.y + y * far };
  };
  let at = box(to);
  // At an edge of the screen it goes to the side where there is room.
  const [x, y] = [(wide - w) / 2 - 4, (high - h) / 2 - 4];
  if (Math.abs(at.x - wide / 2) > x || Math.abs(at.y - high / 2) > y) {
    at = box({ x: p.x > wide / 2 ? -1 : 1, y: 0 });
    if (Math.abs(p.y - high / 2) < high / 2) at.y = Math.max(high / 2 - y, Math.min(high / 2 + y, at.y));
  }
  c.fillStyle = big ? SUN : PAPER;
  c.beginPath();
  c.roundRect(at.x - w / 2, at.y - h / 2, w, h, h / 2);
  c.fill();
  c.fillStyle = INK;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(said, at.x, at.y + 1);
}

/** Turn the phone this way. */
function arrow(c: CanvasRenderingContext2D, to: number, w: number, h: number) {
  const far = Math.min(w, h) / 2 - 56;
  c.save();
  c.translate(w / 2 + Math.sin(to) * far, h / 2 - Math.cos(to) * far);
  c.rotate(to);
  c.fillStyle = SUN;
  c.beginPath();
  c.arc(0, 0, 32, 0, 7);
  c.fill();
  c.beginPath();
  c.moveTo(0, 13);
  c.lineTo(0, -12);
  c.moveTo(-10, -2);
  c.lineTo(0, -12);
  c.lineTo(10, -2);
  stroke(c, 4.5, INK);
  c.restore();
}
