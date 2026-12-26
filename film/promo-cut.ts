// What comes when in the film for elsewhere, in seconds. The picture and the sound both go by it: 120 beats a minute.
export type Shot = {
  kind: 'street' | 'hill' | 'map' | 'end';
  len: number;
  /** When the last light goes. Without it, it is dark already. */
  dark?: number;
  /** When one starts to move out from behind what is in the way, and when the Sun comes out. */
  go?: number;
  out?: number;
};
export const CUT: Shot[] = [
  { kind: 'street', len: 4.5, dark: 1, go: 2, out: 2.5 },
  { kind: 'hill', len: 4.5, dark: 3, go: 1, out: 2 },
  { kind: 'map', len: 4, go: 1, out: 2 },
  { kind: 'end', len: 4.5 },
];
export const STARTS = CUT.map((_, i) => CUT.slice(0, i).reduce((sum, s) => sum + s.len, 0));
export const SECONDS = CUT.reduce((sum, s) => sum + s.len, 0);
