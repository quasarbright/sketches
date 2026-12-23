// Draws the grooved parts, on top of the game's own World so the light, the rooms, the marbles and every part
// that isn't changing are the real ones.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { World, COLORS } from "../../world.js";
import { KINDS, DIRS } from "../../engine.js";
import { glass, marbleGeo } from "../../marbles.js";
import { REACH, HALF, R } from "./physics.js";
Object.assign(KINDS, { floor: {}, hole: {}, turnstile: {} });

// ---------- sizes, all in cells ----------
export const LOW = 0.18;       // the bottom of a groove and the top of a floor: marbles stay as high as they are today
export const TOP = 0.32;       // the top of a block
export const BORE = 0.24;      // the groove is part of a circle this big, a little rounder than the marble
export const MOUTH = Math.sqrt(BORE ** 2 - (LOW + BORE - TOP) ** 2);   // half the groove's width at the top
export const ARM = [0.35, 0.47];                                       // an arm's bottom and top
export const WALL = 0.66, DIP = 0.04, HOLE = 0.31;
const G = 0.485;
export const PAINT = {
  track: "#d9a566", boosted: "#3f9e63", wall: "#c08a4e", floor: "#e6c48f", stopper: "#a284e6", hole: "#d9a566", drain: "#4a5468",
  lever: "#d8c9ae", gate: "#8fa6bf", on: "#86cf3c", off: "#b3231f", stripe: "#dff5b8", turn: "#f0b429", brass: "#d8a545",
};
const dark = (c, k) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();
function paint(g, color) {
  const c = new THREE.Color(color), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3)); g.deleteAttribute("uv");
  return g.index ? g.toNonIndexed() : g;
}
const box = (x0, y0, z0, x1, y1, z1, c) => paint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c);
const can = (r, y0, y1, c, n = 32) => paint(new THREE.CylinderGeometry(r, r, y1 - y0, n).translate(0, (y0 + y1) / 2, 0), c);

