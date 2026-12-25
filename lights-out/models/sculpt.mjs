// Builds one solid low-poly figure out of rings of points, and bends it with bones.
// Bending happens here and not on the graphics card, so any material works on it, the sound ghost's included,
// and every facet keeps a true flat normal in every pose.
import * as THREE from 'three';

const noise = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class Sculpt {
  constructor() { this.at = []; this.bones = []; this.tris = []; this.tag = ''; }
  // on: the bone or bones that move this point, { bone: share }
  point(p, on) { this.at.push(p); this.bones.push(on); return this.at.length - 1; }
  // A closed shape: rings of the same number of points, joined up in order. color(ring, side) gives each band's color.
  // ends: 'cap' closes both ends, 'loop' joins the last ring back to the first (for collars, hoods and anything with an inside).
  loft(rings, color, ends = 'cap') {
    const on = (r, p) => typeof r.on === 'function' ? r.on(p) : r.on;
    const ids = rings.map(r => r.pts.map(p => this.point(p, on(r, p)))), n = ids[0].length, quads = [], tris = [], hue = typeof color === 'function' ? color : () => color;
    const last = ends === 'loop' ? ids.length : ids.length - 1;
    for (let i = 0; i < last; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, a = ids[i], b = ids[(i + 1) % ids.length]; quads.push([a[j], a[k], b[k], b[j], hue(i, j)]); }
    if (ends === 'cap') for (const [e, r] of [[0, ids[0]], [1, ids.at(-1)]]) {
      const ring = rings.at(-e), mid = ring.tip ?? r.reduce((s, i) => s.map((v, x) => v + this.at[i][x] / n), [0, 0, 0]), c = this.point(mid, on(ring, mid));
      for (let j = 0; j < n; j++) { const t = [r[j], r[(j + 1) % n], c]; tris.push([...(e ? t : t.reverse()), hue(e ? ids.length - 2 : 0, j)]); }
    }
    this.solid(quads, tris);
  }
  // Turns the faces of a closed shape outward, and splits each four-sided face along its ridge.
  solid(quads, tris = []) {
    const P = i => this.at[i], vol = (a, b, c) => dot(P(a), cross(P(b), P(c)));
    let v = 0; for (const [a, b, c, d] of quads) v += vol(a, b, c) + vol(a, c, d); for (const [a, b, c] of tris) v += vol(a, b, c);
    if (v < 0) { quads = quads.map(([a, b, c, d, h]) => [d, c, b, a, h]); tris = tris.map(([a, b, c, h]) => [c, b, a, h]); }
    for (const [a, b, c, d, h] of quads) {
      const out = dot(cross(sub(P(b), P(a)), sub(P(c), P(a))), sub(P(d), P(a))) <= 0;
      for (const t of out ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) this.face(t, h);
    }
    for (const [a, b, c, h] of tris) this.face([a, b, c], h);
  }
  face(t, hex) { const [a, b, c] = t.map(i => this.at[i]), n = cross(sub(b, a), sub(c, a)); if (dot(n, n) > 1e-12) this.tris.push({ t, hex, tag: this.tag }); }
  // a small solid from its corners and faces, each face listed around its edge
  chunk(pts, faces, hex, on) { const ids = pts.map(p => this.point(p, on)), q = [], t = []; faces.forEach((f, i) => { const h = Array.isArray(hex) ? hex[i] : hex; (f.length === 4 ? q : t).push([...f.map(j => ids[j]), h]); }); this.solid(q, t); }
  // a wedge-cut box: half sizes at the front (-z) and at the back
  slab([x, y, z], [w0, h0], [w1, h1], long, hex, on, turn) {
    const pts = []; for (const [w, h, e] of [[w0, h0, -1], [w1, h1, 1]]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push(new THREE.Vector3(a * w, b * h, e * long));
    if (turn) pts.forEach(p => p.applyEuler(new THREE.Euler(...turn))); this.chunk(pts.map(p => [p.x + x, p.y + y, p.z + z]), [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], hex, on);
  }
}
// Half an outline from the front middle, around the right side, to the back middle, mirrored into a whole ring. A third number moves a point up.
export const half = (y, pts, on, k = [1, 1], z0 = 0) => { const r = pts.map(([x, z, up = 0]) => [x * k[0], y + up, z * k[1] + z0]); return { on, pts: [...r, ...r.slice(1, -1).reverse().map(([x, y, z]) => [-x, y, z])] }; };
// a ring around a limb: half width, depth in front, depth behind
export const round = ([x, y, z], [w, f, b = f], on, n = 6, turn = .5, tilt = 0) => ({ on, pts: Array.from({ length: n }, (_, i) => { const a = (i + turn) / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), dx = c * w, dz = s * (s < 0 ? f : b); return [x + dx, y + dx * tilt, z + dz]; }) });

