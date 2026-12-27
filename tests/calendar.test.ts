// What "Add to calendar" hands over.
import { afterAll, describe, expect, it } from 'vitest';
import { entry, event, file } from '../src/calendar';
import { ECLIPSES, localEclipse } from '../src/eclipse';
import { LANGS, speak } from '../src/lang';

const [ring, total] = ['2027-02-06', '2027-08-02'].map((date) => ECLIPSES.find((e) => e.date === date)!);
const at = (e = total, lat = 36.7171, lon = -4.4096) => localEclipse(e, lat, lon);
const malaga = at();
const beach = {
  title: 'Eclipse: dark at 10:48',
  from: malaga.first,
  to: malaga.last,
  where: 'Playa de La Malagueta, Málaga, Spain',
  text: 'You’ll see it. Dark for about 1 min 55, from 10:48 local time; bring eclipse glasses.',
  link: 'https://eclipsespot.com/#2027-08-02/36.71711,-4.40964/Playa%20de%20La%20Malagueta',
};
const NOW = Date.UTC(2026, 11, 26, 15);
afterAll(() => speak('en'));

describe('the calendar', () => {
  it('writes a file every calendar reads', () => {
    const ics = file(beach, NOW);
    const lines = ics.split('\r\n');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    for (const l of lines) expect(new TextEncoder().encode(l).length, l).toBeLessThan(76);
    const whole = ics.replace(/\r\n /g, '').split('\r\n');
    const of = (key: string) =>
      whole.filter((l) => l.startsWith(`${key}:`)).map((l) => l.slice(key.length + 1));
    expect(of('UID')).toEqual(['2027-08-02_36.71711_-4.40964@eclipsespot.com']);
    expect(of('DTSTAMP')).toEqual(['20261226T150000Z']);
    expect(of('LOCATION')).toEqual(['Playa de La Malagueta\\, Málaga\\, Spain']);
    expect(of('DESCRIPTION')[0]).toBe(
      `You’ll see it. Dark for about 1 min 55\\, from 10:48 local time\\; bring eclipse glasses.\\n${beach.link.replace(',', '\\,')}`,
    );
    expect(of('TRIGGER')).toEqual(['-P1D', '-PT1H']);
  });
  it('rings at the right hour, wherever the phone is', () => {
    const [from, to] = ['DTSTART', 'DTEND'].map((k) => new RegExp(`${k}:(.+)`).exec(file(beach, NOW))![1]);
    expect([from, to]).toEqual(['20270802T074207Z', '20270802T100239Z']);
    expect(event(malaga, 'Europe/Madrid')).toBe('Eclipse: dark at 10:48');
  });
  it('promises the dark only where it is sure', () => {
    expect(event(at(ring, 5.35, -4.02), 'Africa/Abidjan')).toMatch(/^Eclipse: ring at 1\d:\d\d$/);
    // Madrid, out of the path, and a place at its edge.
    expect(event(at(total, 40.42, -3.7), 'Europe/Madrid')).toMatch(/^Eclipse: at its most at 10:\d\d$/);
    const edge = Array.from({ length: 400 }, (_, i) => at(total, 36.7 + i / 400, -4.42)).find(
      (l) => l.dark > 0 && l.dark < 50,
    )!;
    expect(event(edge, 'Europe/Madrid')).toMatch(/^Eclipse: at its most at/);
  });
  it('says the hour in every language', async () => {
    for (const { code } of LANGS) {
      await speak(code);
      for (const l of [malaga, at(ring, 5.35, -4.02), at(total, 40.42, -3.7)])
        expect(event(l, 'Europe/Madrid'), code).toMatch(/\d\d:\d\d/);
    }
  });
  it('goes to a file, or to Google where a phone opens no file', async () => {
    const [mac, iphone, chrome, android, inside] = [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/149.0.0.0 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0',
    ].map((agent) => entry(beach, agent, NOW));
    for (const e of [mac, iphone]) {
      expect(e.download).toBe('eclipse.ics');
      expect(e.href).toMatch(/^blob:/);
      const given = await fetch(e.href);
      expect(given.headers.get('content-type')).toBe('text/calendar;charset=utf-8');
      expect(await given.text()).toBe(file(beach, NOW));
    }
    for (const e of [chrome, android, inside]) {
      const q = new URL(e.href).searchParams;
      expect(q.get('dates')).toBe('20270802T074207Z/20270802T100239Z');
      expect(q.get('details')).toContain(beach.link);
    }
  });
});
