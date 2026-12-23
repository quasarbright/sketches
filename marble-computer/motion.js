// Where marbles are between beats. The machine only knows cells; this turns each move into a smooth
// path that stays out of the walls. No drawing here, so it can be tested on its own.

import { DIRS, SOLID, BLOCK, SHOVES } from "./engine.js";
import { R as RADIUS } from "./lawn.js";

export { RADIUS };
const REST = { ramp: 0.98, lever: 0.41, gate: 0.41, pad: 0.5, wall: 1 + RADIUS, bumper: 1 + RADIUS, lamp: 0.95 + RADIUS, switch: 0.4 + RADIUS };
export const restY = (kind) => REST[kind] ?? 0.18 + RADIUS;
// how far down in an open cell a marble is when it stands on something flat in the one below, or null
export const lowOn = (below) => (below === "lift" || below === "source" ? restY() - RADIUS : BLOCK.has(below) ? 1 + restY() - restY(below) : null);
const isFall = (m) => m && !m[0] && !m[2];

// Velocities (in cells per beat) at a part or in the open, rolling in by the move `a` and out by `b`.
function through(kind, a, b) {
  if (kind === "lift") return { arrive: [0, 0, 0], leave: b ? b.map((n) => n * 0.4) : [0, 0, 0] };   // it sits still in a cup
  if (kind === "lever") return { arrive: [0, 0, 0], leave: [0, 0, 0] };   // it stops on the plate
  if (a && isFall(a)) return { leave: b ? [b[0] * 0.5, kind === "ramp" ? -0.5 : 0, b[2] * 0.5] : [0, 0, 0], hit: true };
  if (!SOLID.has(kind)) return { arrive: kind === "grass" && a ? [a[0], 0, a[2]] : [0, -1, 0], leave: b ?? [0, 0, 0] };   // leaving one: the part was taken away mid-roll
  let v;
  if (a && b) v = a.map((n, i) => (n + b[i]) / 2);
  else v = (a ?? b ?? [0, 0, 0]).map((n) => n * 0.3);
  v[1] = kind === "ramp" ? -Math.hypot(v[0], v[2]) : 0;
  return { arrive: v, leave: v };
}
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const hermite = (p, u, q, v, t) => {
  const s = 1 - t;
  return p * (1 + 2 * t) * s * s + u * t * s * s + q * t * t * (3 - 2 * t) - v * t * t * s;
};
// the middle of a marble in a cell; `low` is how far it has dropped below where it would stand
const center = ([x, y, z], kind, low = 0) => [x + 0.5, y + restY(kind) - (SOLID.has(kind) ? 0 : low), z + 0.5];

// ---------- throws ----------
// A throw is a real ballistic arc: steady sideways, with the same gravity as every other fall. It
// takes a whole number of beats, and the longer it takes, the higher it goes. Into a part with walls
// it's aimed at the top of the opening, and the marble drops straight in from there. It's thrown as
// high as it takes to clear those walls and whatever is in between.
const MOUTH = { tally: 1.04, trigger: 0.86, track: 0.72, plate: 0.72, stopper: 0.72, lever: 0.72, gate: 0.72 };
const TOP = { source: 0.985, tally: 0.985, trigger: 0.62, track: 0.5, plate: 0.5, stopper: 0.5, wall: 1, bumper: 1, lamp: 0.95, switch: 0.4, lever: 0.62, gate: 0.62, ramp: 1, lift: 1, drain: 0.18, note: 0.18, pad: 0.32 };
const INNER = { tally: 0.33, trigger: 0.3, track: 0.33, plate: 0.33, stopper: 0.33, lever: 0.33, gate: 0.33 };
function path(from, to, kind, beats, low) {
  const a = center(from, "pad"), b = center(to, kind, low), v = (b[1] - a[1]) / beats + beats;
  const up = MOUTH[kind] === undefined ? 0 : to[1] + MOUTH[kind] - a[1], under = v * v - 4 * up;
  return { a, b, v, beats, mouth: !up ? beats : under > 0 ? Math.min(beats, (v + Math.sqrt(under)) / 2) : 0 };   // when it's at the opening
}
export function along({ a, b, v, beats, mouth }, u) {
  const t = u * beats, n = Math.min(1, t / mouth);
  return [a[0] + (b[0] - a[0]) * n, a[1] + v * t - t * t, a[2] + (b[2] - a[2]) * n];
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
  const key = [pad.x, pad.y, pad.z, pad.tx, pad.ty, pad.tz, design.version].join();
  if (all.get(pad.id)?.key === key) return all.get(pad.id).q;
  const from = [pad.x, pad.y, pad.z], to = [pad.x + pad.tx, pad.y + pad.ty, pad.z + pad.tz], kind = design.at(...to)?.kind;
  const low = to[1] ? (SOLID.has(kind) ? 0 : lowOn(design.at(to[0], to[1] - 1, to[2])?.kind) ?? 0) : 0.18;
  let best = null;
  const least = Math.max(2, Math.ceil(Math.sqrt(Math.max(0, pad.ty))), Math.ceil(Math.hypot(pad.tx, pad.tz) / 4));
  for (let beats = least; beats < least + 12 && best?.n !== 0; beats++) {
    const q = path(from, to, kind, beats, low);
    if (!q.mouth || q.v < 1.5) continue;
    const n = hits(design, from, to, q), cost = n + beats * 3;   // if there's no clear way, don't go to the moon for it
    if (!best || n === 0 || cost < best.cost) best = { q, n, cost };
  }
  all.set(pad.id, { key, q: best.q, hits: best.n });
  return best.q;
}
export const throwHits = (design, pad) => (throwPath(design, pad), throws.get(design).get(pad.id).hits);
export const arc = (design, pad, u) => along(throwPath(design, pad), u);

