// What you see of yourself: two hands with real finger joints, sleeves, the pistol and the knife.
// view.mjs puts one Hands in its front scene and calls pose() every frame.
import * as THREE from 'three';
import { Sculpt, Figure, Body } from './sculpt.mjs';

const SKIN = 0xd9976f, NAIL = 0xe8b08a, GLOVE = 0x4a3866, GLOVE2 = 0x63498a, SLEEVE = 0x443263, CUFF = 0x7a5cab, STEEL = 0x5b6880, DARK = 0x2c3444, WOOD = 0x9a5530, BRASS = 0xe0ab45;
// The right hand at rest: fingers along -z, palm down, thumb on the left. The left hand is the same one mirrored.
const FINGERS = [['a', -.03, -.093, .076, .0112], ['b', -.0098, -.099, .084, .0116], ['c', .0105, -.096, .078, .0112], ['d', .0295, -.088, .062, .01]], TREE = { hand: [null, 0, 0, 0], arm: ['hand', 0, 0, .008], t1: ['hand', -.026, -.008, -.022], t2: ['t1', -.054, -.014, -.052], t3: ['t2', -.066, -.016, -.082] };
for (const [f, x, z, l] of FINGERS) Object.assign(TREE, { [f + 1]: ['hand', x, .002, z], [f + 2]: [f + 1, x, .002, z - l * .44], [f + 3]: [f + 2, x, .002, z - l * .75] });

const ring = (x, y, z, w, h, on, belly = 1) => ({ on, pts: [[x - w * .55, y + h, z], [x + w * .55, y + h, z], [x + w, y + h * .1, z], [x + w * .6, y - h * belly, z], [x - w * .6, y - h * belly, z], [x - w, y + h * .1, z]] });
const handShape = (() => {
  const S = new Sculpt(), H = { hand: 1 }; S.paint = .22;
  // palm and back of the hand, eight points around, with the knuckles standing up
  const palm = (z, w, top, low, on, lift = 0, dx = 0) => ({ on, pts: [[-.95, .15, 0], [-.6, 1, 0], [0, 1.18, -1], [.6, .95, 0], [1, .05, .5], [.65, -1, 0], [0, -.8, 0], [-.65, -1.1, 0]].map(([a, b, c]) => [a * w + dx, lift + b * (b > 0 ? top : low), z + c * .004]) });
  S.loft([palm(.02, .026, .018, .017, H), palm(-.012, .03, .018, .02, H), palm(-.05, .041, .0165, .021, H, .001), palm(-.086, .042, .0145, .014, H, .002), palm(-.1, .038, .009, .009, H, .002)], i => i === 3 ? GLOVE2 : GLOVE);
  S.slab([.004, .02, -.035], [.02, .002], [.016, .002], .016, GLOVE2, H);
  for (const [f, x, z, l, r] of FINGERS) {
    const a = f + 1, b = f + 2, c = f + 3, at = k => z - l * k, near = (p, q, t = .5) => ({ [p]: 1 - t, [q]: t });
    S.loft([ring(x, .003, z + .014, r * 1.05, r * 1.0, near('hand', a, .3)), ring(x, .004, z - .001, r * 1.08, r * 1.12, near('hand', a)), ring(x, .003, at(.2), r * 1.02, r, { [a]: 1 }), ring(x, .003, at(.24), r * .95, r * .94, { [a]: 1 }), ring(x, .003, at(.44), r * .98, r * 1.04, near(a, b)), ring(x, .002, at(.6), r * .88, r * .9, { [b]: 1 }), ring(x, .002, at(.75), r * .88, r * .92, near(b, c)), ring(x, .001, at(.92), r * .78, r * .78, { [c]: 1 }), ring(x, 0, at(1), r * .48, r * .45, { [c]: 1 })], (i, j) => i < 3 ? GLOVE : i === 6 && j === 0 ? NAIL : SKIN);
  }
  const T = (x, y, z, w, h, on) => ({ on, pts: ring(0, 0, 0, w, h, on).pts.map(([a, b]) => [x + a * .85, y + b, z + a * -.5]) });
  S.loft([T(-.016, -.008, -.008, .017, .016, H), T(-.034, -.011, -.032, .0165, .0155, { hand: .4, t1: .6 }), T(-.054, -.013, -.053, .0125, .0125, { t1: .5, t2: .5 }), T(-.059, -.014, -.064, .0118, .0115, { t2: 1 }), T(-.066, -.015, -.082, .0115, .0112, { t2: .5, t3: .5 }), T(-.071, -.015, -.098, .0095, .009, { t3: 1 }), T(-.074, -.0155, -.108, .005, .005, { t3: 1 })], (i, j) => i < 3 ? GLOVE : i === 4 && j === 0 ? NAIL : SKIN);
  // the sleeve: creased cloth, wider where it bunches up at the cuff
  const cloth = (z, r, on = { arm: 1 }, k = 0, up = 0) => ({ on, pts: Array.from({ length: 8 }, (_, i) => { const a = (i + .5) / 8 * 6.2832, d = r * (1 + .05 * Math.sin(i * 2.4 + k * 1.9)); return [Math.cos(a) * d * 1.06, up + Math.sin(a) * d * .92, z + .006 * Math.sin(i * 1.7 + k)]; }) });
  S.loft([cloth(.0, .027, { hand: .5, arm: .5 }), cloth(.05, .028)], GLOVE);
  S.loft([cloth(.028, .034, undefined, 1), cloth(.036, .04, undefined, 1), cloth(.07, .043, undefined, 2), cloth(.076, .038, undefined, 2)], CUFF);
  S.loft([cloth(.07, .036, undefined, 2), cloth(.1, .046, undefined, 3), cloth(.13, .042, undefined, 4), cloth(.18, .051, undefined, 5), cloth(.23, .05, undefined, 6), cloth(.32, .06, undefined, 7), cloth(.55, .066, undefined, 8)], SLEEVE);
  return new Figure(S, TREE);
})();

