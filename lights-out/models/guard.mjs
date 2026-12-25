// The guard: one sculpted figure with real joints. Faces -z. pose() is the only thing the game calls.
import * as THREE from 'three';
import { Sculpt, Figure, Body, half, round } from './sculpt.mjs';

const TREE = {
  hips: [null, 0, .95, 0], spine: ['hips', 0, 1.08, .01], chest: ['spine', 0, 1.25, .015], neck: ['chest', 0, 1.5, .02], head: ['neck', 0, 1.58, .005],
  tailFL: ['hips', -.08, .98, 0], tailFR: ['hips', .08, .98, 0], tailBL: ['hips', -.08, .98, 0], tailBR: ['hips', .08, .98, 0],
};
for (const [s, k] of [['L', -1], ['R', 1]]) Object.assign(TREE, {
  ['clav' + s]: ['chest', k * .07, 1.44, .01], ['arm' + s]: ['clav' + s, k * .225, 1.44, .01], ['fore' + s]: ['arm' + s, k * .235, 1.15, .015], ['hand' + s]: ['fore' + s, k * .235, .885, 0], ['curl' + s]: ['hand' + s, k * .235, .805, 0], ['tip' + s]: ['curl' + s, k * .235, .762, 0],
  ['thigh' + s]: ['hips', k * .095, .92, 0], ['shin' + s]: ['thigh' + s, k * .1, .5, -.005], ['foot' + s]: ['shin' + s, k * .1, .1, .01], ['toe' + s]: ['foot' + s, k * .1, .03, -.1],
});
const mix = (a, b, t) => ({ [a]: 1 - t, [b]: t });

