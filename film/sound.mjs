// The sound of the film for elsewhere, made from nothing: sines and noise, no recording and nobody's music.
//   node film/sound.mjs out sound.wav
// It reads the same cut as the picture: birds in the light, a thud and a chord when it goes, crickets in the dark.
import { writeFileSync } from 'node:fs';
import { CUTS, DARK, startsOf, STEP } from './promo-cut.ts';

const [name = 'out', file = 'sound.wav'] = process.argv.slice(2);
const cut = CUTS[name];
const starts = startsOf(cut);
const seconds = starts.at(-1) + cut.at(-1).len;
const RATE = 48000;
const size = Math.round(seconds * RATE);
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
/** Many soft voices, a little apart. */
const chord = (at, len, notes, gain = 0.05, up = 0.06) => {
  for (const note of notes)
    for (const [cents, pan] of [
      [-6, -0.7],
      [0, 0],
      [7, 0.7],
    ]) {
      const f = hz(note + cents / 100);
      const phase = random() * TAU;
      put(at, len, note < 48 ? gain * 0.7 : gain, pan, 0.6, (s) => {
        const slow = 1 + 0.12 * Math.sin(TAU * 0.7 * s + phase);
        return (
          swell(s, up, len, 0.5) *
          slow *
          (Math.sin(TAU * f * s + phase) +
            0.3 * Math.sin(TAU * 2 * f * s) +
            0.12 * Math.sin(TAU * 3 * f * s + phase))
        );
      });
    }
};
const thud = (at, gain = 0.6) => {
  let turn = 0;
  put(at, 1.3, gain, 0, 0.12, (s) => {
    turn += (TAU * (44 + 62 * Math.exp(-s * 22))) / RATE;
    return Math.sin(turn) * Math.exp(-s * 4.2) * Math.min(1, s / 0.004);
  });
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
/** Runs up through a chord, two to a beat. */
const run = (at, to, notes, gain = 0.12, first = 0) => {
  for (let k = 0; at + k * 0.25 < to - 0.01; k++)
    pluck(at + k * 0.25, notes[(k + first) % notes.length], gain * (k % 2 ? 0.75 : 1), k % 2 ? 0.35 : -0.35);
};

const CHORDS = {
  D: [38, 50, 57, 64, 66],
  G: [43, 50, 59, 62, 69],
  A: [45, 52, 59, 61, 64],
  Bm: [47, 54, 57, 62, 66],
  Fm: [42, 50, 57, 62, 69],
  Em: [40, 52, 55, 62, 66],
};
const RUNS = {
  D: [74, 78, 81, 86, 81, 78],
  G: [74, 79, 83, 86, 83, 79],
  A: [73, 76, 81, 85, 81, 76],
  Bm: [74, 78, 83, 86, 83, 78],
  Fm: [74, 78, 81, 86, 81, 78],
  Em: [71, 76, 79, 83, 79, 76],
};
/** Each place its chord; the last one leads home. */
const WAY = { 5: ['G', 'Fm', 'Bm', 'G', 'A'], 6: ['G', 'Fm', 'Em', 'Bm', 'G', 'A'] };
const many = cut.filter((s) => s.kind === 'place').length;
let next = 0;

cut.forEach((shot, i) => {
  const at = starts[i];
  const end = at + shot.len;
  if (shot.kind === 'out') {
    birds(at, DARK.out, 0.06);
    air(at + 0.35, 0.8, 0.5, 200, 2600);
    thud(at + DARK.out, 0.75);
    chord(at + DARK.out, end - at - DARK.out + 0.4, CHORDS.D, 0.055);
    sparkle(at + DARK.out + 0.1, 1.4);
    crickets(at + DARK.out + 0.3, end - at - DARK.out - 0.3);
    pluck(at + DARK.out + 0.25, 74, 0.2, -0.2);
    pluck(at + DARK.out + 0.5, 81, 0.2, 0.2);
    pluck(at + DARK.out + 1, 78, 0.16);
  } else if (shot.kind === 'map') {
    const half = at + shot.len / 2;
    air(at - 0.1, shot.len + 0.2, 0.7, 150, 1500, -1, 1);
    chord(at, shot.len / 2 + 0.3, CHORDS.Bm, 0.04);
    chord(half, shot.len / 2 + 0.3, CHORDS.G, 0.04);
    run(at, half, RUNS.Bm);
    run(half, end, RUNS.G, 0.13, 1);
    for (let t = at; t < end; t += 0.5) thud(t, 0.16);
  } else if (shot.kind === 'place') {
    const key = WAY[many][next++];
    const dark = at + DARK.place;
    birds(at, DARK.place, 0.05);
    pluck(at, RUNS[key][0], 0.15, -0.3);
    pluck(at + 0.25, RUNS[key][1], 0.13, 0.3);
    thud(dark, 0.6);
    chord(dark, end - dark + 0.35, CHORDS[key], 0.05);
    run(dark, end, RUNS[key], 0.13, 2);
    sparkle(dark + 0.1, 0.8, 0.022);
    crickets(dark + 0.2, end - dark - 0.2, 0.009);
  } else if (shot.kind === 'wall') {
    const dark = at + DARK.wall;
    birds(at, DARK.wall, 0.055);
    // Not quite in tune, and dull: one stands behind a house.
    pluck(at + 0.25, 63, 0.24, -0.1);
    pluck(at + 0.5, 57, 0.24, 0.1);
    thud(dark, 0.45);
    chord(dark, at + STEP[0] + 0.7 - dark, [39, 46, 52], 0.045);
    for (const [k, s] of [0.02, 0.27, 0.52, 0.77].entries())
      step(at + STEP[0] + s, 0.5, k % 2 ? 0.25 : -0.25);
    air(at + STEP[0] - 0.1, 1.1, 0.45, 200, 2400, 0.6, -0.6);
    const there = at + STEP[0] + 0.5;
    const key = cut[i + 1]?.kind === 'end' ? 'A' : 'D';
    thud(there, 0.6);
    chord(there, end - there + 0.35, CHORDS[key], 0.055);
    run(there, end, RUNS[key], 0.15);
    sparkle(there, 1.2, 0.03);
    crickets(there + 0.2, end - there - 0.2, 0.009);
  } else {
    air(at - 0.2, 1.4, 0.8, 150, 2800, 0, 0);
    thud(at, 0.5);
    thud(at + 0.75, 0.7);
    chord(at, 1.2, CHORDS.D.slice(0, 3), 0.04, 0.6);
    chord(at + 0.75, shot.len - 1.1, [...CHORDS.D, 69, 74], 0.05);
    [74, 78, 81, 86].forEach((note, k) => pluck(at + 0.75 + k * 0.125, note, 0.2, -0.45 + k * 0.3));
    for (const [t, note] of [
      [1.75, 81],
      [2.25, 78],
      [2.75, 74],
      [3.25, 81],
      [3.75, 86],
    ])
      pluck(at + t, note, 0.12, between(-0.4, 0.4));
    sparkle(at + 0.8, 2.6, 0.03);
    crickets(at + 1, shot.len - 1.8, 0.008);
    // The light comes back.
    air(end - 1.1, 1, 0.4, 200, 3000);
    birds(end - 0.62, 0.62, 0.06);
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
const LOUD = 1.5;
for (let i = 0; i < size; i++) {
  const edge = Math.min(1, i / 240, (size - 1 - i) / 240);
  for (const side of [0, 1]) {
    const v = Math.tanh((dry[side][i] + room[side][i] * 0.9) * LOUD) * 0.89 * edge;
    data.writeInt16LE(Math.round(v * 32767), 44 + i * 4 + side * 2);
  }
}
writeFileSync(file, data);
