// The guard: one sculpted figure with real joints. Faces -z. pose() is the only thing the game calls.
import * as THREE from 'three';
import { Sculpt, Figure, Body, half, round } from './sculpt.mjs';

const TREE = {
  hips: [null, 0, .98, 0], spine: ['hips', 0, 1.1, .01], chest: ['spine', 0, 1.27, .015], neck: ['chest', 0, 1.5, .02], head: ['neck', 0, 1.575, .005],
  tailFL: ['hips', -.08, 1, 0], tailFR: ['hips', .08, 1, 0], tailBL: ['hips', -.08, 1, 0], tailBR: ['hips', .08, 1, 0],
};
for (const [s, k] of [['L', -1], ['R', 1]]) Object.assign(TREE, {
  ['clav' + s]: ['chest', k * .07, 1.44, .01], ['arm' + s]: ['clav' + s, k * .25, 1.425, .01], ['fore' + s]: ['arm' + s, k * .262, 1.14, .012], ['hand' + s]: ['fore' + s, k * .262, .885, 0], ['curl' + s]: ['hand' + s, k * .262, .795, 0], ['tip' + s]: ['curl' + s, k * .262, .75, 0],
  ['thigh' + s]: ['hips', k * .1, .95, 0], ['shin' + s]: ['thigh' + s, k * .105, .53, -.005], ['foot' + s]: ['shin' + s, k * .105, .1, .01], ['toe' + s]: ['foot' + s, k * .105, .03, -.1],
});
const COAT = 0x31528f, CAPE = 0x3b61a6, LINING = 0x18203a, RED = 0xd1432f, REDIN = 0x7a221c, LEATHER = 0x3a2626, LEG = 0x232b45, SKIN = 0xdd9a70, SHADE = 0x6b3d30, BEARD = 0x33211f, BRASS = 0xe8b248;
const mix = (a, b, t) => ({ [a]: 1 - t, [b]: t }), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// A sheet of cloth with an inside and an outside. Each ring is one row of points along the sheet, top row first.
function cloth(S, rows, thick, color, inside, wrap) {
  const all = wrap ? rows.map(r => ({ on: r.on, pts: [...r.pts, ...r.pts.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])] })) : rows, on = (r, p) => typeof r.on === 'function' ? r.on(p) : r.on;
  const out = all.map(r => r.pts.map(p => S.point(p, on(r, p)))), inn = all.map(r => r.pts.map(([x, y, z]) => { const l = Math.hypot(x, z) || 1; return S.point([x - x / l * thick, y, z - z / l * thick], on(r, [x, y, z])); })), q = [], n = out[0].length, m = out.length;
  for (let i = 0; i < m - 1; i++) { for (let j = 0; j < n - 1; j++) q.push([out[i][j], out[i][j + 1], out[i + 1][j + 1], out[i + 1][j], color], [inn[i + 1][j], inn[i + 1][j + 1], inn[i][j + 1], inn[i][j], inside]); q.push([out[i][0], out[i + 1][0], inn[i + 1][0], inn[i][0], color], [out[i + 1][n - 1], out[i][n - 1], inn[i][n - 1], inn[i + 1][n - 1], color]); }
  for (let j = 0; j < n - 1; j++) q.push([out[0][j + 1], out[0][j], inn[0][j], inn[0][j + 1], color], [out[m - 1][j], out[m - 1][j + 1], inn[m - 1][j + 1], inn[m - 1][j], color]);
  S.solid(q);
}
const row = (y, pts, on) => ({ on, pts: pts.map(([x, z, up = 0]) => [x, y + up, z]) });

