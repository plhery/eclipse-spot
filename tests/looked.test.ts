import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOUSE } from '../src/around';
import { ECLIPSES, localEclipse } from '../src/eclipse';
import type { Answer, Thing } from '../src/judge';

vi.stubGlobal('navigator', { language: 'en-GB' });
const { looked, sees, visit } = await import('../src/looked');
const { say } = await import('../src/words');
const { L } = await import('../src/lang');

const eclipse = ECLIPSES.find((e) => e.date === '2027-08-02')!;
const local = localEclipse(eclipse, 36.4234, -5.1472);
const free: Answer = { sight: 'clear', thing: null, hill: null, open: true, blind: false, on: 'ground' };

describe('the mark a spot leaves', () => {
  it('is a tick exactly where the answer is yes', () => {
    const thing = { kind: HOUSE, far: 20, tall: 15 } as Thing;
    for (const sight of ['clear', 'close', 'hidden'] as const)
      for (const on of ['ground', 'roof', 'water', 'tree'] as const)
        for (const blind of [false, true])
          for (const known of ['yes', 'no', 'soon', 'queue', 'hills'] as const) {
            const answer = { ...free, sight, on, blind, thing: sight === 'clear' ? null : thing };
            const { big } = say(local, eclipse, answer, known, 'Europe/Madrid', 0, 18, null);
            const mark = sees(local, answer, known);
            expect(mark === 'yes', `${sight} ${on} ${blind} ${known}`).toBe(big === L.yes);
            if (mark === 'no') expect(big).toBe(L.inTheWay.building);
          }
  });
  it('is none where it stays light, and none at the edge', () => {
    expect(sees({ dark: 0, edge: false }, free, 'yes')).toBe(null);
    expect(sees({ dark: 30, edge: true }, free, 'yes')).toBe(null);
  });
});

describe('the spots looked at', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    });
  });
  const at = (lat: number, name?: string) => ({ lat, lon: -5, name });
  const seen = (date = '2027-08-02') => looked(date).map((s) => `${s.lat} ${s.sees}`);
  it('are where a visit began and where it ended', () => {
    const on = visit('2027-08-02');
    on(at(36, 'Hotel'), 'no');
    on(at(36.001), 'no');
    on(at(36.002), 'maybe');
    on(at(36.003), 'yes');
    expect(seen()).toEqual(['36 no', '36.003 yes']);
    expect(looked('2027-08-02')[0].name).toBe('Hotel');
  });
  it('are one when only steps apart', () => {
    const on = visit('2027-08-02');
    on(at(36), 'no');
    on(at(36.00005), 'yes');
    expect(seen()).toEqual(['36.00005 yes']);
    on(at(36.001), 'no');
    expect(seen()).toEqual(['36.00005 yes', '36.001 no']);
  });
  it('keep one from before that is passed on the way', () => {
    visit('2027-08-02')(at(36.001), 'yes');
    const on = visit('2027-08-02');
    on(at(36), 'no');
    on(at(36.001), 'yes');
    on(at(36.002), 'maybe');
    expect(seen()).toEqual(['36 no', '36.001 yes', '36.002 maybe']);
  });
  it('belong to one eclipse, and are sixty at most', () => {
    visit('2027-02-06')(at(36), 'yes');
    for (let i = 0; i < 60; i++) visit('2027-08-02')(at(37 + i / 10), 'yes');
    expect(looked('2027-02-06')).toEqual([]);
    expect(looked('2027-08-02')).toHaveLength(60);
  });
  it('are none where the browser keeps nothing, or something else', () => {
    kept.set('looked-at', '{"a":');
    expect(looked('2027-08-02')).toEqual([]);
    vi.stubGlobal('localStorage', undefined);
    expect(() => visit('2027-08-02')(at(36), 'yes')).not.toThrow();
    expect(looked('2027-08-02')).toEqual([]);
  });
});
