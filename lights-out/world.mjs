// Turns the level map into one low-poly mesh. Every corner carries its distance to the face's edges,
// so the shader can draw crisp outlines without any line geometry.
import * as THREE from 'three';
import { TOP, UP } from './rules.mjs';

const C = { floor: 0x7d6f8e, hall: 0x8a7a94, wall: 0xe8c9a0, wallTop: 0xf6e3c0, band: 0x2f7f86, outer: 0xf0d9b4, trim: 0x24565f, beam: 0x3a4a63, crate: 0xe08a3c, plank: 0xf2ad5e, box: 0x2f9a8c, boxTrim: 0x57c2ae, room: 0x5d6c8c, stair: 0x9aa7c0, stand: 0xf7efe0, barrel: 0xc8473d, hoop: 0xf0c25a };
const rand = (x, z, k = 0) => { const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

export function buildWorld(level) {
  const pos = [], nor = [], col = [], edge = [], kind = [], color = new THREE.Color(), v3 = p => new THREE.Vector3(...p);
  let box = null;                                         // the whole prop a block belongs to, so only the prop's own edges get outlined
  let turn = null;                                        // [cos, sin, x, z] while placing a rotated prop
  const place = p => turn ? [turn[2] + p[0] * turn[0] + p[2] * turn[1], p[1], turn[3] - p[0] * turn[1] + p[2] * turn[0]] : p;
  // points go around a face, 3 or 4 of them. lines says which sides of it get an outline. vary tints each triangle a little.
  const face = (pts, hex, lines = [1, 1, 1, 1], isFloor = 0, vary = 0, own = null) => {
    const [a, b, c, d] = pts.map(place), four = !!d, last = d || c, A = v3(a), n = v3(b).sub(A).cross(v3(last).sub(A)).normalize();
    const u = v3(b).distanceTo(A), v = v3(last).distanceTo(A), far = lines.map(l => l ? 0 : 50);
    const e = own ?? (four ? [[0, u, v, 0], [0, 0, v, u], [v, 0, 0, u], [v, u, 0, 0]].map(q => q.map((x, i) => x + far[i])) : [[9, 9, 9, 9], [9, 9, 9, 9], [9, 9, 9, 9]]);
    (four ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]).forEach((t, k) => {
      color.setHex(hex).multiplyScalar(1 + vary * (rand(a[0] + k * 3, a[2], a[1]) - .5));
      for (const i of t) { pos.push(...[a, b, c, d][i]); nor.push(n.x, n.y, n.z); col.push(color.r, color.g, color.b); edge.push(...e[i]); kind.push(isFloor); }
    });
  };
  // a box with its edges cut off, which is what makes it look carved and not like a cardboard cube
  const block = (x0, y0, z0, x1, y1, z1, hex, cut = .05, bottom = false) => {
    const q = cut, X = [x0, x1], Y = [y0, y1], Z = [z0, z1], at = (sx, sy, sz, ax) => [X[sx] + (ax === 0 ? 0 : sx ? -q : q), Y[sy] + (ax === 1 ? 0 : sy ? -q : q), Z[sz] + (ax === 2 ? 0 : sz ? -q : q)];
    const put = (pts, h = hex) => { const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], n = v3(pts[1]).sub(v3(pts[0])).cross(v3(pts.at(-1)).sub(v3(pts[0]))); if (n.dot(v3(pts[0]).sub(v3(c))) < 0) pts.reverse();
      const b = box ?? [x0, y0, z0, x1, y1, z1], size = n.toArray().map(Math.abs), flat = size.indexOf(Math.max(...size)), [i, j] = [0, 1, 2].filter(a => a !== flat);
      face(pts, h, [0, 0, 0, 0], 0, .1, pts.map(p => [p[i] - b[i], b[i + 3] - p[i], p[j] - b[j], b[j + 3] - p[j]])); };
    for (const s of [0, 1]) { put([at(s, 0, 0, 0), at(s, 1, 0, 0), at(s, 1, 1, 0), at(s, 0, 1, 0)]); if (s || bottom) put([at(0, s, 0, 1), at(1, s, 0, 1), at(1, s, 1, 1), at(0, s, 1, 1)]); put([at(0, 0, s, 2), at(1, 0, s, 2), at(1, 1, s, 2), at(0, 1, s, 2)]); }
    if (!cut) return;
    for (const i of [0, 1]) for (const j of [0, 1]) {
      put([at(0, i, j, 1), at(1, i, j, 1), at(1, i, j, 2), at(0, i, j, 2)]); put([at(i, 0, j, 0), at(i, 1, j, 0), at(i, 1, j, 2), at(i, 0, j, 2)]); put([at(i, j, 0, 0), at(i, j, 1, 0), at(i, j, 1, 1), at(i, j, 0, 1)]);
      for (const k of [0, 1]) put([at(i, j, k, 0), at(i, j, k, 1), at(i, j, k, 2)]);
    }
  };
  const crate = (x, z, y, h, hex, trim, k) => {
    const a = (rand(x, z, k) - .5) * .1, w = .47; turn = [Math.cos(a), Math.sin(a), x + .5, z + .5]; box = [-w, y, -w, w, y + h, w];
    block(-w + .05, y, -w + .05, w - .05, y + h - .04, w - .05, hex, .01);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(Math.min(sx * w, sx * (w - .15)), y, Math.min(sz * w, sz * (w - .15)), Math.max(sx * w, sx * (w - .15)), y + h, Math.max(sz * w, sz * (w - .15)), trim, .03);
    for (const yy of [y, y + h - .15]) for (const s of [-1, 1]) { const o = [Math.min(s * w, s * (w - .13)) + s * -.012, Math.max(s * w, s * (w - .13)) + s * -.012]; block(-w + .14, yy + .01, o[0], w - .14, yy + .14, o[1], trim, .02); block(o[0], yy + .01, -w + .14, o[1], yy + .14, w - .14, trim, .02); }
    turn = box = null;
  };
  const barrel = (x, z) => {
    turn = [1, 0, x + .5, z + .5]; const n = 8, rings = [[.4, 0], [.48, .3], [.49, .6], [.47, .85], [.4, 1.15]], p = (i, [r, y]) => [Math.cos(i / n * 6.2832) * r, y, Math.sin(i / n * 6.2832) * r];
    for (let i = 0; i < n; i++) { rings.slice(1).forEach((t, k) => face([p(i + 1, rings[k]), p(i, rings[k]), p(i, t), p(i + 1, t)], C.barrel, [0, 0, 0, 0], 2, .16, [[9, 9, rings[k][1], 1.15 - rings[k][1]], [9, 9, rings[k][1], 1.15 - rings[k][1]], [9, 9, t[1], 1.15 - t[1]], [9, 9, t[1], 1.15 - t[1]]])); for (const y of [.24, .8]) face([p(i + 1, [.505, y]), p(i, [.505, y]), p(i, [.505, y + .1]), p(i + 1, [.505, y + .1])], C.hoop, [0, 0, 0, 0], 2); face([p(i + 1, rings[4]), p(i, rings[4]), [0, 1.11, 0]], C.hoop); }
    turn = null;
  };
  const loose = 'oTbK/';                                  // squares with a prop standing on the plain floor
  const top = (x, z) => loose.includes(level.char(x, z) || ' ') ? 0 : level.at(x, z);
  for (let z = 0; z < level.d; z++) for (let x = 0; x < level.w; x++) {
    const c = level.char(x, z), h = top(x, z), wall = c === '#', hex = wall ? C.wallTop : h ? C.room : z > 19 ? C.floor : C.hall;
    const differs = (dx, dz) => h > 0 && top(x + dx, z + dz) !== h ? 1 : 0;
    face([[x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z], [x, h, z]], hex, [differs(0, 1), differs(1, 0), differs(0, -1), differs(-1, 0)], wall ? 0 : 1, .13);
    for (const [dx, dz, a, b] of [[0, 1, [x, z + 1], [x + 1, z + 1]], [0, -1, [x + 1, z], [x, z]], [1, 0, [x + 1, z + 1], [x + 1, z]], [-1, 0, [x, z], [x, z + 1]]]) {
      const n = top(x + dx, z + dz);
      const strip = (p, q, y0, y1, hex, lines) => face([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], hex, lines, 0, .07);
      if (n < h) { strip(a, b, n, n + .9, C.band, [1, 0, 0, 0]); strip(a, b, n + .9, h, wall ? C.wall : C.outer, [0, 0, 1, 0]); }
      else if (n === TOP) { const y = h + 1.1; strip(b, a, h, y, C.band, [1, 0, 0, 0]); strip(b, a, y, TOP, C.outer, [0, 0, 1, 0]); }
    }
    if (c === 'o') crate(x, z, 0, 1.15, C.crate, C.plank, 0);
    if (c === 'T') { crate(x, z, 0, .97, C.box, C.boxTrim, 0); crate(x, z, .97, .93, C.box, C.boxTrim, 5); }
    if (c === 'b') barrel(x, z);
    if (c === 'K') { block(x + .12, 0, z + .12, x + .88, .16, z + .88, C.trim, .04); block(x + .24, .16, z + .24, x + .76, .9, z + .76, C.stand, .07); block(x + .16, .88, z + .16, x + .84, 1, z + .84, C.stand, .03); }
  }
  // columns, a skirting rail and roof beams give the walls some depth
  const { w, d } = level;
  for (let z = 6; z < d; z += 4.5) for (const x of [0, w]) { const s = x ? -1 : 1; block(Math.min(x, x + s * .3), 0, z - .28, Math.max(x, x + s * .3), TOP, z + .28, C.trim, .07); }
  for (let z = 6; z < d; z += 4.5) { block(0, TOP - .55, z - .16, w, TOP - .2, z + .16, C.beam, .05, true); }
  for (const x of [5, 10, 15]) block(x - .28, 0, d - .3, x + .28, TOP, d, C.trim, .07);
  for (const x of [8.86, 10]) block(x, 0, 18.9, x + .14, 2.36, 20.1, C.trim, .04);
  if (level.stairs) {
    const { z0, z1 } = level.stairs, xs = [...level.map[z0]].flatMap((c, x) => c === '/' ? [x] : []), x0 = xs[0], x1 = xs.at(-1) + 1, n = 10;
    for (let i = 0; i < n; i++) block(x0, 0, z0 + (z1 - z0) * i / n, x1, UP * (1 - (i + .5) / n), z0 + (z1 - z0) * (i + 1) / n + .03, C.stair, .035);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['edge', edge, 4], ['ground', kind, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  return g;
}

// A chunky low-poly guard: big boots and hands, a flared coat, a peaked cap.
const shade = (geo, hex) => { geo = geo.index ? geo.toNonIndexed() : geo; geo.computeVertexNormals(); const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = 1 + (rand(Math.floor(i / 3), n) - .5) * .12; a.set([c.r * k, c.g * k, c.b * k], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  // corners pushed straight out, so a ghost's outline has no gaps
  const p = geo.attributes.position, N = geo.attributes.normal, sum = new Map(), id = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join();
  for (let i = 0; i < n; i++) { const s = sum.get(id(i)) || new THREE.Vector3(); s.x += N.getX(i); s.y += N.getY(i); s.z += N.getZ(i); sum.set(id(i), s); }
  const out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const s = sum.get(id(i)).clone().normalize(); out.set([s.x, s.y, s.z], i * 3); }
  geo.setAttribute('away', new THREE.BufferAttribute(out, 3)); return geo; };
const part = (geo, hex, x = 0, y = 0, z = 0) => shade(geo.translate(x, y, z), hex);
const cyl = (r0, r1, h, n = 6, squash = 1) => new THREE.CylinderGeometry(r0, r1, h, n, 1).rotateY(Math.PI / n).scale(1, 1, squash);
const COAT = 0x34549c, DARK = 0x1b2440, SKIN = 0xf0b088, RED = 0xd9483b, GOLD = 0xf2c14e;
// Limbs hang from the joint at 0. Knees bend back and elbows bend forward, never the other way.
const HIP = .69, THIGH = .3, SHIN = .23, UPPER = .27;
const thigh = [part(cyl(.13, .11, .34, 5), DARK, 0, -.15)], shin = [part(cyl(.115, .1, .28, 5), DARK, 0, -.13)], boot = [part(new THREE.BoxGeometry(.21, .18, .36), 0x3a2a26, 0, -.07, -.05)];
const upperArm = [part(cyl(.13, .11, .3, 5), COAT, 0, -.13)];
const foreArm = [part(cyl(.11, .1, .22, 5), COAT, 0, -.09), part(cyl(.115, .115, .07, 5), GOLD, 0, -.2), part(new THREE.BoxGeometry(.13, .14, .15), SKIN, 0, -.29), part(new THREE.BoxGeometry(.05, .08, .06), SKIN, -.07, -.27, -.05)];
const trunk = [
  part(cyl(.36, .25, .5, 7, .74), COAT, 0, 1.18), part(cyl(.26, .37, .38, 7, .78), COAT, 0, .77), part(cyl(.275, .275, .09, 7, .8), DARK, 0, .95), part(new THREE.BoxGeometry(.1, .1, .05), GOLD, 0, .95, -.22),
  part(cyl(.13, .2, .12, 6), RED, 0, 1.45), part(new THREE.DodecahedronGeometry(.19, 0).scale(.95, 1.05, 1), SKIN, 0, 1.6), part(new THREE.ConeGeometry(.045, .1, 4).rotateX(-Math.PI / 2), SKIN, 0, 1.59, -.21),
  part(cyl(.27, .19, .14, 7), COAT, 0, 1.79), part(cyl(.195, .195, .07, 7), RED, 0, 1.71), part(new THREE.BoxGeometry(.3, .03, .17).rotateX(.22), DARK, 0, 1.68, -.23),
];
const torch = [part(cyl(.05, .045, .34, 6), DARK, 0, -.36), part(cyl(.05, .085, .1, 6), GOLD, 0, -.55), part(cyl(.07, .07, .02, 6), 0xfff3cf, 0, -.605)];
const pistol = [part(new THREE.BoxGeometry(.05, .3, .07), 0x59657a, 0, -.44, -.03), part(new THREE.BoxGeometry(.045, .07, .16), 0x2b2f3a, 0, -.33, .03)];
const HELD = .7;                                          // how far forward the flashlight arm reaches

export class Guard extends THREE.Group {
  constructor(mats, shadow = false) {
    super();
    const add = (geos, to) => { const h = new THREE.Group(); for (const g of geos) for (const mat of mats) { const m = new THREE.Mesh(g, mat); m.castShadow = shadow; h.add(m); } to.add(h); return h; };
    this.all = new THREE.Group(); this.add(this.all); add(trunk, this.all);
    const limb = (top, end, x, y, at) => { const a = add(top, this.all), b = add(end, a); a.position.set(x, y, 0); b.position.y = -at; return [a, b]; };
    this.legs = [-.14, .14].map(x => limb(thigh, shin, x, HIP, THIGH)); this.boots = this.legs.map(([, knee]) => { const b = add(boot, knee); b.position.y = -SHIN; return b; }); this.arms = [-.4, .4].map(x => limb(upperArm, foreArm, x, 1.36, UPPER));
    this.torch = add(torch, this.arms[1][1]); add(pistol, this.arms[0][1]);
  }
  // A step lands each time steps passes a whole number, which is when the legs are furthest apart.
  // room is 1, or less when there's a wall close ahead and the flashlight has to be pulled in.
  pose(q, floor, room = 1) {
    const turn = q.steps * Math.PI, gait = q.down ? 0 : q.gait ?? 0, s = Math.cos(turn) * gait, lift = Math.sin(turn) * gait, holds = q.light && !q.down; let low = 0;
    this.legs.forEach(([hip, knee], i) => {
      const side = i ? -1 : 1, h = side * s * .52 + Math.max(0, -side * lift) * .3, k = -.06 - Math.max(0, -side * lift) * .95; hip.rotation.x = h; knee.rotation.x = k;
      // The boot stays flat, but for a toe that tips up as it lands and a heel that lifts as it leaves.
      const tip = .25 * Math.max(0, side * s) ** 3 - .35 * Math.max(0, -side * s) ** 3; this.boots[i].rotation.x = tip - h - k;
      // the lowest corner of the boot
      for (const z of [-.23, .13]) low = Math.min(low, -THIGH * Math.cos(h) - SHIN * Math.cos(h + k) - .16 * Math.cos(tip) - z * Math.sin(tip));
    });
    this.arms.forEach(([shoulder, elbow], i) => {
      const side = i ? 1 : -1, grip = holds && i, reach = grip ? HELD * room - .5 * (1 - room) : side * s * .5;
      shoulder.rotation.set(reach, 0, grip ? 0 : side * .13); elbow.rotation.x = grip ? Math.PI / 2 - reach : .28 + Math.max(0, side * s) * .4;
      // the gun comes up in the other hand
      const up = i || q.down || !q.aim ? 0 : q.fired ? 1 : Math.min(1, q.aim * 5); if (up) { shoulder.rotation.x += (1.45 - reach) * up; shoulder.rotation.z *= 1 - up; elbow.rotation.x += (.12 - elbow.rotation.x) * up; }
    });
    this.position.set(q.x, floor + (q.down ? .28 : -low - HIP), q.z); this.rotation.set(0, q.yaw, 0); this.all.rotation.x = q.down ? Math.PI / 2 : 0;
    this.torch.visible = !!holds;
  }
}
