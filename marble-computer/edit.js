// The editor's operations on a design, with no screen or mouse in them: picking a cell with a ray,
// brush strokes, box selection, and moving, turning, mirroring and pasting groups of parts. Each
// one takes a design and gives back a new one, so a drag can be redone from its start on every
// mouse move, and undo is just the design from before.
import { Design, DIRS, KINDS, EAST, SOUTH, ONE_WAY } from "./engine.js";

export const clone = (d) => Design.from(JSON.parse(JSON.stringify(d)));

// how tall each part is, for pointing at it
export const HEIGHT = { track: 0.5, plate: 0.5, stopper: 0.5, switch: 0.6, drain: 0.2, note: 0.2, lever: 0.62, gate: 0.62, pad: 0.4, trigger: 0.62 };

// ---------- pointing ----------

// Where a ray enters the box [min, max]: { t, axis, sign } (the face it enters by), or null
function rayBox(o, v, min, max) {
  let t0 = 0, t1 = Infinity, axis = -1, sign = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(v[i]) < 1e-9) { if (o[i] < min[i] || o[i] > max[i]) return null; continue; }
    let a = (min[i] - o[i]) / v[i], b = (max[i] - o[i]) / v[i], s = -1;
    if (a > b) { [a, b] = [b, a]; s = 1; }
    if (a > t0) { t0 = a; axis = i; sign = s; }
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return axis < 0 ? null : { t: t0, axis, sign };
}

// where a ray crosses a level plane, as a cell on it
export function onLevel(o, v, y, height = 0, far = 1e6) {
  if (Math.abs(v[1]) < 1e-6) return null;
  const t = (y + height - o[1]) / v[1];
  if (t <= 0 || t > far) return null;
  const x = o[0] + v[0] * t, z = o[2] + v[2] * t;
  return { t, x, z, cell: [Math.floor(x), y, Math.floor(z)] };
}

// The first thing a ray hits: a part, or the working level's grid.
//   part   the part, if it hit one
//   cell   the part's cell, or the cell above the grid
//   next   the empty cell against the face it hit, where a new part would go
// `level` hides everything above it (null shows everything, with the grid on the floor).
// `through` looks through a raised grid at the parts below it, for pointing at what's there.
export function pick(design, o, v, level = null, through = false) {
  let best = null;
  for (const p of design.parts.values()) {
    if (level !== null && p.y > level) continue;
    const h = rayBox(o, v, [p.x, p.y, p.z], [p.x + 1, p.y + (HEIGHT[p.kind] ?? 1), p.z + 1]);
    if (h && (!best || h.t < best.t)) {
      const cell = [p.x, p.y, p.z], next = [...cell];
      next[h.axis] += h.sign;
      best = { t: h.t, part: p, cell, next };
    }
  }
  const g = onLevel(o, v, level ?? 0);
  if (through && best && !(g && g.t < best.t && design.at(...g.cell))) return best;
  if (g && (!best || g.t < best.t)) {
    const there = design.at(...g.cell);
    best = there ? { t: g.t, part: there, cell: g.cell, next: g.cell } : { t: g.t, part: null, cell: g.cell, next: g.cell };
  }
  return best;
}

// every part whose box a ray goes through, nearest first
export function along(design, o, v, level = null) {
  const hits = [];
  for (const p of design.parts.values()) {
    if (level !== null && p.y > level) continue;
    const h = rayBox(o, v, [p.x, p.y, p.z], [p.x + 1, p.y + 1, p.z + 1]);
    if (h) hits.push({ id: p.id, t: h.t });
  }
  return hits.sort((a, b) => a.t - b.t).map((h) => h.id);
}

// ---------- brush ----------

// which way a new part should point: on from whatever already feeds this cell, or `fallback`
export function autoDir(design, kind, x, y, z, fallback = EAST) {
  for (let d = 0; d < 4; d++) {
    const bx = x - DIRS[d][0], bz = z - DIRS[d][1];
    const n = design.at(bx, y, bz), up = design.at(bx, y + 1, bz);
    const feeds = (p) => p && (ONE_WAY.has(p.kind) ? p.dir === d : (p.kind === "lever" || p.kind === "gate") && p.dir % 2 === d % 2);
    if (kind === "ramp" ? feeds(up) : feeds(n)) {
      // a lever or gate sits across the way in
      return kind === "lever" || kind === "gate" ? (d % 2 ? EAST : SOUTH) : d;
    }
  }
  return fallback;
}

