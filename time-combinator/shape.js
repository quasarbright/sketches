// The shape of a timeline, drawn as Mike's graph: the start, the exit and the portals, and an arrow for every one of you, from where
// they appear to where they leave. A level that asks for a shape (shapes.js) shows it next to the one you've made so far
const START = { x: 20, y: 30 }, EXIT = { x: 180, y: 30 }, R = 10, LOW = 64;
const place = (p, n) => (p === "start" ? START : p === "exit" ? EXIT : { x: 100 + (p - (n - 1) / 2) * Math.min(72, 130 / n), y: LOW });

// the arrows a "~" line asks for, with the portals of the way through first
export function wanted([trip, ...loops]) {
  const out = []; let from = "start", p = 0;
  for (; p < trip; p++) { out.push({ from, to: p }); from = p; }
  out.push({ from, to: "exit" });
  for (const n of loops) { for (let i = 0; i < n; i++) out.push({ from: p + i, to: p + (i + 1) % n }); p += n; }
  return out;
}

// the same, with the portals named so that it looks as much like yours as it can: it doesn't matter which portal is which
const orders = (n) => (n ? orders(n - 1).flatMap((o) => Array.from({ length: n }, (_, i) => [...o.slice(0, i), n - 1, ...o.slice(i)])) : [[]]);
export function wantedLike(shape, n, arrows) {
  const all = orders(n).sort((a, b) => a.join() < b.join() ? -1 : 1).map((o) => wanted(shape).map((w) => ({ from: o[w.from] ?? w.from, to: o[w.to] ?? w.to }))), fits = (g) => arrows.filter((a) => g.some((w) => w.from === a.from && w.to === a.to)).length;
  return all.reduce((a, b) => (fits(b) > fits(a) ? b : a));
}

// arrows: { from, to, color, later }, each end "start", "exit" or a portal's number. n: how many portals. you: where you came out
export function graph(arrows, n, { you = null, says = "" } = {}) {
  const line = ({ from, to, color = "currentColor", later }) => {
    const a = place(from, n), b = place(to, n), dash = later ? ' stroke-dasharray="1 6"' : ""; let d, tip, dir;
    if (from === to) { const c = { x: a.x, y: a.y + 21 }, r = 13, on = (g) => ({ x: c.x + r * Math.cos(g * Math.PI / 180), y: c.y + r * Math.sin(g * Math.PI / 180) }), s = on(-142), e = on(-22); tip = on(-44); tip.x += .6; dir = -122; d = `M${s.x} ${s.y}A${r} ${r} 0 1 0 ${e.x} ${e.y}`; }
    else {
      const len = Math.hypot(b.x - a.x, b.y - a.y), u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }, bow = a.y === b.y && a.y === LOW ? 15 : 0, side = { x: u.y, y: -u.x };
      const m = { x: (a.x + b.x) / 2 + side.x * bow * 2, y: (a.y + b.y) / 2 + side.y * bow * 2 }, off = (p, q, r) => { const l = Math.hypot(q.x - p.x, q.y - p.y); return { x: p.x + (q.x - p.x) / l * r, y: p.y + (q.y - p.y) / l * r }; };
      const s = off(a, m, R + 4); tip = off(b, m, R + 3); const e = off(b, m, R + 7); dir = Math.atan2(b.y - m.y, b.x - m.x) * 180 / Math.PI; d = `M${s.x} ${s.y}Q${m.x} ${m.y} ${e.x} ${e.y}`;
    }
    return `<g stroke="${color}" fill="${color}"${later ? ' opacity=".75"' : ""}><path d="${d}" fill="none" stroke-width="3.2" stroke-linecap="round"${dash}/><path d="M0 0L-9 -5.5V5.5Z" stroke="none" transform="translate(${tip.x} ${tip.y}) rotate(${dir})"/></g>`;
  };
  const portal = (p) => { const { x, y } = place(p, n); return `<circle cx="${x}" cy="${y}" r="${R - 1}" fill="var(--portal)" fill-opacity=".28" stroke="var(--portal)" stroke-width="3"/><circle cx="${x}" cy="${y}" r="3.4" fill="var(--portal)"/>`; };
  const ring = you == null ? "" : (({ x, y }) => `<circle class="you" cx="${x}" cy="${y}" r="${R + 4}" fill="none" stroke="currentColor" stroke-width="2"/>`)(place(you, n));
  return `<svg viewBox="0 0 200 102" role="img" aria-label="${says}">
    <circle cx="${START.x}" cy="${START.y}" r="${R - 1}" fill="none" stroke="currentColor" stroke-width="3"/><text x="${START.x}" y="13">start</text>
    <rect x="${EXIT.x - R}" y="${EXIT.y - R}" width="${2 * R}" height="${2 * R}" rx="4" fill="var(--goal)"/><text x="${EXIT.x}" y="13">exit</text>
    ${Array.from({ length: n }, (_, p) => portal(p)).join("")}${ring}${arrows.map(line).join("")}</svg>`;
}
