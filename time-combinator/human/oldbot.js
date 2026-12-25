// MOCK: today's robot, getting older. Same parts, same screen on its chest. New, it's small and shiny with big eyes; old, it's
// rusty and patched, its antenna is bent, and it needs glasses. Its paint still takes the color of the turn.
import { battery } from "tc/art.js";
import { K } from "tc/look.js";
import { R, O, line, blob, digits, digitsOf } from "./human.js";
//            age size  eye  paci ant  bend rust patch specs stash crack shine
const AGES = [[0, .74, 1.45, 1,  .5,  0,   0,   0,    0,    0,    0,    1], [5, .80, 1.35, 0, .65, 0, 0, 0, 0, 0, 0, 1], [12, .88, 1.2, 0, .85, 0, 0, 0, 0, 0, 0, .8], [20, 1, 1, 0, 1.1, 0, 0, 0, 0, 0, 0, .5], [35, 1, 1, 0, 1, .1, .35, 0, 0, 0, 0, 0],
  [50, 1, .95, 0, 1, .35, .7, 1, 0, 0, 0, 0], [65, 1, .9, 0, .95, .6, .9, 1, 1, .9, .5, 0], [80, .98, .8, 0, .9, .8, 1, 1, 1, 1.1, 1, 0], [100, .96, .7, 0, .85, 1.1, 1.25, 1, 1, 1.3, 1, 0]];
