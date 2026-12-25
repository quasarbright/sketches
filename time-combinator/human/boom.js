// The robot blowing up when its age hits 100 (Mike: "you just fucking explode"). A white-hot flash and a ring, a fireball that
// turns to smoke, and the robot in pieces, which fly, bounce once and stay lying round a scorch mark: nothing of it fades.
//   ms      since it went off; Infinity is long after, only the pieces and the mark
//   hue     the robot's color
//   seed    which way the pieces fly
//   free(dx, dy)  whether the square that many away is open floor. A piece doesn't end up in a wall: it drops short of it
import { K } from "tc/look.js";
const TAU = Math.PI * 2, rnd = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v) => Math.max(0, Math.min(1, v)), out = (q) => 1 - (1 - q) ** 3;
const R = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const O = (c, x, y, r, f, ry = r) => { if (r <= 0) return; c.fillStyle = f; c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, TAU); c.fill(); };
export const BOOM_MS = 1300, BIG = 1.3; // how big the fireball is

// the pieces, each drawn round its own middle; far: how many squares off it lands, turn: how it lies there
// MOCK: nothing of him is left, only what he wore: sweater, headlamp, glasses, cane, shoes and the beard
const PIECES = [
  { far: .42, turn: -.35, w: .24, draw: (c, col, B) => { R(c, -.3, -.13, .12, .24, .05, col(-20)); R(c, .18, -.13, .12, .24, .05, col(-20)); R(c, -.21, -.15, .42, .3, .07, col(-16)); R(c, -.21, -.15, .42, .27, .07, col(2)); O(c, 0, -.145, .075, col(-26), .03); R(c, -.15, -.07, .3, .15, .035, B.face); c.strokeStyle = K.screen.unlit; c.lineWidth = .02; c.lineCap = "round"; for (const x of [-.06, .06]) { c.beginPath(); c.moveTo(x - .025, .005); c.lineTo(x + .025, .005); c.stroke(); } } },
  { far: .62, turn: .35, w: .17, draw: (c) => { for (const [f, d] of [["#a9b1bd", .014], ["#f4f6fa", 0]]) { c.fillStyle = f; c.beginPath(); c.moveTo(-.17, -.1 + d); c.quadraticCurveTo(-.16, .1 + d, 0, .16 + d); c.quadraticCurveTo(.16, .1 + d, .17, -.1 + d); c.quadraticCurveTo(.1, -.03 + d, 0, -.06 + d); c.quadraticCurveTo(-.1, -.03 + d, -.17, -.1 + d); c.fill(); } } },
  { far: .7, turn: -.5, w: .13, draw: (c, col, B) => { c.strokeStyle = "#39455a"; c.lineWidth = .036; c.beginPath(); c.ellipse(0, -.02, .13, .06, 0, 0, TAU); c.stroke(); O(c, 0, .04, .058, "#232c3b"); O(c, 0, .04, .044, "#74839b"); } },
  { far: .6, turn: .5, w: .12, draw: (c) => { c.strokeStyle = "#8f9db5"; c.lineWidth = .02; for (const x of [-.062, .062]) { c.beginPath(); c.arc(x, 0, .05, 0, TAU); c.stroke(); } c.beginPath(); c.moveTo(-.012, 0); c.lineTo(.012, 0); c.moveTo(.112, 0); c.lineTo(.15, -.03); c.stroke(); } },
  { far: .78, turn: 1.1, w: .16, draw: (c) => { c.strokeStyle = "#a5673a"; c.lineWidth = .036; c.lineCap = "round"; c.beginPath(); c.moveTo(0, .2); c.lineTo(0, -.13); c.arc(-.04, -.13, .04, 0, Math.PI, true); c.stroke(); } },
  { far: .84, turn: -.7, w: .07, draw: (c) => { R(c, -.062, -.03, .124, .06, .03, "#12192a"); R(c, -.062, -.03, .124, .036, .02, "#f1f4f9"); } },
  { far: .72, turn: 1.9, w: .07, draw: (c) => { R(c, -.062, -.03, .124, .06, .03, "#12192a"); R(c, -.062, -.03, .124, .036, .02, "#f1f4f9"); } },
];
const flight = (n) => 420 + 200 * rnd(n * 3 + 1);
// flying: the ones in the air, or else the ones that are down; shade: only the shadows of the ones in the air
function pieces(c, o, flying, shade) {
  const B = K.robot, col = (d) => `hsl(${o.hue}, ${B.sat}%, ${B.light + d}%)`, list = o.battery ? [...PIECES, { far: .6, turn: .5, w: .12, draw: o.battery }] : PIECES;
  list.forEach((p, n) => {
    const T = flight(n), q = clamp(o.ms / T); if ((q < 1) !== flying) return;
    const a = (n * .382 + rnd(o.seed + .5) + .06 * rnd(o.seed + n)) * TAU; const near = .42 - p.w; let dx = Math.cos(a) * p.far, dy = Math.sin(a) * p.far;
    const to = (v) => Math.round(v + Math.sign(v) * p.w); // the square its far edge is in
    if (!o.free(to(dx), 0)) dx = Math.sign(dx) * near; if (!o.free(0, to(dy))) dy = dy > 0 ? .1 : -.3; if (!o.free(to(dx), to(dy))) dx = Math.sign(dx) * near;
    // up and down, then one small bounce
    const e = 1 - (1 - q) ** 1.8, hop = q < .72 ? Math.sin(Math.PI * q / .72) * (.55 + .5 * rnd(n + 5)) : Math.sin(Math.PI * (q - .72) / .28) * .1, X = .5 + dx * e, Y = .56 + dy * e;
    if (shade || !flying) O(c, X, Y + .05, p.w * (1 - .35 * Math.min(1, hop)), "rgba(0,0,0,.26)", p.w * .5);
    if (shade) return;
    c.save(); c.translate(X, Y - hop); c.rotate(p.turn + (1 - q) * (n % 2 ? 9 : -9)); p.draw(c, col, B); c.restore();
  });
}
// under everyone: the scorch mark, and the pieces that have come down
export function boomFloor(c, o) {
  const k = out(clamp(o.ms / 160)), edge = (a, r) => r * (1 + .16 * Math.sin(a * 5 + o.seed) + .13 * Math.sin(a * 9 + o.seed * 2) + .08 * Math.sin(a * 14));
  for (const [r, f] of [[.46, "rgba(12,10,14,.28)"], [.35, "rgba(12,10,14,.42)"], [.2, "rgba(8,6,10,.5)"]]) { c.fillStyle = f; c.beginPath(); for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, q = edge(a, r * k); c.lineTo(.5 + Math.cos(a) * q, .54 + Math.sin(a) * q * .9); } c.fill(); }
  pieces(c, o, true, true); pieces(c, o, false);
}
// over everything: the blast, and the pieces in the air
export function boomAir(c, o) {
  const ms = o.ms; if (ms >= BOOM_MS) return;
  // solid puffs that swell and then shrink away: nothing in the game goes see-through (Pam)
  const puff = (n, from, len, far, size, color) => { const q = (ms - from) / len; if (q <= 0 || q >= 1) return; const t = n * 2.4 + o.seed, d = BIG * far * out(q) * (.7 + .5 * rnd(n)); O(c, .5 + Math.cos(t) * d, .5 + Math.sin(t) * d * .85 - .2 * q * (SMOKE.includes(color) ? 1 : 0), BIG * size * out(Math.min(1, q * 2.2 + .35)) * (1 - q ** 2.2) * (.8 + .4 * rnd(n + 9)), color); };
  for (let n = 0; n < 11; n++) puff(n, 110 + n * 14, 1000, .62, .27, SMOKE[n % 2]);
  for (let n = 0; n < 12; n++) puff(n + 20, n * 5, 420, .6, .27, FIRE[0]);
  for (let n = 0; n < 10; n++) puff(n + 40, n * 4, 330, .45, .23, FIRE[1]);
  for (let n = 0; n < 7; n++) puff(n + 60, 0, 240, .26, .2, FIRE[2]);
  pieces(c, o, true);
  // sparks, straight out
  c.lineCap = "round"; for (let n = 0; n < 14; n++) { const q = ms / (260 + 160 * rnd(n)); if (q >= 1) continue; const a = n / 14 * TAU + rnd(n + o.seed) * .4, d = out(q) * (1 + .4 * rnd(n + 3)), b = d - .22 * (1 - q); c.strokeStyle = FIRE[n % 2 ? 1 : 2]; c.lineWidth = .045 * (1 - q); c.beginPath(); c.moveTo(.5 + Math.cos(a) * b, .5 + Math.sin(a) * b); c.lineTo(.5 + Math.cos(a) * d, .5 + Math.sin(a) * d); c.stroke(); }
  // it stays within a square and a half, which is as far as the board goes round a corner of the room
  const ring = ms / 380; if (ring < 1) { c.globalAlpha = 1 - ring; c.strokeStyle = "#fff3cf"; c.lineWidth = .13 * (1 - ring); c.beginPath(); c.arc(.5, .5, .25 + 1.15 * out(ring), 0, TAU); c.stroke(); c.globalAlpha = 1; }
  const hot = 1 - ms / 200; if (hot > 0) { const r = 1.5, g = c.createRadialGradient(.5, .5, 0, .5, .5, r); g.addColorStop(0, `rgba(255,255,255,${hot})`); g.addColorStop(.35, `rgba(255,240,190,${hot * .85})`); g.addColorStop(1, "rgba(255,190,80,0)"); c.fillStyle = g; c.fillRect(.5 - r, .5 - r, r * 2, r * 2); }
}
const FIRE = ["#ff6a1a", "#ffb52b", "#fff1b8"], SMOKE = ["#4a4d58", "#2f323c"];
// how far the room jumps, in squares; not at all for someone who asked their system for less motion
const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const quake = (ms) => (ms < 0 || ms > 380 || calm.matches ? [0, 0] : [Math.sin(ms * .09) * .11 * (1 - ms / 380) ** 2, Math.cos(ms * .115) * .09 * (1 - ms / 380) ** 2]);
