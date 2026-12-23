// Where marbles are between beats. The machine only knows cells; this turns each move into a smooth
// path that stays out of the walls. No drawing here, so it can be tested on its own.

import { DIRS } from "./engine.js";
import { R as RADIUS } from "./lawn.js";

export { RADIUS };
const REST = { ramp: 0.98, lever: 0.41, pad: 0.5 };
const restY = (kind) => REST[kind] ?? 0.18 + RADIUS;
const SOLID = new Set(["track", "ramp", "lever", "gate", "pad", "grass"]);
// on the bottom level, anything a marble would fall out of leaves it on the grass
const under = (design, c) => { const k = design.at(...c)?.kind; return c[1] === 0 && !SOLID.has(k) ? "grass" : k; };
const isFall = (m) => m && !m[0] && !m[2];

// Velocities (in cells per beat) at a cell, arriving by the move `a` and leaving by the move `b`.
// A marble that drops onto something solid stops falling at once; everything else is smooth.
function through(kind, a, b) {
  if (kind === "lever") return { arrive: a && isFall(a) ? [0, -1.5, 0] : [0, 0, 0], leave: [0, 0, 0], hit: false };   // it stops on the plate
  if (kind === "grass" && a) b = isFall(a) ? null : a;
  const solid = SOLID.has(kind);
  if (a && solid && isFall(a)) return { arrive: [0, -1.5, 0], leave: b ? [b[0] * 0.5, kind === "ramp" ? -0.5 : 0, b[2] * 0.5] : [0, 0, 0], hit: true };
  let v;
  if (a && b) v = a.map((n, i) => (n + b[i]) / 2);
  else if (b) v = b.map((n) => n * (isFall(b) ? 0 : 0.3));
  else v = (a ?? [0, 0, 0]).map((n) => n * 0.3);
  if (kind === "ramp") v = [v[0], -Math.hypot(v[0], v[2]), v[2]];
  else if (solid) v[1] = 0;
  else if (a && b && isFall(b) && !isFall(a)) v = [a[0] * 0.5, -0.7, a[2] * 0.5];
  return { arrive: v, leave: v, hit: false };
}
const hermite = (p, u, q, v, t) => {
  const s = 1 - t;
  return p * (1 + 2 * t) * s * s + u * t * s * s + q * t * t * (3 - 2 * t) - v * t * t * s;
};
const center = ([x, y, z], kind) => [x + 0.5, y === 0 && !SOLID.has(kind) ? RADIUS : kind === "grass" ? RADIUS : y + restY(kind), z + 0.5];

// ---------- throws ----------
// A throw is a real ballistic arc: steady sideways, falling at a constant rate. Into a part with
// walls it's aimed at the top of the opening, and the marble drops in from there. It's thrown as high
// as it takes to clear those walls and whatever is in between.
const MOUTH = { source: 1.04, tally: 1.04, trigger: 0.86, track: 0.72, lever: 0.72, gate: 0.72 };
const TOP = { source: 0.985, tally: 0.985, trigger: 0.62, track: 0.5, lever: 0.62, gate: 0.62, ramp: 1, pad: 0.32 };
const INNER = { source: 0.36, tally: 0.33, trigger: 0.3, track: 0.33, lever: 0.33, gate: 0.33 };
function path(from, to, kind, g) {
  const a = center(from, "pad"), b = center(to, kind), mouth = MOUTH[kind] === undefined ? b[1] : to[1] + MOUTH[kind];
  const v = mouth - a[1] - g / 2, drop = mouth - b[1];    // how fast it's going at the mouth, and how far is left
  return { a, b, g, mouth, v, u1: 1 / (1 + (1.5 * drop) / -v) };
}
function along({ a, b, g, mouth, v, u1 }, u) {
  if (u >= u1) return [b[0], u1 === 1 ? b[1] : hermite(mouth, (v * (1 - u1)) / u1, b[1], 0, (u - u1) / (1 - u1)), b[2]];
  const n = u / u1;
  return [a[0] + (b[0] - a[0]) * n, a[1] + (mouth - a[1] + g / 2) * n - (g / 2) * n * n, a[2] + (b[2] - a[2]) * n];
}
// how many points of the path are inside something
function hits(design, from, to, q) {
  let n = 0;
  const r = RADIUS * 0.9, box = (p, x0, y0, z0, x1, y1, z1) => Math.hypot(...[[x0, x1], [y0, y1], [z0, z1]].map(([lo, hi], i) => Math.max(lo - p[i], 0, p[i] - hi))) < r;
  const kind = design.at(...to)?.kind, inner = INNER[kind], G = 0.485;
  for (let i = 1; i < 120; i++) {
    const p = along(q, i / 120);
    for (let x = Math.floor(p[0] - r); x <= p[0] + r; x++) for (let y = Math.floor(p[1] - r); y <= p[1] + r; y++) for (let z = Math.floor(p[2] - r); z <= p[2] + r; z++) {
      if (x === from[0] && y === from[1] && z === from[2]) continue;
      const w = design.at(x, y, z), top = y + TOP[w?.kind], c = [x + 0.5, z + 0.5];
      if (!w || w.kind === "label") continue;
      if (x === to[0] && y === to[1] && z === to[2]) {
        if (inner) for (const s of [-1, 1]) {
          const lo = Math.min(s * inner, s * G), hi = Math.max(s * inner, s * G);
          if (box(p, c[0] + lo, y, c[1] - G, c[0] + hi, top, c[1] + G) || box(p, c[0] - G, y, c[1] + lo, c[0] + G, top, c[1] + hi)) n++;
        }
      } else if (box(p, c[0] - G, y, c[1] - G, c[0] + G, top, c[1] + G)) n++;
    }
  }
  return n;
}
const throws = new WeakMap();   // design -> pad id -> { key, q }
export function throwPath(design, pad) {
  let all = throws.get(design);
  if (!all) throws.set(design, (all = new Map()));
  const key = [pad.x, pad.y, pad.z, pad.tx, pad.ty, pad.tz, design.parts.size].join();
  if (all.get(pad.id)?.key === key) return all.get(pad.id).q;
  const from = [pad.x, pad.y, pad.z], to = [pad.x + pad.tx, pad.y + pad.ty, pad.z + pad.tz], kind = design.at(...to)?.kind;
  let best = null, g = 2 * Math.abs(pad.ty) + 5;
  for (let i = 0; i < 16 && best?.n !== 0; i++, g *= 1.14) {
    const q = path(from, to, kind, g), n = hits(design, from, to, q), cost = n + g / 20;   // if there's no clear way, don't go to the moon for it
    if (!best || n === 0 || cost < best.cost) best = { q, n, cost };
  }
  all.set(pad.id, { key, q: best.q, hits: best.n });
  return best.q;
}
export const throwHits = (design, pad) => (throwPath(design, pad), throws.get(design).get(pad.id).hits);
export const arc = (design, pad, u) => along(throwPath(design, pad), u);

