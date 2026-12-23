import { makeFlat } from "./flat.js";
import { GUYS, SIT, drawGuy, digits, YOU } from "./guys.js";
// Three proposed worlds for Time Combinator, drawn in code. Each look supplies colors, the world
// behind the board (floor, walls, whatever is past them), and one drawing per piece.
// Everything is drawn in tile units: a tile is 1 × 1 with its top left at (0, 0).
const rnd = (x, y, k = 0) => { let n = (x * 374761393 + y * 668265263 + k * 982451653) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const R = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const O = (c, x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry ?? rx, 0, 0, 7); c.fill(); };
const P = (c, pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
const line = (c, pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
const ring = (c, x, y, rx, ry, w, col, a = 0, b = Math.PI * 2) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(x, y, rx, ry, 0, a, b); c.stroke(); };
const T = (c, str, x, y, size, col, al = "center") => { c.save(); c.translate(x, y); c.scale(.01, .01); c.fillStyle = col; c.font = `700 ${size * 100}px "Space Grotesk", system-ui, sans-serif`; c.textAlign = al; c.textBaseline = "middle"; c.fillText(str, 0, size * 5); c.restore(); };
const ANG = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

// ---------- pieces every look shares, colored by the look ----------
// a battery on its side: how full it is, and the turns left
function meter(c, x, y, w, n, max, green) {
  const h = w * .54, f = Math.max(0, Math.min(1, n / (max || 1)));
  R(c, x - w / 2 - .025, y - h / 2 - .025, w + .05, h + .05, .07, "#f4f7ee"); R(c, x + w / 2 + .02, y - h * .2, .05, h * .4, .02, "#f4f7ee");
  R(c, x - w / 2, y - h / 2, w, h, .05, "#10160f");
  if (f > 0) R(c, x - w / 2 + .02, y - h / 2 + .02, (w - .04) * f, h - .04, .035, green);
  c.save(); T(c, String(n), x, y, h * .82, "#f4f7ee");
  if (f > 0) { c.beginPath(); c.rect(x - w / 2, y - h / 2, .02 + (w - .04) * f, h); c.clip(); R(c, x - w / 2 + .02, y - h / 2 + .02, (w - .04) * f, h - .04, .035, green); T(c, String(n), x, y, h * .82, "#0d1a0b"); }
  c.restore();
}
// ?lock=tray, barrel or hatch: new looks for the lock a key goes in; old is the one that is in the game now
const LOCK = new URLSearchParams(location.search).get("lock") ?? "barrel";
function keyShape(c, x, y, u, ang, edge, fill) {
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(u, u);
  const go = (w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.arc(0, -.22, .15, 0, 7); c.moveTo(0, -.06); c.lineTo(0, .38); c.moveTo(0, .36); c.lineTo(.14, .36); c.moveTo(0, .2); c.lineTo(.12, .2); c.stroke(); };
  go(.27, edge); go(.2, fill); c.restore();
}
function key(c, x, y, u, ang = .5) {
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(u, u);
  const go = (w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.arc(0, -.22, .15, 0, 7); c.moveTo(0, -.06); c.lineTo(0, .38); c.moveTo(0, .36); c.lineTo(.14, .36); c.moveTo(0, .2); c.lineTo(.12, .2); c.stroke(); };
  go(.2, "#7a5210"); go(.11, "#ffcf4d"); c.restore();
}
const hole = (c, x, y, u, f) => { O(c, x, y - u * .2, u * .3, u * .3, f); P(c, [[x - u * .13, y - u * .1], [x + u * .13, y - u * .1], [x + u * .24, y + u * .5], [x - u * .24, y + u * .5]], f); };

// holding a battery covers the age on your body, so the age moves up beside your head
const ageBadge = (c, n) => { if (n == null) return; const w = String(n).length > 1 ? .4 : .28; R(c, 1.0 - w, -.04, w, .27, .1, "#111827"); R(c, 1.03 - w, -.01, w - .06, .21, .08, "#fff"); T(c, String(n), 1.0 - w / 2, .1, .2, "#0d1020"); };

// ---------- you: one body for every look, dressed for the place ----------
function person(c, o, dress) {
  const col = (l, s = 80) => `hsl(${o.hue}, ${s}%, ${l}%)`, D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[o.face] || [0, 1];
  const base = dress.light;
  const body = () => { c.beginPath(); c.moveTo(.5, .44); c.bezierCurveTo(.32, .44, .28, .56, .235, .82); c.quadraticCurveTo(.22, .91, .31, .91); c.lineTo(.69, .91); c.quadraticCurveTo(.78, .91, .765, .82); c.bezierCurveTo(.72, .56, .68, .44, .5, .44); c.closePath(); };
  if (!o.noShadow) O(c, .5, .91, .32, .065, dress.shadow);
  if (o.live) for (const [w, f] of base < 63 ? [[.17, dress.you], [.075, "#fff"]] : [[.095, dress.you]]) { c.strokeStyle = f; c.lineWidth = w; c.lineJoin = "round"; body(); c.stroke(); dress.head(c, D, col, base, w); }
  c.fillStyle = col(base); body(); c.fill();
  // one side a step darker, so it has some shape
  c.save(); body(); c.clip(); P(c, [[.64, .4], [.8, .4], [.8, .95], [.7, .95]], col(base - 11)); dress.body?.(c, D, col, base); c.restore();
  dress.head(c, D, col, base, false);
  if (o.age != null && !(o.batts > 0)) T(c, String(o.age), .5, .74, .24, dress.ink);
  if (o.batts > 0) (K.meter ? K.meter(c, .5, .7, .58, o.batts, o.max) : meter(c, .485, .72, .56, o.batts, o.max, dress.green));
  if (o.batts > 0) ageBadge(c, o.age);
  if (o.keys > 0) key(c, .82, .62, .46, .25);
}
const eyes = (c, D, y = .33, col = "#1b1d2b", gap = .085) => { if (D[1] < 0) return; for (const s of [-1, 1]) O(c, .5 + s * gap + D[0] * .06, y + (D[1] > 0 ? .02 : 0), .027, .04, col); };
const SKIN = "#f3c9a5";

// ---------- walls with height: a top, and a front face wherever there's floor below ----------
const FACE = .52;
function eachTile(L, b, fn) { for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) fn(x, y); }
const wallAt = (L, x, y) => x < 0 || y < 0 || x >= L.w || y >= L.h || ["wall", "cell"].includes(L.tiles[y * L.w + x]);
function build(c, L, b, k) {
  eachTile(L, b, (x, y) => { if (wallAt(L, x, y)) { c.fillStyle = k.top; c.fillRect(x - .005, y - .005, 1.01, 1.01); } });
  k.beyond?.(c, L, b);
  eachTile(L, b, (x, y) => { if (!wallAt(L, x, y)) { c.save(); c.translate(x, y); k.floor(c, x, y); c.restore(); } });
  // the shade walls throw on the floor
  eachTile(L, b, (x, y) => {
    if (wallAt(L, x, y)) return;
    c.fillStyle = k.shade;
    if (wallAt(L, x, y - 1)) c.fillRect(x, y, 1, .16);
    if (wallAt(L, x - 1, y)) c.fillRect(x, y + (wallAt(L, x, y - 1) ? .16 : 0), .09, 1 - (wallAt(L, x, y - 1) ? .16 : 0));
  });
  eachTile(L, b, (x, y) => {
    if (!wallAt(L, x, y)) return;
    const open = { n: !wallAt(L, x, y - 1), s: !wallAt(L, x, y + 1), w: !wallAt(L, x - 1, y), e: !wallAt(L, x + 1, y) };
    if (open.s) { c.save(); c.translate(x, y + 1 - FACE); k.face(c, x, y, L, open); c.restore(); }
    k.edge(c, x, y, open);
  });
}
const trim = (col, w = .06) => (c, x, y, o) => {
  c.fillStyle = col;
  if (o.n) c.fillRect(x - .001, y, 1.002, w);
  if (o.w) c.fillRect(x, y, w, o.s ? 1 - FACE : 1.001);
  if (o.e) c.fillRect(x + 1 - w, y, w, o.s ? 1 - FACE : 1.001);
  if (o.s) c.fillRect(x - .001, y + 1 - FACE - w, 1.002, w);
};

