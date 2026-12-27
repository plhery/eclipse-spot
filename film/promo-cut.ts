// What comes when in the film for elsewhere, in seconds. The picture and the sound both go by it: 120 beats a minute.
export type Shot = {
  kind: 'street' | 'hill' | 'map' | 'stop' | 'end';
  len: number;
  /** When the last light goes. Without it, it is dark already. */
  dark?: number;
  /** When one starts to move out from behind what is in the way, and when the Sun comes out. */
  go?: number;
  out?: number;
  /** Which of the quick ones. */
  at?: number;
};
export const CUT: Shot[] = [
  { kind: 'street', len: 3.5, dark: 1, go: 1.5, out: 2 },
  { kind: 'hill', len: 3.5, go: 0.25, out: 1.5, dark: 2 },
  { kind: 'map', len: 3, go: 0.75, out: 1.5 },
  { kind: 'stop', len: 0.5, at: 0 },
  { kind: 'stop', len: 0.5, at: 1 },
  { kind: 'stop', len: 0.5, at: 2 },
  { kind: 'end', len: 4.5 },
];
export const STARTS = CUT.map((_, i) => CUT.slice(0, i).reduce((sum, s) => sum + s.len, 0));
export const SECONDS = CUT.reduce((sum, s) => sum + s.len, 0);
/** How long one shot takes to become the next: through the black Sun, by a turn of the head, by the map coming up and falling away. */
export const DIVE = 0.3;
export const WHIP = 0.2;
export const FALL = 0.2;
/** At the end: when the letters come out of the Sun, when the address does, and how long before the end the light is back. */
export const END = { word: 0.5, line: 0.75, address: 1.25, light: 1.6 };