// a gate's flap holds a marble a little to the side it's about to leave by
const ASIDE = 0.13;
function aside(d, cell, flipped, q) {
  const p = d.at(...cell);
  if (p?.kind !== "gate") return;
  const [x, z] = DIRS[p.dir], s = flipped.has(p.id) ? -ASIDE : ASIDE;
  q[0] += x * s; q[2] += z * s;
}

// ---------- the lever ----------
// A marble rolls onto the plate and it sinks. That lets go of the flap, which comes up from one side,
// catches the marble and shoves it out the other. The angle goes from FLAT (lying on the side the
// marble can't take) to a half turn less FLAT, and is worked out from where the marble is, so the two
// always touch.
const WAIT = 0.24, LIFT = 0.29, FAR = 0.68;
export const FLAT = 0.06;
export const flapWith = (gone, t) => {
  const rise = FLAT + (LIFT - FLAT) * Math.min(1, t / WAIT) ** 2, push = (x) => 2 * Math.atan(x / RADIUS);
  if (gone < FAR) return Math.max(rise, push(gone));
  const u = Math.min(1, (gone - FAR) / (0.97 - FAR));
  return push(FAR) + (Math.PI - FLAT - push(FAR)) * u * u * (3 - 2 * u);
};
// how far a marble that's leaving has gone from the middle of the part it left
export const gone = (m, at) => Math.hypot(at[0] - m.seg.from[0] - 0.5, at[2] - m.seg.from[2] - 0.5);

// where a marble is, `t` of the way through the beat that was just stepped
export function marbleAt(sim, m, t) {
  const d = sim.design, kindAt = (c) => d.at(...c)?.kind, s = m.seg;
  if (s.kind === "fly" || s.kind === "land" || s.kind === "hover") {
    const f = s.fly ?? m.fly;
    const u = s.kind === "hover" || s.late ? 1 : s.kind === "land" ? (f.beats - 1 + t) / f.beats : (f.beats - f.left - 1 + t) / f.beats;
    const [x, y, z] = f.from, pad = d.at(x, y, z);
    // the pad may have been changed or taken away while the marble was in the air
    return arc(d, { id: pad?.id ?? 0, x, y, z, tx: f.to[0] - x, ty: f.to[1] - y, tz: f.to[2] - z }, u);
  }
  const a = center(s.from, kindAt(s.from));
  if (s.kind !== "roll") {
    const b = [...a];
    aside(d, s.from, sim.wasFlipped, a); aside(d, s.from, sim.flipped, b);
    return a.map((v, i) => v + (b[i] - v) * t * t * (3 - 2 * t));
  }
  const b = center(s.to, kindAt(s.to));
  aside(d, s.from, sim.wasFlipped, a); aside(d, s.to, sim.flipped, b);
  const move = s.to.map((v, i) => v - s.from[i]);
  const to = s.to[1] < 0 ? [s.to[0], s.to[1] - 1, s.to[2]] : sim.next(...s.to);
  const next = Array.isArray(to) ? to.map((v, i) => v - s.to[i]) : null;
  const from = through(under(d, s.from), m.came, move), into = through(under(d, s.to), move, next);
  // on a lever it waits for the flap to come up and shove it
  const wait = kindAt(s.from) === "lever" ? WAIT : 0;
  t = Math.max(0, (t - wait) / (1 - wait));
  const p = [0, 1, 2].map((i) => hermite(a[i], from.leave[i], b[i], into.arrive[i] * (1 - wait), t));
  if (from.hit && t < 0.36) p[1] += 0.3 * (t / 0.36) * (1 - t / 0.36);   // a little bounce
  return p;
}
