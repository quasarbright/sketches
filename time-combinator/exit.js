// The exit is an elevator: a lit car standing open. Whoever reaches it rolls to the middle, in front of everything, then
// the doors shut over them and the lamp goes green (Mike: "I like the elevator from the side thing for the exit")
import { K } from "./look.js?v=1798072364";
export const SHUT_MS = 230; // the time the doors take; opening is a bit faster
// how far shut the doors are, 0 to 1, moving toward where they should be
let doors = { L: null, k: 0, at: 0 };
export function exitDoors(L, shut) {
  const now = performance.now(); if (doors.L !== L) doors = { L, k: 0, at: now };
  const d = Math.min(60, now - doors.at) / SHUT_MS; doors.at = now;
  return (doors.k = shut ? Math.min(1, doors.k + d) : Math.max(0, doors.k - d * 1.3));
}
const rect = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
// one sign that never moves: it's on the back wall, and on whatever part of the doors has come in front of it
function sign(c) {
  rect(c, .19, .385, .62, .28, .06, K.exit.frame);
  c.save(); c.translate(.5, .53); c.scale(.01, .01); c.fillStyle = K.exit.sign; c.font = '700 22.5px "Space Grotesk", system-ui, sans-serif'; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("EXIT", 0, 1); c.restore();
}
// the two doors. Open, each still shows a sliver at its side
function leaves(c, k) {
  const M = K.exit.steel, e = k * k * (3 - 2 * k);
  c.save(); c.beginPath(); c.roundRect(.07, .1, .86, .85, .03); c.clip();
  for (const d of [-1, 1]) {
    const x = d < 0 ? .07 : .5, off = d * (1 - e) * .375;
    c.save(); c.translate(off, 0);
    rect(c, x, .1, .43, .85, 0, M.face); rect(c, x + .055, .17, .32, .71, .03, M.edge); rect(c, x + .07, .185, .29, .68, .02, M.face); rect(c, d < 0 ? .485 : .5, .1, .015, .85, 0, M.edge); rect(c, d < 0 ? .07 : .915, .1, .015, .85, 0, M.light);
    if (k) { c.beginPath(); c.rect(x, .1, .43, .85); c.clip(); c.translate(-off, 0); sign(c); }
    c.restore();
  }
  c.restore();
}
const LAMP = [.36, .04, .28, .04, .02];
// what's behind the robot, in a square one unit wide: the frame, which fills it, so it sits flush with the walls, the car and its sign, and the open doors
export function exitBack(c) {
  const E = K.exit;
  rect(c, 0, 0, 1, 1, .02, E.frame); rect(c, .07, .1, .86, .85, .03, E.light[0]); rect(c, .15, .1, .7, .62, .01, E.light[1]);
  c.fillStyle = E.floor; c.beginPath(); for (const p of [[.15, .72], [.85, .72], [.93, .95], [.07, .95]]) c.lineTo(...p); c.closePath(); c.fill();
  leaves(c, 0); rect(c, ...LAMP, E.steel.edge); sign(c);
}
// what's in front of the robot: the doors, k = 0 open to 1 shut, and the lamp once they've met
export function exitFront(ctx, x, y, s, k) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); leaves(ctx, k);
  const on = Math.max(0, (k - .8) / .2);
  if (on) { ctx.globalAlpha = on; ctx.shadowColor = K.exit.lamp; ctx.shadowBlur = .16 * Math.hypot(ctx.getTransform().a, 0); rect(ctx, ...LAMP, K.exit.lamp); }
  ctx.restore();
}
// Two rooms: a light for each of you, on every exit and portal that needs you both, lit while that one of you stands on
// one of its own. So with one of you there, both rooms show who's missing
export function pairLights(ctx, x, y, s, kind, on) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); const Y = kind === "goal" ? .015 : .9, off = kind === "goal" ? K.exit.steel.face : K.portal.rim[0], lit = kind === "goal" ? K.exit.lamp : K.portal.rim[2];
  rect(ctx, .27, Y, .46, .13, .065, kind === "goal" ? K.exit.frame : K.portal.hole);
  [.31, .52].forEach((at, n) => {
    rect(ctx, at, Y + .035, .17, .06, .03, off);
    if (on[n] > 0) { ctx.save(); ctx.globalAlpha = on[n]; ctx.shadowColor = lit; ctx.shadowBlur = .14 * Math.hypot(ctx.getTransform().a, 0); rect(ctx, at, Y + .035, .17, .06, .03, lit); ctx.restore(); }
  });
  ctx.restore();
}