const HEAD = [
  [1.555, [[0, -.07], [.022, -.066], [.045, -.04], [.052, 0], [.05, .04], [.034, .066], [0, .07]]],
  [1.572, [[0, -.112, -.004], [.028, -.106, -.002], [.054, -.055, .004], [.064, -.005, .012], [.06, .045, .016], [.04, .078, .014], [0, .086, .012]]],
  [1.618, [[0, -.118], [.036, -.109], [.07, -.062], [.081, -.01], [.074, .048], [.046, .09], [0, .1]]],
  [1.655, [[0, -.108], [.03, -.104], [.074, -.076], [.085, -.014], [.08, .052], [.05, .098], [0, .11]]],
  [1.692, [[0, -.102], [.034, -.094], [.072, -.08], [.086, -.016], [.082, .052], [.054, .1], [0, .114]]],
  [1.722, [[0, -.12], [.04, -.116], [.076, -.084], [.086, -.018], [.082, .05], [.053, .098], [0, .112]]],
  [1.765, [[0, -.104], [.036, -.1], [.066, -.072], [.076, -.015], [.072, .048], [.046, .086], [0, .098]]],
  [1.805, [[0, -.055], [.022, -.05], [.04, -.034], [.046, 0], [.042, .03], [.026, .052], [0, .056]]],
];
function head(S, c) {
  const on = { head: 1 }, side = j => Math.min(j, 11 - j);           // 0 is the front face, 5 the back of the head
  S.loft([half(1.46, [[0, -.05], [.03, -.045], [.052, -.02], [.06, .015], [.055, .05], [.034, .075], [0, .08]], { chest: 1 }), half(1.53, [[0, -.05], [.03, -.045], [.05, -.02], [.056, .015], [.052, .048], [.032, .07], [0, .075]], { neck: 1 }), half(1.6, [[0, -.04], [.03, -.036], [.05, -.015], [.056, .01], [.05, .042], [.03, .066], [0, .07]], on)], c.skin);
  S.loft(HEAD.map(([y, p]) => half(y, p, on)), (i, j) => { const s = side(j); if (c.beard && (i < 2 && s < 4 || i === 2 && (s === 1 || s === 2 || s === 3) || i === 3 && s === 2)) return c.beard; if (c.hair && s > 2 && i > 1) return c.hair; return i === 6 ? c.hair ?? c.skin : c.skin; });
  S.chunk([[0, 1.708, -.112], [-.021, 1.64, -.106], [.021, 1.64, -.106], [0, 1.646, -.153], [0, 1.69, -.09]], [[0, 3, 1], [0, 2, 3], [1, 3, 2], [0, 1, 4], [0, 4, 2], [1, 2, 4]], c.nose ?? c.skin, on);
  for (const s of [-1, 1]) {
    S.chunk([[s * .083, 1.7, -.012], [s * .083, 1.645, -.012], [s * .104, 1.71, .012], [s * .096, 1.655, .008], [s * .08, 1.69, .03], [s * .08, 1.65, .02]], [[0, 1, 3, 2], [2, 3, 5, 4], [0, 2, 4], [1, 5, 3], [0, 4, 5, 1]], c.skin, on);
    S.chunk([[s * .016, 1.697, -.106], [s * .058, 1.705, -.093], [s * .056, 1.69, -.094], [s * .02, 1.684, -.106], [s * .036, 1.693, -.08]], [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], c.eye ?? 0x17131c, on);
    S.chunk([[s * .009, 1.708, -.122], [s * .066, 1.722, -.1], [s * .066, 1.732, -.098], [s * .012, 1.72, -.123], [s * .036, 1.715, -.09]], [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], c.brow ?? c.beard ?? c.hair, on);
  }
}
// A hand whose fingers really close: a palm, a pointing finger, the other three together, and a thumb.
function hand(S, s, c) {
  const k = s === 'R' ? 1 : -1, x = k * .235, on = { ['hand' + s]: 1 }, curl = { ['curl' + s]: 1 }, tip = { ['tip' + s]: 1 };
  const ring = (y, w, f, b, on, z = 0) => ({ on, pts: [[x + k * w * .8, y, (z - f) * 1.1], [x + k * w * 1.2, y, z], [x + k * w * .8, y, (z + b) * 1.1], [x - k * w * .8, y, (z + b) * 1.1], [x - k * w * 1.1, y, z], [x - k * w * .8, y, (z - f) * 1.1]] });
  S.loft([ring(.9, .025, .03, .03, on), ring(.868, .024, .04, .038, on), ring(.828, .022, .046, .046, on), ring(.798, .018, .042, .044, mix('hand' + s, 'curl' + s, .5))], c);
  S.loft([ring(.81, .017, .0, .046, mix('hand' + s, 'curl' + s, .5), .004), ring(.768, .016, .0, .046, mix('curl' + s, 'tip' + s, .5), .004), ring(.722, .011, -.004, .036, tip, .004)], c);
  S.loft([ring(.81, .016, .021, .0, mix('hand' + s, 'curl' + s, .5), -.024), ring(.766, .014, .02, .0, mix('curl' + s, 'tip' + s, .5), -.024), ring(.714, .009, .015, -.002, tip, -.024)], c);
  S.loft([round([x - k * .004, .872, -.03], [.015, .02], on, 5), round([x - k * .02, .838, -.066], [.014, .017], on, 5), round([x - k * .03, .796, -.074], [.009, .011], on, 5)], c);
}
function arm(S, s, c) {
  const k = s === 'R' ? 1 : -1, A = 'arm' + s, F = 'fore' + s, H = 'hand' + s, wide = c.sleeve ?? 1, x = k * .23, R = (y, w, f, b, on, dx = 0, z = .012, tilt = 0) => round([x + k * dx, y, z], [w * wide, f * wide, b * wide], on, 6, .5, tilt);
  S.loft([R(1.488, .062, .05, .055, mix('clav' + s, A, .4), -.05, .012, -k * .42), R(1.447, .08, .072, .076, { [A]: 1 }, -.008, .012, -k * .42), R(1.4, .076, .072, .072, { [A]: 1 }), R(1.29, .062, .062, .056, { [A]: 1 }), R(1.19, .052, .05, .054, mix(A, F, .15)), R(1.15, .054, .046, .06, mix(A, F, .5), .004), R(1.11, .055, .054, .05, mix(A, F, .88), .004), R(1.04, .052, .054, .046, { [F]: 1 }, .004), R(.965, .044 * (c.flare ?? 1), .046 * (c.flare ?? 1), .042 * (c.flare ?? 1), { [F]: 1 }, .005, .006), R(.9, .04 * (c.flare ?? 1), .042 * (c.flare ?? 1), .04 * (c.flare ?? 1), { [F]: 1 }, .005, .002)],
    i => i >= 8 ? c.cuff : i >= 5 && c.bare ? c.skin : c.color);
  hand(S, s, c.glove ?? c.skin);
}
function leg(S, s, c) {
  const k = s === 'R' ? 1 : -1, T = 'thigh' + s, N = 'shin' + s, F = 'foot' + s, x = k * .1, wide = c.wide ?? 1, up = c.under ? .76 : 1, R = (y, w, f, b, on, z = 0, dx = 0) => round([x + k * dx, y, z], [w * wide, f * wide, b * wide], on, 6, .5);
  S.loft([R(.96, .085 * up, .085 * up, .1 * up, mix('hips', T, .4), 0, -.004), R(.84, .088 * up, .088 * up, .1 * up, { [T]: 1 }), R(.68, .073 * up, .076 * up, .073 * up, { [T]: 1 }), R(.55, .06, .068, .056, mix(T, N, .12)), R(.5, .058, .072, .05, mix(T, N, .5)), R(.45, .057, .062, .056, mix(T, N, .88)), R(.36, .062, .056, .074, { [N]: 1 }), R(.27, .056, .052, .06, { [N]: 1 }, .004)], c.color);
  // the boot: a shaft that grips the leg, then a foot with a heel, an arch and a toe that bends
  const B = (y, w, f, b, on, z = .006) => round([x, y, z], [w, f, b], on, 6, .5);
  S.loft([B(.34, .074, .07, .086, { [N]: 1 }), B(.31, .076, .07, .084, { [N]: 1 }), B(.2, .058, .056, .062, { [N]: 1 }, .01), B(.12, .052, .056, .058, mix(N, F, .5), .01), B(.07, .05, .07, .064, { [F]: 1 }, .01)], i => i ? c.boot : c.bootTop ?? c.boot);
  const f = (z, w, top, on, low = .014) => ({ on, pts: [[x - w, low, z], [x - w * 1.02, .034, z], [x - w * .55, top, z], [x + w * .55, top, z], [x + w * 1.02, .034, z], [x + w, low, z]].map(([X, Y, Z]) => [X + k * .012 * Math.max(0, -Z * 6 - .2) * .5, Y, Z]) });
  S.loft([f(.082, .034, .09, { [F]: 1 }), f(.06, .044, .12, { [F]: 1 }), f(-.02, .044, .13, { [F]: 1 }), f(-.075, .05, .098, { [F]: 1 }), f(-.125, .052, .074, mix(F, 'toe' + s, .5)), f(-.175, .043, .056, { ['toe' + s]: 1 }), f(-.2, .024, .04, { ['toe' + s]: 1 })], c.boot);
  S.loft([f(.088, .038, .026, { [F]: 1 }, 0), f(-.02, .046, .026, { [F]: 1 }, 0), f(-.125, .056, .026, mix(F, 'toe' + s, .5), 0), f(-.182, .046, .026, { ['toe' + s]: 1 }, 0), f(-.21, .024, .026, { ['toe' + s]: 1 }, 0)].map(r => ({ ...r, pts: r.pts.map((p, i) => [p[0], i === 0 || i === 5 ? 0 : i === 1 || i === 4 ? .018 : .022, p[2]]) })), c.sole);
}
const TORSO = {
  pelvis: [[0, -.085], [.06, -.095], [.125, -.082], [.16, -.005], [.145, .075], [.078, .11], [0, .095]],
  hip: [[0, -.108], [.065, -.106], [.128, -.082], [.156, 0], [.14, .075], [.075, .105], [0, .098]],
  waist: [[0, -.112], [.062, -.11], [.118, -.08], [.14, .002], [.122, .072], [.068, .096], [0, .088]],
  ribs: [[0, -.138], [.075, -.134], [.142, -.092], [.172, .002], [.15, .088], [.084, .118], [0, .106]],
  chest: [[0, -.142], [.088, -.152], [.165, -.1], [.202, .004], [.176, .098], [.095, .13], [0, .116]],
  shoulder: [[0, -.1], [.08, -.104], [.16, -.074], [.215, .008], [.18, .08], [.092, .118], [0, .114]],
  trap: [[0, -.052], [.045, -.06], [.095, -.042], [.125, .015], [.1, .066], [.054, .092], [0, .094]],
};
const torso = (S, color, k = [1, 1], low = true) => S.loft([...low ? [{ ...half(.87, TORSO.pelvis, { hips: 1 }, k), tip: [0, .8, .01] }] : [], half(.95, TORSO.hip, { hips: 1 }, k), half(1.06, TORSO.waist, mix('hips', 'spine', .6), k), half(1.2, TORSO.ribs, mix('spine', 'chest', .5), k), half(1.33, TORSO.chest, { chest: 1 }, k), half(1.43, TORSO.shoulder, { chest: 1 }, k), half(1.5, TORSO.trap, { chest: 1 }, k)], color);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// the skirt of a coat follows each leg a little, front and back apart
const tails = t => ([x, , z]) => { const f = clamp(.5 - z / .16), r = clamp(.5 + x / .14); return { hips: 1 - t + 1e-6, tailFR: t * f * r, tailFL: t * f * (1 - r), tailBR: t * (1 - f) * r, tailBL: t * (1 - f) * (1 - r) }; };
// a thin sheet of cloth with an inside, from outer rings listed top to bottom
const sheet = (S, rings, thick, color, inside) => { const inner = rings.map(r => ({ on: r.on, pts: r.pts.map(([x, y, z]) => { const l = Math.hypot(x, z) || 1; return [x - x / l * thick, y + .004, z - z / l * thick]; }) })).reverse(), n = rings.length; S.loft([...rings, ...inner], (i, j) => i < n - 1 ? typeof color === 'function' ? color(i, j) : color : inside, 'loop'); };