// ================= 1. the test lab =================
// the lab's colors, by day and (?dark) with the lights down
export const DARK = new URLSearchParams(location.search).has("dark");
export const LAB = DARK ? {
  page: "#0f141d", ink: "#e8edf5", muted: "#a3b3c9", accent: "#a78bfa", scrim: "#0b0f17", cp: "#b794ff", goal: "#4ade80", danger: "#ff7a8c",
  floor: "#232c3b", floorAlt: "#1f2734", grid: "#2e394b", under: "#090c12", line: "#05080d", outer: "#2d384b", cap: "#4d5b74", edge: "#7f90ad",
  mortar: "#1b2331", bricks: ["#36435b", "#3f4d68", "#3a4862"], skirt: "#111824", shade: "rgba(0,0,0,.3)", bezel: "#a9b7cc",
  base: "#3a465a", rim: "#5b6a83", bay: "#171e2b", bayIn: "#2a3547", goalFrame: "#3d4b63", start: "#7384a0", shadow: "rgba(0,0,0,.4)", beltSide: "#5b6a83", beltBed: "#121925",
  tire: "#4b5a72", tread: "#a3b3c9",
} : {
  page: "#c3ccd7", ink: "#17212f", muted: "#3c4858", accent: "#5b35c9", scrim: "#d6dde6", cp: "#6d3fe0", goal: "#12894f", danger: "#c9213f",
  floor: "#f3f5f8", floorAlt: "#ebeff3", grid: "#dbe1e8", under: "rgb(173,184,198)", line: "#2a3445", outer: "#46546a", cap: "#64748c", edge: "#94a5bd",
  mortar: "#77869b", bricks: ["#a3b1c4", "#aebbcc", "#a9b6c8"], skirt: "#3a475c", shade: "rgba(45,62,88,.2)", bezel: "#e6ecf3",
  base: "#9aa8ba", rim: "#c9d2dd", bay: "#c2ccd8", bayIn: "#e9eef4", goalFrame: "#1d2736", start: "#93a1b4", shadow: "rgba(30,42,62,.25)", beltSide: "#66758a", beltBed: "#39445a",
  tire: "#1c2432", tread: "#66758c",
};
// the room as a model with its lid off: thick walls with a dark cap, brick on the side you can see,
// and the outside of the building below
const CAP = .34, BRICK = .58;
function labRoom(c, L, b) {
  c.fillStyle = LAB.page; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  const open = [], isOpen = (x, y) => !wallAt(L, x, y); eachTile(L, { x0: 0, y0: 0, x1: L.w, y1: L.h }, (x, y) => { if (isOpen(x, y)) open.push([x, y]); });
  // solid wherever a wall sits between two rooms, or has rooms all round it, so no gaps show
  const ray = (x, y, dx, dy) => { for (x += dx, y += dy; x >= 0 && y >= 0 && x < L.w && y < L.h; x += dx, y += dy) if (isOpen(x, y)) return true; return false; };
  const fill = []; eachTile(L, { x0: 0, y0: 0, x1: L.w, y1: L.h }, (x, y) => { if (!isOpen(x, y) && ((isOpen(x - 1, y) && isOpen(x + 1, y)) || (isOpen(x, y - 1) && isOpen(x, y + 1)) || (ray(x, y, 1, 0) && ray(x, y, -1, 0) && ray(x, y, 0, 1) && ray(x, y, 0, -1)))) fill.push([x, y]); });
  const around = (l, t, r, bot, f) => { c.fillStyle = f; for (const [x, y] of [...open, ...fill]) c.fillRect(x - l, y - t, 1 + l + r, 1 + t + bot); };
  const top = BRICK + CAP;
  around(CAP + .02, top, CAP + .14, CAP + .34, LAB.under); around(CAP + .03, top + .03, CAP + .03, CAP + .25, LAB.line); around(CAP, top, CAP, CAP + .22, LAB.outer); around(CAP + .03, top + .03, CAP + .03, CAP + .03, LAB.line); around(CAP, top, CAP, CAP, LAB.cap);
  c.fillStyle = LAB.cap; for (const [x, y] of fill) c.fillRect(x - .01, y - .01, 1.02, 1.02);
  // brick
  eachTile(L, { x0: 0, y0: 0, x1: L.w, y1: L.h }, (x, y) => {
    if (isOpen(x, y) || !isOpen(x, y + 1)) return;
    const y0 = y + 1 - BRICK, h = (BRICK - .08) / 4; c.fillStyle = LAB.mortar; c.fillRect(x - .002, y0, 1.004, BRICK);
    c.save(); c.beginPath(); c.rect(x, y0, 1, BRICK); c.clip();
    for (let k = 0; k < 4; k++) for (let i = -1; i < 3; i++) { const X = x + i * .5 + (k % 2 ? .25 : 0), v = rnd(Math.round(X * 4), y, k); c.fillStyle = LAB.bricks[v < .3 ? 0 : v < .6 ? 1 : 2]; c.fillRect(X + .012, y0 + k * h + .012, .476, h - .024); }
    c.restore(); c.fillStyle = LAB.skirt; c.fillRect(x - .002, y + .92, 1.004, .08); c.fillStyle = "rgba(20,30,46,.28)"; c.fillRect(x - .002, y0, 1.004, .05);
  });
  for (const [x, y] of open) { c.save(); c.translate(x, y); lab.world.floor(c, x, y); c.restore(); }
  for (const [x, y] of open) { c.fillStyle = LAB.shade; if (!isOpen(x, y - 1)) c.fillRect(x, y, 1, .13); if (!isOpen(x - 1, y)) c.fillRect(x, y, .11, 1); }
  // a light edge along the top of the walls, so the cap reads as higher than the floor
  c.fillStyle = LAB.edge;
  for (const [x, y] of open) { if (!isOpen(x - 1, y)) c.fillRect(x - .05, y - (isOpen(x - 1, y - 1) ? 0 : isOpen(x, y - 1) ? 0 : BRICK), .05, 1 + (isOpen(x, y - 1) ? 0 : BRICK)); if (!isOpen(x + 1, y)) c.fillRect(x + 1, y - (isOpen(x, y - 1) ? 0 : BRICK), .05, 1 + (isOpen(x, y - 1) ? 0 : BRICK)); const l = isOpen(x - 1, y) ? 0 : .05, w = 1 + l + (isOpen(x + 1, y) ? 0 : .05); if (!isOpen(x, y + 1)) c.fillRect(x - l, y + 1, w, .05); if (!isOpen(x, y - 1)) c.fillRect(x - l, y - BRICK - .05, w, .05); }
}
// how far the lab's walls reach, in tiles, so the whole building fits on screen
const extents = new WeakMap();
export function extentOf(L) {
  if (extents.has(L)) return extents.get(L);
  const at = L.tiles.map((t, i) => [i % L.w, Math.floor(i / L.w)]).filter(([x, y]) => !wallAt(L, x, y)), xs = at.map((p) => p[0]), ys = at.map((p) => p[1]);
  const e = flat ? flat.extent(Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)) : { x0: Math.min(...xs) - CAP - .06, x1: Math.max(...xs) + 1 + CAP + .16, y0: Math.min(...ys) - BRICK - CAP - .06, y1: Math.max(...ys) + 1 + CAP + .36 }; extents.set(L, e); return e;
}
// a battery: gold end with a bolt on it, a nub at the other, and the turns it has left in between
// (?batt= its color: gold is how it was)
const BATT = { gold: { cap: "#ffc93d", fill: "#6fdc4b", nub: "#e0a526", pin: "#e0a526" }, green: { fill: "#6fdc4b" }, steel: { cap: "#c3cede", fill: "#6fdc4b" }, white: { fill: "#e6eeff" }, ice: { fill: "#4cc6ff" }, pink: { fill: "#ff86c0" } }[new URLSearchParams(location.search).get("batt")] || { fill: "#6fdc4b" }, PIN = BATT.pin || "#a3b3c9";
function labBattery(c, x, y, w, n, max, level = n) {
  const h = w * .54, l = x - w / 2, t = y - h / 2, cap = w * .23, f = n >= 900 ? 1 : Math.max(0, Math.min(1, level / (max || 1)));
  R(c, l - .035, t - .035, w + .07, h + .07, .085, "#fff"); R(c, l + w + .01, y - h * .24, .075, h * .48, .025, "#fff");
  R(c, l + w, y - h * .17, .055, h * .34, .015, BATT.nub || "#b9c6d8"); R(c, l, t, w, h, .06, "#121a26");
  if (!BATT.cap) return plainBattery(c, l, t, w, h, y, f, n);
  c.save(); c.beginPath(); c.roundRect(l, t, w, h, .06); c.clip(); c.fillStyle = BATT.cap; c.fillRect(l, t, cap, h); c.fillStyle = "#121a26"; c.fillRect(l + cap, t, w * .03, h);
  const wx = l + cap + w * .03, ww = w - cap - w * .03; if (f > 0) { c.fillStyle = BATT.fill; c.fillRect(wx, t, ww * f, h); c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(wx, t, ww * f, h * .2); }
  bolt(c, l + cap / 2, y, h * .72, "#121a26"); c.restore();
  const cx = wx + ww / 2;
  // white with a dark edge, so it reads on green and black alike
  if (n >= 900) { infinity(c, cx, y, ww * .36, h * .42, "#0b1a08", h * .3); infinity(c, cx, y, ww * .36, h * .42, "#fff", h * .13); return; }
  c.save(); c.translate(cx, y); c.scale(.01, .01); c.font = `700 ${h * 88}px "Space Grotesk", system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round"; c.lineWidth = h * 26; c.strokeStyle = "#0b1a08"; c.strokeText(n, 0, h * 5); c.fillStyle = "#fff"; c.fillText(n, 0, h * 5); c.restore();
}
// no metal end: the charge fills the whole case, with a small bolt at the left of the number
function plainBattery(c, l, t, w, h, y, f, n) {
  c.save(); c.beginPath(); c.roundRect(l, t, w, h, .06); c.clip(); c.fillStyle = BATT.fill; c.fillRect(l, t, w * f, h); c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(l, t, w * f, h * .2); c.restore();
  const X = l + w * .19; c.lineJoin = "round"; c.strokeStyle = "#0b1a08"; c.lineWidth = h * .14; bolt(c, X, y, h * .56, "#0b1a08"); c.stroke(); bolt(c, X, y, h * .56, "#fff");
  const cx = l + w * .62; if (n >= 900) { infinity(c, l + w * .655, y, w * .235, h * .42, "#0b1a08", h * .3); infinity(c, l + w * .655, y, w * .235, h * .42, "#fff", h * .13); return; }
  c.save(); c.translate(n > 9 ? l + w * .665 : cx, y); c.scale(.01, .01); c.font = `700 ${h * (n > 9 ? 74 : 88)}px "Space Grotesk", system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = h * (n > 9 ? 22 : 26); c.strokeText(n, 0, h * 5); c.fillStyle = "#fff"; c.fillText(n, 0, h * 5); c.restore();
}
const infinity = (c, x, y, rx, ry, f, w) => { c.strokeStyle = f; c.lineWidth = w; c.lineJoin = "round"; c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, q = 1 + Math.sin(a) ** 2; c.lineTo(x + rx * Math.cos(a) / q, y + ry * Math.sin(a) * Math.cos(a) / q * 1.6); } c.closePath(); c.stroke(); };
const bolt = (c, x, y, h, f) => P(c, [[x + h * .1, y - h / 2], [x - h * .26, y + h * .08], [x - h * .02, y + h * .08], [x - h * .1, y + h / 2], [x + h * .26, y - h * .1], [x + h * .02, y - h * .1]], f);
// The clock every lab level has on a wall: over the longest stretch of the highest wall you can see
const clocks = new WeakMap();
export function clockOf(L) {
  if (clocks.has(L)) return clocks.get(L);
  let best = null;
  for (let y = 0; y < L.h - 1; y++) for (let x = 0; x < L.w; x++) {
    let n = 0; while (x + n < L.w && L.tiles[y * L.w + x + n] === "wall" && !wallAt(L, x + n, y + 1)) n++;
    if (n && (!best || Math.min(n, 3) > Math.min(best.n, 3) || (y === best.y && n > best.n))) best = { x, y, n }; if (n) x += n;
  }
  // near the middle of that stretch, but not over a socket, whose charge shows above whoever stands on it
  if (best) {
    const w = Math.min(1.7, best.n - .1), n = Math.ceil(w), mid = best.x + (best.n - n) / 2, busy = (i) => ({ socket: 3, lock: 2, floor: 0 })[L.tiles[(best.y + 1) * L.w + i]] ?? .5;
    let at = null; for (let x = best.x; x <= best.x + best.n - n; x++) { let cost = Math.abs(x - mid) * .4; for (let i = x; i < x + n; i++) cost += busy(i); if (!at || cost < at.cost) at = { x, cost }; }
    best = { x: at.x + n / 2, top: best.y, y: best.y + (new URLSearchParams(location.search).get("stand") === "low" ? .43 : .25), w, tiles: Array.from({ length: n }, (_, i) => best.y * L.w + at.x + i) };
  }
  clocks.set(L, best); return best;
}
export function wallClock(ctx, L, s, t, back) {
  const q = clockOf(L); if (!q) return;
  unit(ctx, 0, 0, s, (c) => {
    if (flat) return flat.clock(c, q, String(t), back);
    const h = .54, small = q.w < 1.2; R(c, q.x - q.w / 2, q.y - h / 2 + .04, q.w, h, .09, "rgba(20,30,46,.35)"); R(c, q.x - q.w / 2, q.y - h / 2, q.w, h, .09, LAB.bezel); R(c, q.x - q.w / 2 + .05, q.y - h / 2 + .05, q.w - .1, h - .1, .055, "#0e1624");
    if (back) { c.fillStyle = "rgba(160,110,255,.35)"; c.beginPath(); c.roundRect(q.x - q.w / 2 + .05, q.y - h / 2 + .05, q.w - .1, h - .1, .055); c.fill(); }
    const lit = back ? "#e2ccff" : "#8df3ff", str = NEW ? String(t % 100).padStart(2) : String(t); if (small) { digits(c, str, q.x, q.y, .27, lit, "#1b2f44"); return; }
    // the "t=" in plain type, the number in lit bars
    const h2 = .3, wide = str.length * h2 * .52 + (str.length - 1) * h2 * .27, all = .47 + wide; T(c, "t=", q.x - all / 2, q.y - .005, .4, lit, "left"); digits(c, str, q.x + all / 2 - wide / 2 + .02, q.y, h2, lit, "#1b2f44");
  });
}
// a portal: a dark hole with a burning purple edge, the same whether or not someone's in it
const PR = new URLSearchParams(location.search).get("tiles") === "frame" ? .425 : .385;
const portalHole = (c) => {
  const g = c.createRadialGradient(.5, .5, PR, .5, .5, .5); g.addColorStop(0, "rgba(124,58,237,.55)"); g.addColorStop(1, "rgba(124,58,237,0)");
  O(c, .5, .5, .5, .5, g); O(c, .5, .5, PR, PR, "#1e1145");
};
const portalEdge = (c, t) => {
  if (NEW) t *= .4; // a slow waver, no pulse
  // tongues that lick around the rim, each layer going its own way
  const lick = (r, amp, w, col, k, sp) => { c.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2, q = r + amp * (Math.sin(a * k + t * sp) * .6 + Math.sin(a * (k + 4) - t * sp * 1.4) * .4); c.lineTo(.5 + Math.cos(a) * q, .5 + Math.sin(a) * q); } c.closePath(); c.strokeStyle = col; c.lineWidth = w; c.lineJoin = "round"; c.stroke(); };
  lick(PR + .012, .022, .085, "#6d28d9", 5, 2.6); lick(PR + .004, .017, .05, "#a855f7", 7, -3.2); lick(PR - .004, .01, .02, "#f0dcff", 6, 3.8);
};
// ---- ?tiles=frame: everything set in the floor is a frame round its square ----
// How the square is doing is on the rim. What it holds, or the shape it wants, is big in the middle while it's free, and
// slides down into the bottom left corner to make room for whoever drives on (cables join at the middle of a side).
export const FRAMES = new URLSearchParams(location.search).get("tiles") === "frame";
export const FLAT = new URLSearchParams(location.search).get("tiles") === "flat" && new URLSearchParams(location.search).get("look") !== "garden" && new URLSearchParams(location.search).get("look") !== "house";
// ?tiles=new: the lab as it is, with a front-on robot in the middle of its square and a new lock and socket
export const NEW = new URLSearchParams(location.search).get("tiles") === "new";
const E = .035, BAND = .115; // how far in the rim starts, and how thick it is
const rimPath = (c, d, cut = 0) => { // clockwise from the middle of the top. cut: corners cut off straight, else rounded
  const a = E + d, b = 1 - a, q = cut ? Math.max(.02, cut - d * .59) : Math.max(.03, .2 - d); c.beginPath(); c.moveTo(.5, a);
  const corner = (x, y, x2, y2, X, Y) => (cut ? (c.lineTo(x, y), c.lineTo(x2, y2)) : (c.lineTo(x, y), c.quadraticCurveTo(X, Y, x2, y2)));
  corner(b - q, a, b, a + q, b, a); corner(b, b - q, b - q, b, b, b); corner(a + q, b, a, b - q, a, b); corner(a, a + q, a + q, a, a, a); c.closePath();
};
const rimLine = (c, d, w, f, cut) => { rimPath(c, d, cut); c.lineWidth = w; c.strokeStyle = f; c.lineJoin = "round"; c.stroke(); };
const halo = (c, f, k, cut) => { if (k <= 0) return; c.save(); c.globalAlpha *= k; c.shadowColor = f; c.shadowBlur = Math.hypot(c.getTransform().a, c.getTransform().b) * .24; for (let n = 0; n < 2; n++) rimLine(c, .06, .08, f, cut); c.restore(); };
const slot = (c, fn) => fn(c);
const mixed = (k) => k * k * (3 - 2 * k);
function frameTile(c, type, o, S, t) {
  const st = o.stood || 0, q0 = st * st * (3 - 2 * st), go = (a, b) => a + (b - a) * q0, tint = DARK ? S.off : S.pale, bed = DARK ? "#161e2a" : "#dde4ec", steel = LAB.rim, hollow = "#0e1624", mid = BAND / 2, off = DARK ? S.cable : S.main, breathe = NEW ? .9 : .85 + Math.sin(t * 3) * .15; // steady: nothing pulses while it sits there
  // the sunken floor inside the rim
  const inside = (f, cut) => { rimPath(c, .02, cut); c.fillStyle = f; c.fill(); };
  // the rim leans in and brightens round whoever's there
  const hug = (f, cut) => { if (st > 0) { c.save(); c.globalAlpha *= st; rimLine(c, BAND + .012, .03, f, cut); c.restore(); } };
  if (type === "plate") {
    // the same floor button, as wide as the square, so its ring shows round whoever's on it
    const k = o.press ?? (o.on ? 1 : 0), y = .475 + k * .05; if (k > 0) { c.save(); c.globalAlpha *= k; c.shadowColor = S.on; c.shadowBlur = Math.hypot(c.getTransform().a, c.getTransform().b) * .24; O(c, .5, .51, .44, .42, S.main); O(c, .5, .51, .44, .42, S.main); c.restore(); }
    O(c, .5, .54, .465, .435, LAB.base); O(c, .5, .505, .465, .435, steel); O(c, .5, .52, .4, .37, S.dark); O(c, .5, y, .4 - k * .015, .37 - k * .015, k > .5 ? S.on : S.main); O(c, .5, y + .004, .31, .28, k > .5 ? S.main : S.mid); return true;
  }
  if (NEW && type === "socket") {
    // the rim is a gauge that runs down with the battery. The battery itself makes way for whoever drives on
    const on = !!o.power, f = !on ? 0 : o.power >= 900 ? 1 : Math.max(0, Math.min(1, (o.level ?? o.power) / (o.max || 1))); halo(c, S.on, on ? .8 * breathe : 0); inside(tint);
    rimLine(c, mid, BAND, S.dark); rimLine(c, mid, BAND - .035, on ? S.off : S.dim);
    if (f) { c.save(); const q = 1 - E - mid, side = q * 2 - 1, len = side * 4 - .1; c.setLineDash([len * f, 9]); rimLine(c, mid, BAND - .035, S.on); c.restore(); }
    if (on) hug(S.on);
    if (q0 < 1) {
      c.save(); c.globalAlpha *= 1 - q0; c.translate(.485, .5); c.scale(1.35 - q0 * .3, 1.35 - q0 * .3);
      if (on) labBattery(c, -.015, 0, .4, o.power, o.max, o.level); else { R(c, -.235, -.128, .44, .256, .065, S.dark); R(c, .19, -.06, .06, .12, .02, S.dark); R(c, -.215, -.108, .4, .216, .05, hollow); R(c, .18, -.042, .05, .084, .015, hollow); bolt(c, -.015, 0, .17, S.mid); }
      c.restore();
    }
    return true;
  }
  if (NEW && type === "lock") {
    // eight-sided and steel. The key goes straight in, so you see it end on, and it turns the middle of the lock with it
    const k = o.litK ?? (o.inside || o.on ? 1 : 0), turn = o.turn ?? (o.inside ? 1 : 0), C8 = .25; halo(c, S.on, .8 * breathe * k, C8); inside(tint, C8);
    rimLine(c, mid, BAND + .02, !DARK && k > .5 ? S.dark : LAB.base, C8); rimLine(c, mid, BAND - .015, steel, C8); rimLine(c, mid + .008, .062, S.dim, C8);
    if (k > 0) { c.save(); c.globalAlpha *= k; if (!DARK) rimLine(c, mid, BAND - .015, S.main, C8); rimLine(c, mid + .008, .062, S.on, C8); c.restore(); }
    if (st > 0 && k > 0) { c.save(); c.globalAlpha *= k; hug(S.on, C8); c.restore(); }
    O(c, .5, .5, .25, .25, LAB.base); O(c, .5, .5, .23, .23, S.dim); if (k > 0) { c.save(); c.globalAlpha *= k; O(c, .5, .5, .23, .23, S.on); c.restore(); }
    c.save(); c.translate(.5, .5); c.rotate(mixed(turn) * Math.PI / 2); if (o.inside) c.scale(1.12, 1.12);
    const face = o.inside ? "#a9b7cb" : DARK ? "#77869e" : "#8593a8"; O(c, 0, 0, .178, .178, LAB.base); O(c, 0, 0, .162, .162, face);
    if (!o.inside) { O(c, 0, -.045, .054, .054, hollow); P(c, [[-.025, -.03], [.025, -.03], [.046, .1], [-.046, .1]], hollow); }
    else { R(c, -.03, -.13, .06, .26, .02, hollow); R(c, -.062, -.15, .124, .3, .055, "#7a5210"); R(c, -.04, -.128, .08, .256, .036, "#ffcf4d"); R(c, -.04, -.128, .032, .256, .016, "#ffe69a"); O(c, 0, 0, .058, .058, "#7a5210"); O(c, 0, 0, .036, .036, "#ffcf4d"); }
    c.restore(); return true;
  }
  if (type === "socket") {
    // the rim is a gauge that runs down with the battery, which is docked in the corner
    const on = !!o.power, f = !on ? 0 : o.power >= 900 ? 1 : Math.max(0, Math.min(1, (o.level ?? o.power) / (o.max || 1))); halo(c, S.on, on ? .8 * breathe : 0); inside(tint);
    rimLine(c, mid, BAND, S.dark); rimLine(c, mid, BAND - .035, on ? S.off : off);
    if (f) { c.save(); const q = 1 - E - mid, side = q * 2 - 1, len = side * 4 - .1; c.setLineDash([len * f, 9]); rimLine(c, mid, BAND - .035, S.on); c.restore(); }
    hug(S.on);
    slot(c, (c) => {
    c.save(); c.translate(go(.485, NEW ? .185 : .215), go(.5, NEW ? .9 : .855)); c.scale(go(1.35, 1), go(1.35, 1));
    if (q0 > 0) { c.save(); c.globalAlpha *= q0; R(c, -.265, -.16, .535, .32, .09, S.dark); R(c, -.245, -.14, .495, .28, .075, on ? S.main : off); c.restore(); }
    if (on) labBattery(c, -.015, 0, .4, o.power, o.max, o.level); else { R(c, -.235, -.128, .44, .256, .065, S.dark); R(c, .19, -.06, .06, .12, .02, S.dark); R(c, -.215, -.108, .4, .216, .05, hollow); R(c, .18, -.042, .05, .084, .015, hollow); bolt(c, -.015, 0, .17, DARK ? S.on : S.mid); }
    c.restore(); }); return true;
  }
  if (type === "lock") {
    // eight-sided and steel, like a vault: the bolts across its corners draw back when the key's in
    const key_ = !!o.inside, lit = key_ || !!o.on, C8 = .25; halo(c, S.on, lit ? .8 * breathe : 0, C8); inside(tint, C8);
    rimLine(c, mid, BAND + .02, !DARK && lit ? S.dark : LAB.base, C8); rimLine(c, mid, BAND - .015, !DARK && lit ? S.main : steel, C8); rimLine(c, mid + .008, .062, lit ? S.on : off, C8); hug(S.on, C8);
    for (const a of [-3, -1, 1]) { c.save(); c.translate(.5, .5); c.rotate(a * Math.PI / 4); const x = lit ? .485 : .4; R(c, x, -.095, .15, .19, .035, LAB.base); R(c, x + .02, -.075, .11, .15, .025, lit ? S.main : "#a3b3c9"); c.restore(); }
    slot(c, (c) => {
    c.save(); c.translate(go(.5, NEW ? .165 : .19), go(.5, NEW ? .885 : .845)); c.scale(go(1.25, 1), go(1.25, 1));
    if (key_) { if (q0 > 0) { c.save(); c.globalAlpha *= q0; R(c, -.24, -.15, .54, .3, .1, LAB.base); R(c, -.22, -.13, .5, .26, .085, S.main); c.restore(); } c.translate(go(0, .03), .015); c.scale(1, -1); key(c, 0, 0, .54, -Math.PI / 2); }
    else { O(c, 0, 0, .195, .195, LAB.base); O(c, 0, 0, .175, .175, off); O(c, 0, 0, .13, .13, DARK ? "#9aa9c0" : "#8593a8"); O(c, 0, -.035, .046, .046, hollow); P(c, [[-.021, -.02], [.021, -.02], [.04, .08], [-.04, .08]], hollow); }
    c.restore(); }); return true;
  }
  if (type === "portal") {
    portalHole(c); if (o.tlabel && !o.sealed) T(c, o.tlabel, .5, .515, .27, "#efe6ff"); if (st > 0) { c.save(); c.globalAlpha *= st; ring(c, .5, .5, PR - .045, PR - .045, .025, "#c9a2ff"); c.restore(); } portalEdge(c, t); return true;
  }
  if (type === "goal") {
    // a bright pad with its sign along the front
    inside(DARK ? "#fff3cf" : "#ffe9a8"); const g = c.createRadialGradient(.5, .45, .05, .5, .45, .5); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(.1, .1, .8, .7);
    halo(c, "#ffe9a8", .5 * breathe); rimLine(c, mid, BAND, LAB.goalFrame); rimLine(c, BAND, .025, "#ffd56b"); R(c, .035, .755, .93, .21, .07, LAB.goalFrame); T(c, "EXIT", .5, .87, .2, "#fff"); return true;
  }
  if (type === "belt") {
    // the arrows run along both rails, and the bed between them is only slats
    const run = !(o.col >= 0) || o.open, ph = run && !o.icon ? (t * 1.2 % 1) * .25 : 0;
    c.save(); c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]); c.fillStyle = LAB.beltBed; c.fillRect(-.5, -.48, 1.003, .96); c.beginPath(); c.rect(-.5, -.5, 1.003, 1); c.clip();
    c.fillStyle = DARK ? "#1d2737" : "#4a566c"; for (let i = -3; i < 4; i++) c.fillRect(i * .25 + ph - .015, -.27, .03, .54);
    for (const s of [-1, 1]) { c.fillStyle = o.col >= 0 ? (run ? S.main : S.dark) : LAB.beltSide; c.fillRect(-.5, s * .375 - .115, 1.003, .23); for (let i = -3; i < 4; i++) { const x = i * .25 + ph; line(c, [[x - .035, s * .375 - .065], [x + .035, s * .375], [x - .035, s * .375 + .065]], .045, o.col >= 0 ? (run ? S.on : S.mid) : DARK ? "#b4c1d2" : "#fff"); } }
    c.restore(); return true;
  }
  if (type === "start") { for (const a of [0, 1, 2, 3]) { c.save(); c.translate(.5, .5); c.rotate(a * Math.PI / 2); line(c, [[-.4, -.24], [-.4, -.4], [-.24, -.4]], .035, LAB.start); c.restore(); } return true; }
  if (type === "crate") { c.translate(.5, .5); c.scale(.8, .8); c.translate(-.5, -.52); } // smaller, so the rim under it shows
  return false;
}
const lab = {
  name: "Test Lab", light: !DARK, ink: LAB.ink, muted: LAB.muted, page: LAB.page, accent: LAB.accent, scrim: LAB.scrim,
  font: "Outfit", cp: LAB.cp, goal: LAB.goal, danger: LAB.danger, ringOff: .8,
  sets: [
    { main: "#0d9488", mid: "#14a89b", dark: "#0b5f59", off: "#123a3c", cable: DARK ? "#0f7d74" : undefined, pale: "#d3fbf5", on: "#5eead4" },
    { main: "#2f55e6", mid: "#4168f5", dark: "#1c3497", off: "#1c2a5c", cable: DARK ? "#3350cf" : undefined, pale: "#dde5ff", on: "#9db5ff" },
    { main: "#3f8f1f", mid: "#55a832", dark: "#28610f", off: "#21401a", cable: DARK ? "#3c8420" : undefined, pale: "#e4f8d8", on: "#a6ec7f" },
  ],
  wireOff: 1, green: "#86d95f", meter: labBattery,
  world: {
    top: LAB.page, shade: "rgba(45,62,88,.17)",
    floor(c, x, y) { c.fillStyle = (x + y) % 2 ? LAB.floor : LAB.floorAlt; c.fillRect(0, 0, 1.003, 1.003); c.fillStyle = LAB.grid; c.fillRect(0, .985, 1, .015); c.fillRect(.985, 0, .015, 1); },
    room: labRoom,
  },
  dress: {
    light: 60, ink: "#0d1020", you: "#111827", shadow: LAB.shadow, green: "#86d95f",
    body(c, D, col, b) { c.fillStyle = "#fff"; if (D[1] >= 0) P(c, [[.4, .42], [.6, .42], [.5, .56]], "#fff"); },
    // a hard hat in your color
    head(c, D, col, b, out) {
      if (out) { c.lineWidth = out; c.beginPath(); c.ellipse(.5, .31, .2, .21, 0, 0, 7); c.stroke(); c.lineWidth = out * .8; c.beginPath(); c.roundRect(.25 + D[0] * .03, .235, .5, .065, .032); c.stroke(); return; }
      O(c, .5, .33, .185, .18, D[1] < 0 ? "#5b3a26" : SKIN); eyes(c, D, .35);
      c.fillStyle = col(b); c.beginPath(); c.ellipse(.5, .27, .2, .19, 0, Math.PI, 0); c.fill();
      R(c, .455, .075, .09, .19, .04, col(b + 14)); R(c, .25 + D[0] * .03, .235, .5, .065, .032, col(b - 12));
    },
  },
  tile(c, type, o) {
    const S = lab.sets[Math.max(0, o.col ?? 0)], t = o.now;
    if (flat && flat.tile(c, type, o, S, t)) return;
    if ((FRAMES || NEW && (type === "socket" || type === "lock")) && frameTile(c, type, o, S, t)) return;
    if (type === "portal") {
      portalHole(c); if (o.tlabel && !o.sealed) T(c, o.tlabel, .5, .515, .27, "#efe6ff"); portalEdge(c, t); return;
    }
    if (type === "goal") {
      // the way out: a doorway full of daylight, under an exit sign
      R(c, .04, .03, .92, .94, .06, LAB.goalFrame); P(c, [[.16, .97], [.16, .34], [.84, .34], [.84, .97]], "#ffe9a8"); P(c, [[.27, .97], [.27, .43], [.73, .43], [.73, .97]], "#fff8dc"); P(c, [[.36, .97], [.36, .52], [.64, .52], [.64, .97]], "#fff");
      T(c, "EXIT", .5, .19, .235, "#fff"); return;
    }
    if (type === "goalsign") { R(c, .04, .03, .92, .29, .06, LAB.goalFrame); T(c, "EXIT", .5, .19, .235, "#fff"); return; } // over the head of whoever is in the doorway
    if (type === "plate") {
      // a big floor button
      if (STAND.track < .6 && SIT !== "top") c.translate(0, .04);
      const lit = NEW ? o.press ?? (o.on ? 1 : 0) : 0; // pressed, its gray ring lights up in its color, so it shows round whoever is on it
      if (lit > 0) { c.save(); c.globalAlpha *= lit * .88; c.shadowColor = S.on; c.shadowBlur = Math.hypot(c.getTransform().a, c.getTransform().b) * .22; for (let n = 0; n < 2; n++) O(c, .5, .53, .43, .39, S.main); c.restore(); }
      O(c, .5, .56, .43, .39, LAB.base); O(c, .5, .52, .43, .39, LAB.rim);
      if (lit > 0) { c.save(); c.globalAlpha *= lit; ring(c, .5, .52, .385, .345, .085, S.on); c.restore(); }
      { const k = o.press ?? (o.on ? 1 : 0), y = .44 + k * .09; O(c, .5, .53, .34, .3, NEW && DARK ? blend(S.dark, S.off, .6 * (1 - k)) : S.dark); O(c, .5, y, .34 - k * .02, .3 - k * .03, NEW ? blend(DARK ? S.dark : S.main, S.main, k) : k > .5 ? S.main : S.mid); O(c, .5, y - .025 * (1 - k), .24 + k * .05, .19 + k * .05, NEW ? blend(DARK ? S.main : S.mid, S.on, k) : S.on); } return;
    }
    if (type === "door") {
      // a shutter that rolls up into the box above it: `up` is 0 shut, 1 open
      const up = o.lift ?? (o.open ? 1 : 0), b = .97 - .81 * up;
      c.fillStyle = LAB.bay; c.fillRect(0, 0, 1.003, 1); c.fillStyle = LAB.bayIn; c.fillRect(.08, .1, .84, .9);
      c.fillStyle = "rgba(35,50,72,.2)"; c.fillRect(.08, b, .84, Math.min(.12, 1 - b));
      for (const x of [0, .92]) { c.fillStyle = "#5d6c81"; c.fillRect(x, 0, .083, 1); c.fillStyle = "#8a99ad"; c.fillRect(x + .025, 0, .03, 1); }
      c.save(); c.beginPath(); c.rect(.08, .04, .84, b - .04); c.clip(); c.fillStyle = S.mid; c.fillRect(.08, 0, .84, 1);
      for (let y = b - .16; y > -.1; y -= .13) { c.fillStyle = S.dark; c.fillRect(.08, y, .84, .028); c.fillStyle = S.on; c.globalAlpha *= .55; c.fillRect(.08, y + .028, .84, .02); c.globalAlpha /= .55; }
      c.fillStyle = S.dark; c.fillRect(.08, b - .1, .84, .1); R(c, .4, b - .07, .2, .04, .02, S.pale); c.restore();
      lab.tile(c, "doortop", o); return;
    }
    if (type === "doortop") {
      R(c, -.02, -.02, 1.04, .2, .045, S.dark); R(c, 0, -.005, 1, .09, .035, S.main); for (const x of [.1, .9]) O(c, x, .13, .025, .025, o.open ? "#b8ff9c" : S.mid); return;
    }
    if (type === "socket") {
      // a plate set flat in the floor with a battery-shaped hollow; with a battery in, the plate lights up
      const on = !!o.power;
      if (on) { const k = .55 + Math.sin(t * 3) * .12, g = c.createRadialGradient(.5, .5, .38, .5, .5, .66); g.addColorStop(0, S.on); g.addColorStop(1, S.on + "00"); c.save(); c.globalAlpha *= k; c.fillStyle = g; c.fillRect(-.16, -.16, 1.32, 1.32); c.restore(); }
      R(c, .07, .07, .86, .86, .13, DARK && !on ? S.cable : S.main); R(c, .115, .115, .77, .77, .095, on ? S.on : DARK ? S.off : S.pale);
      for (const [x, y] of [[.19, .19], [.81, .19], [.19, .81], [.81, .81]]) O(c, x, y, .028, .028, S.main);
      if (on) { labBattery(c, .465, .5, .56, o.power, o.max, o.level); return; }
      const l = .185, w = .56, h = .3024, y = .5 - h / 2; R(c, l - .02, y - .02, w + .04, h + .04, .075, S.dark); R(c, l + w, .5 - .07, .07, .14, .02, S.dark); R(c, l, y, w, h, .06, "#0e1624");
      c.fillStyle = PIN; c.fillRect(l + .02, .5 - .08, .035, .16); c.fillRect(l + w - .055, .5 - .055, .035, .11); bolt(c, l + w / 2, .5, .24, S.mid); return;
    }
    if (type === "lock" && LOCK !== "old") {
      const key_ = !!o.inside, lit = !!o.on || key_, dim = DARK ? S.off : S.pale, rim = DARK && !lit ? S.cable : S.main, hollow = "#0e1624";
      const glow = (r) => { if (!lit) return; const k = (o.on ? .55 : .3) + Math.sin(t * 3) * .08, g = c.createRadialGradient(.5, .5, .36, .5, .5, r); g.addColorStop(0, S.on); g.addColorStop(1, S.on + "00"); c.save(); c.globalAlpha *= k; c.fillStyle = g; c.fillRect(-.16, -.16, 1.32, 1.32); c.restore(); };
      if (LOCK === "tray") {
        // the battery socket's sister: a flat plate with a key-shaped hollow the key lies down in
        glow(.66); R(c, .07, .07, .86, .86, .13, rim); R(c, .115, .115, .77, .77, .095, lit ? S.on : dim);
        for (const [x, y] of [[.19, .19], [.81, .19], [.19, .81], [.81, .81]]) O(c, x, y, .028, .028, rim);
        c.save(); c.translate(.5, .485); c.scale(1, -1); // lying on its side, teeth down, like the battery
        if (key_) { key(c, -.03, 0, .7, -Math.PI / 2); c.restore(); return; }
        keyShape(c, -.03, 0, .7, -Math.PI / 2, DARK ? S.cable : S.dark, hollow); O(c, -.184, 0, .036, .036, S.mid); c.restore();
        c.fillStyle = PIN; c.fillRect(.68, .46, .028, .05); return;
      }
      if (LOCK === "barrel") {
        // the face of a lock barrel let into the floor: turn the key and the ring around it lights
        glow(.62); O(c, .5, .5, .43, .43, LAB.base); O(c, .5, .5, .41, .41, LAB.rim); O(c, .5, .5, .35, .35, S.dark); O(c, .5, .5, .322, .322, lit ? S.on : rim); O(c, .5, .5, .24, .24, S.dark); O(c, .5, .5, .215, .215, DARK ? "#8494ad" : "#8593a8"); O(c, .5, .485, .19, .19, DARK ? "#9aa9c0" : "#a3b0c3");
        for (const a of [0, 1, 2, 3]) { const q = Math.PI / 4 + a * Math.PI / 2; O(c, .5 + Math.cos(q) * .378, .5 + Math.sin(q) * .378, .018, .018, LAB.base); }
        c.save(); c.translate(.5, .5); if (key_) R(c, -.07, .06, .14, .09, .03, hollow); else { O(c, 0, -.055, .062, .062, hollow); } if (!key_) P(c, [[-.028, -.03], [.028, -.03], [.05, .12], [-.05, .12]], hollow); c.restore();
        if (key_) { c.globalAlpha *= 1 - (o.stood || 0); R(c, .438, .26, .124, .35, .03, "#7a5210"); ring(c, .5, .15, .15, .15, .15, "#7a5210"); R(c, .462, .26, .076, .335, .02, "#ffcf4d"); ring(c, .5, .15, .15, .15, .085, "#ffcf4d"); } return;
      }
      // a round hatch bolted shut on four sides; the key draws the bolts back
      glow(.66); R(c, .07, .07, .86, .86, .2, LAB.base); R(c, .085, .085, .83, .83, .185, LAB.rim); O(c, .5, .5, .375, .375, hollow);
      for (const a of [0, 1, 2, 3]) { c.save(); c.translate(.5, .5); c.rotate(a * Math.PI / 2); R(c, lit ? .2 : .27, -.06, .15, .12, .025, lit ? S.main : DARK ? "#a3b3c9" : "#4b5a72"); c.restore(); }
      O(c, .5, .5, .285, .285, S.dark); O(c, .5, .5, .26, .26, lit ? S.on : DARK ? S.cable : S.mid);
      if (key_) key(c, .5, .46, .56, 0); else { O(c, .5, .44, .078, .078, hollow); P(c, [[.47, .46], [.53, .46], [.56, .64], [.44, .64]], hollow); } return;
    }
    if (type === "lock") {
      R(c, .07, .13, .86, .84, .1, LAB.base); R(c, .07, .05, .86, .82, .1, LAB.rim); R(c, .14, .12, .72, .68, .07, S.mid);
      O(c, .5, .46, .26, .25, S.dark); if (o.inside) key(c, .5, .43, .62, 0); else hole(c, .5, .44, .42, "#f3f5f8"); return;
    }
    if (type === "crate") {
      // a plastic storage tote
      R(c, .1, .16, .82, .8, .07, LAB.shadow); R(c, .08, .06, .84, .86, .08, "#c4601a"); R(c, .08, .06, .84, .56, .08, "#ffa54a"); R(c, .16, .13, .68, .42, .05, "#f0872a");
      R(c, .37, .7, .26, .1, .05, "#7c380a"); for (const x of [.17, .77]) R(c, x, .66, .06, .22, .02, "#a94e12"); return;
    }
    if (NEW && type === "belt" && o.col >= 0) {
      // powered: dim and still while it's off, bright with a small bloom while it runs
      const run = !!o.open, k = o.runK ?? (run ? 1 : 0), ph = (o.roll ?? 0) * .333; c.save(); c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]);
      const rails = (w, f, a) => { c.save(); c.globalAlpha *= a; c.fillStyle = f; for (const s of [-1, 1]) c.fillRect(-.5, s * .405 - w / 2, 1.003, w); c.restore(); };
      if (k > 0) rails(.2, S.on, .22 * k); rails(.09, blend(DARK ? S.off : S.dark, S.main, k), 1); c.fillStyle = LAB.beltBed; c.fillRect(-.5, -.36, 1.003, .72);
      c.beginPath(); c.rect(-.5, -.36, 1.003, .72); c.clip();
      for (let i = -2; i < 3; i++) { const x = i * .333 + ph, pts = [[x - .07, -.2], [x + .07, 0], [x - .07, .2]]; if (k > 0) for (const [w, a] of [[.24, .16], [.15, .3]]) { c.save(); c.globalAlpha *= a * k; line(c, pts, w, S.on); c.restore(); } line(c, pts, .075, blend(DARK ? blend(S.dark, S.off, .45) : S.dark, S.on, k)); }
      c.restore(); return;
    }
    if (type === "belt") {
      const run = !(o.col >= 0) || o.open, ph = run && !o.icon ? (t * 1.2 % 1) * .333 : 0;
      c.save(); c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]); c.fillStyle = o.col >= 0 ? S.main : LAB.beltSide; c.fillRect(-.5, -.45, 1.003, .9); c.fillStyle = LAB.beltBed; c.fillRect(-.5, -.36, 1.003, .72);
      c.beginPath(); c.rect(-.5, -.36, 1.003, .72); c.clip(); for (let i = -2; i < 3; i++) { const x = i * .333 + ph; line(c, [[x - .07, -.2], [x + .07, 0], [x - .07, .2]], .075, o.col >= 0 ? (run ? S.on : S.mid) : "#c5cfdb"); } c.restore(); return;
    }
    if (type === "battery") { const y = .5 + (o.bare ? 0 : Math.sin(t * 2.2) * .02); if (!o.bare) O(c, .5, .78, .32, .06, LAB.shadow); labBattery(c, .485, y, .7, o.power, o.max || o.power); return; }
    if (type === "key") { if (!o.bare) O(c, .5, .86, .2, .05, LAB.shadow); key(c, .5, o.bare ? .5 : .47, 1); return; }
    if (type === "cell") { R(c, .08, .24, .84, .58, .1, "#1d2736"); R(c, .11, .27, .78, .52, .08, o.power ? S.main : "#46566c"); labBattery(c, .485, .53, .6, o.power, o.max, o.level); return; }
    if (type === "start") { c.setLineDash([.07, .06]); ring(c, .5, .5, .34, .32, .03, LAB.start); c.setLineDash([]); }
  },
};