// ---------- the gate ----------
// A V-shaped seesaw: two arms on a pivot in the middle of the floor, one flat and one standing. A
// marble in it sits against both, ASIDE from the pivot on the low side. To cross, it rocks over the
// pivot and the V tips with it.
export const STAND = (55 * Math.PI) / 180, PIVOT = 0.18, THICK = 0.01;
const NEST = RADIUS / Math.cos(STAND / 2), ASIDE = RADIUS * Math.tan(STAND / 2);
// how far over the V is (0 to 1) when the marble crossing it is `s` past the pivot
export const tipped = (s) => Math.min(1, Math.max(0, (Math.acos(Math.max(-1, Math.min(1, -s / NEST))) - (Math.PI - STAND) / 2) / STAND));
export const rock = (s) => (Math.abs(s) < ASIDE ? Math.sqrt(NEST * NEST - s * s) - RADIUS : 0);
export const cordTip = (t) => ease((t - 0.4) / 0.45);
function aside(d, cell, flipped, q, k = 1) {
  const p = d.at(...cell);
  if (p?.kind !== "gate") return;
  const [x, z] = DIRS[p.dir], s = (flipped.has(p.id) ? -ASIDE : ASIDE) * k;
  q[0] += x * s; q[2] += z * s;
}
// one coming down lands on the standing arm and slides down it
const slide = (d, cell, flipped, q) => aside(d, cell, flipped, q, Math.min(1, Math.max(0, (cell[1] + 0.63 - q[1]) / 0.22)));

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

// ---------- the pusher ----------
// The panel a marble touches shoots out behind it, stops at OUT, and eases back in more slowly.
const TOUCH = 0.515 - RADIUS, OUT = 0.2;   // from the middle of a cell to touching a panel in the next
export const panelOut = (since) => (since <= 0 ? 0 : OUT * Math.min(1, since / 0.2) * (1 - ease((since - 0.62) / 1)));
// it keeps rolling at full speed if there's a pusher at the end of the track
function pusherAhead(sim, m) {
  const p = sim.design.at(...m.seg.to);
  if (!SHOVES.has(p?.kind)) return null;
  const [x, z] = DIRS[sim.way(p, m.via, m.back)];
  return sim.design.at(p.x + x, p.y, p.z + z)?.kind === "bumper" ? [x, 0, z] : null;
}

// ---------- the lift ----------
// The panel at the top follows a marble out to the edge and goes back in before the next cup is up.
// Where its front is, from the middle, once the marble is `x` past the middle.
export const EJECT = -0.235;
export const ejected = (x) => (x < 0.36 ? Math.max(EJECT, x - RADIUS) : EJECT + (0.36 - RADIUS - EJECT) * (1 - ease((x - 0.36) / 0.4)));

