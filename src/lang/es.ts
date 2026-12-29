import type { High, Lang } from './en';

const WINDS = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
const long = (min: number, s: number) => (min ? `${min} min${s ? ` ${s} s` : ''}` : `${s} s`);

/** Glasses have another name in every country: gafas (puestas), lentes, anteojos (puestos). */
export const spanish = (gafas: string, o: 'a' | 'o'): Lang => ({
  line: 'Encuentra tu sitio para el eclipse',
  title: (date, place) => (place ? `${place}, eclipse del ${date}` : `Dónde ver el eclipse del ${date}`),
  description:
    'Hotel, playa o calle: ¿dónde se ve mejor el eclipse total de Sol del 2 de agosto de 2027, sin edificios, árboles ni cerros delante, y cuánto dura la oscuridad?',
  pick: 'Elige un hotel, una playa o una calle y mira si algo tapa la vista.',
  picture: 'Un Sol negro de borde brillante sobre unos árboles y una casa al anochecer',

  tap: 'Toca el punto exacto',
  whole: 'Todo el recorrido',
  hotel: 'Hotel, playa, calle',
  town: 'Pueblo o ciudad',
  clear: 'Borrar',
  here: 'Dónde estoy',
  seats: 'En primera fila',
  free: 'Sin nada delante',
  centre: (far) => `a ${far} del centro`,
  none: 'Sin eclipse',
  light: (ring) => (ring ? 'Sin anillo' : 'Sigue de día'),
  word: (ring) => (ring ? 'de anillo' : 'de oscuridad'),
  nothing: 'Nada con ese nombre. Prueba con la ciudad.',
  silent: 'La búsqueda no responde. Toca el mapa.',
  shy: 'Tu teléfono no dice dónde estás. Escríbelo.',
  noMap: 'El mapa no se abre aquí. Escribe un lugar.',
  which: '¿Qué eclipse?',
  close: 'Cerrar',
  intro: {
    name: 'Cómo funciona',
    steps: (ring) => [
      'Elige un lugar',
      'Busca una vista despejada',
      ring ? 'Mira cómo se forma el anillo' : 'Mira cómo se hace de noche',
      'Localiza el eclipse en el cielo',
    ],
    go: (town) => `Pruébalo en ${town}`,
    play: 'Reproducir',
    pause: 'Pausar',
  },
  language: 'Idioma',

  looking: 'Mirando…',
  map: 'Mapa',
  back: 'Volver al mapa',
  ready: 'Prepárate',
  way: 'Cómo llegar',
  move: (far) => (far ? `Muéveme ${far}` : 'Muéveme'),
  there: 'Llévame ahí',
  away: (town, far) => `Llévame a ${town}, a ${far}`,
  mine: 'Mi sitio',
  look: 'Verlo en el cielo',
  share: 'Compartir este lugar',
  copied: 'Copiado',
  local: (time) => `${time} (hora local)`,
  bring: (always) => `Lleva ${gafas} de eclipse${always ? ` y déjatel${o}s puest${o}s todo el tiempo` : ''}.`,
  sources: 'Fuentes',
  privacy: 'Fuentes y privacidad',
  view: 'Lo que se ve desde ahí, mirando hacia el Sol',
  time: 'Hora',
  ground: 'Mapa alrededor de tu punto. Arrastra o usa las flechas para moverlo.',
  further: 'Alejar',
  nearer: 'Acercar',
  sunUp: 'Girar el mapa hacia el Sol',
  northUp: 'Girar el mapa hacia el norte',
  north: 'N',

  home: ['Desde casa', 'Mira dónde estará el Sol.', 'Abrir Street View'],
  before: ['El día antes', 'Ponte aquí a las ', '. ¿Te da el sol en la cara? Entonces lo verás.'],
  calendar: 'Añadir al calendario',
  event: {
    dark: 'Eclipse: se hace de noche a las 0:00',
    ring: 'Eclipse: anillo a las 0:00',
    most: 'Eclipse: máximo a las 0:00',
  },
  glasses: [
    `${gafas[0].toUpperCase()}${gafas.slice(1)} de eclipse`,
    `Nunca mires al Sol sin ${gafas} de eclipse certificad${o}s.`,
  ],
  keep: {
    total: `Solo puedes quitártel${o}s mientras esté completamente oscuro. Póntel${o}s otra vez antes de que vuelva la luz.`,
    ring: `Déjatel${o}s puest${o}s todo el tiempo. Aunque sea un anillo, sigue siendo el Sol.`,
    none: `Déjatel${o}s puest${o}s todo el tiempo. Aquí nunca llega a oscurecer del todo.`,
    edge: `Déjatel${o}s puest${o}s todo el tiempo. Aquí puede que no llegue a oscurecer del todo.`,
  },
  wear: {
    always: `Siempre con ${gafas} de eclipse`,
    off: `${gafas[0].toUpperCase()}${gafas.slice(1)} puest${o}s salvo en plena oscuridad`,
    on: `Con ${gafas} de eclipse`,
  },
  heights: 'Las alturas se miden desde el espacio y pueden fallar.',

  main: (ring, during, time) =>
    ring
      ? `A las ${time} se forma el anillo y dura ${during}.`
      : `A las ${time} se hace de noche durante ${during}.`,
  yes: 'Lo verás.',
  clouds: 'Sí, si las nubes te dejan.',
  roof: 'Desde la azotea, sí.',
  until: (time) => `El principio queda tapado hasta las ${time}.`,
  tide: 'Marea alta: puede quedar poca playa.',
  sunny: (n) =>
    n > 19
      ? 'Ese día hace sol casi todos los años.'
      : n < 1
        ? 'Ese día casi nunca hace sol.'
        : `Ese día hace sol ${n} de cada 20 años.`,
  skies: ['suele hacer sol', 'a menudo soleado', 'a menudo nublado', 'suele estar nublado'],
  inTheWay: { tree: 'Lo tapa un árbol.', building: 'Lo tapa un edificio.', hill: 'Lo tapa un cerro.' },
  mayHide: {
    tree: 'Aquí puede taparlo un árbol.',
    building: 'Aquí puede taparlo un edificio.',
    hill: 'Aquí puede taparlo un cerro.',
  },
  about: (tall, far) => (tall ? `${tall} de alto, a ${far}.` : `A ${far}.`),
  behind: (far) => `Y detrás hay un cerro, a ${far}.`,
  untold: (far, open) =>
    `El edificio ${far ? `que está a ${far}` : 'de al lado'} puede ${open ? 'ser más alto de lo que parece' : 'taparlo aquí'}.`,
  misses: 'Al mapa le faltan edificios a tu alrededor.',
  tight: 'Está muy justo: no se sabe.',
  unsure: 'Desde aquí no se sabe.',
  step: (far) => `Apártate ${far}.`,
  walk: (far) => `Mejor camina ${far}.`,
  go: (far) => `Mejor a ${far} de aquí.`,
  to: (name) => `En ${name}.`,
  seeAt: (name, far) => `Lo verás desde ${name}, a ${far}.`,
  water: ['Eso es agua.', 'Perfecto si tienes un barco.'],
  tree: ['Estás debajo de un árbol.', 'Sal de ahí debajo.'],
  low: ['El Sol está demasiado bajo aquí.', 'Queda justo en el horizonte'],
  sits: 'El Sol queda justo en el horizonte',
  gets: (ring) => (ring ? 'Aquí hay anillo.' : 'Aquí se hace de noche.'),
  hills: 'Aún no sabemos la altura de casas y árboles aquí.',
  edge: 'Justo en el borde.',
  brief: (ring) => `Aquí ${ring ? 'el anillo' : 'la oscuridad'} dura menos de un minuto, si es que llega.`,
  busy: 'Hay mucha gente conectada. Un momento…',
  offline: ['No tienes conexión.', 'Los lugares que ya abriste siguen funcionando.'],
  unmapped: 'Ahora mismo no hay mapa de este lugar.',
  unseen: 'Desde aquí no lo verás.',
  stays: (ring) => (ring ? 'Aquí no hay anillo.' : 'Aquí no se hará de noche.'),
  covered: (much) => `Aquí, ${much} cubierto.`,
  coveredAt: (much, time, where) => `Sol cubierto al ${much} a las ${time}, ${where}.`,
  other: (ring, town, far) => `En ${town}, a ${far}, sí ${ring ? 'hay anillo' : 'se hace de noche'}.`,
  strip: (ring, far) => `La zona ${ring ? 'del anillo' : 'oscura'} queda a ${far}.`,

  past: {
    title: (date) => `El eclipse del ${date}`,
    over: 'Este ya pasó.',
    next: (date) => `El próximo: ${date}`,
    tag: 'ya pasó',
    seats: 'En primera fila ese día',
    light: (ring) => (ring ? 'Sin anillo' : 'Siguió de día'),
    gets: (ring) => (ring ? 'Aquí se vio el anillo.' : 'Aquí se hizo de noche.'),
    main: (ring, during, time) =>
      ring
        ? `A las ${time} se formó el anillo y duró ${during}.`
        : `A las ${time} llegó la oscuridad y duró ${during}.`,
    hills: 'No había ningún cerro delante.',
    clear: 'No había nada delante.',
    inTheWay: {
      tree: 'Lo tapaba un árbol.',
      building: 'Lo tapaba un edificio.',
      hill: 'Lo tapaba un cerro.',
    },
    mayHide: {
      tree: 'Quizá había un árbol delante.',
      building: 'Quizá había un edificio delante.',
      hill: 'Quizá había un cerro delante.',
    },
    low: 'El Sol estaba demasiado bajo aquí.',
    brief: (ring) => `Aquí ${ring ? 'el anillo' : 'la oscuridad'} duró menos de un minuto, si es que llegó.`,
    stays: (ring) => (ring ? 'Aquí no hubo anillo.' : 'Aquí no se hizo de noche.'),
    coveredAt: (much, time, where) => `Sol cubierto al ${much} a las ${time}, ${where}.`,
    unseen: 'Desde aquí no se vio.',
    strip: (ring, far) => `La zona ${ring ? 'del anillo' : 'oscura'} quedaba a ${far}.`,
  },

  near: (name) => `Cerca de ${name}`,
  where: (wind: number, high: High) =>
    `${high && (high === 'low' ? 'bajo, ' : 'alto, ')}hacia el ${WINDS[wind]}`,
  under: 'menos de 1 min',
  lasting: long,
  during: (min, s) => `${min > 1 ? 'unos' : 'cerca de'} ${long(min, s)}`,
  units: { m: 'm', km: 'km' },
  comma: ', ',
  parts: {
    patagonia: 'Patagonia',
    alaska: 'Alaska',
    caribbean: 'Caribe',
    westAfrica: 'África occidental',
    canaries: 'Canarias',
    montana: 'Montana',
    papua: 'Papúa',
    hawaii: 'Hawái',
    california: 'California',
  },
});
export const es = spanish('gafas', 'a');