// ---------- grooves ----------
// A groove is a list of lines down the middle: straight ones, and quarter circles around a corner of the cell
export function grooves(ways, out = null) {
  if (out !== null) {   // everything that comes in leaves by `out`
    const from = ways.filter((w) => w !== out);
    return from.length ? from.map((w) => (w === (out + 2) % 4 ? line(w, out) : bend(w, out))) : [half(out)];
  }
  if (ways.length === 2 && (ways[0] + ways[1]) % 2) return [bend(...ways)];
  return ways.map(half);
}
const half = (a) => ({ a: [0, 0], b: DIRS[a].map((v) => v / 2) });
const line = (a, b) => ({ a: DIRS[a].map((v) => v / 2), b: DIRS[b].map((v) => v / 2) });
const bend = (a, b) => ({ mid: [0, 1].map((i) => (DIRS[a][i] + DIRS[b][i]) / 2) });
function apart(g, x, z) {
  if (g.mid) return Math.abs(Math.hypot(x - g.mid[0], z - g.mid[1]) - 0.5);
  const u = [g.b[0] - g.a[0], g.b[1] - g.a[1]], t = Math.max(0, Math.min(1, ((x - g.a[0]) * u[0] + (z - g.a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2)));
  return Math.hypot(x - g.a[0] - u[0] * t, z - g.a[1] - u[1] * t);
}
// the nearest spot on a groove to a marble's place in the cell
export function onto(gs, x, z) {
  let best = null;
  for (const g of gs) {
    const d = apart(g, x, z); if (best && d >= best.d) continue;
    if (g.mid) { const l = Math.hypot(x - g.mid[0], z - g.mid[1]) || 1; best = { d, x: g.mid[0] + ((x - g.mid[0]) / l) * 0.5, z: g.mid[1] + ((z - g.mid[1]) / l) * 0.5 }; }
    else { const u = [g.b[0] - g.a[0], g.b[1] - g.a[1]], t = Math.max(0, Math.min(1, ((x - g.a[0]) * u[0] + (z - g.a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2))); best = { d, x: g.a[0] + u[0] * t, z: g.a[1] + u[1] * t }; }
  }
  return best;
}
// A block with grooves carved in its top. `rise(x)` tilts the top for a ramp, and `well` drills a round hole.
// The hole's dish is part of a ball too, DIP deeper than the groove, and it runs right up to the top of the block
const ROUND = 0.3, cup = (r) => LOW - DIP + ROUND - Math.sqrt(ROUND ** 2 - r * r), BOWL = Math.sqrt(ROUND ** 2 - (LOW - DIP + ROUND - TOP) ** 2);
function carve(gs, color, { rise = () => 0, well = 0, bowl = false, wide = G } = {}) {
  const N = 48, D = (x, z) => Math.min(...gs.map((g) => apart(g, x, z)), 9), inner = dark(color, 0.8), bottom = (d) => LOW + BORE - Math.sqrt(Math.max(0, BORE ** 2 - d * d));
  const P = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    let x = -wide + (2 * wide * i) / N, z = -wide + (2 * wide * j) / N; const step = (2 * wide) / N;
    const pull = (f, to) => {   // slide a point that's close to an edge right onto it, so the edge is clean
      for (let k = 0; k < 3; k++) {
        const off = f(x, z) - to; if (Math.abs(off) > step * 0.62) return;
        const e = 1e-4, gx = i % N ? (f(x + e, z) - f(x - e, z)) / (2 * e) : 0, gz = j % N ? (f(x, z + e) - f(x, z - e)) / (2 * e) : 0, l = gx * gx + gz * gz;
        if (l > 0.05) { x -= (off * gx) / l; z -= (off * gz) / l; }
      }
    };
    if (gs.length) pull(D, MOUTH);
    if (well || bowl) pull(Math.hypot, well || BOWL);
    const d = D(x, z), r = Math.hypot(x, z);
    P.push({ x, z, d, r, y: Math.min(d < MOUTH ? bottom(d) : TOP, bowl && r < BOWL ? cup(r) - 0.004 : 9) + rise(x), up: d < MOUTH });
  }
  const pos = [], nor = [], col = [], C = new THREE.Color(color), I = new THREE.Color(inner), B = new THREE.Color("#07080b"), W = new THREE.Color(dark(color, 0.45)), S = new THREE.Color(dark(color, 0.86));
  const normal = (p, groove) => {
    const e = 1e-3, h = (x, z) => (groove ? bottom(Math.min(D(x, z), MOUTH)) : TOP) + rise(x), v = new THREE.Vector3(h(p.x - e, p.z) - h(p.x + e, p.z), 2 * e, h(p.x, p.z - e) - h(p.x, p.z + e));
    return v.normalize().toArray();
  };
  const tri = (a, b, c) => {
    const mx = (a.x + b.x + c.x) / 3, mz = (a.z + b.z + c.z) / 3;
    if (well && Math.hypot(mx, mz) < well) return;
    const groove = D(mx, mz) < MOUTH;
    for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); nor.push(...normal(p, groove)); const k = groove ? I.clone().lerp(C, 0.55 * Math.min(1, p.d / MOUTH) ** 2) : C; col.push(k.r, k.g, k.b); }
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = P[j * (N + 1) + i], b = P[j * (N + 1) + i + 1], c = P[(j + 1) * (N + 1) + i], d = P[(j + 1) * (N + 1) + i + 1]; if ((i + j) % 2) { tri(a, c, b); tri(b, c, d); } else { tri(a, c, d); tri(a, d, b); } }
  const wall = (p, q, n, col0) => { for (const [v, y] of [[p, p.y], [p, 0], [q, q.y], [q, q.y], [p, 0], [q, 0]]) { pos.push(v.x, y, v.z); nor.push(...n); col.push(col0.r, col0.g, col0.b); } };
  for (let i = 0; i < N; i++) { const at = (a, b) => P[b * (N + 1) + a]; wall(at(i + 1, 0), at(i, 0), [0, 0, -1], S); wall(at(i, N), at(i + 1, N), [0, 0, 1], S); wall(at(0, i), at(0, i + 1), [-1, 0, 0], S); wall(at(N, i + 1), at(N, i), [1, 0, 0], S); }
  if (well) {   // down the inside, darker as it goes
    const n = 64;
    for (let i = 0; i < n; i++) {
      const [p, q] = [i, i + 1].map((k) => { const a = (k / n) * 2 * Math.PI, x = well * Math.cos(a), z = well * Math.sin(a), d = D(x, z); return { x, z, y: d < MOUTH ? bottom(d) : TOP }; });
      for (const [v, y, c] of [[p, p.y, W], [p, 0.01, B], [q, q.y, W], [q, q.y, W], [p, 0.01, B], [q, 0.01, B]]) { pos.push(v.x, y, v.z); const l = Math.hypot(v.x, v.z); nor.push(-v.x / l, 0, -v.z / l); col.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// the lift's arrow, smaller, at (x, z) on top and pointing along `turn`
function arrow(x, z, turn, color, size = 0.62, y = TOP) {
  const s = new THREE.Shape([[0.2, 0], [0, 0.17], [-0.12, 0.17], [0.08, 0], [-0.12, -0.17], [0, -0.17]].map(([a, b]) => new THREE.Vector2(a * size, b * size)));
  return paint(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false }).rotateX(-Math.PI / 2).rotateY(-turn).translate(x, y, z), color);
}
function arrows(ways, dir, color, where) {
  const out = [], a = (dir * Math.PI) / 2, [dx, dz] = DIRS[dir], from = ways.filter((w) => w !== dir);
  if (where === "side") {   // on the two outer faces
    for (const k of [-1, 1]) for (const at of [-0.24, 0.12]) {
      const g = arrow(0, 0, 0, color, 0.6, 0).rotateX(k * Math.PI / 2).translate(at, 0.16, k * G);
      out.push(g.rotateY(-a));
    }
    return out;
  }
  const straight = !from.length || from.some((w) => w === (dir + 2) % 4);
  for (const k of [-1, 1]) {
    const side = (dir + (k > 0 ? 1 : 3)) % 4;
    if (straight && !from.includes(side)) for (const at of [-0.24, 0.14]) out.push(arrow(dx * at - dz * 0.352 * k, dz * at + dx * 0.352 * k, a, color));
  }
  if (!straight && from.length === 1) {   // around the outside of the bend
    const w = from[0], mid = [0, 1].map((i) => (DIRS[w][i] + DIRS[dir][i]) / 2), turn = (DIRS[w][0] * DIRS[dir][1] - DIRS[w][1] * DIRS[dir][0]) > 0 ? -1 : 1, base = Math.atan2(-mid[1], -mid[0]);
    for (const off of [-0.42, 0, 0.42]) { const t = base + off, r = 0.85; out.push(arrow(mid[0] + r * Math.cos(t), mid[1] + r * Math.sin(t), t + turn * Math.PI / 2, color)); }
  }
  return out;
}

// ---------- the parts ----------
const cache = new Map();
const keep = (k, make) => { if (!cache.has(k)) { const g = make(); cache.set(k, Array.isArray(g) ? mergeGeometries(g) : g); } return cache.get(k); };
const rails = (open, c) => [box(-G, 0, -G, G, LOW, G, c), ...[-1, 1].map((k) => box(-G, LOW, Math.min(k * 0.31, k * G), G, TOP, Math.max(k * 0.31, k * G), dark(c, 0.92))), ...[0, 2].filter((i) => !open[i]).map((i) => { const k = i ? -1 : 1; return box(Math.min(k * 0.44, k * G), LOW, -0.31, Math.max(k * 0.44, k * G), TOP, 0.31, dark(c, 0.92)); })];
const brass = new THREE.MeshStandardMaterial({ color: PAINT.brass, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.2 });
const flap = (up, under) => [
  box(0.13, 0, -0.3, 0.475, 0.02, 0.3, up), box(0.13, -0.02, -0.3, 0.475, 0, 0.3, under),
  ...[[up, 0.02, 0.024], [under, -0.024, -0.02]].filter(([c]) => c === PAINT.on).map(([, a, b]) => box(0.17, a, -0.035, 0.44, b, 0.035, PAINT.stripe)),
  ...[-1, 1].map((k) => box(-0.03, -0.022, Math.min(k * 0.25, k * 0.3), 0.14, 0.022, Math.max(k * 0.25, k * 0.3), "#4a4038")), ...[-1, 1].map((k) => box(-0.05, -0.05, Math.min(k * 0.29, k * 0.44), 0.05, 0.05, Math.max(k * 0.29, k * 0.44), "#4a4038"))];
const barGeo = (long) => () => {
  const y = ARM[0], h = ARM[1] - ARM[0], s = new THREE.Shape(), l = REACH - HALF;
  s.moveTo(0.1, -HALF); s.lineTo(l, -HALF); s.absarc(l, 0, HALF, -Math.PI / 2, Math.PI / 2); s.lineTo(0.1, HALF);
  return [paint(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, y, 0), PAINT.turn)];
};