// the same, open down the front: each ring runs from the opening round the back to the opening again
const open = (S, rings, thick, color, inside) => {
  const all = rings.map(r => ({ on: r.on, pts: [...r.pts, ...r.pts.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])] })), on = (r, p) => typeof r.on === 'function' ? r.on(p) : r.on;
  const out = all.map(r => r.pts.map(p => S.point(p, on(r, p)))), inn = all.map(r => r.pts.map(([x, y, z]) => { const l = Math.hypot(x, z) || 1; return S.point([x - x / l * thick, y, z - z / l * thick], on(r, [x, y, z])); })), q = [], n = out[0].length, m = out.length;
  for (let i = 0; i < m - 1; i++) { for (let j = 0; j < n - 1; j++) { q.push([out[i][j], out[i][j + 1], out[i + 1][j + 1], out[i + 1][j], color]); q.push([inn[i + 1][j], inn[i + 1][j + 1], inn[i][j + 1], inn[i][j], inside]); } q.push([out[i][0], out[i + 1][0], inn[i + 1][0], inn[i][0], color], [out[i + 1][n - 1], out[i][n - 1], inn[i][n - 1], inn[i + 1][n - 1], color]); }
  for (let j = 0; j < n - 1; j++) q.push([out[0][j + 1], out[0][j], inn[0][j], inn[0][j + 1], color], [out[m - 1][j], out[m - 1][j + 1], inn[m - 1][j + 1], inn[m - 1][j], color]);
  S.solid(q);
};
const line = (y, pts, on) => ({ on, pts: pts.map(([x, z, up = 0]) => [x, y + up, z]) });

