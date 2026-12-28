import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { entry, event } from './calendar';
import { count } from './count';
import { nextAt, type Coming } from './eclipse';
import { km } from './geo';
import { Back, Close, Glasses, Home, Look, Minus, Plus, Share, Star, Sun, Way } from './icons';
import { L, rtl } from './lang';
import { visit } from './looked';
import type { LookUp } from './lookup';
import { canLook, mayTurn } from './phone';
import type { Atlas, Place } from './places';
import { app, link, tell, useMine } from './shell';
import { show } from './show';
import { loadSkies } from './skies';
import { Stage, type Told } from './stage';
import { inSpain, WORLD } from './tiles';
import { Tongues } from './tongues';
import type { At } from './where';
import {
  always,
  apart,
  clock,
  clocks,
  country,
  dayAt,
  distance,
  glasses,
  lasting,
  metres,
  named,
  near,
  shortDay,
  tight,
  titled,
  wear,
} from './words';

type Props = {
  /** Not here yet: without all the towns nobody knows what time it is there. */
  atlas: Atlas | null;
  eclipse: Coming;
  at: At;
  /** The town it was chosen from, if any. */
  from: Place | null;
  onBack(): void;
  /** Off to a town where it does go dark. */
  onTown(town: Place): void;
  /** Off to another place to stand. */
  onSpot(at: At): void;
  /** Off to another eclipse, from the same place. */
  onEclipse(eclipse: Coming, at: At): void;
  onAnswer(): void;
  /** Tells where one has moved to, once at rest. */
  onMove(at: At): void;
};

/** Always in sight next to the picture, in the words its owner asks for. */
const photoBy = (lat: number, lon: number) =>
  inSpain(lat, lon) ? 'PNOA CC-BY 4.0 scne.es ' : WORLD ? 'Esri, Maxar ' : '';