// ================= 2. the night garden =================
const leaf = (c, x, y, r, f) => O(c, x, y, r, r * .92, f);
const garden = {
  name: "Night Garden", ink: "#f1f5ea", muted: "#b3c4b8", page: "#10302a", accent: "#d9b8ff", scrim: "#0c201b",
  font: "Fredoka", cp: "#c79bff", goal: "#ffb65c", danger: "#ff6b78",
  sets: [
    { main: "#3fd0c0", mid: "#23a497", dark: "#0f5a55", pale: "#cdfaf3", on: "#7ff0e2" },
    { main: "#7c98ff", mid: "#5371e8", dark: "#263a8f", pale: "#dfe6ff", on: "#a9bcff" },
    { main: "#e2f36b", mid: "#a9bb2f", dark: "#55600f", pale: "#f8ffc9", on: "#eeff8a" },
  ],
  green: "#e2f36b",
  world: {
    top: "#143a33", shade: "rgba(8,18,24,.34)",
    floor(c, x, y) {
      c.fillStyle = (x + y) % 2 ? "#91877f" : "#8a8179"; c.fillRect(0, 0, 1.003, 1.003);
      for (let k = 0; k < 7; k++) O(c, .08 + rnd(x, y, k) * .84, .08 + rnd(x, y, k + 9) * .84, .02 + rnd(x, y, k + 20) * .025, .018 + rnd(x, y, k + 20) * .018, k % 2 ? "#a89d93" : "#756c65");
    },
    // past the hedges: more garden, with trees and a few flowers
    beyond(c, L, b) {
      eachTile(L, b, (x, y) => {
        const inside = x > -2 && y > -2 && x < L.w + 1 && y < L.h + 1;
        if (!wallAt(L, x, y)) return;
        for (let k = 0; k < 3; k++) leaf(c, x + rnd(x, y, k), y + rnd(x, y, k + 5), .13 + rnd(x, y, k + 8) * .12, k % 2 ? "#194539" : "#12342d");
        if (inside || rnd(x, y, 40) > .13) return;
        const r = .62 + rnd(x, y, 41) * .35, X = x + .5, Y = y + .5;
        if ((b.keep || []).some((q) => X + r > q.x0 && X - r < q.x1 && Y + r > q.y0 && Y - r < q.y1)) return;
        leaf(c, X + .08, Y + .16, r * 1.04, "#0f2721"); leaf(c, X, Y, r, "#1c4c3f"); leaf(c, X - r * .2, Y - r * .22, r * .62, "#245d4c"); leaf(c, X - r * .32, Y - r * .36, r * .26, "#2d6e59");
      });
    },
    face(c, x, y) {
      c.fillStyle = "#12302a"; c.fillRect(0, 0, 1.003, FACE);
      for (let k = 0; k < 7; k++) leaf(c, .07 + k * .145, .1 + rnd(x, y, k) * .3, .085, k % 2 ? "#194036" : "#153730");
      c.fillStyle = "#0c211d"; c.fillRect(0, FACE - .06, 1.003, .06);
      if (rnd(x, y, 77) < .3) for (const k of [0, 1]) { const fx = .25 + k * .4, fy = .2 + rnd(x, y, k + 3) * .12; for (let a = 0; a < 5; a++) O(c, fx + Math.cos(a * 1.257) * .032, fy + Math.sin(a * 1.257) * .032, .024, .024, "#e9e4f7"); O(c, fx, fy, .017, .017, "#f4c15a"); }
    },
    // a clipped hedge: a bumpy lit rim
    edge(c, x, y, o) {
      const g = "#2f7058", n = 5;
      for (let i = 0; i < n; i++) { const k = (i + .5) / n;
        if (o.n) leaf(c, x + k, y + .06, .12, g); if (o.w) if (!o.s || k < 1 - FACE) leaf(c, x + .06, y + k, .12, g); if (o.e) if (!o.s || k < 1 - FACE) leaf(c, x + .94, y + k, .12, g);
        if (o.s) leaf(c, x + k, y + 1 - FACE - .04, .125, g); }
    },
  },
  dress: {
    light: 68, ink: "#101526", you: "#ffffff", shadow: "rgba(8,14,20,.4)", green: "#e2f36b",
    body(c, D, col, b) { if (D[1] >= 0) for (const y of [.55]) O(c, .5, y, .025, .025, col(b - 34)); },
    // a raincoat with the hood up
    head(c, D, col, b, out) {
      const hood = () => { c.beginPath(); c.moveTo(.5, .05); c.bezierCurveTo(.66, .1, .755, .22, .735, .36); c.bezierCurveTo(.71, .52, .29, .52, .265, .36); c.bezierCurveTo(.245, .22, .34, .1, .5, .05); c.closePath(); };
      if (out) { c.lineWidth = out; hood(); c.stroke(); return; }
      c.fillStyle = col(b + 5); hood(); c.fill();
      if (D[1] < 0) { line(c, [[.5, .09], [.5, .44]], .02, col(b - 16)); return; }
      O(c, .5 + D[0] * .05, .33, .165, .14, col(b - 38)); O(c, .5 + D[0] * .06, .34, .145, .12, SKIN); eyes(c, D, .335, "#1b1d2b", .07);
    },
  },
  tile(c, type, o) {
    const S = garden.sets[Math.max(0, o.col ?? 0)], t = o.now;
    if (type === "portal") {
      // a hole through to another time, inside a ring of mushrooms; filled in once it's used
      if (o.sealed) { O(c, .5, .5, .4, .36, "#6b635c"); O(c, .5, .5, .31, .27, "#7a716a"); }
      else {
        O(c, .5, .5, .4, .36, "#b98cff"); O(c, .5, .5, .355, .315, "#efe0ff"); O(c, .5, .5, .325, .285, "#140b33");
        c.save(); c.beginPath(); c.ellipse(.5, .5, .325, .285, 0, 0, 7); c.clip(); O(c, .5, .56, .27, .23, "#23135a"); O(c, .5, .61, .17, .14, "#3a2190");
        for (let i = 0; i < 3; i++) ring(c, .5, .53, .1 + i * .075, .085 + i * .062, .032, ["#e9d5ff", "#a97bff", "#7345d6"][i], t * (1.4 - i * .35) + i * 2, t * (1.4 - i * .35) + i * 2 + 3.4); c.restore();
      }
      for (let i = 0; i < 10; i++) { const a = i * .6283 + .31, x = .5 + Math.cos(a) * .445, y = .5 + Math.sin(a) * .405; R(c, x - .015, y, .03, .055, .01, o.sealed ? "#a59c92" : "#fbf3e6"); c.fillStyle = o.sealed ? "#7d746c" : "#f0a4c8"; c.beginPath(); c.ellipse(x, y + .01, .052, .05, 0, Math.PI, 0); c.fill(); }
      return;
    }
    if (type === "goal") {
      // home: a cottage with the light on
      O(c, .5, .92, .44, .07, "rgba(8,14,20,.4)"); R(c, .16, .42, .68, .5, .04, "#e9dcc4"); R(c, .66, .08, .11, .24, .02, "#8d6a5b");
      P(c, [[.5, .04], [.98, .47], [.02, .47]], "#b5533c"); P(c, [[.5, .04], [.98, .47], [.88, .47], [.5, .13], [.12, .47], [.02, .47]], "#d06a4c");
      c.fillStyle = "#6b3f24"; c.beginPath(); c.roundRect(.4, .56, .2, .36, [.1, .1, 0, 0]); c.fill(); O(c, .555, .76, .015, .015, "#ffd98a");
      for (const x of [.21, .65]) R(c, x, .58, .14, .15, .02, "#ffc65e"); return;
    }
    if (type === "plate") {
      // a stepping stone with a painted top
      const lift = o.on ? 0 : .07; O(c, .5, .58, .43, .37, "#3a3a3d"); O(c, .5, .54 - lift + .03, .42, .355, "#5c5d63"); O(c, .5, .54 - lift, .42, .355, "#b9bbb8");
      O(c, .5, .54 - lift, .325, .27, o.on ? S.on : S.mid); if (!o.on) O(c, .47, .5 - lift, .2, .13, S.main); if (o.on) ring(c, .5, .54, .37, .31, .035, S.pale); return;
    }
    if (type === "door") {
      // a painted garden gate, swung open against its post
      for (const x of [0, .87]) { R(c, x, 0, .13, .98, .03, "#4d3828"); R(c, x, 0, .13, .12, .03, "#7a5a40"); }
      if (o.open) { P(c, [[.13, .08], [.27, .2], [.27, 1], [.13, .9]], S.mid); P(c, [[.16, .24], [.24, .31], [.24, .4], [.16, .33]], S.dark); P(c, [[.16, .62], [.24, .69], [.24, .78], [.16, .71]], S.dark); return; }
      for (let i = 0; i < 4; i++) { const x = .14 + i * .183; c.fillStyle = S.dark; c.beginPath(); c.roundRect(x, .08, .175, .88, [.09, .09, .01, .01]); c.fill(); c.fillStyle = i % 2 ? S.mid : S.main; c.beginPath(); c.roundRect(x + .012, .06, .151, .85, [.08, .08, .01, .01]); c.fill(); }
      R(c, .13, .27, .74, .09, .02, S.dark); R(c, .13, .66, .74, .09, .02, S.dark); O(c, .76, .51, .04, .04, "#ffe2a0"); return;
    }
    if (type === "lock" || type === "socket") {
      // a stone plinth, painted on top
      R(c, .08, .16, .84, .8, .1, "#3a3a3d"); R(c, .08, .06, .84, .8, .12, "#b9bbb8"); R(c, .15, .12, .7, .66, .09, S.mid);
      if (type === "socket") { if (o.power) jar(c, .5, .45, .8, o.power, o.max, t); else { R(c, .3, .24, .4, .44, .09, "#122427"); R(c, .34, .17, .32, .07, .02, "#122427"); } return; }
      O(c, .5, .45, .25, .24, S.dark); if (o.inside) key(c, .5, .43, .62, 0); else hole(c, .5, .43, .42, S.pale); return;
    }
    if (type === "crate") {
      R(c, .1, .16, .82, .8, .06, "rgba(8,14,20,.4)"); R(c, .08, .08, .84, .84, .06, "#5f3d22"); for (const y of [.12, .39, .66]) R(c, .12, y, .76, .22, .025, "#c08a52");
      R(c, .12, .08, .12, .84, .03, "#8b5c33"); R(c, .76, .08, .12, .84, .03, "#8b5c33"); for (const x of [.18, .82]) for (const y of [.22, .5, .77]) O(c, x, y, .018, .018, "#3b2513"); return;
    }
    if (type === "belt") {
      // a stream: the water carries you
      const run = !(o.col >= 0) || o.open, ph = run && !o.icon ? (t * 1.1 % 1) * .5 : 0;
      c.save(); c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]); c.fillStyle = o.col >= 0 ? S.mid : "#5a5753"; c.fillRect(-.5, -.5, 1.003, 1); c.fillStyle = run ? "#1f5f8c" : "#33505f"; c.fillRect(-.5, -.4, 1.003, .8);
      c.beginPath(); c.rect(-.5, -.4, 1.003, .8); c.clip(); c.fillStyle = run ? "#2c79ab" : "#3d5c6b"; c.fillRect(-.5, -.26, 1.003, .5);
      for (let i = -2; i < 3; i++) for (const [y, d] of [[0, 0]]) { const x = i * .5 + ph + d; line(c, [[x - .1, y - .2], [x + .07, y], [x - .1, y + .2]], .065, run ? "#cdeeff" : "#7e98a4"); }
      c.restore(); return;
    }
    if (type === "battery") { O(c, .5, .84, .24, .055, "rgba(8,14,20,.4)"); jar(c, .5, .5, .95, o.power, o.max || o.power, t); return; }
    if (type === "key") { O(c, .5, .86, .2, .05, "rgba(8,14,20,.4)"); key(c, .5, .47, 1); return; }
    if (type === "cell") { R(c, .2, .1, .6, .82, .1, "#0c211d"); jar(c, .5, .53, .84, o.power, o.max, t); return; }
    if (type === "start") { c.setLineDash([.07, .06]); ring(c, .5, .5, .34, .32, .03, "#b8b4ae"); c.setLineDash([]); }
  },
};
// a jar of fireflies: how bright it is, and the turns of light left
function jar(c, x, y, u, n, max, t) {
  c.save(); c.translate(x, y); c.scale(u, u); const f = Math.max(0, Math.min(1, n / (max || 1))), top = .33 - .5 * f;
  const glass = () => { c.beginPath(); c.moveTo(-.17, -.36); c.lineTo(.17, -.36); c.bezierCurveTo(.17, -.26, .3, -.26, .3, -.12); c.lineTo(.3, .28); c.quadraticCurveTo(.3, .38, .2, .38); c.lineTo(-.2, .38); c.quadraticCurveTo(-.3, .38, -.3, .28); c.lineTo(-.3, -.12); c.bezierCurveTo(-.3, -.26, -.17, -.26, -.17, -.36); c.closePath(); };
  c.fillStyle = "#24403d"; glass(); c.fill();
  c.save(); glass(); c.clip(); c.fillStyle = "#e2f36b"; c.fillRect(-.3, top, .6, .7); O(c, -.12, top - .06, .025, .025, "#f4ffb0"); O(c, .13, top - .1, .02, .02, "#f4ffb0"); c.restore();
  T(c, String(n), 0, .1, .42, "#f8ffd0"); c.save(); c.beginPath(); c.rect(-.3, top, .6, .7); c.clip(); glass(); c.clip(); c.fillStyle = "#e2f36b"; c.fillRect(-.3, top, .6, .7); T(c, String(n), 0, .1, .42, "#1a210a"); c.restore();
  c.strokeStyle = "#eefaf4"; c.lineWidth = .05; c.lineJoin = "round"; glass(); c.stroke(); line(c, [[-.22, -.09], [-.22, .06]], .035, "rgba(255,255,255,.85)");
  R(c, -.21, -.47, .42, .13, .035, "#b0803f"); R(c, -.21, -.47, .42, .05, .025, "#d9a75c"); c.restore();
}
garden.meter = (c, x, y, w, n, max) => jar(c, x, y - .02, w * 1.15, n, max, 0);