export function oldbot(c, o, age, [ex, ey]) {
  const n = Math.max(1, AGES.findIndex((r) => r[0] >= Math.min(100, age))), p = AGES[n - 1], q = AGES[n], k = (Math.min(100, age) - p[0]) / (q[0] - p[0]), [, size, eye, paci, ant, bend, rust, patch, specs, stash, crack, shine] = p.map((v, i) => v + (q[i] - v) * k);
  c.globalAlpha *= o.alpha ?? 1; const X = o.crushed || o.out, z = o.doze ?? 0;
  if (o.crushed) { c.translate(-.1, .4); c.scale(1.2, .5); }
  const B = K.robot, col = (d) => `hsl(${o.hue}, ${B.sat}%, ${B.light + d}%)`, top = .235;
  c.translate(.5, .81); c.scale(.96, .96); c.translate(-.5, -.81); O(c, .5, .815, .27 * size, .045, "rgba(0,0,0,.28)");
  c.translate(.5, .81); c.scale(size, size); c.translate(-.5, -.81);
  // antenna: short when new, bent when old
  const bx = .5 + .1 * bend, by = top - .09 * ant + .035 * bend; c.strokeStyle = B.metal; c.lineWidth = .036; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.lineWidth = .045; c.moveTo(.5, top + .02); c.lineTo(.5 - .02 * bend, top - .045 * ant); c.lineTo(bx, by); c.stroke(); if (o.live) { const r = .25, g = c.createRadialGradient(bx, by, 0, bx, by, r); g.addColorStop(0, `rgba(${B.glow},${B.glowing})`); g.addColorStop(.45, `rgba(${B.glow},.22)`); g.addColorStop(1, `rgba(${B.glow},0)`); c.fillStyle = g; c.fillRect(bx - r, by - r, r * 2, r * 2); }
  O(c, bx, by, .05, .05, o.live ? B.lamp : col(10));
  R(c, .15, .46, .14, .17, .05, col(-18)); R(c, .71, .46, .14, .17, .05, col(-18));
  R(c, .215, top, .57, .575, .13, col(-16)); R(c, .215, top, .57, .54, .13, col(2));
  // new paint shines
  if (shine > .1) line(c, [[.262, .36], [.262, .33]], .028 * shine, "#ffffff"), line(c, [[.275, .292], [.29, .28]], .028 * shine, "#ffffff");
  // rust eats in from the corners, and a plate is riveted over the worst of it
  const RUST = ["#7a3f1d", "#b3622c"], spots = [[.735, .268, .06], [.25, .745, .07], [.765, .6, .04], [.262, .28, .032], [.7, .775, .055], [.232, .5, .034]];
  c.save(); c.beginPath(); c.roundRect(.215, top, .57, .575, .13); c.clip(); for (const [i, [x, y, r]] of spots.entries()) { const a = Math.max(0, Math.min(1, rust * 1.7 - i * .22)) * r; if (a > .006) for (const [f, m] of [[RUST[0], 1.25], [RUST[1], .85]]) { O(c, x, y, a * m, a * m * .85, f); O(c, x + a * .7, y + a * .5, a * m * .6, a * m * .5, f); O(c, x - a * .6, y + a * .55, a * m * .55, a * m * .55, f); } } c.restore();
  if (patch > .4) { c.save(); c.translate(.725, .765); c.rotate(-.12); R(c, -.062, -.045, .124, .09, .012, "#66758a"); R(c, -.062, -.045, .124, .078, .012, "#9aa8ba"); for (const x of [-.042, .042]) for (const y of [-.026, .018]) O(c, x, y, .009, .009, "#46546a"); c.restore(); }
  R(c, .27, .29, .46, .185, .075, B.face);
  if (crack > .1) { c.save(); c.globalAlpha *= Math.min(1, crack); line(c, [[.7, .3], [.672, .33], [.69, .352], [.655, .378]], .01, "#8fa3c2"); line(c, [[.672, .33], [.64, .322]], .01, "#8fa3c2"); c.restore(); }
  for (const s of [-1, 1]) {
    const x = .5 + s * .1 + ex * .055, y = .3825 + ey * .03 - (stash > .3 ? .012 : 0), h = .09 * eye, w = .064 * (1 + (eye - 1) * .8);
    if (X) for (const q of [-1, 1]) line(c, [[x - .03, y - .05 * q], [x + .03, y + .05 * q]], .03, B.eyes);
    else if (z > .5) { const h = .115 * (z * 2 - 1); line(c, [[x - .06, y - h / 2], [x + .06, y - h / 2], [x - .06, y + h / 2], [x + .06, y + h / 2]], .034, B.eyes); }
    else R(c, x - w / 2, y - h / 2 * (1 - z * 2), w, h * (1 - z * 2), w / 2, B.eyes); if (!X && z < .5 && eye < .9) R(c, x - w / 2 - .005, y - h / 2 - .008, w + .01, .03 * (1 - eye) * 4, 0, B.face);
    if (specs > .1) { c.strokeStyle = "#e2b45a"; c.lineWidth = .016; c.beginPath(); c.arc(x, y, .066 * specs, 0, 7); c.stroke(); if (s > 0) line(c, [[x - .134, y], [x - .066, y]], .014, "#e2b45a"); }
  }
  if (!o.small) R(c, .27, .505, .46, .225, .05, B.face); if (o.show != null && !o.small) digits(c, digitsOf(o.show), .5, .6175, .165, K.screen.lit, K.screen.unlit);
  // a bristle mustache, like an old broom
  if (stash > .2) { c.translate(0, -.012); const g = Math.min(1, (age - 40) / 30), f = g > .5 ? "#f4f6fa" : "#a9b1bd"; for (const [F, d] of [["#7d8aa0", .01], [f, 0]]) for (const s of [-1, 1]) blob(c, F, (c) => { c.moveTo(.5, .452 + d); c.quadraticCurveTo(.5 + s * .07 * stash, .436 + d, .5 + s * .13 * stash, .505 + d); c.lineTo(.5 + s * .1 * stash, .497 + d); c.lineTo(.5 + s * .085 * stash, .512 + d); c.lineTo(.5 + s * .055 * stash, .498 + d); c.lineTo(.5 + s * .035, .51 + d); c.lineTo(.5, .492 + d); }); }
  if (paci > .5) { O(c, .5, .47, .07, .046, "#ffffff"); O(c, .5, .47, .034, .026, "#7fc7ff"); c.strokeStyle = "#7fc7ff"; c.lineWidth = .013; c.beginPath(); c.arc(.5, .49, .024, 0, Math.PI); c.stroke(); }
  const tuck = o.tuck ?? 0; if (o.batts > 0 && !o.small) { c.save(); c.translate(.92 - .35 * tuck, .7 + .09 * tuck); c.scale(1 - .2 * tuck, 1 - .2 * tuck); battery(c, 0, 0, .36, o.batts, o.max); c.restore(); R(c, .67, .64 + .06 * tuck, .08, .1, .035, col(-18)); }
}
