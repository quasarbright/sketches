// MOCK: today's robot, getting older. Same parts, same screen on its chest. New, it's small and shiny with big eyes; old, it's
// rusty and patched, its antenna is bent, and it needs glasses. Its paint still takes the color of the turn.
import { battery } from "tc/art.js";
import { K } from "tc/look.js";
import { DESIGN, R, O, line, blob, digits, digitsOf } from "./human.js";
// What wears out, by age:  bend rust patch specs stash crack shine
const WEAR = [[0, 0, 0, 0, 0, 0, 0, 1], [20, 0, 0, 0, 0, 0, 0, .8], [35, .1, .35, 0, 0, 0, 0, 0], [50, .35, .7, 1, 0, 0, 0, 0], [65, .6, .9, 1, 1, .9, .5, 0], [80, .8, 1, 1, 1, 1.1, 1, 0], [100, 1.1, 1.25, 1, 1, 1.3, 1, 0]];
// What grows: he's built as a round little ball and turns into a box, and as a teenager he's all arms and antenna
//   w, h: his body; r: how round its corners are; face, eye, round: his screen, his eyes and how round they are; arm: how long; ant: antenna
const BUILD = [ // age w    h     r    face  eye  round arm  ant  number
  [0,          .44,  .435, .21, .155, 1.55, 1,   0,   .25, .108],
  [3,          .48,  .475, .185,.17,  1.45, .8,  .45, .45, .115],
  [7,          .52,  .49,  .15, .175, 1.25, .5,  .8,  .8,  .13],
  [12,         .45,  .60,  .10, .17,  1.0,  .15, 1.75,1.9, .165],
  [16,         .50,  .60,  .115,.175, 1.0,  .05, 1.4, 1.5, .165],
  [20,         .57,  .575, .13, .185, 1,    0,   1,   1.1, .165],
  [35,         .57,  .575, .13, .185, 1,    0,   1,   1,   .165],
  [65,         .57,  .575, .13, .185, .9,   0,   1,   .95, .165],
  [100,        .55,  .555, .13, .185, .7,   0,   1,   .85, .165],
];
const at = (T, age) => { const a = Math.min(100, age), n = Math.max(1, T.findIndex((r) => r[0] >= a)), p = T[n - 1], q = T[n], k = (a - p[0]) / (q[0] - p[0]); return p.slice(1).map((v, i) => v + (q[i + 1] - v) * k); };
export function oldbot(c, o, age, [ex, ey]) {
  const [bend, rust, patch, specs, stash, crack, shine] = at(WEAR, age), [w, h, r, fh, eye, round, arm, ant, num] = at(BUILD, age), X = o.crushed || o.out, z = o.doze ?? 0, W = w;
  const B = K.robot, col = (d) => `hsl(${o.hue}, ${B.sat}%, ${B.light + d}%)`, top = .81 - h, L = .5 - w / 2, dress = DESIGN.now === "robot2";
  const light = document.documentElement.dataset.look === "bright";
  const own = (from, to) => (dress ? Math.max(0, Math.min(1, (age - from) / 1.2 + 1, (to - age) / 1.2 + 1)) : 0); // how much of something he has on: it pops in and out over a turn
  c.globalAlpha *= o.alpha ?? 1; if (o.crushed) { c.translate(-.1, .4); c.scale(1.2, .5); }
  if (o.small) { c.translate(.5, .5); c.scale(1.25, 1.25); c.translate(-.5, -(.81 - h / 2 - .04 * ant)); }
  c.translate(.5, .81); c.scale(.96, .96); c.translate(-.5, -.81); if (!o.crushed) O(c, .5, .815, w * .47, .045, "rgba(0,0,0,.28)");
  // a toy's wind-up key, sticking out of the side
  const wind = own(-9, 1.4); if (wind > 0) { c.save(); c.translate(L + .02, .62); c.scale(wind, wind); line(c, [[0, 0], [-.07, 0]], .036, "#a97a2c"); for (const s of [-1, 1]) { O(c, -.1, s * .048, .042, .05, "#a97a2c"); O(c, -.104, s * .048, .036, .044, "#f0c668"); O(c, -.104, s * .05, .014, .018, "#1f2734"); } c.restore(); }
  // antenna: a stub when he's new, far too long as a teenager, bent when he's old
  const bx = .5 + .1 * bend, by = top - .09 * ant + .035 * bend - (ant < .5 ? .02 : 0); c.strokeStyle = B.metal; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.lineWidth = .045; c.moveTo(.5, top + .02); c.lineTo(.5 - .02 * bend, top - .045 * ant); c.lineTo(bx, by); c.stroke();
  // a propeller hat
  const prop = own(2, 8.5); if (prop > 0) { c.save(); c.translate(.5, top + .025); c.scale(prop, prop); blob(c, "#ff5c6a", (c) => { c.moveTo(-w * .33, .012); c.bezierCurveTo(-w * .3, -.115, w * .3, -.115, w * .33, .012); }); blob(c, "#ffd35c", (c) => { c.moveTo(-w * .12, .012); c.bezierCurveTo(-w * .11, -.095, w * .11, -.095, w * .12, .012); }); for (const s of [-1, 1]) { O(c, s * .085, -.098, .085, .02, "#7d8aa0"); O(c, s * .085, -.103, .082, .017, light ? "#93a1b8" : "#dfe6ef"); } c.restore(); }
  const ly = prop > 0 ? Math.min(by, top - .125 * prop) : by;
  if (o.live) { const r = .25, g = c.createRadialGradient(bx, ly, 0, bx, ly, r); g.addColorStop(0, `rgba(${B.glow},${B.glowing})`); g.addColorStop(.45, `rgba(${B.glow},.22)`); g.addColorStop(1, `rgba(${B.glow},0)`); c.fillStyle = g; c.fillRect(bx - r, ly - r, r * 2, r * 2); }
  O(c, bx, ly, .05, .05, o.live ? B.lamp : col(10));
  const ah = .17 * Math.min(1, arm) + .11 * Math.max(0, arm - 1), ay = top + h * .39; if (arm > .02) for (const s of [-1, 1]) R(c, s < 0 ? L - .065 * Math.min(1, arm) : L + w - .075, ay, .14 * Math.min(1, arm) + (arm < 1 ? .06 * (1 - arm) : 0), ah, .05, col(-18));
  R(c, L, top, w, h, r, col(-16)); R(c, L, top, w, h - .035, r, col(2));
  // new paint shines
  if (shine > .1) { c.strokeStyle = "#ffffff"; c.lineWidth = .026 * shine; c.lineCap = "round"; c.beginPath(); c.arc(L + r, top + r, r - .04, Math.PI * 1.04, Math.PI * 1.22); c.stroke(); c.beginPath(); c.arc(L + r, top + r, r - .04, Math.PI * 1.34, Math.PI * 1.4); c.stroke(); }
  // rust eats in from the corners, and a plate is riveted over the worst of it
  const RUST = ["#7a3f1d", "#b3622c"], spots = [[.735, .268, .06], [.25, .745, .07], [.765, .6, .04], [.262, .28, .032], [.7, .775, .055], [.232, .5, .034]];
  c.save(); c.beginPath(); c.roundRect(.215, top, .57, .575, .13); c.clip(); for (const [i, [x, y, r]] of spots.entries()) { const a = Math.max(0, Math.min(1, rust * 1.7 - i * .22)) * r; if (a > .006) for (const [f, m] of [[RUST[0], 1.25], [RUST[1], .85]]) { O(c, x, y, a * m, a * m * .85, f); O(c, x + a * .7, y + a * .5, a * m * .6, a * m * .5, f); O(c, x - a * .6, y + a * .55, a * m * .55, a * m * .55, f); } } c.restore();
  if (patch > .4) { c.save(); c.translate(.725, .765); c.rotate(-.12); R(c, -.062, -.045, .124, .09, .012, "#66758a"); R(c, -.062, -.045, .124, .078, .012, "#9aa8ba"); for (const x of [-.042, .042]) for (const y of [-.026, .018]) O(c, x, y, .009, .009, "#46546a"); c.restore(); }
  const fy = top + .055 * (h / .575), fw = w - .11 + .03 * round; R(c, .5 - fw / 2, fy, fw, fh, .075, B.face);
  if (crack > .1) { c.save(); c.globalAlpha *= Math.min(1, crack); line(c, [[.7, .3], [.672, .33], [.69, .352], [.655, .378]], .01, "#8fa3c2"); line(c, [[.672, .33], [.64, .322]], .01, "#8fa3c2"); c.restore(); }
  for (const s of [-1, 1]) {
    const x = .5 + s * (.1 - (.57 - W) * .1) + ex * .05, y = fy + fh / 2 + ey * .03 - (stash > .3 ? .012 : 0), h = .09 * eye * (1 - .12 * round), w2 = .064 * (1 + (eye - 1) * .8) + .03 * round, w = w2;
    if (X) for (const q of [-1, 1]) line(c, [[x - .03, y - .05 * q], [x + .03, y + .05 * q]], .03, B.eyes);
    else if (z > .5) { const h = .115 * (z * 2 - 1); line(c, [[x - .06, y - h / 2], [x + .06, y - h / 2], [x - .06, y + h / 2], [x + .06, y + h / 2]], .034, B.eyes); }
    else R(c, x - w / 2, y - h / 2 * (1 - z * 2), w, h * (1 - z * 2), w / 2, B.eyes); if (!X && z < .5 && round > .3) O(c, x + w * .18, y - h * .2, w * .17, w * .17, B.face); if (!X && z < .5 && eye < .9) R(c, x - w / 2 - .005, y - h / 2 - .008, w + .01, .03 * (1 - eye) * 4, 0, B.face);
    if (specs > .1) { c.strokeStyle = "#e2b45a"; c.lineWidth = .016; c.beginPath(); c.arc(x, y, .066 * specs, 0, 7); c.stroke(); if (s > 0) line(c, [[x - .134, y], [x - .066, y]], .014, "#e2b45a"); }
  }
  if (!o.small) { const ch = num + (num < .13 ? .045 : .06), cw = Math.min(.46, w - .11), cy = fy + fh + .03 + ch / 2; R(c, .5 - cw / 2, cy - ch / 2, cw, ch, .05, B.face); if (o.show != null) digits(c, digitsOf(o.show), .5, cy, num, K.screen.lit, K.screen.unlit); }
  // a cap worn backwards, then headphones
  const cap = own(10, 15); if (cap > 0) { c.save(); c.translate(.5, top + .05); c.scale(cap, cap); blob(c, "#e0394f", (c) => { c.moveTo(-w * .5, .02); c.bezierCurveTo(-w * .5, -.13, w * .5, -.13, w * .5, .02); }); R(c, -w * .5, -.012, w, .034, .012, "#a8243a"); R(c, w * .38, -.01, .16, .036, .018, "#a8243a"); c.restore(); line(c, [[.5, top - .055], [bx, by]], .03, B.metal); O(c, bx, by, .05, .05, o.live ? B.lamp : col(10)); }
  const phones = own(17.5, 27); if (phones > 0) { c.save(); c.translate(.5, fy + fh / 2); c.scale(phones, phones); c.strokeStyle = light ? "#93a1b8" : "#e6ecf5"; c.lineWidth = .04; c.beginPath(); c.moveTo(-w / 2 - .012, 0); c.bezierCurveTo(-w / 2 - .02, -.2, w / 2 + .02, -.2, w / 2 + .012, 0); c.stroke(); for (const s of [-1, 1]) { R(c, s * (w / 2 + .012) - .042, -.075, .084, .15, .035, "#ff5c6a"); R(c, s * (w / 2 + .03) - .02, -.055, .04, .11, .02, "#ff9aa3"); } c.restore(); }
  // a bristle mustache, like an old broom
  if (stash > .2) { c.translate(0, -.012); const g = Math.min(1, (age - 40) / 30), f = g > .5 ? "#f4f6fa" : "#a9b1bd"; for (const [F, d] of [["#7d8aa0", .01], [f, 0]]) for (const s of [-1, 1]) blob(c, F, (c) => { c.moveTo(.5, .452 + d); c.quadraticCurveTo(.5 + s * .07 * stash, .436 + d, .5 + s * .13 * stash, .505 + d); c.lineTo(.5 + s * .1 * stash, .497 + d); c.lineTo(.5 + s * .085 * stash, .512 + d); c.lineTo(.5 + s * .055 * stash, .498 + d); c.lineTo(.5 + s * .035, .51 + d); c.lineTo(.5, .492 + d); }); }
  const tuck = o.tuck ?? 0; if (o.batts > 0 && !o.small) { c.save(); c.translate(.92 - .35 * tuck, .7 + .09 * tuck); c.scale(1 - .2 * tuck, 1 - .2 * tuck); battery(c, 0, 0, .36, o.batts, o.max); c.restore(); R(c, .67, .64 + .06 * tuck, .08, .1, .035, col(-18)); }
}