// ---------- the drain ----------
// It's a hole. A marble rolls until its middle is past the edge and then falls, and it keeps falling
// into the next beat, when it's no longer in the machine.
export const HOLE = 0.31;
const DROP = 0.6;   // how fast it still goes sideways when it's over the middle
const falls = (d, s) => d.at(...s.to)?.kind === "drain" && ((s.kind === "roll" && s.from[1] === s.to[1]) || (s.kind === "fall" && s.from[0] === s.to[0] && s.from[2] === s.to[2] && !s.off));
// when in its beat a marble rolling in by `s` gets to the edge
function edge(d, s, came) {
  const kind = d.at(...s.from)?.kind, move = s.to.map((v, i) => v - s.from[i]), along = (v) => v[0] * move[0] + v[2] * move[2], wait = kind === "lever" ? WAIT : 0;
  const from = -1 + (kind === "gate" ? (s.tip ? -ASIDE : ASIDE) : s.was ? along(s.was) : 0), v = along(through(kind, s.was ? null : came, move).leave);
  let a = 0, b = 1;
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (hermite(from, v, 0, DROP * (1 - wait), m) < -HOLE) a = m; else b = m; }
  return wait + a * (1 - wait);
}
// the beat after: on down
function sink(d, m, t) {
  const s = m.seg.was, [x, y, z] = m.seg.from, top = y + restY("drain");
  if (!s || !falls(d, s)) return [x + 0.5, top - t * t, z + 0.5];
  if (s.kind === "fall") return [x + 0.5, s.from[1] + restY() - (s.low ?? 0) - s.speed * (1 + t) - (1 + t) ** 2, z + 0.5];
  const on = Math.max(0, DROP * t * (1 - 5 * t));
  return [x + 0.5 + (x - s.from[0]) * on, top - (1 + t - edge(d, s, m.came)) ** 2, z + 0.5 + (z - s.from[2]) * on];
}

