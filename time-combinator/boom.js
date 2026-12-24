// The robot blowing up when its age hits 100 (Mike: "you just fucking explode"). A white-hot flash and a ring, a fireball that
// turns to smoke, and the robot in pieces, which fly, bounce once and stay lying round a scorch mark: nothing of it fades.
//   ms      since it went off; Infinity is long after, only the pieces and the mark
//   hue     the robot's color
//   seed    which way the pieces fly
//   free(dx, dy)  whether the square that many away is open floor. A piece doesn't end up in a wall: it drops short of it
import { K } from "./look.js?v=1798095738";
const TAU = Math.PI * 2, rnd = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v) => Math.max(0, Math.min(1, v)), out = (q) => 1 - (1 - q) ** 3;
const R = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const O = (c, x, y, r, f, ry = r) => { if (r <= 0) return; c.fillStyle = f; c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, TAU); c.fill(); };
export const BOOM_MS = 1300, BIG = 1.3; // how big the fireball is

// the pieces, each drawn round its own middle; far: how many squares off it lands, turn: how it lies there
const PIECES = [
  { far: .5, turn: -.5, w: .24, draw: (c, col, B) => { R(c, -.285, -.135, .57, .27, .09, col(-16)); R(c, -.285, -.135, .57, .24, .09, col(2)); R(c, -.23, -.085, .46, .16, .06, B.face); c.strokeStyle = B.eyes; c.lineWidth = .032; c.lineCap = "round"; for (const s of [-1, 1]) for (const q of [-1, 1]) { c.beginPath(); c.moveTo(s * .1 - .03, -.005 - .045 * q); c.lineTo(s * .1 + .03, -.005 + .045 * q); c.stroke(); } } },
  { far: .4, turn: .7, w: .22, draw: (c, col, B) => { c.fillStyle = col(-16); c.beginPath(); c.moveTo(-.28, -.08); c.lineTo(-.15, -.14); c.lineTo(-.04, -.07); c.lineTo(.1, -.15); c.lineTo(.28, -.1); c.lineTo(.27, .15); c.lineTo(-.27, .15); c.fill(); R(c, -.2, -.05, .36, .15, .04, B.face); } },
  { far: .66, turn: 1.2, w: .08, draw: (c, col) => R(c, -.07, -.085, .14, .17, .05, col(-10)) },
  { far: .72, turn: -.9, w: .08, draw: (c, col) => R(c, -.07, -.085, .14, .17, .05, col(-10)) },
  { far: .8, turn: 1.9, w: .06, draw: (c, col, B) => { R(c, -.025, -.05, .05, .17, .02, B.metal); O(c, 0, -.07, .055, B.lamp); } },
  ...[.55, .85, .7, .92, .62].map((far, n) => ({ far, turn: n * 1.3, w: .035, draw: (c, col, B) => R(c, -.04, -.03, .08, .06, .015, n % 2 ? B.metal : col(-4)) })),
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
