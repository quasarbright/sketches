// An AI for 3D Snake. It always knows a way out: a smooth path from its head to the tip of its own
// tail that touches nothing. Head to tail tip plus the body is one closed loop, and going around a
// loop is safe forever, because the tip moves out of the way as fast as the head arrives.
//
// The path is elastic, the way differential growth is: it gets longer wherever there's room, pushes
// away from the body, the walls and itself, and resists sharp bends. That's what winds the snake into
// a tangle, and the extra length is what an egg uses up.
//
// To get an egg sooner, it looks for a route from the head to the egg and back onto the path (or
// straight to the tail tip). The new route is only taken once it has settled into a smooth curve
// that touches nothing and still leaves enough length to grow into.
import * as G from "../game.mjs";

export const DEFAULTS = {
  routes: true,       // look for routes to the egg (off: only ever follow the path)
  pregrow: 0,         // rounds of growth before the snake moves
  spare: 30,          // how much longer than it needs to be the path tries to stay
  spareMore: 0.5,     // plus this fraction of the snake's length
  reserve: 12,        // a route has to leave this much length after the egg
  keep: 0.2,          // when crowded, how much a route is charged for each unit of path it gives up
  most: Infinity,     // the longest the whole loop may get
  settle: 1,          // how rarely the path is reshaped
  apart: 0.9,         // the closest two strands get, center to center (0.9 is touching)
  bend: 2.2,          // the tightest bend, as a radius
  look: 0.7,          // how far along the path it aims
  hand: 0.05,         // how quickly it can change how fast it's turning, in seconds
  seed: 1,
};

const EVERY = 6, H = EVERY * G.STEP;       // spacing of points on the path, in stored tail points and in units
const EDGE = G.HALF - G.RADIUS - 0.03;  // keep the whole tube inside the room, not only its center
const CELL = 1.5, N = 11, LOW = -(CELL * N) / 2;
const cellOf = (v) => Math.min(N - 1, Math.max(0, ((v - LOW) / CELL) | 0));
const VOX = 0.42, M = 2 * Math.floor(EDGE / VOX) + 1, ORIGIN = -((M - 1) / 2) * VOX; // grid for finding routes
const voxAt = (v) => Math.min(M - 1, Math.max(0, Math.round((v - ORIGIN) / VOX)));
const WAVE = 8;                         // growth favors waves about twice this many points long
const GIVE = 1.5, NEAR = 6;             // how much too sharp the path may be far away, and how near the head that has to end
const TOUCH = 0.8, STRAY = 1.5;         // a flight fails if it comes this close to a strand, or gets this far off the path
const SURE = 40;                        // how far ahead it makes sure it can really fly the path
const voxOf = (p) => (voxAt(p[0]) * M + voxAt(p[1])) * M + voxAt(p[2]);
const MAXP = 24000;

// steps to the 26 neighbors of a voxel
const HOPS = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++)
  if (x || y || z) HOPS.push([x, y, z, VOX * Math.hypot(x, y, z)]);

