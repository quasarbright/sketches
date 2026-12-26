// The thin lines over the timeline: when each color of door has power, whatever causes it (a robot, a crate or a
// battery). One line per color: barely there when nothing's on, a step brighter for each plate, socket or lock that is,
// and thick, in full color and with a small glow while the doors are open (Mike)
import { K } from "./look.js?v=1798322694";
import { groupsOf } from "./nets.js?v=1798322694";
const NAMES = ["teal", "blue", "green"], FEEDS = ["plate", "socket", "lock", "cell"];
export const pointed = { col: null }; // the color whose line you're pointing at
const colorOf = (L, i) => Math.max(0, L.color[i] ?? 0);
// what each color's doors wait for
const cache = new WeakMap();
function linesOf(L) {
  if (!L) return [];
  if (!cache.has(L)) cache.set(L, [0, 1, 2].map((col) => ({ col, parts: L.tiles.flatMap((t, i) => (FEEDS.includes(t) && colorOf(L, i) === col ? [i] : [])) })).filter((l) => l.parts.length));
  return cache.get(L);
}
// pieces of one kind work together and the kinds are alternatives (nets.js), so how far along a color is comes from
// whichever kind is nearest to opening it: { n, all, parts }
function nearest(L, f, line) { return groupsOf(L, line.parts).map((parts) => ({ parts, all: parts.length, n: parts.filter((i) => isOn(L, f, i)).length })).reduce((a, b) => (b.n / b.all > a.n / a.all ? b : a)); }
const isOn = (L, f, i) => { const t = L.tiles[i]; return t === "plate" ? f.crates.includes(i) || (f.stood ?? f.copies).some((c) => c.here && c.pos === i) : t === "lock" ? f.keys[i] > 0 || f.latched[i] : f.power[i] > 0; };
// the stretches of turns with the same number of them on: { t, to, n, open }, `to` being the turn it changes
const runs = new WeakMap();
export function runsOf(L, sim, line) {
  let all = runs.get(sim); if (!all) runs.set(sim, (all = {}));
  if (all[line.col]) return all[line.col];
  const out = [];
  sim.frames.forEach((f, t) => {
    const { n, all, parts } = nearest(L, f, line), open = !!f.open[line.col], q = out.at(-1);
    if (q && q.n === n && q.all === all && q.open === open) q.to = t + 1; else out.push({ t, to: t + 1, n, all, parts, open });
  });
  return (all[line.col] = out);
}
const PITCH = 4; // two or three pixels of line and the rest is the gap
export const linesHeight = (L) => (linesOf(L).length ? linesOf(L).length * PITCH + 2 : 0); // and room over the top one for its glow
function say(L, line, r, end) {
  const kinds = [...new Set(r.parts.map((i) => L.tiles[i]))], word = kinds.length === 1 ? { plate: "plate", socket: "socket", lock: "lock", cell: "battery" }[kinds[0]] : "part", all = r.all;
  const to = Math.min(r.to - 1, end), some = (t) => L.tiles.filter((q, i) => q === t && (L.color[i] ?? -1) >= 0 && colorOf(L, i) === line.col).length;
  const doors = some("door"), portals = some("portal"), name = (n, one) => (n > 1 ? one + "s" : one);
  const what = `${NAMES[line.col]} ${[doors && name(doors, "door"), portals && name(portals, "portal")].filter(Boolean).join(" and ") || "belts"}`, on = portals ? ["on", "off"] : doors ? ["open", "shut"] : ["running", "stopped"];
  return `t=${r.t}${to > r.t ? ` to ${to}` : ""}: ` + (r.open ? `${what} ${on[0]}` : `${what} ${on[1]}${all > 1 ? `, ${r.n} of ${all} ${word}s on` : ""}`);
}
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
function shade(col, n, all, open) {
  const S = K.sets[col], k = all > 1 ? n / all : 0;
  if (document.documentElement.dataset.look === "bright") return open ? K.lines[col] : S.main + Math.round((n ? .3 + .45 * k : .2) * 255).toString(16).padStart(2, "0");
  return open ? K.lines[col] : n ? mix(S.dim, S.main, Math.max(0, Math.min(1, 1.5 * k - .1))) : S.dim + "8c";
}
// draws them from the top down and returns what can be pointed at. X: a turn to pixels; px: now; end: the last turn shown
export function drawLines(ctx, L, sim, { X, end, px, top }) {
  const signs = [];
  linesOf(L).forEach((line, n) => {
    const y = top + 3 + n * PITCH, x1 = X(end);
    for (const r of runsOf(L, sim, line)) {
      const a = X(r.t), b = Math.min(X(r.to), x1); if (b <= a) continue;
      // brighter up to now, dimmer after it, like the robots' rows
      for (const [lo, hi, k] of [[a, Math.min(b, px), 1], [Math.max(a, px), b, .6]]) if (hi > lo) {
        const h = r.open ? 3 : 2; ctx.save(); ctx.globalAlpha = k; ctx.fillStyle = shade(line.col, r.n, r.all, r.open);
        if (r.open) { ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = (pointed.col === line.col ? 7 : 3) * (window.devicePixelRatio || 1); }
        ctx.fillRect(lo, y - h / 2, hi - lo, h); ctx.restore();
      }
      signs.push({ x0: a, x1: b, y0: n ? y - 2 : 0, y1: y + 2, text: say(L, line, r, end), col: line.col });
    }
  });
  return signs;
}
// pointing at a line picks out its pieces in the room
export function showPointed(ctx, L, s) {
  if (pointed.col == null) return;
  L.tiles.forEach((t, i) => {
    if (![...FEEDS, "door", "belt"].includes(t) || (t === "belt" && !(L.color[i] >= 0)) || colorOf(L, i) !== pointed.col) return;
    const x = i % L.w * s, y = Math.floor(i / L.w) * s, w = Math.max(2, s * .05);
    ctx.beginPath(); ctx.roundRect(x - s * .02, y - s * .02, s * 1.04, s * 1.04, s * .16);
    ctx.strokeStyle = K.slot; ctx.lineWidth = w * 2; ctx.stroke(); ctx.strokeStyle = "#fff"; ctx.lineWidth = w; ctx.stroke();
  });
}
