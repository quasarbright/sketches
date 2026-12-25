// MOCK: the endings at 100 for Mike to pick from, in place of the game's boom.js. ?end=boom (what's live), bones or both
import * as boom from "./boom.js";
import { K } from "tc/look.js";
import { chestClock } from "./person.js";
const END = new URL(import.meta.url).searchParams.get("end") || new URLSearchParams(location.search).get("end") || "boom", BONE = "#f3ecd9", EDGE = "#b7a988", HOLE = "#2b2430", TAU = Math.PI * 2;
const R = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const O = (c, x, y, rx, ry, f) => { if (rx <= 0 || ry <= 0) return; c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };
const clamp = (v) => Math.max(0, Math.min(1, v)), rnd = (n) => { const v = Math.sin(n * 91.7 + 3.1) * 43758.5; return v - Math.floor(v); };
// a long bone lying along x
const bone = (c, l = .22, t = .042) => { for (const [f, g] of [[EDGE, .014], [BONE, 0]]) { R(c, -l / 2 - g, -t / 2 - g, l + g * 2, t + g * 2, .01, f); for (const s of [-1, 1]) for (const q of [-1, 1]) O(c, s * l / 2, q * t * .55, t * .62 + g, t * .62 + g, f); } R(c, -l / 2, -t / 2, l, t, .01, BONE); };
const skull = (c) => {
  for (const [f, g] of [[EDGE, .014], [BONE, 0]]) { O(c, 0, -.05, .165 + g, .145 + g, f); R(c, -.1 - g, .02 - g, .2 + g * 2, .12 + g * 2, .04, f); }
  for (const s of [-1, 1]) O(c, s * .066, -.035, .043, .05, HOLE); c.fillStyle = HOLE; c.beginPath(); c.moveTo(0, .02); c.lineTo(.02, .052); c.lineTo(-.02, .052); c.fill();
  for (const x of [-.05, 0, .05]) R(c, x - .006, .078, .012, .05, .005, EDGE); boom.beard(c, .115);
};
const ribs = (c) => { for (const [f, g] of [[EDGE, .013], [BONE, 0]]) { R(c, -.018 - g, -.13 - g, .036 + g * 2, .27 + g * 2, .015, f); c.strokeStyle = f; c.lineCap = "round"; c.lineWidth = .03 + g * 2; for (const [y, w] of [[-.09, .13], [-.03, .14], [.03, .115]]) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(s * w, y - .02, s * w, y + .045); c.stroke(); } O(c, 0, .13, .075 + g, .035 + g, f); } };
const PARTS = [
  { far: .34, turn: -.2, w: .2, draw: skull }, { far: .5, turn: .5, w: .16, draw: ribs }, { far: .66, turn: .6, w: .13, draw: (c) => bone(c) }, { far: .78, turn: 2.1, w: .13, draw: (c) => bone(c) }, { far: .86, turn: -.5, w: .11, draw: (c) => bone(c, .17) },
  { far: .7, turn: 1.4, w: .11, draw: (c) => bone(c, .17) }, { far: .9, turn: -.7, w: .07, draw: boom.shoe }, { far: .8, turn: 1.9, w: .07, draw: boom.shoe }, { far: .6, turn: -.3, w: .15, draw: (c) => chestClock(c, 0, 0, null, false, .85) },
];
// The bones: a puff of dust takes his suit and all, his skeleton stands there for a moment, then it falls in a heap.
// where each bone is while he stands: x, y, turn; and in the heap
const HEAP = [
  [(c) => bone(c, .24), .4, .7, Math.PI / 2, .3, .85, .25], [(c) => bone(c, .24), .6, .7, Math.PI / 2, .7, .87, -.3], [(c) => bone(c, .2), .33, .53, Math.PI / 2 - .15, .27, .75, -.5], [(c) => bone(c, .2), .67, .53, Math.PI / 2 + .15, .74, .76, .45],
  [boom.shoe, .4, .86, 0, .16, .88, -.3], [boom.shoe, .6, .86, 0, .86, .9, .4], [ribs, .5, .52, 0, .5, .78, 1.35], [(c) => chestClock(c, 0, 0, null, false, .7), null, null, 0, .72, .68, .22], [skull, .5, .25, 0, .47, .6, -.16],
];
const STAND = 180, FALL = 900;
function bones(c, ms) {
  O(c, .5, .88, .3 + .1 * clamp((ms - FALL) / 200), .06, "rgba(0,0,0,.3)");
  HEAP.forEach(([draw, x, y, r, X, Y, Q], n) => {
    const at = FALL + 25 * (HEAP.length - n) * (n === 8 ? 5 : 1), q = clamp((ms - at) / 260), k = q * q, b = ms > at + 260 ? Math.abs(Math.sin(Math.PI * clamp((ms - at - 260) / 170))) * .05 : 0, rattle = ms < at ? Math.sin(ms * .06 + n * 2) * .008 * clamp((ms - 450) / 300) : 0;
    if (x == null) { x = .5; y = .52; }
    c.save(); c.translate(x + (X - x) * q + rattle, y + (Y - y) * k - b); c.rotate(r + (Q - r) * q); draw(c); c.restore();
  });
}
const dust = (c, o) => { for (let n = 0; n < 16; n++) { const q = clamp((o.ms - n * 8) / 520); if (q <= 0 || q >= 1) continue; const a = n * 2.4, d = .12 + .42 * (1 - (1 - q) ** 3); O(c, .5 + Math.cos(a) * d * .85, .5 + Math.sin(a) * d - .1 * q, .19 * (1 - q ** 2) * (.7 + .5 * rnd(n)), .19 * (1 - q ** 2) * (.7 + .5 * rnd(n)), n % 2 ? "#c9c2b4" : "#e8e2d5"); } };
const own = END === "both" ? PARTS : undefined;
export const BIG = boom.BIG, BOOM_MS = END === "bones" ? 1700 : boom.BOOM_MS;
export const boomFloor = (c, o) => (END === "bones" ? (o.ms >= BOOM_MS && bones(c, 1e9)) : boom.boomFloor(c, o, own));
export const boomAir = (c, o) => { if (END !== "bones") return boom.boomAir(c, o, own); if (o.ms < BOOM_MS) { bones(c, o.ms); dust(c, o); } };
export const quake = (ms) => (END === "bones" ? [0, 0] : boom.quake(ms));