export class LoopAI {
  constructor(g, options = {}) {
    this.o = { ...DEFAULTS, ...options };
    this.g = g;
    let s = this.o.seed >>> 0 || 1;
    this.rng = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2 ** 32; };
    this.F = [];                        // the path: points from the head to the tail tip
    this.body = []; this.from = 0;      // body[k] is tail point (from + k) * EVERY
    this.X = new Float64Array(MAXP); this.Y = new Float64Array(MAXP); this.Z = new Float64Array(MAXP);
    this.U = new Float64Array(MAXP);    // where each point is around the loop; the head is 0, the body is behind it
    this.next = new Int32Array(MAXP); this.cells = new Int32Array(N ** 3);
    this.stats = { routes: 0, tried: 0, ticks: 0 };
    this.lastTry = -99; this.traveled = 0; this.ticked = 0; this.score = g.score;
    this.syncBody();
    if (options.path) this.F = options.path.map((p) => [...p]); else this.start(); // path: carry on a saved game
    for (let i = 0; i < this.o.pregrow; i++) this.relax();
  }

  // ---------- keeping up with the snake ----------
  syncBody() {
    const { g, body } = this, first = Math.ceil(G.endOf(g) / H), last = Math.floor(G.lastIndex(g) / EVERY);
    if (!body.length) this.from = first;
    const released = [];
    while (body.length && this.from < first) { released.push(body.shift()); this.from++; }
    // the newest points still move a little as they're smoothed
    while (body.length && (this.from + body.length - 1) * EVERY > G.settledIndex(g) - 3) body.pop();
    for (let i = this.from + body.length; i <= last; i++) body.push(G.tailPoint(g, i * EVERY).p);
    return released;
  }
  tip() {
    const { g } = this, e = G.endOf(g) / G.STEP, i = Math.floor(e), t = e - i;
    const a = G.tailPoint(g, i).p, b = G.tailPoint(g, i + 1).p;
    return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t);
  }
  /** The first way out: up and over backwards, then down onto the tail tip. */
  start() {
    const { g } = this, tip = this.tip(), f = g.fwd, u = g.up, R = 1.5, c = [];
    const long = Math.hypot(...G.vec.sub(g.pos, tip)) - 0.6;
    const at = (a, h) => g.pos.map((p, k) => p + f[k] * a + u[k] * h);
    for (let t = 0; t <= 1; t += 0.02) c.push(at(R * Math.sin(Math.PI * t), R * (1 - Math.cos(Math.PI * t))));
    for (let t = 0.02; t < 1; t += 0.02) c.push(at(-long * t, 2 * R));
    this.F = resample([...c.map((p) => p.map(clampTo)), tip], H);
    for (let i = 0; i < 400 && (i < 40 || !this.valid(this.F)); i++) this.relax(this.F, { hard: false, grow: false });
    this.startValid = this.valid(this.F);
  }
  /** After the snake has moved: drop the part of the path it covered, and add what the tail tip left. */
  follow() {
    const { g, F } = this;
    for (const p of this.syncBody()) F.splice(F.length - 1, 0, p);
    F[F.length - 1] = this.tip();
    while (F.length > 3) { // passed the next point yet?
      if (!passed(g.pos, F[1], F[2])) break;
      F.splice(1, 1);
    }
    F[0] = [...g.pos];
    if (F.length > 4 && dist(F[F.length - 1], F[F.length - 2]) < 0.08) F.splice(F.length - 2, 1);
  }

  // ---------- the elastic path ----------
  /** Put every point of the path and the body in a grid, to find what's near what. */
  index(F = this.F) {
    const { X, Y, Z, U, next, cells, body, g } = this;
    cells.fill(-1);
    let u = 0, n = F.length;
    for (let i = 0; i < n; i++) {
      const p = F[i];
      if (i) u += dist(p, F[i - 1]);
      X[i] = p[0]; Y[i] = p[1]; Z[i] = p[2]; U[i] = u;
    }
    this.free = u;
    for (let k = 0; k < body.length; k++) {
      const p = body[k], i = n + k;
      X[i] = p[0]; Y[i] = p[1]; Z[i] = p[2]; U[i] = (this.from + k) * H - g.s;
    }
    this.count = n + body.length;
    this.around = u + g.length + G.GAP;
    for (let i = 0; i < this.count; i++) {
      const c = (cellOf(X[i]) * N + cellOf(Y[i])) * N + cellOf(Z[i]);
      next[i] = cells[c]; cells[c] = i;
    }
  }
  /** How close other strands come to a point that's u along the loop. */
  closest(x, y, z, u, stop = 0) {
    const { X, Y, Z, U, next, cells, around } = this, skip = 1.5 * this.o.apart;
    let best = 9;
    const x0 = cellOf(x - 1), x1 = cellOf(x + 1), y0 = cellOf(y - 1), y1 = cellOf(y + 1), z0 = cellOf(z - 1), z1 = cellOf(z + 1);
    for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) for (let c = z0; c <= z1; c++)
      for (let j = cells[(a * N + b) * N + c]; j >= 0; j = next[j]) {
        const dx = X[j] - x, dy = Y[j] - y, dz = Z[j] - z, d = dx * dx + dy * dy + dz * dz;
        if (d >= best) continue;
        const s = Math.abs(U[j] - u);
        if (s < skip || around - s < skip) continue;
        best = d;
        if (d < stop) return Math.sqrt(d);
      }
    return Math.sqrt(best);
  }

  /** One round: every point of the path moves a little, and the path gets longer where there's room.
   *  A move that would bring strands closer than they may be, or bend too sharply, isn't made. */
  relax(F = this.F, { rigid = 2, hard = true, grow = true, upTo = Infinity } = {}) {
    const { g, o, X, Y, Z, U, next, cells, rng } = this;
    this.index(F);
    this.stats.ticks++;
    const need = g.length + g.pending + G.GAP;
    const want = Math.min(o.most, need + o.spare + o.spareMore * g.length);
    const growing = grow && this.around < want;
    // strands spread out while there's room, and pack closer as the loop gets longer
    const soft = Math.min(CELL - 0.02, Math.max(o.apart + 0.06, 0.8 * Math.sqrt(2000 / Math.max(this.around, 1))));
    const skip = 1.5 * soft, soft2 = soft * soft, tight = H / o.bend;
    const eggs = this.canEat() ? 1 : -1;
    const n = F.length, last = Math.min(n - 1, upTo), back = this.stats.ticks & 1;
    // the part of the path nearest the egg is drawn to it (or pushed off it, when there's no room to grow)
    let near = -1;
    if (hard && this.o.pull !== 0) {
      let b = 9;
      for (let i = rigid; i < n - 1; i++) { const d = dist2(F[i], g.egg); if (d < b) { b = d; near = i; } }
    }
    const drift = this.stats.ticks * 0.004;
    for (let q = rigid; q < last; q++) {
      const i = back ? last - 1 - (q - rigid) : q;
      const p = F[i], a = F[i - 1], b = F[i + 1];
      let fx = 0, fy = 0, fz = 0, pushed = 0, closest = 9;
      const x = p[0], y = p[1], z = p[2], u = U[i];
      const cx = cellOf(x), cy = cellOf(y), cz = cellOf(z);
      const x0 = Math.max(0, cx - 1), x1 = Math.min(N - 1, cx + 1), y0 = Math.max(0, cy - 1), y1 = Math.min(N - 1, cy + 1), z0 = Math.max(0, cz - 1), z1 = Math.min(N - 1, cz + 1);
      for (let A = x0; A <= x1; A++) for (let B = y0; B <= y1; B++) for (let C = z0; C <= z1; C++)
        for (let j = cells[(A * N + B) * N + C]; j >= 0; j = next[j]) {
          const dx = x - X[j], dy = y - Y[j], dz = z - Z[j], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= soft2) continue;
          const s = Math.abs(U[j] - u);
          if (s < skip || this.around - s < skip) {
            if (s >= 1.5 * o.apart && this.around - s >= 1.5 * o.apart && d2 < closest) closest = d2;
            continue;
          }
          if (d2 < closest) closest = d2;
          const d = Math.sqrt(d2) || 1e-6, k = (soft - d) / d * 0.16;
          fx += dx * k; fy += dy * k; fz += dz * k; pushed += soft - d;
        }
      // stiffness: toward the smooth curve through the points on both sides
      const a2 = i > 1 ? F[i - 2] : a, b2 = i < n - 2 ? F[i + 2] : b, kb = 0.35;
      if (i > 1 && i < n - 2) {
        fx += kb * ((4 * (a[0] + b[0]) - a2[0] - b2[0]) / 6 - x);
        fy += kb * ((4 * (a[1] + b[1]) - a2[1] - b2[1]) / 6 - y);
        fz += kb * ((4 * (a[2] + b[2]) - a2[2] - b2[2]) / 6 - z);
      } else { fx += kb * ((a[0] + b[0]) / 2 - x); fy += kb * ((a[1] + b[1]) / 2 - y); fz += kb * ((a[2] + b[2]) / 2 - z); }
      const give = this.stuck && u < this.plan.to - g.s + 10 ? 1 : giveAt(u), sharp = (bendOf(a, p, b) * o.bend) / give;
      // a kink or a squeeze gets undone by pulling the path shorter there
      const bad = hard && this.free > 14 && (sharp > 1.05 || closest < (o.apart - 0.02) ** 2);
      if (!hard || sharp > 1) { // straighten corners before anything else
        const t = sharp;
        if (t > 0.8) { const k = Math.min(0.6, (t - 0.8) * 1.5); fx += k * ((a[0] + b[0]) / 2 - x); fy += k * ((a[1] + b[1]) / 2 - y); fz += k * ((a[2] + b[2]) / 2 - z); }
        if (!hard && i === rigid && bendOf(F[i - 2], a, p) * o.bend > 0.8) for (const [k, c] of [2, 1, 0].entries()) { // carry on the way the head is going
          const go = 0.4 * (2 * a[c] - F[i - 2][c] - p[c]); if (k === 0) fz += go; else if (k === 1) fy += go; else fx += go;
        }
      }
      // springs to the points on both sides; while growing, they push
      const free = pushed < 0.25 && !bad;
      const rest = bad ? H * 0.75 : growing ? (free ? H * 1.3 : H * 1.06) : this.around > want * 1.15 ? H * 0.9 : H;
      for (const e of [a, b]) {
        const dx = x - e[0], dy = y - e[1], dz = z - e[2], d = Math.hypot(dx, dy, dz) || 1e-6, k = 0.3 * (rest - d) / d;
        fx += dx * k; fy += dy * k; fz += dz * k;
      }
      // growing: bends swell outward, and a slow drift through the room gives straight parts a bend
      if (growing && free) {
        const w = Math.min(WAVE, i, n - 1 - i), e = F[i - w], h = F[i + w], c = Math.min(0.03, 3.8 / (w * w));
        fx += c * (x - (e[0] + h[0]) / 2) + 0.012 * Math.sin(1.3 * y + 0.9 * z + drift);
        fy += c * (y - (e[1] + h[1]) / 2) + 0.012 * Math.sin(1.3 * z + 0.9 * x + drift * 1.3);
        fz += c * (z - (e[2] + h[2]) / 2) + 0.012 * Math.sin(1.3 * x + 0.9 * y + drift * 0.8);
      }
      if (near >= 0 && Math.abs(i - near) < 5) {
        const dx = g.egg[0] - x, dy = g.egg[1] - y, dz = g.egg[2] - z, d = Math.hypot(dx, dy, dz) || 1e-6;
        const k = eggs > 0 ? (d > 0.6 ? 0.05 / d : 0) : d < 1.4 ? -0.06 / d : 0;
        fx += dx * k; fy += dy * k; fz += dz * k;
      }
      if (hard) fx += (rng() - 0.5) * 0.012, fy += (rng() - 0.5) * 0.012, fz += (rng() - 0.5) * 0.012;
      const m = Math.hypot(fx, fy, fz), most = hard ? 0.05 : 0.12, k = m > most ? most / m : 1;
      const q3 = [clampTo(x + fx * k), clampTo(y + fy * k), clampTo(z + fz * k)];
      if (hard) {
        const now = Math.sqrt(closest), then = this.closest(q3[0], q3[1], q3[2], u, now < o.apart ? 0 : o.apart * o.apart);
        if (then < o.apart && then < now) continue;
        let was = (give * tight) / H, now2 = 0; // the sharpest bend at this point and the ones on both sides, before and after
        for (let e = -1; e <= 1; e++) {
          const m = i + e; if (m < 1 || m > n - 2) continue;
          const A = F[m - 1], B = F[m], C = F[m + 1];
          const t = bendOf(e === 1 ? q3 : A, e === 0 ? q3 : B, e === -1 ? q3 : C);
          was = Math.max(was, bendOf(A, B, C)); now2 = Math.max(now2, t);
        }
        if (now2 > was) continue;
      }
      F[i] = q3;
      X[i] = q3[0]; Y[i] = q3[1]; Z[i] = q3[2]; // the grid cell can be a little out of date, which is fine
    }
    // keep the points evenly spaced: split long gaps, drop crowded points
    const out = [F[0]];
    for (let i = 1; i < F.length; i++) {
      const d = dist(out[out.length - 1], F[i]);
      if (d > H * 1.4 && i > 1) out.push(mid(out[out.length - 1], F[i], out[out.length - 2], F[i + 1]));
      else if (d < H * 0.6 && i < F.length - 1 && i > rigid && dist(out[out.length - 1], F[i + 1]) < H * 1.4) continue;
      out.push(F[i]);
    }
    F.length = 0; for (const p of out) F.push(p);
  }
  /** The first point of the path that's at least this far from the head. */
  near(u) { let i = 1; for (const { F } = this; i < F.length - 1 && u > 0; i++) u -= dist(F[i], F[i - 1]); return Math.max(2, i); }
  /** A long snake needs more room to spare, because its way out is slower to grow back. */
  margin() { return Math.min(23, this.g.length / 15); }
  /** Is there enough path for one more egg? */
  canEat() { return this.free - this.g.pending - G.GROW > 3 + this.margin(); }

  // ---------- routes to the egg ----------
  arrival(F = this.F) {
    let u = 0;
    for (let i = 0; i < F.length; i++) {
      if (i) u += dist(F[i], F[i - 1]);
      if (dist2(F[i], this.g.egg) < (G.EAT_DISTANCE - 0.05) ** 2) return u;
    }
    return Infinity;
  }
  /** Voxels: which are blocked by the body, and the last point of the path that passes through each. */
  voxels() {
    const S = M ** 3, { body, F, g } = this, r = this.o.apart - 0.02, w = Math.ceil(r / VOX);
    const wall = (this.wall ??= new Uint8Array(S)), passes = (this.passes ??= new Int32Array(S));
    wall.fill(0); passes.fill(-1);
    const paint = (p, f) => {
      const a = voxAt(p[0]), b = voxAt(p[1]), c = voxAt(p[2]);
      for (let x = Math.max(0, a - w); x <= Math.min(M - 1, a + w); x++) for (let y = Math.max(0, b - w); y <= Math.min(M - 1, b + w); y++)
        for (let z = Math.max(0, c - w); z <= Math.min(M - 1, c + w); z++) {
          const dx = ORIGIN + x * VOX - p[0], dy = ORIGIN + y * VOX - p[1], dz = ORIGIN + z * VOX - p[2];
          if (dx * dx + dy * dy + dz * dz < r * r) f((x * M + y) * M + z);
        }
    };
    for (const p of body) paint(p, (v) => { wall[v] = 1; });
    for (let i = 0; i < F.length; i++) paint(F[i], (v) => { passes[v] = i; });
  }
  /** Smooth first moves from a point heading some way: straight, or bending toward 8 sides. */
  leads(p, f, u, open) {
    const w = G.vec.cross(f, u), out = [], R = Math.max(0.85, this.o.bend * 1.2);
    for (const turn of [0, 0.8, 1.6, 2.4, 3.1]) for (let k = 0; k < (turn ? 8 : 1); k++) {
      const c = Math.cos(k * Math.PI / 4), s = Math.sin(k * Math.PI / 4), n = u.map((v, i) => v * c + w[i] * s), pts = [];
      for (let l = 0.32; l <= Math.max(0.8, turn * R) + 0.01; l += 0.24) {
        const a = turn ? l / R : 0;
        pts.push(p.map((v, i) => v + (turn ? f[i] * R * Math.sin(a) + n[i] * R * (1 - Math.cos(a)) : f[i] * l)));
      }
      const end = pts[pts.length - 1];
      if (pts.some((q) => q.some((v) => Math.abs(v) > EDGE)) || !pts.every((q) => dist(q, p) < 0.9 || open(voxOf(q)))) continue;
      out.push({ pts, end, dir: f.map((v, i) => v * Math.cos(turn) + n[i] * Math.sin(turn)), long: Math.max(0.8, turn * R) });
    }
    return out;
  }
  /** Shortest way through open voxels from any of some lead-ins to within `reach` of a point. */
  way(leads, to, reach, open, goals) {
    const S = M ** 3, cost = (this.cost ??= new Float32Array(S)), prev = (this.prev ??= new Int32Array(S));
    cost.fill(Infinity);
    const heap = (this.heap ??= new Heap()); heap.clear();
    const left = (v) => { const z = v % M, y = ((v / M) | 0) % M, x = (v / (M * M)) | 0; return Math.hypot(ORIGIN + x * VOX - to[0], ORIGIN + y * VOX - to[1], ORIGIN + z * VOX - to[2]); };
    const starts = new Map();
    for (const l of leads) {
      const v = voxOf(l.end);
      if (cost[v] <= l.long) continue;
      if (!open(v)) continue;
      cost[v] = l.long; prev[v] = -1; starts.set(v, l); heap.push(l.long + left(v), v);
    }
    while (heap.size) {
      const v = heap.pop(), l = left(v);
      if (goals ? goals.has(v) : l <= reach) {
        const path = [];
        let k = v;
        for (; prev[k] >= 0; k = prev[k]) path.push([ORIGIN + ((k / (M * M)) | 0) * VOX, ORIGIN + (((k / M) | 0) % M) * VOX, ORIGIN + (k % M) * VOX]);
        for (const p of [...starts.get(k).pts].reverse()) path.push(p);
        path.reverse();
        if (goals) path.push(...[...goals.get(v).pts].reverse().slice(1));
        return path;
      }
      const lead = prev[v] < 0 ? starts.get(v).dir : null;
      const z = v % M, y = ((v / M) | 0) % M, x = (v / (M * M)) | 0, c = cost[v];
      if (heap.key > c + l + 1e-4) continue; // an old entry
      for (const [dx, dy, dz, d] of HOPS) {
        if (lead && (dx * lead[0] + dy * lead[1] + dz * lead[2]) * VOX < 0.55 * d) continue; // leave the way it's pointing
        const X = x + dx, Y = y + dy, Z = z + dz;
        if (X < 0 || Y < 0 || Z < 0 || X >= M || Y >= M || Z >= M) continue;
        const w = (X * M + Y) * M + Z;
        if (c + d >= cost[w] - 1e-5 || !open(w)) continue;
        cost[w] = c + d; prev[w] = v; heap.push(c + d + left(w), w);
      }
    }
    return null;
  }

  /** The quickest of many smooth flights to the egg: bend one way for a while, then home in on it. */
  fly(open, tries = 160) {
    const { g, rng } = this, R = Math.max(0.8, this.o.bend * 1.15), D = 0.3; let best = null;
    for (let i = 0; i < tries; i++) {
      const y = rng() * 2 - 1, a = rng() * 6.2832, r = Math.sqrt(1 - y * y), aim = [r * Math.cos(a), y, r * Math.sin(a)];
      const until = i ? rng() * 7 : 0, pts = [];
      let p = g.pos, f = g.fwd, far = 0; const most = best ? best.far : 26;
      while (far < most) {
        const to = far < until ? aim : G.vec.unit(G.vec.sub(g.egg, p)), off = Math.acos(Math.min(1, Math.max(-1, G.vec.dot(f, to))));
        if (off > 1e-3 && off < 3.1) { const k = Math.min(1, D / R / off); f = G.vec.unit(f.map((v, q) => v * Math.sin((1 - k) * off) + to[q] * Math.sin(k * off))); }
        p = G.vec.add(p, f, D); far += D;
        if (p.some((c) => Math.abs(c) > EDGE) || (far > 0.9 && !open(voxOf(p)))) break;
        if (pts.length > 5 && pts.some((q, k) => (pts.length - k) * D > 2 && dist2(p, q) < 0.9)) break;
        pts.push(p);
        if (dist2(p, g.egg) < 0.7) { best = { pts, far, dir: f }; break; }
      }
    }
    return best;
  }

  /** Look for a sooner way to the egg, or for any way there that skips the path up to point `past`.
   *  Returns true if the path changed. */
  reroute(past = 0) {
    const { g, F, o } = this, n = F.length;
    if (n < 8) return false;
    this.stats.tried++;
    this.index();
    this.voxels();
    const { wall, passes } = this;
    const now = this.arrival(), oldFree = this.free;
    const crowd = Math.min(1, (g.length + g.pending) / 700);
    const lens = this.U.slice(0, n);
    const picks = [];
    for (let k = 0; k <= 9; k++) picks.push(Math.min(n - 1, Math.round(4 + (n - 5) * (k / 9) ** 1.6)));
    // also where the path comes nearest the egg
    let near = 4; for (let i = 4; i < n; i++) if (dist2(F[i], g.egg) < dist2(F[near], g.egg)) near = i;
    picks.push(Math.min(n - 1, Math.max(4, near - 6)), Math.min(n - 1, near + 6));
    const found = [];
    const mark = (this.mark ??= new Uint8Array(M ** 3));
    for (const j of new Set(picks)) {
      if (past && j < past + 4) continue;
      const open = (v) => !wall[v] && passes[v] <= j + 3;
      const flight = this.fly(open);
      const one = flight?.pts ?? this.way(this.leads(g.pos, g.fwd, g.up, open), g.egg, 0.75, open);
      const into = one && (flight?.dir ?? G.vec.unit(G.vec.sub(one[one.length - 1], one[Math.max(0, one.length - 3)])));
      if (!one) { this.why("no way there"); continue; }
      const at = one[one.length - 1], goal = F[j];
      // don't cross the first half on the way back
      mark.fill(0);
      for (const p of one) if (dist(p, at) > 0.95) for (const [x, y, z] of [[0, 0, 0, 0], ...HOPS]) {
        const X = voxAt(p[0]) + x, Y = voxAt(p[1]) + y, Z = voxAt(p[2]) + z;
        if (X >= 0 && Y >= 0 && Z >= 0 && X < M && Y < M && Z < M) mark[(X * M + Y) * M + Z] = 1;
      }
      // the way back is found from the far end, so it joins the path going the right way
      const across = (f) => G.vec.unit(G.vec.cross(f, Math.abs(f[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0]));
      const f = G.vec.unit(G.vec.sub(F[j - 1], F[Math.min(n - 1, j + 1)])), clear = (v) => !mark[v] && open(v);
      const goals = new Map(this.leads(goal, f, across(f), clear).map((l) => [voxOf(l.end), l]));
      const two = goals.size && this.way(this.leads(at, into, across(into), clear), goal, 0, clear, goals);
      if (!two) { this.why("no way back"); continue; }
      const eta = lengthOf(one), free = eta + lengthOf(two) + oldFree - lens[j];
      const cost = eta + o.keep * crowd * Math.max(0, oldFree - free);
      if (!past && cost > now * 0.85 - 1) { this.why("not worth it"); continue; }
      found.push({ cost, j, pts: [[...g.pos], ...one, ...two] });
    }
    found.sort((a, b) => a.cost - b.cost);
    for (const r of found.slice(0, 3)) {
      let T = resample([...r.pts, F[r.j]], H);
      for (let k = 0; k < 4; k++) T = T.map((p, i) => i < 3 || i > T.length - 2 ? p : p.map((c, q) => (T[i - 1][q] + 2 * c + T[i + 1][q]) / 4));
      const joined = T.length;
      for (let i = r.j + 1; i < n; i++) T.push(F[i]);
      const settled = joined + 14;
      let ok = false;
      for (let k = 0; k < 6 && !ok; k++) {
        for (let q = 0; q < 14; q++) this.relax(T, { hard: false, grow: false, upTo: settled });
        ok = this.valid(T, settled + 6) && (past || this.arrival(T) < now * 0.9);
      }
      if (!ok) { this.why("unsettled " + this.bad); continue; }
      // too short to grow into: see if there's room to lengthen it first
      const short = () => this.free - g.pending - G.GROW < o.reserve + this.margin();
      for (let k = 0; k < 120 && short(); k++) this.relax(T);
      if (short()) { this.why("short"); continue; }
      if (!past && this.arrival(T) > now * 0.9) { this.why("late"); continue; }
      if (!this.take(T)) { this.why("can't fly it"); continue; }
      this.F = T; this.stats.routes++;
      return true;
    }
    return false;
  }
  /** The closest and the sharpest anywhere on the path, for tests. */
  worst(F = this.F) {
    this.index(F);
    const w = { gap: 9, gapAt: 0, bend: 0, bendAt: 0, n: F.length };
    for (let i = 1; i < F.length - 1; i++) {
      const b = bendOf(F[i - 1], F[i], F[i + 1]), d = this.closest(...F[i], this.U[i]);
      if (b > w.bend) { w.bend = b; w.bendAt = i; }
      if (d < w.gap) { w.gap = d; w.gapAt = i; }
    }
    return w;
  }
  why(reason) { const w = (this.stats.why ??= {}); w[reason] = (w[reason] || 0) + 1; }
  /** Does the start of this path touch nothing and never bend too sharply? */
  valid(F, upTo = Infinity) {
    this.index(F);
    const n = Math.min(F.length - 1, upTo);
    for (let i = 1; i < n; i++) {
      const where = i < 6 ? " start" : i > n - 28 ? " join" : " middle";
      if (bendOf(F[i - 1], F[i], F[i + 1]) > (giveAt(this.U[i]) + 0.1) / this.o.bend) { this.bad = "bend" + where; return false; }
      if (this.closest(F[i][0], F[i][1], F[i][2], this.U[i]) < this.o.apart - 0.01) { this.bad = "gap" + where; return false; }
    }
    return true;
  }

  /** Fly this path in your head, with the same steering as the real thing, for a while. Returns every
   *  step of the way, and how far it gets (as a value of g.s) without coming too close to anything. */
  practice(path) {
    const F = [...path, ...this.body.slice(0, Math.ceil((SURE + 8) / H))], n = F.length; // past the tail tip it can follow its own tail
    const { g } = this, me = { g: { pos: g.pos, fwd: g.fwd }, spin: this.spin }, far = SURE + 5, step = G.SPEED / 60, steps = [];
    this.index(path);
    let i = 1, d = 0, late = g.pending, egg = false; // late: how much the tail will hold still before it moves on
    for (let k = 0; d < far; d += step, k++) {
      const p = me.g.pos;
      while (i < n - 2) { // the same rule as follow()
        if (!passed(p, F[i], F[i + 1])) break;
        i++;
      }
      if (i >= n - 3) break;
      if (dist2(p, F[i]) > STRAY ** 2) break;
      if (!egg && dist2(p, g.egg) < G.EAT_DISTANCE ** 2) { egg = true; late += G.GROW; }
      const u = this.U[i] + (i < path.length ? 0 : this.around) - dist(p, F[i]);
      if (u > this.free - 1 && late > this.free - 2) break;
      if (k % 3 === 0 && k && (Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])) > G.HALF - 0.25 || this.closest(p[0], p[1], p[2], u, TOUCH * TOUCH) < TOUCH)) break;
      this.aim(me, this.along(this.o.look, F, i, p, me.g.fwd), 1 / 60);
      const f = me.g.fwd; me.g.pos = [p[0] + f[0] * step, p[1] + f[1] * step, p[2] + f[2] * step];
      steps.push(f, me.spin);
    }
    return { to: g.s + d, steps, at: 0 };
  }
  /** Fly this path from now on, if it's as safe for the next while as what it was going to do. */
  take(F) {
    const plan = this.practice(F);
    if (this.plan && plan.to < Math.min(this.plan.to, this.g.s + SURE)) return false;
    this.plan = plan;
    return true;
  }
  /** When there's trouble coming up in the path, let that stretch settle freely, or go around it. */
  mend() {
    const { F, o, g } = this, left = (this.plan?.to ?? 0) - g.s;
    if (!(left < 32)) return;
    this.stats.kinks = (this.stats.kinks ?? 0) + 1;
    const T = [...F]; let kink = 1;
    for (let u = 0; kink < F.length - 1 && u < left; kink++) u += dist(F[kink], F[kink - 1]);
    const end = kink + Math.ceil(6 / H);
    for (let k = 0; k < 6; k++) {
      for (let q = 0; q < 10; q++) this.relax(T, { hard: false, grow: false, upTo: end });
      if (this.practice(T).to > this.plan.to + 2 && lengthOf(T) > Math.min(lengthOf(F), g.pending + o.reserve)) { this.F = T; this.take(T); this.stats.mended = (this.stats.mended ?? 0) + 1; return; }
    }
    if (o.routes) this.reroute(kink);
  }

  // ---------- steering ----------
  /** Aim the snake. Call before each G.advance, which should move it no more than about 0.1. */
  steer(dt = 1 / 60) {
    const { g, o } = this;
    const moved = g.s - (this.at ?? g.s); this.at = g.s;
    this.traveled += moved;
    if (moved) this.follow();
    if (this.traveled - this.ticked >= o.settle * G.STEP * Math.max(1, this.F.length / 800)) {
      this.ticked = this.traveled;
      // when it couldn't fly the path much farther than its plan goes, it sticks to the plan and works on the part after that
      const left = this.plan ? this.plan.to - g.s : 0;
      const was = this.stuck ? null : [...this.F];
      for (let k = this.stuck ? 3 : 1; k > 0; k--) this.relax(this.F, { rigid: this.stuck ? this.near(left - 12) : 2 });
      this.stuck = !this.take(this.F);
      if (this.stuck && was) this.F = was;
      if (this.stuck) this.stats.refused = (this.stats.refused ?? 0) + 1;
    }
    if (g.score !== this.score) { this.score = g.score; this.lastTry = -99; }
    if (o.routes && this.traveled - this.lastTry > 2.5) {
      this.lastTry = this.traveled;
      if (this.arrival() > 4) this.reroute();
    }
    if (this.traveled - (this.checked ?? 0) > 0.8) { this.checked = this.traveled; this.mend(); }
    this.turn(dt);
  }
  /** The point this far along the path from p, which is just before point `at`, on a smooth curve through its points. */
  along(u, F = this.F, at = 1, p = this.g.pos, fwd = this.g.fwd) {
    const n = F.length;
    let i = at, a = p, b = F[at], d = dist(a, b);
    while (u > d && i < n - 1) { u -= d; a = b; b = F[++i]; d = dist(a, b); }
    d ||= 1e-9;
    const t = Math.min(1, u / d), t2 = t * t, t3 = t2 * t, e = F[Math.min(n - 1, i + 1)], z = i === at + 1 ? p : F[i - 2], out = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const m = i === at ? fwd[k] * d : (b[k] - z[k]) / 2, w = (e[k] - a[k]) / 2;
      out[k] = a[k] * (2 * t3 - 3 * t2 + 1) + m * (t3 - 2 * t2 + t) + b[k] * (3 * t2 - 2 * t3) + w * (t3 - t2);
    }
    return out;
  }
  /** Do the next step of the plan. */
  turn(dt) {
    const { plan } = this;
    if (plan && plan.at < plan.steps.length && dt === 1 / 60) { this.spin = plan.steps[plan.at + 1]; point(this.g, plan.steps[plan.at]); plan.at += 2; return; }
    const me = { g: { pos: this.g.pos, fwd: this.g.fwd }, spin: this.spin };
    this.aim(me, this.along(this.o.look), dt);
    this.spin = me.spin; point(this.g, me.g.fwd);
  }
  /** Turn toward the path the way a hand on a mouse would: at a limited rate, which itself changes smoothly. */
  aim(me, to, dt) {
    const { pos, fwd: f } = me.g, most = (1.3 * G.SPEED) / this.o.bend;
    const x = to[0] - pos[0], y = to[1] - pos[1], z = to[2] - pos[2], l = Math.hypot(x, y, z) || 1e-9;
    let a = (f[1] * z - f[2] * y) / l, b = (f[2] * x - f[0] * z) / l, c = (f[0] * y - f[1] * x) / l; // as long as the sine of the angle
    let m = (2 * G.SPEED) / l; // the circle from here through that point
    const sin = Math.hypot(a, b, c) || 1e-9;
    if (f[0] * x + f[1] * y + f[2] * z < 0 || m * sin > most) m = most / sin;
    const k = 1 - Math.exp(-dt / this.o.hand), s = me.spin ?? [0, 0, 0];
    a = s[0] + (a * m - s[0]) * k; b = s[1] + (b * m - s[1]) * k; c = s[2] + (c * m - s[2]) * k;
    me.spin = [a, b, c];
    me.g.fwd = G.vec.unit([f[0] + (b * f[2] - c * f[1]) * dt, f[1] + (c * f[0] - a * f[2]) * dt, f[2] + (a * f[1] - b * f[0]) * dt]);
  }
}