const lookup = () => import('./lookup');
export function Spot({
  atlas,
  eclipse,
  at,
  from,
  onBack,
  onTown,
  onSpot,
  onEclipse,
  onAnswer,
  onMove,
}: Props) {
  const sky = useRef<HTMLCanvasElement>(null);
  const floor = useRef<HTMLCanvasElement>(null);
  const track = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const top = useRef<HTMLElement>(null);
  const chart = useRef<HTMLDivElement>(null);
  const compass = useRef<HTMLButtonElement>(null);
  const sure = useRef<HTMLDialogElement>(null);
  const stage = useRef<Stage | null>(null);
  const [told, setTold] = useState<Told | null>(null);
  const [when, setWhen] = useState(0);
  const now = told && !told.over && told.act !== 'wait' && when ? wear(told.day.local, when) : null;
  const next = useMemo(
    () => told?.over && nextAt(eclipse, told.lat, told.lon, Date.now()),
    [told?.over, told?.lat, told?.lon],
  );
  const [sent, setSent] = useState(false);
  const [Up, setUp] = useState<typeof LookUp | null>(null);
  /** The sky is open; whether the page may know how the phone is held. */
  const [look, setLook] = useState<Promise<boolean> | null>(null);
  const mine = useMine(eclipse.date);

  /** A hotel is itself for a few steps, then a place to be near to, then forgotten. */
  const called = (strayed: number) =>
    !at.name ? undefined : strayed < 30 ? named(at.name) : strayed < 500 ? near(at.name) : undefined;

  /** Where one stands now, before it is in the address. */
  const here = useRef<Parameters<typeof onMove>[0]>(null);
  useEffect(() => {
    if (!atlas) return;
    let last = '';
    let rest = 0;
    const look = visit(eclipse.date);
    const s = (stage.current = new Stage(
      {
        sky: sky.current!,
        floor: floor.current!,
        track: track.current!,
        sheet: sheet.current!,
        top: top.current!,
        chart: chart.current!,
        compass: compass.current!,
      },
      eclipse,
      atlas,
      at,
      (t) => {
        const { lat, lon, day, town, ...words } = t;
        const now = JSON.stringify([
          words.big,
          words.line,
          words.act,
          words.step,
          words.far,
          words.north,
          called(t.strayed),
          town.id,
          day.from,
        ]);
        clearTimeout(rest);
        here.current = { lat, lon, name: called(t.strayed) };
        // The same words a few steps on: the links in "Get ready" still have to lead there.
        rest = window.setTimeout(() => {
          onMove(here.current!);
          if (t.sees) look(here.current!, t.sees);
          setTold(t);
        }, 500);
        if (now === last) return;
        last = now;
        setTold(t);
        if (words.busy) count('busy');
        if (words.act === 'wait') return;
        onAnswer();
        count('answer', { act: words.act, date: eclipse.date });
      },
      setWhen,
    ));
    loadSkies(eclipse.date).then(
      (skies) => s.setSkies(skies),
      () => s.setSkies(null),
    );
    document.fonts.ready.then(() => s.draw());
    const key = (e: KeyboardEvent) =>
      e.key === 'Escape' && !document.querySelector('dialog[open]') && onBack();
    addEventListener('keydown', key);
    return () => {
      removeEventListener('keydown', key);
      clearTimeout(rest);
      s.destroy();
    };
  }, [!atlas]);

  const zone = told?.town.zone ?? 'UTC';
  /** In Montana it is still the evening before. */
  const that = told ? dayAt(told.day.local.max, zone) : eclipse.day;
  const act = () => {
    if (told?.act === 'move' || told?.act === 'stand') count('move');
    if (told?.act === 'next' && next) onEclipse(next, here.current!);
    else if (told?.act === 'next') onBack();
    else if (told?.act === 'move') stage.current?.move();
    else if (told?.act === 'stand' && told.stand) onSpot(told.stand);
    else if (told?.act === 'map') onBack();
    else if (told?.act === 'away' && told.out) onTown(told.out.place);
    else ready();
  };
  /** An app has its own page for it, and keeps the spot. */
  const ready = () => {
    if (!app) return show(sure.current);
    const { lat, lon } = here.current!;
    const { big: says, whole } = told!;
    const spot = { date: eclipse.date, lat, lon, name, place: place(), zone: clocks(zone) };
    tell({ do: 'mine', ...spot, says, lasts: lasting(told!.day.local.dark, eclipse), whole });
  };
  /** Through the phone's camera, for as long as there is something to see there. */
  const sees = canLook && told && !told.over && told.act !== 'wait' && told.day.local.kind !== 'none';
  // The button waits for its screen: at the spot there may be no signal.
  useEffect(() => {
    if (!sees || Up) return;
    lookup().then(
      (m) => setUp(() => m.LookUp),
      () => {},
    );
  }, [sees]);
  const lookUp = () => {
    setLook(mayTurn());
    count('sky');
  };
  const place = () => [...new Set([name, ...town, country(told!.town.country)])].map(apart).join(L.comma);
  /** The answer, read somewhere else, by somebody who has never seen this page. */
  const answer = () => {
    const line = told!.line.replace(/\d\d:\d\d( Uhr)?/, (time) => L.local(time));
    return [told!.big, line, !told!.over && L.bring(always(told!.day.local))].filter(Boolean).join(' ');
  };
  const share = async () => {
    count('share');
    onMove(here.current!);
    const url = link();
    const text = `${rtl ? '\u200f' : ''}${place()}${L.comma}${shortDay(that)}. ${answer()}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches)
      try {
        return await navigator.share({ text, url });
      } catch (e) {
        // Changed their mind.
        if ((e as Error).name === 'AbortError') return;
      }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    setSent(true);
    setTimeout(() => setSent(false), 1600);
  };
  const label = !told
    ? L.looking
    : told.act === 'sure'
      ? L.ready
      : told.act === 'next'
        ? next
          ? L.past.next(shortDay(next.day))
          : L.back
        : told.act === 'move'
          ? L.move(told.step ? metres(told.step) : '')
          : told.act === 'stand'
            ? L.there
            : told.act === 'map'
              ? L.back
              : told.act === 'away'
                ? L.away(told.out!.place.called, distance(told.out!.far))
                : L.looking;
  const off = told ? km(told.lat, told.lon, told.town.lat, told.town.lon) : 0;
  const name =
    (told ? called(told.strayed) : at.name && named(at.name)) ??
    (told ? (off > 0.7 ? near(told.town.called) : told.town.called) : '');
  useEffect(() => {
    document.title = titled(that, name);
  }, [name, that]);
  /** A beach or a hotel says little without its town. Far out the nearest one may well be the wrong one. */
  const by = from?.called ?? (told ? (off > 8 ? country(told.town.country) : told.town.called) : '');
  const town = !told || name.includes(by) ? [] : [by];
  const local = told?.day.local;
  /** Dark from then on, or as little Sun as it gets. */
  const then = local && (local.dark ? local.start : local.max);
  const way = () =>
    `https://www.google.com/maps/dir/?api=1&destination=${told!.lat.toFixed(6)}%2C${told!.lon.toFixed(6)}`;
  const street = () => {
    const { lat, lon } = told!;
    return (
      `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)}%2C${lon.toFixed(6)}` +
      `&heading=${local!.azimuth.toFixed(0)}&pitch=${Math.min(80, local!.altitude).toFixed(0)}&fov=90`
    );
  };

  return (
    <main class={`spot${told ? '' : ' wait'}`} tabIndex={-1} aria-label={name}>
      <header ref={top} class="top">
        <button class="leave" onClick={onBack}>
          <Back />
          {L.map}
        </button>
        <p>
          <bdi>{name}</bdi>
          <small>
            {town.map((t) => (
              <bdi>{t}</bdi>
            ))}
            {(town.length ? L.comma : '') + shortDay(that)}
          </small>
        </p>
        {app && told && !told.over && told.act !== 'wait' && (
          <button
            class="share"
            onClick={ready}
            aria-label={L.mine}
            aria-pressed={!!mine && km(mine.lat, mine.lon, told.lat, told.lon) < 0.012}
          >
            <Star />
          </button>
        )}
        {sees && Up && (
          <button class="share" onClick={lookUp} aria-label={L.look}>
            <Look />
          </button>
        )}
        <button class="share" onClick={share} disabled={!told} aria-label={L.share}>
          {sent ? L.copied : <Share />}
        </button>
      </header>
      <canvas ref={sky} role="img" aria-label={L.view} />
      {!told && <i class={`dark-sun ${eclipse.kind} soon`} />}
      <div class="time">
        {now && (
          <button class={now.off ? 'wear off' : 'wear'} onClick={() => show(sure.current)}>
            <Glasses />
            {now.text}
          </button>
        )}
        {told?.over && told.act !== 'wait' && <span class="wear">{L.past.over}</span>}
        {/* The slider says it already. */}
        <output aria-hidden="true">{when ? clock(when, zone) : ''}</output>
        <div class="rail">
          <canvas ref={track} />
          <input
            type="range"
            aria-label={L.time}
            aria-valuetext={when ? clock(when, zone) : ''}
            min={told?.day.from ?? 0}
            max={told?.day.to ?? 1}
            step={5000}
            value={when}
            onInput={(e) => stage.current?.setWhen(+e.currentTarget.value)}
          />
        </div>
      </div>
      <div class="chart" ref={chart} />
      <canvas ref={floor} class="floor" tabIndex={0} role="application" aria-label={L.ground} />
      <div class="tools">
        <button aria-label={L.further} onClick={() => stage.current?.nearer(false)}>
          <Minus />
        </button>
        <button aria-label={L.nearer} onClick={() => stage.current?.nearer(true)}>
          <Plus />
        </button>
        <button
          class="compass"
          ref={compass}
          aria-label={told?.north ? L.sunUp : L.northUp}
          onClick={() => stage.current?.turn()}
        >
          <i />
          {L.north}
        </button>
      </div>
      <section class="sheet" ref={sheet} aria-live="polite">
        <h1>{told ? tight(told.big) : L.looking}</h1>
        <p>{told && tight(told.line)}</p>
        <a class="by" href="about.html" target="_blank">
          {told?.near && photoBy(told.lat, told.lon)}
          {told?.far ? '© OpenMapTiles, OpenStreetMap' : '© OpenStreetMap, Overture'}
        </a>
        <div class="do">
          <button class="main" onClick={act} disabled={!told || told.act === 'wait'}>
            {tight(label)}
          </button>
          {told?.act === 'sure' && (
            <a class="way" href={way()} target="_blank" rel="noopener" onClick={() => count('directions')}>
              <Way />
              {L.way}
            </a>
          )}
        </div>
      </section>
      <dialog
        ref={sure}
        aria-label={L.ready}
        tabIndex={-1}
        onClick={(e) => e.target === sure.current && sure.current?.close()}
      >
        <button class="close" aria-label={L.close} onClick={() => sure.current?.close()}>
          <Close />
        </button>
        <h2>{L.ready}</h2>
        {told && local && (
          <ol>
            <li>
              <Home />
              <div>
                <h3>{L.home[0]}</h3>
                <p>{L.home[1]}</p>
                <a href={street()} target="_blank" rel="noopener">
                  {L.home[2]}
                </a>
                {sees && Up && <button onClick={lookUp}>{L.look}</button>}
              </div>
            </li>
            <li>
              <Sun />
              <div>
                <h3>{L.before[0]}</h3>
                <p>
                  {L.before[1]}
                  <b>{clock(then!, zone)}</b>
                  {L.before[2]}
                </p>
                <a href={way()} target="_blank" rel="noopener" onClick={() => count('directions')}>
                  {L.way}
                </a>
                {!app && (
                  <a
                    {...entry({
                      title: event(local, zone),
                      from: told.day.from,
                      to: told.day.to,
                      where: place(),
                      text: answer(),
                      link: link(),
                    })}
                    onClick={() => count('calendar')}
                  >
                    {L.calendar}
                  </a>
                )}
              </div>
            </li>
            <li>
              <Glasses />
              <div>
                <h3>{L.glasses[0]}</h3>
                <p>
                  {L.glasses[1]} {glasses(local)}
                </p>
              </div>
            </li>
          </ol>
        )}
        <p class="credit">
          {L.heights}{' '}
          <a href="about.html" target="_blank">
            {L.privacy}
          </a>
        </p>
        {!app && <Tongues />}
      </dialog>
      {look && Up && told && (
        <Up
          eclipse={eclipse}
          local={told.day.local}
          lat={told.lat}
          lon={told.lon}
          zone={zone}
          name={name}
          day={shortDay(that)}
          turns={look}
          onClose={() => setLook(null)}
        />
      )}
    </main>
  );
}