// ================= 3. the clock house =================
const house = {
  name: "Clock House", ink: "#fbf1e2", muted: "#cbb5a4", page: "#2c1d26", accent: "#ffc489", scrim: "#261921",
  font: "Bricolage Grotesque", cp: "#cda4ff", goal: "#7fd08a", danger: "#ff6f6f",
  sets: [
    { main: "#2fbcae", mid: "#1f978c", dark: "#0c504b", pale: "#cdf8f1", on: "#74ecdd" },
    { main: "#5e80f5", mid: "#4664dd", dark: "#213285", pale: "#dee6ff", on: "#a5b9ff" },
    { main: "#8bcb52", mid: "#64a332", dark: "#2f5a11", pale: "#e8f9d6", on: "#bdf18a" },
  ],
  green: "#9be36b",
  world: {
    top: "#2c1d26", shade: "rgba(40,16,12,.3)",
    // floorboards
    floor(c, x, y) {
      for (let k = 0; k < 3; k++) { const v = rnd(x >> 1, y, k); c.fillStyle = v < .33 ? "#b27a4c" : v < .66 ? "#a97246" : "#ba8354"; c.fillRect(0, k / 3, 1.003, .337); }
      c.fillStyle = "rgba(86,46,24,.42)"; for (let k = 0; k < 3; k++) { c.fillRect(0, k / 3, 1.003, .014); if ((x + k + y) % 3 === 0) c.fillRect(.3 + k * .2, k / 3, .014, .333); }
    },
    // wallpaper over a white baseboard, with the odd picture or window
    face(c, x, y, L) {
      c.fillStyle = "#5d6f86"; c.fillRect(0, 0, 1.003, FACE); c.fillStyle = "#677a92"; for (let k = 0; k < 3; k++) c.fillRect(k / 3 + .08, 0, .14, FACE);
      c.fillStyle = "#efe2cf"; c.fillRect(0, FACE - .12, 1.003, .12); c.fillStyle = "#cdbca6"; c.fillRect(0, FACE - .12, 1.003, .02);
      if (y >= 0 && y < L.h && L.tiles[y * L.w + x] === "wall" && rnd(x, y, 5) < .3) {
        if (rnd(x, y, 6) < .55) { R(c, .3, .055, .4, .3, .02, "#6b4024"); R(c, .335, .09, .33, .23, .01, "#e8d9b8"); P(c, [[.335, .32], [.45, .17], [.53, .25], [.58, .2], [.665, .32]], "#7f9a78"); }
        else { R(c, .3, .04, .4, .33, .02, "#efe2cf"); R(c, .335, .075, .33, .26, .01, "#1f2a4d"); O(c, .56, .15, .045, .045, "#f7f0d0"); c.fillStyle = "#efe2cf"; c.fillRect(.487, .06, .026, .29); c.fillRect(.32, .2, .36, .02); }
      }
    },
    // outside: the roof, in rows of shingles
    beyond(c, L, b) { eachTile(L, b, (x, y) => { if (!wallAt(L, x, y)) return; for (const r of [0, .5]) for (const k of [0, .5]) ring(c, x + k + (r ? .5 : .25), y + r, .25, .4, .022, "#3a2833", 0, Math.PI); }); },
    edge: trim("#5a3f4c", .07),
  },
  dress: {
    light: 66, ink: "#141226", you: "#ffffff", shadow: "rgba(50,20,12,.4)", green: "#9be36b",
    body(c, D, col, b) { c.fillStyle = col(b + 16); c.fillRect(.2, .855, .6, .07); },
    // pajamas and a nightcap
    head(c, D, col, b, out) {
      const k = D[0] < 0 ? -1 : 1, m = (x) => .5 + (x - .5) * k; // the cap hangs behind you
      const cap = () => { c.beginPath(); c.moveTo(m(.72), .27); c.bezierCurveTo(m(.7), .04, m(.46), -.01, m(.27), .12); c.bezierCurveTo(m(.13), .22, m(.1), .36, m(.115), .52); c.bezierCurveTo(m(.17), .4, m(.21), .33, m(.285), .28); c.closePath(); };
      const tip = () => { c.beginPath(); c.ellipse(m(.115), .55, .055, .055, 0, 0, 7); };
      if (out) { c.lineWidth = out; c.beginPath(); c.ellipse(.5, .33, .2, .185, 0, 0, 7); c.stroke(); cap(); c.stroke(); tip(); c.stroke(); return; }
      O(c, .5, .335, .2, .18, D[1] < 0 ? "#6e4630" : SKIN); eyes(c, D, .36);
      c.fillStyle = col(b - 14); cap(); c.fill(); c.save(); cap(); c.clip();
      for (const x of [.6, .42, .26, .14]) line(c, [[m(x), -.05], [m(x - .05), .5]], .06, col(b + 12)); c.restore();
      c.fillStyle = col(b + 16); tip(); c.fill();
    },
  },
  tile(c, type, o) {
    const S = house.sets[Math.max(0, o.col ?? 0)], t = o.now;
    if (type === "portal") {
      // a grandfather clock you step into, its hands running backward; stopped and dark once used
      O(c, .5, .94, .36, .06, "rgba(50,20,12,.4)"); const w = o.sealed ? "#5b4438" : "#7a3f22", w2 = o.sealed ? "#6d5548" : "#99542f";
      R(c, .17, .84, .66, .12, .03, w); R(c, .23, .34, .54, .54, .02, w2); P(c, [[.5, -.24], [.84, -.03], [.16, -.03]], w); R(c, .17, -.06, .66, .46, .05, w); 
      R(c, .3, .42, .4, .44, .03, o.sealed ? "#33262a" : "#3a1f7a");
      if (!o.sealed) { c.save(); c.beginPath(); c.roundRect(.3, .42, .4, .44, .03); c.clip(); for (const [r, k] of [[.24, "#6b46c9"], [.16, "#9b78f0"], [.08, "#e4d6ff"]]) O(c, .5 + Math.cos(-t * 1.5 + r * 9) * .025, .65 + Math.sin(-t * 1.5 + r * 9) * .025, r, r * 1.05, k); c.restore(); }
      O(c, .5, .16, .19, .19, "#e8b04a"); O(c, .5, .16, .155, .155, o.sealed ? "#b9aea2" : "#fff6e6"); const a = o.sealed ? -Math.PI / 2 : -t * 2;
      line(c, [[.5, .16], [.5 + Math.cos(a) * .115, .16 + Math.sin(a) * .115]], .025, "#33202a"); line(c, [[.5, .16], [.5 + Math.cos(a / 12 - 1) * .07, .16 + Math.sin(a / 12 - 1) * .07]], .035, "#33202a"); return;
    }
    if (type === "goal") {
      // bed
      R(c, .12, .1, .8, .86, .07, "rgba(50,20,12,.35)"); R(c, .1, .02, .8, .9, .07, "#6b3a20"); R(c, .15, .1, .7, .78, .05, "#fbf4e8"); R(c, .23, .14, .54, .2, .07, "#fff"); ring(c, .5, .24, .0, .0, 0, "#fff");
      R(c, .23, .31, .54, .03, .015, "#dccdb8"); R(c, .13, .42, .74, .47, .05, "#4fae63"); R(c, .13, .42, .74, .11, .04, "#a7e0ae"); c.fillStyle = "#3f9854"; c.fillRect(.36, .53, .04, .36); c.fillRect(.6, .53, .04, .36); c.fillRect(.13, .69, .74, .04); return;
    }
    if (type === "plate") {
      // a brass-rimmed floor button
      const l = o.on ? 0 : .08; O(c, .5, .57, .43, .37, "#6b4313"); O(c, .5, .53, .43, .37, "#e2aa45"); O(c, .5, .53, .345, .29, "#5a3510");
      O(c, .5, .55, .33, .275, S.dark); O(c, .5, .55 - l, .33, .275, o.on ? S.on : S.mid); if (!o.on) O(c, .5, .45, .21, .13, S.main); return;
    }
    if (type === "door") {
      R(c, 0, 0, 1, 1, 0, "#5b3a29");
      if (o.open) { c.fillStyle = "#d49a63"; c.fillRect(.08, .05, .84, .95); P(c, [[.08, .05], [.26, .15], [.26, 1], [.08, 1]], S.mid); P(c, [[.115, .19], [.225, .25], [.225, .52], [.115, .5]], S.dark); P(c, [[.115, .6], [.225, .61], [.225, .88], [.115, .88]], S.dark); return; }
      R(c, .08, .05, .84, .95, .02, S.dark); R(c, .1, .05, .8, .9, .02, S.mid);
      for (const x of [.18, .54]) { R(c, x, .13, .28, .32, .03, S.dark); R(c, x + .02, .155, .24, .28, .02, S.main); R(c, x, .54, .28, .32, .03, S.dark); R(c, x + .02, .565, .24, .28, .02, S.main); }
      O(c, .83, .5, .055, .055, "#7a5210"); O(c, .83, .49, .045, .045, "#ffd166"); return;
    }
    if (type === "lock" || type === "socket") {
      // a painted cabinet
      R(c, .08, .14, .84, .82, .07, "#4a2816"); R(c, .08, .05, .84, .82, .07, "#8a5230"); R(c, .15, .12, .7, .68, .05, S.mid);
      if (type === "socket") { if (o.power) meter(c, .485, .46, .54, o.power, o.max, house.green); else { R(c, .22, .31, .52, .3, .06, "#1d1218"); R(c, .74, .4, .06, .12, .02, "#1d1218"); } return; }
      O(c, .5, .46, .26, .25, "#e2aa45"); O(c, .5, .46, .215, .205, S.dark); if (o.inside) key(c, .5, .43, .62, 0); else hole(c, .5, .44, .38, "#fff1c9"); return;
    }
    if (type === "crate") {
      // a taped-up moving box
      R(c, .1, .16, .84, .8, .04, "rgba(50,20,12,.4)"); R(c, .07, .05, .86, .87, .04, "#8f6a3e"); R(c, .07, .05, .86, .5, .04, "#ecc48b"); R(c, .07, .55, .86, .37, .03, "#d3a566");
      c.fillStyle = "#fbe9c4"; c.fillRect(.42, .05, .16, .62); c.fillStyle = "rgba(110,72,32,.6)"; c.fillRect(.07, .285, .35, .02); c.fillRect(.58, .285, .35, .02); line(c, [[.7, .84], [.7, .68]], .03, "#7a5427"); line(c, [[.65, .73], [.7, .67], [.75, .73]], .03, "#7a5427"); return;
    }
    if (type === "belt") {
      // a carpet runner that runs
      const run = !(o.col >= 0) || o.open, ph = run && !o.icon ? (t * 1.2 % 1) * .333 : 0, m = o.col >= 0 ? S.dark : "#6d2438", e = o.col >= 0 ? S.main : "#e2aa45";
      c.save(); c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]); c.fillStyle = m; c.fillRect(-.5, -.44, 1.003, .88); c.fillStyle = e; c.fillRect(-.5, -.39, 1.003, .045); c.fillRect(-.5, .345, 1.003, .045);
      c.beginPath(); c.rect(-.5, -.33, 1.003, .66); c.clip(); for (let i = -2; i < 3; i++) { const x = i * .333 + ph; line(c, [[x - .07, -.2], [x + .07, 0], [x - .07, .2]], .075, o.col >= 0 ? (run ? S.on : S.mid) : "#f0c879"); } c.restore(); return;
    }
    if (type === "battery") { O(c, .5, .76, .34, .06, "rgba(50,20,12,.4)"); R(c, .14, .3, .7, .43, .08, "#2f5a11"); meter(c, .485, .5, .6, o.power, o.max || o.power, house.green); return; }
    if (type === "key") { O(c, .5, .86, .2, .05, "rgba(50,20,12,.4)"); key(c, .5, .47, 1); return; }
    if (type === "cell") { R(c, .1, .24, .8, .58, .06, "#6b4024"); meter(c, .485, .53, .58, o.power, o.max, house.green); return; }
    if (type === "start") { c.setLineDash([.07, .06]); ring(c, .5, .5, .34, .32, .03, "#f0cfa2"); c.setLineDash([]); }
  },
};

