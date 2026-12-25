// The coil gun: copper coils around a barrel, and blue lights that fill from the back to the front while it charges.
// The barrel runs along -z, and 0 is where the web of the hand meets the grip.
import * as THREE from 'three';
import { Sculpt, Figure, Body } from './sculpt.mjs';

const STEEL = 0x5b6880, PALE = 0x8a97ad, DARK = 0x1d2433, WOOD = 0x5e3222, BRASS = 0xe0ab45, COPPER = 0xd0703a, on = { all: 1 };
const still = (build, paint = .3) => { const S = new Sculpt(); S.paint = paint; build(S); return new Figure(S, { all: [null, 0, 0, 0] }); };
const oct = (z, r, y = .036, n = 8, x = 0) => ({ on, pts: Array.from({ length: n }, (_, i) => { const a = (i + .5) / n * 6.28318; return [x + Math.cos(a) * r, y + Math.sin(a) * r, z]; }) });
const box = (z, w, y0, y1, cut = .3) => ({ on, pts: [[-w, y0, z], [w, y0, z], [w, y1 - (y1 - y0) * cut, z], [w * .6, y1, z], [-w * .6, y1, z], [-w, y1 - (y1 - y0) * cut, z]] });
// a wound coil: a fat ring with a groove in it for each turn of wire
const coil = (S, z, r, w, y, turns = 2) => { const rings = [oct(z + w / 2, r * .8, y)]; for (let i = 0; i < turns; i++) { const a = z + w / 2 - w * i / turns, t = w / turns; rings.push(oct(a - t * .15, r, y), oct(a - t * .75, r, y)); if (i < turns - 1) rings.push(oct(a - t, r * .88, y)); } rings.push(oct(z - w / 2, r * .8, y)); S.loft(rings, (i, j) => j % 2 ? COPPER : 0xe08a4c); };
// the grip leans back and ends in a heavy steel butt, which is what you hit people with
const grip = S => {
  const g = (y, w, f, b) => ({ on, pts: [[-w * .5, y, f], [w * .5, y, f], [w, y, f + (b - f) * .3], [w, y, f + (b - f) * .7], [w * .5, y, b], [-w * .5, y, b], [-w, y, f + (b - f) * .7], [-w, y, f + (b - f) * .3]] });
  S.loft([g(.006, .012, -.03, .02), g(-.02, .0145, -.026, .022), g(-.05, .0148, -.018, .03), g(-.08, .0155, -.009, .04)], (i, j) => [0, 4].includes(j) ? DARK : WOOD);
  S.loft([g(-.078, .017, -.012, .043), g(-.084, .021, -.016, .049), g(-.1, .022, -.013, .053), g(-.108, .017, -.007, .049)], i => i === 1 ? 0xc3cddd : 0x93a1b8);
  S.loft([[-.072, .004], [-.075, -.02], [-.062, -.03], [-.038, -.03], [-.024, -.018]].map(([z, y], i) => ({ on, pts: [[-.004, y, z], [.004, y, z], [.004, y + (i > 1 && i < 4 ? .005 : 0), z + (i < 2 ? .006 : 0) - (i === 4 ? .005 : 0)], [-.004, y + (i > 1 && i < 4 ? .005 : 0), z + (i < 2 ? .006 : 0) - (i === 4 ? .005 : 0)]] })), DARK);
  S.loft([box(-.05, .0025, -.018, .004), box(-.043, .0025, -.016, .004)], BRASS);
};
// a glass tube of light lying right on the coils, one segment for each light
const TUBE = .0655, AT = [.004, -.031, -.066, -.101, -.136], KNOCK = .024;
const segment = (S, z) => S.loft([[.0155, .0075], [.0135, .0108], [.006, .0115], [-.006, .0115], [-.0135, .0108], [-.0155, .0075]].map(([a, r]) => oct(z + a, r, TUBE)), (i, j) => i === 2 ? (j === 1 || j === 2 ? 0xffffff : 0xb0b0b0) : i === 1 || i === 3 ? 0x707070 : 0x383838);
const gun = S => {
  grip(S); S.loft([box(.045, .013, .01, .042), box(.036, .018, .002, .05), box(-.03, .019, -.004, .052), box(-.05, .015, .008, .049)], (i, j) => j === 3 ? BRASS : i === 1 ? 0x465066 : 0x3b4458);
  for (const s of [-1, 1]) S.slab([s * .0185, .012, .003], [.0015, .003], [.0015, .003], .028, BRASS, on);
  for (let i = 0; i < 4; i++) coil(S, -.075 - i * .041, .0235, .036, .03, 4); S.loft([oct(-.04, .014, .03), oct(-.25, .013, .03)], DARK); S.loft([oct(-.222, .017, .03), oct(-.228, .02, .03), oct(-.244, .02, .03), oct(-.25, .012, .03)], BRASS);
  S.loft([oct(.0255, .0075, TUBE), oct(.0235, .0112, TUBE), oct(.0195, .0118, TUBE), oct(.019, .0085, TUBE)], BRASS); S.loft([oct(-.151, .0085, TUBE), oct(-.1525, .0135, TUBE), oct(-.159, .0135, TUBE), oct(-.162, .009, TUBE)], BRASS);
  for (const z of AT.slice(1)) S.loft([oct(z + .0195, .0122, TUBE), oct(z + .0155, .0122, TUBE)], DARK); for (const z of [.022, -.156]) S.loft([box(z + .003, .006, .036, .058), box(z - .003, .006, .036, .058)], BRASS);
};
let made;

