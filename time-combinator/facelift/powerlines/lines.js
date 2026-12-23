// When each color of door has power, on the timeline, whatever causes it: a robot, a crate or a battery.
import { K } from "./look.js";
export const WAY = new URLSearchParams(location.search).get("lines") || "a";
export const pointed = { col: null };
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
const PITCH = 4; // two or three pixels of line and the rest is the gap, so three colors take 12
export const linesHeight = (L) => (WAY === "now" ? 0 : linesOf(L).length && linesOf(L).length * PITCH + 2); // and room over the top one for its glow
const say = (L, line, r, end) => {
  const what = [...new Set(line.parts.map((i) => L.tiles[i]))], word = what.length === 1 ? { plate: "plate", socket: "socket", lock: "lock", cell: "battery" }[what[0]] : "part", all = line.parts.length;
  const when = `t=${r.t}${Math.min(r.to - 1, end) > r.t ? ` to ${Math.min(r.to - 1, end)}` : ""}: `;
  const door = `${NAMES[line.col]} ${L.tiles.filter((q, i) => q === "door" && Math.max(0, L.color[i] ?? 0) === line.col).length > 1 ? "doors" : "door"}`;
  return when + (r.open ? `${door} open` : `${door} shut${all > 1 ? `, ${r.n} of ${all} ${word}s on` : ""}`);
};
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
// off is barely there, each plate, socket or lock that's on is a step brighter, and only open gets the full color and a glow
function shade(col, n, all, open) {
  const S = K.sets[col], k = all > 1 ? n / all : 0;
  if (document.documentElement.dataset.look === "bright") return open ? ["#00b8a6", "#2b5cff", "#38b016"][col] : S.main + Math.round((n ? .3 + .45 * k : .2) * 255).toString(16).padStart(2, "0");
  return open ? S.on : n ? mix(S.dim, S.main, 1.5 * k - .1) : S.dim + "8c";
}
// ?lines=a: open is also thicker, ?lines=b: every line is as thin as the others
export function drawLines(ctx, L, sim, { X, end, px }) {
  const signs = []; if (WAY === "now") return signs;
  linesOf(L).forEach((line, n) => {
    const y = 5 + n * PITCH, x1 = X(end);
    for (const r of runsOf(L, sim, line)) {
      const a = X(r.t), b = Math.min(X(r.to), x1); if (b <= a) continue;
      // brighter up to now, dimmer after it, like the robots' rows
      for (const [lo, hi, k] of [[a, Math.min(b, px), 1], [Math.max(a, px), b, .6]]) if (hi > lo) {
        const h = r.open && WAY === "a" ? 3 : 2; ctx.save(); ctx.globalAlpha = k; ctx.fillStyle = shade(line.col, r.n, line.parts.length, r.open);
        if (r.open) { ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = (pointed.col === line.col ? 7 : 3) * (window.devicePixelRatio || 1); }
        ctx.fillRect(lo, y - h / 2, hi - lo, h); ctx.restore();
      }
      signs.push({ x0: a, x1: b, y0: n ? y - 2 : 0, y1: y + 2, text: say(L, line, r, end), col: line.col });
    }
  });
  return signs;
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