const front = NEW || FLAT ? makeFlat({ LAB, labBattery, labKey: key, digits, DARK, R, O, P, T, line, ring, bolt, infinity, wallAt, ANG }) : null, flat = FLAT ? front : null;
export const flatCable = flat?.cable;
if (flat) Object.assign(lab.world, { room: flat.room, floor: (c) => flat.floor(c, 0, 0) });
const LOOKS = { lab, garden, house };
const pick = new URLSearchParams(location.search).get("look");
export const LOOK_ID = LOOKS[pick] ? pick : "lab";
export const K = LOOKS[LOOK_ID];
const GUY = LOOK_ID === "lab" ? (GUYS[new URLSearchParams(location.search).get("guy")] ?? GUYS[SIT] ?? GUYS.bot) : null;
for (const g of ["bot", "mid", "top", "tall"]) Object.assign(GUYS[g], { tire: LAB.tire, tread: LAB.tread });
const blend = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
// off is dim, on glows a little: `dim` is the color of anything switched off
if (NEW) K.sets.forEach((s) => { s.dim = DARK ? blend(s.dark, s.off, .15) : s.main; s.cable = DARK ? s.dim : s.cable; });
K.sets.forEach((s) => Object.assign(s, { lit: s.on, shadow: s.dark, hi: s.on, paleHi: "#fff" }));

