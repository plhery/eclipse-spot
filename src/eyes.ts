// The camera, the compass and the place, for as long as somebody looks up through the phone. None of it leaves the
// phone.
import { Compass, type Reading } from './compass.ts';
import { held, sunAt, towards, wrongBy, type Bearing, type Gaze, type Point } from './gaze.ts';
import { declination } from './north.ts';

type At = { lat: number; lon: number };
/** Degrees from one end of the picture's longer side to the other. No browser tells; phones differ by a few. */
const WIDE = 69;
/** Degrees a compass is easily wrong by when it doesn't say. */
const EASILY = 15;
/** Milliseconds for the first word of the compass. */
const PATIENCE = 3000;

export class Eyes {
  /** The camera's picture is there. */
  sees = false;
  refused = false;
  /** Refused without a question. */
  blocked = false;
  /** Where the phone is, give or take so many kilometres. */
  here: (At & { within: number }) | null = null;
  /** Somebody is asked where the phone is, or was and didn't say. */
  place: 'asked' | 'refused' | null = null;
  /** Degrees the compass is wrong by, once somebody has set it by the Sun. */
  wrong: number | null = null;
  /** Without a compass, a finger looks around. */
  byHand = false;
  turned: Bearing;

  private compass = new Compass();
  private stream: MediaStream | null = null;
  private awake: WakeLockSentinel | null = null;
  private found = false;
  private turns = false;
  private waiting?: ReturnType<typeof setTimeout>;
  /** Degrees a finger on the Sun may be beside it. */
  private near = 0;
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
    signal.addEventListener('abort', () => clearTimeout(this.waiting));
    this.wake();
    document.addEventListener('visibilitychange', () => this.back(), { signal });
    if (await turns) {
      if (signal.aborted) return;
      const hear = (e: Event) => this.hear(e as unknown as Reading, e.type === 'deviceorientationabsolute');
      addEventListener('deviceorientation', hear, { signal });
      addEventListener('deviceorientationabsolute', hear, { signal });
      this.turns = true;
    }
    if (!signal.aborted) this.wait();
  }
  /** For a while. Without a word from the compass there is always a finger. */
  private wait() {
    clearTimeout(this.waiting);
    this.waiting = setTimeout(
      () => {
        if (this.found) return;
        this.byHand = true;
        this.changed();
      },
      this.turns ? PATIENCE : 0,
    );
  }
  private hear(r: Reading, absolute: boolean) {
    if (document.hidden) return;
    this.compass.hear(r, performance.now(), absolute || r.absolute === true);
    if (this.found || this.compass.north === null) return;
    // Only now is there anything to draw over a picture.
    this.found = true;
    this.byHand = false;
    this.changed();
    // Whoever has said no isn't asked again, unless they have been sent to the phone's settings.
    if (!this.refused || this.blocked) this.look(this.blocked);
    this.where(false);
  }
  shut() {
    this.over.abort();
    this.stop();
    this.awake?.release().catch(() => {});
  }

  /** `again`: somebody wants it after all. */
  async look(again = false) {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
    } catch (e) {
      this.refused = true;
      this.blocked = again && (e as Error).name === 'NotAllowedError';
      return this.changed();
    }
    this.stop();
    this.stream = stream;
    if (this.over.signal.aborted || document.hidden) return this.stop();
    this.refused = this.blocked = false;
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    this.sees = true;
    // Something else on the phone took it.
    stream.getVideoTracks()[0]?.addEventListener('ended', () => {
      this.sees = false;
      this.refused = true;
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
    if (document.hidden) {
      this.sees = this.found = false;
      this.compass.forget();
      return this.stop();
    }
    this.wake();
    this.wait();
  }

  /** Where the phone is. Nobody is asked before it is needed: one question at a time is enough. */
  private async where(ask: boolean) {
    const asked = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
    if (!ask && asked?.state !== 'granted') return;
    if (ask) {
      this.place = 'asked';
      this.changed();
    }
    const at = await new Promise<GeolocationPosition | null>((done) =>
      navigator.geolocation.getCurrentPosition(done, () => done(null), { maximumAge: 6e5, timeout: 15e3 }),
    );
    if (this.over.signal.aborted) return;
    if (ask) this.place = at ? null : 'refused';
    if (at) {
      const { latitude: lat, longitude: lon, accuracy } = at.coords;
      this.here = { lat, lon, within: accuracy / 1000 };
    }
    this.changed();
  }

  /** The Sun now, from everywhere the phone may be. */
  suns() {
    return (this.here ? [this.here] : this.guesses).map((p) => sunAt(p.lat, p.lon, Date.now()));
  }
  /** Set by the Sun, and the phone has been looked through ever since. */
  get exact() {
    return this.compass.shown;
  }
  /** Degrees the picture may be off by to either side. */
  get doubt() {
    if (this.byHand) return 0;
    if (this.exact) return this.near;
    const compass = Math.max(8, this.compass.doubt || EASILY);
    return Math.min(25, this.here ? compass : this.guesses.length > 1 ? 25 : compass + 4);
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
    this.near = Math.min(25, 3 / Math.cos((sun.altitude * Math.PI) / 180));
    this.compass.shown = true;
    this.changed();
    return true;
  }
}
