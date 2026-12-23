// When each color of door has power, on the timeline, whatever causes it: a robot, a crate or a battery.
import { K } from "./look.js";
import { tile } from "./art.js";
export const WAY = new URLSearchParams(location.search).get("lines") || "a";
export const pointed = { col: null };
const BRIGHT = () => document.documentElement.dataset.look === "bright"; // on white, on is the strong color
const NAMES = ["teal", "blue", "green"], FEEDS = ["plate", "socket", "lock", "cell"];
// what a color's doors wait for
const cache = new WeakMap();
export function linesOf(L) {
  if (!L) return [];
  if (!cache.has(L)) cache.set(L, [0, 1, 2].map((col) => ({ col, parts: L.tiles.flatMap((t, i) => (FEEDS.includes(t) && Math.max(0, L.color[i] ?? 0) === col ? [i] : [])) })).filter((l) => l.parts.length));
  return cache.get(L);
}
const isOn = (L, f, i) => { const t = L.tiles[i]; return t === "plate" ? f.crates.includes(i) || f.copies.some((c) => c.here && c.pos === i) : t === "lock" ? f.keys[i] > 0 || f.latched[i] : f.power[i] > 0; };
// the stretches of turns with the same number of them on: { t, to, n, open }, `to` being the turn it changes
const runs = new WeakMap();
function runsOf(L, sim, line) {
  let all = runs.get(sim); if (!all) runs.set(sim, (all = {}));
  if (all[line.col]) return all[line.col];
  const out = [];
  sim.frames.forEach((f, t) => {
    const n = line.parts.filter((i) => isOn(L, f, i)).length, open = !!f.open[line.col], q = out.at(-1);
    if (q && q.n === n && q.open === open) q.to = t + 1; else out.push({ t, to: t + 1, n, open });
  });
  return (all[line.col] = out);
}
const PITCH = (tight) => (WAY === "b" ? (tight ? 4 : 5) : tight ? 9 : 12);
export const linesHeight = (L, tight) => (WAY === "now" || !linesOf(L).length ? 0 : linesOf(L).length * PITCH(tight) + 5);
const say = (L, line, r, end) => {
  const what = [...new Set(line.parts.map((i) => L.tiles[i]))], word = what.length === 1 ? { plate: "plate", socket: "socket", lock: "lock", cell: "battery" }[what[0]] : "part", all = line.parts.length;
  const when = `t=${r.t}${Math.min(r.to - 1, end) > r.t ? ` to ${Math.min(r.to - 1, end)}` : ""}: `;
  return when + (r.open ? `${NAMES[line.col]} is on` : all > 1 && r.n ? `${r.n} of ${all} ${NAMES[line.col]} ${word}s on` : `${NAMES[line.col]} is off`);
};
export function drawLines(ctx, L, sim, g) {
  const list = linesOf(L), signs = []; if (WAY === "now" || !list.length) return signs;
  const { X, end, px, tight, turn } = g, x0 = X(0), x1 = X(end);
  const f = sim.frames[Math.min(turn, sim.frames.length - 1)];
  // brighter up to now, dimmer after it, like the robots' rows (on stays thick, so it never looks off)
  const parts = (a, b, draw) => { for (const [lo, hi, k] of [[a, Math.min(b, px), 1], [Math.max(a, px), b, .6]]) if (hi > lo) { ctx.save(); ctx.globalAlpha *= k; draw(lo, hi); ctx.restore(); } };
  list.forEach((line, n) => {
    const set = K.sets[line.col], S = BRIGHT() ? { ...set, on: set.mid, dim: set.main + "70", main: "#fff" } : set, all = runsOf(L, sim, line).filter((r) => r.t < end || r.t === 0), p = PITCH(tight), hot = pointed.col === line.col;
    const y = 4 + n * p + p / 2, h = WAY === "b" ? (tight ? 2.5 : 3) : tight ? 4 : 5, open = !!f?.open[line.col], ix = tight ? 6.5 : 10;
    // a small plate, socket or lock, lit or not as it is this turn, where the robots' rows have a face
    if (WAY === "a") { const z = tight ? 8 : 10; icon(ctx, ix - z / 2, y - z / 2, z, L.tiles[line.parts[0]], S, open); }
    else { ctx.fillStyle = open ? S.on : S.dim; ctx.fillRect(ix - 5, y - h / 2, 10, h); }
    // off is a hairline
    parts(x0, x1, (a, b) => { ctx.fillStyle = S.dim; ctx.fillRect(a, y - .5, b - a, WAY === "b" ? 1 : 1.5); });
    for (const r of all) {
      const a = X(r.t), b = Math.min(X(r.to), x1); if (b <= a) continue;
      if (r.open) parts(a, b, (a, b) => { ctx.fillStyle = S.on; if (WAY === "a") { ctx.save(); ctx.globalAlpha *= hot ? .4 : .22; ctx.fillRect(a, y - h / 2 - 1.5, b - a, h + 3); ctx.restore(); } ctx.fillRect(a, y - h / 2, b - a, h); });
      // some of them: broken, with more of it lit the more of them are on
      else if (r.n) parts(a, b, (lo, hi) => { ctx.fillStyle = S.on; const d = 9, w = d * r.n / line.parts.length; for (let x = a; x < hi; x += d) { const u = Math.max(lo, x), v = Math.min(hi, x + w); if (v > u) ctx.fillRect(u, y - h / 2, v - u, h); } });
      signs.push({ x0: a, x1: b, y0: y - p / 2, y1: y + p / 2, text: say(L, line, r, end), col: line.col });
    }
  });
  ctx.globalAlpha = 1;
  return signs;
}
// a plate, socket, lock or battery cell, simple enough for 13 pixels
function icon(ctx, x, y, z, type, S, on) {
  ctx.save(); ctx.translate(x, y); ctx.scale(z, z); const c = ctx, main = on ? S.on : S.dim, mid = on ? S.main : K.slot;
  if (on) { c.shadowColor = S.on; c.shadowBlur = z * .5 * (window.devicePixelRatio || 1); }
  c.fillStyle = main; c.beginPath();
  if (type === "plate") c.ellipse(.5, .5, .44, .4, 0, 0, 7); else if (type === "lock") for (let k = 0; k < 8; k++) c.lineTo(.5 + Math.cos(Math.PI / 8 + k * Math.PI / 4) * .48, .5 + Math.sin(Math.PI / 8 + k * Math.PI / 4) * .48); else c.roundRect(.06, .06, .88, .88, .2);
  c.fill(); c.shadowBlur = 0; c.fillStyle = mid; c.beginPath();
  if (type === "plate") c.ellipse(.5, .5, .24, .21, 0, 0, 7); else if (type === "lock") { c.arc(.5, .42, .13, 0, 7); c.rect(.44, .45, .12, .27); } else { c.moveTo(.56, .2); c.lineTo(.3, .55); c.lineTo(.47, .55); c.lineTo(.42, .8); c.lineTo(.7, .44); c.lineTo(.53, .44); }
  c.fill(); c.restore();
}
// pointing at a line picks out its plates, sockets and doors in the room
export function showPointed(ctx, L, s, f) {
  if (pointed.col == null) return;
  L.tiles.forEach((t, i) => {
    if (![...FEEDS, "door", "belt"].includes(t) || (t === "belt" && !(L.color[i] >= 0)) || Math.max(0, L.color[i] ?? 0) !== pointed.col) return;
    const x = i % L.w * s, y = Math.floor(i / L.w) * s; ctx.save(); ctx.lineWidth = Math.max(2, s * .05); ctx.strokeStyle = K.slot; ctx.beginPath(); ctx.roundRect(x - s * .02, y - s * .02, s * 1.04, s * 1.04, s * .16);
    ctx.lineWidth *= 2; ctx.stroke(); ctx.lineWidth /= 2; ctx.strokeStyle = "#fff"; ctx.stroke(); ctx.restore();
  });
}