export class Grooved extends World {
  constructor(r, o = {}) { super(r, o); this.today = !!o.today; this.arrowsOn = o.arrowsOn ?? "top"; this.own = new Map(); }
  ways(p) { return p.ways ?? this.design.sides(p).flatMap((o, i) => (o ? [i] : [])); }
  lines(p) { return p.kind === "track" || p.kind === "stopper" ? grooves(this.ways(p), p.plain ? (p.ways && p.ways.length === 2 && (p.ways[0] + p.ways[1]) % 2 === 0 ? p.ways[0] : null) : p.dir) : p.kind === "hole" || p.kind === "drain" ? this.ways(p).map(half) : null; }
  build(p, open, look) {
    if (p.kind === "lever" || p.kind === "gate") return this.flips(p, open, look);
    if (this.today) return super.build(p, open, look);
    const group = new THREE.Group(), mat = look === "bad" ? this.matBad : look === "sel" ? this.matSel : look === "ghost" ? this.matGhost : this.mat;
    group.position.set(p.x + 0.5, p.y, p.z + 0.5);
    const put = (g, m = mat, to = group) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; q.layers.enable(1); to.add(q); return q; };
    const key = [p.kind, p.dir, p.plain, p.flat, this.arrowsOn, ...(["track", "stopper", "hole", "drain"].includes(p.kind) ? this.ways(p) : [])].join();
    if (p.kind === "track" || p.kind === "stopper") {
      const c = p.kind === "stopper" ? PAINT.stopper : p.plain ? PAINT.track : PAINT.boosted, o = { group };
      put(keep(key, () => carve(this.lines(p), c)));
      if (!p.plain) put(keep(key + "arrows", () => arrows(this.ways(p), p.dir, dark(c, 0.5), this.arrowsOn)));
      if (p.kind === "stopper") {   // the peg comes up through the bottom of the groove
        const t = new THREE.Group(); t.rotation.y = (-p.dir * Math.PI) / 2; group.add(t);
        o.peg = put(keep("peg", () => [box(0.35, 0, -0.1, 0.46, 0.24, 0.1, "#fff6e4"), box(0.345, 0.17, -0.105, 0.465, 0.26, 0.105, "#e2412f")]), mat, t); o.peg.position.y = LOW;
      }
      return o;
    }
    if (p.kind === "ramp") {
      const t = new THREE.Group(); t.rotation.y = (-p.dir * Math.PI) / 2; group.add(t);
      put(keep("ramp", () => carve([line(0, 2)], PAINT.track, { rise: (x) => 0.5 - x })), mat, t);
      return { group };
    }
    if (p.kind === "wall") { put(keep("wall", () => { const g = new THREE.Shape(), a = G - 0.03; g.moveTo(-a, -a); g.lineTo(a, -a); g.lineTo(a, a); g.lineTo(-a, a); return [paint(new THREE.ExtrudeGeometry(g, { depth: WALL - 0.06, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 }).rotateX(-Math.PI / 2).translate(0, 0.03, 0), PAINT.wall)]; })); return { group }; }
    if (p.kind === "floor") { put(keep("floor", () => [box(-0.5, 0, -0.5, 0.5, LOW, 0.5, dark(PAINT.floor, 0.8)), box(-0.488, LOW - 0.01, -0.488, 0.488, LOW + 0.002, 0.488, PAINT.floor)])); return { group }; }
    if (p.kind === "hole") {
      put(keep(key, () => carve(this.lines(p), PAINT.hole, { bowl: true })));
      put(keep("dish", () => inward(new THREE.LatheGeometry(Array.from({ length: 25 }, (_, i) => { const r = (BOWL * i) / 24; return new THREE.Vector2(r, cup(r)); }), 56))), look === "bad" ? this.matBad : dish);
      return { group };
    }
    if (p.kind === "drain") {
      put(keep(key, () => carve(this.lines(p), PAINT.drain, { well: HOLE })));
      const b = new THREE.Mesh(new THREE.CircleGeometry(HOLE, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#050609" })); b.position.y = 0.011; group.add(b);
      return { group };
    }
    if (p.kind === "turnstile") {
      put(keep("foot", () => carve([], PAINT.track)));
      put(keep("post", () => [can(0.13, TOP, 0.35, "#3a332c"), can(0.17, 0.35, 0.47, dark(PAINT.turn, 0.86))]));
      const cap = put(keep("cap", () => [can(0.1, 0.47, 0.5, "#fff"), paint(new THREE.SphereGeometry(0.1, 24, 10, 0, 7, 0, Math.PI / 2).scale(1, 0.5, 1).translate(0, 0.5, 0), "#fff")]), brass);
      const wheel = new THREE.Group(); group.add(wheel);
      for (let i = 0; i < p.arms; i++) put(keep("bar", barGeo()), mat, wheel).rotation.y = (-i * 2 * Math.PI) / p.arms;
      return { group, spin: (a) => { wheel.rotation.y = -a; cap.rotation.y = -a; } };
    }
    const o = super.build(p, open, look);
    if (p.kind === "bumper") for (const g of o.group.children[0].children.slice(1, 5)) if (g.children[1]) g.children[1].geometry = keep("panel", () => { const c = COLORS.bumper; return [box(-0.07, 0.34, -0.33, 0, 0.74, 0.33, c), box(-0.09, 0.36, -0.14, -0.07, 0.57, 0.14, dark(c, 0.6)), box(-0.36, 0.4, -0.03, -0.08, 0.46, 0.03, "#dfe4ec")]; });
    return o;
  }
  // the Flipper and the Seesaw, in the colors the build thread is giving them. `green` is the way it leans for yes.
  flips(p, open, look) {
    const o = super.build(p, open, look), t = o.group.children[0], c = PAINT[p.kind];
    t.children[0].geometry = this.today ? keep("tray" + p.kind + open, () => [box(-G, 0, -G, G, LOW, G, c), ...[-1, 1].map((k) => box(-G, LOW, Math.min(k * 0.33, k * G), G, 0.5, Math.max(k * 0.33, k * G), dark(c, 0.86))), ...[0, 2].filter((i) => !open[i]).map((i) => { const k = i ? -1 : 1; return box(Math.min(k * 0.33, k * G), LOW, -0.33, Math.max(k * 0.33, k * G), 0.5, 0.33, dark(c, 0.86)); })]) : keep("rails" + p.kind + open, () => rails(open, c));
    if (p.kind === "lever") {
      const yes = (p.green ?? p.dir) === p.dir;   // its underside shows while it leans the way it was built
      t.children[1].children[0].geometry = keep("flap" + yes, () => flap(yes ? PAINT.off : PAINT.on, yes ? PAINT.on : PAINT.off));
      t.children[3].visible = false;
    } else t.children[1].children.slice(0, 2).forEach((a, i) => { a.children[0].geometry = keep("arm" + i, () => [box(0, -0.025, -0.29, 0.46, 0.01, 0.29, i ? PAINT.off : PAINT.on)]); });
    return o;
  }
  // the real machine's marbles take corners a little differently, so they're put onto the groove
  marble(id, at, size, live) {
    const c = at.map(Math.floor), p = !this.today && this.design.at(...c), gs = p && this.lines(p);
    if (gs && gs.some((g) => g.mid)) { const q = onto(gs, at[0] - c[0] - 0.5, at[2] - c[2] - 0.5); at = [c[0] + 0.5 + q.x, at[1], c[2] + 0.5 + q.z]; }
    super.marble(id, at, size, live);
  }
  // marbles from the mock's own physics: [{ id, at, dim }]
  place(list) {
    const live = new Set();
    for (const { id, at, dim = 0 } of list) {
      live.add(id); let m = this.own.get(id);
      if (!m) { m = new THREE.Mesh(marbleGeo, glass(id)); m.castShadow = true; m.position.set(...at); m.rotation.set(id * 1.7, id * 2.3, 0.6); this.scene.add(m); this.own.set(id, m); }
      const r = new THREE.Vector3(at[2] - m.position.z, 0, m.position.x - at[0]), far = r.length();
      if (far > 1e-6) m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(r.divideScalar(far), far / R));
      m.position.set(...at);
      if (dim && !m.userData.own) { m.material = m.material.clone(); m.userData.own = true; }
      if (m.userData.own) { m.material.color.setScalar(1 - dim); m.material.envMapIntensity = 1.15 * (1 - dim); m.material.clearcoat = 1 - dim; m.material.specularIntensity = 1 - dim; }
    }
    for (const [id, m] of this.own) if (!live.has(id)) { this.scene.remove(m); this.own.delete(id); }
  }
}
// a dish's surface faces the middle of the ball it's part of
function inward(g) { const p = g.attributes.position, n = g.attributes.normal, y = LOW - DIP + ROUND, i = []; for (let k = 0; k < p.count; k++) n.setXYZ(k, -p.getX(k) / ROUND, (y - p.getY(k)) / ROUND, -p.getZ(k) / ROUND); const q = g.index.array; const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let k = 0; k < q.length; k += 3) { a.fromBufferAttribute(p, q[k]); b.fromBufferAttribute(p, q[k + 1]); c.fromBufferAttribute(p, q[k + 2]); v.crossVectors(b.clone().sub(a), c.clone().sub(a)); i.push(q[k], ...(v.y < 0 ? [q[k + 2], q[k + 1]] : [q[k + 1], q[k + 2]])); } g.setIndex(i); const shade = new Float32Array(p.count * 3); for (let k = 0; k < p.count; k++) shade.fill(0.16 + 0.84 * (Math.hypot(p.getX(k), p.getZ(k)) / BOWL) ** 2.2, k * 3, k * 3 + 3); g.setAttribute("color", new THREE.BufferAttribute(shade, 3)); return g; }
const dish = brass.clone(); Object.assign(dish, { vertexColors: true, roughness: 0.55, metalness: 0.6, envMapIntensity: 0.8 });
