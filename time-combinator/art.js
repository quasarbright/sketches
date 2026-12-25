// The art, drawn in code: the room with its brick walls, one drawing per piece, the robot, and the time
// screen on the wall. Everything is drawn in tile units: a tile is 1 × 1 with its top left at (0, 0).
// Every color comes from look.js.
import { lockerArt, lateLabel } from "./locker.js?v=1798180764";
import { rings } from "./rings.js?v=1798180764";
import { aperture, wreck, sparks, SLAM_MS } from "./iris.js?v=1798180764";
import { melt } from "./goo.js?v=1798180764";
import { K, STAND } from "./look.js?v=1798180764";
import { crumbleArt } from "./crumble.js?v=1798180764";
import { digitsOf } from "./turns.js?v=1798180764";
import { exitBack } from "./exit.js?v=1798180764";

const rnd = (x, y, k = 0) => { let n = (x * 374761393 + y * 668265263 + k * 982451653) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const R = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const O = (c, x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry ?? rx, 0, 0, 7); c.fill(); };
const P = (c, pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
const line = (c, pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
const ring = (c, x, y, rx, ry, w, col, a = 0, b = Math.PI * 2) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(x, y, rx, ry, 0, a, b); c.stroke(); };
const T = (c, str, x, y, size, col, al = "center", edge) => { c.save(); c.translate(x, y); c.scale(.01, .01); c.fillStyle = col; c.font = `700 ${size * 100}px "Space Grotesk", system-ui, sans-serif`; c.textAlign = al; c.textBaseline = "middle"; if (edge) { c.strokeStyle = edge; c.lineWidth = 9; c.lineJoin = "round"; c.strokeText(str, 0, size * 5); } c.fillText(str, 0, size * 5); c.restore(); };
const ANG = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
const unit = (ctx, x, y, s, fn) => { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); fn(ctx); ctx.restore(); };

