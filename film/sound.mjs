// The sound of the film for elsewhere, made from nothing: sines and noise, no recording and nobody's music.
//   node film/sound.mjs sound.wav
// It reads the same cut as the picture: birds in the light, a breath when it goes, crickets in the dark.
import { writeFileSync } from 'node:fs';
import { CUT, DIVE, END, FALL, SECONDS, STARTS, WHIP } from './promo-cut.ts';

const [file = 'sound.wav'] = process.argv.slice(2);
const RATE = 48000;
const size = Math.round(SECONDS * RATE);
const dry = [new Float32Array(size), new Float32Array(size)];
const wet = [new Float32Array(size), new Float32Array(size)];

let seed = 7;
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const between = (a, b) => a + random() * (b - a);
const hz = (note) => 440 * 2 ** ((note - 69) / 12);
const TAU = Math.PI * 2;

/** One sound: `f(s)` for `len` seconds from `at`, `pan` from -1 to 1, `room` of it into the echo. */
function put(at, len, gain, pan, room, f) {
  const from = Math.round(at * RATE);
  const [l, r] = [Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)];
  for (let i = Math.max(0, -from); i < len * RATE && from + i < size; i++) {
    const v = f(i / RATE) * gain;
    dry[0][from + i] += v * l;
    dry[1][from + i] += v * r;
    wet[0][from + i] += v * l * room;
    wet[1][from + i] += v * r * room;
  }
}
const swell = (s, up, len, down) => Math.min(1, s / up) * Math.min(1, Math.max(0, (len - s) / down));

/** A small wooden box with metal tongues. */
const pluck = (at, note, gain = 0.16, pan = 0) => {
  const f = hz(note);
  put(at, 1.6, gain * 1.5, pan, 0.45, (s) => {
    const hit = Math.min(1, s / 0.002);
    return (
      hit *
      (Math.sin(TAU * f * s) * Math.exp(-s * 4.2) +
        0.35 * Math.sin(TAU * f * 2 * s) * Math.exp(-s * 8) +
        0.22 * Math.sin(TAU * f * 5.4 * s) * Math.exp(-s * 26))
    );
  });
};
/** The light goes: a breath and one soft note, no blow. */
const hush = (at, notes, gain = 0.12) => {
  air(at - 0.12, 0.5, 0.45, 300, 1500, 0.3, -0.3);
  notes.forEach((note, k) => pluck(at + k * 0.03, note, gain, k ? 0.3 : -0.3));
};
/** Air: noise that opens and closes, from one side to the other. */
const air = (at, len, gain, low, high, from = -0.8, to = 0.8) => {
  let [a, b] = [0, 0];
  for (const side of [-1, 1])
    put(at, len, gain, side * 0.8, 0.3, (s) => {
      const x = s / len;
      const k = 1 - Math.exp((-TAU * (low + (high - low) * Math.sin(Math.PI * x) ** 2)) / RATE);
      a += k * (random() * 2 - 1 - a);
      b += k * (a - b);
      const where = from + (to - from) * x;
      return b * Math.sin(Math.PI * x) ** 2 * (0.5 + 0.5 * side * where);
    });
};
const sparkle = (at, len, gain = 0.03) => {
  for (let k = 0; k < len * 7; k++)
    pluck(
      at + between(0, len),
      [86, 90, 93, 95, 98, 102][Math.floor(random() * 6)],
      gain * between(0.3, 1),
      between(-1, 1),
    );
};
/** Birds, as long as there is light. */
function birds(at, len, gain = 0.05) {
  put(at, len, gain, 0, 0, (s) => (random() * 2 - 1) * 0.08 * swell(s, 0.05, len, 0.05));
  for (let t = at + between(0, 0.06); t < at + len - 0.08; t += between(0.12, 0.3)) {
    const [pan, base, way] = [between(-0.9, 0.9), between(3000, 4700), random() < 0.5 ? 1 : -1];
    const many = 1 + Math.floor(random() * 4);
    for (let k = 0; k < many; k++) {
      const from = t + k * 0.07;
      const long = Math.min(0.055, at + len - from);
      if (long < 0.02) break;
      let turn = 0;
      put(from, long, gain * between(2, 4), pan, 0.35, (s) => {
        turn += (TAU * (base + way * 900 * Math.sin((s / long) * Math.PI))) / RATE;
        return Math.sin(turn) * Math.sin((Math.PI * s) / long);
      });
    }
  }
}
function crickets(at, len, gain = 0.011) {
  for (const [f, pan, wait] of [
    [4310, -0.8, 0.52],
    [4740, 0.75, 0.61],
  ])
    for (let t = at + between(0, 0.2); t < at + len - 0.12; t += wait)
      put(t, 0.11, gain, pan, 0.25, (s) => Math.sin(TAU * f * s) * Math.sin(TAU * 13.6 * s) ** 2);
}
const step = (at, gain = 0.3, pan = 0) => {
  let low = 0;
  put(at, 0.14, gain, pan, 0.12, (s) => {
    low += 0.09 * (random() * 2 - 1 - low);
    return (low * 2.4 + 0.5 * Math.sin(TAU * 92 * s)) * Math.exp(-s * 38) * Math.min(1, s / 0.003);
  });
};
const wind = (at, len, gain = 0.5) => air(at, len, gain, 260, 1100, -0.5, 0.5);