function head(S) {
  const on = { head: 1 };
  S.loft([half(1.46, [[0, -.05], [.045, -.035], [.06, .015], [.045, .065], [0, .075]], { chest: 1 }), half(1.6, [[0, -.045], [.042, -.03], [.055, .01], [.042, .055], [0, .065]], on)], SHADE);
  // a few big planes: jaw, cheeks, and a band across the eyes that the brim keeps in shadow
  S.loft([half(1.56, [[0, -.07], [.032, -.06], [.045, 0], [.034, .05], [0, .06]], on), half(1.572, [[0, -.128], [.036, -.108], [.062, -.012], [.046, .062], [0, .078]], on), half(1.622, [[0, -.12], [.044, -.1], [.077, -.008], [.056, .08], [0, .1]], on), half(1.672, [[0, -.104], [.056, -.096], [.086, -.014], [.062, .088], [0, .112]], on), half(1.722, [[0, -.112], [.05, -.102], [.084, -.016], [.06, .088], [0, .112]], on), half(1.79, [[0, -.08], [.035, -.07], [.06, 0], [.04, .07], [0, .08]], on)],
    (i, j) => { const s = Math.min(j, 7 - j); return s > 1 ? BEARD : i < 2 || i === 2 && s === 1 ? BEARD : i === 3 ? SHADE : SKIN; });
  S.chunk([[0, 1.712, -.104], [-.026, 1.632, -.105], [.026, 1.632, -.105], [0, 1.64, -.165], [0, 1.67, -.08]], [[0, 3, 1], [0, 2, 3], [1, 3, 2], [0, 1, 4], [0, 4, 2], [1, 2, 4]], SKIN, on);
  for (const s of [-1, 1]) S.chunk([[s * .08, 1.7, -.014], [s * .078, 1.64, -.008], [s * .104, 1.706, .014], [s * .078, 1.67, .03]], [[0, 1, 2], [1, 3, 2], [0, 2, 3], [0, 3, 1]], SKIN, on);
  const cap = (y, w, f, b, t = 0) => half(y, [[0, -f, t], [w * .72, -f * .72, t * .7], [w, 0, 0], [w * .7, b * .72, -t * .7], [0, b, -t]], on);
  S.loft([cap(1.716, .1, .13, .124), cap(1.765, .102, .132, .126, .004)], RED); S.loft([cap(1.762, .1, .13, .124, .004), cap(1.82, .158, .19, .168, .03), { ...cap(1.856, .1, .115, .115, .024), tip: [0, 1.862, 0] }], i => i ? CAPE : COAT);
  S.chunk([[-.098, 1.73, -.07], [-.05, 1.738, -.128], [.05, 1.738, -.128], [.098, 1.73, -.07], [-.072, 1.694, -.168], [0, 1.682, -.215], [.072, 1.694, -.168], [0, 1.722, -.08]], [[0, 1, 4], [1, 2, 5], [1, 5, 4], [2, 6, 5], [2, 3, 6], [0, 4, 7], [4, 5, 7], [5, 6, 7], [6, 3, 7], [0, 7, 1], [1, 7, 2], [2, 7, 3]], 0x1b1d2c, on);
  S.chunk([[0, 1.835, -.178], [.022, 1.808, -.168], [0, 1.774, -.142], [-.022, 1.808, -.168], [0, 1.806, -.188], [0, 1.806, -.12]], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [1, 0, 5], [2, 1, 5], [3, 2, 5], [0, 3, 5]], BRASS, on);
}
// A thick glove: a palm, the fingers as one block that really closes, and a thumb.
function hand(S, s) {
  const k = s === 'R' ? 1 : -1, x = k * .262, H = { ['hand' + s]: 1 }, C = { ['curl' + s]: 1 }, T = { ['tip' + s]: 1 };
  const r = (y, w, f, b, on, dx = 0) => ({ on, pts: [[x + k * (dx + w), y, -f * .55], [x + k * (dx + w * .8), y, b * .8], [x + k * dx, y, b], [x + k * (dx - w), y, b * .6], [x + k * (dx - w), y, -f * .6], [x + k * dx, y, -f]] });
  S.loft([r(.905, .026, .032, .03, H), r(.86, .031, .048, .042, H), r(.795, .025, .05, .046, mix('hand' + s, 'curl' + s, .5)), r(.75, .021, .046, .043, mix('curl' + s, 'tip' + s, .5)), r(.695, .013, .034, .032, T, -.004)], LEATHER);
  S.loft([round([x - k * .004, .875, -.03], [.02, .02], H, 4), round([x - k * .024, .835, -.066], [.017, .018], H, 4), round([x - k * .036, .785, -.068], [.01, .011], H, 4)], LEATHER);
}
function arm(S, s) {
  const k = s === 'R' ? 1 : -1, A = 'arm' + s, F = 'fore' + s, R = (y, w, f, b, on, dx = 0, tilt = 0) => round([k * (.255 + dx), y, .012], [w, f, b], on, 6, .5, tilt);
  S.loft([R(1.455, .04, .04, .045, mix('clav' + s, A, .5), -.05, -k * .5), R(1.38, .062, .062, .066, { [A]: 1 }, -.006, -k * .2), R(1.2, .056, .056, .06, mix(A, F, .06), .004), R(1.14, .054, .048, .062, mix(A, F, .5), .007), R(1.08, .056, .06, .054, mix(A, F, .94), .007), R(.94, .054, .056, .05, { [F]: 1 }, .007)], COAT);
  S.loft([R(.965, .058, .06, .056, { [F]: 1 }, .007), R(.895, .066, .068, .062, { [F]: 1 }, .007)], RED); hand(S, s);
}
function leg(S, s) {
  const k = s === 'R' ? 1 : -1, T = 'thigh' + s, N = 'shin' + s, F = 'foot' + s, x = k * .105, R = (y, w, f, b, on, z = 0) => round([x, y, z], [w, f, b], on, 6, .5);
  S.loft([R(.95, .055, .06, .065, mix('hips', T, .5)), R(.8, .062, .066, .068, { [T]: 1 }), R(.6, .05, .06, .05, mix(T, N, .06)), R(.53, .048, .064, .044, mix(T, N, .5)), R(.46, .046, .05, .05, { [N]: 1 }), R(.4, .046, .046, .052, { [N]: 1 })], LEG);
  // a tall boot: wide mouth, narrow ankle, and a foot that bends at the toes
  S.loft([R(.45, .066, .068, .08, { [N]: 1 }, .004), R(.41, .06, .058, .074, { [N]: 1 }, .004), R(.14, .043, .046, .05, mix(N, F, .3), .01), R(.07, .046, .07, .056, { [F]: 1 }, .01)], i => i ? LEATHER : 0x6a4236);
  const f = (z, w, top, on) => ({ on, pts: [[-w, .012], [-w * 1.04, .036], [-w * .5, top], [w * .5, top], [w * 1.04, .036], [w, .012]].map(([a, b]) => [x + a + k * Math.max(0, -z - .04) * .12, b, z]) });
  S.loft([f(.08, .036, .1, { [F]: 1 }), f(-.02, .046, .14, { [F]: 1 }), f(-.125, .054, .078, mix(F, 'toe' + s, .5)), f(-.215, .026, .042, { ['toe' + s]: 1 })], LEATHER);
  const sole = (z, w, on) => ({ on, pts: f(z, w, 0, on).pts.map(([a, , c], i) => [a, i === 0 || i === 5 ? 0 : i === 1 || i === 4 ? .02 : .024, c]) });
  S.loft([sole(.088, .04, { [F]: 1 }), sole(-.02, .05, { [F]: 1 }), sole(-.125, .059, mix(F, 'toe' + s, .5)), sole(-.225, .028, { ['toe' + s]: 1 })], 0x15111a);
}
function build(S) {
  head(S); for (const s of 'LR') { leg(S, s); arm(S, s); }
  S.loft([half(.93, [[0, -.09], [.09, -.085], [.125, 0], [.08, .08], [0, .085]], { hips: 1 }), half(1.06, [[0, -.108], [.075, -.1], [.13, 0], [.078, .09], [0, .094]], mix('hips', 'spine', .6)), half(1.2, [[0, -.138], [.1, -.122], [.178, 0], [.105, .112], [0, .115]], mix('spine', 'chest', .5)), half(1.345, [[0, -.17], [.12, -.15], [.232, 0], [.135, .126], [0, .126]], { chest: 1 }), half(1.45, [[0, -.105], [.1, -.092], [.215, .01], [.11, .11], [0, .12]], { chest: 1 }), half(1.52, [[0, -.05], [.05, -.045], [.085, .015], [.05, .075], [0, .085]], { chest: 1 })], (i, j) => i === 0 ? LINING : COAT);
  // The skirt is two panels, one a leg, so it opens at the front and back when they walk.
  for (const k of [-1, 1]) {
    const s = k > 0 ? 'R' : 'L', hang = t => ([, , z]) => { const f = clamp(.5 - z / .2); return { hips: 1 - t + 1e-6, ['tailF' + s]: t * f, ['tailB' + s]: t * (1 - f) }; }, r = (y, t, pts) => row(y, pts.map(([x, z, up]) => [k * x, z, up]), hang(t));
    cloth(S, [r(1.07, 0, [[-.012, -.112], [.08, -.104], [.134, 0], [.08, .094], [-.012, .099]]), r(.9, .7, [[-.016, -.136], [.105, -.142], [.205, 0], [.11, .128], [-.012, .128]]), r(.39, 1, [[.01, -.2, .07], [.18, -.27, .02], [.33, .01, -.01], [.19, .26, -.03], [.004, .23, .05]])], .014, COAT, LINING);
  }
  S.loft([half(1.035, [[0, -.128], [.088, -.118], [.15, 0], [.088, .108], [0, .113]], mix('hips', 'spine', .4)), half(1.1, [[0, -.13], [.09, -.118], [.152, 0], [.09, .11], [0, .114]], mix('hips', 'spine', .8))], LEATHER);
  S.slab([0, 1.067, -.133], [.032, .034], [.032, .034], .01, BRASS, mix('hips', 'spine', .6));
  for (const k of [-1, 1]) S.chunk([[k * .004, 1.11, -.125], [k * .135, 1.36, -.172], [k * .1, 1.475, -.115], [k * .02, 1.5, -.085], [k * .022, 1.33, -.186], [k * .06, 1.35, -.08]], [[0, 1, 4], [1, 2, 3, 4], [1, 0, 5], [2, 1, 5], [3, 2, 5], [4, 3, 5], [0, 4, 5]], CAPE, { chest: 1 });
  // A short cape over the shoulders hides where the sleeves start, and lifts with the arms.
  const drape = t => ([x]) => { const r = clamp((Math.abs(x) - .12) / .18) * t; return { chest: 1 - r + 1e-6, ['arm' + (x > 0 ? 'R' : 'L')]: r }; };
  cloth(S, [row(1.525, [[.05, -.075], [.085, -.045], [.105, .015], [.07, .085], [0, .1]], { chest: 1 }), row(1.468, [[.09, -.15], [.18, -.118], [.3, .012, -.008], [.18, .135], [0, .155]], drape(.5)), row(1.37, [[.11, -.178, .02], [.212, -.165], [.35, .012, -.008], [.2, .168, -.02], [0, .18, -.04]], drape(.85)), row(1.24, [[.13, -.2, .05], [.24, -.205, 0], [.39, .012, -.03], [.22, .205, -.05], [0, .205, -.1]], drape(.95))], .018, CAPE, LINING, true);
  const N = mix('chest', 'neck', .3); cloth(S, [row(1.63, [[.05, -.142, -.05], [.12, -.085, -.01], [.142, .02, .015], [.088, .115, .03], [0, .135, .035]], N), row(1.49, [[.034, -.108, .022], [.085, -.07, .02], [.108, .015, .012], [.07, .09, .012], [0, .106, .012]], N)], .018, RED, REDIN, true);
}