// The cells a stroke goes through, one sideways step at a time, so tracks always join up. Going
// back over the end of it takes that end away.
// `straight` keeps it to one line from the first cell.
export function walk(cells, to, straight = false) {
  let out = cells;
  const [sx, , sz] = cells[0];
  let [tx, , tz] = to;
  if (straight) {
    out = [cells[0]];
    if (Math.abs(tx - sx) >= Math.abs(tz - sz)) tz = sz; else tx = sx;
  }
  out = [...out];
  let [x, y, z] = out.at(-1);
  while (x !== tx || z !== tz) {
    if (Math.abs(tx - x) >= Math.abs(tz - z)) x += Math.sign(tx - x); else z += Math.sign(tz - z);
    const back = out.at(-2);
    if (back && back[0] === x && back[2] === z) out.pop(); else out.push([x, y, z]);
  }
  return out;
}

// the cells from `first` up or down to level `y`
export const stack = ([x, from, z], y) => Array.from({ length: Math.abs(y - from) + 1 }, (_, i) => [x, from + i * Math.sign(y - from), z]);

// Paint a stroke of parts through `cells`. It stays on the level it started on and goes around
// nothing: cells that already hold something are left alone, unless `replace` is on. Tracks point
// along the stroke. Ramps go down one level per cell, the way the stroke goes, until the floor. A
// ramp stroke that starts on the floor goes up instead, and points back to where it started.
export function paint(base, kind, cells, { dir = EAST, props = {}, replace = false } = {}) {
  const d = clone(base), ids = [];
  const put = (x, y, z, dr) => {
    const old = d.at(x, y, z);
    if (old && !replace) return null;
    const cords = old && KINDS[kind].cord ? base.cords.filter((c) => c.includes(old.id)).map(([a, b]) => (a === old.id ? b : a)) : [];
    const p = d.add(kind, x, y, z, { ...props, ...(KINDS[kind].turns ? { dir: dr } : {}) });
    for (const c of cords) d.toggleCord(p.id, c);
    ids.push(p.id);
    return p;
  };
  const way = (a, b) => DIRS.findIndex(([dx, dz]) => dx === Math.sign(b[0] - a[0]) && dz === Math.sign(b[2] - a[2]));
  if (kind === "ramp" && cells.length > 1) {
    const [x, y, z] = cells[0], end = cells.at(-1);
    const along = Math.abs(end[0] - x) >= Math.abs(end[2] - z) ? [end[0], y, z] : [x, y, end[2]];
    const n = Math.abs(along[0] - x) + Math.abs(along[2] - z), w = way(cells[0], along);
    const up = y === 0 && n > 0;
    for (let i = 0; i <= n && (up || y - i >= 0); i++) put(x + DIRS[w][0] * i, up ? i : y - i, z + DIRS[w][1] * i, up ? (w + 2) % 4 : w);
    return { design: d, ids };
  }
  const seen = new Set();
  let last = null, lastAt = null;
  cells.forEach((c) => {
    if (kind === "track" && last && lastAt) last.dir = way(lastAt, c);
    const k = c.join();
    const w = kind === "track" && lastAt ? way(lastAt, c) : dir;
    if (!seen.has(k)) { last = put(...c, w); seen.add(k); } else last = null;
    lastAt = c;
  });
  return { design: d, ids };
}

// ---------- selecting ----------

export const inBox = (p, { min, max }) => p.x >= min[0] && p.x <= max[0] && p.y >= min[1] && p.y <= max[1] && p.z >= min[2] && p.z <= max[2];

// The box a drag from cell a to cell b selects: their rectangle, from that level up to the top of
// whatever stands in it
// The box between the cells a drag has reached, as tall as everything standing in it: it goes down
// to the lowest part under it and up to the tallest (as far as the working level).
export function boxFrom(design, cells, level = null) {
  const f = (g, k) => g(...cells.map((c) => c[k]));
  const min = [f(Math.min, 0), f(Math.min, 1), f(Math.min, 2)], max = [f(Math.max, 0), f(Math.max, 1), f(Math.max, 2)];
  for (const p of design.parts.values()) {
    if ((level !== null && p.y > level) || p.x < min[0] || p.x > max[0] || p.z < min[2] || p.z > max[2]) continue;
    min[1] = Math.min(min[1], p.y); max[1] = Math.max(max[1], p.y);
  }
  return { min, max };
}
export const idsInBox = (design, box, level = null) => [...design.parts.values()].filter((p) => (level === null || p.y <= level) && inBox(p, box)).map((p) => p.id);

export function boundsOf(design, ids) {
  const ps = [...ids].map((id) => design.parts.get(id)).filter(Boolean);
  if (!ps.length) return null;
  const f = (g, k) => g(...ps.map((p) => p[k]));
  return { min: [f(Math.min, "x"), f(Math.min, "y"), f(Math.min, "z")], max: [f(Math.max, "x"), f(Math.max, "y"), f(Math.max, "z")] };
}
export const mirrorOf = (b, axis = 0) => ({ axis, sum: b.min[axis] + b.max[axis] });
// the cell a group turns around
export const pivotOf = (b) => [Math.floor((b.min[0] + b.max[0]) / 2), Math.floor((b.min[2] + b.max[2]) / 2)];

