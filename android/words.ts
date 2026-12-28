import type { Code } from '../src/lang/list.ts';

/** Under the alarm, with months to go. The second opens the phone’s settings. */
export const ASLEEP: Record<Code, { forgets: string; change: string }> = {
  en: {
    forgets: 'If you don’t open the app for 3 months, your phone turns this alarm off.',
    change: 'Change that',
  },
  es: {
    forgets: 'Si no abres la app en 3 meses, el teléfono apagará esta alarma.',
    change: 'Cámbialo',
  },
  pt: {
    forgets: 'Se você ficar 3 meses sem abrir o app, o celular desliga este alarme.',
    change: 'Mude isso',
  },
  fr: {
    forgets: 'Si vous n’ouvrez pas l’app pendant 3 mois, le téléphone coupe cette alarme.',
    change: 'Changer ça',
  },
  de: {
    forgets: 'Öffnest du die App 3 Monate nicht, schaltet das Handy diesen Wecker ab.',
    change: 'Das ändern',
  },
  it: {
    forgets: 'Se non apri l’app per 3 mesi, il telefono spegne questa sveglia.',
    change: 'Cambia',
  },
  ar: {
    forgets: 'إذا لم تفتح التطبيق مدة 3 أشهر، فسيوقف الهاتف هذا المنبّه.',
    change: 'غيّر ذلك',
  },
};