// ?chest=t makes the robot wear the level's time instead of its own
export const CHEST_T = new URLSearchParams(location.search).get("chest") === "t";
// Where a robot stands: `foot` is the bottom of its wheel in its own drawing, `at` the spot on the tile it touches,
// `track` where its tire tracks run. ?stand=low is how it was, with the wheel at the bottom of the tile
export const STAND = flat ? { foot: .5, at: .5, size: 1, track: .5 } : NEW ? { foot: .5, at: .5, size: 1, track: .57 } : LOOK_ID === "lab" && GUYS[SIT] ? { mid: { foot: .8, at: FRAMES ? .76 : .8, size: 1, track: .57 }, top: { foot: .5, at: .5, size: 1, track: .5 }, tall: { foot: .625, at: .625, size: 1, track: .57 } }[SIT] : LOOK_ID !== "lab" || new URLSearchParams(location.search).get("stand") === "low" ? { foot: .955, at: .955, size: 1, track: .7 } : { foot: .955, at: .6, size: .86, track: .57 };
const unit = (ctx, x, y, s, fn) => { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); fn(ctx); ctx.restore(); };
// a plate sinks and rises instead of jumping; one not drawn lately (another level) starts where it should be
const presses = new Map();
const press = (ctx, x, y, on) => {
  const id = ctx.canvas.id + "," + Math.round(x) + "," + Math.round(y), t = performance.now(), to = on ? 1 : 0, q = presses.get(id);
  if (!q || t - q.t > 400) { presses.set(id, { k: to, t }); return to; }
  const d = (t - q.t) / 110; q.k = to > q.k ? Math.min(to, q.k + d) : Math.max(to, q.k - d); q.t = t; return q.k;
};
// a charge runs down and a light comes up instead of jumping. (Not when it moves by more than a turn, like an undo)
const eased = new Map();
const glide = (ctx, tag, x, y, to, ms, far = 1.01) => {
  const id = ctx.canvas.id + tag + Math.round(x) + "," + Math.round(y), t = performance.now(), q = eased.get(id);
  if (!q || t - q.t > 400 || Math.abs(to - q.k) > far) { eased.set(id, { k: to, t }); return to; }
  const d = (t - q.t) / ms; q.k = to > q.k ? Math.min(to, q.k + d) : Math.max(to, q.k - d); q.t = t; return q.k;
};
const turned = new Map(), rolled = new Map();
export const tile = (ctx, type, x, y, s, o = {}) => {
  if (NEW && ctx.canvas.id === "board" && (type === "lock" || type === "belt")) {
    const id = Math.round(x) + "," + Math.round(y), t = performance.now();
    if (type === "belt") {
      const k = glide(ctx, "run", x, y, o.open ? 1 : 0, 140), q = rolled.get(id) ?? { p: 0, t }; q.p = (q.p + Math.min(100, t - q.t) / 1000 * 1.2 * k) % 1; q.t = t; rolled.set(id, q);
      return tile1(ctx, type, x, y, s, { ...o, runK: k, roll: q.p });
    }
    const litK = glide(ctx, "lit", x, y, o.on || o.inside ? 1 : 0, 260), stood = glide(ctx, "stood", x, y, o.stood ? 1 : 0, 170);
    // whoever brings the key covers it, so it turns as they roll off
    let q = turned.get(id); if (!q || t - q.t > 400) q = { k: o.inside && !o.stood ? 1 : 0, t }; if (!o.inside) q.k = 0; else if (!o.stood) q.k = Math.min(1, q.k + (t - q.t) / 380); q.t = t; turned.set(id, q);
    return tile1(ctx, type, x, y, s, { ...o, litK, stood, turn: q.k });
  }
  if (LOOK_ID !== "lab" || ctx.canvas.id !== "board" || !["socket", "lock", "cell"].includes(type)) return tile1(ctx, type, x, y, s, o);
  const lit = type === "lock" ? !!(o.on || o.inside) : !!o.power, k = type === "cell" ? 1 : glide(ctx, "lit", x, y, lit ? 1 : 0, 140), power = o.power;
  o = { ...o, stood: type !== "cell" ? glide(ctx, "stood", x, y, o.stood ? 1 : 0, FRAMES || NEW ? 170 : 90) : 0 };
  const level = power ? glide(ctx, "charge", x, y, power, 200) : undefined;
  if (k === 0 || k === 1) return tile1(ctx, type, x, y, s, { ...o, level });
  const dark = { ...o, on: false, inside: 0, power: 0 }, last = eased.get("last" + Math.round(x) + "," + Math.round(y));
  if (lit) eased.set("last" + Math.round(x) + "," + Math.round(y), o);
  tile1(ctx, type, x, y, s, dark); const show = lit ? { ...o, level } : last; if (!show) return;
  ctx.save(); ctx.globalAlpha *= k; tile1(ctx, type, x, y, s, show); ctx.restore();
};
const tile1 = (ctx, type, x, y, s, o = {}) => unit(ctx, x, y, s, (c) => K.tile(c, type, { ...o, now: performance.now() / 1000, press: type === "plate" && ctx.canvas.id === "board" ? press(ctx, x, y, o.on) : undefined }));

