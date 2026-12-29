// What comes when in the film for elsewhere, in seconds. The picture and the sound both go by it: 120 beats a minute.
export type Shot = {
  kind: 'check' | 'phone' | 'end';
  len: number;
  /** Which of the places. */
  at?: number;
  /** When the last light goes. Without it, it is dark already. */
  dark?: number;
  /**
   * When a finger starts to pull the map, and when the Sun comes out. Without the first, the Sun is out from the start.
   * With the phone: when it comes up, and when the Sun's path stands still in it.
   */
  go?: number;
  out?: number;
};
export const CUT: Shot[] = [
  { kind: 'check', at: 0, len: 2.5, dark: 0.5, go: 0.75, out: 1.35 },
  { kind: 'check', at: 1, len: 1.5, out: 0.5 },
  { kind: 'check', at: 2, len: 1.5, go: 0.4, out: 0.9 },
  { kind: 'check', at: 3, len: 1.5, go: 0.4, out: 0.9 },
  { kind: 'phone', len: 3, go: 0.4, out: 1.25 },
  { kind: 'end', len: 3 },
];
export const STARTS = CUT.map((_, i) => CUT.slice(0, i).reduce((sum, s) => sum + s.len, 0));
export const SECONDS = CUT.reduce((sum, s) => sum + s.len, 0);
/** How long one place takes to go, and the next to come: the map runs on down, and the town sinks and another one rises. */
export const GO = 0.2;
export const COME = 0.32;
/** How long the map takes to fall away before the street. */
export const FALL = 0.25;
/** How long the way takes from the phone into the Sun on it. */
export const DIVE = 0.3;
/** At the end: when all of the words are there, and how long before the end the light is back. */
export const END = { word: 0.35, light: 1 };
