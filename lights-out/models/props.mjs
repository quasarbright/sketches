// Everything in the room that isn't a guard or you. Each function adds one thing to a Sculpt, standing at 0, 0.
import * as THREE from 'three';
import { Sculpt, facets, half } from './sculpt.mjs';

export const rand = (x, z, k = 0) => { const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const on = { all: 1 }, tone = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();
const disc = (y, r, n = 8, turn = .5, w = 1) => ({ on, pts: Array.from({ length: n }, (_, i) => { const a = (i + turn) / n * Math.PI * 2; return [Math.cos(a) * r * w, y, Math.sin(a) * r]; }) });
// a rectangle with its corners cut, for posts, plinths and beams
const rect = (y, x0, z0, x1, z1, cut) => ({ on, pts: [[x0 + cut, z0], [x1 - cut, z0], [x1, z0 + cut], [x1, z1 - cut], [x1 - cut, z1], [x0 + cut, z1], [x0, z1 - cut], [x0, z0 + cut]].map(([x, z]) => [x, y, z]) });
export const post = (S, x0, y0, z0, x1, y1, z1, hex, cut = .03, cap = cut) => S.loft([rect(y0, x0, z0, x1, z1, cut), rect(y1 - cap, x0, z0, x1, z1, cut), rect(y1, x0 + cap, z0 + cap, x1 - cap, z1 - cap, cut)], hex);
// the same lying down, along x or along z
export const bar = (S, x0, y0, z0, x1, y1, z1, hex, cut = .02) => { const first = S.at.length, flat = x1 - x0 > z1 - z0; S.loft(flat ? [rect(x0, y0, z0, y1, z1, cut), rect(x1, y0, z0, y1, z1, cut)] : [rect(z0, x0, y0, x1, y1, cut), rect(z1, x0, y0, x1, y1, cut)], hex); for (let i = first; i < S.at.length; i++) { const [x, y, z] = S.at[i]; S.at[i] = flat ? [y, x, z] : [x, z, y]; } if (flat || 1) flip(S, first); };
const flip = (S, first) => { for (const f of S.tris) if (f.t[0] >= first) f.t.reverse(); };

const WOOD = [{ board: 0xd8843a, trim: 0xf0a855, dark: 0x5c3420 }, { board: 0x2c8f82, trim: 0x52bba6, dark: 0x123c3c }];
// A packing crate: boards of uneven width and depth, a heavy frame with knocked corners, and a brace across two sides.
export function crate(S, h, kind, k) {
  const w = .47, { board, trim, dark } = WOOD[kind], R = i => rand(k * 7.3 + 1, i, k), lean = R(99) > .5 ? 1 : -1; S.box = [-w, 0, -w, w, h, w]; S.paint = .3;
  post(S, -w + .07, .03, -w + .07, w - .07, h - .065, w - .07, dark, .005);
  for (let side = 0; side < 4; side++) {
    const c = [1, 0, -1, 0][side], s = [0, 1, 0, -1][side], first = S.at.length, cuts = [-.36, -.18 + (R(side) - .5) * .07, (R(side + 4) - .5) * .07, .18 + (R(side + 8) - .5) * .07, .36];
    for (let i = 0; i < 4; i++) { const a = cuts[i] + .006, b = cuts[i + 1] - .006, out = w - .045 - R(side * 5 + i) * .018, y0 = .1, y1 = h - .1; S.chunk([[a, y0, out], [b, y0, out], [b, y1, out], [a, y1, out], [a, y0, .3], [b, y0, .3], [b, y1, .3], [a, y1, .3]], [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], tone(board, .86 + .28 * R(side * 9 + i)), on); }
    const beam = (x0, y0, x1, y1, t, out) => { const l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l * t, ny = (x1 - x0) / l * t, q = .02, P = (x, y, m, z) => [x + nx * m, y + ny * m, z]; S.chunk([P(x0, y0, -1, .36), P(x1, y1, -1, .36), P(x1, y1, 1, .36), P(x0, y0, 1, .36), P(x0, y0, -1, out - q), P(x1, y1, -1, out - q), P(x1, y1, 1, out - q), P(x0, y0, 1, out - q), P(x0, y0, -.7, out), P(x1, y1, -.7, out), P(x1, y1, .7, out), P(x0, y0, .7, out)], [[3, 2, 1, 0], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 9, 8], [5, 6, 10, 9], [6, 7, 11, 10], [7, 4, 8, 11], [8, 9, 10, 11]], tone(trim, .92 + .16 * R(side + 30 + y0)), on); };
    if (side % 2 === 0) beam(-.34 * lean, .13, .34 * lean, h - .13, .055, w - .022);
    beam(-.36, .072, .36, .072 + (R(side + 50) - .5) * .012, .068, w - .006); beam(-.36, h - .076 + (R(side + 60) - .5) * .012, .36, h - .076, .066, w - .006);
    for (let i = first; i < S.at.length; i++) { const [x, y, z] = S.at[i]; S.at[i] = [x * c + z * s, y, -x * s + z * c]; }
  }
  // corner posts, each cut back a little differently, some with a chip out of the top
  for (const [i, [x, z]] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].entries()) { const e = w - .004, a = .13 + R(i + 70) * .02, chip = R(i + 80) > .55 ? .07 : .025, X = [x * e, x * (e - a)], Z = [z * e, z * (e - a)], c = .03;
    const ring = (y, k, t) => ({ on, pts: [[X[0] - x * (c + k), Z[0]], [X[1], Z[0]], [X[1], Z[1]], [X[0], Z[1]], [X[0], Z[0] - z * (c + k)]].map(([px, pz], j) => [px, y - (j === 0 || j === 4 ? t : 0), pz]) }); S.loft([ring(0, 0, 0), ring(h - chip, 0, chip * .4), ring(h, chip * .55, .012)], tone(trim, .95 + .14 * R(i + 90))); }
  for (let i = 0; i < 4; i++) { const a = -.36 + i * .18 + .005, b = a + .17, y = h - .03 - R(i + 40) * .018; S.chunk([[a, y - .04, -.37], [b, y - .04, -.37], [b, y - .04, .37], [a, y - .04, .37], [a, y, -.37], [b, y, -.37], [b, y, .37], [a, y, .37]], [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], tone(board, .9 + .25 * R(i + 44)), on); }
}
export function barrel(S, k) {
  const n = 9, R = i => rand(k, i, 3), t = R(0); S.paint = .3;
  S.loft([disc(0, .37, n, t), disc(.16, .425, n, t), disc(.45, .475, n, t), disc(.72, .475, n, t), disc(1.0, .425, n, t), disc(1.15, .375, n, t), disc(1.15, .325, n, t), { ...disc(1.09, .32, n, t), tip: [0, 1.09, 0] }], (i, j) => i > 4 ? (i === 5 ? 0xe07052 : 0x7a2f2a) : tone(0xc24638, .84 + .3 * R(j + 5)));
  for (const [y, r] of [[.13, .423], [.36, .468], [.8, .468], [1.02, .426]]) S.loft([disc(y - .04, r, n, t), disc(y - .034, r + .018, n, t), disc(y + .034, r + .018, n, t), disc(y + .04, r, n, t)], 0xd9a441);
  S.loft([disc(1.08, .05, 5), disc(1.115, .04, 5)].map(r => ({ ...r, pts: r.pts.map(([x, y, z]) => [x + .14, y, z + .1]) })), 0xd9a441);
}
// the stone the case stands on
export function stand(S) {
  const s = (y, r) => disc(y, r, 8, .5); S.paint = .28;
  S.loft([s(0, .46), s(.1, .46), s(.15, .4)], 0x2b5f68); S.loft([s(.15, .36), s(.22, .33), s(.3, .25), s(.76, .23), s(.84, .31)], 0xe9dcc4); S.loft([s(.84, .36), s(.88, .42), s(.96, .42), s(1, .39)], 0xf7ecd8);
}
// a wall column: stone foot, tapering shaft, and a bracket reaching out to carry the beam. It stands against x = 0 and reaches toward +x.
export function column(S, top, hex, foot) {
  const r = (y, d, w, c = .04) => rect(y, 0, -w, d, w, Math.min(c, d * .3)); S.paint = .26;
  S.loft([r(0, .36, .36), r(.5, .36, .36), r(.62, .27, .27)], foot); S.loft([r(.6, .24, .23), r(top - 1.25, .2, .18), r(top - .95, .24, .2), r(top - .55, .62, .2), r(top - .5, .62, .2)], hex);
}
export function beam(S, w, top, z, hex) { S.paint = .3; bar(S, 0, top - .5, z - .2, w, top - .4, z + .2, hex, .02); bar(S, 0, top - .4, z - .08, w, top - .1, z + .08, tone(hex, .75), .01); bar(S, 0, top - .12, z - .2, w, top, z + .2, hex, .02); }
export function door(S) {
  S.paint = .2; const g = 0x2f8f5b; bar(S, 0, 0, -.72, .13, 2.06, -.6, 0x24565f); bar(S, 0, 0, .6, .13, 2.06, .72, 0x24565f); bar(S, 0, 1.94, -.76, .15, 2.08, .76, 0x24565f); bar(S, .02, 0, -.6, .07, 1.94, .6, g, .005);
  for (const [a, b] of [[.12, .84], [1, 1.8]]) for (const s of [-1, 1]) S.chunk([[.065, a, s * .06], [.065, a, s * .5], [.065, b, s * .5], [.065, b, s * .06], [.1, a + .05, s * .11], [.1, a + .05, s * .45], [.1, b - .05, s * .45], [.1, b - .05, s * .11]], [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], tone(g, 1.15), on);
  bar(S, .07, .9, .3, .16, .96, .52, 0xe0ab45, .01);
}
// the power switch's cabinet, 0 at its foot, its front toward +z
export function cabinet(S) {
  S.paint = .28; post(S, -.27, 0, -.17, .27, .1, .17, 0x1d2933, .03, .01); S.loft([rect(.1, -.24, -.15, .24, .14, .03), rect(.62, -.24, -.15, .24, .14, .03), rect(.84, -.24, -.15, .24, .02, .03)], 0x41586a);
  S.chunk([[-.17, .2, .135], [.17, .2, .135], [.17, .56, .135], [-.17, .56, .135], [-.15, .22, .155], [.15, .22, .155], [.15, .54, .155], [-.15, .54, .155]], [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], 0x567186, on);
  S.chunk([[-.05, .3, .15], [.06, .3, .15], [.015, .385, .15], [.055, .385, .15], [-.01, .5, .15], [-.045, .37, .15], [0, .37, .15], [0, .4, .163]], [[0, 6, 7], [6, 2, 7], [2, 3, 7], [3, 4, 7], [4, 5, 7], [5, 0, 7], [0, 5, 4, 3], [0, 3, 2, 6]], 0xffc62e, on);
}
export function lever(S) { S.paint = .25; S.loft([disc(0, .022, 6), disc(.2, .018, 6)], 0xb9c4d0); S.loft([disc(.17, .03, 6), disc(.2, .05, 6), disc(.3, .055, 6), disc(.34, .03, 6)], 0xe4483a); S.loft([{ on, pts: disc(-.09, .05, 7).pts.map(([x, y, z]) => [y, x, z]) }, { on, pts: disc(.09, .05, 7).pts.map(([x, y, z]) => [y, x, z]) }], 0x2a3642); }
export function lamp(S) { S.paint = -.3; S.loft([rect(-.14, -1.55, -.2, 1.55, .2, .02), rect(-.04, -1.42, -.08, 1.42, .08, .02), rect(0, -1.42, -.08, 1.42, .08, .02)], 0x39424f); }
// what you came for: a hard case with corners, straps and a handle
export function loot(S) {
  S.paint = .28; const gold = 0xffc62e, r = (z, w, h) => ({ on, pts: [[-w + .03, -h], [w - .03, -h], [w, -h + .03], [w, h - .03], [w - .03, h], [-w + .03, h], [-w, h - .03], [-w, -h + .03]].map(([x, y]) => [x, y, z]) });
  S.loft([r(-.085, .24, .15), r(-.06, .27, .175), r(-.008, .27, .175), r(-.006, .262, .167), r(.006, .262, .167), r(.008, .27, .175), r(.06, .27, .175), r(.085, .24, .15)], i => i > 1 && i < 5 ? 0x6b3c12 : gold);
  for (const x of [-.15, .15]) { S.slab([x, 0, 0], [.022, .182], [.022, .182], .07, 0x8a4a1c, on); S.slab([x, .09, -.088], [.026, .03], [.03, .036], .01, 0xf4ecd8, on); S.slab([x, .09, .088], [.03, .036], [.026, .03], .01, 0xf4ecd8, on); }
  for (const [x, a] of [[-.07, .35], [.07, -.35]]) S.slab([x, .2, 0], [.013, .036], [.013, .036], .016, 0x4a2618, on, [0, 0, -a]); S.slab([0, .235, 0], [.072, .014], [.072, .014], .02, 0x4a2618, on);
}
// a thing that moves or gets taken, as its own geometry
export const shape = build => { const S = new Sculpt(); build(S); const f = facets(S), g = new THREE.BufferGeometry(); for (const [n, d, k] of [['position', f.pos, 3], ['normal', f.nor, 3], ['color', f.col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(d, k)); return g; };
// Things on the walls. Each hangs on x = 0 and sticks out toward +x, with z = 0 at its middle. Only their outer shape gets
// a ghost outline; slats, panes and bolts are tagged quiet.
export function windows(S, wide, y0, y1) {
  S.paint = .25; const frame = 0x2a626c, n = Math.round(wide / .85); S.tag = 'quiet'; bar(S, .0, y0, -wide / 2, .03, y1, wide / 2, 0x141c2b, .002);
  for (let i = 0; i < n; i++) for (const k of [0, 1]) if (rand(i, wide, k + y0) > .55) { const a = -wide / 2 + (i + .16) * wide / n, m = (y0 + y1) / 2, b = k ? m + .08 : y0 + .12; S.chunk([[.031, b, a], [.031, b, a + .14], [.031, b + .5, a + .5], [.031, b + .5, a + .36], [.036, b, a], [.036, b, a + .14], [.036, b + .5, a + .5], [.036, b + .5, a + .36]], [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], 0x23304a, on); }
  for (let i = 1; i < n; i++) { const z = -wide / 2 + wide * i / n; bar(S, .02, y0, z - .025, .07, y1, z + .025, frame, .005); } bar(S, .02, (y0 + y1) / 2 - .025, -wide / 2, .075, (y0 + y1) / 2 + .025, wide / 2, frame, .005);
  S.tag = ''; for (const s of [-1, 1]) bar(S, 0, y0, s * wide / 2 - .06, .11, y1, s * wide / 2 + .06, frame, .015); bar(S, 0, y1 - .02, -wide / 2 - .1, .13, y1 + .12, wide / 2 + .1, frame, .02); bar(S, 0, y0 - .1, -wide / 2 - .16, .2, y0 + .02, wide / 2 + .16, 0xf6e3c0, .02);
}
export function gate(S, wide = 3.3, h = 3.2) {
  S.paint = .3; const slat = 0xc9583c, n = 8; S.tag = 'quiet';
  for (let i = 0; i < n; i++) { const a = .12 + (h - .12) * i / n, b = .12 + (h - .12) * (i + 1) / n - .02; bar(S, 0, a, -wide / 2, .105 + (i % 2) * .012, b, wide / 2, tone(slat, .93 + .14 * rand(i, 3)), .025); }
  bar(S, 0, 0, -wide / 2, .13, .12, wide / 2, 0x2a3642, .02); bar(S, .1, .42, -.3, .16, .5, .3, 0xe0ab45, .015);
  S.tag = ''; for (const s of [-1, 1]) bar(S, 0, 0, s * (wide / 2 + .09) - .1, .18, h + .02, s * (wide / 2 + .09) + .1, 0x24565f, .025); bar(S, 0, h, -wide / 2 - .22, .34, h + .42, wide / 2 + .22, 0x24565f, .06);
}
const tube = (S, a, b, r, hex) => { const up = Math.abs(b[1] - a[1]) > Math.abs(b[2] - a[2]), side = a[0] !== b[0], ring = p => ({ on, pts: Array.from({ length: 7 }, (_, i) => { const t = i / 7 * Math.PI * 2, u = Math.cos(t) * r, v = Math.sin(t) * r; return side ? [p[0], p[1] + v, p[2] + u] : up ? [p[0] + u, p[1], p[2] + v] : [p[0] + u, p[1] + v, p[2]]; }) }); S.loft([ring(a), ring(b)], hex); };
// two pipes along a wall from z = a to z = b, one of them coming down with a red valve on it
export function pipes(S, a, b, y, drop) {
  S.paint = .3; const hex = 0xc98f55, x = .33; tube(S, [x, y, a], [x, y, b], .085, hex); S.tag = 'quiet'; tube(S, [x, y + .24, a], [x, y + .24, b], .055, 0x7f93a8);
  // the near end turns into the wall
  for (const [h, r, c] of [[y, .085, hex], [y + .24, .055, 0x7f93a8]]) { tube(S, [0, h, a], [x, h, a], r, c); tube(S, [0, h, a], [.04, h, a], r * 1.6, tone(c, .8)); bar(S, x - r * 1.15, h - r * 1.15, a - r * 1.15, x + r * 1.15, h + r * 1.15, a + r * 1.3, tone(c, .9), r * .45); }
  for (let z = a + .8; z < b; z += 4.5) { tube(S, [x, y, z - .07], [x, y, z + .07], .115, tone(hex, .8)); bar(S, 0, y - .16, z + .3, x + .03, y - .1, z + .36, 0x3a4d5c, .01); }
  S.tag = ''; tube(S, [x, 2.1, drop], [x, y, drop], .075, hex); S.tag = 'quiet'; for (const h of [2.1, y - .1]) tube(S, [x, h - .06, drop], [x, h + .06, drop], .11, tone(hex, .8)); bar(S, 0, 2.04, drop - .09, x + .09, 2.12, drop + .09, tone(hex, .8), .01);
  const wheel = (cx, r) => ({ on, pts: Array.from({ length: 8 }, (_, i) => { const t = (i + .5) / 8 * Math.PI * 2; return [cx, 2.5 + Math.sin(t) * r, drop + Math.cos(t) * r]; }) }); S.loft([wheel(x + .1, .03), wheel(x + .17, .03)], 0x3a4d5c); S.loft([wheel(x + .16, .13), wheel(x + .18, .16), wheel(x + .21, .16), wheel(x + .23, .12)], 0xe4483a);
}
export function shelf(S) {
  S.paint = .3; bar(S, 0, 2.3, -1.3, .42, 2.37, 1.3, 0xd8843a, .015); S.tag = 'quiet'; for (const z of [-1, 0, 1]) { bar(S, 0, 1.98, z - .03, .06, 2.3, z + .03, 0x3a4d5c, .01); bar(S, 0, 2.23, z - .03, .38, 2.3, z + .03, 0x3a4d5c, .01); }
  S.tag = ''; for (const [z, w, h, hex] of [[-.95, .24, .3, 0x2c8f82], [-.42, .2, .22, 0xf0a855], [.78, .3, .36, 0xc24638]]) { bar(S, .07, 2.37, z - w, .36, 2.37 + h, z + w, hex, .02); S.tag = 'quiet'; bar(S, .06, 2.37 + h * .4, z - w - .005, .37, 2.37 + h * .58, z + w + .005, tone(hex, 1.25), .005); S.tag = ''; }
  S.loft([disc(2.37, .1, 7), disc(2.56, .1, 7), disc(2.61, .05, 7), disc(2.67, .05, 7)].map(r => ({ ...r, pts: r.pts.map(([x, y, z]) => [x + .22, y, z + .2]) })), 0xe9dcc4);
}