// where a marble is, `t` of the way through the beat that was just stepped
export function marbleAt(sim, m, t) {
  const d = sim.design, kindAt = (c) => d.at(...c)?.kind, s = m.seg;
  // `off` is where in a line it is, and `was` is where it was
  const spot = (c, low, off) => { const p = center(c, kindAt(c), low); return off ? p.map((v, i) => v + off[i]) : p; };
  if (s.kind === "fly" || s.kind === "land" || s.kind === "clash") {
    const f = s.fly ?? m.fly, n = f.q.beats, beat = s.beat ?? (s.kind === "land" ? n - 1 : n - f.left - 1);
    if (s.kind === "clash" && t > s.t) {   // from where they touched, straight down
      const end = spot(s.to, s.end), k = ease((t - s.t) / (1 - s.t));
      return [s.at[0] + (end[0] - s.at[0]) * k, end[1] > s.at[1] ? s.at[1] + (end[1] - s.at[1]) * k : Math.max(end[1], s.at[1] - (t - s.t) ** 2), s.at[2] + (end[2] - s.at[2]) * k];
    }
    const p = along(f.q, (beat + t) / n);
    if (s.kind === "land" && f.q.v < 2 * (beat + t)) {
      const end = spot(s.to, s.end, s.off);
      if (s.off) { const k = ease((t - 0.6) / 0.4); p[0] += s.off[0] * k; p[2] += s.off[2] * k; }
      p[1] = Math.max(p[1], end[1]);
      if (!s.top) slide(d, f.to, sim.flipped, p);
    }
    return p;
  }
  if (s.kind === "sink") return sink(d, m, t);
  const hole = falls(d, s), t0 = t;
  if (hole && s.kind === "fall") return sink(d, { seg: { was: s, from: s.to } }, t - 1);
  const a = spot(s.from, s.low, s.was);
  if (s.kind === "fall") {
    const to = spot(s.to, s.end, s.off), end = to[1], drop = a[1] - end;
    const hit = (Math.sqrt(s.speed * s.speed + 4 * drop) - s.speed) / 2;   // when it lands, or stops on another marble
    a[1] = Math.max(end, a[1] - s.speed * t - t * t);
    if (s.off) { const h = Math.max(0, hit - 0.35), k = ease((t - h) / (hit - h)); a[0] += s.off[0] * k; a[2] += s.off[2] * k; }   // into its place in the line
    if (kindAt(s.to) === "gate") slide(d, s.to, sim.flipped, a);
    else if (t > hit) a[1] += Math.max(0, (t - hit) * (Math.min(1 - hit, 0.45, 0.3 * (s.speed + 2 * hit)) - (t - hit)));   // a little bounce
    return a;
  }
  if (s.kind !== "roll") {
    const b = spot(s.from, s.end, s.off);
    if (s.bump && !s.off) {   // up to the panel, which shoves it back
      const far = t < s.hit ? (s.hit < 0.4 ? t / s.hit : (t / s.hit) ** 2) : 1 - ((t - s.hit) / (1 - s.hit)) ** 2, c = center(s.from, kindAt(s.from));
      return c.map((v, i) => v + s.bump[i] * TOUCH * far);
    }
    if (s.off && !s.was && m.came) {   // it was rolling, and it stops when it touches
      const to = sim.next(...s.from, m.via, m.back), v = through(kindAt(s.from), m.came, Array.isArray(to) ? to.map((n, i) => n - s.from[i]) : null).leave;
      return a.map((n, i) => hermite(n, v[i], b[i], 0, t));
    }
    aside(d, s.from, sim.wasFlipped, a); aside(d, s.from, sim.flipped, b);
    const gate = kindAt(s.from) === "gate", k = gate ? cordTip(t) : ease(t * 1.35), p = a.map((v, i) => v + (b[i] - v) * k);
    if (gate) p[1] += rock(Math.hypot(p[0] - s.from[0] - 0.5, p[2] - s.from[2] - 0.5));
    return p;
  }
  if (s.to[1] > s.from[1]) return [a[0], a[1] + t, a[2]];   // in a cup, going up
  const b = spot(s.to, s.end, s.off);
  aside(d, s.from, sim.wasFlipped, a); aside(d, s.to, sim.flipped, b);
  const move = s.to.map((v, i) => v - s.from[i]), open = !SOLID.has(kindAt(s.to));
  const to = open ? null : sim.next(...s.to, m.via, m.back), next = Array.isArray(to) ? to.map((v, i) => v - s.to[i]) : open ? null : pusherAhead(sim, m);
  const from = through(kindAt(s.from), s.was ? null : m.came, move), into = hole ? { arrive: move.map((v) => v * DROP) } : s.off ? { arrive: [0, 0, 0] } : through(open && s.to[1] === 0 ? "grass" : kindAt(s.to), move, next);
  // on a lever it waits for the flap to come up and shove it
  const wait = kindAt(s.from) === "lever" ? WAIT : 0;
  t = Math.max(0, (t - wait) / (1 - wait));
  const p = [0, 1, 2].map((i) => hermite(a[i], from.leave[i], b[i], into.arrive[i] * (1 - wait), t));
  if (open && kindAt(s.from) !== "ramp") {   // level to the edge, then it falls
    const off = Math.max(0, t - 0.5) ** 2;
    p[1] = s.to[1] === 0 ? Math.max(b[1], a[1] - off) : a[1] + (b[1] + 0.25 - a[1]) * t - off;
  }
  if (hole) p[1] -= Math.max(0, t0 - edge(d, s, m.came)) ** 2;
  if (s.tip) p[1] += rock(over(m, p));
  if (from.hit && kindAt(s.from) !== "gate" && t < 0.4) p[1] += t * (0.4 - t);   // a little bounce
  return p;
}
// when in the beat a marble hits the bar of the note it's getting to
export function struck(sim, m) {
  const s = m.seg, floor = s.to[1] + restY("note") + 0.01;
  if (s.kind === "roll" && s.from[1] === s.to[1] && SOLID.has(sim.design.at(...s.from)?.kind)) return 0.6;   // rolling onto it
  for (let t = 0; t < 1; t += 1 / 24) if (marbleAt(sim, m, t)[1] <= floor) return t;
  return 1;
}
// how far past the middle of the part it's leaving a marble is, along the way it's going
export const over = (m, at) => (at[0] - m.seg.from[0] - 0.5) * (m.seg.to[0] - m.seg.from[0]) + (at[2] - m.seg.from[2] - 0.5) * (m.seg.to[2] - m.seg.from[2]);
