import type { Local } from './eclipse';
import { km } from './geo';
import type { Answer } from './judge';
import type { Known } from './words';

/** Whether one sees it from a spot: yes, no, or it hangs on something we can't tell. */
export type Sees = 'yes' | 'no' | 'maybe';
/** A spot somebody has looked at. Kept on their own device, for their own map. */
export type Looked = { date: string; lat: number; lon: number; name?: string; sees: Sees };

const KEY = 'looked-at';
const MOST = 60;
/** Two steps on it is still the same spot, in kilometres. */
const SAME = 0.012;

/** Null where the answer is about something else: no dark there, nobody stands there, or not enough is known. */
export function sees(
  local: Pick<Local, 'dark' | 'edge'>,
  { sight, blind, on }: Pick<Answer, 'sight' | 'blind' | 'on'>,
  known: Known,
): Sees | null {
  if (!local.dark || local.edge || on === 'water' || on === 'tree') return null;
  // Without a map of the houses a hill in the way is all one can be sure of.
  if (known !== 'yes' && known !== 'hills') return null;
  if (sight === 'hidden') return 'no';
  if (known === 'hills') return null;
  return sight === 'clear' && !blind && on === 'ground' ? 'yes' : 'maybe';
}

function all(): Looked[] {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(kept) ? kept : [];
  } catch {
    // Some browsers keep nothing.
    return [];
  }
}
/** Those of one eclipse, the newest last. */
export const looked = (date: string) => all().filter((s) => s.date === date);

/** For one visit: it leaves the spot where it began and the one where it ended, not every step in between. */
export function visit(date: string) {
  let begun = false;
  /** Where one stands meanwhile. It goes when one moves on, unless it was there before. */
  let passing: Looked | null = null;
  const same = (a: Looked, b: Looked | null) =>
    !!b && a.date === b.date && km(a.lat, a.lon, b.lat, b.lon) < SAME;
  return ({ lat, lon, name }: { lat: number; lon: number; name?: string }, sees: Sees) => {
    const now = { date, lat: +lat.toFixed(5), lon: +lon.toFixed(5), name, sees };
    const kept = all().filter((s) => !same(s, passing));
    const others = kept.filter((s) => !same(s, now));
    passing = begun && others.length === kept.length ? now : null;
    begun = true;
    try {
      localStorage.setItem(KEY, JSON.stringify([...others, now].slice(-MOST)));
    } catch {
      // Some browsers keep nothing.
    }
  };
}
