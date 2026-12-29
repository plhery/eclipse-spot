// The sound of the film for elsewhere, made from nothing: sines and noise, no recording and nobody's music.
//   node film/sound.mjs sound.wav
// It reads the same cut as the picture: birds in the light, a breath when it goes, and in the dark what one hears there.
import { writeFileSync } from 'node:fs';
import { COME, CUT, DIVE, END, FALL, GO, SECONDS, STARTS } from './promo-cut.ts';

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
const wind = (at, len, gain = 0.5) => air(at, len, gain, 260, 1100, -0.5, 0.5);

/** Small waves on sand: one comes, the next one after it. */
const waves = (at, len, gain = 0.5) => {
  air(at - 0.2, 1.5, gain, 200, 2600, -0.7, 0.2);
  air(at + 0.95, len - 0.6, gain * 0.8, 200, 2000, 0.6, -0.4);
};
/** A finger that pulls paper over a table: soft, low, a little uneven. */
const pull = (at, len) => {
  tok(at - 0.1, 0.1, 0.35);
  let [a, b, c] = [0, 0, 0];
  put(at, len, 1.1, 0.2, 0.15, (s) => {
    a += 0.09 * (random() * 2 - 1 - a);
    b += 0.09 * (a - b);
    c += 0.02 * (b - c);
    return (b - c) * swell(s, 0.18, len, 0.3) * (0.7 + 0.3 * Math.sin(TAU * 7 * s + Math.sin(TAU * 2.3 * s)));
  });
};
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
const NOTES = [[74, 78, 81], [78, 81, 86], [79, 83, 86], [81, 86, 90]]; // prettier-ignore
/** The hours of the Sun's path, one after the other, up to the best one. */
const HOURS = [74, 76, 78, 81, 83];
CUT.forEach(({ kind, len, dark, go, out, at: which }, i) => {
  const at = STARTS[i];
  const end = at + len;
  const open = at + out;
  if (kind === 'check') {
    if (dark) {
      birds(at, dark, 0.055);
      tok(at + 0.05, 0.22, -0.2);
      tok(at + 0.28, 0.2, 0.2);
      hush(at + dark, [62, 69]);
      crickets(at + dark + 0.15, len - dark - 0.3, 0.009);
    } else {
      // The next place has come up, and its name lands.
      tok(at + 0.17, 0.26, -0.2);
      tok(at + COME, 0.16, 0.25);
      if (which === 1) waves(at + 0.1, len, 0.5);
      if (which === 2) wind(at - 0.05, len + 0.2, 0.42);
      if (which === 3) crickets(at + 0.2, len - 0.4, 0.01);
    }
    if (go) pull(at + go, out - go + 0.15);
    // There it is.
    word(open, NOTES[which], 0.14);
    sparkle(open + 0.05, 0.9, 0.03);
    // The map runs on, downwards.
    if (CUT[i + 1].kind === 'check')
      air(end - GO - 0.08, GO + COME + 0.1, 0.8, 250, 3400, which % 2 ? 0.5 : -0.5, 0);
    else air(end - FALL - 0.05, FALL + 0.2, 0.6, 250, 2600, 0, 0);
  } else if (kind === 'phone') {
    // Morning again: birds, a hand that lifts something smooth, and the hours light up one by one.
    birds(at + 0.05, len - DIVE - 0.05, 0.05);
    tok(at + 0.17, 0.26, -0.2);
    air(at + go - 0.05, 0.5, 0.5, 400, 3000, 0.3, 0);
    tok(at + go + 0.36, 0.3, 0.1);
    HOURS.forEach((note, k) => pluck(open - 0.4 + k * 0.08, note, 0.075, -0.5 + k * 0.2));
    word(open, [86, 90, 93], 0.13);
    sparkle(open + 0.05, 1.1, 0.03);
    // Into it.
    air(end - DIVE - 0.25, DIVE + 0.4, 1, 200, 4200, 0, 0);
  } else {
    crickets(at + 0.3, len - 0.5, 0.012);
    // Air under it, as on a hill at night.
    wind(at + 0.2, len, 0.22);
    // All of it at once, and that was all.
    [50, 62, 74, 78, 81, 86].forEach((note, k) => pluck(at + END.word, note, 0.11, (k - 2.5) * 0.25));
    tok(at + END.word, 0.3);
    sparkle(at + END.word, 1.2, 0.032);
    // The light comes back.
    word(end - END.light + 0.1, [86, 90, 93], 0.06);
    air(end - END.light, END.light, 0.3, 300, 3000);
    birds(end - END.light + 0.25, END.light - 0.25, 0.05);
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
