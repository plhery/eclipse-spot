/**
 * Writes src/data/coming.json, what the site knows about eclipses: the ones to travel for, 2026 to 2050,
 * dark or ring, crossing land.
 *
 * Source: NASA's Five Millennium Canon, as packaged by @astronomy-bundle/solar-eclipse (MIT).
 * Usage: node data/elements.ts
 */
import { SolarEclipse } from '@astronomy-bundle/solar-eclipse';
import { Catalogue } from '@astronomy-bundle/solar-eclipse/catalogue-full';
import { writeFileSync } from 'node:fs';

/** Where the good part of each path is: countries, and `parts` in src/lang. The keys decide which eclipses are offered. */
const WHERE: Record<string, string> = {
  // Over, and kept: whoever was there can compare.
  '2026-08-12': 'GL IS ES',
  '2027-02-06': 'patagonia CI',
  '2027-08-02': 'ES MA EG',
  '2028-01-26': 'EC BR ES',
  '2028-07-22': 'AU NZ',
  '2030-06-01': 'GR TR JP',
  '2030-11-25': 'NA ZA AU',
  '2031-05-21': 'TZ IN MY',
  '2031-11-14': 'PA',
  '2033-03-30': 'alaska',
  '2034-03-20': 'NG EG IR IN',
  '2034-09-12': 'CL BO BR',
  '2035-03-09': 'NZ',
  '2035-09-02': 'CN JP',
  '2037-07-13': 'AU NZ',
  '2038-01-05': 'caribbean westAfrica',
  '2038-07-02': 'CO canaries MA',
  '2038-12-26': 'AU NZ',
  '2039-06-21': 'alaska NO FI',
  '2041-04-30': 'AO UG KE',
  '2041-10-25': 'JP',
  '2042-04-20': 'MY PH',
  '2042-10-14': 'TH AU NZ',
  '2044-08-23': 'CA montana',
  '2045-02-16': 'NZ',
  '2045-08-12': 'US BR',
  '2046-02-05': 'papua hawaii california',
  '2046-08-02': 'BR AO ZA',
  '2048-06-11': 'US IS NO',
  '2048-12-05': 'CL NA BW',
  '2049-05-31': 'PE BR SN',
  '2049-11-25': 'SA ID',
};

/** The day it is there. `date` is London's, and the name every list has for it. */
const DAY: Record<string, string> = {
  '2035-03-09': '2035-03-10',
  '2044-08-23': '2044-08-22',
  '2045-02-16': '2045-02-17',
};

const digits = (v: number, k: number) => Math.round(v * k) / k;
const elements = (date: string) => {
  const e = Catalogue.getBesselianElements(date) as unknown as Record<string, number[]> & {
    t0Hours: number;
    tanF1: number;
    tanF2: number;
  };
  const fine = (c: number[], n = c.length) => c.slice(0, n).map((v) => digits(v, 1e8));
  // NASA counts from the whole hour nearest to the middle. A few minutes before midnight that is 0:00 of the next day.
  const middle = -(e.x[0] * e.x[1] + e.y[0] * e.y[1]) / (e.x[1] ** 2 + e.y[1] ** 2);
  return [
    e.t0Hours === 0 && middle < 0 ? 24 : e.t0Hours,
    fine(e.x),
    fine(e.y),
    fine(e.d, 3),
    fine(e.mu, 2),
    fine(e.l1),
    fine(e.l2),
    digits(e.tanF1, 1e8),
    digits(e.tanF2, 1e8),
  ];
};
const about = (date: string) =>
  SolarEclipse.createFromBesselianElements(Catalogue.getBesselianElements(date));

const out = new URL('../src/data/', import.meta.url);
const coming = Object.entries(WHERE).map(([date, where]) => {
  const e = about(date);
  const top = e.getLocationOfGreatestEclipse();
  return {
    date,
    day: DAY[date] ?? date,
    where,
    kind: e.getType() === 'annular' ? 'ring' : 'total',
    saros: e.getSaros(),
    gamma: digits(e.getGamma(), 1e4),
    size: digits(e.getMaxMagnitude(), 1e4),
    longest: Math.round(e.getMaxCentralDuration()),
    width: Math.round(e.getUmbraPathWidth() / 1000),
    top: [digits(top.lat, 100), digits(top.lon, 100)],
    elements: elements(date),
  };
});
writeFileSync(new URL('coming.json', out), JSON.stringify(coming));
console.log('coming', coming.length);
