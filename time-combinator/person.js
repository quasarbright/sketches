// The astronaut you play (Mike: "i like astronaut. beard"), drawn in a square one unit wide. He looks as old as the number of turns
// he has lived, and he's a little older every turn: every whole age has to hold up as a drawing of its own, so hair, beard, brows and
// wrinkles are always full size and come in by growing or by color, never see-through. Only his suit takes the color of the moment.
// The border of the clock on his chest is lit on the one you're moving, and only there (Mike)
import { K } from "./look.js?v=1798733427";
import { digitsOf } from "./turns.js?v=1798733427";

const TAU = Math.PI * 2, SKIN = "#f3c19a", SHADE = "#d99a70", BLUSH = "#ef8f7e", FOLD = "#b87850", INK = "#2a1a16", BROWN = "#8a4b22", WHITE = "#f1f5fb", DARK = "#0e1624";
const R = (c, x, y, w, h, r, f) => { if (w <= 0 || h <= 0) return; c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); c.fill(); };
const O = (c, x, y, rx, ry, f) => { if (rx <= 0 || ry <= 0) return; c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };
const line = (c, pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
const blob = (c, f, fn) => { c.fillStyle = f; c.beginPath(); fn(c); c.closePath(); c.fill(); };
const clamp = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
const bright = () => K.robot.lamp === "#ffab1a";

// ---------- what he looks like at each age ----------
//  age  brow  eye  cheek  hw    head  leg   torso  wide     (hw: half his head's width; head: how big it is; his body stops growing at 20)
const AGES = [
  [0, 0, 1.3, 1, .262, .72, 0, .205, .38],
  [3, 0, 1.25, 1, .258, .72, .01, .205, .37],
  [5, .3, 1.2, .8, .25, .71, .03, .2, .37],
  [11, .5, 1.12, .6, .24, .76, .115, .22, .39],
  [17, .8, 1, .1, .228, .73, .16, .24, .39],
  [24, .9, 1, 0, .222, .72, .185, .26, .41],
  [34, 1, .95, 0], [46, 1, .9, 0], [58, 1.1, .88, 0], [70, 1.3, .85, 0], [84, 1.5, .8, 0], [100, 1.7, .75, 0],
];
const NAMES = ["age", "brow", "eye", "cheek", "hw", "head", "leg", "torso", "wide"];
const row = (a, name) => { const i = NAMES.indexOf(name), n = Math.max(1, AGES.findIndex((r) => r[0] >= a)), p = AGES[n - 1], q = AGES[n]; return p[i] + (q[i] - p[i]) * (a - p[0]) / (q[0] - p[0]); };
export function lookAt(age) {
  const a = Math.max(0, Math.min(100, age)), up = (from, to) => clamp((a - from) / (to - from)), body = Math.min(20, a), P = {};
  for (const n of ["hw", "head", "leg", "torso", "wide"]) P[n] = row(body, n);
  if (a < 12) { P.head = .57 + (P.head - .57) * (a / 12) ** .8; P.leg *= a / 12; }
  const old = up(78, 100);
  P.cheek = row(a, "cheek"); P.eye = row(a, "eye") * (1 - .25 * old); P.brow = Math.max(row(a, "brow"), .6) + .9 * old; P.browIn = up(7, 13);
  P.paci = 1 - up(3, 4); P.curl = 1 - up(4, 5); P.grown = up(3, 8); P.clock = Math.min(1, .8 + a / 60); P.wrinkle = up(28, 100) * .82;
  // his beard comes first, then his hair goes, still brown, and only then does what's left turn gray (Mike)
  P.beardIn = up(21, 30); P.stash = up(24, 29); P.beard = P.beardIn && .1 + .4 * P.beardIn + up(30, 40) * .15 + up(40, 100) * .9; P.recede = up(31, 50); P.gray = up(54, 76);
  return P;
}
// from brown to white by way of a dark, slightly cool gray: straight from brown to gray passes through a yellowish tan (Mike)
const TINTS = [BROWN, "#54443d", "#66666b", "#a6abb8", "#f4f6fa"];
const hairAt = (g) => { const q = Math.min(3.999, g * 4), n = Math.floor(q); return mix(TINTS[n], TINTS[n + 1], q - n); };

// only four in all, two on his forehead and one by each eye: more was "too crazy", and lines by the mouth made his cheeks look puffy (Mike, Pam)
function wrinkles(c, k, sx, eyeY) {
  const fold = (from, [a, b, e]) => { const q = clamp((k - from) / .14); if (q <= 0) return; c.strokeStyle = mix(SKIN, FOLD, q); c.lineWidth = .013; c.lineCap = "round"; c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(...b, ...e); c.stroke(); };
  for (const s of [-1, 1]) fold(.2, [[s * .138 + sx, eyeY + .012], [s * .152 + sx, eyeY + .004], [s * .168 + sx, eyeY - .014]]);
  const top = eyeY - .112; for (const [from, y, w] of [[.12, 0, .1], [.45, -.036, .11]]) fold(from, [[-w + sx, top + y], [sx, top + y - .02], [w + sx, top + y]]);
}
// a visor tinted black, on somebody who only ever goes round: nobody can say how old they are (Mike). Its shine moves with the way they face
function tinted(c, sx) {
  O(c, 0, -.2, .275, .264, "#07090f");
  c.save(); c.beginPath(); c.ellipse(0, -.2, .27, .26, 0, 0, TAU); c.clip(); O(c, sx * 1.6, -.36, .3, .13, "rgba(120,150,205,.2)"); O(c, sx * 1.6, -.03, .2, .05, "rgba(120,150,205,.1)"); c.restore();
}
// his head in its helmet, drawn round (0, 0) at the bottom of his chin, about .42 tall. ex, ey: where he's looking
function head(c, P, o, ex, ey, col) {
  const hair = hairAt(P.gray), dark = mix(hair, "#2a1a30", .3), hw = P.hw, sx = ex * .045, up = -.4, mid = -.2, eyeY = -.155 + ey * .025, my = -.062, hurt = o.crushed || o.out;
  O(c, 0, -.2, .27, .26, bright() ? "rgba(52,78,122,.72)" : "rgba(150,195,255,.2)");
  if (o.tint) tinted(c, sx); else {
  for (const s of [-1, 1]) O(c, s * (hw + .004) - sx * .4, -.15, .034, .045, SHADE);
  // a dome with a rounded jaw
  const j = hw * (.8 + .15 * P.cheek), b = .012 * P.cheek;
  for (const [f, d] of [[SHADE, .012], [SKIN, 0]]) blob(c, f, (c) => { c.moveTo(-hw, mid + d); c.bezierCurveTo(-hw, up - .015 + d, hw, up - .015 + d, hw, mid + d); c.bezierCurveTo(hw + b, -.05 + d, j * .75, d, 0, d); c.bezierCurveTo(-j * .75, d, -hw - b, -.05 + d, -hw, mid + d); });
  if (P.wrinkle > 0) wrinkles(c, P.wrinkle, sx, eyeY);
  // the beard goes round the jaw, over the wrinkles and under everything else on the face. It comes in along his jaw, already its full
  // color, and its upper edge climbs until it's a full beard
  if (P.beardIn > 0) {
    const g = P.beardIn, m = (a, z) => a + (z - a) * g, L = (.012 + .075 * P.beard) * g, X = hw + m(0, .02), x = hw + m(0, .006), top = m(-.15, -.13 + .03 * (1 - Math.min(1, P.beard))), y = m(0, -.09);
    for (const [f, d] of [[dark, .012 * g], [hair, 0]]) blob(c, f, (c) => {
      c.moveTo(-x, top); c.bezierCurveTo(-X, m(-.05, -.03) + d, -hw * m(.7, .62), L * .75 + d, -.035, L + d); c.quadraticCurveTo(0, L + .008 * g + d, .035, L + d); c.bezierCurveTo(hw * m(.7, .62), L * .75 + d, X, m(-.05, -.03) + d, x, top);
      c.bezierCurveTo(hw * m(.96, .78), m(-.05, -.088), hw * m(.66, .6) + sx * g, y, hw * m(.15, .5) + sx * g, y); c.lineTo(-hw * m(.15, .5) + sx * g, y); c.bezierCurveTo(-hw * m(.66, .6) + sx * g, y, -hw * m(.96, .78), m(-.05, -.088), -x, top);
    });
  }
  for (const s of [-1, 1]) O(c, s * hw * .66 + sx, -.098, .034 * P.cheek, .022 * P.cheek, BLUSH);
  // the hairline climbs at the temples first and in the middle last, until only the sides are left
  if (P.grown > 0) {
    const w = hw + .01, k = Math.max(P.recede, .72 * (1 - P.grown)), m = (a, b) => a + (b - a) * t, t = Math.min(1, k * 1.5), u = Math.max(0, k * 1.5 - .5) * 2.6, T = up - .05, tint = (f) => mix(SKIN, f, Math.min(1, P.grown * 5));
    const face = (d) => { c.beginPath(); c.rect(-1, -1, 2, 2); c.moveTo(-w, -.165 + d); c.quadraticCurveTo(-w + .034, -.18 + d, m(-w + .038, -w + .03), m(-.25, -.262) + d); c.quadraticCurveTo(m(-hw * .62, -hw * .8), m(-.268, -.4) + d, -hw * .42, m(-.318, -.35) - .08 * u + d);
      c.bezierCurveTo(-hw * .1, m(-.268, -.29) - .14 * u + d, m(hw * .55, hw * .8), m(-.292, -.43) - .02 * u + d, m(w - .038, w - .03), m(-.25, -.262) + d); c.quadraticCurveTo(w - .034, -.18 + d, w, -.165 + d); c.lineTo(w, .4); c.lineTo(-w, .4); c.closePath(); };
    for (const [f, d] of [[dark, .012], [hair, 0]]) { c.save(); face(d); c.clip("evenodd"); blob(c, tint(f), (c) => { c.moveTo(-w, -.165 + d); c.bezierCurveTo(-w - .012, T, w + .012, T, w, -.165 + d); }); c.restore(); }
  }
  // a baby's one hair
  if (P.curl > 0) { const k = P.curl, y = up + .05; c.strokeStyle = hair; c.lineWidth = .026; c.lineCap = "round"; c.beginPath(); c.moveTo(-.01, y); c.bezierCurveTo(-.02 * k, y - .1 * k, .1 * k, y - .07 * k, .075 * k, y + .015 * k); c.bezierCurveTo(.06 * k, y + .065 * k, .015 * k, y + .05 * k, .03 * k, y + .012 * k); c.stroke(); }
  // his eyes shut when he waits, and are crosses when he's hurt
  const z = o.doze ?? 0, gap = .088;
  for (const s of [-1, 1]) {
    const x = s * gap + sx, r = .031 * P.eye;
    if (hurt) { for (const q of [-1, 1]) line(c, [[x - .032, eyeY - .032 * q], [x + .032, eyeY + .032 * q]], .024, INK); continue; }
    const open = Math.max(0, 1 - z * 2); if (open > .05) { O(c, x, eyeY, r, r * 1.35 * open, INK); O(c, x + r * .3, eyeY - r * .55 * open, r * .34, r * .34 * open, "#fff"); }
    else { c.strokeStyle = INK; c.lineWidth = .02; c.lineCap = "round"; c.beginPath(); c.moveTo(x - .036, eyeY); c.quadraticCurveTo(x, eyeY + .034, x + .036, eyeY); c.stroke(); }
  }
  // his eyelids get heavy
  if (P.wrinkle > .4 && !hurt && z < .5) for (const s of [-1, 1]) { const k = (P.wrinkle - .4) / .6, x = s * gap + sx; blob(c, SHADE, (c) => { c.moveTo(x - .036, eyeY - .02); c.quadraticCurveTo(x, eyeY - .036 - .044 * k, x + .036, eyeY - .02); c.quadraticCurveTo(x, eyeY - .036 + .012 * k, x - .036, eyeY - .02); }); }
  const l = .035 * Math.min(1, P.brow / .4), brow = mix(SKIN, mix(dark, hair, .6 * Math.min(1, P.gray / .4)), P.browIn);
  for (const s of [-1, 1]) line(c, [[s * (gap - l) + sx, eyeY - .069 - .006 * P.gray], [s * (gap + l) + sx, eyeY - .062 + .004 * P.brow]], .014 * Math.min(1, P.brow / .4) + .009 * P.brow, brow);
  const N = 1 - P.cheek * .7; O(c, sx * 1.5, -.108, .02 + .008 * N + .006 * P.gray, .016 + .008 * N, SHADE);
  if (hurt) { R(c, sx - .035, my - .006, .07, .02, .01, INK); R(c, sx - .005, my, .05, .06, .025, "#ee6a78"); }
  else { c.strokeStyle = INK; c.lineWidth = .016; c.lineCap = "round"; c.beginPath(); c.moveTo(sx - .036, my - .004); c.quadraticCurveTo(sx + .001, my + .026, sx + .038, my - .006); c.stroke(); }
  if (P.paci > .02 && !hurt) { c.save(); c.translate(sx, my + .004 + .16 * (1 - P.paci)); O(c, 0, 0, .062, .042, "#fff"); O(c, 0, 0, .03, .024, "#7fc7ff"); c.strokeStyle = "#7fc7ff"; c.lineWidth = .012; c.beginPath(); c.arc(0, .018, .022, 0, Math.PI); c.stroke(); c.restore(); }
  // the mustache joins the beard at both ends from its first turn, thin, and thickens down toward his smile
  if (P.stash > 0) { const t = P.stash, e = hw * .76; for (const [f, d] of [[dark, .009 * t], [hair, 0]]) blob(c, f, (c) => { c.moveTo(sx, -.09); c.bezierCurveTo(sx + .05, -.104, e - .03 + sx * .5, -.09, e, -.06); c.lineTo(e, -.06 + .03 * t + d); c.bezierCurveTo(e - .05 + sx * .5, -.09 + .034 * t + d, sx + .05, -.098 + .034 * t + d, sx, -.088 + .02 * t + d); c.bezierCurveTo(sx - .05, -.098 + .034 * t + d, -e + .05 + sx * .5, -.09 + .034 * t + d, -e, -.06 + .03 * t + d); c.lineTo(-e, -.06); c.bezierCurveTo(-e + .03 + sx * .5, -.09, sx - .05, -.104, sx, -.09); }); }
  }
  // his helmet: the rim, a glint and the ear pieces
  c.strokeStyle = bright() ? "#a3b1c6" : WHITE; c.lineWidth = .036; c.beginPath(); c.ellipse(0, -.2, .283, .272, 0, 0, TAU); c.stroke();
  if (hurt) for (const f of ["rgba(255,255,255,.9)"]) { line(c, [[.05, -.455], [.075, -.36], [.03, -.31], [.1, -.235]], .014, f); line(c, [[.075, -.36], [.165, -.33], [.2, -.27]], .012, f); line(c, [[-.21, -.3], [-.16, -.27], [-.17, -.21]], .012, f); }
  else { c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = .02; c.lineCap = "round"; c.beginPath(); c.arc(0, -.2, .235, 3.5, 4.15); c.stroke(); }
  for (const s of [-1, 1]) R(c, s * .295 - .025, -.26, .05, .12, .02, col(-12));
}

// the number, in the same lit bars as the clock on the wall
const SEG = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
function digits(c, str, x, y, h, on, off) {
  const w = h * .52, gap = h * .27, all = str.length * w + (str.length - 1) * gap, t = h * .15;
  [...str].forEach((d, n) => { const X = x - all / 2 + n * (w + gap), Y = y - h / 2, seg = { a: [0, 0, w, 0], b: [w, 0, w, h / 2], c: [w, h / 2, w, h], d: [0, h, w, h], e: [0, h / 2, 0, h], f: [0, 0, 0, h / 2], g: [0, h / 2, w, h / 2] };
    for (const lit of [0, 1]) for (const [k, [a, b, e, f]] of Object.entries(seg)) if ((d !== " " && SEG[d]?.includes(k) ? 1 : 0) === lit) { const v = a === e, q = t * .55; line(c, v ? [[X + a, Y + b + q], [X + e, Y + f - q]] : [[X + a + q, Y + b], [X + e - q, Y + f]], t, lit ? on : off); } });
}
// The clock: always his age. Its border is lit on the one you're moving and dull on everyone else, and nothing else about it differs. The dark
// line round it keeps the light off his suit, which goes through every color
export const LIT = { on: "#fff6d6", off: "#5f6c83" };
// its light: only a hair's width of it shows, as more was too much (Mike), and it goes under his head
function glow(c, x, y, z) { const B = K.robot, m = c.getTransform(); c.save(); c.translate(x, y); c.scale(z, z); c.shadowColor = B.lamp; c.shadowBlur = Math.hypot(m.a, m.b) * .03; R(c, -.172, -.106, .344, .212, .055, B.lamp); c.restore(); }
export function chestClock(c, x, y, show, live, z = 1) {
  const S = K.screen, str = show == null || show === "??" ? null : digitsOf(show);
  c.save(); c.translate(x, y); c.scale(z, z);
  R(c, -.18, -.114, .36, .228, .06, DARK); R(c, -.169, -.103, .338, .206, .05, live ? LIT.on : LIT.off); R(c, -.14, -.074, .28, .148, .026, DARK);
  // on somebody who only ever goes round, how old they are is anybody's guess (Mike)
  if (show === "??") for (const x of [-.058, .058]) { c.strokeStyle = S.lit; c.lineWidth = .021; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(x - .029, -.026); c.bezierCurveTo(x - .029, -.066, x + .031, -.066, x + .031, -.027); c.bezierCurveTo(x + .031, -.003, x, -.006, x, .02); c.stroke(); O(c, x, .05, .0135, .0135, S.lit); }
  else if (str) digits(c, str, 0, 0, str.length > 2 ? .092 : .115, S.lit, S.unlit);
  c.restore();
}

// two Zs over his helmet while he waits, which come up as his eyes shut and nod once for every turn waited. Always white (Mike)
function zeds(c, x, y, o) {
  const k = clamp((o.doze ?? 0) * 2 - 1), nod = o.nod ?? 0; if (k <= 0) return;
  for (const [X, Y, h] of [[0, 0, .1], [.105, -.1, .135]]) { const H = h * k * (1 + .15 * nod), w = H * .95, a = x + X - w / 2, b = a + w, t = y + Y - H / 2 - .02 * nod, pts = [[a, t], [b, t], [a, t + H], [b, t + H]]; line(c, pts, H * .56, INK); line(c, pts, H * .28, "#fff"); }
}

const FOOT = .875;
const bodyOf = (P) => { const hip = FOOT - .035 - P.leg, top = hip - P.torso + .02; return { hip, top }; };
// o: hue, live, show (the number on his chest), batts, max, tuck, doze, nod, alpha, crushed, out (his eyes are crosses), stride (how far through a
// step he is), small (only his head, for the timeline and level cards); holding: { batts, keys }, how to draw what he carries
export function person(c, o, age, [ex, ey], holding) {
  const B = K.robot, P = lookAt(age), col = (d) => `hsl(${o.hue}, ${B.sat}%, ${B.light + d}%)`, glove = bright() ? "#a3b1c6" : WHITE;
  if (o.small) {
    c.save(); c.translate(.5, .8);
    if (o.live) { O(c, 0, -.348, .475, .46, LIT.on); O(c, 0, -.348, .43, .415, DARK); } // his helmet has a lit ring round it there, as the clock isn't in the picture
    R(c, -.3, -.12, .6, .24, .12, col(-16)); R(c, -.3, -.12, .6, .2, .12, col(2)); c.scale(1.42, 1.42); c.translate(0, -.045); head(c, P, o, ex, ey, col); c.restore(); return;
  }
  if (o.crushed) return flat(c, o, P, col, glove);
  const step = Math.sin(TAU * (o.stride ?? 0)), { hip, top } = bodyOf(P), w = P.wide, L = .5 - w / 2;
  O(c, .5, FOOT + .005, .21 + .02 * w, .05, "rgba(0,0,0,.28)");
  for (const s of [-1, 1]) { const lift = Math.max(0, s * step) * .035, x = .5 + s * (.075 + .02 * (1 - Math.min(1, P.leg * 8))); R(c, x - .05, hip - .04, .1, P.leg + .06 - lift, .03, col(-10)); shoe(c, x + ex * .012, FOOT - lift); }
  c.translate(0, -Math.abs(step) * .018);
  const handY = Math.min(FOOT - .09, top + P.torso * .8), hx = w / 2 + .035;
  for (const s of [-1, 1]) { const x = .5 + s * (w / 2 + .012), sw = s * step * .012; O(c, x + s * .025, handY + sw, .04, .042, glove); R(c, x - .048 + s * .012, top + .025, .096, handY - top - .035 + sw, .045, col(-20)); }
  R(c, L, top, w, P.torso, .085, col(-16)); R(c, L, top, w, P.torso - .03, .085, col(2)); R(c, L, top + P.torso - .075, w, .035, 0, "#e6ecf5"); R(c, .37, top - .01, .26, .05, .025, "#e6ecf5");
  const clockY = top + (P.torso - .03) * .56 + .018; if (o.live) glow(c, .5, clockY, P.clock);
  c.save(); c.translate(.5, top + .03); c.scale(P.head, P.head); head(c, P, o, ex, ey, col); c.restore();
  chestClock(c, .5, clockY, o.show, o.live, P.clock);
  zeds(c, .5 + .3 * P.head + .03, Math.max(.2, top + .03 - .4 * P.head), o);
  // a battery is always in the one hand and a key in the other, whichever way he's going, and on top of everything (Mike). Near a portal he
  // holds them in front of himself (`tuck`, 0 to 1)
  const t = o.tuck ?? 0, y = Math.max(.66, handY), held = (n, side, x, draw) => {
    if (!(n > 0)) return; const X = .5 + side * (hx + .05 - .09 * t); c.save(); c.translate(x + (.5 + side * .07 - x) * t, y + (.83 - y) * t); c.scale(1 - .2 * t, 1 - .2 * t); if (side < 0) c.rotate(-1.4 * t); draw(c); c.restore();
    O(c, X, y + .01 + .1 * t, .042, .046, bright() ? "#7f8da3" : "#b9c5d6"); O(c, X, y + .1 * t, .042, .046, glove);
  };
  held(o.batts, 1, .92, holding?.batts); held(o.keys, -1, .11, holding?.keys);
}
const shoe = (c, x, y) => { R(c, x - .062, y - .055, .124, .06, .03, "#12192a"); R(c, x - .062, y - .055, .124, .035, .02, "#f1f4f9"); };
// crushed by a door or a portal: pressed flat as a pancake, arms and shoes sticking out from under him, his helmet cracked
function flat(c, o, P, col, glove) {
  const k = P.head / .72, y = .8;
  O(c, .5, y + .06, .47 * k, .07, "rgba(0,0,0,.32)");
  for (const s of [-1, 1]) { R(c, .5 + s * .3 * k - .11, y - .1, .22, .085, .042, col(-20)); O(c, .5 + s * .44 * k, y - .06, .046, .042, glove); c.save(); c.translate(.5 + s * .17 * k, y + .035); c.rotate(s * -.5); R(c, -.05, -.035, .1, .085, .04, "#12192a"); R(c, -.05, -.035, .1, .06, .035, "#f1f4f9"); c.restore(); }
  R(c, .5 - .31 * k, y - .12, .62 * k, .16, .08, col(-16)); R(c, .5 - .31 * k, y - .12, .62 * k, .13, .065, col(2));
  c.save(); c.translate(.5, y - .06); c.scale(1.3 * P.head, .62 * P.head); head(c, P, o, 0, 0, col); c.restore();
  c.save(); c.translate(.5, y - .012); c.scale(1.15, .62); chestClock(c, 0, 0, o.show, false, .8 * P.clock); c.restore();
}
// his edge, dashed, for the ghost of where someone had to go
export function outlineOf(c, age) {
  const P = lookAt(age), { top } = bodyOf(P), h = P.head, cy = top + .03 - .2 * h, rx = .3 * h + .012, ry = .29 * h, w = P.wide / 2 + .07, y = Math.min(top + .03, cy + ry * .95), a = Math.asin(Math.max(-1, Math.min(1, (y - cy) / ry))), x = Math.cos(a) * rx, W = Math.max(w, x);
  c.beginPath(); c.ellipse(.5, cy, rx, ry, 0, Math.PI - a, a + TAU); c.arcTo(.5 + W, y, .5 + W, y + .06, .04); c.arcTo(.5 + W, FOOT + .02, .5, FOOT + .02, .07); c.arcTo(.5 - W, FOOT + .02, .5 - W, y, .07); c.arcTo(.5 - W, y, .5 - x, y, .04); c.closePath();
}