function flashlight(S, s, steel, ring) {                          // held along the hand's own thumb direction
  const x = (s === 'R' ? 1 : -1) * .213, y = .795, on = { ['hand' + s]: 1 }, R = (z, r) => ({ on, pts: Array.from({ length: 6 }, (_, i) => { const a = (i + .5) / 6 * 6.2832; const Y = Math.sin(a) * r, t = -.42; return [x + Math.cos(a) * r, y + Y * Math.cos(t) - z * Math.sin(t), z * Math.cos(t) + Y * Math.sin(t)]; }) });
  S.tag = 'torch'; S.loft([R(.1, .015), R(.09, .021), R(-.14, .021), R(-.175, .036), R(-.24, .042), R(-.246, .036)], i => i === 3 ? ring : i === 4 ? 0xfff3cf : steel); S.tag = '';
}
function pistol(S, s, steel, grip) {                              // the barrel points where the fingers would, the grip sits in the fist
  const x = (s === 'R' ? 1 : -1) * .215, on = { ['hand' + s]: 1 }, box = (y0, y1, z0, z1, w, hex, lean = 0) => S.chunk([[x - w, y0, z0], [x + w, y0, z0], [x + w, y0, z1], [x - w, y0, z1], [x - w * .8, y1, z0 + lean], [x + w * .8, y1, z0 + lean], [x + w * .8, y1, z1 + lean], [x - w * .8, y1, z1 + lean]], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], hex, on);
  S.tag = 'gun'; box(.865, .655, -.105, -.066, .015, steel); box(.85, .7, -.07, -.048, .012, 0x2b3140); box(.84, .8, -.06, .06, .014, grip); box(.785, .735, -.05, -.02, .005, 0x2b3140); box(.68, .665, -.115, -.1, .004, grip); S.tag = '';
}

