import type { Around } from './around';
import type { Day, Hills } from './judge';

/** All that the sky and the map are drawn from. */
export type Scene = {
  around: Around;
  hills: Hills | null;
  day: Day;
  /** Where you stand, in metres, and pixels for each of them. */
  x: number;
  y: number;
  zoom: number;
  /** What is up on the map, in degrees from north. */
  up: number;
  when: number;
  /** Drawn roughly while things move, finely once they rest. */
  busy: boolean;
  /** Among temples and castles, whose walls have no windows. */
  old: boolean;
  /** Whether everything towards the Sun has arrived. */
  ready: boolean;
  /** How far down the buttons reach that lie over the sky, in pixels. */
  roof?: number;
  /** Only passing by, in a film: no room for doubt about how tall things are. */
  sure?: true;
  /** And its own way to frame the sky: degrees below the horizon and in all, how big the Sun is, how much of its way shows, turned to it or to the dark. */
  lens?: {
    below: number;
    span: number;
    disc: number;
    way: number;
    hold: boolean;
    /** A camera that flies: its height above the sea in metres, how far to the side of the dark it looks, and whether something hides the Sun from there. */
    eye?: number;
    turn?: number;
    hid?: boolean;
  };
};

export const RAD = Math.PI / 180;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Somewhere to draw what is not shown itself. An OffscreenCanvas needs iOS 16.4. */
export function sheet(side: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  return canvas.getContext('2d')!;
}
export function fit(canvas: HTMLCanvasElement) {
  const r = Math.min(devicePixelRatio || 1, 2.5);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
    canvas.width = Math.round(w * r);
    canvas.height = Math.round(h * r);
  }
  const c = canvas.getContext('2d')!;
  c.setTransform(r, 0, 0, r, 0, 0);
  return { c, w, h, r };
}

export const [INK, PAPER] = ['#221a3a', '#fff9ee'];
/** Something is in the way: the same mark on the map and in the view. */
export function cross(c: CanvasRenderingContext2D, x: number, y: number) {
  c.fillStyle = INK;
  c.strokeStyle = PAPER;
  c.lineWidth = 3;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(x, y, 11, 0, 7);
  c.fill();
  c.stroke();
  c.beginPath();
  for (const k of [-4, 4]) {
    c.moveTo(x - 4, y - k);
    c.lineTo(x + 4, y + k);
  }
  c.stroke();
}