const still = build => { const S = new Sculpt(); build(S, { all: 1 }); return new Figure(S, { all: [null, 0, 0, 0] }); };
// The pistol. The barrel runs along -z, 0 is where the web of the hand meets the grip.
const gunShape = still((S, on) => {
  const box = (z, w, y0, y1, cut = .3) => ({ on, pts: [[-w, y0, z], [w, y0, z], [w, y1 - (y1 - y0) * cut, z], [w * .6, y1, z], [-w * .6, y1, z], [-w, y1 - (y1 - y0) * cut, z]] });
  S.loft([box(-.172, .0125, .021, .046), box(-.168, .0145, .018, .048), box(-.03, .0145, .018, .049), box(-.026, .016, .017, .051), box(.022, .016, .017, .051), box(.03, .0125, .02, .043)], (i, j) => i >= 3 && j !== 3 ? 0x4e5a70 : STEEL);
  for (const z of [-.012, -.002, .008]) for (const s of [-1, 1]) S.slab([s * .0162, .032, z], [.001, .011], [.001, .011], .0022, DARK, on);   // the ridges you pull the slide back by
  S.slab([.0148, .036, -.055], [.0008, .006], [.0008, .006], .02, DARK, on);
  S.loft([box(-.15, .009, .006, .02), box(-.145, .012, .003, .02), box(-.05, .0125, .002, .02), box(-.03, .0135, -.006, .02), box(.02, .0125, -.004, .02), box(.036, .008, .006, .018)], DARK);
  S.loft(Array.from({ length: 2 }, (_, i) => ({ on, pts: Array.from({ length: 6 }, (_, k) => { const a = k / 6 * 6.2832; return [Math.cos(a) * .0062, .034 + Math.sin(a) * .0062, -.166 - i * .009]; }) })), DARK);
  // grip, leaning back, with wooden sides
  const g = (y, w, f, b) => ({ on, pts: [[-w * .5, y, f], [w * .5, y, f], [w, y, f + (b - f) * .3], [w, y, f + (b - f) * .7], [w * .5, y, b], [-w * .5, y, b], [-w, y, f + (b - f) * .7], [-w, y, f + (b - f) * .3]] });
  S.loft([g(.006, .012, -.03, .02), g(-.02, .0145, -.026, .022), g(-.055, .0148, -.017, .031), g(-.092, .0155, -.006, .044), g(-.1, .0145, -.004, .046)], (i, j) => i === 3 ? DARK : [0, 4].includes(j) ? DARK : WOOD);
  // trigger and its guard
  S.loft([[-.072, .004], [-.075, -.02], [-.062, -.03], [-.038, -.03], [-.024, -.018]].map(([z, y], i) => ({ on, pts: [[-.004, y, z], [.004, y, z], [.004, y + (i > 1 && i < 4 ? .005 : 0), z + (i < 2 ? .006 : 0) - (i === 4 ? .005 : 0)], [-.004, y + (i > 1 && i < 4 ? .005 : 0), z + (i < 2 ? .006 : 0) - (i === 4 ? .005 : 0)]] })), DARK);
  S.chunk([[-.0025, .004, -.05], [.0025, .004, -.05], [.0025, .004, -.043], [-.0025, .004, -.043], [-.0025, -.018, -.055], [.0025, -.018, -.055], [.0025, -.017, -.05], [-.0025, -.017, -.05]], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], BRASS, on);
  S.slab([0, .0525, -.16], [.0018, .003], [.0025, .005], .006, BRASS, on); for (const s of [-1, 1]) S.slab([s * .007, .054, .014], [.003, .004], [.003, .004], .004, DARK, on); S.slab([0, .037, .037], [.0035, .005], [.0035, .009], .007, DARK, on, [-.4, 0, 0]);
});
// A short blade held point forward, 0 in the middle of the handle
const knifeShape = still((S, on) => {
  const r = (z, w, h, y = 0) => ({ on, pts: [[-w * .5, y - h, z], [w * .5, y - h, z], [w, y, z], [w * .5, y + h, z], [-w * .5, y + h, z], [-w, y, z]] });
  S.loft([r(.055, .008, .012), r(.048, .011, .014), r(0, .0095, .0125), r(-.045, .0105, .0135)], i => i ? WOOD : BRASS); S.loft([r(-.045, .013, .02), r(-.053, .013, .02)], BRASS);
  S.chunk([[0, .014, -.053], [0, -.013, -.053], [.0035, .003, -.053], [-.0035, .003, -.053], [0, .014, -.15], [0, -.01, -.16], [.003, .004, -.15], [-.003, .004, -.15], [0, .004, -.2]], [[0, 2, 6, 4], [2, 1, 5, 6], [1, 3, 7, 5], [3, 0, 4, 7], [4, 6, 8], [6, 5, 8], [5, 7, 8], [7, 4, 8], [0, 3, 1, 2]], [0x9fb0c8, 0xcbd8ea, 0xcbd8ea, 0x9fb0c8, 0x9fb0c8, 0xcbd8ea, 0xcbd8ea, 0x9fb0c8, DARK], on);
});
const coinShape = still((S, on) => { const r = (y, w) => ({ on, pts: Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 6.2832; return [Math.cos(a) * w, y, Math.sin(a) * w]; }) }); S.loft([r(-.0018, .0125), r(-.0008, .0145), r(.0008, .0145), r(.0018, .0125)], (i) => i === 1 ? 0xb67f2a : BRASS); });

