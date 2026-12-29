import type { High, Lang } from './en';

const WINDS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest'];
const long = (min: number, s: number) => (min ? `${min} min${s ? ` ${s} s` : ''}` : `${s} s`);
/** A Tarifa, ad Assuan, al Cairo, alla Mecca, all’Aquila, but: a L’Hospitalet. */
const at = (name: string) =>
  /^[aàá]/i.test(name)
    ? `ad ${name}`
    : `a ${name}`
        .replace(/^a Il /, 'al ')
        .replace(/^a La (?=Mecca)/, 'alla ')
        .replace(/^a L[’'](?=Avana|Aia|Aquila)/, 'all’');
/** Il 98%, l’80%, l’11%, l’1%, lo 0%. */
const the = (much: string) =>
  /^0\D/.test(much) ? `lo ${much}` : /^(1|8\d?|11)\D/.test(much) ? `l’${much}` : `il ${much}`;
/** Del 2 agosto, dell’8 aprile, dell’11 giugno. */
const of = (date: string) => (/^(8|11) /.test(date) ? `dell’${date}` : `del ${date}`);
const upper = (words: string) => words[0].toUpperCase() + words.slice(1);

export const it: Lang = {
  line: 'Trova il tuo posto per l’eclissi',
  title: (date, place) =>
    place ? `${place}, eclissi solare ${of(date)}` : `Dove vedere l’eclissi ${of(date)}`,
  description:
    'Hotel, spiaggia o via: dove si vede meglio l’eclissi totale di Sole del 2 agosto 2027, senza edifici, alberi o colline davanti, e quanto dura il buio?',
  pick: 'Scegli un hotel, una spiaggia o una via e guarda se c’è qualcosa davanti.',
  picture: 'Un Sole nero dal bordo luminoso sopra degli alberi e una casa al crepuscolo',

  tap: 'Tocca il punto esatto',
  whole: 'Tutta la mappa',
  hotel: 'Hotel, spiaggia, via',
  town: 'Città',
  clear: 'Cancella',
  here: 'Dove sono',
  seats: 'In prima fila',
  free: 'Vista libera',
  centre: (far) => `a ${far} dal centro`,
  none: 'Nessuna eclissi',
  light: (ring) => (ring ? 'Niente anello' : 'Niente buio'),
  word: (ring) => (ring ? 'di anello' : 'di buio'),
  nothing: 'Nessun posto con questo nome. Prova con la città.',
  silent: 'La ricerca non risponde. Tocca la mappa.',
  shy: 'Il telefono non dice dove sei. Scrivilo tu.',
  noMap: 'Qui la mappa non si apre. Scrivi un posto.',
  which: 'Quale eclissi?',
  close: 'Chiudi',
  intro: {
    name: 'Come funziona',
    steps: (ring) => [
      'Scegli un posto',
      'Trova una vista libera',
      ring ? 'Guarda formarsi l’anello' : 'Guarda il giorno farsi notte',
      'Individua l’eclissi nel cielo',
    ],
    go: (town) => `Provalo ${at(town)}`,
    play: 'Riproduci',
    pause: 'Metti in pausa',
  },
  language: 'Lingua',

  looking: 'Vediamo…',
  map: 'Mappa',
  back: 'Torna alla mappa',
  ready: 'Preparati',
  way: 'Indicazioni',
  move: (far) => (far ? `Spostami di ${far}` : 'Spostami'),
  there: 'Portami lì',
  away: (town, far) => `Portami ${at(town)}, ${far}`,
  mine: 'Il mio posto',
  look: 'Mostra nel cielo',
  share: 'Condividi questo posto',
  copied: 'Copiato',
  local: (time) => `${time} (ora locale)`,
  bring: (always) =>
    `Porta gli occhiali da eclissi${always ? ' e tienili sugli occhi per tutto il tempo' : ''}.`,
  sources: 'Fonti',
  privacy: 'Fonti e privacy',
  view: 'Quello che si vede da lì, guardando verso il Sole',
  time: 'Ora',
  ground: 'Mappa intorno al tuo punto. Trascinala o usa le frecce per spostarlo.',
  further: 'Riduci',
  nearer: 'Ingrandisci',
  sunUp: 'Gira la mappa verso il Sole',
  northUp: 'Gira la mappa verso nord',
  north: 'N',

  home: ['Da casa', 'Guarda dove sarà il Sole.', 'Apri Street View'],
  before: ['Il giorno prima', 'Mettiti qui alle ', '. Hai il sole in faccia? Allora vedrai l’eclissi.'],
  calendar: 'Aggiungi al calendario',
  event: {
    dark: 'Eclissi: buio alle 0:00',
    ring: 'Eclissi: anello alle 0:00',
    most: 'Eclissi: massimo alle 0:00',
  },
  glasses: ['Occhiali da eclissi', 'Non guardare mai il Sole senza occhiali da eclissi certificati.'],
  keep: {
    total: 'Toglili solo mentre è completamente buio. Rimettili prima che torni la luce.',
    ring: 'Tienili sugli occhi per tutto il tempo. Anche l’anello è Sole.',
    none: 'Tienili sugli occhi per tutto il tempo. Qui non diventa mai completamente buio.',
    edge: 'Tienili sugli occhi per tutto il tempo. Qui potrebbe non diventare completamente buio.',
  },
  wear: {
    always: 'Occhiali da eclissi per tutto il tempo',
    off: 'Occhiali sempre, tranne quando è completamente buio',
    on: 'Indossa gli occhiali da eclissi',
  },
  heights: 'Le altezze sono misurate dallo spazio e possono essere sbagliate.',

  main: (ring, during, time) =>
    ring
      ? `Alle ${time} compare l’anello, per circa ${during}.`
      : `Alle ${time} fa buio per circa ${during}.`,
  yes: 'Vedrai l’eclissi.',
  clouds: 'Sì, nuvole permettendo.',
  roof: 'Dal tetto, sì.',
  until: (time) => `L’inizio resta nascosto fino alle ${time}.`,
  tide: 'Alta marea: la spiaggia può essere stretta.',
  sunny: (n) =>
    n > 19
      ? 'Cielo sereno quasi ogni anno.'
      : n < 1
        ? 'Cielo quasi mai sereno.'
        : `Cielo sereno ${n} ann${n > 1 ? 'i' : 'o'} su 20.`,
  skies: ['quasi sempre sereno', 'spesso sereno', 'spesso nuvoloso', 'quasi sempre nuvoloso'],
  inTheWay: {
    tree: 'C’è un albero davanti.',
    building: 'C’è un edificio davanti.',
    hill: 'C’è una collina davanti.',
  },
  mayHide: {
    tree: 'Qui un albero può coprire l’eclissi.',
    building: 'Qui un edificio può coprire l’eclissi.',
    hill: 'Qui una collina può coprire l’eclissi.',
  },
  about: (tall, far) => (tall ? `Alto ${tall}, a ${far}.` : `A ${far}.`),
  behind: (far) => `E dietro c’è una collina, a ${far}.`,
  untold: (far, open) =>
    `L’edificio ${far ? `a ${far}` : 'accanto'} può ${open ? 'essere più alto di quanto sembra' : 'coprire l’eclissi'}.`,
  misses: 'Sulla mappa mancano edifici intorno a te.',
  tight: 'Troppo al limite per dirlo.',
  unsure: 'Difficile dirlo.',
  step: (far) => `Spostati di ${far}.`,
  walk: (far) => `Meglio fare ${far} a piedi.`,
  go: (far) => `Meglio a ${far} da qui.`,
  to: (name) => `Vista libera: ${name}.`,
  seeAt: (name, far) => `Vista libera: ${name}, a ${far}.`,
  water: ['Qui sei in acqua.', 'Perfetto, se hai una barca.'],
  tree: ['Sei sotto un albero.', 'Spostati un po’.'],
  low: ['Qui il Sole è troppo basso.', 'È proprio sull’orizzonte'],
  sits: 'Il Sole è proprio sull’orizzonte',
  gets: (ring) => (ring ? 'Qui c’è l’anello.' : 'Qui farà buio.'),
  hills: 'Qui non conosciamo ancora l’altezza di case e alberi.',
  edge: 'Proprio al limite.',
  brief: (ring) =>
    ring
      ? 'Qui l’anello dura meno di un minuto, o non compare affatto.'
      : 'Qui fa buio per meno di un minuto, o per niente.',
  busy: 'Il sito è affollato. Un attimo…',
  offline: ['Sei offline.', 'I posti che hai già guardato funzionano ancora.'],
  unmapped: 'Al momento non c’è una mappa di questo posto.',
  unseen: 'Da qui non si vede.',
  stays: (ring) => (ring ? 'Qui niente anello.' : 'Qui non farà buio.'),
  covered: (much) => `Qui la Luna copre ${the(much)} del Sole.`,
  coveredAt: (much, time, where) => `Alle ${time} la Luna copre ${the(much)} del Sole, ${where}.`,
  other: (ring, town, far) => `${upper(at(town))}, a ${far}, ${ring ? 'c’è l’anello' : 'fa buio'}.`,
  strip: (ring, far) => `${ring ? 'L’anello si vede' : 'Fa buio'} a ${far} da qui.`,

  past: {
    title: (date) => `L’eclissi ${of(date)}`,
    over: 'Questa è già passata.',
    next: (date) => `La prossima: ${date}`,
    tag: 'passata',
    seats: 'In prima fila quel giorno',
    light: (ring) => (ring ? 'Niente anello' : 'Niente buio'),
    gets: (ring) => (ring ? 'Qui si è visto l’anello.' : 'Qui si è fatto buio.'),
    main: (ring, during, time) =>
      ring
        ? `Alle ${time} è comparso l’anello, per circa ${during}.`
        : `Alle ${time} è calato il buio, per circa ${during}.`,
    hills: 'Non c’erano colline davanti.',
    clear: 'Non c’era niente davanti.',
    inTheWay: {
      tree: 'C’era un albero davanti.',
      building: 'C’era un edificio davanti.',
      hill: 'C’era una collina davanti.',
    },
    mayHide: {
      tree: 'Forse c’era un albero davanti.',
      building: 'Forse c’era un edificio davanti.',
      hill: 'Forse c’era una collina davanti.',
    },
    low: 'Qui il Sole era troppo basso.',
    brief: (ring) =>
      ring
        ? 'Qui l’anello è durato meno di un minuto, o non è comparso affatto.'
        : 'Qui si è fatto buio per meno di un minuto, o per niente.',
    stays: (ring) => (ring ? 'Qui niente anello.' : 'Qui non si è fatto buio.'),
    coveredAt: (much, time, where) => `Alle ${time} la Luna copriva ${the(much)} del Sole, ${where}.`,
    unseen: 'Da qui non si è vista.',
    strip: (ring, far) => `${ring ? 'L’anello si è visto' : 'Si è fatto buio'} a ${far} da qui.`,
  },

  near: (name) => `In zona ${name}`,
  where: (wind: number, high: High) => `${high && (high === 'low' ? 'basso ' : 'alto ')}verso ${WINDS[wind]}`,
  under: 'meno di 1 min',
  lasting: long,
  during: long,
  units: { m: 'm', km: 'km' },
  comma: ', ',
  parts: {
    patagonia: 'Patagonia',
    alaska: 'Alaska',
    caribbean: 'Caraibi',
    westAfrica: 'Africa occidentale',
    canaries: 'Canarie',
    montana: 'Montana',
    papua: 'Papua',
    hawaii: 'Hawaii',
    california: 'California',
  },
};
