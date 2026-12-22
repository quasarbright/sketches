// Free steering: no plan beyond the next few seconds. It imagines many smooth paths ahead, checks
// each against where the tail will be by the time it gets there, and takes the one that ends up
// nearest the egg without heading into a corner.
import * as G from "../game.mjs";
import { point } from "./loop.mjs";
const { dot, cross, unit, sub, add } = G.vec;

const AHEAD = 13, D = 0.35, CELL = 1, N = 14, LOW = -7;
const cellOf = (v) => Math.min(N - 1, Math.max(0, Math.floor((v - LOW) / CELL)));

export class FreeAI {
  constructor(g, { paths = 260, clear = 0.62, bend = 0.75, edge = 0.35 } = {}) {
    Object.assign(this, { g, paths, clear, bend, edge, plan: null, lastPlan: -9, stats: { plans: 0 } });
    this.cells = new Int32Array(N ** 3); this.r = 1;
  }
  rnd() { this.r = (Math.imul(this.r, 1664525) + 1013904223) >>> 0; return this.r / 2 ** 32; }
  index() {
    const { g, cells } = this; cells.fill(-1); this.pts = []; this.next = [];
    const lo = Math.max(g.base, Math.ceil(G.endOf(g) / G.STEP)), hi = G.lastIndex(g);
    for (let i = hi; i >= lo; i -= 2) {
      const p = G.tailPoint(g, i).p, k = (cellOf(p[0]) * N + cellOf(p[1])) * N + cellOf(p[2]);
      this.next.push(cells[k]); cells[k] = this.pts.length; this.pts.push([p[0], p[1], p[2], i * G.STEP]);
    }
  }
  /** Distance to the nearest piece of tail that will still be there after traveling `far`. */
  gap(p, far, grow) {
    const { g, cells, pts, next } = this; let best = 1;
    const end = G.endOf(g) + far - Math.min(grow, far * 0.6);
    for (let x = cellOf(p[0] - 1); x <= cellOf(p[0] + 1); x++) for (let y = cellOf(p[1] - 1); y <= cellOf(p[1] + 1); y++) for (let z = cellOf(p[2] - 1); z <= cellOf(p[2] + 1); z++)
      for (let j = cells[(x * N + y) * N + z]; j >= 0; j = next[j]) {
        const q = pts[j]; if (q[3] < end - 0.3 || g.s + far - q[3] < 2) continue;
        best = Math.min(best, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2);
      }
    return Math.sqrt(best);
  }
  /** Fly an imagined path that bends toward one direction, then another. */
  imagine(aims) {
    const { g } = this; let p = g.pos, f = g.fwd, ate = Infinity, room = 0, far = 0; const path = [];
    const most = D / this.bend, wall = G.HALF - this.edge;
    while (far < AHEAD) {
      const aim = aims.egg && ate === Infinity ? unit(sub(g.egg, p)) : far < aims.turn ? aims.a : aims.b;
      const c = Math.min(1, Math.max(-1, dot(f, aim))), off = Math.acos(c);
      if (off > 1e-3) {
        const k = Math.min(1, most / off), s = Math.sin(off);
        f = s < 1e-3 ? unit(add(f, g.up, 0.1)) : unit(add(f.map((v) => v * Math.sin((1 - k) * off) / s), aim, Math.sin(k * off) / s));
      }
      p = add(p, f, D); far += D;
      if (p.some((v) => Math.abs(v) > wall)) break;
      const gap = this.gap(p, far, g.pending + (ate < Infinity ? G.GROW : 0));
      if (gap < this.clear) break;
      if (path.some((q, i) => (path.length - i) * D > 2 && Math.hypot(...sub(q, p)) < this.clear)) break;
      room += gap; path.push(p);
      if (ate === Infinity && Math.hypot(...sub(g.egg, p)) < G.EAT_DISTANCE - 0.1) ate = far;
    }
    const to = Math.hypot(...sub(g.egg, p));
    const score = far * 3 + (far >= AHEAD ? 12 : 0) + (room / Math.max(1, path.length)) * 5 + (ate < Infinity ? 14 - ate * 0.5 : -to * 0.6);
    return { path, score, far };
  }
  steer() {
    const { g } = this;
    if (g.s - this.lastPlan > 0.5) {
      this.lastPlan = g.s; this.stats.plans++; this.index();
      const way = () => { const y = this.rnd() * 2 - 1, a = this.rnd() * 6.2832, r = Math.sqrt(1 - y * y); return [r * Math.cos(a), y, r * Math.sin(a)]; };
      let best = null;
      for (let i = 0; i < this.paths; i++) {
        const t = this.imagine({ egg: i % 3 === 0, a: way(), b: way(), turn: 1 + this.rnd() * 7 });
        if (!best || t.score > best.score) best = t;
      }
      // stay on the last plan if it's still nearly as good, so it doesn't dither
      if (this.plan) {
        const old = this.recheck(this.plan.path);
        if (old && old.score > best.score - 1.5 && old.far > 6) best = old;
      }
      this.plan = best;
    }
    const P = this.plan.path; while (P.length > 1 && dot(sub(P[0], g.pos), g.fwd) < 0.1) P.shift();
    if (P.length) point(g, unit(sub(P[0], g.pos)));
  }
  recheck(path) {
    const { g } = this; let ate = Infinity, room = 0, far = 0;
    for (const p of path) {
      far += D; const gap = this.gap(p, far, g.pending + (ate < Infinity ? G.GROW : 0));
      if (gap < this.clear) return null;
      room += gap;
      if (ate === Infinity && Math.hypot(...sub(g.egg, p)) < G.EAT_DISTANCE - 0.1) ate = far;
    }
    if (!path.length) return null;
    const to = Math.hypot(...sub(g.egg, path[path.length - 1]));
    return { path, far, score: far * 3 + 12 * (far / AHEAD) + (room / path.length) * 5 + (ate < Infinity ? 14 - ate * 0.5 : -to * 0.6) };
  }
}
