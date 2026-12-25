// Crumbling floor: a cracked stone slab over a pit. It holds one of you (or a crate) once: it sags while someone's on it,
// and drops in pieces as they leave. Whoever comes next goes down too, and lies there small, on the rubble.
import { K } from "./look.js?v=1798181408";
const A = .035, B = .965, tl = [A, A], tr = [B, A], br = [B, B], bl = [A, B], t = [.41, A], r = [B, .43], b = [.56, B], l = [A, .6], p = [.44, .41], q = [.62, .6], m = [.7, .27], n = [.29, .76];
const SHARDS = [[tl, t, p, l], [t, tr, m, p], [tr, r, q, p, m], [r, br, b, q], [l, p, n, bl], [bl, n, p, q, b]].map((pts, i) => {
  const cx = pts.reduce((a, v) => a + v[0], 0) / pts.length, cy = pts.reduce((a, v) => a + v[1], 0) / pts.length;
  return { pts: pts.map(([x, y]) => [x - cx, y - cy]), cx, cy, late: [.1, .28, 0, .2, .32, .06][i], turn: [-.5, .7, .4, -.8, .6, -.35][i], tone: [0, 1, 2, 1, 2, 0][i] };
});
export const DEEP = .42; // how big something at the bottom of the pit looks
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
// load: 0 to 1, how much weight is on it. gone: 0 whole, 1 all of it at the bottom
export function crumbleArt(c, { load = 0, gone = 0 }) {
  const M = K.crumble;
  c.fillStyle = M.hole; c.fillRect(0, 0, 1.003, 1.003);
  c.fillStyle = M.wall; c.fillRect(0, 0, 1.003, .2); c.fillStyle = M.wallEdge; c.fillRect(0, .17, 1.003, .03);
  c.save(); c.beginPath(); c.rect(0, 0, 1.003, 1.003); c.clip();
  for (const s of SHARDS) {
    const g = Math.max(0, Math.min(1, gone * 1.35 - s.late)), f = g * g, size = (1 - .035 - .035 * load) * (1 - (1 - DEEP) * f);
    const x = s.cx + (.5 + (s.cx - .5) * .62 - s.cx) * f, y = s.cy + (.6 + (s.cy - .5) * .5 - s.cy) * f + .012 * load * (1 - f);
    const path = (dy) => { c.save(); c.translate(x, y + dy); c.rotate(s.turn * (f + .05 * load * (1 - f))); c.scale(size, size); c.beginPath(); s.pts.forEach((v, i) => c[i ? "lineTo" : "moveTo"](...v)); c.closePath(); c.restore(); };
    c.lineJoin = "round"; path(.045 * (1 - .5 * f)); c.fillStyle = mix(M.side, M.hole, f * .35); c.fill();
    path(0); c.fillStyle = mix(M.slab[s.tone], M.hole, f * .45); c.fill();
  }
  c.restore();
}
// something going down the pit, drawn in a square of its own: it drops, shrinks and tumbles, and never fades (Mike)
// lie: where it ends up, off the middle of the pit, how far it turns, and how big it looks down there
export function sinking(ctx, x, y, s, k, draw, { dx = 0, dy = .1, turn = .45, size = DEEP } = {}) {
  const f = k * k, z = 1 - (1 - size) * f;
  ctx.save(); ctx.translate(x + (.5 + dx * f) * s, y + (.5 + dy * f) * s); ctx.rotate(turn * f); ctx.scale(z, z); ctx.translate(-.5 * s, -.5 * s); draw(); ctx.restore();
}
// crates in one pit lie apart, so you can count them, and small and dim, with the hole showing all round: a pit never fills
const LIES = [{ dx: -.17, dy: .15, turn: .45 }, { dx: .17, dy: .02, turn: -.35 }, { dx: .12, dy: .3, turn: .9 }, { dx: -.16, dy: -.12, turn: -.75 }];
export function sunkCrate(ctx, x, y, s, k, n, draw) {
  sinking(ctx, x, y, s, k, () => {
    draw(); ctx.fillStyle = K.crumble.hole; ctx.save(); ctx.globalAlpha *= .45 * k * k; ctx.beginPath(); ctx.roundRect(.075 * s, .055 * s, .85 * s, .87 * s, .08 * s); ctx.fill(); ctx.restore();
  }, { ...LIES[n % LIES.length], size: .3 });
}