export const doorTop = LOOK_ID === "lab" && !flat ? (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => K.tile(c, "doortop", o)) : null;
// seen from above, it swings round to face where it's going
const turns = new Map();
const turning = (o) => {
  const to = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[o.face] ?? Math.PI / 2; if (o.who == null) return to;
  const t = performance.now(), q = turns.get(o.who); if (!q || t - q.t > 400) { turns.set(o.who, { a: to, t }); return to; }
  let d = (to - q.a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; q.a += d * (1 - Math.exp(-Math.max(0, t - q.t) / 40)); q.t = t; return q.a;
};
export const self = (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => { c.globalAlpha = o.alpha ?? 1; if (front) return (NEW ? front.labRobot : front.robot)(c, o); if (SIT === "top") o = { ...o, turn: turning(o) }; GUY ? drawGuy(c, GUY, o, { meter: K.meter || meter, key, T, ageBadge }) : person(c, o, K.dress); });
// on the corner of a socket or lock someone stands on: the charge left in it, or its key
export const badge = (ctx, x, y, s, S, n) => FRAMES || NEW || unit(ctx, x, y, s, (c) => {
  if (flat) return flat.badge(c, Math.round(x) + "," + Math.round(y), S, n);
  R(c, -.02, .74, .46, .29, .08, "#fff"); R(c, .005, .765, .41, .24, .06, S.dark);
  if (n == null) { key(c, .21, .885, .42, 1.57); return; }
  bolt(c, .1, .885, .17, LOOK_ID === "lab" ? BATT.cap && BATT.pin ? "#ffd23f" : BATT.fill : "#ffd23f"); if (n >= 900) infinity(c, .265, .885, .13, .1, "#fff", .03); else T(c, String(n), .265, .885, .21, "#fff");
});
export const tag = (ctx, x, y, s, str) => unit(ctx, x, y, s, (c) => { R(c, .25, .79, .5, .25, .06, K.light ? "#fff" : "rgba(20,14,34,.9)"); T(c, str, .5, .915, .22, K.cp); });
// the world: the level's floor and walls, carried on past the board to the edges of `b` (in tiles)
export function world(ctx, L, s, ox, oy, b) { unit(ctx, ox, oy, s, (c) => (K.world.room ? K.world.room(c, L, b) : build(c, L, b, K.world))); }

// a portal someone went into: the same portal, with that self dimmed inside it, cut off by its edge
export const through = LOOK_ID !== "lab" ? null : (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => {
  if (flat) { flat.portal(c, 0, { sealed: true }); c.save(); c.beginPath(); c.arc(.5, .5, .41, 0, 7); c.clip(); c.globalAlpha = .5; flat.robot(c, { ...o, live: false, keys: 0, batts: 0 }); c.restore(); flat.portalRim(c); return; }
  portalHole(c); c.save(); c.beginPath(); c.ellipse(.5, .5, PR, PR, 0, 0, 7); c.clip();
  c.translate((1 - STAND.size) / 2, STAND.at - STAND.foot * STAND.size); c.scale(STAND.size, STAND.size); c.globalAlpha = .62; /* just where it stands anywhere else */ const p = { ...o, live: false, age: null, keys: 0, batts: 0, noShadow: true };
  NEW ? front.labRobot(c, p) : GUY ? drawGuy(c, GUY, p, { meter: K.meter || meter, key, T, ageBadge }) : person(c, p, K.dress); c.restore(); portalEdge(c, performance.now() / 1000);
});
export const tagged = LOOK_ID !== "lab"; // the other looks hang the t=0 on the portal as a tag

// your robot's headlight: warm light on the floor ahead of it, stopping at walls and shut doors. (x, y) is where its wheel touches the floor, in tiles
const beam = { a: null, len: 1, t: 0 };
export function headlight(ctx, s, x, y, face, len, open, wall) {
  if (LOOK_ID !== "lab" || !(YOU.has("beam"))) return;
  unit(ctx, 0, 0, s, (c) => {
    const now = performance.now(), to = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[face] ?? Math.PI / 2, old = beam.a == null || now - beam.t > 400;
    const k = old ? 1 : 1 - Math.exp(-Math.max(0, now - beam.t) / 45); beam.t = now; if (old) { beam.a = to; beam.len = len; }
    let d = (to - beam.a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; beam.a += d * k; beam.len += (len - beam.len) * k;
    // only on open floor, and on the bricks above it
    c.beginPath(); for (const [i, j] of open) { c.rect(i, j, 1.002, 1.002); if (wall?.(i, j - 1)) c.rect(i, j - BRICK, 1.002, BRICK + .002); } c.clip();
    const lit = DARK ? "255,226,150" : "255,214,92", stops = (g, a) => { g.addColorStop(0, `rgba(${lit},${a})`); g.addColorStop(.45, `rgba(${lit},${a * .6})`); g.addColorStop(1, `rgba(${lit},0)`); return g; };
    // what spills around it, so there's always some light, even nose to a wall
    c.save(); c.translate(x, y); c.scale(1, .78); c.fillStyle = stops(c.createRadialGradient(0, 0, .1, 0, 0, .8), DARK ? .5 : .42); c.fillRect(-1, -1, 2, 2); c.restore();
    if (YOU.has("beam")) {
      c.translate(x, y); c.rotate(beam.a); const n = Math.max(.2, beam.len);
      // a wedge with soft sides: a few wedges, each a little narrower
      for (const w of [.62, .52, .42]) { c.fillStyle = stops(c.createRadialGradient(0, 0, .1, 0, 0, n), DARK ? .34 : .24); c.beginPath(); c.moveTo(.05, -.1); c.lineTo(n, -w * n / 1.7); c.arc(0, 0, n, -Math.atan(w / 1.7), Math.atan(w / 1.7)); c.lineTo(.05, .1); c.closePath(); c.fill(); }
    }
  });
}

// where a past self is about to go. Nothing has happened there yet, so it's no mark on the floor: a thin
// line that wavers like a portal's rim, drifting on ahead of the robot and fading out. `pts` in tiles
export function fate(ctx, s, pts, color, over = [], colorOf, others = []) { // with colorOf, each point is [x, y, age] and is the color the robot will be there
  if (NEW && colorOf) return rainbow(ctx, s, pts, over, colorOf, others);
  const P = [pts[0]]; // the path with its corners rounded, as a fine polyline
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], to = (q) => { const d = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1, k = Math.min(.3, d / 2) / d; return [b[0] + (q[0] - b[0]) * k, b[1] + (q[1] - b[1]) * k]; }, u = to(a), v = to(c);
    for (let k = 0; k <= 6; k++) { const q = k / 6, m = 1 - q; P.push([m * m * u[0] + 2 * m * q * b[0] + q * q * v[0], m * m * u[1] + 2 * m * q * b[1] + q * q * v[1]]); }
  }
  P.push(pts.at(-1));
  const Q = []; let far = 0; // every .06 of a tile: where, which way is sideways, how far along
  for (let i = 1; i < P.length; i++) {
    const [a, b] = [P[i - 1], P[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 1e-6) continue; const n = Math.max(1, Math.round(d / .06));
    for (let k = 0; k < n; k++) Q.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, -(b[1] - a[1]) / d, (b[0] - a[0]) / d, far + d * k / n]); far += d;
  }
  const t = performance.now() / 1000;
  unit(ctx, 0, 0, s, (c) => {
    // it runs under anything set in the floor
    c.beginPath(); c.rect(-9, -9, 99, 99); for (const [x, y, type] of over) { if (flat) c.rect(x + .05, y + .05, .9, .9); else if (type === "socket" || LOCK === "tray" && type === "lock") c.rect(x + .07, y + .07, .86, .86); else { c.moveTo(x + .93, y + .53); c.ellipse(x + .5, y + .53, .43, type === "plate" ? .41 : .43, 0, 0, 7); } } c.clip("evenodd");
    c.lineCap = "butt"; c.lineJoin = "round"; const base = c.globalAlpha;
    const strand = (amp, k, sp, w, f, a) => {
      c.strokeStyle = f; c.lineWidth = w;
      const at = (q) => { const o = amp * (Math.sin(q[4] * k - t * sp) * .6 + Math.sin(q[4] * (k + 3) - t * sp * 1.4) * .4); return [q[0] + q[2] * o, q[1] + q[3] * o]; };
      for (let i = 0; i < Q.length - 1; i += 4) {
        const d = Q[i][4], near = Math.min(1, Math.max(0, (d - .3) / .3)), end = 1 - .6 * Math.min(1, d / Math.max(3, far)), flow = .7 + .3 * Math.sin((d / 1.5 - t * .7) * Math.PI * 2);
        if (!near) continue; c.globalAlpha = base * a * near * end * flow; c.beginPath(); c.moveTo(...at(Q[i])); for (let j = i + 1; j <= Math.min(i + 4, Q.length - 1); j++) c.lineTo(...at(Q[j])); c.stroke();
      }
    };
    if (flat) { // one line, one color
      c.strokeStyle = color; c.lineWidth = .045; c.lineCap = "round"; c.globalAlpha = base * .5; c.beginPath(); let on = false;
      for (const q of Q) { if (q[4] < .3) continue; const o = .055 * Math.min(1, (q[4] - .3) * 2) * (Math.sin(q[4] * 6 - t * 2.6) * .6 + Math.sin(q[4] * 9 - t * 3.6) * .4); c[on ? "lineTo" : "moveTo"](q[0] + q[2] * o, q[1] + q[3] * o); on = true; }
      c.stroke(); return;
    }
    strand(.045, 6, 2.6, .1, color, DARK ? .22 : .2); strand(.05, 6, 2.6, .034, color, DARK ? .75 : .7); strand(.055, 8, 3.4, .014, DARK ? "#fff" : color, DARK ? .5 : .6);
  });
}