export const LOOKS = {
  // A night watchman: long belted coat, turned-up collar, a real peaked cap.
  watch(S) {
    const coat = 0x2f4a7c, dark = 0x1d2742, trim = 0xc9483a, brass = 0xe0ab45, skin = 0xd99a72;
    head(S, { skin, hair: 0x3a2a2a, nose: 0xcf8a63, beard: 0x3a2a2a });
    for (const s of 'LR') { leg(S, s, { color: 0x20263a, under: true, boot: 0x2a2024, sole: 0x141015 }); arm(S, s, { color: coat, cuff: trim, skin, glove: 0x4a3230, sleeve: 1.1, flare: 1.15 }); }
    torso(S, (i, j) => i > 3 && (j === 0 || j === 11) ? dark : coat, [1.05, 1.06], false);
    const k = [1.06, 1.08];
    S.loft([{ ...half(.46, [[0, -.12, .06], [.07, -.2, .01], [.18, -.185], [.245, -.01, -.02], [.21, .16, -.02], [.1, .225, 0], [0, .17, .04]], tails(1)), tip: [0, .78, 0] }, half(.7, [[0, -.125], [.075, -.172], [.172, -.155], [.222, 0], [.19, .135], [.09, .172], [0, .14]], tails(.95)), half(.9, [[0, -.125], [.07, -.136], [.15, -.115], [.196, 0], [.17, .1], [.085, .135], [0, .122]], tails(.6)), half(1.02, TORSO.hip, { hips: 1 }, k), half(1.1, TORSO.waist, mix('hips', 'spine', .7), k)], (i, j) => j === 0 || j === 11 ? dark : coat);
    S.loft([half(1.035, TORSO.waist, mix('hips', 'spine', .5), [1.13, 1.17]), half(1.095, TORSO.waist, mix('hips', 'spine', .7), [1.13, 1.17])], 0x2a2024); S.slab([0, 1.065, -.133], [.024, .028], [.024, .028], .008, brass, mix('hips', 'spine', .6));
    for (const s of [-1, 1]) {                                     // lapels and a short cape-like collar standing up around the neck
      S.chunk([[s * .006, 1.12, -.14], [s * .125, 1.33, -.178], [s * .1, 1.43, -.13], [s * .03, 1.45, -.118], [s * .03, 1.3, -.166], [s * .06, 1.35, -.11]], [[0, 1, 4], [1, 2, 3, 4], [0, 1, 5], [1, 2, 5], [2, 3, 5], [3, 4, 5], [4, 0, 5]], 0x3d5c94, { chest: 1 });
      S.slab([s * .19, 1.497, .012], [.06, .014], [.06, .014], .036, trim, { ['clav' + (s > 0 ? 'R' : 'L')]: 1 }, [0, 0, -s * .36]);
    }
    const ring = (y, k, up) => line(y, [[.026, -.105, -.045], [.06, -.1, -.01], [.1, -.055, up * .5], [.112, .015, up], [.096, .076, up], [.054, .108, up], [0, .112, up]].map(([x, z, u]) => [x * k, z * k, u]), mix('chest', 'neck', .25));
    open(S, [ring(1.6, 1.1, .012), ring(1.52, .98, 0), ring(1.455, 1.14, 0)], .016, trim, 0x8f2f2a);
    const H = { head: 1 }, cap = (y, w, f, b, t = 0) => half(y, [[0, -f, t], [w * .5, -f * .92, t], [w * .88, -f * .55, t * .6], [w, 0, 0], [w * .88, b * .6, -t * .5], [w * .5, b * .95, -t], [0, b, -t]], H);
    S.loft([cap(1.732, .098, .132, .124), cap(1.775, .1, .134, .126, .004), cap(1.815, .138, .17, .15, .026), cap(1.842, .126, .155, .135, .028), { ...cap(1.845, .06, .07, .06, .014), tip: [0, 1.835, 0] }], i => i === 0 ? trim : i === 1 ? 0x3d5c94 : coat);
    S.chunk([[-.092, 1.742, -.085], [-.05, 1.748, -.128], [0, 1.75, -.138], [.05, 1.748, -.128], [.092, 1.742, -.085], [-.075, 1.716, -.155], [0, 1.708, -.2], [.075, 1.716, -.155], [0, 1.73, -.1]], [[0, 1, 5], [1, 2, 6, 5], [2, 3, 7, 6], [3, 4, 7], [0, 5, 8], [5, 6, 8], [6, 7, 8], [7, 4, 8], [0, 8, 1], [1, 8, 2], [2, 8, 3], [3, 8, 4]], 0x1a1c2b, H);
    S.slab([0, 1.79, -.155], [.018, .02], [.018, .02], .008, brass, H, [.35, 0, 0]);
  },
  // Hired muscle: wide shoulders, thin legs, a beard, a knit cap and a heavy vest.
  heavy(S) {
    const shirt = 0x3f5a63, vest = 0x272b36, skin = 0xd99a72, pants = 0x75624a, orange = 0xe0752e;
    head(S, { skin, hair: 0x5a3322, beard: 0x6e3b22, nose: 0xcf8a63 });
    for (const s of 'LR') { leg(S, s, { color: pants, boot: 0x2a2024, sole: 0x141015, wide: .98 }); arm(S, s, { color: shirt, cuff: skin, skin, bare: true, glove: 0x2a2530, sleeve: 1.08 });
      const k = s === 'R' ? 1 : -1; S.loft([half(1.12, [[0, -.05], [.03, -.05], [.052, -.03], [.06, 0], [.05, .04], [.03, .055], [0, .055]], { ['arm' + s]: 1 }, [1.1, 1.15]), half(1.17, [[0, -.05], [.03, -.05], [.052, -.03], [.06, 0], [.05, .04], [.03, .055], [0, .055]], { ['arm' + s]: 1 }, [1.15, 1.2])].map(r => ({ ...r, pts: r.pts.map(([x, y, z]) => [x + k * .234, y + .035, z + .012]) })), 0x567681);
      S.slab([k * .172, .7, .0], [.018, .068], [.018, .072], .05, 0x54452f, { ['thigh' + s]: 1 }); S.chunk([[k * .055, .55, -.07], [k * .145, .55, -.07], [k * .14, .46, -.074], [k * .06, .46, -.074], [k * .1, .505, -.092], [k * .1, .5, -.0]], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [0, 1, 5], [1, 2, 5], [2, 3, 5], [3, 0, 5]], vest, { ['shin' + s]: 1 }); }
    torso(S, i => i < 2 ? pants : shirt, [1.12, 1.08]);
    const V = [1.16, 1.2]; S.loft([half(1.08, TORSO.waist, mix('hips', 'spine', .75), V), half(1.2, TORSO.ribs, mix('spine', 'chest', .5), [1.14, 1.2]), half(1.335, TORSO.chest, { chest: 1 }, [1.0, 1.2]), half(1.44, [[0, -.115], [.07, -.12], [.13, -.09], [.15, .008], [.135, .09], [.08, .13], [0, .13]], { chest: 1 }), half(1.505, [[0, -.075], [.06, -.075], [.1, -.05], [.115, .015], [.1, .075], [.06, .1], [0, .1]], { chest: 1 })], (i, j) => i === 0 ? 0x33384a : vest);
    S.loft([half(.985, TORSO.hip, { hips: 1 }, [1.14, 1.12]), half(1.035, TORSO.hip, { hips: 1 }, [1.12, 1.1])], 0x1b1a20); S.slab([0, 1.01, -.128], [.03, .022], [.03, .022], .008, 0xb9bfc9, { hips: 1 });
    for (const x of [-.09, 0, .09]) S.slab([x, 1.165, -.172 + Math.abs(x) * .25], [.034, .044], [.037, .05], .024, 0x3a4052, mix('spine', 'chest', .4), [0, -x * 3, 0]);
    S.slab([-.1, 1.37, -.175], [.03, .05], [.03, .05], .018, 0x3a4052, { chest: 1 }, [0, .25, 0]); S.slab([.085, 1.38, -.187], [.045, .016], [.045, .016], .006, orange, { chest: 1 }, [0, -.2, 0]);
    S.slab([.175, .93, .0], [.022, .075], [.026, .085], .045, 0x1b1a20, { thighR: .4, hips: .6 }, [.15, 0, -.08]);
    const H = { head: 1 }, cap = (y, w, f, b, t = 0) => half(y, [[0, -f, t], [w * .5, -f * .94, t], [w * .88, -f * .62, t * .6], [w, -.01, 0], [w * .92, b * .5, -t], [w * .58, b * .92, -t * 1.6], [0, b, -t * 1.6]], H);
    S.loft([cap(1.733, .1, .132, .128, .012), cap(1.782, .104, .134, .134, .012)], 0xf08a3c); S.loft([cap(1.77, .098, .126, .126, .01), cap(1.815, .092, .11, .125), cap(1.85, .064, .07, .1, -.004), { ...cap(1.866, .026, .024, .05, -.004), tip: [0, 1.87, .015] }], orange);
  },
  // A dockside night guard in oilskins: a peaked hood, a short cape, the face in shadow.
  hood(S) {
    const oil = 0xd9962c, deep = 0x9c5f1e, under = 0x33415c, skin = 0xc98a66;
    head(S, { skin, hair: 0x2a2024, nose: 0xbd7a55, beard: 0x2f2426 });
    for (const s of 'LR') { leg(S, s, { color: 0x28324a, under: true, boot: 0x3b2a2c, bootTop: 0x7a4a34, sole: 0x141015 }); arm(S, s, { color: under, cuff: 0x24304a, skin, glove: 0x5a3a2c, sleeve: 1.05 }); }
    torso(S, under, [1, 1], false);
    S.loft([{ ...half(.6, [[0, -.13, .05], [.07, -.18, 0], [.17, -.165, .01], [.22, -.01, -.03], [.19, .15, -.01], [.095, .205, -.05], [0, .17, 0]], tails(1)), tip: [0, .82, 0] }, half(.8, [[0, -.12], [.07, -.148], [.16, -.13], [.208, 0], [.178, .115], [.085, .15], [0, .13]], tails(.85)), half(1.0, TORSO.hip, { hips: 1 }, [1.06, 1.1]), half(1.1, TORSO.waist, mix('hips', 'spine', .7), [1.04, 1.06])], (i, j) => j === 0 || j === 11 ? 0x24304a : under);
    S.loft([half(1.03, TORSO.waist, mix('hips', 'spine', .5), [1.14, 1.18]), half(1.08, TORSO.waist, mix('hips', 'spine', .6), [1.14, 1.18])], 0x4a2f24); S.slab([0, 1.055, -.135], [.024, .024], [.024, .024], .008, 0xd8d2c0, mix('hips', 'spine', .6));
    // the cape lies on the shoulders and lifts with the arms
    const drape = t => ([x, , z]) => { const r = clamp((Math.abs(x) - .1) / .14) * t; return { chest: 1 - r * .75, ['arm' + (x > 0 ? 'R' : 'L')]: r * .75 }; };
    sheet(S, [half(1.545, [[0, -.075], [.045, -.082], [.085, -.045], [.098, .015], [.085, .072], [.05, .1], [0, .105]], mix('chest', 'neck', .3)), half(1.475, [[0, -.13], [.08, -.128], [.2, -.11, .012], [.3, .012, .0], [.215, .125, .012], [.1, .15], [0, .15]], drape(.35)), half(1.33, [[0, -.185], [.11, -.19], [.27, -.145], [.355, .012], [.28, .16], [.12, .18], [0, .165]], drape(1)), half(1.18, [[0, -.17, -.07], [.12, -.205, .02], [.275, -.15, -.01], [.355, .012, -.05], [.285, .17, .0], [.135, .215, -.06], [0, .19, -.12]], drape(1))], .02, oil, deep);
    const H = { head: 1 }, Q = mix('neck', 'head', .5);
    // the hood: open at the face, its rim standing off the brow, drawn to a point behind
    open(S, [line(1.862, [[.002, -.18, .03], [.04, -.13, -.004], [.06, -.055], [.062, .02], [.052, .075, -.01], [.03, .115, -.018], [0, .135, -.02]], H), line(1.79, [[.068, -.168], [.092, -.12], [.108, -.045], [.11, .04], [.096, .11], [.056, .165], [0, .19]], H), line(1.7, [[.092, -.152], [.112, -.105], [.124, -.035], [.124, .04], [.108, .112], [.062, .165], [0, .188]], H), line(1.6, [[.078, -.135], [.1, -.1], [.12, -.035], [.12, .035], [.104, .1], [.06, .145], [0, .16]], Q), line(1.51, [[.03, -.128], [.075, -.112], [.125, -.05], [.14, .025], [.118, .095], [.066, .135], [0, .145]], { chest: 1 })], .02, oil, deep);
    S.chunk([[0, 1.892, -.18], [.04, 1.858, -.13], [.06, 1.862, -.055], [.062, 1.862, .02], [.052, 1.852, .075], [.03, 1.844, .115], [0, 1.842, .135], [-.03, 1.844, .115], [-.052, 1.852, .075], [-.062, 1.862, .02], [-.06, 1.862, -.055], [-.04, 1.858, -.13], [0, 1.9, -.06], [0, 1.88, .05], [0, 1.835, 0]], [[0, 1, 12], [1, 2, 12], [2, 3, 12], [3, 13, 12], [3, 4, 13], [4, 5, 13], [5, 6, 13], [6, 7, 13], [7, 8, 13], [8, 9, 13], [9, 12, 13], [9, 10, 12], [10, 11, 12], [11, 0, 12], ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => [(i + 1) % 12, i, 14])], [...Array(14).fill(oil), ...Array(12).fill(deep)], H);
  },
};

