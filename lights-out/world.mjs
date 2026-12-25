// Turns the level map into one low-poly mesh. Every corner carries its distance to the outlined sides of its face,
// so the shader can draw outlines without any line geometry. The things standing in the room are in models/props.mjs.
import * as THREE from 'three';
import { TOP, UP } from './rules.mjs';
import { Sculpt, facets } from './models/sculpt.mjs';
import { rand, crate, barrel, stand, column, beam, door, cabinet, lamp, post, bar, windows, gate, pipes, shelf } from './models/props.mjs';

const C = { floor: 0x8a7496, hall: 0x93809c, wall: 0xe3bd8e, coping: 0xf6e3c0, band: 0x2f7f86, bandTop: 0x56b0ac, base: 0x1f4d57, outer: 0xeccb9c, trim: 0x2a626c, foot: 0x6f7f92, beam: 0x4a5b78, room: 0x5f7093, stair: 0x9aa7c0, stairTop: 0xb7c3d8, rail: 0x3a4d5c };

export function buildWorld(level) {
  const pos = [], nor = [], col = [], edge = [], kind = [], color = new THREE.Color(), v3 = p => new THREE.Vector3(...p), { w, d } = level;
  // points go around a face. lines says which sides of it get an outline.
  const face = (pts, hex, lines = [0, 0, 0, 0], isFloor = 0, vary = .08, seed = 0) => {
    const [a, b, c, e] = pts, A = v3(a), n = v3(b).sub(A).cross(v3(c).sub(A)).normalize();
    for (const [k, t] of (e ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]).entries()) {
      const m = v3(pts[t[1]]).sub(v3(pts[t[0]])).cross(v3(pts[t[2]]).sub(v3(pts[t[0]]))).normalize(); if (!isFloor && m.lengthSq()) n.copy(m);
      color.setHex(hex).multiplyScalar(1 + vary * (rand(a[0] + k * 3, a[2], a[1] + seed) - .5) * 2);
      for (const i of t) { pos.push(...pts[i]); nor.push(n.x, n.y, n.z); col.push(color.r, color.g, color.b); kind.push(isFloor);
        const far = lines.map((l, s) => { if (!l) return 50; const p = v3(pts[s]), q = v3(pts[(s + 1) % pts.length]).sub(p), r = v3(pts[i]).sub(p); return r.cross(q).length() / q.length(); }); edge.push(...[...far, 50, 50, 50, 50].slice(0, 4)); }
    }
  };
  // stands a sculpted thing in the room. A round one points its corners outward, which is what its glowing sides go by.
  const put = (build, x, y, z, { turn = 0, k = 0, mirror = 1, bend, round } = {}) => {
    const S = new Sculpt(); build(S); const f = facets(S, { bend }), c = Math.cos(turn), s = Math.sin(turn), at = (a, i) => [(a[i] * c + a[i + 2] * s) * mirror, a[i + 1], -a[i] * s + a[i + 2] * c];
    for (let t = 0; t < f.pos.length; t += 9) for (const j of mirror < 0 ? [0, 2, 1] : [0, 1, 2]) { const i = t + j * 3, p = at(f.pos, i), n = at(f.nor, i); pos.push(p[0] + x, p[1] + y, p[2] + z); nor.push(...round && Math.abs(n[1]) < .7 ? [p[0], 0, p[2]].map(q => q / (Math.hypot(p[0], p[2]) || 1)) : n); col.push(f.col[i], f.col[i + 1], f.col[i + 2]); edge.push(...f.edge.slice(i / 3 * 4, i / 3 * 4 + 4)); kind.push(k); }
  };
  const loose = 'oTbK/';                                  // squares with a prop, or the stairs, standing on the plain floor
  const top = (x, z) => loose.includes(level.char(x, z) || ' ') ? 0 : level.at(x, z);
  const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();
  // Walls are flat: a dado at the bottom, then wide boards, each a slightly different color from one column to the next.
  const bay = (a, b) => { const side = Math.abs(a[0] - b[0]) < .01, m = side ? (a[1] + b[1]) / 2 : (a[0] + b[0]) / 2; return side ? Math.floor((m - 6) / 4.5) + (a[0] > 10 ? 40 : 0) : Math.floor(m / 5) + Math.round(a[1]) * 7 + 90; };
  const wall = (p, q, out, y0, y1, hex) => {
    const at = (a, y, o) => [a[0] + out[0] * o, y, a[1] + out[1] * o], b = bay(p, q);
    const strip = (ya, oa, yb, ob, h, lines, vary) => face([at(p, ya, oa[0]), at(q, ya, oa[1]), at(q, yb, ob[0 + 1]), at(p, yb, ob[0])], h, lines, 0, vary, ya);
    strip(y0, [.07, .07], y0 + .14, [.07, .07], C.base, [1, 0, 0, 0], .05); strip(y0 + .14, [.07, .07], y0 + .17, [.045, .045], C.bandTop, undefined, .05); strip(y0 + .17, [.045, .045], y0 + .88, [.045, .045], C.band, undefined, .13); strip(y0 + .88, [.045, .045], y0 + .9, [.08, .08], C.base); strip(y0 + .9, [.08, .08], y0 + .97, [.08, .08], C.bandTop, undefined, .05); strip(y0 + .97, [.08, .08], y0 + 1, [0, 0], C.bandTop);
    const rows = [y0 + 1, ...[2.25, 3.5, 4.75].filter(y => y > y0 + 1.5 && y < y1 - .5), y1];
    rows.slice(1).forEach((y, i) => { const a = rows[i], seam = y === y1 ? 0 : .045, tint = shade(hex, .9 + .2 * rand(b, i, 5)); strip(a, [0, 0], y - seam, [0, 0], tint, [0, 0, y === y1 ? 1 : 0, 0], 0); if (seam) strip(y - seam, [0, 0], y, [0, 0], shade(hex, .66), undefined, 0); });
  };
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const c = level.char(x, z), h = top(x, z), stone = c === '#', differs = (dx, dz) => top(x + dx, z + dz) !== h ? 1 : 0, k = x * 31 + z * 17;
    // big floor slabs, five meters by three, each row shifted by half of one
    const row = Math.floor((z + (h ? 0 : 1)) / 3), slab = Math.floor((x + (row % 2) * 2.5) / 5), tile = h ? C.room : z > 19 ? C.floor : C.hall;
    if (!stone) face([[x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z], [x, h, z]], shade(tile, .8 + .38 * rand(slab, row, 9)), [differs(0, 1), differs(1, 0), differs(0, -1), differs(-1, 0)], 1, 0);
    for (const [dx, dz, a, b] of [[0, 1, [x, z + 1], [x + 1, z + 1]], [0, -1, [x + 1, z], [x, z]], [1, 0, [x + 1, z + 1], [x + 1, z]], [-1, 0, [x, z], [x, z + 1]]]) {
      const n = top(x + dx, z + dz);
      if (n < h) wall(a, b, [dx, dz], n, h, stone ? C.wall : C.outer);
      else if (n === TOP) wall(b, a, [-dx, -dz], h, TOP, C.outer);
    }
    const turn = (rand(x, z) - .5) * .12, mid = [x + .5, 0, z + .5];
    if (c === 'o') put(S => crate(S, 1.15, 0, k), ...mid, { turn });
    if (c === 'T') { put(S => crate(S, .96, 1, k), ...mid, { turn }); put(S => crate(S, .94, 1, k + 5), x + .5, .96, z + .5, { turn: turn * -1.4 }); }
    if (c === 'b') put(S => barrel(S, k), ...mid, { k: 2, bend: .7, round: true });
    if (c === 'K') put(stand, ...mid);
  }
  // the roof, in wide panels between the beams
  const cuts = [0, ...Array.from({ length: Math.ceil((d - 6) / 4.5) }, (_, i) => 6 + i * 4.5), d]; cuts.slice(1).forEach((z1, i) => { for (let x = 0; x < w; x += 5) { const z0 = cuts[i], x1 = Math.min(w, x + 5); face([[x, TOP, z0], [x1, TOP, z0], [x1, TOP, z1], [x, TOP, z1]], 0x66738c, [0, x1 < w, 0, x > 0], 0, .04); } });
  for (let z = 6; z < d; z += 4.5) { put(S => column(S, TOP, C.trim, C.foot), 0, 0, z); put(S => column(S, TOP, C.trim, C.foot), w, 0, z, { mirror: -1 }); put(S => beam(S, w, TOP, 0, C.beam), 0, 0, z); }
  for (const x of [5, 10, 15]) put(S => column(S, TOP, C.trim, C.foot), x, 0, d, { turn: Math.PI / 2 });
  // the way through the inside wall, and a coping stone along its top
  const gap = level.map.findIndex(r => r.includes('#')), hole = level.map[gap]?.indexOf('.') ?? -1;
  if (hole >= 0) { const y = level.at(hole - 1, gap); put(S => { S.paint = .25; bar(S, 0, y - .02, -.6, hole - .14, y + .1, .6, C.coping, .03); bar(S, hole + 1.14, y - .02, -.6, w, y + .1, .6, C.coping, .03); for (const x of [hole - .16, hole + .96]) post(S, x, 0, -.62, x + .2, y + .24, .62, C.trim, .035); bar(S, hole - .26, y + .22, -.66, hole + 1.26, y + .44, .66, C.trim, .04); }, 0, 0, gap + .5); }
  if (level.stairs) {
    const { z0, z1 } = level.stairs, xs = [...level.map[z0]].flatMap((c, x) => c === '/' ? [x] : []), x0 = xs[0], x1 = xs.at(-1) + 1, n = 10;
    put(S => { S.paint = .24; for (let i = 0; i < n; i++) { const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n, y = UP * (1 - (i + .5) / n); post(S, x0 + .05, 0, a, x1 - .05, y - .06, b, C.stair, .01); post(S, x0, y - .07, a, x1, y, b + .05, C.stairTop, .02); } }, 0, 0, 0);
    // a lip along the control room's floor, and the rail above it with a gap at the stairs
    put(S => { S.paint = .25; bar(S, 0, UP - .24, 2.94, x0, UP + .02, 3.1, C.trim, .03); bar(S, x1, UP - .24, 2.94, w, UP + .02, 3.1, C.trim, .03);
      for (const [a, b] of [[.05, x0], [x1, w - .05]]) { bar(S, a, UP + .54, 2.89, b, UP + .62, 2.99, C.rail, .025); bar(S, a, UP + .28, 2.92, b, UP + .32, 2.96, C.rail, .01); const many = Math.max(1, Math.round((b - a) / 1.7)); for (let i = 0; i <= many; i++) { const x = Math.min(b - .04, Math.max(a + .04, a + (b - a) * i / many)); post(S, x - .04, UP, 2.9, x + .04, UP + .56, 2.98, C.rail, .015); } } }, 0, 0, 0);
    put(cabinet, level.start.x + .95, UP, 2.62); put(door, 0, UP, 1);
  }
  // What's on the walls. Nothing here is in anyone's way: it's flat against the wall or above head height, and the
  // windows are black, since no light may come in once the power is off.
  const right = { turn: Math.PI };
  for (const z of [12.75, 17.25, 21.75]) put(S => windows(S, 2.9, 3.75, 5.05), 0, 0, z); for (const z of [8.25, 17.25]) put(S => windows(S, 2.9, 3.75, 5.05), w, 0, z, right);
  for (const x of [7.5, 12.5]) put(S => windows(S, 3.3, 3.75, 5.05), x, 0, d, { turn: Math.PI / 2 });
  put(gate, w, 0, 12.75, right); put(S => pipes(S, 9, d, 3.1, 21.6), 0, 0, 0); put(shelf, w, 0, 21.9, right);
  for (let z = 5; z < d; z += 6) for (const x of [5, 15]) put(lamp, x, TOP, z);
  const g = new THREE.BufferGeometry();
  for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['edge', edge, 4], ['ground', kind, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  return g;
}