// how far each joint closes: pointing, middle, ring, little finger, then the thumb's three joints as turns
const SHAPES = {
  gun: [[.1, .75, .45], [1.0, 1.5, .75], [1.05, 1.5, .8], [1.05, 1.5, .8], [[-.1, .1, .95], [.05, -.1, .1], [.05, .05, 0]]],
  fist: [[1.45, 1.75, .9], [1.5, 1.75, .9], [1.5, 1.75, .9], [1.5, 1.7, .9], [[-.35, -.35, .95], [-.2, -.8, .1], [0, -.6, 0]]],
  knife: [[1.15, 1.5, .6], [1.2, 1.5, .7], [1.2, 1.5, .8], [1.2, 1.5, .8], [[-.2, -.1, .8], [-.1, -.4, 0], [0, -.4, 0]]],
  coin: [[.75, .9, .45], [.95, 1.1, .6], [1.25, 1.4, .8], [1.35, 1.5, .8], [[-.3, -.1, .5], [0, -.3, 0], [0, -.25, 0]]],
  open: [[.1, .2, .1], [.05, .2, .1], [.1, .25, .1], [.2, .3, .2], [[0, .35, 0], [0, 0, 0], [0, 0, 0]]],
};
const blend = (a, b, t) => Array.isArray(a) ? a.map((v, i) => blend(v, b[i], t)) : a + (b - a) * t;
const step = (a, b, t) => { t = Math.max(0, Math.min(1, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

class Hand extends Body {
  close(shape, bend = [0, 0, 0]) {
    const key = JSON.stringify([shape, bend]); if (key === this.last) return; this.last = key;
    FINGERS.forEach(([f], i) => shape[i].forEach((a, j) => { this.b[f + (j + 1)].rotation.x = -a; })); shape[4].forEach((r, j) => this.b['t' + (j + 1)].rotation.set(...r)); this.b.arm.rotation.set(...bend); this.bend();
  }
}
const thing = (shape, mats) => { const b = new Body(shape, mats); b.bend(); return b; };

export class Hands extends THREE.Group {
  constructor(mats) {
    super(); this.right = new THREE.Group(); this.left = new THREE.Group(); this.add(this.right, this.left);
    this.gunHand = new Hand(handShape, mats); this.gun = thing(gunShape, mats); this.right.add(this.gun, this.gunHand);
    this.gunHand.position.set(.027, -.024, .07); this.gunHand.rotation.set(-.12, .1, -1.5, 'YXZ');
    this.freeHand = new Hand(handShape, mats); this.mirror = new THREE.Group(); this.mirror.scale.x = -1; this.mirror.add(this.freeHand); this.knife = thing(knifeShape, mats); this.coin = thing(coinShape, mats); this.left.add(this.mirror, this.knife, this.coin);
    this.traverse(o => { o.frustumCulled = false; });
  }
  // steps: the walk. kick: 1 at a shot, down to 0. rap, stab, toss: seconds since each began, or 9 for not now.
  pose({ steps = 0, kick = 0, rap = 9, stab = 9, toss = 9 } = {}) {
    const sway = Math.sin(steps * Math.PI), dip = Math.abs(sway) * .004, busy = 1 - step(0, .08, stab) * (1 - step(.55, .8, stab));
    this.right.position.set(.15 + sway * .003, -.115 - dip - (1 - busy) * .1, -.43 + kick * .05); this.right.rotation.set(.02 + kick * .42, .1, -.04);
    this.gunHand.close(blend(SHAPES.gun, [[.35, .95, .5], ...SHAPES.gun.slice(1)], Math.min(1, kick * 2)), [.42, .06, 0]);
    const L = this.left, F = this.freeHand; this.knife.visible = stab < .8; this.coin.visible = toss < .22; L.visible = rap < .6 || stab < .8 || toss < .6;
    if (stab < .8) {                                             // up from below, a quick thrust, held, then away
      const up = step(0, .1, stab), hit = step(.1, .19, stab), out = step(.5, .8, stab); L.position.set(-.2 + .13 * hit, -.42 + .24 * up + .05 * hit - .3 * out, -.36 - .24 * hit + .12 * out); L.rotation.set(.35 - .25 * hit, -.3 - .1 * hit, .15);
      F.close(SHAPES.knife, [.5, 0, 0]); F.position.set(.02, .0, .062); F.rotation.set(-.1, .12, -1.5, 'YXZ'); this.knife.position.set(-.006, .012, -.006); this.knife.rotation.set(0, 0, 0);
    } else if (toss < .6) {                                      // wound up beside the head, then the wrist flicks open
      const wind = step(0, .12, toss), go = step(.12, .24, toss), out = step(.32, .6, toss); L.position.set(-.24 + .1 * go, -.42 + .28 * wind + .06 * go - .4 * out, -.42 + .08 * wind - .2 * go); L.rotation.set(.9 * wind - 1.1 * go, -.1, .25);
      F.close(blend(SHAPES.coin, SHAPES.open, go), [.35 - .5 * go, 0, 0]); F.position.set(0, 0, 0); F.rotation.set(0, 0, -.9, 'YXZ'); this.coin.position.set(.045, .005, -.105); this.coin.rotation.set(.3, 0, 1.2);
    } else {                                                     // knuckles against the side of the barrel, twice
      const away = rap < .1 ? .03 * Math.abs(Math.sin(rap / .08 * Math.PI)) : .03 + (rap - .1) * (rap - .1) * 6; L.position.set(.002 - away, -.085 - away * .7, -.495 + away * .2); L.rotation.set(.1, -.75, .1);
      F.close(SHAPES.fist, [.15, .15, 0]); F.position.set(0, 0, 0); F.rotation.set(0, 0, -.5, 'YXZ');
    }
  }
}