const made = {}, figure = look => made[look] ??= (() => { const S = new Sculpt(); LOOKS[look](S); for (const s of ['R']) { flashlight(S, s, 0x23262f, 0xe0ab45); pistol(S, s, 0x59657a, 0x6b4030); } return new Figure(S, TREE); })();
const V = (x, y, z) => new THREE.Vector3(x, y, z), ease = t => t * t * (3 - 2 * t), DOWN = V(0, -1, 0), FWD = V(0, 0, -1);

export class Guard extends Body {
  constructor(mats, shadow = false, look = Guard.look) { super(figure(look), mats, shadow); this.last = ''; }
  // Turns a bone so its own down points one way and its own front as near another way as it can. Both in the guard's space.
  turn(bone, down, front) {
    const y = down.clone().normalize().negate(), x = down.clone().cross(front).normalize(), z = x.clone().cross(y), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    bone.parent.updateWorldMatrix(true, false); bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); bone.updateMatrixWorld(true);
  }
  // Bends an arm or a leg so its end is at a point. toward is where the elbow or knee sticks out, so it can never bend backward.
  limb(top, low, end, to, toward, knee) {
    const a = low.home.length(), b = end.home.length(); top.parent.updateWorldMatrix(true, false); const from = top.position.clone().applyMatrix4(top.parent.matrixWorld);
    const dir = to.clone().sub(from), d = Math.max(.2, Math.min(dir.length(), a + b - .004)); dir.normalize(); const out = toward.clone().addScaledVector(dir, -toward.dot(dir)).normalize(), along = (a * a - b * b + d * d) / (2 * d), up = Math.sqrt(Math.max(0, a * a - along * along));
    const upper = dir.clone().multiplyScalar(along).addScaledVector(out, up), lower = dir.clone().multiplyScalar(d).sub(upper), front = knee ? out : out.clone().negate();
    this.turn(top, upper, front); this.turn(low, lower, front);
  }
  // q is a guard or a heard picture of one: { x, z, yaw, steps, gait, light, down, downFor, aim, fire, wary, scared, hit, held, glance, talk, t }.
  // Everything but x, z and yaw is optional. aim, wary, scared, hit and held go from 0 to 1. floor is the height of the floor,
  // room is 1, or less when a wall close ahead means the flashlight arm has to pull in.
  pose(q, floor = 0, room = 1) {
    this.position.set(q.x, floor, q.z); this.rotation.set(0, q.yaw, 0);
    const key = [q.steps, q.gait, q.light, q.down, q.downFor, q.aim, q.fire, q.wary, q.scared, q.hit, q.held, q.glance, q.talk, q.wary || q.scared || q.held || q.talk ? q.t : 0, room].join(); if (key === this.last) return; this.last = key;
    const B = this.b, { gait = 0, steps = 0, aim = 0, fire = 0, wary = 0, scared = 0, hit = 0, held = 0, glance = 0, talk = 0, t = 0 } = q; for (const n in B) { B[n].position.copy(B[n].home); B[n].quaternion.identity(); }
    if (q.down) this.lie(q.downFor ?? 9); else {
      const turn = steps * Math.PI, c = Math.cos(turn), g = gait, low = .02 + .05 * wary + .09 * scared + .05 * held + .02 * aim, shake = scared * Math.sin(t * 47) * .006;
      B.hips.position.y += -low - .035 * g * c * c; B.hips.position.x = -Math.sin(turn) * .022 * g + shake; B.hips.position.z = .05 * scared + .05 * held - .02 * wary;
      B.hips.rotation.set(-.03 * g, c * .12 * g - .25 * aim * (1 - g), Math.sin(turn) * .035 * g);
      B.spine.rotation.set(-.05 * g - .12 * wary + .16 * scared + .16 * held - .05 * aim + .12 * hit, -c * .1 * g, -Math.sin(turn) * .03 * g);
      B.chest.rotation.set(-.04 * g - .1 * wary + .1 * scared + .22 * held + .03 - .05 * aim + .2 * hit, -c * .13 * g + (q.light ? .16 : 0) + .1 * aim, .12 * hit);
      const scan = glance + wary * Math.sin(t * 1.7) * .55; B.neck.rotation.set(-.08 * wary + .05 * scared, scan * .4, 0); B.head.rotation.set(.1 * g + .1 * wary - .16 * scared + .4 * held + .1 * aim, scan * .6 - (q.light ? .12 : 0) + .1 * aim, .08 * wary);
      B.clavL.rotation.z = -.12 * (scared + held) - .05 * wary; B.clavR.rotation.z = .12 * (scared + held) + .05 * wary;
      this.rig.updateMatrixWorld(true);
      for (const [s, k] of [['L', -1], ['R', 1]]) {
        // The foot: flat and moving back while it holds the weight, then up and forward through the air.
        const u = ((steps + (k > 0 ? 1 : 0)) % 2 + 2) % 2, air = u > 1, f = air ? -Math.cos((u - 1) * Math.PI) : 1 - 2 * u, up = air ? Math.sin((u - 1) * Math.PI) : 0, wide = .1 + .05 * scared + .03 * aim + .05 * held + .02 * wary;
        const still = 1 - g, z = -f * .4 * g + still * k * (.06 + .1 * aim + .1 * wary - .16 * scared), tip = g * ((air ? -.75 * (1 - (u - 1)) ** 1.5 * Math.min(1, .4 + (2 - u)) : -.6 * Math.max(0, u - .62) / .38) + (air ? .32 * Math.max(0, u - 1.55) / .45 : .32 * Math.max(0, 1 - u / .18)));
        const heel = Math.max(0, -tip), toe = Math.max(0, tip), at = V(k * wide * (1 - .25 * g), .1 + Math.sin(heel) * .13 + Math.sin(toe) * .07 + up * .07 * g, z + .01 - (1 - Math.cos(heel)) * .12);
        this.limb(B['thigh' + s], B['shin' + s], B['foot' + s], at, V(k * .12, 0, -1), true); const out = -k * .13; const ahead = V(-Math.sin(out), 0, -Math.cos(out)); this.turn(B['foot' + s], V(0, -Math.cos(tip), 0).addScaledVector(ahead, Math.sin(tip)), ahead.multiplyScalar(Math.cos(tip)).add(V(0, Math.sin(tip), 0)));
        B['toe' + s].rotation.x = heel * .8 * (air ? Math.max(0, 1 - (u - 1) * 3) : 1);
        // coat tails: the front is pushed by a leg going forward, the back by one going back
        const knee = B['shin' + s].getWorldPosition(V(0, 0, 0)).sub(B['thigh' + s].getWorldPosition(V(0, 0, 0))), lean = Math.atan2(-knee.z, -knee.y); B['tailF' + s].rotation.x = Math.max(.02, lean * .85) - B.hips.rotation.x; B['tailB' + s].rotation.x = Math.min(-.02, lean * .9) - B.hips.rotation.x;
        this.arm(s, k, q, { g, c, aim, fire, wary, scared, held, talk, t, room });
      }
    }
    if (q.light && !q.down || aim > .01 || q.armed) this.grip('R', .95); this.hide.clear(); if (!q.light) this.hide.add('torch'); if (q.light || !(aim > .01 || q.armed)) this.hide.add('gun'); this.bend();
  }
  grip(s, amount, k = s === 'R' ? -1 : 1) { this.b['curl' + s].rotation.z = k * 1.45 * amount; this.b['tip' + s].rotation.z = k * 1.55 * amount; }
  arm(s, k, q, m) {
    const B = this.b, A = B['arm' + s], F = B['fore' + s], H = B['hand' + s], torch = q.light && k > 0;
    // arms swing against the legs, elbows loose
    const swing = k * m.c * m.g; A.rotation.set(swing * .5 + .02 + .1 * m.wary, 0, k * (.1 + .05 * m.wary)); F.rotation.x = .3 + .25 * Math.max(0, swing) + .5 * m.wary; H.rotation.set(-.08, 0, -k * .06); this.grip(s, .38 + .2 * m.wary);
    let to = null, out, down, front, much = 0;
    const want = (p, elbow, d, f, amount) => { if (amount <= .01) return; to = p; out = elbow; down = d; front = f; much = amount; };
    if (torch) want(V(.36 * m.room + .16 * (1 - m.room), 1.19 - m.g * .008 * Math.abs(m.c), -.56 * m.room - .1 * (1 - m.room)), V(.55, -.6, .5), V(-.05, -.93, -.36), V(.03, .1, -1), 1);
    if (m.aim && !torch) { const kick = m.fire * .05; want(k > 0 ? V(.035, 1.42 + kick, -.5 + kick) : V(-.012, 1.39 + kick, -.53 + kick), V(k * .7, -.7, 0), V(k > 0 ? 0 : .5, -.04 + m.fire * .3, -1), k > 0 ? V(0, 1, m.fire * .3) : V(.25, 1, .2), ease(m.aim)); if (k < 0) this.grip(s, .8 * m.aim); }
    if (m.scared && !torch) want(V(k * .13, 1.56 + (k > 0 ? .04 : -.08), -.3), V(k * .9, -.5, .1), V(-k * .15, .9, -.4), V(-k * 1, .1, 0), ease(m.scared)), this.grip(s, .12);
    if (m.held) want(V(k * .07, 1.44 + Math.sin(m.t * 21 + k) * .02, -.15), V(k, -.35, -.1), V(-k * .8, .5, .1), V(0, .9, -.2), ease(m.held)), this.grip(s, .7);
    if (m.talk && k < 0) want(V(-.26 + Math.sin(m.t * 5) * .05, 1.2 + Math.sin(m.t * 7.3) * .06, -.36), V(-.6, -.7, .3), V(-.2, .5, -.8), V(.6, .7, 0), ease(m.talk)), this.grip(s, .2);
    if (!to) return;
    const bones = [A, F, H], loose = bones.map(b => b.quaternion.clone()); this.rig.updateMatrixWorld(true); this.limb(A, F, H, to, out); this.turn(H, down, front);
    if (much < 1) bones.forEach((b, i) => b.quaternion.copy(loose[i].slerp(b.quaternion, much)));
  }
  // Falls and stays down: the knees give, the body turns and drops onto its back. s is seconds since the hit.
  lie(s) {
    const B = this.b, a = ease(clamp(s / .28)), f = clamp((s - .14) / .5) ** 1.8, land = clamp((s - .64) / .25), thud = Math.sin(land * Math.PI) * .05, set = (b, x, y = 0, z = 0) => B[b].rotation.set(x, y, z), to = (p, r, k) => p + (r - p) * k;
    B.hips.position.set(0, to(.95 - .3 * a, .125 + thud, f), .1 * a + .15 * f); set('hips', to(-.1 * a, 1.5, f), .1 * f, .12 * f); set('spine', to(.35 * a, .06, f), .1 * f, .05 * f); set('chest', to(.3 * a, -.02 - thud * 2, f), .06 * f, .1 * f); set('neck', to(-.3 * a, .1, f), .2 * f); set('head', to(-.4 * a, .12, f), .75 * f, .1 * f);
    set('thighL', to(.95 * a, .55 + thud, f), 0, -.22 * f); set('shinL', to(-1.5 * a, -1.05, f)); set('footL', -.45 * f, .2 * f); set('thighR', to(.6 * a, -.02, f), -.3 * f, .3 * f); set('shinR', to(-1.3 * a, -.12, f)); set('footR', -.5 * f, -.5 * f);
    set('armL', to(.2 * a, -.12, f), 1.5 * f, to(-.4 * a, -1.9, f)); set('foreL', to(.7 * a, .8, f), 0, 0); set('armR', to(.5 * a, -.16, f), 1.4 * f, to(.3 * a, .8, f)); set('foreR', to(1.2 * a, .5, f), 0, 0); set('handL', -.2, 0, .3); set('handR', -.2, 0, -.3); this.grip('L', .35); this.grip('R', .4);
    for (const n of ['tailFL', 'tailFR']) set(n, .12 * f); for (const n of ['tailBL', 'tailBR']) set(n, .02 * f); set('tailFL', .4 * f);
  }
}
Guard.look = 'watch';
