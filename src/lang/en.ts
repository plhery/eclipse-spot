/** What stands in the way. */
export type What = 'tree' | 'building' | 'hill';
/** How high the Sun is, where that is worth a word. */
export type High = 'low' | 'high' | '';

const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

/**
 * Every word of the site. The other languages have the same keys, checked by the compiler, and say the same thing
 * in their own way: nobody should notice that it was once in English. Numbers arrive ready to print.
 */
export const en = {
  // ---- the page itself, filled in by vite.config.ts
  /** The first thing anybody reads. */
  line: 'Find your best eclipse spot',
  /** Of the page, once a place is chosen or before, in the words people search with; its name comes after it. */
  title: (date: string, place?: string) =>
    place ? `${place}, eclipse of ${date}` : `Where to see the eclipse of ${date}`,
  description:
    'Your best spot for the total solar eclipse of 2 August 2027: is a building, tree or hill in the way of your hotel, beach or street, and how long does it go dark?',
  pick: 'Pick a hotel, a beach or a street, and see what stands in the way.',
  picture: 'A black Sun with a bright rim over trees and a house at dusk',

  // ---- the map
  tap: 'Tap your spot',
  whole: 'All of it',
  hotel: 'Hotel, beach, address',
  town: 'Town',
  clear: 'Clear',
  here: 'Where I am',
  seats: 'Best seats',
  free: 'Nothing in the way',
  centre: (far: string) => `${far} from centre`,
  none: 'No eclipse',
  light: (ring: boolean) => (ring ? 'No ring' : 'Stays light'),
  /** Under the minutes. */
  word: (ring: boolean) => (ring ? 'ring' : 'dark'),
  nothing: 'Nothing by that name. Try the town.',
  silent: 'Search is not answering. Tap the map instead.',
  shy: 'Your phone won’t say. Type it instead.',
  noMap: 'The map won’t open here. Type a place instead.',
  which: 'Which eclipse?',
  close: 'Close',
  /** The film that shows what this does, and what it shows, step by step. */
  intro: {
    name: 'How it works',
    steps: (ring: boolean) => [
      'Pick a place',
      'Move to a clear view',
      ring ? 'Watch the ring form' : 'Watch it go dark',
      'See it in the sky',
    ],
    go: (town: string) => `Try it in ${town}`,
    play: 'Play',
    pause: 'Pause',
  },
  language: 'Language',

  // ---- one spot
  looking: 'Looking…',
  map: 'Map',
  back: 'Back to the map',
  ready: 'Get ready',
  way: 'Directions',
  move: (far: string) => (far ? `Move me ${far}` : 'Move me'),
  there: 'Take me there',
  away: (town: string, far: string) => `Take me to ${town}, ${far}`,
  /** The one somebody has chosen, in the app. */
  mine: 'My spot',
  /** Opens the camera, with the Sun's way that day drawn over what it sees. */
  look: 'See it in the sky',
  share: 'Share this spot',
  copied: 'Copied',
  /** After the time, for somebody reading it elsewhere. */
  local: (time: string) => `${time} local time`,
  /** Ends a shared text. `always`: where they never come off. */
  bring: (always: boolean) => `Bring eclipse glasses${always ? ' and keep them on the whole time' : ''}.`,
  sources: 'Sources',
  privacy: 'Sources and privacy',
  view: 'What you see from there, looking towards the Sun',
  time: 'Time',
  ground: 'Map around your spot. Drag, or use the arrow keys, to move it.',
  further: 'Zoom out',
  nearer: 'Zoom in',
  sunUp: 'Turn the map to the Sun',
  northUp: 'Turn the map north',
  north: 'N',

  // ---- get ready
  home: ['From home', 'See where the Sun will be.', 'Open Street View'],
  /** The time goes in the middle. */
  before: ['The day before', 'Stand here at ', '. Sun on your face? You’ll see it.'],
  calendar: 'Add to calendar',
  /** What stands in one’s calendar that day. The time goes in place of 0:00. */
  event: {
    dark: 'Eclipse: dark at 0:00',
    ring: 'Eclipse: ring at 0:00',
    most: 'Eclipse: at its most at 0:00',
  },
  glasses: ['Eclipse glasses', 'Never look at the Sun without certified ones.'],
  /** Glasses come off in full darkness and at no other time. */
  keep: {
    total: 'Off only while it’s fully dark. On again before the light is back.',
    ring: 'Keep them on the whole time. A ring is still the Sun.',
    none: 'Keep them on the whole time. It never goes fully dark here.',
    /** Inside the path by so little that the dark may never come. */
    edge: 'Keep them on the whole time. It may not go fully dark here.',
  },
  wear: {
    always: 'Eclipse glasses on all the time',
    off: 'Glasses off only while it’s fully dark',
    on: 'Eclipse glasses on',
  },
  heights: 'Heights are measured from space and can be wrong.',

  // ---- the answer
  main: (ring: boolean, long: string, time: string) =>
    `${ring ? 'Ring' : 'Dark'} for about ${long}, from ${time}.`,
  yes: 'You’ll see it.',
  clouds: 'Yes, if the clouds let you.',
  roof: 'From the roof, yes.',
  until: (time: string) => `The start is hidden until ${time}.`,
  tide: 'High tide: the beach may be narrow.',
  /** Years out of twenty. */
  sunny: (n: number) =>
    n > 19
      ? 'Sunny nearly every year.'
      : n < 1
        ? 'Hardly ever sunny.'
        : `Sunny ${n} year${n > 1 ? 's' : ''} out of 20.`,
  /** From the best to the worst. */
  skies: ['usually sunny', 'often sunny', 'often cloudy', 'usually cloudy'],
  inTheWay: {
    tree: 'A tree is in the way.',
    building: 'A building is in the way.',
    hill: 'A hill is in the way.',
  },
  mayHide: {
    tree: 'A tree may hide it here.',
    building: 'A building may hide it here.',
    hill: 'A hill may hide it here.',
  },
  /** The size of what hides it. A hill has none. */
  about: (tall: string, far: string) => (tall ? `${tall} tall, ${far} away.` : `${far} away.`),
  behind: (far: string) => `And a hill behind it, ${far} away.`,
  /** A building nobody measured: next door, or some way off. */
  untold: (far: string, open: boolean) =>
    `The building ${far ? `${far} away` : 'next door'} may ${open ? 'be taller than it looks' : 'hide it here'}.`,
  misses: 'The map misses buildings around you.',
  tight: 'Too close to call.',
  unsure: 'Can’t tell from here.',
  step: (far: string) => `Step ${far} aside.`,
  walk: (far: string) => `Walk ${far} to be sure.`,
  go: (far: string) => `Go ${far} to be sure.`,
  to: (name: string) => `To ${name}.`,
  seeAt: (name: string, far: string) => `You’ll see it at ${name}, ${far} away.`,
  water: ['That’s water.', 'Fine if you have a boat.'],
  tree: ['You’re under a tree.', 'Step out from under it.'],
  low: ['The Sun is too low here.', 'It’s right on the horizon'],
  sits: 'The Sun is right on the horizon',
  gets: (ring: boolean) => (ring ? 'You get the ring here.' : 'It goes dark here.'),
  hills: 'We don’t know yet how tall houses and trees are here.',
  edge: 'Right on the edge.',
  brief: (ring: boolean) => `The ${ring ? 'ring' : 'dark'} lasts under a minute here, if it comes at all.`,
  busy: 'It’s busy. Hold on…',
  offline: ['You’re offline.', 'Spots you opened before still work.'],
  unmapped: 'No map of this place right now.',
  unseen: 'You won’t see it here.',
  stays: (ring: boolean) => (ring ? 'No ring here.' : 'It won’t go dark here.'),
  covered: (much: string) => `${much} covered here.`,
  coveredAt: (much: string, time: string, where: string) => `${much} covered at ${time}, ${where}.`,
  other: (ring: boolean, town: string, far: string) =>
    `${town} gets ${ring ? 'the ring' : 'dark'}, ${far} away.`,
  strip: (ring: boolean, far: string) => `The ${ring ? 'ring' : 'dark'} is ${far} away.`,

  // ---- an eclipse that is over: the same answers, looking back
  past: {
    /** Of the page. */
    title: (date: string) => `The eclipse of ${date}`,
    over: 'This one is over.',
    /** On a button: to the next eclipse, at the same place. */
    next: (date: string) => `Next one: ${date}`,
    /** In the list of eclipses, in place of "dark". */
    tag: 'over',
    seats: 'Best seats that day',
    light: (ring: boolean) => (ring ? 'No ring' : 'Stayed light'),
    gets: (ring: boolean) => (ring ? 'The ring was here.' : 'It went dark here.'),
    main: (ring: boolean, long: string, time: string) =>
      `The ${ring ? 'ring' : 'dark'} lasted about ${long}, from ${time}.`,
    hills: 'No hill was in the way.',
    clear: 'Nothing was in the way.',
    inTheWay: {
      tree: 'A tree was in the way.',
      building: 'A building was in the way.',
      hill: 'A hill was in the way.',
    },
    mayHide: {
      tree: 'A tree may have hidden it.',
      building: 'A building may have hidden it.',
      hill: 'A hill may have hidden it.',
    },
    low: 'The Sun was too low here.',
    brief: (ring: boolean) => `The ${ring ? 'ring' : 'dark'} lasted under a minute here, if it came at all.`,
    stays: (ring: boolean) => (ring ? 'No ring here.' : 'It didn’t go dark here.'),
    coveredAt: (much: string, time: string, where: string) => `${much} covered at ${time}, ${where}.`,
    unseen: 'You couldn’t see it here.',
    strip: (ring: boolean, far: string) => `The ${ring ? 'ring' : 'dark'} was ${far} away.`,
  },

  // ---- small pieces
  near: (name: string) => `Near ${name}`,
  /** Eight winds, from north by way of east. */
  where: (wind: number, high: High) => `${high && `${high} `}in the ${WINDS[wind]}`,
  under: 'under 1 min',
  lasting: (min: number, s: number) =>
    min ? `${min} min${s ? ` ${String(s).padStart(2, '0')}` : ''}` : `${s} s`,
  /** The same inside a sentence. */
  during: (min: number, s: number) =>
    min ? `${min} min${s ? ` ${String(s).padStart(2, '0')}` : ''}` : `${s} s`,
  units: { m: 'm', km: 'km' },
  comma: ', ',
  parts: {
    patagonia: 'Patagonia',
    alaska: 'Alaska',
    caribbean: 'Caribbean',
    westAfrica: 'West Africa',
    canaries: 'Canary Islands',
    montana: 'Montana',
    papua: 'Papua',
    hawaii: 'Hawaii',
    california: 'California',
  },
};
type Wide<T> = T extends string
  ? string
  : T extends (...a: infer A) => infer R
    ? (...a: A) => Wide<R>
    : T extends readonly string[]
      ? string[]
      : { [K in keyof T]: Wide<T[K]> };
export type Lang = Wide<typeof en>;