const AIM = [1.293, -.54], AXIS = .6;                                            // how far the flashlight lies across the fist
function flashlight(S, s) {
  const x = (s === 'R' ? 1 : -1) * .213, on = { ['hand' + s]: 1 }, R = (z, r) => ({ on, pts: Array.from({ length: 6 }, (_, i) => { const a = (i + .5) / 6 * 6.2832, Y = Math.sin(a) * r, c = Math.cos(-AXIS), n = Math.sin(-AXIS); return [x + Math.cos(a) * r, .8 + Y * c - z * n, z * c + Y * n]; }) });
  S.tag = 'torch'; S.loft([R(.12, .017), R(.105, .023), R(-.15, .022), R(-.19, .042), R(-.27, .05), R(-.278, .042)], i => i === 3 ? BRASS : i === 4 ? 0xfff3cf : 0x2a2f3d); S.tag = '';
}
function pistol(S, s) {                                    // the barrel points where the fingers would, the grip sits in the fist
  const x = (s === 'R' ? 1 : -1) * .216, tag = 'gun' + s, on = { ['hand' + s]: 1 }, box = (y0, y1, z0, z1, w, hex) => S.chunk([[x - w, y0, z0], [x + w, y0, z0], [x + w, y0, z1], [x - w, y0, z1], [x - w * .8, y1, z0], [x + w * .8, y1, z0], [x + w * .8, y1, z1], [x - w * .8, y1, z1]], [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], hex, on);
  S.tag = tag; box(.88, .62, -.115, -.066, .018, 0x66748c); box(.86, .68, -.07, -.045, .014, 0x2b3344); box(.85, .8, -.06, .07, .016, 0x9a5530); S.tag = '';
}

