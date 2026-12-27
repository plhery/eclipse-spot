import type { Code } from './list';

const en = {
  /** What happens that day, one line each with its time. The Moon takes its first bite of the Sun, then its last. */
  first: 'First bite',
  dark: 'Dark for %@',
  ring: 'Ring for %@',
  most: 'Most of it covered',
  light: 'Light again',
  last: 'Last bite',
  /** Back to the ground and the view around that spot. */
  around: 'Look around',
  remove: 'Remove',
  /** This spot opens without one. */
  offline: 'Works without a signal',
  /** Why the phone is asked where it is. */
  where: 'To show what the Sun does where you stand.',
};
type Words = typeof en;

/** What only the app for the phone says, besides the words of the site: ios/pack.ts puts both in there. */
export const APP: Record<Code, Words> = {
  en,
  es: {
    first: 'Primer mordisco',
    dark: 'Oscuro durante %@',
    ring: 'Anillo durante %@',
    most: 'Máximo',
    light: 'Vuelve la luz',
    last: 'Último mordisco',
    around: 'Mirar alrededor',
    remove: 'Quitar',
    offline: 'Funciona sin cobertura',
    where: 'Para mostrar qué hace el Sol donde estás.',
  },
  pt: {
    first: 'Primeira mordida',
    dark: 'Escuro por %@',
    ring: 'Anel por %@',
    most: 'Máximo',
    light: 'A luz volta',
    last: 'Última mordida',
    around: 'Olhar em volta',
    remove: 'Remover',
    offline: 'Funciona sem sinal',
    where: 'Para mostrar o que o Sol faz onde você está.',
  },
  fr: {
    first: 'Première bouchée',
    dark: 'Nuit pendant %@',
    ring: 'Anneau pendant %@',
    most: 'Maximum',
    light: 'Le jour revient',
    last: 'Dernière bouchée',
    around: 'Regarder autour',
    remove: 'Retirer',
    offline: 'Marche sans réseau',
    where: 'Pour montrer ce que fait le Soleil là où vous êtes.',
  },
  de: {
    first: 'Erster Biss',
    dark: '%@ dunkel',
    ring: '%@ Ring',
    most: 'Höhepunkt',
    light: 'Wieder hell',
    last: 'Letzter Biss',
    around: 'Umsehen',
    remove: 'Entfernen',
    offline: 'Geht auch ohne Netz',
    where: 'Um zu zeigen, was die Sonne an deinem Standort macht.',
  },
  it: {
    first: 'Primo morso',
    dark: 'Buio per %@',
    ring: 'Anello per %@',
    most: 'Massimo',
    light: 'Torna la luce',
    last: 'Ultimo morso',
    around: 'Guardati intorno',
    remove: 'Rimuovi',
    offline: 'Funziona anche senza rete',
    where: 'Per mostrare cosa fa il Sole nel punto in cui ti trovi.',
  },
  ar: {
    first: 'أول قضمة',
    dark: 'ظلام لمدة %@',
    ring: 'حلقة لمدة %@',
    most: 'الذروة',
    light: 'يعود الضوء',
    last: 'آخر قضمة',
    around: 'انظر حولك',
    remove: 'إزالة',
    offline: 'يعمل بلا إشارة',
    where: 'لإظهار ما تفعله الشمس حيث تقف.',
  },
};