/** Turn the snake to face a direction, at most `most` radians. */
export function point(g, dir, most = Math.PI) {
  const { dot, cross } = G.vec, side = cross(g.fwd, g.up), x = dot(dir, side), y = dot(dir, g.up), z = dot(dir, g.fwd);
  const l = Math.hypot(x, y), off = Math.min(most, Math.atan2(l, z));
  if (l < 1e-9) return 0;
  // about the one axis that takes you straight there, so the view never rolls
  const ax = cross(g.fwd, dir), n = Math.hypot(...ax), a = ax.map((c) => c / n), c = Math.cos(off), s = Math.sin(off);
  const rot = (v) => { const w = cross(a, v), d = dot(a, v) * (1 - c); return v.map((q, k) => q * c + w[k] * s + a[k] * d); };
  g.fwd = G.vec.unit(rot(g.fwd));
  const u = rot(g.up), d = dot(u, g.fwd);
  g.up = G.vec.unit(u.map((q, k) => q - g.fwd[k] * d));
  return off;
}

// ---------- small things ----------
/** Has the head at p gone past point a of the path, which goes on to b? */
function passed(p, a, b) {
  const x = a[0] - p[0], y = a[1] - p[1], z = a[2] - p[2], r = x * x + y * y + z * z;
  return r < 0.0064 || dist2(p, b) < r || (r < 1 && x * (b[0] - a[0]) + y * (b[1] - a[1]) + z * (b[2] - a[2]) <= 0);
}
/** Farther along, the path may bend a little sharper than the snake can turn; it has to ease off by the time the head gets there. */
const giveAt = (u) => 1 + (GIVE - 1) * Math.min(1, Math.max(0, (u - NEAR) / 12));
const clampTo = (v) => Math.min(EDGE, Math.max(-EDGE, v));
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const dist = (a, b) => Math.sqrt(dist2(a, b));
const lengthOf = (P) => { let l = 0; for (let i = 1; i < P.length; i++) l += dist(P[i], P[i - 1]); return l; };
/** Halfway between a and b, on the curve that also goes through the points before and after. */
function mid(a, b, before, after) {
  if (!before || !after) return a.map((c, k) => (c + b[k]) / 2);
  return a.map((c, k) => clampTo((9 * (c + b[k]) - before[k] - after[k]) / 16));
}
/** How sharply the path bends at b: 1 over the radius. */
function bendOf(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2];
  const lu = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1e-9, lv = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-9;
  const cos = Math.min(1, Math.max(-1, (ux * vx + uy * vy + uz * vz) / (lu * lv)));
  return Math.acos(cos) / Math.max(0.2, (lu + lv) / 2);
}
function resample(P, h) {
  const out = [P[0]]; let left = h;
  for (let i = 1; i < P.length; i++) {
    let a = P[i - 1], d = dist(a, P[i]);
    while (d >= left) { a = a.map((c, k) => c + (P[i][k] - c) * (left / d)); out.push(a); d -= left; left = h; }
    left -= d;
  }
  const end = P[P.length - 1];
  if (dist(out[out.length - 1], end) < h * 0.5 && out.length > 1) out.pop();
  out.push(end);
  return out;
}
class Heap {
  constructor() { this.k = []; this.v = []; this.key = 0; }
  get size() { return this.k.length; }
  clear() { this.k.length = this.v.length = 0; }
  push(key, val) {
    const { k, v } = this; let i = k.length; k.push(key); v.push(val);
    while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const { k, v } = this, top = v[0]; this.key = k[0];
    const key = k.pop(), val = v.pop(), n = k.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = key; v[i] = val; }
    return top;
  }
}
