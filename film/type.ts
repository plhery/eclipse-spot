// Words made of letters that move one by one.
import { el, part } from './kit';

const TAU = Math.PI * 2;
/** From 0 to 1, a little too far, and back. */
export const spring = (s: number, quick = 2.2, calm = 9) =>
  s <= 0 ? 0 : 1 - Math.exp(-calm * s) * Math.cos(TAU * quick * s);
/** 1 when something hits, gone soon after. */
export const kick = (s: number, calm = 9) => (s < 0 ? 0 : Math.exp(-calm * s));

/** The time of the picture being made, and how long until the next of the many it is made of. */
export const shutter = { t: 0, step: 0 };
let smears = 0;
/** Draws what flies to the side out along its way, so that many pictures of it are one. */
export class Smear {
  private readonly blur: SVGFEGaussianBlurElement;
  readonly name = `smear-${smears++}`;
  private was: { t: number; x: number[] } = { t: -1, x: [] };
  constructor() {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<svg width="0" height="0" style="position:absolute"><filter id="${this.name}" x="-20%" width="140%" y="-400%" height="900%"><feGaussianBlur/></filter></svg>`,
    );
    this.blur = document.querySelector(`#${this.name} feGaussianBlur`)!;
  }
  /** Where its parts are, in pixels. What to put into the filter. */
  at(...x: number[]) {
    const { was } = this;
    const [gone, far] = [shutter.t - was.t, Math.max(0, ...x.map((v, i) => Math.abs(v - was.x[i]) || 0))];
    this.was = { t: shutter.t, x };
    const by = gone > 0 && gone < 0.05 ? (far / gone) * shutter.step * 0.45 : 0;
    if (by < 0.4) return '';
    this.blur.setAttribute('stdDeviation', `${by.toFixed(2)} 0`);
    return `url(#${this.name})`;
  }
}

/** Where a letter is, in parts of its own size; how large, how far turned (degrees), how clear. */
export type Pose = { x?: number; y?: number; size?: number; tall?: number; lean?: number; seen?: number };
export const REST: Pose = {};

export class Word {
  readonly box: HTMLElement;
  readonly letters: HTMLElement[] = [];
  /** The size of the type, in pixels. */
  readonly em: number;
  private readonly smear = new Smear();
  /** `whole`: letters that belong together stay together. */
  constructor(into: HTMLElement, text: string, name: string, whole = false) {
    this.box = el('p', 'visibility:hidden', into, name);
    this.box.textContent = text;
    this.em = parseFloat(getComputedStyle(this.box).fontSize);
    const node = this.box.firstChild!;
    const from = this.box.getBoundingClientRect();
    const range = document.createRange();
    const at: [string, number, number][] = [];
    for (const { 0: bit, index } of text.matchAll(whole ? /\S+/gu : /\S/gu)) {
      range.setStart(node, index);
      range.setEnd(node, index + bit.length);
      const { left, top } = range.getBoundingClientRect();
      at.push([bit, left - from.left, top - from.top]);
    }
    for (const [bit, left, top] of at) {
      const e = el('i', `left:${left}px;top:${top}px`, this.box);
      e.textContent = bit;
      this.letters.push(e);
    }
    this.box.style.color = 'transparent';
  }
  /** Puts every letter where `pose` says. */
  show(pose: (i: number, n: number) => Pose, color?: (i: number) => string) {
    this.box.style.visibility = 'visible';
    const at: number[] = [];
    this.letters.forEach((e, i) => {
      const { x = 0, y = 0, size = 1, tall = 1, lean = 0, seen = 1 } = pose(i, this.letters.length);
      e.style.transform = `translate(${x * this.em}px, ${y * this.em}px) rotate(${lean}deg) scale(${size * (2 - tall)}, ${size * tall})`;
      e.style.opacity = String(seen);
      if (color) e.style.color = color(i);
      if (seen) at[i] = x * this.em;
    });
    const smear = this.smear.at(...at);
    this.box.style.filter = smear && `${smear} var(--shade)`;
  }
  hide() {
    this.box.style.visibility = 'hidden';
    this.box.style.filter = '';
  }
  /** The middle of a letter in the picture. */
  middle(i: number) {
    const e = this.letters[i];
    const kept = e.style.transform;
    e.style.transform = '';
    const { left, top, width, height } = e.getBoundingClientRect();
    e.style.transform = kept;
    return { x: left + width / 2, y: top + height / 2, width };
  }
}

/** Falls into place and lands heavily; the last one, the full stop, jumps again. */
export const drop =
  (t: number, at: number, gap = 0.024) =>
  (i: number, n: number): Pose => {
    const s = t - at - i * gap;
    const fall = 0.15;
    const last = i === n - 1;
    if (s < 0) return { seen: 0 };
    if (s < fall) return { y: -1.7 * (1 - (s / fall) ** 2), lean: (i % 2 ? 7 : -7) * (1 - s / fall), seen: part(s, 0, 0.05) }; // prettier-ignore
    const after = s - fall;
    const again = last ? 0.55 : 0.1;
    const hop = last ? 0.3 : 0.16;
    const k = after / hop;
    return { y: k < 1 ? -again * 4 * k * (1 - k) : 0, tall: 1 - 0.22 * kick(after, 16) };
  };
/** Jumps up from below, a little too high. `calm`: the more, the less so. */
export const jump =
  (t: number, at: number, gap = 0.032, calm = 8.5) =>
  (i: number): Pose => {
    const s = t - at - i * gap;
    if (s < 0) return { seen: 0 };
    const k = spring(s, 2.3, calm);
    return { y: 1.15 * (1 - k), lean: 10 * (1 - k), size: 0.55 + 0.45 * k, seen: part(s, 0, 0.05) };
  };
/** Comes from close by and stops at once. */
export const slam =
  (t: number, at: number) =>
  (i: number, n: number): Pose => {
    const s = t - at;
    if (s < 0) return { seen: 0 };
    const k = spring(s, 2.6, 17);
    const far = i - (n - 1) / 2;
    return {
      x: far * 0.95 * (1 - k),
      size: 1 + 1.7 * (1 - k),
      lean: far * -2.5 * (1 - k),
      seen: part(s, 0, 0.03),
    };
  };
/** Thrown out of the picture by what grows behind it. */
export const fling =
  (t: number, len = 0.2) =>
  (i: number, n: number): Pose => {
    const k = part(t, 0, len) ** 2;
    const far = i - (n - 1) / 2;
    return { x: far * 0.9 * k, y: 2.6 * k, size: 1 + 1.1 * k, lean: far * 7 * k, seen: 1 - part(k, 0.5, 1) };
  };
/** Two at once: one after the other has begun. */
export const and =
  (a: (i: number, n: number) => Pose, b: (i: number, n: number) => Pose) =>
  (i: number, n: number): Pose => {
    const [p, q] = [a(i, n), b(i, n)];
    return {
      x: (p.x ?? 0) + (q.x ?? 0),
      y: (p.y ?? 0) + (q.y ?? 0),
      size: (p.size ?? 1) * (q.size ?? 1),
      tall: (p.tall ?? 1) * (q.tall ?? 1),
      lean: (p.lean ?? 0) + (q.lean ?? 0),
      seen: (p.seen ?? 1) * (q.seen ?? 1),
    };
  };
/** Left behind by the camera. `way`: which side it goes to. */
export const leave =
  (t: number, at: number, way: number, len = 0.22) =>
  (i: number): Pose => {
    const k = part(t, at + i * 0.008, at + len + i * 0.008);
    return { x: way * 9 * k * k * k, seen: 1 - part(k, 0.8, 1) };
  };
