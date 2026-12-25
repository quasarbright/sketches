// MOCK: the game's art with the astronaut in place of the robot. Everything not named here is the live game's own.
export * from "tc/real-art.js";
import * as real from "tc/real-art.js";
import { person, outlineOf } from "./person.js";
const unit = (ctx, x, y, s, fn) => { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); fn(ctx); ctx.restore(); };
const eyes = new Map();
function eyesOf(o) {
  const [ex, ey] = { up: [0, -1], left: [-1, 0], right: [1, 0] }[o.face] || [0, 0]; if (o.who == null) return [ex, ey];
  const now = performance.now(), q = eyes.get(o.who); if (!q || now - q.t > 400) { eyes.set(o.who, { x: ex, y: ey, t: now }); return [ex, ey]; }
  const k = 1 - Math.exp(-(now - q.t) / 45); q.x += (ex - q.x) * k; q.y += (ey - q.y) * k; q.t = now; return [q.x, q.y];
}
// his age, from the color he's being drawn in, which blends from turn to turn; the number on his chest settles it when it's 100
// or when a paradox turns him red
const ageOf = (o) => { const a = ((((o.hue - 200) % 360) + 360) % 360) / 3.6; return o.show == null ? a : Math.abs(a - o.show) < 1.6 ? a : o.show; };
const frac = (v) => v - Math.floor(v + 1e-6);
// see-through all at once, not layer by layer, or his face shows through his beard
let spare;
const faded = (c, alpha, fn) => {
  if (alpha >= 1) return fn(c); const m = c.getTransform(), S = Math.ceil(Math.hypot(m.a, m.b) * 1.6); spare ??= document.createElement("canvas"); spare.width = spare.height = S; const q = spare.getContext("2d");
  q.setTransform(m.a, 0, 0, m.d, S * .1875, S * .1875); fn(q); c.save(); c.globalAlpha *= alpha; c.setTransform(1, 0, 0, 1, Math.round(m.e - S * .1875), Math.round(m.f - S * .1875)); c.drawImage(spare, 0, 0); c.restore();
};
export const robot = (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => faded(c, o.alpha ?? 1, (c) => person(c, { ...o, stride: o.who == null ? 0 : frac(x / s) + frac(y / s) }, o.age ?? ageOf(o), eyesOf(o), (q) => real.battery(q, 0, 0, .36, o.batts, o.max))));
export const closedPortal = (ctx, x, y, s, k, seed, o, drops) => { real.closedPortal(ctx, x, y, s, k, seed, null, drops); if (o) robot(ctx, x, y, s, o); };
export const intoPortal = (ctx, x, y, s, dx, dy, k, o) => { const q = Math.max(0, (k - .55) / .45), z = 1 - q * q; if (z <= .02) return; unit(ctx, x, y, s, (c) => { c.translate(.5 + dx, .5 + dy); c.scale(z, z); c.translate(-.5, -.5); robot(c, 0, 0, 1, o); }); };
export const ghost = (ctx, x, y, s, o) => { robot(ctx, x, y, s, { ...o, alpha: .3 * (o.alpha ?? 1) }); unit(ctx, x, y, s, (c) => { c.globalAlpha = .9 * (o.alpha ?? 1); c.strokeStyle = "#fff"; c.lineWidth = .035; c.setLineDash([.09, .06]); outlineOf(c, o.age ?? ageOf(o)); c.stroke(); c.setLineDash([]); }); };
