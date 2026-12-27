// The hours of the eclipse for somebody's own calendar, written here, on their device.
import { L } from './lang';
import { always, clock } from './words';
import type { Local } from './eclipse';

export type Entry = { title: string; from: number; to: number; where: string; text: string; link: string };

/** What the calendar says that day. Where nobody is sure of the dark, only when most of the Sun is gone. */
export const event = ({ kind, edge, start, max }: Local, zone: string) => {
  const what = kind === 'ring' && !edge ? 'ring' : always({ kind, edge }) ? 'most' : 'dark';
  return L.event[what].replace('0:00', clock(what === 'most' ? max : start, zone));
};

const stamp = (when: number) => new Date(when).toISOString().replace(/\.\d+/, '').replace(/[-:]/g, '');
const plain = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
/** No line longer than 75 bytes, and none cut inside a letter. */
const folded = (line: string) => {
  let [out, room] = ['', 75];
  for (const c of line) {
    const size = new TextEncoder().encode(c).length;
    if (size > room) [out, room] = [`${out}\r\n `, 74];
    out += c;
    room -= size;
  }
  return out;
};
/**
 * The file every calendar reads, times in UTC. It rings the day before, at that very hour, when the Sun shows what
 * stands in the way, and once more an hour before the first bite.
 */
export const file = ({ title, from, to, where, text, link }: Entry, now: number) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Eclipse Spot//EN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    // The same spot once more takes the place of the first one.
    `UID:${/#([^/]+\/[^/]+)/.exec(link)?.[1].replace(/[^\d.-]/g, '_')}@eclipsespot.com`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(from)}`,
    `DTEND:${stamp(to)}`,
    `SUMMARY:${plain(title)}`,
    `LOCATION:${plain(where)}`,
    `DESCRIPTION:${plain(`${text}\n${link}`)}`,
    `URL:${link}`,
    ...['-P1D', '-PT1H'].flatMap((ahead) => [
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${plain(title)}`,
      `TRIGGER:${ahead}`,
      'END:VALARM',
    ]),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(folded)
    .join('\r\n');

/** Android leaves such a file among the downloads, and on an iPhone only Safari hands it on: there, Google's calendar. */
const google = (agent: string) =>
  /Android/.test(agent) || (/iP(hone|ad|od)/.test(agent) && !/ Version\/[\d.]+ .*Safari\//.test(agent));

let kept = { text: '', href: '' };
/** Safari on an iPhone opens the calendar with a file handed over like this, and does nothing with one in the address. */
const handed = (text: string) => {
  if (text !== kept.text) {
    URL.revokeObjectURL(kept.href);
    kept = { text, href: URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' })) };
  }
  return kept.href;
};
/** The same all along, so that the file stays the same one until the spot changes. */
const OPENED = Date.now();

/** Where "Add to calendar" leads. */
export const entry = (e: Entry, agent = navigator.userAgent, now = OPENED) =>
  google(agent)
    ? {
        href: `https://calendar.google.com/calendar/render?${new URLSearchParams({
          action: 'TEMPLATE',
          text: e.title,
          dates: `${stamp(e.from)}/${stamp(e.to)}`,
          location: e.where,
          details: `${e.text}\n${e.link}`,
        })}`,
        target: '_blank',
        rel: 'noopener',
      }
    : { href: handed(file(e, now)), download: 'eclipse.ics' };