// The figure's shape, ready to be posed any number of times. tree: { bone: [parent, x, y, z] }, joints given where they are at rest.
export class Figure {
  constructor(sculpt, tree) {
    this.names = Object.keys(tree); this.tree = tree; this.rest = this.names.map(b => tree[b].slice(1));
    const id = Object.fromEntries(this.names.map((b, i) => [b, i])), n = sculpt.at.length; this.n = n; this.tris = sculpt.tris;
    this.at = new Float32Array(sculpt.at.flat()); this.bone = new Uint8Array(n * 5); this.share = new Float32Array(n * 5);
    sculpt.bones.forEach((on, i) => { const e = Object.entries(on).filter(([, w]) => w > 0), sum = e.reduce((s, [, w]) => s + w, 0); e.forEach(([b, w], k) => { if (!(b in id)) throw new Error('no bone ' + b); this.bone[i * 5 + k] = id[b]; this.share[i * 5 + k] = w / sum; }); });
    this.index = new Uint16Array(sculpt.tris.flatMap(f => f.t)); this.tags = [...new Set(sculpt.tris.map(f => f.tag))]; this.tag = sculpt.tris.map(f => this.tags.indexOf(f.tag));
    const c = new THREE.Color(); this.color = new Float32Array(sculpt.tris.length * 9);
    sculpt.tris.forEach((f, i) => { const [A, B, C] = f.t.map(j => sculpt.at[j]), n = cross(sub(B, A), sub(C, A)), l = Math.hypot(...n);
      // painted light: planes facing up and to one side are lighter, so neighbors part clearly even in flat light
      c.setHex(f.hex).multiplyScalar(1 + (sculpt.paint ?? .3) * dot(n, [-.45, .75, -.48]) / l + (noise(i, 3) - .5) * .08); for (let k = 0; k < 3; k++) this.color.set([c.r, c.g, c.b], i * 9 + k * 3); });
  }
}
// One figure in the scene. Turn the joints in this.b, then call bend().
export class Body extends THREE.Group {
  constructor(figure, mats, shadow = false) {
    super(); this.fig = figure; this.b = {}; this.rig = new THREE.Object3D();
    for (const n of figure.names) { const [p, ...at] = figure.tree[n], o = this.b[n] = new THREE.Object3D(), up = p ? figure.tree[p].slice(1) : [0, 0, 0]; o.position.set(...sub(at, up)); o.home = o.position.clone(); (p ? this.b[p] : this.rig).add(o); }
    const g = this.geo = new THREE.BufferGeometry(), size = figure.index.length * 3, live = () => { const a = new THREE.BufferAttribute(new Float32Array(size), 3); a.usage = THREE.DynamicDrawUsage; return a; };
    g.setAttribute('position', live()); g.setAttribute('normal', live()); g.setAttribute('away', live()); g.setAttribute('color', new THREE.BufferAttribute(figure.color, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 2);
    for (const m of mats) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = shadow; this.add(o); }
    this.moved = new Float32Array(figure.n * 3); this.sum = new Float32Array(figure.n * 3); this.hide = new Set();
  }
  bend() {
    const F = this.fig, { at, bone, share, index, n } = F, out = this.moved, sum = this.sum.fill(0); this.rig.updateMatrixWorld(true);
    const M = F.names.map((b, i) => { const m = this.b[b].matrixWorld.elements, [x, y, z] = F.rest[i]; return [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10], m[12] - m[0] * x - m[4] * y - m[8] * z, m[13] - m[1] * x - m[5] * y - m[9] * z, m[14] - m[2] * x - m[6] * y - m[10] * z]; });
    for (let i = 0; i < n; i++) { const x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2]; let X = 0, Y = 0, Z = 0;
      for (let k = i * 5; k < i * 5 + 5; k++) { const w = share[k]; if (!w) break; const m = M[bone[k]]; X += w * (m[0] * x + m[3] * y + m[6] * z + m[9]); Y += w * (m[1] * x + m[4] * y + m[7] * z + m[10]); Z += w * (m[2] * x + m[5] * y + m[8] * z + m[11]); }
      out[i * 3] = X; out[i * 3 + 1] = Y; out[i * 3 + 2] = Z; }
    const P = this.geo.attributes.position, N = this.geo.attributes.normal, A = this.geo.attributes.away, p = P.array, q = N.array, w = A.array, off = F.tags.map(t => this.hide.has(t));
    for (let f = 0; f < index.length / 3; f++) {
      if (off[F.tag[f]]) { p.fill(0, f * 9, f * 9 + 9); continue; }
      const a = index[f * 3] * 3, b = index[f * 3 + 1] * 3, c = index[f * 3 + 2] * 3, ux = out[b] - out[a], uy = out[b + 1] - out[a + 1], uz = out[b + 2] - out[a + 2], vx = out[c] - out[a], vy = out[c + 1] - out[a + 1], vz = out[c + 2] - out[a + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      [a, b, c].forEach((i, k) => { const o = f * 9 + k * 3; p[o] = out[i]; p[o + 1] = out[i + 1]; p[o + 2] = out[i + 2]; q[o] = x; q[o + 1] = y; q[o + 2] = z; sum[i] += x; sum[i + 1] += y; sum[i + 2] += z; });
    }
    // corners pushed straight out, so a ghost's outline has no gaps
    for (let i = 0; i < index.length; i++) { const s = index[i] * 3, l = Math.hypot(sum[s], sum[s + 1], sum[s + 2]) || 1; w[i * 3] = sum[s] / l; w[i * 3 + 1] = sum[s + 1] / l; w[i * 3 + 2] = sum[s + 2] / l; }
    P.needsUpdate = N.needsUpdate = A.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); }
}
// A sculpt that never moves, as plain arrays for one mesh. edge holds how far each corner is from the outlined sides of
// its face: real corners of the shape get an outline, soft folds and anything tagged 'quiet' don't. A sculpt with a box
// is outlined along that box only, so a crate made of thirty boards still reads as one crate.
export function facets(S, { box = S.box, bend = .8, tint = .08 } = {}) {
  const key = (a, b) => a < b ? a + '_' + b : b + '_' + a, sides = new Map(), c = new THREE.Color(), out = { pos: [], nor: [], col: [], edge: [] };
  const N = S.tris.map(({ t }) => { const [a, b, c] = t.map(i => S.at[i]), n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n); return n.map(v => v / l); });
  S.tris.forEach(({ t }, f) => t.forEach((a, i) => { const k = key(a, t[(i + 1) % 3]); sides.has(k) ? sides.get(k).push(f) : sides.set(k, [f]); }));
  S.tris.forEach(({ t, hex, tag }, f) => {
    const p = t.map(i => S.at[i]), n = N[f], away = p.map(() => [50, 50, 50, 50]);
    if (box) { const size = n.map(Math.abs), flat = size.indexOf(Math.max(...size)), [i, j] = [0, 1, 2].filter(a => a !== flat); p.forEach((q, k) => { away[k] = [q[i] - box[i], box[i + 3] - q[i], q[j] - box[j], box[j + 3] - q[j]].map(v => Math.max(0, v)); }); }
    else if (tag !== 'quiet') t.forEach((a, i) => { const j = (i + 1) % 3, k = (i + 2) % 3, both = sides.get(key(a, t[j])); if (both.length === 2 && dot(N[both[0]], N[both[1]]) > bend) return; const s = sub(p[j], p[i]), h = Math.hypot(...cross(s, sub(p[k], p[i]))) / Math.hypot(...s); away[i][i] = away[j][i] = 0; away[k][i] = h; });
    c.setHex(hex).multiplyScalar(1 + (S.paint ?? .2) * dot(n, [-.45, .75, -.48]) + (noise(p[0][0] * 3 + f, p[0][2]) - .5) * tint);
    p.forEach((q, i) => { out.pos.push(...q); out.nor.push(...n); out.col.push(c.r, c.g, c.b); out.edge.push(...away[i]); });
  });
  return out;
}
