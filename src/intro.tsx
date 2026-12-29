// What this is, in a short film without words, and a way straight to the best of it.
import { useEffect, useRef, useState } from 'preact/hooks';
import { count } from './count';
import { ECLIPSES, isAhead, localEclipse, type Coming } from './eclipse';
import { Close, Pause, Play } from './icons';
import { L } from './lang';
import type { Atlas } from './places';
import { show } from './show';
import type { At } from './where';
import { wide } from './wide';
import { day, lasting } from './words';

/** The films, tall and wide, each with one picture out of it: made by film/make.sh. */
const FILES = import.meta.glob<string>('./film/*.{mp4,jpg}', {
  eager: true,
  query: '?url',
  import: 'default',
});
/** What they show: film/intro.ts has the same spots. */
const FILMS = {
  total: { date: '2027-08-02', name: 'Chefchaouen', country: 'MA', lat: 35.17579, lon: -5.2727 },
  ring: { date: '2027-02-06', name: 'Esquel', country: 'AR', lat: -42.91397, lon: -71.31186 },
};
/** When each of the four steps begins, and the end, in seconds. */
const STEPS = [0, 2.9, 5.6, 13, 16];
/** While the town and its dark are in the picture: not over the ground, where there is a spot to see. */
const named = (t: number) => (t > 1.1 && t < 2.8) || (t > 6.2 && t < 12.9);
/** While the phone is held still: the day goes on it. */
const held = (t: number) => t > 13.8 && t < 15.2;

const SEEN = 'intro';
/** Never over a place somebody was sent, nor twice. */
export function first() {
  try {
    return location.hash.length < 2 && !localStorage.getItem(SEEN);
  } catch {
    // Some browsers keep nothing: they would see it every time.
    return false;
  }
}
export function saw() {
  try {
    localStorage.setItem(SEEN, '1');
  } catch {
    // See above.
  }
}

const saving = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!saving();

type Props = {
  eclipse: Coming;
  atlas: Atlas | null;
  onTry(eclipse: Coming, at: At): void;
  onPick(): void;
  onClose(): void;
};
export function Intro({ eclipse, atlas, onTry, onPick, onClose }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [step, setStep] = useState(still() ? 2 : 0);
  const [chosen, setChosen] = useState(still());
  const [dated, setDated] = useState(false);
  const kind = eclipse.kind === 'ring' ? 'ring' : 'total';
  const { date, name, country, lat, lon } = FILMS[kind];
  const shown = ECLIPSES.find((e) => e.date === date)!;
  const called = atlas?.find(name, country)?.called ?? name;
  const file = (type: string) => FILES[`./film/${kind}-${wide() ? 'wide' : 'tall'}.${type}`];

  useEffect(() => {
    show(box.current);
    // A phone that saves its battery plays nothing by itself: the picture says what it shows.
    if (!still())
      film.current!.play().catch(() => {
        setStep(2);
        setChosen(true);
      });
    let next = 0;
    const tick = () => {
      next = requestAnimationFrame(tick);
      const t = film.current?.currentTime;
      if (!t) return;
      box.current!.style.setProperty('--at', t.toFixed(2));
      setStep(STEPS.findLastIndex((from) => t >= from));
      setChosen(named(t));
      setDated(held(t));
    };
    tick();
    return () => cancelAnimationFrame(next);
  }, []);
  const play = () => (on ? film.current!.pause() : film.current!.play().catch(() => {}));
  const used = useRef(false);
  const close = () => box.current?.close();
  const ahead = isAhead(shown, Date.now());
  return (
    <dialog
      ref={box}
      class="intro"
      aria-label={L.intro.name}
      tabIndex={-1}
      onClose={() => {
        count(used.current ? 'intro tried' : 'intro closed');
        onClose();
      }}
      onClick={(e) => e.target === box.current && close()}
    >
      <div class="film">
        <video
          ref={film}
          src={file('mp4')}
          poster={file('jpg')}
          preload={still() ? 'none' : 'auto'}
          muted
          loop
          playsInline
          disablePictureInPicture
          aria-hidden="true"
          onPlaying={() => setOn(true)}
          onPause={() => setOn(false)}
          // A phone that is turned gets the other film.
          onEmptied={() => setOn(false)}
          onClick={play}
        />
        <p class={`${kind} ${chosen ? 'chosen' : ''}`}>
          <bdi>{called}</bdi>
          <small>
            {lasting(localEclipse(shown, lat, lon).dark, shown)} {L.word(kind === 'ring')}
          </small>
        </p>
        <div class="held" aria-hidden="true">
          <b class={`${kind} ${dated ? 'chosen' : ''}`}>{day(date)}</b>
        </div>
        <button class="play" aria-label={on ? L.intro.pause : L.intro.play} onClick={play}>
          {on ? <Pause /> : <Play />}
        </button>
      </div>
      <button class="close" aria-label={L.close} onClick={close}>
        <Close />
      </button>
      <div class="steps" aria-hidden="true">
        {STEPS.slice(1).map((to, i) => (
          <i key={i} style={{ '--from': STEPS[i], '--long': to - STEPS[i] }} />
        ))}
      </div>
      {/* The eye reads them one at a time. */}
      <ol>
        {L.intro.steps(kind === 'ring').map((says, i) => (
          <li key={i} class={i === step ? 'on' : ''}>
            {says}
          </li>
        ))}
      </ol>
      <button
        class="main"
        onClick={() => {
          used.current = true;
          close();
          if (ahead) onTry(shown, { lat, lon, name: called });
          else onPick();
        }}
      >
        {ahead ? L.intro.go(called) : L.intro.steps(false)[0]}
      </button>
    </dialog>
  );
}
