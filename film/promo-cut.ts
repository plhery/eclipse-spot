// What comes when in the film for elsewhere, in seconds. The picture and the sound both go by it: 120 beats a minute.
export type Shot =
  | { kind: 'out'; len: number }
  | { kind: 'map'; len: number }
  | { kind: 'place'; len: number; at: number }
  | { kind: 'wall'; len: number }
  | { kind: 'end'; len: number };

const places = (list: number[]): Shot[] => list.map((at) => ({ kind: 'place', len: 2, at }));
/** Two ways to begin. */
export const CUTS: Record<string, Shot[]> = {
  /** The light goes out. */
  out: [
    { kind: 'out', len: 3 },
    { kind: 'map', len: 3 },
    ...places([0, 2, 3, 4, 5]),
    { kind: 'wall', len: 4 },
    { kind: 'end', len: 5 },
  ],
  /** The wrong spot. */
  wall: [
    { kind: 'wall', len: 4 },
    { kind: 'map', len: 3 },
    ...places([0, 1, 2, 3, 4, 5]),
    { kind: 'end', len: 5 },
  ],
};
/** When the last light goes, in each kind of shot. */
export const DARK = { out: 1, place: 0.5, wall: 1.25 };
/** When one steps out from behind the wall. */
export const STEP = [2, 3] as const;
export const startsOf = (cut: Shot[]) =>
  cut.map((_, i) => cut.slice(0, i).reduce((sum, s) => sum + s.len, 0));