// ---------- moving, turning, copying ----------

// Mirror, turn around the pivot (in quarter turns, clockwise from above), then shift. `mirror` is
// { axis: 0 for x or 2 for z, sum: the group's lowest plus highest cell }, so a group mirrors within
// its own box.
function mover({ dx = 0, dy = 0, dz = 0, turns = 0, mirror = null, pivot = [0, 0] }) {
  const n = ((turns % 4) + 4) % 4;
  return {
    cell([x, y, z]) {
      if (mirror?.axis === 0) x = mirror.sum - x;
      if (mirror?.axis === 2) z = mirror.sum - z;
      let a = x - pivot[0], b = z - pivot[1];
      for (let i = 0; i < n; i++) [a, b] = [-b, a];
      return [a + pivot[0] + dx, y + dy, b + pivot[1] + dz];
    },
    dir(d) { return ((mirror && d % 2 === mirror.axis / 2 ? (d + 2) % 4 : d) + n) % 4; },
  };
}

// Parts after a move. A pad aimed at a part that isn't coming along (one of `rest`) keeps aiming at
// that part; otherwise its aim moves with it.
function moved(rest, parts, T) {
  T = { ...T, dy: Math.max(T.dy ?? 0, -Math.min(...parts.map((p) => p.y))) };
  const m = mover(T), coming = new Set(parts.map((p) => [p.x, p.y, p.z].join()));
  return parts.map((p) => {
    const [x, y, z] = m.cell([p.x, p.y, p.z]), q = { ...p, x, y, z };
    if (p.dir !== undefined) q.dir = m.dir(p.dir);
    if (p.kind === "pad") {
      const land = [p.x + p.tx, p.y + p.ty, p.z + p.tz];
      const to = !coming.has(land.join()) && rest.at(...land) ? land : m.cell(land);
      if (to[1] < 0) to[1] = 0;
      if (to[0] !== x || to[1] !== y || to[2] !== z) Object.assign(q, { tx: to[0] - x, ty: to[1] - y, tz: to[2] - z });
    }
    return q;
  });
}
// Put parts into d. Anything already in their cells is replaced.
function settle(d, parts, cords, freshIds) {
  const replaced = [], ids = new Map();
  for (const { id, kind, x, y, z, ...props } of parts) {
    const old = d.at(x, y, z);
    if (old) replaced.push(old);
    const next = d.nextId;
    if (!freshIds) d.nextId = id;
    const p = d.add(kind, x, y, z, props);
    d.nextId = Math.max(next, d.nextId);
    ids.set(id, p.id);
  }
  for (const [a, b] of cords) {
    const pa = ids.get(a) ?? (freshIds ? null : a), pb = ids.get(b) ?? (freshIds ? null : b);
    if (pa && pb && !d.hasCord(pa, pb)) d.toggleCord(pa, pb);
  }
  return { design: d, ids: [...ids.values()], replaced };
}

// Move, turn or mirror the parts in `ids`; with `copy`, leave the originals and make new ones. `T`
// can be a list of moves made one after another: only where the parts end up matters, so a group
// can be nudged through other parts without replacing them.
export function transform(base, ids, T, copy = false) {
  const d = clone(base), sel = new Set(ids);
  let parts = [...base.parts.values()].filter((p) => sel.has(p.id));
  if (!parts.length) return { design: d, ids: [], replaced: [] };
  if (!copy) for (const p of parts) d.remove(p.id);
  for (const t of [T].flat()) parts = moved(d, parts, t);
  return settle(d, parts, base.cords.filter((c) => (copy ? c.every((i) => sel.has(i)) : c.some((i) => sel.has(i)))), copy);
}

// Copied parts, as text that can go on the clipboard. Cords come along when both ends do.
export function copyOut(design, ids) {
  const sel = new Set(ids), d = clone(design);
  for (const id of [...d.parts.keys()]) if (!sel.has(id)) d.remove(id);
  return d;
}
const pasteInto = (d, clip, T) => settle(d, moved(d, [...clip.parts.values()], T), clip.cords, true);
export function paste(base, clip, T) {
  return clip.parts.size ? pasteInto(clone(base), clip, T) : { design: clone(base), ids: [], replaced: [] };
}

export function remove(base, ids) {
  const d = clone(base);
  for (const id of ids) d.remove(id);
  return d;
}

// ---------- undo ----------

export class History {
  constructor(first) { this.past = []; this.future = []; this.now = first; }
  push(state) {
    if (state === this.now) return;
    this.past.push(this.now); this.now = state; this.future = [];
  }
  undo() { if (!this.past.length) return null; this.future.push(this.now); return (this.now = this.past.pop()); }
  redo() { if (!this.future.length) return null; this.past.push(this.now); return (this.now = this.future.pop()); }
}
