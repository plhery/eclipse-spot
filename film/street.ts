// The street of street.py, and a phone held up in it: its screen shows the same street, and the site's own path of the
// Sun over it, so that it is a window with something written on the glass.
import '@fontsource-variable/familjen-grotesk';
import { towards, type Gaze } from '../src/gaze';
import { dayAt } from '../src/judge';
import { paint, wayOf } from '../src/lookup';
import { fit } from '../src/scene';
import { el, eclipseOf, type Spot } from './kit';
import './street.css';
import picture from './street.webp';

/** What the picture holds, in degrees: so far to either side, and up and down. */
const [LON, LOW, TOP] = [60, -38, 82];
/** `right`: how far the best Sun stands to the right of the middle of the street, in degrees. */
export type Morning = { date: string; spot: Spot; zone: string; right: number };
const RAD = Math.PI / 180;

const DOTS = `#version 300 es
in vec2 at; void main() { gl_Position = vec4(at, 0, 1); }`;
const LENS = `#version 300 es
precision highp float;
uniform sampler2D pano; uniform vec2 size, middle; uniform float focal, up, side, rich;
out vec4 ink;
void main() {
  vec2 p = (vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) - middle) / focal;
  vec3 v = normalize(vec3(p.x, -p.y, 1.));
  v = vec3(v.x, v.y * cos(up) + v.z * sin(up), v.z * cos(up) - v.y * sin(up));
  vec2 b = degrees(vec2(atan(v.x, v.z), asin(v.y)));
  vec3 c = texture(pano, vec2((b.x + side + ${LON}.) / ${2 * LON}., (${TOP}. - b.y) / ${TOP - LOW}.)).rgb;
  ink = vec4(mix(vec3(dot(c, vec3(.3, .59, .11))), c, rich), 1);
}`;

/** Draws the street into a canvas as a camera sees it that looks `up` and `side` degrees. All else in pixels of the page. */
async function lens(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false })!;
  const program = g.createProgram();
  for (const [kind, text] of [
    [g.VERTEX_SHADER, DOTS],
    [g.FRAGMENT_SHADER, LENS],
  ] as const) {
    // prettier-ignore
    const s = g.createShader(kind)!;
    g.shaderSource(s, text);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? '');
    g.attachShader(program, s);
  }
  g.linkProgram(program);
  g.useProgram(program);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  const image = new Image();
  image.src = picture;
  await image.decode();
  g.bindTexture(g.TEXTURE_2D, g.createTexture());
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, image);
  g.generateMipmap(g.TEXTURE_2D);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  const set = (name: string, ...v: number[]) => {
    const where = g.getUniformLocation(program, name);
    if (v.length > 1) g.uniform2f(where, v[0], v[1]);
    else g.uniform1f(where, v[0]);
  };
  return (w: number, h: number, look: Look, rich = 1) => {
    const d = devicePixelRatio;
    if (canvas.width !== Math.round(w * d)) [canvas.width, canvas.height] = [w * d, h * d].map(Math.round);
    g.viewport(0, 0, canvas.width, canvas.height);
    set('size', canvas.width, canvas.height);
    set('middle', look.x * d, look.y * d);
    set('focal', look.focal * d);
    set('up', look.up * RAD);
    set('side', look.side);
    set('rich', rich);
    g.drawArrays(g.TRIANGLES, 0, 3);
  };
}
type Look = { x: number; y: number; focal: number; up: number; side: number };

/** `wide`: the phone's screen. `says`: the day on it. */
export async function phoneIn(
  film: HTMLElement,
  W: number,
  H: number,
  wide: number,
  says: string,
  { date, spot, zone, right }: Morning,
) {
  const EDGE = 24;
  const world = el('div', `inset:0;transform-origin:0 0`, film, 'street');
  const behind = el(
    'canvas',
    `position:absolute;left:${-EDGE}px;top:${-EDGE}px;width:${W + 2 * EDGE}px;height:${H + 2 * EDGE}px`,
    world,
  );
  el('div', '', world, 'veil');
  const k = wide / 390;
  const high = 844 * k;
  const phone = el('div', `width:${wide}px;height:${high}px;--k:${k}`, world, 'phone');
  const glass = el('div', '', phone, 'glass');
  const seen = el('canvas', `width:${wide}px;height:${high}px`, glass);
  const drawn = el('canvas', `width:${wide}px;height:${high}px`, glass);
  el('b', '', glass).textContent = says;
  el('i', '', glass);
  const [far, near] = [await lens(behind), await lens(seen)];
  // Nothing on the page asks for the letters of the hours.
  await document.fonts.load('700 19px "Familjen Grotesk Variable"');

  const eclipse = eclipseOf(date);
  const { local } = dayAt(eclipse, spot.lat, spot.lon);
  if (local.kind === 'none') throw new Error('No eclipse in the street');
  const path = wayOf(eclipse, local, spot.lat, spot.lon);
  /** Where the street looks. */
  const AXIS = path.best.azimuth - right;
  console.log('The Sun of the street', path.stops.map((s) => `${new Date(s.when).toISOString().slice(11, 16)} ${s.azimuth.toFixed(1)}/${s.altitude.toFixed(1)}`).join(', ')); // prettier-ignore

  return {
    world,
    /** What is written on the glass. */
    drawn,
    /** Where the phone's screen begins, how it leans, how soft the street behind it is; and the camera of all of it. */
    show(x: number, y: number, lean: number, back: number, soft: number, look: Look) {
      world.style.visibility = 'visible';
      far(W + 2 * EDGE, H + 2 * EDGE, { ...look, x: look.x + EDGE, y: look.y + EDGE }, 1.12);
      behind.style.filter = soft ? `blur(${soft}px)` : '';
      phone.style.transform = `translate(${x}px, ${y}px) perspective(${H * 1.4}px) rotateX(${back}deg) rotate(${lean}deg)`;
      near(wide, high, { ...look, x: look.x - x, y: look.y - y }, 1.25);
      const { c, w, h } = fit(drawn);
      c.clearRect(0, 0, w, h);
      c.scale(k, k);
      const gaze: Gaze = {
        held: towards({ azimuth: AXIS + look.side, altitude: look.up }),
        off: 0,
        focal: look.focal / k,
        middle: { x: (look.x - x) / k, y: (look.y - y) / k },
      };
      paint(c, gaze, w / k, h / k, path, zone, 0);
    },
    /** Where the darkest moment is in the picture. */
    best(look: Look) {
      const [a, h] = [(path.best.azimuth - AXIS - look.side) * RAD, path.best.altitude * RAD];
      const v = [Math.cos(h) * Math.sin(a), Math.sin(h), Math.cos(h) * Math.cos(a)];
      const u = look.up * RAD;
      const [y, z] = [v[1] * Math.cos(u) - v[2] * Math.sin(u), v[2] * Math.cos(u) + v[1] * Math.sin(u)];
      return { x: look.x + (look.focal * v[0]) / z, y: look.y - (look.focal * y) / z };
    },
  };
}
export type { Look };