/** A finger on wood: something has come to its place. */
const tok = (at, gain = 0.2, pan = 0) =>
  put(at, 0.09, gain, pan, 0.2, (s) => {
    const hit = Math.min(1, s / 0.0015);
    return hit * (Math.sin(TAU * 620 * s) + 0.4 * Math.sin(TAU * 1510 * s)) * Math.exp(-s * 75);
  });
/** A word comes in: two or three notes that belong together, nearly at once. */
const word = (at, notes, gain = 0.13) =>
  notes.forEach((note, k) => pluck(at + k * 0.045, note, gain, (k - 1) * 0.4));

// No music under it: nothing goes on, nothing climbs, no beat below. Only what one sees, and a few friendly notes in D.
CUT.forEach(({ kind, len, dark, go, out, at: which }, i) => {
  const at = STARTS[i];
  const end = at + len;
  const open = at + out;
  if (kind === 'street') {
    birds(at, dark, 0.055);
    tok(at + 0.02, 0.22, -0.2);
    tok(at + 0.2, 0.16, 0.3);
    hush(at + dark, [62, 69]);
    crickets(at + dark + 0.15, len - dark - 0.3, 0.009);
    // Round the corner.
    for (const [k, t] of [0, 0.25, 0.5, 0.85, 1.25].entries())
      step(at + go + t, k > 2 ? 0.24 : 0.45, k % 2 ? 0.25 : -0.25);
    air(at + go - 0.1, 0.9, 0.5, 200, 2600, 0.6, -0.6);
    word(open + 0.2, [74, 78, 81]);
    sparkle(open + 0.05, 1, 0.03);
    air(end - DIVE - 0.1, DIVE + 0.35, 0.75, 250, 3200, 0, 0);
  } else if (kind === 'hill') {
    wind(at - 0.05, 1.7, 0.5);
    // It never stops up there: no hole before the light goes.
    wind(at + 0.7, 2.5, 0.42);
    tok(at + 0.3, 0.22, -0.2);
    air(at + go, out - go, 0.35, 250, 1500, 0, 0);
    hush(at + dark, [67, 74], 0.09);
    word(at + dark + 0.06, [79, 83, 86], 0.1);
    sparkle(at + dark, 1.2, 0.035);
    air(end - WHIP - 0.12, WHIP + 0.4, 0.95, 300, 3800, 0.9, -0.9);
  } else if (kind === 'map') {
    tok(at + 0.14, 0.24, 0);
    word(at + 0.24, [74, 81], 0.1);
    crickets(at + 0.3, len - 0.4, 0.008);
    for (const [k, t] of [0, 0.3, 0.6, 0.95, 1.35, 1.8].entries())
      step(at + go + t, k > 2 ? 0.2 : 0.32, k % 2 ? 0.25 : -0.25);
    air(open - 0.35, 0.8, 0.4, 200, 2400, -0.6, 0.6);
    word(open + 0.1, [78, 81, 86]);
    sparkle(open + 0.05, 1, 0.03);
    air(end - FALL - 0.05, FALL + 0.2, 0.6, 250, 2600, 0, 0);
  } else if (kind === 'stop') {
    tok(at, 0.26, which - 1);
    word(at, [[81, 86], [78, 83], [74, 81]][which], 0.12); // prettier-ignore
    air(at - 0.09, 0.26, 0.5, 400, 3000, which % 2 ? 0.7 : -0.7, which % 2 ? -0.7 : 0.7);
  } else {
    air(at - 0.3, 1.2, 0.6, 200, 2200, 0, 0);
    crickets(at + 0.3, len - 0.5, 0.012);
    // Air under it, as on a hill at night.
    wind(at + 0.6, len - 0.4, 0.22);
    word(at + END.word, [74, 78, 81, 86], 0.15);
    sparkle(at + END.word, 1.4, 0.032);
    // Home, and that was all.
    word(at + END.address, [81, 78, 74], 0.1);
    pluck(at + END.address + 0.5, 62, 0.12);
    // The light comes back.
    word(end - END.light + 0.15, [86, 90, 93], 0.07);
    sparkle(end - END.light, 0.9, 0.03);
    air(end - 1.3, 1.3, 0.35, 300, 3000);
    birds(end - END.light + 0.3, END.light - 0.3, 0.05);
  }
});

