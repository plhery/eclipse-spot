// The camera, the compass and the place, for as long as somebody looks up through the phone. None of it leaves the
// phone.
import { Compass, type Reading } from './compass.ts';
import { held, sunAt, towards, wrongBy, type Bearing, type Gaze, type Point } from './gaze.ts';
import { declination } from './north.ts';

type At = { lat: number; lon: number };
/** Degrees from one end of the picture's longer side to the other. No browser tells; phones differ by a few. */
const WIDE = 69;
/** Milliseconds for the first word of the compass. */
const PATIENCE = 3000;

export class Eyes {
  /** The camera's picture is there. */
  sees = false;
  refused = false;
  /** Where the phone is. */
  here: At | null = null;
  /** Degrees the compass is wrong by, once somebody has set it by the Sun. */
  wrong: number | null = null;
  /** Without a compass, a finger looks around. */
  byHand = false;
  turned: Bearing;

  private compass = new Compass();
  private stream: MediaStream | null = null;
  private awake: WakeLockSentinel | null = null;
  private found = false;
  private over = new AbortController();

  constructor(
    private video: HTMLVideoElement,
    to: Bearing,
    /** Where the phone may as well be until it says, all of them. */
    private guesses: At[],
    private changed: () => void,
  ) {
    this.turned = { azimuth: to.azimuth, altitude: Math.min(to.altitude, 60) };
  }

  /** `turns`: whether it may know how the phone is held. */
  async open(turns: Promise<boolean>) {
    const { signal } = this.over;
    this.wake();
    document.addEventListener('visibilitychange', () => this.back(), { signal });
    if (await turns) {
      if (signal.aborted) return;
      const hear = (e: Event) => this.hear(e as unknown as Reading, e.type === 'deviceorientationabsolute');
      addEventListener('deviceorientation', hear, { signal });
      addEventListener('deviceorientationabsolute', hear, { signal });
      await new Promise((done) => setTimeout(done, PATIENCE));
    }
    if (signal.aborted || this.found) return;
    this.byHand = true;
    this.changed();
  }
  private hear(r: Reading, absolute: boolean) {
    this.compass.hear(r, performance.now(), absolute || r.absolute === true);
    if (this.found || this.compass.north === null) return;
    // Only now is there anything to draw over a picture.
    this.found = true;
    this.byHand = false;
    this.changed();
    this.look();
    this.where(false);
  }
  shut() {
    this.over.abort();
    this.stop();
    this.awake?.release().catch(() => {});
  }

  async look() {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
    } catch {
      this.refused = true;
      return this.changed();
    }
    this.stop();
    this.stream = stream;
    if (this.over.signal.aborted) return this.stop();
    this.refused = false;
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    this.sees = true;
    // Something else on the phone took it.
    stream.getVideoTracks()[0]?.addEventListener('ended', () => {
      this.sees = false;
      this.changed();
    });
    this.changed();
  }
  private stop() {
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = null;
  }
  private wake() {
    navigator.wakeLock?.request('screen').then(
      (lock) => {
        this.awake = lock;
        if (this.over.signal.aborted) lock.release().catch(() => {});
      },
      () => {},
    );
  }
  private back() {
    if (document.hidden) return;
    this.wake();
    if (this.sees) this.video.play().catch(() => {});
  }

  /** Where the phone is. Nobody is asked before it is needed: one question at a time is enough. */
  private async where(ask: boolean) {
    const asked = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
    if (!ask && asked?.state !== 'granted') return;
    const at = await new Promise<GeolocationPosition | null>((done) =>
      navigator.geolocation.getCurrentPosition(done, () => done(null), { maximumAge: 6e5, timeout: 15e3 }),
    );
    if (!at || this.over.signal.aborted) return;
    this.here = { lat: at.coords.latitude, lon: at.coords.longitude };
    this.changed();
  }

  /** The Sun now, from everywhere the phone may be. */
  suns() {
    return (this.here ? [this.here] : this.guesses).map((p) => sunAt(p.lat, p.lon, Date.now()));
  }
  /** Degrees the picture may be off by to either side. A phone's compass is easily wrong by eight. */
  get doubt() {
    return this.here ? Math.max(8, Math.min(25, this.compass.doubt)) : this.guesses.length > 1 ? 25 : 12;
  }
  /** Degrees from the compass's north to the true one. */
  private get lean() {
    const at = this.here ?? (this.guesses.length > 1 ? null : this.guesses[0]);
    return at ? declination(at.lat, at.lon, Date.now()) : 0;
  }

  /** What is where on a screen of that size. */
  gaze(w: number, h: number): Gaze | null {
    const { own, north } = this.compass;
    if (!this.byHand && (!own || north === null)) return null;
    const [long, short] = [Math.max(w, h), Math.min(w, h)];
    // The picture fills the screen, whichever way it is held.
    const { videoWidth: vw, videoHeight: vh } = this.video;
    const wide =
      this.sees && vw && vh ? Math.max(vw, vh) * Math.max(w / vw, h / vh) : Math.max(long, (short * 16) / 9);
    const angle = window.orientation ?? screen.orientation?.angle ?? 0;
    return {
      held: this.byHand ? towards(this.turned) : held(own!, (4 - angle / 90) & 3),
      off: this.byHand ? 0 : this.lean - north! + (this.wrong ?? 0),
      focal: wide / 2 / Math.tan(((WIDE / 2) * Math.PI) / 180),
      middle: { x: w / 2, y: h / 2 },
    };
  }

  /** The Sun is there on the screen: false if it cannot be, nothing if nobody can tell. */
  async set(p: Point, w: number, h: number): Promise<boolean | undefined> {
    // As it is held now: by the time somebody has said where the phone is, it looks elsewhere.
    const gaze = this.gaze(w, h);
    if (!gaze || this.byHand || !this.sees) return;
    const [north, now] = [this.compass.north!, Date.now()];
    if (!this.here) await this.where(true);
    if (!this.here || this.over.signal.aborted) return;
    const sun = sunAt(this.here.lat, this.here.lon, now);
    if (sun.altitude < 3) return false;
    const wrong = wrongBy(gaze, sun, p, gaze.off + north - this.lean);
    if (wrong === null) return false;
    this.wrong = wrong;
    this.compass.shown = true;
    this.changed();
    return true;
  }
}
