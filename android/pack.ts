// Puts the site and its words into the Android app: node android/pack.ts, before every build.
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { crown } from '../data/logo.ts';
import { PACKS, site, words } from '../ios/packing.ts';
import { ASLEEP } from './words.ts';

const root = new URL('..', import.meta.url).pathname;
const packed = `${root}android/app/packed`;
rmSync(packed, { recursive: true, force: true });
/** A folder of the app's resources. */
const res = (name: string) => {
  mkdirSync(`${packed}/res/${name}`, { recursive: true });
  return `${packed}/res/${name}/`;
};

site(`${packed}/assets/site`);
copyFileSync(`${root}src/data/coming.json`, `${packed}/assets/coming.json`);
copyFileSync(`${root}ios/Shared/FamiljenGrotesk.ttf`, `${res('font')}grotesk.ttf`);
copyFileSync(`${root}ios/Shared/OFL.txt`, `${packed}/assets/OFL.txt`);
const corona = await crown();
writeFileSync(`${res('drawable-nodpi')}crown.png`, corona);

// What the phone shows of the widget before it is chosen.
const sky = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1D1747"/><stop offset=".6" stop-color="#49306F"/><stop offset="1" stop-color="#F0935A"/>
    </linearGradient>
    <path fill="url(#night)" d="M0 0h600v600H0z"/>
    <image href="data:image/png;base64,${corona.toString('base64')}" x="-210" y="-348" width="1020" height="1020"/>
    <circle cx="300" cy="162" r="102" fill="#120D2B"/>
  </svg>`;
writeFileSync(`${res('drawable-nodpi')}sky.png`, await sharp(Buffer.from(sky)).png().toBuffer());

// The app's own sign, the iPhone's: the dark Sun as the head of a pin. In three layers, as the phone moves and cuts them.
const wide = 2500;
const pin = '<path d="M293 573A262 262 0 1 1 731 573L512 910Z" stroke-width="20" stroke-linejoin="round"';
const layers = {
  back: `<linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
      <stop offset=".17" stop-color="#1D1747"/><stop offset=".57" stop-color="#49306F"/><stop offset=".83" stop-color="#F0935A"/>
    </linearGradient>
    <path fill="url(#dusk)" d="M-256-256h1536v1536H-256z"/>
    <image href="data:image/png;base64,${corona.toString('base64')}" x="${512 - wide / 2}" y="${430 - wide / 2}" width="${wide}" height="${wide}"/>`,
  front: `${pin} fill="#FFF9EE" stroke="#FFF9EE"/><circle cx="512" cy="430" r="226" fill="#120D2B"/>`,
  // One colour, the phone's choice.
  plain: `<mask id="sun"><path fill="#fff" d="M0 0h1024v1024H0z"/><circle cx="512" cy="430" r="190"/></mask>
    <g mask="url(#sun)">${pin} fill="#fff" stroke="#fff"/></g>`,
};
for (const [name, drawn] of Object.entries(layers)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="432" height="432" viewBox="-256 -256 1536 1536">${drawn}</svg>`;
  writeFileSync(`${res('drawable-xxxhdpi')}icon_${name}.png`, await sharp(Buffer.from(svg)).png().toBuffer());
}

/** Where Android looks for a language's words. Portugal too gets those of Brazil. */
const FOLDERS: Record<string, string> = {
  en: 'values',
  'es-419': 'values-b+es+419',
  'es-AR': 'values-es-rAR',
  'pt-BR': 'values-pt',
};
/** "soon.dark %@" is soon_dark in Kotlin, "off!" is off. */
const key = (name: string) => name.replace(/ %@|!/g, '').replace('.', '_');
const xml = (said: string) =>
  said
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/['"\\]/g, '\\$&')
    .replace('%@', '%1$s');
for (const [tag, l, code] of PACKS) {
  // `tag` is the one the phone has chosen: for the pages, and for the voice.
  const days = new Intl.NumberFormat(`${tag}-u-nu-latn`, { style: 'unit', unit: 'day', unitDisplay: 'long' });
  const all = { tag, ...words(l, code), ...ASLEEP[code], sample: days.format(218) };
  const lines = Object.entries(all).map(
    ([name, said]) => `  <string name="${key(name)}">${xml(said)}</string>`,
  );
  if (new Set(Object.keys(all).map(key)).size < lines.length) throw new Error('Two words of one name');
  const folder = res(FOLDERS[tag] ?? `values-${tag}`);
  writeFileSync(`${folder}words.xml`, `<resources>\n${lines.join('\n')}\n</resources>\n`);
}
writeFileSync(`${packed}/res/resources.properties`, 'unqualifiedResLocale=en\n');
