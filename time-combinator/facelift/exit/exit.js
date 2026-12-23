// An exit the robot goes into: it rolls to the middle from any side, in front of everything, and then the exit shuts on it.
import { K } from "./look.js";
export const EXIT = new URLSearchParams(location.search).get("exit") || "lift";
const LIFT = EXIT !== "hatch", SHUT_MS = 230, GO = "#6df59a";
const bright = () => document.documentElement.dataset.look === "bright";
const steel = () => (bright() ? { face: "#aebaca", edge: "#7c8ba1", light: "#cfd8e3", ink: "#26334a" } : { face: "#8292ab", edge: "#55647d", light: "#a6b4c9", ink: "#141c2a" });
// how far shut it is, moving toward where it should be
let st = { L: null, k: 0, t: 0 };
export function exitDoors(L, shut) {
  const now = performance.now(); if (st.L !== L) st = { L, k: 0, t: now };
  const d = Math.min(60, now - st.t) / SHUT_MS; st.t = now; st.k = shut ? Math.min(1, st.k + d) : Math.max(0, st.k - d * 1.3); return st.k;
}
const box = LIFT ? { x: .07, y: .1, w: .86, h: .85 } : { x: .08, y: .08, w: .84, h: .84 };
const rectOn = (c) => (x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
// the doors, or the hatch's four leaves
function leaves(c, k) {
  const M = steel(), e = k * k * (3 - 2 * k), rect = rectOn(c);
  c.save(); c.beginPath(); c.roundRect(box.x, box.y, box.w, box.h, .03); c.clip();
  if (LIFT) for (const d of [-1, 1]) {
    // each door shows a sliver at the side while it's open
    c.save(); c.translate(d * (1 - e) * .375, 0); const x = d < 0 ? .07 : .5;
    rect(x, .1, .43, .85, 0, M.face); rect(x + .055, .17, .32, .71, .03, M.edge); rect(x + .07, .185, .29, .68, .02, M.face); rect(d < 0 ? .485 : .5, .1, .015, .85, 0, M.edge); rect(d < 0 ? .07 : .915, .1, .015, .85, 0, M.light);
    c.beginPath(); c.rect(x, .1, .43, .85); c.clip(); c.translate(-d * (1 - e) * .375, 0); if (k) sign(c); c.restore();
  } else for (const part of k ? ["leaf", "sign"] : ["leaf"]) for (const [dx, dy, p] of [[-1, 0, [[0, 0], [.5, .5], [0, 1]]], [1, 0, [[1, 0], [.5, .5], [1, 1]]], [0, -1, [[0, 0], [.5, .5], [1, 0]]], [0, 1, [[0, 1], [.5, .5], [1, 1]]]]) {
    // the sign goes on after all four leaves, so their seams don't cross it
    const mx = dx * (1 - e) * .4, my = dy * (1 - e) * .4;
    c.save(); c.translate(mx, my); c.fillStyle = dy ? M.face : M.light; c.strokeStyle = M.edge; c.lineWidth = .022; c.lineJoin = "round"; c.beginPath(); p.forEach((q) => c.lineTo(...q)); c.closePath();
    if (part === "leaf") { c.fill(); c.stroke(); } else { c.clip(); c.translate(-mx, -my); sign(c); }
    c.restore();
  }
  c.restore();
}
// behind the robot
export function exitBack(c, { R, P }) {
  R(c, .02, .02, .96, .96, .08, K.exit.frame);
  if (LIFT) {
    // a lit car with its doors open: a back wall, a floor and the sign
    R(c, box.x, box.y, box.w, box.h, .03, "#ffe9a8"); R(c, .15, .1, .7, .62, .01, "#fff8dc"); P(c, [[.15, .72], [.85, .72], [.93, .95], [.07, .95]], "#f3cf7c");
  } else { R(c, box.x, box.y, box.w, box.h, .06, "#ffe9a8"); R(c, .16, .16, .68, .68, .05, "#fff8dc"); }
  leaves(c, 0); // open, they're behind whoever rolls in
  if (LIFT) R(c, .36, .04, .28, .04, .02, steel().edge); // the light, not lit
  sign(c);
}
// over the robot: the doors, k = 0 open to 1 shut, and the light that says it's on its way
export function exitFront(ctx, X, Y, s, k) {
  const c = ctx; c.save(); c.translate(X, Y); c.scale(s, s);
  const rect = rectOn(c);
  if (k > 0) leaves(c, k);
  if (k >= 1) sign(c);
  const on = Math.max(0, Math.min(1, (k - .8) / .2)), glow = (draw) => { if (on) { c.globalAlpha = on; c.shadowColor = GO; c.shadowBlur = s * .16 * Math.hypot(c.getTransform().a, 0) / s; draw(GO); c.shadowBlur = 0; c.globalAlpha = 1; } };
  if (LIFT) glow((f) => rect(.36, .04, .28, .04, .02, f));
  else { const ring = (f) => { c.strokeStyle = f; c.lineWidth = .035; c.beginPath(); c.roundRect(.055, .055, .89, .89, .07); c.stroke(); }; glow(ring); }
  c.restore();
}
// one sign that never moves: it's on the back wall, and on whatever part of the doors has come in front of it
const sign = (c) => {
  c.fillStyle = K.exit.frame; c.beginPath(); c.roundRect(.19, .385, .62, .28, .06); c.fill();
  c.save(); c.translate(.5, .53); c.scale(.01, .01); c.fillStyle = "#fff"; c.font = '700 22.5px "Space Grotesk", system-ui, sans-serif'; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("EXIT", 0, 1); c.restore();
};