const EMPTY = new THREE.Color(0x03060c), FULL = new THREE.Color(0x2f86f0), READY = new THREE.Color(0xa8dcff);
// a soft round spot, drawn over each light as its bloom
const glow = () => { const n = 64, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - 31.5, (i / n | 0) - 31.5) / 31.5, k = Math.max(0, 1 - r); d.set([255, 255, 255, 255 * (k * k * .55 + k ** 6 * .45)], i * 4); } const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

const LAMP = new THREE.Vector3(-.03, .13, -.03);
export class CoilGun extends THREE.Group {
  constructor(mats) {
    super(); this.side = KNOCK; const body = new Body(made ??= still(gun), mats), map = glow(), halo = () => new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0x1f6fff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })); body.bend(); this.add(body);
    this.lights = AT.map(z => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), b = new Body(still(S => segment(S, z), 0), [m]), s = halo(); b.bend(); s.position.set(0, TUBE, z); this.add(b, s); return { m, s }; });
    // the little light it throws on the coils and on your hand
    this.lamp = new THREE.PointLight(0x86bcff, 0, .6, 1.2); this.lamp.position.copy(LAMP); this.add(this.lamp);
    // the middle of the coils, for sparks and flashes
    this.glow = new THREE.Object3D(); this.glow.position.set(0, .036, -.12); this.add(this.glow); this.charge(1);
  }
  // k is 0 just after a shot and 1 when it's ready. full is how many seconds ago it got there: it blinks once.
  // front, from 0 to 1, moves the lamp around to a point on the player's side, so the butt shows in the swing.
  charge(k, full = 9, front = 0, from) {
    const n = this.lights.length, blink = Math.max(0, 1 - full / .35); let sum = 0;
    this.lights.forEach(({ m, s }, i) => { const a = Math.max(0, Math.min(1, k * n - i)); sum += a / n; m.color.copy(EMPTY).lerp(FULL, a * a).lerp(READY, .7 * blink); s.material.opacity = .2 * a * a + .2 * blink; s.scale.setScalar(.095 + .05 * blink); });
    this.lamp.intensity = .007 + .075 * sum + .03 * blink + .1 * front; this.lamp.position.copy(LAMP); if (front) this.lamp.position.lerp(from, front);
  }
}
