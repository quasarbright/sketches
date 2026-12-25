// MOCK: today's robot, getting older. Same parts, same screen on its chest. A baby is a small shiny ball with big eyes, rosy cheeks and a
// smile; old, it's rusty and patched, its antenna is bent and its eyelids droop. No glasses, mustache, hats or diaper (Mike).
import { battery } from "tc/art.js";
import { K } from "tc/look.js";
import { R, O, line, blob, digits, digitsOf } from "./human.js";
// What wears out, by age:  bend rust crack shine
const WEAR = [[0, 0, 0, 0, 1], [20, 0, 0, 0, .8], [35, .15, .38, 0, 0], [50, .45, .75, 0, 0], [65, .75, 1.05, .5, 0], [80, 1.05, 1.35, 1, 0], [100, 1.45, 1.75, 1, 0]];
// Every whole age has to hold up as a drawing of its own, so what he puts on or drops (cheeks, patches) comes or goes within one turn
// What grows: he's built as a round little ball and turns into a box. He only ever gets taller until 20, with no growth spurt (Mike)
//   w, h: his body; r: how round its corners are; face, eye, round: his screen, his eyes and how round they are; arm: how long; ant: antenna
const BUILD = [ // age w    h     r    face  eye  round arm  ant  number
  [0,          .43,  .42,  .21, .165, 1.5,  1,   .3,  .2,  .095],
  [3,          .46,  .445, .195,.168, 1.42, .9,  .45, .35, .1],
  [7,          .505, .49,  .165,.175, 1.25, .55, .75, .6,  .12],
  [12,         .54,  .535, .145,.18,  1.12, .25, .9,  .85, .143],
  [20,         .57,  .575, .13, .185, 1,    0,   1,   1,   .165],
  [48,         .57,  .575, .13, .185, 1,    0,   1,   1,   .165],
  [65,         .575, .57,  .13, .185, .87,  0,   1,   .95, .165],
  [80,         .58,  .56,  .13, .185, .79,  0,   1,   .9,  .165],
  [100,        .585, .545, .13, .185, .71,  0,   1,   .85, .165],
];
const ramp = (a, from, to) => Math.max(0, Math.min(1, (a - from) / (to - from)));
const at = (T, age) => { const a = Math.min(100, age), n = Math.max(1, T.findIndex((r) => r[0] >= a)), p = T[n - 1], q = T[n], k = (a - p[0]) / (q[0] - p[0]); return p.slice(1).map((v, i) => v + (q[i + 1] - v) * k); };
export function oldbot(c, o, age, [ex, ey]) {
  const [bend, rust, crack, shine] = at(WEAR, age), patch = ramp(age, 43, 44), patch2 = ramp(age, 69, 70), [w, h, r, fh, eye, round, arm, ant, num] = at(BUILD, age), X = o.crushed || o.out, z = o.doze ?? 0, W = w;
  const B = K.robot, col = (d) => `hsl(${o.hue}, ${B.sat}%, ${B.light + d}%)`, top = .81 - h, L = .5 - w / 2, baby = 1 - ramp(age, 5, 6);
  c.globalAlpha *= o.alpha ?? 1; if (o.crushed) { c.translate(-.1, .4); c.scale(1.2, .5); }
  if (o.small) { c.translate(.5, .5); c.scale(1.25, 1.25); c.translate(-.5, -(.81 - h / 2 - .04 * ant)); }
  c.translate(.5, .81); c.scale(.96, .96); c.translate(-.5, -.81); if (!o.crushed) O(c, .5, .815, w * .47, .045, "rgba(0,0,0,.28)");
  // antenna: a stub when he's new, bent when he's old
  const bx = .5 + .1 * bend, by = top - .09 * ant + .035 * bend - (ant < .5 ? .02 : 0); c.strokeStyle = B.metal; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.lineWidth = .045; c.moveTo(.5, top + .02); c.lineTo(.5 - .02 * bend, top - .045 * ant); c.lineTo(bx, by); c.stroke();
  const ly = by;
  if (o.live) { const r = .25, g = c.createRadialGradient(bx, ly, 0, bx, ly, r); g.addColorStop(0, `rgba(${B.glow},${B.glowing})`); g.addColorStop(.45, `rgba(${B.glow},.22)`); g.addColorStop(1, `rgba(${B.glow},0)`); c.fillStyle = g; c.fillRect(bx - r, ly - r, r * 2, r * 2); }
  O(c, bx, ly, .05, .05, o.live ? B.lamp : col(10));
  const ah = .17 * Math.min(1, arm) + .11 * Math.max(0, arm - 1), ay = top + h * .39; if (arm > .02) for (const s of [-1, 1]) R(c, s < 0 ? L - .065 * Math.min(1, arm) : L + w - .075, ay, .14 * Math.min(1, arm) + (arm < 1 ? .06 * (1 - arm) : 0), ah, .05, col(-18));
  R(c, L, top, w, h, r, col(-16)); R(c, L, top, w, h - .035, r, col(2));
  // new paint shines
  if (shine > .02) { c.strokeStyle = "#ffffff"; c.lineWidth = .026 * shine; c.lineCap = "round"; c.beginPath(); c.arc(L + r, top + r, r - .04, Math.PI * 1.04, Math.PI * 1.22); c.stroke(); c.beginPath(); c.arc(L + r, top + r, r - .04, Math.PI * 1.34, Math.PI * 1.4); c.stroke(); }
  // rust eats in from the corners, and a plate is riveted over the worst of it
  const RUST = ["#7a3f1d", "#b3622c"], spots = [[.735, .268, .06], [.25, .745, .07], [.765, .6, .04], [.262, .28, .032], [.7, .775, .055], [.232, .5, .034], [.42, .25, .036], [.5, .79, .04], [.77, .44, .03]];
  c.save(); c.beginPath(); c.roundRect(L, top, w, h, r); c.clip(); for (const [i, [x, y, r]] of spots.entries()) { const a = Math.max(0, Math.min(1, rust * 1.7 - i * .22)) * r; if (a > .006) for (const [f, m] of [[RUST[0], 1.25], [RUST[1], .85]]) { O(c, x, y, a * m, a * m * .85, f); O(c, x + a * .7, y + a * .5, a * m * .6, a * m * .5, f); O(c, x - a * .6, y + a * .55, a * m * .55, a * m * .55, f); } } c.restore();
  for (const [k, x, y, a] of [[patch, .725, .765, -.12], [patch2 * .85, .278, .292, -.7]]) if (k > .02) { c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k); R(c, -.062, -.045, .124, .09, .012, "#66758a"); R(c, -.062, -.045, .124, .078, .012, "#9aa8ba"); for (const x of [-.042, .042]) for (const y of [-.026, .018]) O(c, x, y, .009, .009, "#46546a"); c.restore(); }
  const fy = top + .055 * (h / .575), fw = w - .11 + .03 * round; R(c, .5 - fw / 2, fy, fw, fh, .075, B.face);
  if (crack > .01) { c.save(); c.globalAlpha *= Math.min(1, crack); line(c, [[.7, .3], [.672, .33], [.69, .352], [.655, .378]], .01, "#8fa3c2"); line(c, [[.672, .33], [.64, .322]], .01, "#8fa3c2"); c.restore(); }
  for (const s of [-1, 1]) {
    const x = .5 + s * (.1 - (.57 - W) * .1) + ex * .05, y = fy + fh / 2 + ey * .03 - .012 * baby, h = .09 * eye * (1 - .12 * round), w2 = .064 * (1 + (eye - 1) * .8) + .03 * round, w = w2;
    if (X) for (const q of [-1, 1]) line(c, [[x - .03, y - .05 * q], [x + .03, y + .05 * q]], .03, B.eyes);
    else if (z > .5) { const h = .115 * (z * 2 - 1); line(c, [[x - .06, y - h / 2], [x + .06, y - h / 2], [x - .06, y + h / 2], [x + .06, y + h / 2]], .034, B.eyes); }
    else R(c, x - w / 2, y - h / 2 * (1 - z * 2), w, h * (1 - z * 2), w / 2, B.eyes); if (!X && z < .5 && eye < .9) R(c, x - w / 2 - .005, y - h / 2 - .008, w + .01, .18 * (.9 - eye), 0, B.face);
  }
  // rosy cheeks, and a little smile
  if (baby > .01 && !X) { const y = fy + fh / 2 + .046 + ey * .03; for (const s of [-1, 1]) O(c, .5 + s * .128 + ex * .05, y, .028 * baby, .018 * baby, "#ff8fa3"); c.strokeStyle = B.eyes; c.lineWidth = .014 * baby; c.lineCap = "round"; c.beginPath(); c.arc(.5 + ex * .05, y - .008, .024 * baby, .25, Math.PI - .25); c.stroke(); }
  if (!o.small) { const ch = num + (num < .13 ? .045 : .06), cw = Math.min(.46, w - .11 - .04 * baby), cy = fy + fh + .03 - .008 * baby + ch / 2; R(c, .5 - cw / 2, cy - ch / 2, cw, ch, .05, B.face); if (o.show != null) digits(c, digitsOf(o.show), .5, cy, num, K.screen.lit, K.screen.unlit); }
  const tuck = o.tuck ?? 0; if (o.batts > 0 && !o.small) { c.save(); c.translate(.92 - .35 * tuck, .7 + .09 * tuck); c.scale(1 - .2 * tuck, 1 - .2 * tuck); battery(c, 0, 0, .36, o.batts, o.max); c.restore(); R(c, .67, .64 + .06 * tuck, .08, .1, .035, col(-18)); }
}