let made; const figure = () => made ??= (() => { const S = new Sculpt(); S.paint = .34; build(S); flashlight(S, 'R'); pistol(S, 'R'); pistol(S, 'L'); return new Figure(S, TREE); })();
const V = (x, y, z) => new THREE.Vector3(x, y, z), ease = t => t * t * (3 - 2 * t), DOWN = V(0, -1, 0), FWD = V(0, 0, -1);

export class Guard extends Body {
  constructor(mats, shadow = false) { super(figure(), mats, shadow); this.last = ''; }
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
  // q is a guard or a heard picture of one: { x, z, yaw, steps, gait, light, down, downFor, aim, fire, wary, scared, hit, held, glance, talk, t, struck, blow }.
  // struck is seconds since a blow to the head, blow the way the one who swung was facing: the head snaps to their left.
  // Everything but x, z and yaw is optional. aim, wary, scared, hit and held go from 0 to 1. floor is the height of the floor,
  // room is 1, or less when a wall close ahead means the flashlight arm has to pull in.
  pose(q, floor = 0, room = 1) {
    this.position.set(q.x, floor, q.z); this.rotation.set(0, q.yaw, 0);
    const key = [q.steps, q.gait, q.light, q.down, q.downFor, q.aim, q.fire, q.wary, q.scared, q.hit, q.held, q.glance, q.talk, q.struck < .5 ? q.struck : 9, q.wary || q.scared || q.held || q.talk ? q.t : 0, room].join(); if (key === this.last) return; this.last = key;
    const B = this.b, { gait = 0, steps = 0, aim = 0, fire = 0, wary = 0, scared = 0, hit = 0, held = 0, glance = 0, talk = 0, t = 0 } = q; for (const n in B) { B[n].position.copy(B[n].home); B[n].quaternion.identity(); }
    if (q.down) this.lie(q.downFor ?? 9); else {
      const turn = steps * Math.PI, c = Math.cos(turn), g = gait, low = .02 + .05 * wary + .09 * scared + .05 * held + .02 * aim, shake = scared * Math.sin(t * 47) * .006;
      B.hips.position.y += -low - .035 * g * c * c; B.hips.position.x = -Math.sin(turn) * .022 * g + shake; B.hips.position.z = .05 * scared + .05 * held - .02 * wary;
      B.hips.rotation.set(-.03 * g, c * .12 * g - .1 * aim * (1 - g), Math.sin(turn) * .035 * g);
      B.spine.rotation.set(-.06 - .05 * g - .12 * wary + .16 * scared + .16 * held - .05 * aim + .12 * hit, -c * .1 * g, -Math.sin(turn) * .03 * g);
      B.chest.rotation.set(-.04 * g - .1 * wary + .1 * scared + .22 * held + .03 - .05 * aim + .2 * hit, -c * .13 * g + (q.light ? .16 - .22 * aim : 0) + .1 * aim, .12 * hit);
      const scan = glance + wary * Math.sin(t * 1.7) * .55; B.neck.rotation.set(-.07 - .08 * wary + .05 * scared, scan * .4, 0); B.head.rotation.set(.1 + .1 * g + .1 * wary - .16 * scared + .4 * held + .1 * aim, scan * .6 - (q.light ? .12 : 0) + .1 * aim, .08 * wary);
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
        const knee = B['shin' + s].getWorldPosition(V(0, 0, 0)).sub(B['thigh' + s].getWorldPosition(V(0, 0, 0))), lean = Math.atan2(-knee.z, -knee.y); B['tailF' + s].rotation.x = Math.max(.02, lean * .95) - B.hips.rotation.x; B['tailB' + s].rotation.x = Math.min(-.02, lean * .9) - B.hips.rotation.x;
        this.arm(s, k, q, { g, c, aim, fire, wary, scared, held, talk, t, room });
      }
    }
    if (q.struck < .5) {
      const s = q.struck, snap = Math.min(1, s / .05) * (1 - ease(clamp((s - .08) / .4))), way = q.blow - q.yaw, x = -Math.cos(way), z = Math.sin(way);
      for (const [n, k] of [['neck', .5], ['head', .45], ['chest', .16], ['spine', .1]]) { B[n].rotation.x += z * k * snap; B[n].rotation.z -= x * k * snap; } B.head.rotation.y += .5 * snap;
    }
    // The pistol is in the right hand, or in the left when the right one has the flashlight. They keep hold of it while dying.
    const gun = (aim > .01 || q.armed) && !(held > .3), side = q.light ? 'L' : 'R'; if (gun) this.grip(side, .95); if (q.light && !q.down) this.grip('R', .95);
    this.hide.clear(); if (!q.light) this.hide.add('torch'); for (const s of 'LR') if (!gun || s !== side) this.hide.add('gun' + s); this.bend();
  }
  grip(s, amount, k = s === 'R' ? -1 : 1) { this.b['curl' + s].rotation.z = k * 1.45 * amount; this.b['tip' + s].rotation.z = k * 1.55 * amount; }
  arm(s, k, q, m) {
    const B = this.b, A = B['arm' + s], F = B['fore' + s], H = B['hand' + s], torch = q.light && k > 0;
    // arms swing against the legs, elbows loose
    const swing = k * m.c * m.g; A.rotation.set(swing * .5 + .02 + .1 * m.wary, 0, k * (.1 + .05 * m.wary)); F.rotation.x = .3 + .25 * Math.max(0, swing) + .5 * m.wary; H.rotation.set(-.08, 0, -k * .06); this.grip(s, .38 + .2 * m.wary);
    let to = null, out, down, front, much = 0;
    const want = (p, elbow, d, f, amount) => { if (amount <= .01) return; to = p; out = elbow; down = d; front = f; much = amount; };
    if (torch) want(V(.37 * m.room + .18 * (1 - m.room), 1.215 - m.g * .008 * Math.abs(m.c), -.47 * m.room - .05 * (1 - m.room)), V(.6, -.5, .6), V(-.03, -Math.cos(AXIS), -Math.sin(AXIS)), V(.0, Math.sin(AXIS), -Math.cos(AXIS)), 1);
    // Aiming puts the muzzle 1.4 high and .8 ahead: in the middle with both hands on it, or .24 to the left beside the flashlight.
    if (m.aim && !torch) {
      const kick = m.fire * .05, one = q.light; if (k > 0 || one) want(V(one ? -.283 : .035, AIM[0] + kick, AIM[1] + kick), V(k * .7, -.7, 0), V(0, m.fire * .3, -1), V(0, 1, m.fire * .3), ease(m.aim));
      else { want(V(-.012, AIM[0] - .03 + kick, AIM[1] - .03 + kick), V(-.7, -.7, 0), V(.5, -.04 + m.fire * .3, -1), V(.25, 1, .2), ease(m.aim)); this.grip(s, .8 * m.aim); }
    }
    if (m.scared && !torch) want(V(k * .13, 1.56 + (k > 0 ? .04 : -.08), -.3), V(k * .9, -.5, .1), V(-k * .15, .9, -.4), V(-k * 1, .1, 0), ease(m.scared)), this.grip(s, .12);
    if (m.held && !torch) want(V(k * .07, 1.44 + Math.sin(m.t * 21 + k) * .02, -.15), V(k, -.35, -.1), V(-k * .8, .5, .1), V(0, .9, -.2), ease(m.held)), this.grip(s, .7);
    if (m.talk && k < 0) want(V(-.26 + Math.sin(m.t * 5) * .05, 1.2 + Math.sin(m.t * 7.3) * .06, -.36), V(-.6, -.7, .3), V(-.2, .5, -.8), V(.6, .7, 0), ease(m.talk)), this.grip(s, .2);
    if (!to) return;
    const bones = [A, F, H], loose = bones.map(b => b.quaternion.clone()); this.rig.updateMatrixWorld(true); this.limb(A, F, H, to, out); this.turn(H, down, front);
    if (much < 1) bones.forEach((b, i) => b.quaternion.copy(loose[i].slerp(b.quaternion, much)));
  }
  // Falls and stays down: the knees give, the body turns and drops onto its back. s is seconds since the hit.
  lie(s) {
    const B = this.b, a = ease(clamp(s / .28)), f = clamp((s - .14) / .5) ** 1.8, land = clamp((s - .64) / .25), thud = Math.sin(land * Math.PI) * .05, set = (b, x, y = 0, z = 0) => B[b].rotation.set(x, y, z), to = (p, r, k) => p + (r - p) * k;
    B.hips.position.set(0, to(.98 - .3 * a, .125 + thud, f), .1 * a + .15 * f); set('hips', to(-.1 * a, 1.5, f), .1 * f, .12 * f); set('spine', to(.35 * a, .06, f), .1 * f, .05 * f); set('chest', to(.3 * a, -.02 - thud * 2, f), .06 * f, .1 * f); set('neck', to(-.3 * a, .1, f), .2 * f); set('head', to(-.4 * a, .12, f), .75 * f, .1 * f);
    this.rig.updateMatrixWorld(true);
    // Feet and hands are put on the floor, wherever the body is by then.
    for (const [n, k] of [['L', -1], ['R', 1]]) {
      const foot = V(k * to(.11, k < 0 ? .2 : .26, f), .1, k < 0 ? to(0, -.44, f) : to(-.04, -.6, f)); this.limb(B['thigh' + n], B['shin' + n], B['foot' + n], foot, V(k * (.2 + .7 * f), .7 * f, f - 1), true); const flat = k < 0 ? 0 : f; this.turn(B['foot' + n], V(k * .7 * f, -1 + flat * .9, -flat), V(k * .5 * f, flat, -1 + flat * .6));
      const knee = B['shin' + n].getWorldPosition(V(0, 0, 0)).sub(B['thigh' + n].getWorldPosition(V(0, 0, 0))), swing = this.b.hips.rotation.x, lean = Math.atan2(-knee.z, -knee.y) - swing; set('tailF' + n, Math.max(.02, Math.min(to(.75, .42, f), lean * .9))); set('tailB' + n, to(Math.min(0, lean), .03, f));
      const wind = V(k * (.42 - .1 * a), 1.15 - .15 * a, -.3), rest = k < 0 ? V(-.62, .075, 1.0) : V(.6, .075, .5); this.limb(B['arm' + n], B['fore' + n], B['hand' + n], wind.lerp(rest, f), V(k, -.5 + .5 * f, k < 0 ? -.5 : .5)); set('hand' + n, -.2, 0, 0); this.grip(n, .4);
    }
  }
}
