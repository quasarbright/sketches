// Plays back a flight that the worker sends in pieces, at any speed, as a game object the view can draw.
import * as G from "../game.mjs";
const { dot, cross, unit, sub, add } = G.vec;
const K = 7;
export const VIEW = { ahead: 1.5, over: 2.5, gain: 2.5 }; // it averages the stretch around this far ahead, this wide
export const LOOK = 6;  // how far past the snake the flight has to be known, for the first-person view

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
  /** Where to look in first person. The AI turns far too sharply to watch through its eyes, so this
   *  looks along the general direction of the next stretch, and never swings around quickly. */
  look(dt) {
    const { g } = this;
    if (!this.gaze || dt === 0) this.gaze ??= { fwd: g.fwd, up: g.up, turn: [0, 0, 0] };
    const z = this.gaze;
    let to = [0, 0, 0], sum = 0;
    for (let u = -2; u <= LOOK - 0.2; u += 0.35) {
      const w = Math.exp(-(((u - VIEW.ahead) / VIEW.over) ** 2)), h = this.heading(g.s + u), l = Math.hypot(...h) || 1;
      to = add(to, h, w / l); sum += w;
    }
    const sure = Math.hypot(...to) / sum, aim = unit(to); // near a hairpin the stretch has no one direction, so it waits
    const axis = cross(z.fwd, aim), l = Math.hypot(...axis), off = Math.atan2(l, dot(z.fwd, aim));
    const rate = l < 1e-6 ? 0 : Math.min(MOST, off * VIEW.gain) * Math.min(1, sure * 1.6);
    const k = 1 - Math.exp(-dt * 7);
    z.turn = z.turn.map((v, i) => v + ((l < 1e-6 ? 0 : (axis[i] / l) * rate) - v) * k);
    const a = Math.hypot(...z.turn) * dt;
    if (a > 1e-7) {
      const n = unit(z.turn), c = Math.cos(a), s = Math.sin(a);
      const spin = (v) => { const w = cross(n, v), d = dot(n, v) * (1 - c); return v.map((q, i) => q * c + w[i] * s + n[i] * d); };
      z.fwd = unit(spin(z.fwd));
      const up = spin(z.up); z.up = unit(sub(up, z.fwd.map((q) => q * dot(up, z.fwd))));
    }
    return z;
  }
}
/** The fastest the first-person view turns, in radians a second. */
export const MOST = 1.3;
