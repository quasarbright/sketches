// What you see of yourself: two hands with real finger joints, sleeves, the coil gun and a coin.
// view.mjs puts one Hands in its front scene and calls pose() every frame.
import * as THREE from 'three';
import { Sculpt, Figure, Body } from './sculpt.mjs';
import { CoilGun } from './coilgun.mjs';

const GLOVE = 0xa8683f, GLOVE2 = 0x8a5232, SLEEVE = 0x443263, CUFF = 0x7a5cab, BRASS = 0xe0ab45;
// The right hand at rest: fingers along -z, palm down, thumb on the left. The left hand is the same one mirrored.
const FINGERS = [['a', -.031, -.09, .08, .0122], ['b', -.0098, -.096, .088, .0126], ['c', .0112, -.093, .082, .0122], ['d', .031, -.085, .066, .0112]], TREE = { hand: [null, 0, 0, 0], arm: ['hand', 0, 0, .008], t1: ['hand', -.026, -.008, -.022], t2: ['t1', -.054, -.014, -.052], t3: ['t2', -.066, -.016, -.082] };
for (const [f, x, z, l] of FINGERS) Object.assign(TREE, { [f + 1]: ['hand', x, .002, z], [f + 2]: [f + 1, x, .002, z - l * .44], [f + 3]: [f + 2, x, .002, z - l * .75] });

const ring = (x, y, z, w, h, on, belly = 1) => ({ on, pts: [[x - w * .55, y + h, z], [x + w * .55, y + h, z], [x + w, y + h * .1, z], [x + w * .6, y - h * belly, z], [x - w * .6, y - h * belly, z], [x - w, y + h * .1, z]] });
const handShape = (() => {
  const S = new Sculpt(), H = { hand: 1 }; S.paint = .22;
  // palm and back of the hand, eight points around, with the knuckles standing up
  const palm = (z, w, top, low, on, lift = 0, dx = 0) => ({ on, pts: [[-.95, .15, 0], [-.6, 1, 0], [0, 1.18, -1], [.6, .95, 0], [1, .05, .5], [.65, -1, 0], [0, -.8, 0], [-.65, -1.1, 0]].map(([a, b, c]) => [a * w + dx, lift + b * (b > 0 ? top : low), z + c * .004]) });
  S.loft([palm(.03, .032, .023, .024, { hand: .5, arm: .5 }), palm(-.006, .034, .021, .024, H), palm(-.05, .041, .0165, .021, H, .001), palm(-.086, .042, .0145, .014, H, .002), palm(-.1, .038, .009, .009, H, .002)], GLOVE);
  for (const [f, x, z, l, r] of FINGERS) {
    const a = f + 1, b = f + 2, c = f + 3, at = k => z - l * k, near = (p, q, t = .5) => ({ [p]: 1 - t, [q]: t });
    S.loft([ring(x, .003, z + .014, r * 1.05, r * 1.0, near('hand', a, .3)), ring(x, .004, z - .001, r * 1.08, r * 1.12, near('hand', a)), ring(x, .003, at(.2), r * 1.02, r, { [a]: 1 }), ring(x, .003, at(.24), r * .95, r * .94, { [a]: 1 }), ring(x, .003, at(.44), r * .98, r * 1.04, near(a, b)), ring(x, .002, at(.6), r * .88, r * .9, { [b]: 1 }), ring(x, .002, at(.75), r * .88, r * .92, near(b, c)), ring(x, .001, at(.92), r * .78, r * .78, { [c]: 1 }), ring(x, 0, at(1), r * .48, r * .45, { [c]: 1 })], (i, j) => i === 1 && j === 0 ? GLOVE2 : GLOVE);
  }
  const T = (x, y, z, w, h, on) => ({ on, pts: ring(0, 0, 0, w, h, on).pts.map(([a, b]) => [x + a * .85, y + b, z + a * -.5]) });
  S.loft([T(-.008, -.004, .004, .008, .009, H), T(-.034, -.011, -.032, .0165, .0155, { hand: .4, t1: .6 }), T(-.054, -.013, -.053, .0125, .0125, { t1: .5, t2: .5 }), T(-.059, -.014, -.064, .0118, .0115, { t2: 1 }), T(-.066, -.015, -.082, .0115, .0112, { t2: .5, t3: .5 }), T(-.071, -.015, -.098, .0095, .009, { t3: 1 }), T(-.074, -.0155, -.108, .005, .005, { t3: 1 })], GLOVE);
  // the sleeve: creased cloth, wider where it bunches up at the cuff
  const cloth = (z, r, on = { arm: 1 }, k = 0, up = 0) => ({ on, pts: Array.from({ length: 8 }, (_, i) => { const a = (i + .5) / 8 * 6.2832, d = r * (1 + .05 * Math.sin(i * 2.4 + k * 1.9)); return [Math.cos(a) * d * 1.06, up + Math.sin(a) * d * .92, z + .006 * Math.sin(i * 1.7 + k)]; }) });
  S.loft([cloth(.018, .031, { hand: .5, arm: .5 }), cloth(.06, .034)], GLOVE2);
  S.loft([cloth(.034, .036, undefined, 1), cloth(.04, .045, undefined, 1), cloth(.075, .048, undefined, 2), cloth(.082, .042, undefined, 2)], CUFF);
  S.loft([cloth(.075, .04, undefined, 2), cloth(.105, .048, undefined, 3), cloth(.13, .042, undefined, 4), cloth(.18, .051, undefined, 5), cloth(.23, .05, undefined, 6), cloth(.32, .06, undefined, 7), cloth(.55, .066, undefined, 8)], SLEEVE);
  return new Figure(S, TREE);
})();

