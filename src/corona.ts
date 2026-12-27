// The Sun when it is gone: its pale crown, and the last spark of light at the rim.
import { clamp, mix } from './scene.ts';

/** How far it reaches, in Suns. */
const REACH = 5;
let kept: { size: number; canvas: HTMLCanvasElement } | null = null;

/** Soft streamers, longer to the sides than over the poles. Nobody knows before the day what it will look like. */
export function streamers(r: number) {
  const size = Math.ceil(r * REACH * 2);
  const data = new Uint8ClampedArray(size * size * 4);
  const wave = (a: number, n: number, by: number) => Math.cos(a * n + by);
  for (let j = 0, k = 0; j < size; j++)
    for (let i = 0; i < size; i++, k += 4) {
      const [x, y] = [(i + 0.5 - size / 2) / r, (j + 0.5 - size / 2) / r];
      const d = Math.hypot(x, y);
      if (d > REACH) continue;
      const a = Math.atan2(y, x) + 0.35;
      const ray =
        0.6 +
        0.17 * wave(a, 2, 0.2) +
        0.12 * wave(a, 5, 1.1) +
        0.09 * wave(a, 9, 2.6) +
        0.05 * wave(a, 17, 0.7 + d * 0.3) +
        0.035 * wave(a, 31, 4 - d * 0.4);
      const out = Math.max(0, d - 0.97);
      const light = Math.exp(-out * 5.2) + 0.72 * Math.exp((-out * 1.4) / (ray * 1.25));
      const edge = clamp((REACH - d) / 1.6, 0, 1);
      const warm = clamp(out / 1.7, 0, 1);
      data[k] = 255;
      data[k + 1] = mix(252, 224, warm);
      data[k + 2] = mix(240, 184, warm);
      data[k + 3] = 255 * clamp(light, 0, 1) * edge;
    }
  return { size, data };
}
function crown(r: number) {
  const size = Math.ceil(r * REACH * 2);
  if (kept?.size === size) return kept.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d')!.putImageData(new ImageData(streamers(r).data, size), 0, 0);
  kept = { size, canvas };
  return canvas;
}

export function drawCrown(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  sharp: number,
  much: number,
) {
  const canvas = crown(r * sharp);
  const half = r * REACH;
  c.globalAlpha = much;
  c.drawImage(canvas, x - half, y - half, half * 2, half * 2);
  c.globalAlpha = 1;
}

/** The last of the Sun between two mountains of the Moon, or the first. `towards`: where on the rim. */
export function drawSpark(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  towards: number,
  much: number,
) {
  const [px, py] = [x + Math.cos(towards) * r * 0.98, y - Math.sin(towards) * r * 0.98];
  c.save();
  c.globalCompositeOperation = 'lighter';
  const far = r * (1.2 + 2.6 * much);
  const shine = (reach: number, stops: [number, string][]) => {
    const glow = c.createRadialGradient(px, py, 0, px, py, reach);
    for (const [at, color] of stops) glow.addColorStop(at, color);
    c.fillStyle = glow;
    c.fillRect(px - reach, py - reach, reach * 2, reach * 2);
  };
  // The Moon in front stays black, whatever shines behind it.
  c.save();
  c.beginPath();
  c.rect(px - far, py - far, far * 2, far * 2);
  c.arc(x, y, r, 0, 7);
  c.clip('evenodd');
  shine(far, [
    [0, `rgb(255 246 214 / ${much})`],
    [0.12, `rgb(255 236 190 / ${0.7 * much})`],
    [0.32, `rgb(255 214 140 / ${0.28 * much})`],
    [1, 'rgb(255 190 100 / 0)'],
  ]);
  c.restore();
  shine(r * 0.62 * much + 0.01, [
    [0, 'rgb(255 253 244)'],
    [0.45, 'rgb(255 250 230 / 0.85)'],
    [1, 'rgb(255 236 190 / 0)'],
  ]);
  // Four thin rays, as any eye or lens makes them.
  for (const [turn, long] of [
    [0, 1],
    [Math.PI / 2, 1],
    [Math.PI / 4, 0.5],
    [-Math.PI / 4, 0.5],
  ]) {
    const [l, thin] = [far * 1.1 * long, r * 0.07 * much];
    c.save();
    c.translate(px, py);
    c.rotate(turn + 0.2);
    c.fillStyle = `rgb(255 244 210 / ${0.75 * much})`;
    c.beginPath();
    c.moveTo(-l, 0);
    c.quadraticCurveTo(0, -thin, l, 0);
    c.quadraticCurveTo(0, thin, -l, 0);
    c.fill();
    c.restore();
  }
  c.restore();
}