// ---------- small parts ----------
function key(c, x, y, u, ang = .5) {
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(u, u);
  const go = (w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.arc(0, -.22, .15, 0, 7); c.moveTo(0, -.06); c.lineTo(0, .38); c.moveTo(0, .36); c.lineTo(.14, .36); c.moveTo(0, .2); c.lineTo(.12, .2); c.stroke(); };
  go(.2, K.key.edge); go(.11, K.key.face); c.restore();
}
const infinity = (c, x, y, rx, ry, f, w) => { c.strokeStyle = f; c.lineWidth = w; c.lineJoin = "round"; c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, q = 1 + Math.sin(a) ** 2; c.lineTo(x + rx * Math.cos(a) / q, y + ry * Math.sin(a) * Math.cos(a) / q * 1.6); } c.closePath(); c.stroke(); };
const bolt = (c, x, y, h, f) => P(c, [[x + h * .1, y - h / 2], [x - h * .26, y + h * .08], [x - h * .02, y + h * .08], [x - h * .1, y + h / 2], [x + h * .26, y - h * .1], [x + h * .02, y - h * .1]], f);
// a battery: the charge fills the whole case, with a small bolt and the turns it has left
export function battery(c, x, y, w, n, max, level = n) {
  const B = K.battery, h = w * .54, l = x - w / 2, t = y - h / 2, f = n >= 900 ? 1 : Math.max(0, Math.min(1, level / (max || 1)));
  R(c, l - .035, t - .035, w + .07, h + .07, .085, B.case); R(c, l + w + .01, y - h * .24, .075, h * .48, .025, B.case);
  R(c, l + w, y - h * .17, .055, h * .34, .015, B.nub); R(c, l, t, w, h, .06, B.body);
  c.save(); c.beginPath(); c.roundRect(l, t, w, h, .06); c.clip(); c.fillStyle = B.charge; c.fillRect(l, t, w * f, h); c.fillStyle = B.shine; c.fillRect(l, t, w * f, h * .2); c.restore();
  // white with a dark edge, so it reads on green and black alike
  const X = l + w * .19; c.lineJoin = "round"; c.strokeStyle = B.textEdge; c.lineWidth = h * .14; bolt(c, X, y, h * .56, B.textEdge); c.stroke(); bolt(c, X, y, h * .56, B.text);
  if (n >= 900) { infinity(c, l + w * .655, y, w * .235, h * .42, B.textEdge, h * .3); infinity(c, l + w * .655, y, w * .235, h * .42, B.text, h * .13); return; }
  const wide = n > 9; c.save(); c.translate(l + w * (wide ? .665 : .62), y); c.scale(.01, .01); c.font = `700 ${h * (wide ? 74 : 88)}px "Space Grotesk", system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = h * (wide ? 22 : 26); c.strokeStyle = B.textEdge; c.strokeText(n, 0, h * 5); c.fillStyle = B.text; c.fillText(n, 0, h * 5); c.restore();
}
// digits in lit bars, for the clock on the wall and the ones the robot wears. (x, y) is the middle
const BARS = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", t: "fged", "=": "" };
function digits(c, str, x, y, h, on, off) {
  const w = h * .52, gap = h * .27, tw = h * .155, W = str.length * w + (str.length - 1) * gap; c.lineCap = "round"; c.lineWidth = tw;
  const i = tw * .55, at = { a: [i, 0, w - i, 0], b: [w, i, w, h / 2 - i], c: [w, h / 2 + i, w, h - i], d: [i, h, w - i, h], e: [0, h / 2 + i, 0, h - i], f: [0, i, 0, h / 2 - i], g: [i, h / 2, w - i, h / 2] };
  [...str].forEach((ch, n) => { const X = x - W / 2 + n * (w + gap), Y = y - h / 2; if (ch === "=") { c.strokeStyle = on; for (const k of [.36, .68]) { c.beginPath(); c.moveTo(X + i, Y + h * k); c.lineTo(X + w - i, Y + h * k); c.stroke(); } return; } for (const pass of off && !/[t=]/.test(ch) ? [0, 1] : [1]) for (const k of "abcdefg") { const lit = BARS[ch]?.includes(k); if (!!pass !== !!lit) continue; const [p, q, u, v] = at[k]; c.strokeStyle = pass ? on : off; c.beginPath(); c.moveTo(X + p, Y + q); c.lineTo(X + u, Y + v); c.stroke(); } });
}

// ---------- the room ----------
function eachTile(L, b, fn) { for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) fn(x, y); }
const wallAt = (L, x, y) => x < 0 || y < 0 || x >= L.w || y >= L.h || ["wall", "cell"].includes(L.tiles[y * L.w + x]);
// the room as a model with its lid off: thick walls with a dark cap, brick on the side you can see,
// and the outside of the building below
const CAP = .34, BRICK = .58;
// `b`: how far to fill the outside, in tiles; left out, the outside stays clear
// two rooms side by side are two buildings, with a gap between them
export function room(ctx, L, s, ox, oy, b) {
  if (L.sides > 1) { if (b) { ctx.fillStyle = K.room.outside; ctx.fillRect(ox + b.x0 * s, oy + b.y0 * s, (b.x1 - b.x0) * s, (b.y1 - b.y0) * s); } for (const n of [0, 1]) half(ctx, L, n, s, ox + n * L.w / 2 * s, oy); return; }
  unit(ctx, ox, oy, s, (c) => paintRoom(c, L, b));
}
export function half(ctx, L, n, s, ox, oy) { const w = L.w / 2; unit(ctx, ox, oy, s, (c) => paintRoom(c, { w, h: L.h, tiles: L.tiles.filter((_, i) => (i % L.w < w ? 0 : 1) === n) })); }
function paintRoom(c, L, b) {
  const M = K.room;
  if (b) { c.fillStyle = M.outside; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); }
  const open = [], isOpen = (x, y) => !wallAt(L, x, y); eachTile(L, { x0: 0, y0: 0, x1: L.w, y1: L.h }, (x, y) => { if (isOpen(x, y)) open.push([x, y]); });
  // solid wherever a wall sits between two rooms, or has rooms all round it, so no gaps show
  const ray = (x, y, dx, dy) => { for (x += dx, y += dy; x >= 0 && y >= 0 && x < L.w && y < L.h; x += dx, y += dy) if (isOpen(x, y)) return true; return false; };
  // the same for a bite two tiles deep out of the room's edge: rooms above and below, and one right beside it
  const near = (x, y, dx, dy) => isOpen(x + dx, y + dy) || isOpen(x + 2 * dx, y + 2 * dy), side = (x, y, dx, dy) => near(x, y, dx, dy) && near(x, y, -dx, -dy) && (isOpen(x + dy, y + dx) || isOpen(x - dy, y - dx));
  const fill = []; eachTile(L, { x0: 0, y0: 0, x1: L.w, y1: L.h }, (x, y) => { if (!isOpen(x, y) && ((isOpen(x - 1, y) && isOpen(x + 1, y)) || (isOpen(x, y - 1) && isOpen(x, y + 1)) || (ray(x, y, 1, 0) && ray(x, y, -1, 0) && ray(x, y, 0, 1) && ray(x, y, 0, -1)) || side(x, y, 0, 1) || side(x, y, 1, 0))) fill.push([x, y]); });
  const around = (l, t, r, bot, f) => { c.fillStyle = f; for (const [x, y] of [...open, ...fill]) c.fillRect(x - l, y - t, 1 + l + r, 1 + t + bot); };
  const top = BRICK + CAP;
  around(CAP + .02, top, CAP + .14, CAP + .34, M.drop); around(CAP + .03, top + .03, CAP + .03, CAP + .25, M.capEdge); around(CAP, top, CAP, CAP + .22, M.capSide); around(CAP + .03, top + .03, CAP + .03, CAP + .03, M.capEdge); around(CAP, top, CAP, CAP, M.cap);
  c.fillStyle = M.cap; for (const [x, y] of fill) c.fillRect(x - .01, y - .01, 1.02, 1.02);
  // brick, wherever there's floor below: each stretch in one go, so no hairline shows between its tiles
  const bricked = (x, y) => !isOpen(x, y) && isOpen(x, y + 1);
  eachTile(L, { x0: 0, y0: 0, x1: L.w, y1: L.h }, (x, y) => {
    if (!bricked(x, y) || bricked(x - 1, y)) return;
    let n = 1; while (bricked(x + n, y)) n++;
    const y0 = y + 1 - BRICK, h = (BRICK - .08) / 4; c.fillStyle = M.mortar; c.fillRect(x - .002, y0, n + .004, BRICK);
    c.save(); c.beginPath(); c.rect(x, y0, n, BRICK); c.clip();
    for (let k = 0; k < 4; k++) for (let i = -1; i < n * 2 + 1; i++) { const X = x + i * .5 + (k % 2 ? .25 : 0), v = rnd(Math.round(X * 4), y, k); c.fillStyle = M.bricks[v < .3 ? 0 : v < .6 ? 1 : 2]; c.fillRect(X + .012, y0 + k * h + .012, .476, h - .024); }
    c.restore(); c.fillStyle = M.foot; c.fillRect(x - .002, y + .92, n + .004, .08); c.fillStyle = M.brickShade; c.fillRect(x - .002, y0, n + .004, .05);
  });
  for (const [x, y] of open) { c.fillStyle = (x + y) % 2 ? M.floor : M.floorAlt; c.fillRect(x, y, 1.003, 1.003); c.fillStyle = M.seam; c.fillRect(x, y + .985, 1, .015); c.fillRect(x + .985, y, .015, 1); }
  for (const [x, y] of open) { c.fillStyle = M.wallShade; if (!isOpen(x, y - 1)) c.fillRect(x, y, 1, .13); if (!isOpen(x - 1, y)) c.fillRect(x, y, .11, 1); }
  // a light edge round the top of the walls, so it reads as higher than the floor. It goes round the top only, never down
  // the ends of the brick, so walls that meet at a corner each keep a clean outline (Mike: "awkward" round the exit).
  // Every wall is two pieces, top down: k = 0 is always top, k = 1 is brick when there's floor below
  const isTop = (x, y, k) => !isOpen(x, y) && (k === 0 || !isOpen(x, y + 1)), E = .05; c.fillStyle = M.capLight;
  eachTile(L, { x0: -1, y0: -1, x1: L.w + 1, y1: L.h + 1 }, (x, y) => {
    for (const k of [0, 1]) if (isTop(x, y, k)) {
      const y0 = k ? y + 1 - BRICK : y, y1 = k ? y + 1 : y + 1 - BRICK, up = (x) => (k ? isTop(x, y, 0) : isTop(x, y - 1, 1)), down = (x) => (k ? isTop(x, y + 1, 0) : isTop(x, y, 1));
      const l = isTop(x - 1, y, k), r = isTop(x + 1, y, k), u = up(x), d = down(x);
      if (!u) c.fillRect(x - .003, y0, 1.006, E); if (!d) c.fillRect(x - .003, y1 - E, 1.006, E); if (!l) c.fillRect(x, y0 - .003, E, y1 - y0 + .006); if (!r) c.fillRect(x + 1 - E, y0 - .003, E, y1 - y0 + .006);
      // the inside of a corner
      if (u && l && !up(x - 1)) c.fillRect(x, y0, E, E); if (u && r && !up(x + 1)) c.fillRect(x + 1 - E, y0, E, E);
      if (d && l && !down(x - 1)) c.fillRect(x, y1 - E, E, E); if (d && r && !down(x + 1)) c.fillRect(x + 1 - E, y1 - E, E, E);
    }
  });
}
// how far the walls reach, in tiles, so the whole building fits on screen
const extents = new WeakMap();
export function extentOf(L) {
  if (extents.has(L)) return extents.get(L);
  const at = L.tiles.map((t, i) => [i % L.w, Math.floor(i / L.w)]).filter(([x, y]) => !wallAt(L, x, y)), xs = at.map((p) => p[0]), ys = at.map((p) => p[1]);
  const e = { x0: Math.min(...xs) - CAP - .06, x1: Math.max(...xs) + 1 + CAP + .16, y0: Math.min(...ys) - BRICK - CAP - .06, y1: Math.max(...ys) + 1 + CAP + .36 }; extents.set(L, e); return e;
}

// ---------- the time screen on the wall ----------
// The time screen every level has on a wall, over the longest stretch of the highest wall you can see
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
    best = { x: at.x + n / 2, y: best.y + .25, w, tiles: Array.from({ length: n }, (_, i) => best.y * L.w + at.x + i) };
  }
  clocks.set(L, best); return best;
}
export function wallClock(ctx, L, s, t) {
  const D = K.screen, q = clockOf(L); if (!q) return;
  unit(ctx, 0, 0, s, (c) => {
    const h = .54, small = q.w < 1.2; R(c, q.x - q.w / 2, q.y - h / 2 + .04, q.w, h, .09, K.shadow); R(c, q.x - q.w / 2, q.y - h / 2, q.w, h, .09, D.frame); R(c, q.x - q.w / 2 + .05, q.y - h / 2 + .05, q.w - .1, h - .1, .055, D.glass);
    const lit = D.lit, str = digitsOf(t); if (small) { digits(c, str, q.x, q.y, .27, lit, D.unlit); return; }
    // the "t=" in plain type, the number in lit bars
    const h2 = .3, wide = str.length * h2 * .52 + (str.length - 1) * h2 * .27, all = .47 + wide; T(c, "t=", q.x - all / 2, q.y - .005, .4, lit, "left"); digits(c, str, q.x + all / 2 - wide / 2 + .02, q.y, h2, lit, D.unlit);
  });
}

// ◀◀ on a little screen of its own beside it, while time runs back
export function rewindSign(ctx, L, s) {
  const D = K.screen, q = clockOf(L); if (!q) return;
  unit(ctx, 0, 0, s, (c) => {
    const h = .54, w = .66, x = q.x + q.w / 2 + .06, y = q.y; R(c, x, y - h / 2 + .04, w, h, .09, K.shadow); R(c, x, y - h / 2, w, h, .09, D.frame); R(c, x + .05, y - h / 2 + .05, w - .1, h - .1, .055, D.glass);
    c.fillStyle = D.lit; for (const o of [.12, .32]) { c.beginPath(); c.moveTo(x + o, y); c.lineTo(x + o + .21, y - .14); c.lineTo(x + o + .21, y + .14); c.closePath(); c.fill(); }
  });
}

// ---------- pieces ----------
// a portal: a dark hole with a burning purple edge
const PR = .385;
const portalHole = (c, t) => {
  const g = c.createRadialGradient(.5, .5, PR, .5, .5, .5); g.addColorStop(0, `rgba(${K.portal.glow},.55)`); g.addColorStop(1, `rgba(${K.portal.glow},0)`);
  O(c, .5, .5, .5, .5, g); O(c, .5, .5, PR, PR, K.portal.hole); rings(c, t % 10000, () => PR, K.portal.rim[0]);
};
const portalEdge = (c, t) => {
  t *= .4; // a slow waver, no pulse (Mike)
  // tongues that lick around the rim, each layer going its own way
  const lick = (r, amp, w, col, k, sp) => { c.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2, q = r + amp * (Math.sin(a * k + t * sp) * .6 + Math.sin(a * (k + 4) - t * sp * 1.4) * .4); c.lineTo(.5 + Math.cos(a) * q, .5 + Math.sin(a) * q); } c.closePath(); c.strokeStyle = col; c.lineWidth = w; c.lineJoin = "round"; c.stroke(); };
  lick(PR + .012, .022, .085, K.portal.rim[0], 5, 2.6); lick(PR + .004, .017, .05, K.portal.rim[1], 7, -3.2); lick(PR - .004, .01, .02, K.portal.rim[2], 6, 3.8);
};
const soft = (k) => k * k * (3 - 2 * k);
// A portal that needs power sits in a square seat of its color, whose corners show round it: they light up like a socket's
// frame while the color is on. Without power an aperture is shut over it (iris.js), and shut, everything about it is still,
// so it can't be taken for one that works (`on`: how far open it is, 0 to 1)
const portalSeat = (c, S, on) => {
  if (on > 0) bloom(c, S.on, on); framePath(c, .02); c.fillStyle = mix(S.dark, S.main, on * .5); c.fill();
  frame(c, BAND / 2, BAND, S.dark); frame(c, BAND / 2, BAND - .035, mix(S.dim, S.on, on));
};
// ---- things that are on glow, steadily ----
const px = (c) => Math.hypot(c.getTransform().a, c.getTransform().b); // a tile, in pixels: a shadow's blur doesn't scale with the drawing
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
const faded = (c, a, fn) => { if (a <= 0) return; c.save(); c.globalAlpha *= a; fn(); c.restore(); };
// sockets and locks are frames as wide as their square, so how they're doing shows round whoever is on them
const IN = .035, BAND = .115, CUT = .25; // how far in the frame starts, how thick it is, and how much a lock's corners are cut off
const framePath = (c, d, cut) => { // clockwise from the middle of the top
  const a = IN + d, b = 1 - a, q = cut ? Math.max(.02, cut - d * .59) : Math.max(.03, .2 - d); c.beginPath(); c.moveTo(.5, a);
  const corner = (x, y, x2, y2, X, Y) => { c.lineTo(x, y); if (cut) c.lineTo(x2, y2); else c.quadraticCurveTo(X, Y, x2, y2); };
  corner(b - q, a, b, a + q, b, a); corner(b, b - q, b - q, b, b, b); corner(a + q, b, a, b - q, a, b); corner(a, a + q, a + q, a, a, a); c.closePath();
};
const frame = (c, d, w, f, cut) => { framePath(c, d, cut); c.lineWidth = w; c.strokeStyle = f; c.lineJoin = "round"; c.stroke(); };
const bloom = (c, f, k, cut) => faded(c, k * .72, () => { c.shadowColor = f; c.shadowBlur = px(c) * .24; for (let n = 0; n < 2; n++) frame(c, .06, .08, f, cut); });
function piece(c, type, o) {
  const S = K.sets[Math.max(0, o.col ?? 0)], t = o.now;
  if (type === "portal") {
    const on = o.col >= 0 ? o.lift ?? (o.open ? 1 : 0) : 1; if (o.col >= 0) portalSeat(c, S, on);
    if (o.col >= 0) { c.save(); c.beginPath(); c.arc(.5, .5, PR + .03, 0, 7); c.clip(); } // it stays inside its ring
    if (on > 0) portalHole(c, t ?? 0); if (o.tlabel && on > .3 && (!(o.col >= 0) || o.open)) T(c, o.tlabel, .5, .515, .27, K.portal.text); if (on > 0) portalEdge(c, t);
    if (o.col >= 0) c.restore();
    if (o.col >= 0) aperture(c, on, PR + .03, K.portal.hatch); return;
  }
  if (type === "goal") return exitBack(c);
  if (type === "locker") return lockerArt(c, { ...o, now: t }, { battery, T, faded, px });
  if (type === "crumble") return crumbleArt(c, o);
  if (type === "plate") {
    // a big floor button. Pressed, its steel ring lights up, so it shows round whoever is on it
    c.translate(0, STAND.plate);
    const k = o.press ?? (o.on ? 1 : 0), y = .44 + k * .09;
    faded(c, k * .88, () => { c.shadowColor = S.on; c.shadowBlur = px(c) * .22; for (let n = 0; n < 2; n++) O(c, .5, .53, .43, .39, S.main); });
    O(c, .5, .56, .43, .39, K.steel.side); O(c, .5, .52, .43, .39, K.steel.rim); faded(c, k, () => ring(c, .5, .52, .385, .345, .085, S.on));
    O(c, .5, .53, .34, .3, mix(S.well, S.dark, k)); O(c, .5, y, .34 - k * .02, .3 - k * .03, mix(S.face, S.main, k)); O(c, .5, y - .025 * (1 - k), .24 + k * .05, .19 + k * .05, mix(S.top, S.on, k)); return;
  }
  if (type === "door") {
    // a shutter that rolls up into the box above it: `up` is 0 shut, 1 open. The frame is the door's color all the way
    // round, so a cable meets its own color wherever it plugs in (Mike), and lights up as the door opens. Whoever goes
    // through rolls over the bottom of it
    const up = o.lift ?? (o.open ? 1 : 0), F = .1, b = 1 - F - (.84 - F) * up, w = 1 - F * 2;
    c.fillStyle = K.door.way; c.fillRect(F, .1, w, .9 - F); c.fillStyle = K.door.shade; c.fillRect(F, b, w, Math.min(.12, 1 - F - b));
    c.save(); c.beginPath(); c.rect(F, .04, w, b - .04); c.clip(); c.fillStyle = S.mid; c.fillRect(F, 0, w, 1);
    for (let y = b - .16; y > -.1; y -= .13) { c.fillStyle = S.dark; c.fillRect(F, y, w, .028); c.fillStyle = S.on; c.globalAlpha *= .55; c.fillRect(F, y + .028, w, .02); c.globalAlpha /= .55; }
    c.fillStyle = S.dark; c.fillRect(F, b - .1, w, .1); R(c, .4, b - .07, .2, .04, .02, S.pale); c.restore();
    const rail = (l, r, bot, f) => { c.fillStyle = f; c.beginPath(); for (const p of [[l, .05], [r, .05], [r, 1 - bot], [1 - r, 1 - bot], [1 - r, .05], [1 - l, .05], [1 - l, 1 - l], [l, 1 - l]]) c.lineTo(...p); c.closePath(); c.fill(); };
    const lit = mix(S.main, S.on, up); faded(c, up * .6, () => { c.shadowColor = S.on; c.shadowBlur = px(c) * .2; rail(.03, F - .025, F - .025, lit); });
    rail(0, F, F, S.dark); rail(.03, F - .025, F - .025, lit);
    piece(c, "doortop", o); return;
  }
  if (type === "doortop") {
    R(c, -.02, -.02, 1.04, .2, .045, S.dark); R(c, 0, -.005, 1, .09, .035, mix(S.main, S.on, o.lift ?? (o.open ? 1 : 0))); for (const x of [.1, .9]) O(c, x, .13, .025, .025, o.open ? K.door.lamp : S.mid); return;
  }
  if (type === "socket") {
    // its frame is a gauge that runs down with the battery. The battery lies in it, the same whoever is on it (Mike)
    const on = !!o.power, f = !on ? 0 : o.power >= 900 ? 1 : Math.max(0, Math.min(1, (o.level ?? o.power) / (o.max || 1)));
    if (on) bloom(c, S.on, 1); framePath(c, .02); c.fillStyle = S.bed; c.fill(); frame(c, BAND / 2, BAND, S.dark); frame(c, BAND / 2, BAND - .035, on ? S.bed : S.dim);
    if (f) { c.save(); const side = 1 - IN * 2 - BAND; c.setLineDash([(side * 4 - .1) * f, 9]); frame(c, BAND / 2, BAND - .035, S.on); c.restore(); }
    c.save(); c.translate(.485, .5); c.scale(1.35, 1.35);
    if (on) battery(c, -.015, 0, .4, o.power, o.max, o.level);
    else {
      R(c, -.235, -.128, .44, .256, .065, S.dark); R(c, .19, -.06, .06, .12, .02, S.dark); R(c, -.215, -.108, .4, .216, .05, K.slot); R(c, .18, -.042, .05, .084, .015, K.slot); bolt(c, -.015, 0, .17, S.mid);
    }
    c.restore(); return;
  }
  if (type === "lock") {
    // eight-sided and steel. The key goes straight in, so you see it end on, and turns the middle of the lock with it.
    // `lit`: how much of the light is on, `turn`: how far the key has turned
    const k = o.lit ?? (o.inside || o.on ? 1 : 0), turn = o.turn ?? (o.inside ? 1 : 0), M = K.steel, m = BAND / 2;
    bloom(c, S.on, k, CUT); framePath(c, .02, CUT); c.fillStyle = S.bed; c.fill();
    frame(c, m, BAND + .02, M.side, CUT); frame(c, m, BAND - .015, M.rim, CUT); frame(c, m + .008, .062, S.dim, CUT); faded(c, k, () => { frame(c, m + .008, .062, S.on, CUT); faded(c, o.stood || 0, () => frame(c, BAND + .012, .03, S.on, CUT)); });
    O(c, .5, .5, .25, .25, M.side); O(c, .5, .5, .23, .23, S.dim); faded(c, k, () => O(c, .5, .5, .23, .23, S.on));
    c.translate(.5, .5); c.rotate(soft(turn) * Math.PI / 2); if (o.inside) c.scale(1.12, 1.12); O(c, 0, 0, .178, .178, M.side); O(c, 0, 0, .162, .162, o.inside ? M.turned : M.barrel);
    if (!o.inside) { O(c, 0, -.045, .054, .054, K.slot); P(c, [[-.025, -.03], [.025, -.03], [.046, .1], [-.046, .1]], K.slot); return; }
    R(c, -.062, -.15, .124, .3, .055, K.key.edge); R(c, -.04, -.128, .08, .256, .036, K.key.face); R(c, -.04, -.128, .032, .256, .016, K.key.shine); O(c, 0, 0, .058, .058, K.key.edge); O(c, 0, 0, .036, .036, K.key.face); return;
  }
  if (type === "crate") {
    // a plastic storage tote
    R(c, .1, .16, .82, .8, .07, K.shadow); R(c, .08, .06, .84, .86, .08, K.crate.side); R(c, .08, .06, .84, .56, .08, K.crate.rim); R(c, .16, .13, .68, .42, .05, K.crate.top);
    R(c, .37, .7, .26, .1, .05, K.crate.grip); for (const x of [.17, .77]) R(c, x, .66, .06, .22, .02, K.crate.rib); return;
  }
  if (type === "belt" && o.col >= 0) {
    // a powered belt: dim and still while it's off, bright with a small bloom while it runs
    const k = o.run ?? (o.open ? 1 : 0), at = o.icon ? 0 : (((o.roll ?? 0) % 1 + 1) % 1) * .333; c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]);
    const rails = (w, f) => { c.fillStyle = f; for (const s of [-1, 1]) c.fillRect(-.506, s * .405 - w / 2, 1.012, w); };
    faded(c, .22 * k, () => rails(.2, S.on)); rails(.09, mix(S.railOff, S.main, k)); c.fillStyle = K.belt.bed; c.fillRect(-.506, -.36, 1.012, .72);
    c.beginPath(); c.rect(-.506, -.36, 1.012, .72); c.clip();
    for (let i = -2; i < 3; i++) { const x = i * .333 + at, pts = [[x - .07, -.2], [x + .07, 0], [x - .07, .2]]; for (const [w, a] of [[.24, .16], [.15, .3]]) faded(c, a * k, () => line(c, pts, w, S.on)); line(c, pts, .075, mix(S.arrow, S.on, k)); }
    return;
  }
  if (type === "belt") {
    const at = o.icon ? 0 : (((o.roll ?? t * .5) % 1 + 1) % 1) * .333;
    c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]); c.fillStyle = K.belt.edge; for (const y of [-.45, .35]) c.fillRect(-.506, y, 1.012, .1); c.fillStyle = K.belt.bed; c.fillRect(-.506, -.36, 1.012, .72);
    c.beginPath(); c.rect(-.506, -.36, 1.012, .72); c.clip(); for (let i = -2; i < 3; i++) { const x = i * .333 + at; line(c, [[x - .07, -.2], [x + .07, 0], [x - .07, .2]], .075, K.belt.arrow); } return;
  }
  if (type === "battery") { const y = .5 + Math.sin(t * 2.2) * .02; O(c, .5, .78, .32, .06, K.shadow); battery(c, .485, y, .7, o.power, o.max || o.power); return; }
  if (type === "key") { O(c, .5, .86, .2, .05, K.shadow); key(c, .5, .47, 1); return; }
  if (type === "cell") { R(c, .08, .24, .84, .58, .1, K.cell.frame); R(c, .11, .27, .78, .52, .08, o.power ? S.main : K.cell.empty); battery(c, .485, .53, .6, o.power, o.max, o.level); return; }
  if (type === "wall") {
    // one block of wall on its own, for the editor's tools; walls in a level are drawn by the room
    const M = K.room; R(c, .06, .06, .88, .88, .05, M.capSide); R(c, .06, .06, .88, .42, .05, M.cap); R(c, .1, .45, .8, .45, .02, M.mortar);
    for (const [x, y, w] of [[.11, .47, .37], [.5, .47, .39], [.11, .62, .17], [.3, .62, .38], [.7, .62, .19], [.11, .77, .37], [.5, .77, .39]]) R(c, x, y, w, .12, .01, M.bricks[1]);
    return;
  }
  if (type === "gate") {
    // an old piece, only in levels people shared: bars that come down for good at the turn on the sign
    const shut = o.left <= 0, G = K.gate; for (const x of [0, .88]) R(c, x, 0, .12, 1, .03, G.bar);
    for (let i = 0; i < 4; i++) R(c, .19 + i * .175, .2, .09, shut ? .78 : .12, .03, shut ? G.shut : G.bar);
    R(c, .1, 0, .8, .26, .05, G.sign); if (o.tlabel) T(c, o.tlabel, .5, .13, .2, G.signText); return;
  }
  if (type === "start") { c.setLineDash([.07, .06]); ring(c, .5, .5, .34, .32, .03, K.start); c.setLineDash([]); }
}
// a plate sinks and rises instead of jumping; one not drawn lately (another level) starts where it should be
const presses = new Map();
const press = (ctx, x, y, on) => {
  const id = ctx.canvas.id + "," + Math.round(x) + "," + Math.round(y), t = performance.now(), to = on ? 1 : 0, q = presses.get(id);
  if (!q || t - q.t > 400) { presses.set(id, { k: to, t }); return to; }
  const d = (t - q.t) / 85; q.k = to > q.k ? Math.min(to, q.k + d) : Math.max(to, q.k - d); q.t = t; return q.k;
};
export const late = (ctx, x, y, s, k) => unit(ctx, x, y, s, (c) => lateLabel(c, T, k));
export const tile = (ctx, type, x, y, s, o = {}) => unit(ctx, x, y, s, (c) => piece(c, type, { ...o, now: performance.now() / 1000, press: type === "plate" && ctx.canvas.id === "board" ? press(ctx, x, y, o.on) : undefined }));
// ---------- the robot ----------
// A robot seen from the front, in the middle of its square. Only its paint takes the color of the moment; its face and
// chest are screens. The light on the antenna is on for the one you're moving: it glows, but never changes size (Mike)
const outline = new Path2D("M.345 .235H.655Q.785 .235 .785 .365V.46H.8Q.85 .46 .85 .51V.58Q.85 .63 .8 .63H.785V.68Q.785 .81 .655 .81H.345Q.215 .81 .215 .68V.63H.2Q.15 .63 .15 .58V.51Q.15 .46 .2 .46H.215V.365Q.215 .235 .345 .235Z");
const SIZE = .93; // a little smaller than its drawing, so a pressed plate shows all round it
const inner = (c) => { c.translate(.5, .5); c.scale(SIZE, SIZE); c.translate(-.5, -.5); };
// the eyes slide to where it's going
const eyes = new Map();
function eyesOf(o) {
  const [ex, ey] = { up: [0, -1], left: [-1, 0], right: [1, 0] }[o.face] || [0, 0]; if (o.who == null) return [ex, ey];
  const now = performance.now(), q = eyes.get(o.who); if (!q || now - q.t > 400) { eyes.set(o.who, { x: ex, y: ey, t: now }); return [ex, ey]; }
  const k = 1 - Math.exp(-(now - q.t) / 45); q.x += (ex - q.x) * k; q.y += (ey - q.y) * k; q.t = now; return [q.x, q.y];
}
// a Z, for waiting: on a robot's face and on the timeline
const zed = (c, x, y, w, h, lw, col) => { c.lineCap = c.lineJoin = "round"; c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x - w / 2, y - h / 2); c.lineTo(x + w / 2, y - h / 2); c.lineTo(x - w / 2, y + h / 2); c.lineTo(x + w / 2, y + h / 2); c.stroke(); };
// o: hue, face, who (so its eyes can slide), live, show (the number on its chest), keys, batts, max, alpha, crushed, out (its eyes are crosses),
// small (no chest or hands, for the timeline and level cards)
export const robot = (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => {
  const B = K.robot, col = (d) => `hsl(${o.hue}, ${B.sat}%, ${B.light + d}%)`, [ex, ey] = eyesOf(o), top = .145;
  c.globalAlpha *= o.alpha ?? 1;
  if (o.crushed) { c.translate(-.1, .29); c.scale(1.2, .5); }
  if (o.small) { c.translate(-.09, -.01); c.scale(1.12, 1.12); } else inner(c);
  if (o.live) { const r = o.small ? .2 : .25, g = c.createRadialGradient(.5, top, 0, .5, top, r); g.addColorStop(0, `rgba(${B.glow},${B.glowing})`); g.addColorStop(.45, `rgba(${B.glow},.22)`); g.addColorStop(1, `rgba(${B.glow},0)`); c.fillStyle = g; c.fillRect(.5 - r, top - r, r * 2, r * 2); }
  R(c, .15, .46, .14, .17, .05, col(-18)); R(c, .71, .46, .14, .17, .05, col(-18)); R(c, .475, top, .05, .14, .02, B.metal);
  O(c, .5, top, .05, .05, o.live ? B.lamp : col(10));
  R(c, .215, .235, .57, .575, .13, col(-16)); R(c, .215, .235, .57, .54, .13, col(2)); R(c, .27, .29, .46, .185, .075, B.face);
  for (const s of [-1, 1]) {
    const x = .5 + s * .1 + ex * .055, y = .3825 + ey * .03; const z = o.doze ?? 0;
    // waiting: the eyes shut and turn into Zs, which nod once for every turn waited
    if (!o.crushed && !o.out) { const h = .09 * Math.max(0, 1 - z * 2); if (h > .005) R(c, x - .032, y - h / 2, .064, h, Math.min(.032, h / 2), B.eyes); if (z > .5) zed(c, .5 + s * .105, .3825 - .018 * (o.nod ?? 0), .125, .115 * (z * 2 - 1) * (1 + .15 * (o.nod ?? 0)), .034, B.eyes); continue; }
    c.save(); c.translate(x, y); c.scale(.42, 1); for (const q of [-1, 1]) line(c, [[-.07, -.055 * q], [.07, .055 * q]], .035, B.eyes); c.restore();
  }
  if (o.small) return;
  R(c, .27, .505, .46, .225, .05, B.face); if (o.show != null) digits(c, digitsOf(o.show), .5, .6175, .165, K.screen.lit, K.screen.unlit);
  // a battery is always in the one hand and a key in the other, whichever way it's going (Mike)
  // Near a portal it holds them in front of itself, low enough to read its chest (`tuck`, 0 to 1)
  const tuck = o.tuck ?? 0, held = (n, side, x, y, draw) => { if (!(n > 0)) return; const k = 1 - .2 * tuck; c.save(); c.translate(x + (.5 + side * .07 - x) * tuck, y + (.79 - y) * tuck); c.scale(k, k); if (side < 0) c.rotate(-1.4 * tuck); draw(); c.restore(); R(c, .5 + side * .21 - .04, .64 + .06 * tuck, .08, .1, .035, col(-18)); };
  held(o.batts, 1, .92, .7, () => battery(c, 0, 0, .36, o.batts, o.max)); held(o.keys, -1, .11, .64, () => key(c, 0, 0, .52, -.12));
});
// A portal looks the same all the time it's open and nothing about it pulses or fades (Mike, twice); only its rim wavers,
// slowly, and wavy rings sink away in it (rings.js), as in a locker. Nobody is ever seen inside one (Mike): once someone has
// gone in, it melts into flat goo you can walk on (goo.js). k: how far along that is, 0 to 1; o: whoever still stands on it
// because time jumps straight back to t=0 with them. They're over all of it, its rim too (Mike)
export const closedPortal = (ctx, x, y, s, k, seed, o, drops = 1) => unit(ctx, x, y, s, (c) => {
  melt(c, () => PR, K.portal.goo, k, seed, () => { const t = performance.now() / 1000; portalHole(c, t); portalEdge(c, t); }, false, drops); if (o) robot(c, 0, 0, 1, o);
});
// One that ran on power doesn't melt: its aperture slams shut and burns out, and what's left blocks the way for good (Mike)
export const burntPortal = (ctx, x, y, s, ms, seed, col) => unit(ctx, x, y, s, (c) => {
  if (ms >= SLAM_MS) return wreck(c, ms, 25, K.portal.wreck, PR + .03);
  const t = performance.now() / 1000, on = 1 - (Math.max(0, ms) / SLAM_MS) ** 1.7; portalSeat(c, K.sets[col], 1); portalHole(c, t); portalEdge(c, t); aperture(c, on, PR + .03, K.portal.hatch);
});
export const burntSparks = (ctx, x, y, s, ms, seed) => unit(ctx, x, y, s, (c) => sparks(c, ms, seed));
// Someone going into a portal that closes behind them: over the whole of it, they drop down the hole at the end of the step
// (k: how much of it has gone by), so they're gone before it melts or burns out. (dx, dy): where they are, in tiles from its middle
export const intoPortal = (ctx, x, y, s, dx, dy, k, o) => unit(ctx, x, y, s, (c) => {
  const q = Math.max(0, (k - .55) / .45), z = 1 - q * q; if (z <= .02) return;
  c.translate(.5 + dx, .5 + dy); c.scale(z, z); c.translate(-.5, -.5); robot(c, 0, 0, 1, o);
});
// where someone had to go, when they went another way: a see-through robot with a dashed edge
export const ghost = (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => {
  robot(c, 0, 0, 1, { ...o, alpha: .3 * o.alpha });
  inner(c); c.globalAlpha = .9 * o.alpha; c.strokeStyle = "#fff"; c.lineWidth = .035; c.setLineDash([.09, .06]); c.stroke(outline); c.setLineDash([]);
});
// Where a past self is going. It hasn't happened yet, so it's no mark on the floor: a thin line that wavers like a
// portal's rim, in the colors its robot will have on the way (Mike: "general principle of rainbow"). It starts under its
// robot and fades toward its far end. `pts`: [x, y, turns lived], in tiles. `over`: squares with something set in the
// floor, which it runs under. `others`: where the other robots are; it breaks off round them, so it's never taken for theirs
// From where you've knocked it off course on (a fourth number in `pts`, 1 from there), it goes back and forth between red and its own colors (Mike)
export function future(ctx, s, pts, over, colorOf, others, red) {
  const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), path = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) { // round the corners
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], to = (q) => { const d = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1; return lerp(b, q, Math.min(.3, d / 2) / d); }, u = to(a), v = to(c);
    for (let k = 0; k <= 6; k++) path.push(lerp(lerp(u, b, k / 6), lerp(b, v, k / 6), k / 6));
  }
  path.push(pts.at(-1)); const Q = []; let far = 0; // every .06 of a tile: where, which way is sideways, how far along
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 1e-6) continue; const n = Math.max(1, Math.round(d / .06));
    for (let k = 0; k < n; k++) Q.push({ p: lerp(a, b, k / n), n: [-(b[1] - a[1]) / d, (b[0] - a[0]) / d], d: far + d * k / n }); far += d;
  }
  if (Q.length < 2) return;
  // where it goes back over its own way only the first pass shows
  const seen = new Map(); let run = -1, was = false, stop = far;
  for (const q of Q) { q.red = q.p[3] > .3; const id = Math.round(q.p[0] * 5) + "," + Math.round(q.p[1] * 5) + q.red, n = seen.get(id); q.off = n != null && q.d - n > .6; if (n == null) seen.set(id, q.d); if (!q.off && (was || run < 0)) run = q.d; was = q.off; q.along = q.d - run; q.show = others.reduce((k, [x, y]) => k * Math.min(1, Math.max(0, (Math.hypot(q.p[0] - x, q.p[1] - y) - .56) / .22)), 1) * (1 - (q.red ? .1 : .72) * Math.min(1, q.d / Math.max(3, far))) * Math.min(1, (far - q.d) / .5 + .05); }
  for (let i = Q.length - 1; i >= 0; i--) { if (Q[i].off) stop = Q[i].d; Q[i].left = stop - Q[i].d; }
  const t = performance.now() / 1000, F = K.future, beat = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : .5 - .5 * Math.cos(t * 5);
  unit(ctx, 0, 0, s, (c) => {
    c.beginPath(); c.rect(-9, -9, 99, 99); for (const [x, y, type] of over) if (type === "plate") { c.moveTo(x + .93, y + .53); c.ellipse(x + .5, y + .53, .43, .41, 0, 0, 7); } else c.rect(x + .05, y + .05, .9, .9); c.clip("evenodd");
    c.lineCap = "butt"; c.lineJoin = "round";
    for (const [amp, k, sp, w, a, white] of [[.045, 6, 2.6, .12, F.soft], [.05, 6, 2.6, .042, F.line], [.055, 8, 3.4, .013, F.core, true]]) {
      const at = (q) => { const o = amp * Math.min(1, q.along / .5, q.left / .3 + .1) * (Math.sin(q.d * k - t * sp) * .6 + Math.sin(q.d * (k + 3) - t * sp * 1.4) * .4); return [q.p[0] + q.n[0] * o, q.p[1] + q.n[1] * o]; };
      c.lineWidth = w;
      for (let i = 0; i < Q.length - 1; i += 3) { const q = Q[i]; if (q.off || !q.show) continue; c.strokeStyle = white ? "#fff" : colorOf(q.p[2]); c.globalAlpha = a * q.show; c.beginPath(); c.moveTo(...at(q)); for (let j = i + 1; j <= Math.min(i + 3, Q.length - 1) && !Q[j].off; j++) c.lineTo(...at(Q[j])); c.stroke(); if (q.red) { c.strokeStyle = red; const glow = w > .1; c.globalAlpha = Math.min(1, a * (glow ? 1 : 1.3)) * q.show * beat; if (!white) { c.lineWidth = glow ? w : w * 1.6; c.stroke(); c.lineWidth = w; } } }
    }
  });
}
// A small sign for something that happened, on a row of the timeline, `h` high and markWidth times as wide. They're
// drawn here on their own, so they stay simple and readable at 12 pixels. A plain battery or key was picked up; with
// an arrow down into a slot of its color it was put in, and with one up out of it, taken out
export const LOCKER = 3; // the "color" of a sign for a locker: its own green
export const markWidth = (kind) => (/In$|Out$/.test(kind) ? 1.6 : 1);
export const mark = (ctx, x, y, h, kind, col) => unit(ctx, x, y, h, (c) => {
  const S = col === LOCKER ? { ...K.sets[0], main: K.locker.rim[1], on: K.locker.rim[1] } : K.sets[col] ?? K.sets[0], what = kind.replace(/In$|Out$/, "");
  const thing = (x, y, u) => {
    c.save(); c.translate(x, y); c.scale(u, u);
    if (what === "batt") { R(c, -.5, -.32, .92, .64, .14, K.slot); R(c, .4, -.15, .14, .3, .05, K.slot); R(c, -.38, -.2, .68, .4, .06, K.battery.charge); }
    else {
      c.lineCap = c.lineJoin = "round";
      for (const [w, col] of [[.3, K.slot], [.17, K.key.face]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(-.24, 0, .17, 0, 7); c.moveTo(-.07, 0); c.lineTo(.42, 0); c.lineTo(.42, .2); c.moveTo(.2, 0); c.lineTo(.2, .16); c.stroke(); }
    }
    c.restore();
  };
  if (kind === "wait") { zed(c, .5, .5, .8, .8, .5, K.sign.waitEdge); zed(c, .5, .5, .8, .8, .24, K.sign.wait); } // always white (Mike); the thin dark edge keeps it readable on yellow
  else if (kind === "crate") { R(c, .06, .06, .88, .88, .16, K.crate.grip); R(c, .15, .15, .7, .7, .08, K.crate.rim); c.strokeStyle = K.crate.grip; c.lineWidth = .11; c.beginPath(); c.moveTo(.22, .22); c.lineTo(.78, .78); c.moveTo(.78, .22); c.lineTo(.22, .78); c.stroke(); }
  else if (kind === "portal") { O(c, .5, .5, .5, .5, K.slot); O(c, .5, .5, .43, .43, K.portal.rim[1]); O(c, .5, .5, .25, .25, K.portal.hole); }
  else if (kind === what) thing(.5, .5, .95);
  else {
    // the item, then an arrow and the slot it goes into or comes out of
    R(c, 0, 0, 1.6, 1, .24, K.sign.edge); R(c, .065, .065, 1.47, .87, .18, K.sign.back); thing(.48, .5, .74);
    const up = kind.endsWith("Out"), tip = up ? .17 : .63, tail = up ? .63 : .17, d = up ? .2 : -.2;
    c.strokeStyle = K.sign.held(S); c.lineWidth = .13; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(1.22, tail); c.lineTo(1.22, tip); c.moveTo(1.02, tip + d); c.lineTo(1.22, tip); c.lineTo(1.42, tip + d); c.stroke();
    R(c, .97, .75, .5, .14, .05, K.sign.held(S));
  }
});