const still = build => { const S = new Sculpt(); build(S, { all: 1 }); return new Figure(S, { all: [null, 0, 0, 0] }); };
const coinShape = still((S, on) => { const r = (y, w) => ({ on, pts: Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 6.2832; return [Math.cos(a) * w, y, Math.sin(a) * w]; }) }); S.loft([r(-.0018, .0125), r(-.0008, .0145), r(.0008, .0145), r(.0018, .0125)], (i) => i === 1 ? 0xb67f2a : BRASS); });

// how far each joint closes: pointing, middle, ring, little finger, then the thumb's three joints as turns
const SHAPES = {
  gun: [[.02, .1, .08], [1.0, 1.5, .75], [1.05, 1.5, .8], [1.05, 1.5, .8], [[-.1, .1, .95], [.05, -.1, .1], [.05, .05, 0]]],
  fist: [[1.5, 1.72, 1.1], [1.52, 1.72, 1.1], [1.52, 1.72, 1.1], [1.5, 1.7, 1.1], [[-.35, -.15, .85], [-.35, -.75, 0], [-.1, -.6, 0]]],
  coin: [[.75, .9, .45], [.95, 1.1, .6], [1.25, 1.4, .8], [1.35, 1.5, .8], [[-.3, -.1, .5], [0, -.3, 0], [0, -.25, 0]]],
  open: [[.1, .2, .1], [.05, .2, .1], [.1, .25, .1], [.2, .3, .2], [[0, .35, 0], [0, 0, 0], [0, 0, 0]]],
};
const blend = (a, b, t) => Array.isArray(a) ? a.map((v, i) => blend(v, b[i], t)) : a + (b - a) * t;
const step = (a, b, t) => { t = Math.max(0, Math.min(1, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

const KNUCKLE = new THREE.Vector3(), SIDE = new THREE.Vector3(), ELBOW = [-.34, -.42, -.2], ELBOW2 = [.4, -.46, -.12], FLAT = new THREE.Object3D();

class Hand extends Body {
  close(shape, bend = [0, 0, 0]) {
    const key = JSON.stringify([shape, bend]); if (key === this.last) return; this.last = key;
    FINGERS.forEach(([f], i) => shape[i].forEach((a, j) => { this.b[f + (j + 1)].rotation.x = -a; })); shape[4].forEach((r, j) => this.b['t' + (j + 1)].rotation.set(...r)); this.b.arm.rotation.set(...bend); this.bend();
  }
}
// turns the forearm so it runs from the wrist toward an elbow off the bottom of the screen, as far as a wrist can bend
const E = new THREE.Vector3(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), ANGLES = new THREE.Euler();
const reach = (hand, holder, root, elbow) => { holder.updateMatrix(); hand.updateMatrix(); E.set(...elbow).applyMatrix4(M.copy(holder.matrix).multiply(root.matrix).multiply(hand.matrix).invert()); E.z -= .008; E.normalize(); const a = Z.angleTo(E), most = 1.05; Q.setFromUnitVectors(Z, E); if (a > most) Q.slerp(NONE, 1 - most / a); ANGLES.setFromQuaternion(Q); return [ANGLES.x, ANGLES.y, ANGLES.z]; };
const M = new THREE.Matrix4(), NONE = new THREE.Quaternion();
const thing = (shape, mats) => { const b = new Body(shape, mats); b.bend(); return b; };

// Where the gun is when its barrel points along one line, its butt along another, and the end of the butt is at a place.
const BUTT = new THREE.Vector3(0, -.1, .018);
const held = (barrel, butt, end) => {
  const z = new THREE.Vector3(...barrel).normalize().negate(), y = new THREE.Vector3(...butt).negate(); y.addScaledVector(z, -y.dot(z)).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
  return { q, p: new THREE.Vector3(...end).sub(BUTT.clone().applyQuaternion(q)) };
};
// The swing: drawn back beside the head, whipped across the view, stopped for a moment by what it hits, then on past to the left.
export const SWING = { back: .29, hit: .36, on: .395, past: .5, end: .88 };
const DRAWN = held([.4, .7, .6], [-.35, .65, -.55], [.15, .15, -.35]);
const HIT = held([.42, .82, .4], [-.62, .02, -.7], [.01, .05, -.56]), DENT = held([.38, .88, .22], [-.72, -.12, -.6], [-.02, .015, -.57]), PAST = held([.3, .93, -.1], [-.72, -.3, -.5], [-.16, -.2, -.5]);
// How far a hit that lands knocks the view, s seconds after it: from 0 up to 1 and back.
export const nudge = s => s < 0 || s > .16 ? 0 : s < .035 ? s / .035 : 1 - step(.035, .16, s);
const PLACE = new THREE.Vector3(), TURN = new THREE.Quaternion();
const between = (a, b, k) => { PLACE.lerpVectors(a.p, b.p, k); TURN.slerpQuaternions(a.q, b.q, k); };

export class Hands extends THREE.Group {
  constructor(mats) {
    super(); this.right = new THREE.Group(); this.left = new THREE.Group(); this.add(this.right, this.left); this.right.rotation.order = 'YXZ';
    this.gunHand = new Hand(handShape, mats); this.gun = new CoilGun(mats); this.glow = this.gun.glow; this.right.add(this.gun, this.gunHand);
    this.gunHand.position.set(.027, -.024, .069); this.gunHand.rotation.set(-.1, .09, -1.3, 'YXZ');
    this.freeHand = new Hand(handShape, mats); this.mirror = new THREE.Group(); this.mirror.scale.x = -1; this.mirror.updateMatrix(); this.mirror.add(this.freeHand); this.coin = thing(coinShape, mats); this.left.add(this.mirror, this.coin);
    this.traverse(o => { o.frustumCulled = false; });
  }
  // steps: the walk. kick: 1 at a shot, down to 0. charge: 0 after a shot, up to 1 when it can fire again.
  // rap, toss, swing: seconds since each began, or 9 for not now. SWING has the times of the swing.
  pose({ steps = 0, kick = 0, rap = 9, toss = 9, swing = 9, charge = 1, t = performance.now() / 1000 } = {}) {
    if (charge < 1) this.since = null; else this.since ??= this.posed ? t : t - 9; this.posed = true;
    const sway = Math.sin(steps * Math.PI), dip = Math.abs(sway) * .004, R = this.right, HOLD = [.15 + sway * .003, -.115 - dip, -.43 + kick * .05, .06 + kick * .42, .2, .16];
    R.position.set(HOLD[0], HOLD[1], HOLD[2]); R.rotation.set(HOLD[3], HOLD[4], HOLD[5]); const S = SWING, s = swing, turned = step(0, S.back, s) * (1 - step(S.past, S.end, s));
    if (s < S.end) {
      const rest = { p: R.position, q: R.quaternion };
      if (s < S.back) between(rest, DRAWN, step(0, S.back, s));
      else if (s < S.hit) between(DRAWN, HIT, ((s - S.back) / (S.hit - S.back)) ** 2);
      else if (s < S.on) between(HIT, DENT, (s - S.hit) / (S.on - S.hit));
      else if (s < S.past) between(DENT, PAST, step(0, 1, ((s - S.on) / (S.past - S.on)) ** .75));
      else { const k = step(S.past, S.end, s); between(PAST, rest, k); PLACE.y -= .5 * k * (1 - k); }   // under the view, not back across it
      R.position.copy(PLACE); R.quaternion.copy(TURN);
    }
    R.updateMatrix(); this.gun.charge(charge, charge < 1 ? 9 : t - this.since, turned, SIDE.set(-.12, .12, -.3).applyMatrix4(M.copy(R.matrix).invert()));
    this.gunHand.close(blend(SHAPES.gun, [[.25, .85, .5], ...SHAPES.gun.slice(1)], Math.min(1, kick * 2)), turned ? blend([.42, .06, 0], reach(this.gunHand, R, FLAT, ELBOW2), turned) : [.42, .06, 0]);
    const L = this.left, F = this.freeHand; this.coin.visible = toss < .22; L.visible = rap < .6 || toss < .6;
    if (toss < .6) {                                      // wound up beside the head, then the wrist flicks open
      const wind = step(0, .12, toss), go = step(.12, .24, toss), out = step(.32, .6, toss); L.position.set(-.24 + .1 * go, -.42 + .28 * wind + .06 * go - .4 * out, -.42 + .08 * wind - .2 * go); L.rotation.set(.9 * wind - 1.1 * go, -.1, .25);
      F.close(blend(SHAPES.coin, SHAPES.open, go), [.35 - .5 * go, 0, 0]); F.position.set(0, 0, 0); F.rotation.set(0, 0, -.9, 'YXZ'); this.coin.position.set(.045, .005, -.105); this.coin.rotation.set(.3, 0, 1.2);
    } else {                                                     // knuckles against the side of the barrel, twice
      const away = rap < .1 ? .03 * Math.abs(Math.sin(rap / .08 * Math.PI)) : .03 + (rap - .1) * (rap - .1) * 6;
      F.position.set(0, 0, 0); F.rotation.set(0, 0, -1.4, 'YXZ'); L.rotation.set(.1, -1.05, 0);
      // put the knuckles exactly on the metal, then back them off
      this.right.updateMatrix(); L.position.set(-this.gun.side, .036, -.115).applyMatrix4(this.right.matrix).sub(KNUCKLE.set(0, .012, -.113).applyEuler(L.rotation)); L.position.x -= away; L.position.y -= away * .5; L.position.z += away * .3; F.close(SHAPES.fist, reach(F, L, this.mirror, ELBOW));
    }
  }
}
