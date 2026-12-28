import type { Code } from './list';

const en = {
  /** The compass is only good for that much. */
  rough: 'Roughly here',
  /** Sets the compass by the Sun. */
  tap: 'Is the real Sun on the screen? Tap it there.',
  /** Under everything the camera shows, as long as the Sun is up: whoever aims at it is tempted. */
  never: 'Don’t look at the Sun, not even past your phone.',
  wrong: 'That isn’t the Sun.',
  /** How far the spot is from the phone. */
  away: '%@ from here',
  camera: 'Allow the camera',
  /** Below, only for the site. After a second no, only the settings help. */
  settings: 'Allow the camera in your browser’s settings.',
  /** Why it asks for the place once somebody has tapped the Sun. */
  place: 'The Sun’s position depends on where you are.',
  /** On a phone without a compass. */
  drag: 'Drag to look around.',
};

/** What is said over the sky, on the site and in the apps. It comes with src/lookup.tsx, not with every page. */
export const SKY: Record<Code, typeof en> = {
  en,
  es: {
    rough: 'Más o menos aquí',
    tap: '¿Aparece el Sol real en la pantalla? Tócalo ahí.',
    never: 'No mires al Sol, ni siquiera por encima del teléfono.',
    wrong: 'Eso no es el Sol.',
    away: 'A %@ de aquí',
    camera: 'Permitir la cámara',
    settings: 'Permite la cámara en los ajustes del navegador.',
    place: 'La posición del Sol depende de dónde estés.',
    drag: 'Desliza el dedo para mirar alrededor.',
  },
  pt: {
    rough: 'Mais ou menos aqui',
    tap: 'O Sol de verdade aparece na tela? Toque nele.',
    never: 'Não olhe para o Sol, nem por cima do celular.',
    wrong: 'Isso não é o Sol.',
    away: 'A %@ daqui',
    camera: 'Permitir a câmera',
    settings: 'Permita a câmera nas configurações do navegador.',
    place: 'A posição do Sol depende de onde você está.',
    drag: 'Arraste para olhar em volta.',
  },
  fr: {
    rough: 'À peu près ici',
    tap: 'Le vrai Soleil est à l’écran\u202f? Touchez-le.',
    never: 'Ne regardez pas le Soleil, même par-dessus le téléphone.',
    wrong: 'Ce n’est pas le Soleil.',
    away: 'À %@ d’ici',
    camera: 'Autoriser la caméra',
    settings: 'Autorisez la caméra dans les réglages du navigateur.',
    place: 'La position du Soleil dépend de l’endroit où vous êtes.',
    drag: 'Glissez le doigt pour regarder autour de vous.',
  },
  de: {
    rough: 'Ungefähr hier',
    tap: 'Ist die echte Sonne auf dem Bildschirm? Tipp sie dort an.',
    never: 'Nicht in die Sonne schauen, auch nicht am Handy vorbei.',
    wrong: 'Das ist nicht die Sonne.',
    away: '%@ von hier',
    camera: 'Kamera erlauben',
    settings: 'Erlaub die Kamera in den Einstellungen des Browsers.',
    place: 'Wo die Sonne steht, hängt davon ab, wo du bist.',
    drag: 'Wisch, um dich umzusehen.',
  },
  it: {
    rough: 'Più o meno qui',
    tap: 'Il Sole vero è sullo schermo? Toccalo lì.',
    never: 'Non guardare il Sole, nemmeno oltre il bordo del telefono.',
    wrong: 'Quello non è il Sole.',
    away: 'A %@ da qui',
    camera: 'Consenti l’uso della fotocamera',
    settings: 'Consenti l’uso della fotocamera nelle impostazioni del browser.',
    place: 'La posizione del Sole dipende da dove ti trovi.',
    drag: 'Trascina per guardarti intorno.',
  },
  ar: {
    rough: 'هنا تقريبًا',
    tap: 'هل تظهر الشمس الحقيقية على الشاشة؟ المسها.',
    never: 'لا تنظر إلى الشمس، ولا حتى من جانب الهاتف.',
    wrong: 'هذه ليست الشمس.',
    away: 'على بُعد %@ من هنا',
    camera: 'السماح باستخدام الكاميرا',
    settings: 'اسمح باستخدام الكاميرا من إعدادات المتصفح.',
    place: 'موضع الشمس يعتمد على مكانك.',
    drag: 'اسحب لتنظر حولك.',
  },
};
