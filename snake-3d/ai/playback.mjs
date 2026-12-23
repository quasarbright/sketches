// Plays back a flight that the worker sends in pieces, at any speed, as a game object the view can draw.
import * as G from "../game.mjs";
const { dot, cross, unit, sub, add } = G.vec;
const K = 7;
export const LOOK = 3; // how far past the snake the flight has to be known, for the first-person view

export class Playback {
  constructor({ egg, s, base = 0, score = 0 }) {
    this.points = []; this.first = base;     // points[k] is at distance (first + k) * STEP
    this.events = []; this.dead = null;
    this.g = { raw: [], base, s, pos: [0, 0, 0], fwd: [0, 0, 1], up: [0, 1, 0], length: G.START_LENGTH, pending: 0, egg, score, dead: null };
    this.gaze = null;
  }
  add({ points, events, dead }) {
    for (let i = 0; i < points.length; i += K) this.points.push(points.subarray(i, i + K));
    this.events.push(...events);
    if (dead) this.dead = dead;
  }
  /** How far the flight is known. */
  get known() { return this.dead ? this.dead.s : Math.max(this.g.s, (this.first + this.points.length - 1) * G.STEP - LOOK); }
  at(s) {
    const f = Math.min(this.points.length - 1.001, Math.max(0, s / G.STEP - this.first)), i = Math.floor(f), t = f - i;
    const a = this.points[i], b = this.points[i + 1];
    return Array.from(a, (v, k) => v + (b[k] - v) * t);
  }
  heading(s) { const a = this.at(s - 0.08), b = this.at(s + 0.08); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; }
  /** Move on by this many units (less if the flight isn't known that far). Returns the eggs eaten on the way. */
  move(d) {
    const { g } = this;
    if (g.dead || this.points.length < 60) return [];
    g.s = Math.max(g.s, Math.min(g.s + d, this.known));
    const last = Math.floor(g.s / G.STEP);
    for (let i = g.base + g.raw.length; i <= last; i++) {
      const p = this.points[i - this.first];
      if (!p) break;
      g.raw.push({ p: [p[0], p[1], p[2]], up: [p[3], p[4], p[5]] });
    }
    const now = this.at(g.s), f = this.heading(g.s);
    g.pos = now.slice(0, 3); g.length = now[6];
    if (dot(f, f) > 1e-9) g.fwd = unit(f);
    g.up = unit(sub(now.slice(3, 6), g.fwd.map((c) => c * dot(now.slice(3, 6), g.fwd))));
    const eaten = [];
    while (this.events.length && this.events[0].s <= g.s) { const e = this.events.shift(); g.egg = e.egg; g.score = e.score; eaten.push(e); }
    if (this.dead && g.s >= this.dead.s - 1e-6) { g.dead = this.dead.why; g.fwd = this.dead.fwd; }
    // let go of what's behind the tail
    const drop = Math.floor(G.endOf(g) / G.STEP) - g.base - 10;
    if (drop > 400) { g.raw.splice(0, drop); g.base += drop; }
    const old = last - this.first - 60;
    if (old > 2000) { this.points.splice(0, old); this.first += old; }
    return eaten;
  }
  /** The first-person view: the way the snake is heading, with the wobble of a short stretch evened out. */
  gazeAt(s) {
    let to = [0, 0, 0];
    for (let u = -1.2; u <= 1.21; u += 0.2) {
      const h = this.heading(s + AHEAD + u), l = Math.hypot(...h) || 1;
      to = add(to, h, Math.exp(-((u / EVEN) ** 2)) / l);
    }
    return unit(to);
  }
  /** Turn the view to where the snake is now. It never rolls, however it turns. */
  look() {
    const { g } = this, z = (this.gaze ??= { fwd: this.gazeAt(g.s), up: g.up, s: g.s });
    while (z.s < g.s) { // in small steps, so a quick jump forward ends up the same way around
      z.s = Math.min(g.s, z.s + 0.1);
      const fwd = this.gazeAt(z.s), axis = cross(z.fwd, fwd), l = Math.hypot(...axis);
      if (l > 1e-9) {
        const c = dot(z.fwd, fwd), n = axis.map((v) => v / l), w = cross(n, z.up), d = dot(n, z.up) * (1 - c);
        z.up = z.up.map((v, i) => v * c + w[i] * l + n[i] * d);
      }
      z.fwd = fwd; z.up = unit(sub(z.up, fwd.map((v) => v * dot(z.up, fwd))));
    }
    return z;
  }
  /** How much to slow down here (1 is not at all) so sharp turns can be followed by eye. It looks a
   *  little way ahead, so it slows down before the turn. */
  ease() {
    const { g } = this;
    let sharpest = 0, was = this.gazeAt(g.s - 0.3);
    for (let u = -0.15; u <= 1.21; u += 0.15) {
      const now = this.gazeAt(g.s + u), turn = Math.atan2(Math.hypot(...cross(was, now)), dot(was, now)) / 0.15;
      sharpest = Math.max(sharpest, turn * (u < 0.3 ? 1 : 1 - (u - 0.3) * 0.7)); was = now;
    }
    return Math.min(1, TURN / Math.max(sharpest, 1e-6));
  }
}
const AHEAD = 0.15, EVEN = 0.55;
/** In first person, the view turns at most about this much for each unit flown at full speed, in radians. */
export const TURN = 0.38;
