// The mock's own little physics: marbles that roll along paths, and turnstiles they push. It's worked out
// from the real sizes, so what you see touching is touching. No drawing here, so it can be checked on its own.
export const R = 0.22;               // a marble
export const REACH = 1.4;            // from the middle of a turnstile to the tip of an arm
export const HALF = 0.065;           // half an arm's thickness
export const REST = 0;               // arms rest along the grid: a plus covers 5 cells, a minus 3
const TIP = REACH - HALF, NEAR = R + HALF;

// ---------- paths ----------
// A path is points on the floor plan. `s` is how far along it a marble is, in cells.
export function path(points) {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return { points, at, long: at.at(-1) };
}
export function spot(p, s) {
  if (s <= 0 || s >= p.long) {   // straight on past the ends
    const n = p.points.length, [a, b] = s <= 0 ? [p.points[0], p.points[1]] : [p.points[n - 2], p.points[n - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = s <= 0 ? s / l : 1 + (s - p.long) / l;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  let i = 1; while (p.at[i] < s) i++;
  const k = (s - p.at[i - 1]) / (p.at[i] - p.at[i - 1]);
  return [0, 1].map((j) => p.points[i - 1][j] + (p.points[i][j] - p.points[i - 1][j]) * k);
}
// Cells joined up by a line down the middle, with a quarter circle at each corner
export function through(cells) {
  const out = [cells[0]];
  for (let i = 1; i < cells.length - 1; i++) {
    const [a, b, c] = [cells[i - 1], cells[i], cells[i + 1]], u = [a[0] - b[0], a[1] - b[1]].map((v) => v / 2), v = [c[0] - b[0], c[1] - b[1]].map((q) => q / 2);
    if (u[0] === -v[0] && u[1] === -v[1]) { out.push(b); continue; }
    const mid = [b[0] + u[0] + v[0], b[1] + u[1] + v[1]];   // the corner it turns around
    for (let k = 0; k <= 16; k++) { const t = (k / 16) * Math.PI / 2; out.push([mid[0] - v[0] * Math.cos(t) - u[0] * Math.sin(t), mid[1] - v[1] * Math.cos(t) - u[1] * Math.sin(t)]); }
  }
  out.push(cells.at(-1));
  return path(out);
}

// ---------- the machine ----------
// Marbles: { path, s, v, drive (the speed boosted track keeps it at), hole (where on its path it sits still, or null) }
// Wheels: { x, z, arms (4 or 2), a (angle), w (how fast it turns) }
const INERTIA = 0.3, NOTCH = 0.14, HOLD = 5, GRIP = 11, DRAG = 0.4, CARRY = 2.5, PUSH = 9, H = 1 / 1200;
export class Machine {
  constructor({ wheels = [], marbles = [], holes = [], levers = new Map() }) {
    this.wheels = wheels.map((w) => ({ arms: 4, a: REST, w: 0, ...w }));
    this.marbles = marbles.map((m, i) => ({ id: i + 1, s: 0, v: 0, drive: 0, start: 0, ...m }));
    this.holes = holes;
    this.levers = new Map([...levers].map(([id, l]) => [id, { turned: -9, ...l }]));   // Flippers: { lean, out(dir) }
    for (const m of this.marbles) if (m.path.then) m.then = m.path.then();
    this.t = 0; this.worst = 0; this.touches = [];
  }
  spokes(w) { return Array.from({ length: w.arms }, (_, i) => w.a + (i * 2 * Math.PI) / w.arms); }
  // how far apart two things are, less than 0 if they overlap
  gapArm(m, w, k) { const [x, z] = spot(m.path, m.s), c = Math.cos(k), n = Math.sin(k), px = x - w.x, pz = z - w.z, l = Math.max(0, Math.min(TIP, px * c + pz * n)); return Math.hypot(px - l * c, pz - l * n) - NEAR; }
  step() {
    this.t += H;
    for (const m of this.marbles) {
      if (this.t < m.start || m.gone) continue;
      const at = spot(m.path, m.s), hole = this.holes.find((h) => Math.hypot(h[0] - at[0], h[1] - at[1]) < 0.3);
      const d = m.on?.(at) ?? m.drive;
      if (hole) {   // the dip: it rolls to the bottom, and takes a real shove to leave
        const ds = 1e-4, far = (s) => { const p = spot(m.path, s); return Math.hypot(hole[0] - p[0], hole[1] - p[1]); }, side = far(m.s + ds) < far(m.s) ? 1 : -1, off = far(m.s) * side;
        if (!m.shoved) m.v += (40 * off - 11 * m.v) * H;
      } else if (d) m.v += (d - m.v) * PUSH * H;
      else m.v -= m.v * 0.12 * H;
    }
    // A sprung ball in a notch holds it at every quarter turn. Once it's knocked out of the notch the spring
    // carries it on to the next one, so every turn is a whole quarter.
    for (const w of this.wheels) {
      const off = w.a - REST - Math.round((w.a - REST) / (Math.PI / 2)) * (Math.PI / 2), into = Math.max(0, 1 - Math.abs(off) / NOTCH);
      w.w += ((into ? 0 : CARRY * Math.sign(w.w)) - (into ? HOLD * Math.sin((Math.PI * off) / NOTCH) : 0) - (into ? GRIP : DRAG) * w.w) * H;
    }
    // everything that touches
    const c = [];
    for (const m of this.marbles) if (this.t >= m.start && !m.gone) {
      for (const w of this.wheels) this.spokes(w).forEach((k, i) => { const g = this.gapArm(m, w, k); if (g < 0.004) c.push({ g, a: m, b: w, f: () => this.gapArm(m, w, this.spokes(w)[i]) }); });
      for (const o of this.marbles) if (o.id > m.id && this.t >= o.start && !o.gone) { const f = () => { const p = spot(m.path, m.s), q = spot(o.path, o.s); return Math.hypot(p[0] - q[0], p[1] - q[1]) - 2 * R; }, g = f(); if (g < 0.004) c.push({ g, a: m, b: o, f }); }
    }
    this.wheels.forEach((v, i) => this.wheels.slice(i + 1).forEach((w) => {
      if (Math.hypot(v.x - w.x, v.z - w.z) > 2 * REACH) return;
      this.spokes(v).forEach((_, p) => this.spokes(w).forEach((_, q) => {
        const f = () => segs(end(v, this.spokes(v)[p]), end(w, this.spokes(w)[q])) - 2 * HALF, g = f();
        if (g < 0.004) c.push({ g, a: v, b: w, f });
      }));
    }));
    for (let again = 0; again < 6; again++) for (const k of c) {
      const [ja, jb] = [k.a, k.b].map((o) => { const n = o.path ? "s" : "a", was = o[n], e = 1e-5; o[n] = was + e; const up = k.f(); o[n] = was - e; const dn = k.f(); o[n] = was; return (up - dn) / (2 * e); });
      const ma = k.a.path ? 1 : 1 / INERTIA, mb = k.b.path ? 1 : 1 / INERTIA, va = k.a.path ? "v" : "w", vb = k.b.path ? "v" : "w", eff = ja * ja * ma + jb * jb * mb;
      if (eff < 1e-9) continue;
      const g = k.f(), rate = ja * k.a[va] + jb * k.b[vb], want = Math.max(0, -g - 0.0005) * 120;
      if (g > 0.001 || rate >= want) continue;
      const hit = (want - rate) / eff;
      k.a[va] += ja * ma * hit; k.b[vb] += jb * mb * hit;
      // a marble at rest in a hole leaves by the groove that points most nearly the way it's shoved
      for (const [o, q] of [[k.a, k.b], [k.b, k.a]]) if (o.path && o.then && o.s > o.path.long - 0.05 && Math.abs(o.v) < 0.3 && !(q.path && q.v < 0.05 && !q.then)) {
        const go = o.then.map((p) => { const was = [o.path, o.s]; o.path = p; o.s = 2e-4; const up = k.f(); o.s = 0; const dn = k.f(); [o.path, o.s] = was; return { p, k: up - dn }; }).sort((a, b) => b.k - a.k)[0];
        if (go.k > 0) { o.path = go.p; o.s = 0; o.v = 0; o.then = null; o.way = go.p; o.shoved = true; o.next = go.p.then?.() ?? null; }
      }
      for (const o of [k.a, k.b]) if (o.path && !o.then) o.shoved = k.b.path ? o.shoved : !k.a.path || this.holes.length > 0;
      if (hit > 0.15) this.touches.push({ t: this.t, hard: hit, wheels: !k.a.path && !k.b.path });
    }
    for (const m of this.marbles) if (this.t >= m.start && !m.gone) { m.s += m.v * H; if (m.next && m.s > 0.4) { m.then = m.next; m.next = null; m.shoved = false; }   // on its way to another hole
      if (m.path.lever && m.s >= m.path.long) { const l = this.levers.get(m.path.lever), over = m.s - m.path.long; m.path = l.out(l.lean); l.lean = (l.lean + 2) % 4; l.turned = this.t; m.s = over; m.then = m.path.then?.() ?? null; }
      else if (m.then && m.s > m.path.long) { m.s = m.path.long; m.v = Math.min(0, m.v); } else if (m.path.stop && m.s >= m.path.long) { m.s = m.path.long; m.v = 0; } else if (m.s > m.path.long + (m.past ?? 0)) m.gone = this.t; }
    for (const w of this.wheels) w.a += w.w * H;
    for (const k of c) this.worst = Math.min(this.worst, k.f());
  }
}
const end = (w, k) => [[w.x, w.z], [w.x + TIP * Math.cos(k), w.z + TIP * Math.sin(k)]];
export function segs([a, b], [c, d]) {
  const pt = (p, q, r) => { const u = [r[0] - q[0], r[1] - q[1]], l = Math.max(0, Math.min(1, ((p[0] - q[0]) * u[0] + (p[1] - q[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2))); return Math.hypot(p[0] - q[0] - u[0] * l, p[1] - q[1] - u[1] * l); };
  const x = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  if (x(a, b, c) * x(a, b, d) < 0 && x(c, d, a) * x(c, d, b) < 0) return -0.05;
  return Math.min(pt(a, c, d), pt(b, c, d), pt(c, a, b), pt(d, a, b));
}
