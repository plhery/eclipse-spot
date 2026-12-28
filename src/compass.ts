// How a phone is held, from what its browser says of it. Two things are told apart: its own turning, which is smooth
// but counted from any start, and where magnetic north is in that, which is shaky and taken as the mean of a while.
import { cross, type Held, type Ray } from './gaze.ts';
import { turn } from './geo.ts';

const RAD = Math.PI / 180;

/** A DeviceOrientationEvent, with what only an iPhone adds. */
export type Reading = {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  absolute?: boolean;
  /** Clockwise from magnetic north; the other is the degrees it may be wrong by, below zero as long as it can't tell. */
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};

/** The phone's own right, top and face, as north, west and up, for the three angles of the browsers' standard. */
export function axes(alpha: number, beta: number, gamma: number): Held {
  const [ca, sa] = [Math.cos(alpha * RAD), Math.sin(alpha * RAD)];
  const [cb, sb] = [Math.cos(beta * RAD), Math.sin(beta * RAD)];
  const [cg, sg] = [Math.cos(gamma * RAD), Math.sin(gamma * RAD)];
  return [
    [sa * cg + ca * sb * sg, sa * sb * sg - ca * cg, -cb * sg],
    [ca * cb, sa * cb, sb],
    [sa * sg - ca * sb * cg, -ca * sg - sa * sb * cg, cb * cg],
  ];
}

/** Seconds the mean goes back: once somebody has shown the Sun, the phone's own turning is the better half. */
const [LONG, SHOWN] = [6, 60];

export class Compass {
  /** As the phone is held now, counted from its own start. */
  own: Held | null = null;
  /** Where magnetic north is from there: degrees counter-clockwise, as the browsers count. */
  north: number | null = null;
  /** Degrees the phone says it may be wrong by. */
  doubt = 0;
  /** Somebody has set it by the Sun since. */
  shown = false;

  private mass = 0;
  private sure = false;
  private last = 0;
  private turning = 0;
  private heard = 0;

  /** `at` in milliseconds. */
  hear(r: Reading, at: number, absolute = r.absolute === true) {
    if (r.alpha == null || r.beta == null || r.gamma == null) return;
    // Nothing is told to a page that nobody sees, and afterwards the phone may count from another start.
    if (at - this.heard > 1000) {
      this.own = this.north = null;
      this.mass = this.turning = 0;
      this.sure = this.shown = false;
    }
    this.heard = at;
    const now = axes(r.alpha, r.beta, r.gamma);
    if (typeof r.webkitCompassHeading === 'number') {
      this.own = now;
      this.iphone(r.alpha, r.beta, r.gamma, r.webkitCompassHeading, r.webkitCompassAccuracy ?? -1, at);
    } else if (!absolute) {
      // From now on the compass only says where north is in this.
      if (!this.turning) [this.north, this.mass] = [null, 0];
      this.turning = at;
      this.own = now;
    } else if (this.own && this.turning && at - this.turning < 1000) {
      let [across, along] = [0, 0];
      for (const i of [0, 1, 2]) {
        const [a, b] = [this.own[i], now[i]];
        across += a[0] * b[1] - a[1] * b[0];
        along += a[0] * b[0] + a[1] * b[1];
      }
      this.lean(Math.atan2(across, along) / RAD, 1, at);
    } else {
      this.turning = 0;
      this.own = this.own ? calm(this.own, now) : now;
      this.north = 0;
    }
  }

  /**
   * Safari gives the heading of the phone turned level the shortest way, and once the camera looks more than 45 degrees
   * up, the opposite. Around that it may be either.
   */
  private iphone(alpha: number, beta: number, gamma: number, heading: number, doubt: number, at: number) {
    if (doubt < 0) return;
    this.doubt = doubt;
    const high = -Math.asin(Math.max(-1, Math.min(1, this.own![2][2]))) / RAD;
    if (high > 38 && high < 52) return;
    const [b, g] = [(beta * RAD) / 2, (gamma * RAD) / 2];
    const twist = alpha + (2 * Math.atan2(Math.sin(b) * Math.sin(g), Math.cos(b) * Math.cos(g))) / RAD;
    const north = -heading - twist + (high >= 52 ? 180 : 0);
    // Best between lying flat and standing upright; what is said in other positions may be the opposite.
    const sure = high < -10 && Math.abs(this.own![0][2]) < 0.5;
    if (sure && !this.sure) [this.sure, this.mass] = [true, 0];
    if (!sure && this.sure && Math.abs(turn(north - this.north!)) > 90) return;
    this.lean(north, sure ? 1 : 0.2, at);
  }

  private lean(north: number, weight: number, at: number) {
    const some = weight * Math.max(0.004, Math.min(0.1, (at - this.last) / 1000));
    this.last = at;
    this.mass = Math.min(this.mass + some, this.shown ? SHOWN : LONG);
    this.north = this.north === null ? north : this.north + (some / this.mass) * turn(north - this.north);
  }
}

/** Without a smooth half, the shaky one is calmed. */
function calm(old: Held, now: Held): Held {
  const mix = (i: number) => old[i].map((v, k) => v + 0.15 * (now[i][k] - v)) as Ray;
  const unit = (v: Ray) => v.map((x) => x / Math.hypot(...v)) as Ray;
  const up = unit(mix(1));
  const face = mix(2);
  const by = face[0] * up[0] + face[1] * up[1] + face[2] * up[2];
  const z = unit(face.map((v, k) => v - by * up[k]) as Ray);
  return [cross(up, z), up, z];
}