// the same line in the colors to come: it starts under the robot and changes color as the robot will
// others: where the other robots are. It breaks off around them, so it is never taken for theirs
function rainbow(ctx, s, pts, over, colorOf, others) {
  const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), P = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], to = (q) => lerp(b, q, Math.min(.3, Math.hypot(q[0] - b[0], q[1] - b[1]) / 2) / (Math.hypot(q[0] - b[0], q[1] - b[1]) || 1)), u = to(a), v = to(c);
    for (let k = 0; k <= 6; k++) P.push(lerp(lerp(u, b, k / 6), lerp(b, v, k / 6), k / 6));
  }
  P.push(pts.at(-1)); const Q = []; let far = 0;
  for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 1e-6) continue; const n = Math.max(1, Math.round(d / .06)); for (let k = 0; k < n; k++) Q.push({ p: lerp(a, b, k / n), n: [-(b[1] - a[1]) / d, (b[0] - a[0]) / d], d: far + d * k / n }); far += d; }
  if (Q.length < 2) return; const t = performance.now() / 1000;
  // where it goes back over its own way only the first pass shows, and it thins out at both ends of a pass and at the very end
  const seen = new Map(); let run = -1, was = false;
  Q.forEach((q) => { const id = Math.round(q.p[0] * 5) + "," + Math.round(q.p[1] * 5), n = seen.get(id); q.off = n != null && q.d - n > .6; if (!q.off && n == null) seen.set(id, q.d); if (!q.off && (was || run < 0)) run = q.d; was = q.off; q.r = q.d - run; });
  for (const q of Q) { q.k = 1; for (const [x, y] of others) q.k *= Math.min(1, Math.max(0, (Math.hypot(q.p[0] - x, q.p[1] - y) - .56) / .22)); }
  let stop = far; for (let i = Q.length - 1; i >= 0; i--) { if (Q[i].off) stop = Q[i].d; Q[i].left = stop - Q[i].d; }
  unit(ctx, 0, 0, s, (c) => {
    c.beginPath(); c.rect(-9, -9, 99, 99); for (const [x, y, type] of over) if (type === "socket" || type === "lock") c.rect(x + .05, y + .05, .9, .9); else { c.moveTo(x + .93, y + .53); c.ellipse(x + .5, y + .53, .43, .41, 0, 0, 7); } c.clip("evenodd");
    c.lineCap = "butt"; c.lineJoin = "round"; const base = c.globalAlpha;
    const strand = (amp, k, sp, w, a, white) => {
      const at = (q) => { const o = amp * Math.min(1, q.r / .5, q.left / .3 + .1) * (Math.sin(q.d * k - t * sp) * .6 + Math.sin(q.d * (k + 3) - t * sp * 1.4) * .4); return [q.p[0] + q.n[0] * o, q.p[1] + q.n[1] * o]; };
      c.lineWidth = w; for (let i = 0; i < Q.length - 1; i += 3) { const q = Q[i]; if (q.off || !q.k) continue; const end = q.k * (1 - .72 * Math.min(1, q.d / Math.max(3, far))) * Math.min(1, (far - q.d) / .5 + .05); c.strokeStyle = white ?? colorOf(q.p[2]); c.globalAlpha = base * a * end; c.beginPath(); c.moveTo(...at(q)); for (let j = i + 1; j <= Math.min(i + 3, Q.length - 1) && !Q[j].off; j++) c.lineTo(...at(Q[j])); c.stroke(); }
    };
    strand(.045, 6, 2.6, .12, DARK ? .2 : .2); strand(.05, 6, 2.6, .042, DARK ? .8 : .85); strand(.055, 8, 3.4, .013, DARK ? .35 : .3, DARK ? "#fff" : "#fff");
  });
}