/** A big quiet room: what goes in comes back from many walls. */
function echo(input, walls) {
  const out = new Float32Array(size);
  for (const [gap, back] of walls) {
    const n = Math.round(gap * RATE);
    const line = new Float32Array(n);
    let low = 0;
    for (let i = 0; i < size; i++) {
      const v = line[i % n];
      low += 0.35 * (v - low);
      line[i % n] = input[i] + low * back;
      out[i] += v / walls.length;
    }
  }
  for (const gap of [0.0051, 0.0017]) {
    const n = Math.round(gap * RATE);
    const line = new Float32Array(n);
    for (let i = 0; i < size; i++) {
      const v = line[i % n];
      const x = out[i] + v * 0.6;
      line[i % n] = x;
      out[i] = v - x * 0.6;
    }
  }
  return out;
}
const room = [
  echo(wet[0], [[0.0297, 0.86], [0.0371, 0.84], [0.0411, 0.83], [0.0437, 0.82]]), // prettier-ignore
  echo(wet[1], [[0.0313, 0.86], [0.0359, 0.84], [0.0427, 0.83], [0.0449, 0.82]]), // prettier-ignore
];

const data = Buffer.alloc(44 + size * 4);
data.write('RIFF', 0);
data.writeUInt32LE(36 + size * 4, 4);
data.write('WAVEfmt ', 8);
data.writeUInt32LE(16, 16);
data.writeUInt16LE(1, 20);
data.writeUInt16LE(2, 22);
data.writeUInt32LE(RATE, 24);
data.writeUInt32LE(RATE * 4, 28);
data.writeUInt16LE(4, 32);
data.writeUInt16LE(16, 34);
data.write('data', 36);
data.writeUInt32LE(size * 4, 40);
const LOUD = 2.1;
for (let i = 0; i < size; i++) {
  const edge = Math.min(1, i / 240, (size - 1 - i) / 240);
  for (const side of [0, 1]) {
    const v = Math.tanh((dry[side][i] + room[side][i] * 0.9) * LOUD) * 0.89 * edge;
    data.writeInt16LE(Math.round(v * 32767), 44 + i * 4 + side * 2);
  }
}
writeFileSync(file, data);
