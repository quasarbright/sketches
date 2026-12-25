// MOCK, not in the game: a person instead of the robot, whose age is the number of turns he's lived. Same middle, same
// size and same number on the chest as the robot, so everything else in the game fits round him.
//   his lamp is lit on the one you're moving (the robot's antenna), and only his clothes take the color of the turn
import { K } from "tc/look.js";
import { digitsOf } from "tc/turns.js";
import { battery } from "tc/art.js";

// which one: ?who=beard or hair (the astronauts still in the running), robot, or from round 1 lamp, inventor, hoodie, space, runner, gent, worker or block
export const DESIGN = { now: new URLSearchParams(location.search).get("who") || "beard" }; if (DESIGN.now === "bald") DESIGN.now = "beard";
export const R = (c, x, y, w, h, r, f) => { if (w <= 0 || h <= 0) return; c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); c.fill(); };
export const O = (c, x, y, rx, ry, f) => { if (rx <= 0 || ry <= 0) return; c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
export const line = (c, pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
export const blob = (c, f, fn) => { c.fillStyle = f; c.beginPath(); fn(c); c.closePath(); c.fill(); };
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

// ---------- what he looks like at each age; in between, it blends, so he gets a little older every turn ----------
//        age  top  spike fringe side gray stash beard specs brow line eye  cheek paci tooth  hw    head  leg  torso  wide stoop cane
const AGES = [
  [0, .10, .0, .0, .0, 0, 0, 0, 0, .0, 0, 1.3, 1, 1, 0, .262, 0.72, .0, .205, 0.38, 0, 0],
  [3, .35, .3, .2, .2, 0, 0, 0, 0, .0, 0, 1.25, 1, 1, 0, .258, 0.72, 0.01, .205, 0.37, 0, 0],
  [5, .55, .5, .5, .3, 0, 0, 0, 0, .3, 0, 1.2, .8, 0, 1, .25, 0.71, 0.03, 0.2, 0.37, 0, 0],
  [11, .75, .8, .8, .4, 0, 0, 0, 0, .5, 0, 1.12, .6, 0, 1, .24, .76, 0.115, .22, .39, 0, 0],
  [17, 1.3, 1.2, 1.1, .8, 0, 0, 0, 0, .8, 0, 1.0, .1, 0, 0, .228, .73, .16, .24, .39, 0, 0],
  [24, 1.0, .8, .6, .5, 0, .1, 0, 0, .9, 0, 1.0, 0, 0, 0, .222, .72, .185, .26, .41, 0, 0],
  [34, .85, .6, .3, .5, 0, .9, 0.75, 0, 1, 0, .95, 0, 0, 0, .222, .72, .185, .26, .43, 0, 0],
  [46, .55, .4, .0, .5, .3, 1, 0, 0, 1, .3, .9, 0, 0, 0, .225, .72, .18, .265, .45, 0, 0],
  [58, .22, .2, .0, .7, .7, 1.1, 0, 1, 1.1, .6, .88, 0, 0, 0, .228, .73, .165, .265, .45, .15, 0],
  [70, .0, .0, .0, 1.0, 1, 1.2, 0, 1, 1.3, .8, .85, 0, 0, 0, .228, .74, .13, .255, .43, .5, .6],
  [84, .0, .0, .0, 1.2, 1, 1.3, 1.0, 1, 1.5, 1, .8, 0, 0, 0, .226, .75, .10, .24, .41, .9, 1],
  [100, .0, .0, .0, 1.35, 1, 1.4, 1.7, 1, 1.7, 1, .75, 0, 0, 0, .224, .76, .07, .23, .40, 1.1, 1],
];
const NAMES = ["age", "top", "spike", "fringe", "side", "gray", "stash", "beard", "specs", "brow", "wrinkle", "eye", "cheek", "paci", "tooth", "hw", "head", "leg", "torso", "wide", "stoop", "cane"];
export function lookAt(age, build = "grow") {
  const a = Math.max(0, Math.min(100, age)); let n = AGES.findIndex((r) => r[0] >= a); n = Math.max(1, n);
  const p = AGES[n - 1], q = AGES[n], k = (a - p[0]) / (q[0] - p[0]), P = {}; NAMES.forEach((name, i) => (P[name] = p[i] + (q[i] - p[i]) * k));
  P.specs = Math.max(0, Math.min(1, (a - 52) / 4)); // he gets glasses at 52, over a few turns
  if (build === "head") Object.assign(P, { head: 1, leg: .02, torso: .27, wide: .44, stoop: P.stoop * .3 });
  const D = DESIGNS[DESIGN.now];
  if (D?.steady) {
    // Every whole age has to hold up as a drawing of its own (Mike: "the tweens on the aging look super weird"). So hair, beard, brows and
    // wrinkles are always full size and come in by color, from his skin's. Things he puts on or drops (the pacifier) do it within one turn
    const up = (from, to) => Math.max(0, Math.min(1, (a - from) / (to - from))), paci = 1 - up(3, 4);
    if (a > 20) { const g = lookAt(20, build); for (const k of ["head", "leg", "torso", "hw", "wide"]) P[k] = g[k]; }
    if (a < 12) { const k = a / 12; P.head = .57 + (P.head - .57) * k ** .8; P.leg *= k; }
    Object.assign(P, { stoop: 0, paci, tooth: 0, fringe: 0, side: 0, spike: 0, top: 0, specs: 0, wrinkle: 0, wr: up(28, 100) * .82, old: up(78, 100), clock: Math.min(1, .8 + a / 60) });
    P.browIn = up(7, 13); P.brow = Math.max(P.brow, .6); P.brow += .9 * P.old; P.eye *= 1 - .25 * P.old; P.gray = D.steady === "beard" ? up(54, 76) : up(34, 70); P.cane = 0;
    P.curl = 1 - up(4, 5); P.grown = up(3, 8); P.recede = D.steady === "beard" ? up(31, 50) : 0; // his beard comes first, then his hair goes, still brown, and only then what is left turns gray (Mike)
    P.beardIn = D.steady === "beard" ? up(21, 30) : 0; P.beard = P.beardIn && .1 + .4 * P.beardIn + up(30, 40) * .15 + up(40, 100) * .9; P.stash = D.steady === "beard" ? .85 * up(24, 29) : 0;
  }
  return P;
}
const INK = "#2a1a16", GRAY = "#a9b1bd", bright = () => document.documentElement.dataset.look === "bright", WHITE = () => (bright() && !DESIGNS[DESIGN.now]?.steady ? "#ccd5e1" : "#f4f6fa");
const hairOf = (from, g) => (g < .6 ? mix(from, GRAY, g / .6) : mix(GRAY, WHITE(), (g - .6) / .4));
// from brown to white by way of a dark, slightly cool gray: straight from brown to gray passes through a yellowish tan (Mike)
const steadyHair = (from, g) => { const T = [from, "#54443d", "#66666b", "#a6abb8", "#f4f6fa"], q = Math.min(3.999, g * 4), n = Math.floor(q); return mix(T[n], T[n + 1], q - n); };
const PALE = ["#f3c19a", "#d99a70", "#ef8f7e"], TAN = ["#dba274", "#b97d50", "#d9735f"], BROWN = ["#b0754d", "#875434", "#c4624a"];
// hat: what's on his head; hair: its color when young; curls: round hair that stands out all over; wild: how much of it stays when
// he's old; clock: what the number on his chest is; wear: what he has on. All of them age by the same table
export const DESIGNS = {
  lamp: { hat: "lamp", hair: "#d9622b", skin: PALE, wear: "sweater", clock: "screen" },
  inventor: { hat: "goggles", hair: "#6b3a1f", skin: PALE, wear: "coat", clock: "round", wild: 1 },
  hoodie: { hat: "hood", hair: "#3b2a28", skin: TAN, wear: "hoodie", clock: "chain" },
  space: { hat: "helmet", hair: "#e0a63a", skin: PALE, wear: "space", clock: "panel" },
  // rounds 2 and 3 (Mike): one hair as a baby, he never gets shorter, and he wrinkles. "hair" keeps his hair, "beard" goes bald and has a beard
  hair: { hat: "helmet", hair: "#8a4b22", skin: PALE, wear: "space", clock: "panel", steady: "hair" },
  beard: { hat: "helmet", hair: "#8a4b22", skin: PALE, wear: "space", clock: "panel", steady: "beard" },
  runner: { hat: "band", hair: "#46302b", skin: BROWN, wear: "track", clock: "stopwatch", curls: 1 },
  gent: { hat: "bowler", hair: "#7a3f1f", skin: PALE, wear: "suit", clock: "pocket" },
  worker: { hat: "cap", hair: "#4b2f22", skin: TAN, wear: "overalls", clock: "alarm" },
  block: { hat: null, hair: "#c9561f", skin: PALE, wear: "sweater", clock: "screen", square: 1 },
};
let SKIN, SHADE, BLUSH, D;

// Only four in all, two on his forehead and one by each eye: more was "too crazy", and lines by the mouth made his cheeks look puffy (Mike, Pam)
const FOLD = "#b87850";
function wrinkles(c, k, sx, eyeY, hw) {
  const fold = (from, [a, b, e], w = .013) => { const q = Math.max(0, Math.min(1, (k - from) / .14)); if (q <= 0) return; c.strokeStyle = mix(SKIN, FOLD, q); c.lineWidth = w; c.lineCap = "round"; c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(...b, ...e); c.stroke(); };
  for (const s of [-1, 1]) fold(.2, [[s * .138 + sx, eyeY + .012], [s * .152 + sx, eyeY + .004], [s * .168 + sx, eyeY - .014]]);
  const top = eyeY - .112; for (const [from, y, w] of [[.12, 0, .1], [.45, -.036, .11]]) fold(from, [[-w + sx, top + y], [sx, top + y - .02], [w + sx, top + y]]);
}

// The head, drawn round (0, 0) at the middle of the chin, about .42 tall. ex, ey: where he's looking
function head(c, P, o, ex, ey) {
  const B = K.robot, col = (d) => `hsl(${o.hue}, ${B.sat}%, ${B.light + d}%)`, covered = ["hood", "cap", "bowler"].includes(D.hat), hair = (D.steady ? steadyHair : hairOf)(D.hair, P.gray), dark = mix(hair, "#2a1a30", .3), hw = P.hw + (D.square ? .03 : 0), H = .4, mid = -.2, sx = ex * .045, up = -H;
  const eyeY = -.155 + ey * .025, bandY = -.292 + ey * .012;
  if (D.hat === "hood") { for (const [f, d] of [[col(-26), .015], [col(-10), 0]]) blob(c, f, (c) => { const w = hw + .065; c.moveTo(-w, -.1 + d); c.bezierCurveTo(-w - .02, up - .07 + d, -w * .5, up - .1 + d, 0, up - .1 + d); c.bezierCurveTo(w * .5, up - .1 + d, w + .02, up - .07 + d, w, -.1 + d); c.quadraticCurveTo(w * .8, .05, 0, .06); c.quadraticCurveTo(-w * .8, .05, -w, -.1 + d); }); }
  if (D.hat === "helmet") { O(c, 0, -.2, .27, .26, bright() ? "rgba(52,78,122,.72)" : "rgba(150,195,255,.2)"); }
  if (D.curls) { const r = .05 + .07 * Math.min(1.3, P.top + P.side * .5); for (const [f, d] of [[dark, .014], [hair, 0]]) for (let i = 0; i <= 10; i++) { const a = Math.PI * (1.12 + (i / 10) * -1.24), k = P.top < .25 && Math.abs(i - 5) < 4 ? P.top * 3 : 1; if (P.gray + P.top > .15 && k > .5) O(c, Math.cos(a) * (hw + r * .25), -.21 - Math.sin(a) * (.17 + r * .3) + d, r * k, r * k, f); } }
  // hair behind: the sides, which puff out as he ages
  if (P.side > 0 && !D.curls && D.hat !== "hood") for (const s of [-1, 1]) { const r = (.045 + .05 * P.side) * (D.wild && P.side > .5 ? 1.25 : 1) * (D.hat === "helmet" ? .8 : 1); for (const [f, d] of [[dark, .012], [hair, 0]]) { O(c, s * (hw - .012 + P.side * .018), -.2 + d, r, r * 1.15, f); O(c, s * (hw + P.side * .012), -.13 + d, r * .75, r * .8, f); } }
  // the top: a tuft of locks standing up out of the headlamp's strap
  const n = 7, tuft = (d) => (c) => { const w = hw * (.96 + .06 * P.top), h = .13 * P.top; c.moveTo(-w, bandY + .05); c.lineTo(-w, bandY - .02 + d);
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, X = (k) => -w + 2 * w * k, Y = (k) => bandY - .02 - (.095 + h * .55) * Math.sin(Math.PI * Math.min(.94, Math.max(.06, k))) ** .7, m = (a + b) / 2 + (a - .5) * .1, t = h * .8 * P.spike * (.7 + .5 * Math.sin(i * 2.4 + 1)) + .01; c.quadraticCurveTo(X(a), Y(a) + d, X(m) + (a - .43) * .06, Y(m) - t + d); c.quadraticCurveTo(X(b) - .01, Y(b) + d, X(b), Y(b) + .012 + d); }
    c.lineTo(w, bandY + .05); };
  // ears, then the head: a dome with a rounded jaw
  if (D.hat !== "hood") for (const s of [-1, 1]) O(c, s * (hw + .004) + sx * -.4, -.15, .034, .045, SHADE);
  const jaw = (c, d) => { const j = hw * (.80 + .15 * P.cheek); if (D.square) { c.roundRect(-hw, up + .02 + d, hw * 2, -up - .02, .09); return; } c.moveTo(-hw, mid + d); c.bezierCurveTo(-hw, up - .015 + d, hw, up - .015 + d, hw, mid + d); c.bezierCurveTo(hw + .012 * P.cheek, -.05 + d, j * .75, d, 0, d); c.bezierCurveTo(-j * .75, d, -hw - .012 * P.cheek, -.05 + d, -hw, mid + d); }, skull = (f, d) => blob(c, f, (c) => jaw(c, d));
  skull(SHADE, .012); skull(SKIN, 0);
  c.save(); if (D.hat === "helmet") { c.beginPath(); c.ellipse(0, -.2, .27, .26, 0, 0, 7); c.clip(); }
  if (P.top > .2 && !covered && !D.curls && !D.square) { const k = Math.min(1, (P.top - .2) / .25); c.save(); c.translate(0, bandY); c.scale(1, k); c.translate(0, -bandY); blob(c, dark, tuft(.014)); blob(c, hair, tuft(0)); c.restore(); }
  c.restore();
  if (P.top < .4) { const k = Math.min(1, (.4 - P.top) / .2) * Math.min(1, P.top / .1); if (k > .05 && P.gray < .1 && !covered && !D.steady) { c.strokeStyle = hair; c.lineWidth = .028 * k; c.lineCap = "round"; c.beginPath(); c.moveTo(0, up + .02); c.bezierCurveTo(-.05, up - .075 * k, .075, up - .1 * k, .035, up - .03); c.stroke(); } }
  if (P.wr > 0) wrinkles(c, P.wr, sx, eyeY, hw);
  // the beard goes round the jaw, over the wrinkles and under everything else on the face
  if (D.steady && P.beardIn > 0) {
    // it comes in along his jaw, already its full color, and its upper edge climbs until it's a full beard
    const g = P.beardIn, m = (a, z) => a + (z - a) * g, L = (.012 + .075 * P.beard) * g, X = hw + m(0, .02), x = hw + m(0, .006), top = m(-.15, -.13 + .03 * (1 - Math.min(1, P.beard))), y = m(.0, -.09);
    for (const [f, d] of [[dark, .012 * g], [hair, 0]]) blob(c, f, (c) => { c.moveTo(-x, top); c.bezierCurveTo(-X, m(-.05, -.03) + d, -hw * m(.7, .62), L * .75 + d, -.035, L + d); c.quadraticCurveTo(0, L + .008 * g + d, .035, L + d); c.bezierCurveTo(hw * m(.7, .62), L * .75 + d, X, m(-.05, -.03) + d, x, top);
      c.bezierCurveTo(hw * m(.96, .78), m(-.05, -.088), hw * m(.66, .6) + sx * g, y, hw * m(.15, .5) + sx * g, y); c.lineTo(-hw * m(.15, .5) + sx * g, y); c.bezierCurveTo(-hw * m(.66, .6) + sx * g, y, -hw * m(.96, .78), m(-.05, -.088), -x, top); });
  }
  if (P.cheek > 0) for (const s of [-1, 1]) O(c, s * hw * .66 + sx, -.098, .034 * P.cheek, .022 * P.cheek, BLUSH);
  // forehead lines
  if (P.wrinkle > .25) for (const s of [-1, 1]) line(c, [[s * (hw - .035) + sx * .6, eyeY + .035], [s * (hw - .06) + sx * .6, eyeY + .05]], .011 * P.wrinkle, SHADE);
  // locks that hang out under the strap
  if (D.square) { const h = Math.min(1, P.top) * .1; if (P.top > .15) for (const [f, d] of [[dark, .014], [hair, 0]]) blob(c, f, (c) => { const y = up + .02; c.moveTo(-hw - .012, y + .12 * Math.min(1, P.side * 2) + d); c.lineTo(-hw - .012, y - h * .5 + d); const n = 6; for (let i = 0; i < n; i++) { const X = -hw - .012 + (hw * 2 + .024) * (i + 1) / n; c.lineTo(X - (hw * 2) / n * .35, y - h * (.75 + .5 * P.spike * (i % 2)) + d); c.lineTo(X, y - h * .5 + d); } c.lineTo(hw + .012, y + .12 * Math.min(1, P.side * 2) + d); c.lineTo(hw - .03, y + .045 + .03 * P.fringe + d); for (let i = 3; i >= 0; i--) c.lineTo(-hw + .03 + (hw * 2 - .06) * i / 3.5, y + (i % 2 ? .03 : .06) * (.5 + P.fringe) + d); }); }
  if (D.hat === "hood" && P.top > .3) R(c, -hw * .86, up + .02, hw * 1.72, bandY - up, .03, hair);
  if (P.fringe > .05 && !D.square && !D.curls) for (const [f, d] of [[dark, .012], [hair, 0]]) for (const [x, w, h] of [[-.135, .055, .058], [-.06, .06, .044], [.075, .06, .05], [.145, .05, .062]]) blob(c, f, (c) => { const X = x * hw / .235; c.moveTo(X - w, bandY - .02); c.quadraticCurveTo(X - w * .5, bandY + h * P.fringe * .8 + d, X - .012, bandY + .02 + h * P.fringe + d); c.quadraticCurveTo(X + w * .7, bandY + h * P.fringe * .5 + d, X + w, bandY - .02); });
  if (D.steady && P.grown > 0) {
    // the hairline: it climbs at the temples first and in the middle last, until only the sides are left
    const w = hw + .01, k = Math.max(P.recede, .72 * (1 - P.grown)), m = (a, b, q) => a + (b - a) * q, t = Math.min(1, k * 1.5), u = Math.max(0, k * 1.5 - .5) * 2.6, T = up - .05, tint = (f) => mix(SKIN, f, Math.min(1, P.grown * 5));
    const face = (d) => { c.beginPath(); c.rect(-1, -1, 2, 2); c.moveTo(-w, -.165 + d); c.quadraticCurveTo(-w + .034, -.18 + d, m(-w + .038, -w + .03, t), m(-.25, -.262, t) + d); c.quadraticCurveTo(m(-hw * .62, -hw * .8, t), m(-.268, -.40, t) + d, -hw * .42, m(-.318, -.35, t) - .08 * u + d);
      c.bezierCurveTo(-hw * .1, m(-.268, -.29, t) - .14 * u + d, m(hw * .55, hw * .8, t), m(-.292, -.43, t) - .02 * u + d, m(w - .038, w - .03, t), m(-.25, -.262, t) + d); c.quadraticCurveTo(w - .034, -.18 + d, w, -.165 + d); c.lineTo(w, .4); c.lineTo(-w, .4); c.closePath(); };
    for (const [f, d] of [[dark, .012], [hair, 0]]) { c.save(); face(d); c.clip("evenodd"); blob(c, tint(f), (c) => { c.moveTo(-w, -.165 + d); c.bezierCurveTo(-w - .012, T, w + .012, T, w, -.165 + d); }); c.restore(); }
  }
  // a baby's one hair
  if (D.steady && P.curl > 0) { const k = P.curl, y = up + .05; c.strokeStyle = hair; c.lineWidth = .026; c.lineCap = "round"; c.beginPath(); c.moveTo(-.01, y); c.bezierCurveTo(-.02 * k, y - .1 * k, .1 * k, y - .07 * k, .075 * k, y + .015 * k); c.bezierCurveTo(.06 * k, y + .065 * k, .015 * k, y + .05 * k, .03 * k, y + .012 * k); c.stroke(); }
  // eyes
  const z = o.doze ?? 0, gap = .088;
  for (const s of [-1, 1]) {
    const x = s * gap + sx, r = .031 * P.eye;
    if (o.crushed || o.out) { for (const q of [-1, 1]) line(c, [[x - .032, eyeY - .032 * q], [x + .032, eyeY + .032 * q]], .024, INK); continue; }
    const open = Math.max(0, 1 - z * 2); if (open > .05) { O(c, x, eyeY, r, r * 1.35 * open, INK); O(c, x + r * .3, eyeY - r * .55 * open, r * .34, r * .34 * open, "#fff"); }
    if (z > .5) { const k = (z * 2 - 1) * (1 + .15 * (o.nod ?? 0)), w = .1, h = .092 * k, y = eyeY - .015 * (o.nod ?? 0), zed = [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x - w / 2, y + h / 2], [x + w / 2, y + h / 2]]; line(c, zed, .056, INK); line(c, zed, .03, "#fff"); }
  }
  // his eyelids get heavy
  if (P.wr > .4 && !o.crushed && !o.out && z < .5) for (const s of [-1, 1]) { const k = (P.wr - .4) / .6, x = s * gap + sx; blob(c, SHADE, (c) => { c.moveTo(x - .036, eyeY - .02); c.quadraticCurveTo(x, eyeY - .036 - .044 * k, x + .036, eyeY - .02); c.quadraticCurveTo(x, eyeY - .036 + .012 * k, x - .036, eyeY - .02); }); }
  if (P.specs > .05) for (const s of [-1, 1]) { c.strokeStyle = "#3a4150"; c.lineWidth = .016; c.beginPath(); c.arc(s * gap + sx, eyeY, .068 * P.specs, 0, 7); c.stroke(); line(c, [[s * (gap + .068 * P.specs) + sx, eyeY], [s * hw, eyeY - .01]], .014, "#3a4150"); if (s > 0) line(c, [[-.022 + sx, eyeY - .006], [.022 + sx, eyeY - .006]], .014, "#3a4150"); }
  if (P.brow > .04) for (const s of [-1, 1]) { const l = .035 * Math.min(1, P.brow / .4); line(c, [[s * (gap - l) + sx, eyeY - .069 - .006 * P.gray], [s * (gap + l) + sx, eyeY - .062 + .004 * P.brow]], .014 * Math.min(1, P.brow / .4) + .009 * P.brow, mix(SKIN, mix(dark, hair, .6 * Math.min(1, P.gray / .4)), D.steady ? P.browIn : 1)); }
  // nose and mouth
  const N = 1 - P.cheek * .7; O(c, sx * 1.5, -.108, .02 + .008 * N + .006 * P.gray, .016 + .008 * N, SHADE);
  const my = -.062;
  if (D.steady) {
    if (o.crushed || o.out) { R(c, sx - .035, my - .006, .07, .02, .01, INK); R(c, sx - .005, my, .05, .06, .025, "#ee6a78"); }
    else { c.strokeStyle = INK; c.lineWidth = .016; c.lineCap = "round"; c.beginPath(); c.moveTo(sx - .036, my - .004); c.quadraticCurveTo(sx + .001, my + .026, sx + .038, my - .006); c.stroke();
      if (P.paci > .02) { const k = P.paci; c.save(); c.translate(sx, my + .004 + .16 * (1 - k)); O(c, 0, 0, .062, .042, "#ffffff"); O(c, 0, 0, .03, .024, "#7fc7ff"); c.strokeStyle = "#7fc7ff"; c.lineWidth = .012; c.beginPath(); c.arc(0, .018, .022, 0, Math.PI); c.stroke(); c.restore(); } }
  } else if (P.paci < .5) { if (o.crushed || o.out) { R(c, sx - .035, my - .006, .07, .02, .01, INK); R(c, sx - .005, my, .05, .06, .025, "#ee6a78"); }
    else if (P.stash < .5) { if (P.tooth > .3) { blob(c, INK, (c) => { c.moveTo(sx - .05, my - .012); c.quadraticCurveTo(sx, my - .004, sx + .05, my - .012); c.quadraticCurveTo(sx, my + .06, sx - .05, my - .012); }); R(c, sx - .024, my - .01, .022, .02, .004, "#fff"); } else { c.strokeStyle = INK; c.lineWidth = .016; c.lineCap = "round"; c.beginPath(); c.moveTo(sx - .036, my - .004); c.quadraticCurveTo(sx + .004, my + .024, sx + .038, my - .01); c.stroke(); } }
    else if (P.beard > .3) O(c, sx, my + .012, .03, .014, "#7d3a30"); }
  else { O(c, sx, my + .004, .062, .042, "#ffffff"); O(c, sx, my + .004, .03, .024, "#7fc7ff"); c.strokeStyle = "#7fc7ff"; c.lineWidth = .012; c.beginPath(); c.arc(sx, my + .022, .022, 0, Math.PI); c.stroke(); }
  // the mustache joins the beard at both ends from its first turn, thin, and thickens down toward his smile
  if (D.steady && P.stash > 0) { const t = P.stash / .85, e = hw * .76; for (const [f, d] of [[dark, .009 * t], [hair, 0]]) blob(c, f, (c) => { c.moveTo(sx, -.09); c.bezierCurveTo(sx + .05, -.104, e - .03 + sx * .5, -.09, e, -.06); c.lineTo(e, -.06 + .03 * t + d); c.bezierCurveTo(e - .05 + sx * .5, -.09 + .034 * t + d, sx + .05, -.098 + .034 * t + d, sx, -.088 + .02 * t + d); c.bezierCurveTo(sx - .05, -.098 + .034 * t + d, -e + .05 + sx * .5, -.09 + .034 * t + d, -e, -.06 + .03 * t + d); c.lineTo(-e, -.06); c.bezierCurveTo(-e + .03 + sx * .5, -.09, sx - .05, -.104, sx, -.09); }); }
  else if (P.stash > (D.steady ? .02 : .15)) { const m = D.steady ? .85 : P.stash, t = D.steady ? P.stash / .85 : Math.min(1, m); for (const [f, d] of [[dark, .01], [hair, 0]]) for (const s of [-1, 1]) blob(c, f, (c) => { c.moveTo(sx, -.092 + d); c.quadraticCurveTo(sx + s * .05 * m, -.105 + d, sx + s * .085 * m, -.055 - .037 * (1 - t) + d); c.quadraticCurveTo(sx + s * .04 * m, -.048 - .044 * (1 - t) + d, sx, -.066 - .026 * (1 - t) + d); }); }
  // ---- what's on his head ----
  const strapOf = (color) => { c.save(); c.beginPath(); c.rect(-hw - .004, bandY - .03, hw * 2 + .008, .06); c.clip(); blob(c, color, (c) => { c.moveTo(-hw - .01, bandY - .012); c.quadraticCurveTo(0, bandY - .032, hw + .01, bandY - .012); c.lineTo(hw + .01, bandY + .026); c.quadraticCurveTo(0, bandY + .008, -hw - .01, bandY + .026); }); c.restore(); };
  if (D.hat === "lamp") { strapOf("#39455a");
  const s = .8 / P.head, lx = sx * .9, ly = bandY - .008; c.save(); c.translate(lx, ly); c.scale(s, s);
  if (o.live) { const r = .24, g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(${B.glow},${B.glowing + .15})`); g.addColorStop(.45, `rgba(${B.glow},.28)`); g.addColorStop(1, `rgba(${B.glow},0)`); c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2); }
  O(c, 0, 0, .064, .064, "#232c3b"); O(c, 0, 0, .05, .05, o.live ? B.lamp : "#74839b"); if (o.live) O(c, 0, 0, .026, .026, "#fff8e2"); else O(c, -.014, -.016, .014, .012, "#a9b7cc"); c.restore(); }
  if (D.hat === "goggles") { strapOf("#5a3b2a"); const s = .82 / P.head; c.save(); c.translate(sx * .9, bandY - .008); c.scale(s, s); for (const q of [-1, 1]) { O(c, q * .078, 0, .078, .07, "#8a5a34"); O(c, q * .078, 0, .06, .053, "#e2b45a"); O(c, q * .078, 0, .046, .04, "#2b4a63"); line(c, [[q * .078 - .022, .004], [q * .078 + .004, -.02]], .014, "#bfe6ff"); } c.restore(); }
  if (D.hat === "band") { strapOf(col(2)); }
  if (D.hat === "hood") { c.fillStyle = col(2); c.beginPath(); const w = hw + .06; c.moveTo(-w, -.1); c.bezierCurveTo(-w - .02, up - .07, -w * .5, up - .095, 0, up - .095); c.bezierCurveTo(w * .5, up - .095, w + .02, up - .07, w, -.1); c.quadraticCurveTo(w * .95, -.02, w * .72, .03); c.quadraticCurveTo(hw + .012, -.06, hw - .008, -.17); c.bezierCurveTo(hw - .01, up + .06, hw * .5, up + .055, 0, up + .055); c.bezierCurveTo(-hw * .5, up + .055, -hw + .01, up + .06, -hw + .008, -.17); c.quadraticCurveTo(-hw - .012, -.06, -w * .72, .03); c.quadraticCurveTo(-w * .95, -.02, -w, -.1); c.fill(); }
  if (D.hat === "helmet") { c.strokeStyle = bright() ? "#a3b1c6" : "#f1f5fb"; c.lineWidth = .036; c.beginPath(); c.ellipse(0, -.2, .283, .272, 0, 0, 7); c.stroke(); c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = .02; c.lineCap = "round"; c.beginPath(); c.arc(0, -.2, .235, 3.5, 4.15); c.stroke(); for (const s of [-1, 1]) R(c, s * .295 - .025, -.26, .05, .12, .02, col(-12)); }
  if (D.hat === "cap") { const y = bandY + .012; blob(c, col(-16), (c) => { c.moveTo(-hw - .014, y + .03); c.bezierCurveTo(-hw - .01, up - .1, hw + .01, up - .1, hw + .014, y + .03); }); blob(c, col(2), (c) => { c.moveTo(-hw - .014, y + .008); c.bezierCurveTo(-hw - .01, up - .105, hw + .01, up - .105, hw + .014, y + .008); }); O(c, 0, up - .06, .022, .014, col(-16)); R(c, -hw * .86 + ex * .11, y - .004, hw * 1.72, .058, .03, col(-26)); R(c, -hw * .86 + ex * .11, y - .012, hw * 1.72, .046, .024, col(-8)); }
  if (D.hat === "bowler") { const y = bandY - .012; for (const [f, d] of [["#333e52", .012], ["#566581", 0]]) { blob(c, f, (c) => { c.moveTo(-hw * .82, y + d); c.bezierCurveTo(-hw * .92, up - .13 + d, hw * .92, up - .13 + d, hw * .82, y + d); }); R(c, -hw * 1.24, y - .014 + d, hw * 2.48, .044, .022, f); } R(c, -hw * .83, y - .055, hw * 1.66, .042, .004, col(0)); }
}

// the number, in the same lit bars as the clock on the wall
const SEG = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
export function digits(c, str, x, y, h, on, off) {
  const w = h * .52, gap = h * .27, all = str.length * w + (str.length - 1) * gap, t = h * .15;
  [...str].forEach((d, n) => { const X = x - all / 2 + n * (w + gap), Y = y - h / 2, seg = { a: [0, 0, w, 0], b: [w, 0, w, h / 2], c: [w, h / 2, w, h], d: [0, h, w, h], e: [0, h / 2, 0, h], f: [0, 0, 0, h / 2], g: [0, h / 2, w, h / 2] };
    for (const lit of [0, 1]) for (const [k, [a, b, e, f]] of Object.entries(seg)) if ((d !== " " && SEG[d]?.includes(k) ? 1 : 0) === lit) { const v = a === e, q = t * .55; line(c, v ? [[X + a, Y + b + q], [X + e, Y + f - q]] : [[X + a + q, Y + b], [X + e - q, Y + f]], t, lit ? on : off); } });
}

// o is what the robot takes, plus stride: how far through a step he is, 0 to 1
// what he has on, over the same torso
function clothes(c, P, o, col, L, top, w) {
  const h = P.torso, m = .5, body = (dk, lt) => { R(c, L, top, w, h, .085, dk); R(c, L, top, w, h - .03, .085, lt); };
  if (D.wear === "coat") { body(col(-16), col(2)); R(c, m - w * .25, top, w * .5, h - .03, .03, "#f1f5fb"); for (const s of [-1, 1]) blob(c, col(-12), (c) => { c.moveTo(m + s * w * .16, top); c.lineTo(m + s * w * .4, top + .015); c.lineTo(m + s * w * .27, top + .1); }); return; }
  if (D.wear === "overalls") { body("#c3cede", "#f1f5fb"); R(c, L, top + h * .55, w, h * .45, .07, col(-16)); R(c, L, top + h * .5, w, h * .5 - .03, .06, col(2)); R(c, m - w * .36, top + h * .16, w * .72, h * .6, .04, col(2)); for (const s of [-1, 1]) R(c, m + s * w * .3 - .03, top, .06, h * .4, .01, col(-8)); return; }
  body(col(-16), col(2));
  if (D.wear === "suit") { blob(c, "#f4f7fb", (c) => { c.moveTo(m - .095, top); c.lineTo(m + .095, top); c.lineTo(m, top + h * .62); }); for (const s of [-1, 1]) blob(c, col(-14), (c) => { c.moveTo(m + s * .085, top); c.lineTo(m + s * .135, top + .02); c.lineTo(m, top + h * .72); c.lineTo(m, top + h * .55); }); }
  if (D.wear === "hoodie") R(c, m - w * .3, top + h * .62, w * .6, h * .24, .05, col(-10));
  if (D.wear === "track") { R(c, m - .009, top, .018, h - .03, 0, "#f1f5fb"); }
  if (D.wear === "space") { R(c, L, top + h - .075, w, .035, 0, "#e6ecf5"); R(c, m - .13, top - .01, .26, .05, .025, "#e6ecf5"); }
}
// what it hangs from, which goes under his chin
function cords(c, top, P) {
  const y = top + (P.torso - .03) * .56 + .018, x = .5;
  if (D.clock === "alarm") for (const s of [-1, 1]) O(c, x + s * .1, y - .1, .046, .04, "#e2b45a");
  if (D.clock === "chain") for (const s of [-1, 1]) line(c, [[x + s * .15, top + .012], [x + s * .1, y - .07]], .026, "#ffd35c");
  if (D.clock === "stopwatch") for (const s of [-1, 1]) line(c, [[x + s * .15, top + .005], [x + s * .04, y - .11]], .022, "#ff5c6a");
}
// the clock on his chest: always his age, whatever it's built into
function chestClock(c, o, col, top, P, age) {
  if (o.show == null) return; let y = top + (P.torso - .03) * .56 + .018; const S = K.screen, str = digitsOf(o.show), x = .5, long = str.length > 2, glass = K.robot.face;
  const num = (h, cy = y) => digits(c, str, x, cy, long ? h * .8 : h, S.lit, S.unlit);
  if (D.clock === "screen") { R(c, x - .165, y - .0875, .33, .175, .04, glass); return num(.13); }
  if (D.clock === "panel") { const z = P.clock ?? 1; c.save(); c.translate(x, y); c.scale(z, z); c.translate(-x, -y); R(c, x - .175, y - .1, .35, .2, .04, "#e6ecf5"); R(c, x - .15, y - .08, .3, .145, .025, glass); num(.115, y - .008); for (const [i, f] of ["#ff5c6a", "#ffc94d", "#6fdc4b"].entries()) O(c, x - .05 + i * .05, y + .082, .011, .011, f); c.restore(); return; }
  if (D.clock === "alarm") { R(c, x - .155, y - .1, .31, .2, .07, "#a97a2c"); R(c, x - .155, y - .1, .31, .188, .07, "#f0c668"); R(c, x - .13, y - .076, .26, .14, .045, glass); return num(.112, y - .006); }
  y += .012; const r = Math.min(.124, P.torso * .54), metal = { round: ["#8a5a34", "#e2b45a"], chain: ["#b07d1e", "#ffd35c"], stopwatch: ["#7d8aa0", "#dfe6ef"], pocket: ["#a97a2c", "#f0c668"] }[D.clock];
  if (D.clock === "stopwatch") { c.save(); c.translate(x, y); c.rotate(.75); R(c, -.026, -r - .034, .052, .05, .012, metal[1]); c.restore(); }
  if (D.clock === "pocket") { c.strokeStyle = metal[1]; c.lineWidth = .024; c.beginPath(); c.moveTo(x + .08, y - .08); c.quadraticCurveTo(x + .12, y + .06, x + P.wide / 2 - .02, top + .06); c.stroke(); O(c, x + .08, y - .088, .024, .024, metal[1]); }
  O(c, x, y + .01, r, r, metal[0]); O(c, x, y, r, r, metal[1]); O(c, x, y, r - .017, r - .017, glass);
  digits(c, str, x, y, (long ? .085 : .116) * r / .124, S.lit, S.unlit);
}
export function person(c, o, age, [ex, ey]) {
  D = DESIGNS[DESIGN.now] ?? DESIGNS.lamp; [SKIN, SHADE, BLUSH] = D.skin;
  const B = K.robot, P = lookAt(age, D.square ? "head" : "grow"), col = (d) => `hsl(${o.hue}, ${B.sat}%, ${B.light + d}%)`, white = "#f1f4f9", sleeve = D.wear === "overalls" ? (bright() ? "#b4c1d3" : "#dbe3ee") : col(-20), hand = D.wear === "space" ? (bright() ? "#a3b1c6" : "#f1f5fb") : null;
  c.globalAlpha *= o.alpha ?? 1;
  if (o.small) { // on the timeline and the level cards: his head, with a collar in his color
    c.save(); c.translate(.5, .8); R(c, -.3, -.12, .6, .24, .12, col(-16)); R(c, -.3, -.12, .6, .2, .12, col(2)); c.scale(1.42, 1.42); c.translate(0, -.045); head(c, { ...P, head: 1 }, o, ex, ey); c.restore(); return;
  }
  const foot = .875, step = o.crushed ? 0 : Math.sin(Math.PI * (o.stride ?? 0) * 2), bob = Math.abs(step) * .018;
  if (D.square) { const k = .78 + .22 * Math.min(1, age / 18) - .06 * Math.max(0, (age - 65) / 35); c.translate(.5, foot); c.scale(k, k); c.translate(-.5, -foot); }
  if (o.crushed) { c.translate(-.13, .47); c.scale(1.26, .42); }
  // a shadow under his feet, legs, shoes
  O(c, .5, foot + .005, .21 + .02 * P.wide, .05, "rgba(0,0,0,.28)");
  const hip = foot - .035 - P.leg, baby = P.paci > .5 && !D.steady, tall = P.leg;
  for (const s of [-1, 1]) { const lift = Math.max(0, s * step) * .035, x = .5 + s * (.075 + .02 * (1 - Math.min(1, tall * 8))); R(c, x - .05, hip - .04, .1, P.leg + .06 - lift, .03, { overalls: col(-10), space: col(-10), track: col(-10), suit: col(-14) }[D.wear] ?? "#3c4a63"); R(c, x - .062 + ex * .012, foot - .055 - lift, .124, .06, .03, baby ? col(-10) : "#12192a"); R(c, x - .062 + ex * .012, foot - .055 - lift, .124, .035, .02, baby ? col(4) : "#f1f4f9"); }
  c.translate(0, -bob);
  const top = hip - P.torso + .02, w = P.wide, lean = P.stoop * .012, L = .5 - w / 2;
  // cane, in the hand that never holds a battery
  const handY = Math.min(foot - .09, top + P.torso * .8), hx = w / 2 + .035;
  if (P.cane > .02) { const k = 1, a = .5 - hx - .035, y = handY - .05; c.save(); if (D.steady && P.cane < 1) { c.beginPath(); c.rect(-1, -.12, 3, 3); c.clip(); c.translate(0, -1.1 * (1 - P.cane)); } c.strokeStyle = "#a5673a"; c.lineWidth = .036; c.lineCap = "round"; c.beginPath(); c.moveTo(a, handY + (foot + bob - handY) * k); c.lineTo(a, y); c.arc(a - .04 * k, y, .04 * k, 0, Math.PI, true); c.stroke(); c.restore(); }
  // sleeves and hands
  for (const s of [-1, 1]) { const x = .5 + s * (w / 2 + .012), sw = s * step * .012; O(c, x + s * .025, handY + sw, .04, .042, hand ?? SKIN); R(c, x - .048 + s * .012, top + .025, .096, handY - top - .035 + sw, .045, sleeve); if (D.wear === "track") line(c, [[x + s * .02, top + .06], [x + s * .02, handY - .05 + sw]], .02, white); }
  clothes(c, P, o, col, L, top, w); cords(c, top, P);
  c.save(); c.translate(.5 + lean * ex, top + .03 + P.stoop * .02); c.scale(P.head, P.head); head(c, P, o, ex, ey); c.restore();
  // without a lamp on his head, the clock of the one you're moving glows
  if (o.live && D.hat !== "lamp") { const y = top + (P.torso - .03) * .56 + .024; c.save(); c.shadowColor = B.lamp; c.shadowBlur = Math.hypot(c.getTransform().a, c.getTransform().b) * .16; for (let i = 0; i < 3; i++) R(c, .5 - .15, y - .1, .3, .2, .09, B.lamp); c.restore(); }
  chestClock(c, o, col, top, P, age);
  // what he carries is in the one hand, on top of everything, as with the robot
  const tuck = o.tuck ?? 0;
  if (o.batts > 0) { const k = 1 - .2 * tuck, x = .92, y = Math.max(.66, handY); c.save(); c.translate(x + (.57 - x) * tuck, y + (.83 - y) * tuck); c.scale(k, k); battery(c, 0, 0, .36, o.batts, o.max); c.restore(); O(c, .5 + hx + .05 - .09 * tuck, y + .01 + .1 * tuck, .042, .046, SHADE); O(c, .5 + hx + .05 - .09 * tuck, y + .1 * tuck, .042, .046, SKIN); }
}
export { digitsOf };
