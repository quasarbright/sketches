// The art, drawn in code: the room with its brick walls, one drawing per piece, the robot, and the time
// screen on the wall. Everything is drawn in tile units: a tile is 1 × 1 with its top left at (0, 0).
// Every color comes from look.js.
import { K, STAND } from "./look.js?v=1798012845";

const rnd = (x, y, k = 0) => { let n = (x * 374761393 + y * 668265263 + k * 982451653) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const R = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const O = (c, x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry ?? rx, 0, 0, 7); c.fill(); };
const P = (c, pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
const line = (c, pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
const ring = (c, x, y, rx, ry, w, col, a = 0, b = Math.PI * 2) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(x, y, rx, ry, 0, a, b); c.stroke(); };
const T = (c, str, x, y, size, col, al = "center") => { c.save(); c.translate(x, y); c.scale(.01, .01); c.fillStyle = col; c.font = `700 ${size * 100}px "Space Grotesk", system-ui, sans-serif`; c.textAlign = al; c.textBaseline = "middle"; c.fillText(str, 0, size * 5); c.restore(); };
const ANG = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
const unit = (ctx, x, y, s, fn) => { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); fn(ctx); ctx.restore(); };

// ---------- small parts ----------
function key(c, x, y, u, ang = .5) {
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(u, u);
  const go = (w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.arc(0, -.22, .15, 0, 7); c.moveTo(0, -.06); c.lineTo(0, .38); c.moveTo(0, .36); c.lineTo(.14, .36); c.moveTo(0, .2); c.lineTo(.12, .2); c.stroke(); };
  go(.2, K.key.edge); go(.11, K.key.face); c.restore();
}
const hole = (c, x, y, u, f) => { O(c, x, y - u * .2, u * .3, u * .3, f); P(c, [[x - u * .13, y - u * .1], [x + u * .13, y - u * .1], [x + u * .24, y + u * .5], [x - u * .24, y + u * .5]], f); };
const infinity = (c, x, y, rx, ry, f, w) => { c.strokeStyle = f; c.lineWidth = w; c.lineJoin = "round"; c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, q = 1 + Math.sin(a) ** 2; c.lineTo(x + rx * Math.cos(a) / q, y + ry * Math.sin(a) * Math.cos(a) / q * 1.6); } c.closePath(); c.stroke(); };
const bolt = (c, x, y, h, f) => P(c, [[x + h * .1, y - h / 2], [x - h * .26, y + h * .08], [x - h * .02, y + h * .08], [x - h * .1, y + h / 2], [x + h * .26, y - h * .1], [x + h * .02, y - h * .1]], f);
// a battery: gold end with a bolt on it, a nub at the other, and the turns it has left in between
function battery(c, x, y, w, n, max, level = n) {
  const B = K.battery, h = w * .54, l = x - w / 2, t = y - h / 2, cap = w * .23, f = n >= 900 ? 1 : Math.max(0, Math.min(1, level / (max || 1)));
  R(c, l - .035, t - .035, w + .07, h + .07, .085, B.case); R(c, l + w + .01, y - h * .24, .075, h * .48, .025, B.case);
  R(c, l + w, y - h * .17, .055, h * .34, .015, B.tip); R(c, l, t, w, h, .06, B.body);
  c.save(); c.beginPath(); c.roundRect(l, t, w, h, .06); c.clip(); c.fillStyle = B.gold; c.fillRect(l, t, cap, h); c.fillStyle = B.body; c.fillRect(l + cap, t, w * .03, h);
  const wx = l + cap + w * .03, ww = w - cap - w * .03; if (f > 0) { c.fillStyle = B.charge; c.fillRect(wx, t, ww * f, h); c.fillStyle = B.shine; c.fillRect(wx, t, ww * f, h * .2); }
  bolt(c, l + cap / 2, y, h * .72, B.body); c.restore();
  const cx = wx + ww / 2;
  // white with a dark edge, so it reads on green and black alike
  if (n >= 900) { infinity(c, cx, y, ww * .36, h * .42, B.textEdge, h * .3); infinity(c, cx, y, ww * .36, h * .42, B.text, h * .13); return; }
  c.save(); c.translate(cx, y); c.scale(.01, .01); c.font = `700 ${h * 88}px "Space Grotesk", system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round"; c.lineWidth = h * 26; c.strokeStyle = B.textEdge; c.strokeText(n, 0, h * 5); c.fillStyle = B.text; c.fillText(n, 0, h * 5); c.restore();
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
export function room(ctx, L, s, ox, oy, b) { unit(ctx, ox, oy, s, (c) => paintRoom(c, L, b)); }
function paintRoom(c, L, b) {
  const M = K.room;
  if (b) { c.fillStyle = M.outside; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); }
  const open = [], isOpen = (x, y) => !wallAt(L, x, y); eachTile(L, { x0: 0, y0: 0, x1: L.w, y1: L.h }, (x, y) => { if (isOpen(x, y)) open.push([x, y]); });
  // solid wherever a wall sits between two rooms, or has rooms all round it, so no gaps show
  const ray = (x, y, dx, dy) => { for (x += dx, y += dy; x >= 0 && y >= 0 && x < L.w && y < L.h; x += dx, y += dy) if (isOpen(x, y)) return true; return false; };
  const fill = []; eachTile(L, { x0: 0, y0: 0, x1: L.w, y1: L.h }, (x, y) => { if (!isOpen(x, y) && ((isOpen(x - 1, y) && isOpen(x + 1, y)) || (isOpen(x, y - 1) && isOpen(x, y + 1)) || (ray(x, y, 1, 0) && ray(x, y, -1, 0) && ray(x, y, 0, 1) && ray(x, y, 0, -1)))) fill.push([x, y]); });
  const around = (l, t, r, bot, f) => { c.fillStyle = f; for (const [x, y] of [...open, ...fill]) c.fillRect(x - l, y - t, 1 + l + r, 1 + t + bot); };
  const top = BRICK + CAP;
  around(CAP + .02, top, CAP + .14, CAP + .34, M.drop); around(CAP + .03, top + .03, CAP + .03, CAP + .25, M.capEdge); around(CAP, top, CAP, CAP + .22, M.capSide); around(CAP + .03, top + .03, CAP + .03, CAP + .03, M.capEdge); around(CAP, top, CAP, CAP, M.cap);
  c.fillStyle = M.cap; for (const [x, y] of fill) c.fillRect(x - .01, y - .01, 1.02, 1.02);
  // brick, wherever there's floor below
  eachTile(L, { x0: 0, y0: 0, x1: L.w, y1: L.h }, (x, y) => {
    if (isOpen(x, y) || !isOpen(x, y + 1)) return;
    const y0 = y + 1 - BRICK, h = (BRICK - .08) / 4; c.fillStyle = M.mortar; c.fillRect(x - .002, y0, 1.004, BRICK);
    c.save(); c.beginPath(); c.rect(x, y0, 1, BRICK); c.clip();
    for (let k = 0; k < 4; k++) for (let i = -1; i < 3; i++) { const X = x + i * .5 + (k % 2 ? .25 : 0), v = rnd(Math.round(X * 4), y, k); c.fillStyle = M.bricks[v < .3 ? 0 : v < .6 ? 1 : 2]; c.fillRect(X + .012, y0 + k * h + .012, .476, h - .024); }
    c.restore(); c.fillStyle = M.foot; c.fillRect(x - .002, y + .92, 1.004, .08); c.fillStyle = M.brickShade; c.fillRect(x - .002, y0, 1.004, .05);
  });
  for (const [x, y] of open) { c.fillStyle = (x + y) % 2 ? M.floor : M.floorAlt; c.fillRect(x, y, 1.003, 1.003); c.fillStyle = M.seam; c.fillRect(x, y + .985, 1, .015); c.fillRect(x + .985, y, .015, 1); }
  for (const [x, y] of open) { c.fillStyle = M.wallShade; if (!isOpen(x, y - 1)) c.fillRect(x, y, 1, .13); if (!isOpen(x - 1, y)) c.fillRect(x, y, .11, 1); }
  // a light edge along the top of the walls, so the cap reads as higher than the floor
  c.fillStyle = M.capLight;
  for (const [x, y] of open) { if (!isOpen(x - 1, y)) c.fillRect(x - .05, y - (isOpen(x - 1, y - 1) ? 0 : isOpen(x, y - 1) ? 0 : BRICK), .05, 1 + (isOpen(x, y - 1) ? 0 : BRICK)); if (!isOpen(x + 1, y)) c.fillRect(x + 1, y - (isOpen(x, y - 1) ? 0 : BRICK), .05, 1 + (isOpen(x, y - 1) ? 0 : BRICK)); const l = isOpen(x - 1, y) ? 0 : .05, w = 1 + l + (isOpen(x + 1, y) ? 0 : .05); if (!isOpen(x, y + 1)) c.fillRect(x - l, y + 1, w, .05); if (!isOpen(x, y - 1)) c.fillRect(x - l, y - BRICK - .05, w, .05); }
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
export function wallClock(ctx, L, s, t, back) {
  const D = K.screen, q = clockOf(L); if (!q) return;
  unit(ctx, 0, 0, s, (c) => {
    const h = .54, small = q.w < 1.2; R(c, q.x - q.w / 2, q.y - h / 2 + .04, q.w, h, .09, K.shadow); R(c, q.x - q.w / 2, q.y - h / 2, q.w, h, .09, D.frame); R(c, q.x - q.w / 2 + .05, q.y - h / 2 + .05, q.w - .1, h - .1, .055, D.glass);
    if (back) { c.fillStyle = D.backGlass; c.beginPath(); c.roundRect(q.x - q.w / 2 + .05, q.y - h / 2 + .05, q.w - .1, h - .1, .055); c.fill(); }
    const lit = back ? D.backLit : D.lit, str = String(t); if (small) { digits(c, str, q.x, q.y, .27, lit, D.unlit); return; }
    // the "t=" in plain type, the number in lit bars
    const h2 = .3, wide = str.length * h2 * .52 + (str.length - 1) * h2 * .27, all = .47 + wide; T(c, "t=", q.x - all / 2, q.y - .005, .4, lit, "left"); digits(c, str, q.x + all / 2 - wide / 2 + .02, q.y, h2, lit, D.unlit);
  });
}

// ---------- pieces ----------
// a portal: a dark hole with a burning purple edge, the same whether or not someone's in it
const PR = .385;
const portalHole = (c) => {
  const g = c.createRadialGradient(.5, .5, PR, .5, .5, .5); g.addColorStop(0, `rgba(${K.portal.glow},.55)`); g.addColorStop(1, `rgba(${K.portal.glow},0)`);
  O(c, .5, .5, .5, .5, g); O(c, .5, .5, PR, PR, K.portal.hole);
};
const portalEdge = (c, t) => {
  // tongues that lick around the rim, each layer going its own way
  const lick = (r, amp, w, col, k, sp) => { c.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2, q = r + amp * (Math.sin(a * k + t * sp) * .6 + Math.sin(a * (k + 4) - t * sp * 1.4) * .4); c.lineTo(.5 + Math.cos(a) * q, .5 + Math.sin(a) * q); } c.closePath(); c.strokeStyle = col; c.lineWidth = w; c.lineJoin = "round"; c.stroke(); };
  lick(PR + .012, .022, .085, K.portal.rim[0], 5, 2.6); lick(PR + .004, .017, .05, K.portal.rim[1], 7, -3.2); lick(PR - .004, .01, .02, K.portal.rim[2], 6, 3.8);
};
function piece(c, type, o) {
  const S = K.sets[Math.max(0, o.col ?? 0)], t = o.now;
  if (type === "portal") {
    portalHole(c); if (o.tlabel && !o.sealed) { c.globalAlpha = o.labelAlpha ?? 1; T(c, o.tlabel, .5, .515, .27, K.portal.text); c.globalAlpha = 1; } portalEdge(c, t); return;
  }
  if (type === "goal") {
    // the way out: a doorway full of daylight, under an exit sign
    R(c, .04, .03, .92, .94, .06, K.exit.frame); P(c, [[.16, .97], [.16, .34], [.84, .34], [.84, .97]], K.exit.light[0]); P(c, [[.27, .97], [.27, .43], [.73, .43], [.73, .97]], K.exit.light[1]); P(c, [[.36, .97], [.36, .52], [.64, .52], [.64, .97]], K.exit.light[2]);
    T(c, "EXIT", .5, .19, .235, K.exit.sign); return;
  }
  if (type === "plate") {
    // a big floor button
    c.translate(0, STAND.plate);
    O(c, .5, .56, .43, .39, K.plate.side); O(c, .5, .52, .43, .39, K.plate.rim);
    const k = o.press ?? (o.on ? 1 : 0), y = .44 + k * .09; O(c, .5, .53, .34, .3, S.dark); O(c, .5, y, .34 - k * .02, .3 - k * .03, k > .5 ? S.main : S.mid); O(c, .5, y - .025 * (1 - k), .24 + k * .05, .19 + k * .05, S.on); return;
  }
  if (type === "door") {
    // a shutter that rolls up into the box above it: `up` is 0 shut, 1 open
    const up = o.lift ?? (o.open ? 1 : 0), b = .97 - .81 * up;
    c.fillStyle = K.door.sill; c.fillRect(0, 0, 1.003, 1); c.fillStyle = K.door.way; c.fillRect(.08, .1, .84, .9);
    c.fillStyle = K.door.shade; c.fillRect(.08, b, .84, Math.min(.12, 1 - b));
    for (const x of [0, .92]) { c.fillStyle = K.door.post; c.fillRect(x, 0, .083, 1); c.fillStyle = K.door.postLight; c.fillRect(x + .025, 0, .03, 1); }
    c.save(); c.beginPath(); c.rect(.08, .04, .84, b - .04); c.clip(); c.fillStyle = S.mid; c.fillRect(.08, 0, .84, 1);
    for (let y = b - .16; y > -.1; y -= .13) { c.fillStyle = S.dark; c.fillRect(.08, y, .84, .028); c.fillStyle = S.on; c.globalAlpha *= .55; c.fillRect(.08, y + .028, .84, .02); c.globalAlpha /= .55; }
    c.fillStyle = S.dark; c.fillRect(.08, b - .1, .84, .1); R(c, .4, b - .07, .2, .04, .02, S.pale); c.restore();
    piece(c, "doortop", o); return;
  }
  if (type === "doortop") {
    R(c, -.02, -.02, 1.04, .2, .045, S.dark); R(c, 0, -.005, 1, .09, .035, S.main); for (const x of [.1, .9]) O(c, x, .13, .025, .025, o.open ? K.door.lamp : S.mid); return;
  }
  if (type === "socket") {
    // a plate set flat in the floor with a battery-shaped hollow; with a battery in, the plate lights up
    const on = !!o.power;
    if (on) { const k = .55 + Math.sin(t * 3) * .12, g = c.createRadialGradient(.5, .5, .38, .5, .5, .66); g.addColorStop(0, S.on); g.addColorStop(1, S.on + "00"); c.save(); c.globalAlpha *= k; c.fillStyle = g; c.fillRect(-.16, -.16, 1.32, 1.32); c.restore(); }
    R(c, .07, .07, .86, .86, .13, on ? S.main : S.rim); R(c, .115, .115, .77, .77, .095, on ? S.on : S.bed);
    for (const [x, y] of [[.19, .19], [.81, .19], [.19, .81], [.81, .81]]) O(c, x, y, .028, .028, S.main);
    if (on) { battery(c, .465, .5, .56, o.power, o.max, o.level); return; }
    const l = .185, w = .56, h = .3024, y = .5 - h / 2; R(c, l - .02, y - .02, w + .04, h + .04, .075, S.dark); R(c, l + w, .5 - .07, .07, .14, .02, S.dark); R(c, l, y, w, h, .06, K.slot);
    c.fillStyle = K.battery.tip; c.fillRect(l + .02, .5 - .08, .035, .16); c.fillRect(l + w - .055, .5 - .055, .035, .11); bolt(c, l + w / 2, .5, .24, S.mid); return;
  }
  if (type === "lock") {
    R(c, .07, .13, .86, .84, .1, K.lock.side); R(c, .07, .05, .86, .82, .1, K.lock.face); R(c, .14, .12, .72, .68, .07, S.mid);
    O(c, .5, .46, .26, .25, S.dark); if (o.inside) key(c, .5, .43, .62, 0); else hole(c, .5, .44, .42, K.lock.hole); return;
  }
  if (type === "crate") {
    // a plastic storage tote
    R(c, .1, .16, .82, .8, .07, K.shadow); R(c, .08, .06, .84, .86, .08, K.crate.side); R(c, .08, .06, .84, .56, .08, K.crate.rim); R(c, .16, .13, .68, .42, .05, K.crate.top);
    R(c, .37, .7, .26, .1, .05, K.crate.grip); for (const x of [.17, .77]) R(c, x, .66, .06, .22, .02, K.crate.rib); return;
  }
  if (type === "belt") {
    const run = !(o.col >= 0) || o.open, going = o.run ?? (run ? 1 : 0), ph = o.icon ? 0 : ((o.roll ?? t * 1.2) % 1) * .333;
    c.save(); c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]); c.fillStyle = o.col >= 0 ? S.main : K.belt.edge; c.fillRect(-.5, -.45, 1.003, .9); c.fillStyle = K.belt.bed; c.fillRect(-.5, -.36, 1.003, .72);
    c.beginPath(); c.rect(-.5, -.36, 1.003, .72); c.clip(); for (const [ink, a] of o.col >= 0 ? [[S.mid, 1], [S.on, going]] : [[K.belt.arrow, 1]]) { if (a <= 0) continue; c.globalAlpha = a; for (let i = -2; i < 3; i++) { const x = i * .333 + ph; line(c, [[x - .07, -.2], [x + .07, 0], [x - .07, .2]], .075, ink); } } c.globalAlpha = 1; c.restore(); return;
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
export const tile = (ctx, type, x, y, s, o = {}) => unit(ctx, x, y, s, (c) => piece(c, type, { ...o, now: performance.now() / 1000, press: type === "plate" && ctx.canvas.id === "board" ? press(ctx, x, y, o.on) : undefined }));
// ---------- the robot ----------
// one robot on one wheel; only its paint takes the color of the moment. Its chest and back are screens
const outline = (() => { const rects = (...rs) => { const p = new Path2D(); for (const r of rs) p.roundRect(...r); return p; }; const p = rects([.17, .07, .66, .33, .13], [.2, .4, .6, .33, .1], [.105, .45, .13, .2, .055], [.765, .45, .13, .2, .055], [.35, .69, .3, .26, .1], [.42, .37, .16, .08, .02], [.475, -.01, .05, .1, .02]); p.moveTo(.545, -.005); p.ellipse(.5, -.005, .045, .045, 0, 0, 7); return p; })();
// the same shape as one line, for a dashed edge
const edge = new Path2D("M.3 .07H.7Q.83 .07 .83 .2V.27Q.83 .4 .7 .4H.72Q.8 .4 .8 .48V.45H.84Q.895 .45 .895 .5V.6Q.895 .65 .84 .65H.8Q.8 .73 .7 .73H.65V.86Q.65 .95 .56 .95H.44Q.35 .95 .35 .86V.73H.3Q.2 .73 .2 .65H.16Q.105 .65 .105 .6V.5Q.105 .45 .16 .45H.2V.48Q.2 .4 .28 .4H.3Q.17 .4 .17 .27V.2Q.17 .07 .3 .07Z");
// o: hue, face, live (the one you're moving gets an outline), show (the number on its screens), roll (how
// far the wheel has turned), keys, batts, max, alpha, crushed, noShadow, tiny (for a level card)
export const robot = (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => {
  const B = K.robot, col = (d) => `hsl(${o.hue}, ${B.sat}%, ${B.light + d}%)`, D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[o.face] || [0, 1];
  c.globalAlpha = o.alpha ?? 1;
  if (!o.noShadow) { const a = c.globalAlpha; c.globalAlpha = a * (o.shade ?? 1); O(c, .5, .91, .3, .055, K.shadow); c.globalAlpha = a; }
  if (o.live) for (const [w, f] of [[.16, B.outline], [.07, B.halo]]) { c.strokeStyle = f; c.lineWidth = w; c.lineJoin = "round"; c.stroke(outline); }
  if (o.tiny) {
    // on a level card it's a few pixels tall, so it's one solid shape with a small face
    c.fillStyle = col(0); c.fill(outline); R(c, .35, .69, .3, .26, .1, B.tire); R(c, .28, .16, .44, .15, .06, B.face);
    for (const s of [-1, 1]) R(c, .5 + s * .1 - .045, .185, .09, .1, .03, B.eyes); return;
  }
  paintRobot(c, D, col, o);
  // a battery rides on its head, a key at its side
  const held = (k, x, y, draw) => { if (k <= 0) return; c.save(); c.translate(x, y); c.scale(k, k); draw(); c.restore(); };
  if (o.batts > 0) held(o.battsIn ?? 1, .485, -.055, () => battery(c, 0, 0, .56, o.batts, o.max));
  if (o.keys > 0) held(o.keysIn ?? 1, .84, .62, () => key(c, 0, 0, .46, .25));
});
function paintRobot(c, D, col, o) {
  const B = K.robot;
  const side = D[0] !== 0, a = (o.roll || 0) * 6;
  // the wheel: side on, spokes turn; head on, the tread runs
  if (side) {
    O(c, .5, .81, .145, .145, B.tire); O(c, .5, .81, .092, .092, B.hub); c.strokeStyle = B.metal; c.lineWidth = .028;
    for (const k of [0, 1, 2]) { const q = a + k * 1.047; c.beginPath(); c.moveTo(.5 - Math.cos(q) * .088, .81 - Math.sin(q) * .088); c.lineTo(.5 + Math.cos(q) * .088, .81 + Math.sin(q) * .088); c.stroke(); } O(c, .5, .81, .03, .03, B.tire);
  } else {
    c.save(); c.beginPath(); c.roundRect(.395, .68, .21, .275, .085); c.clip(); c.fillStyle = B.tire; c.fillRect(.38, .66, .24, .31); c.fillStyle = B.tread; const f = ((((o.roll || 0) * 12 * D[1]) % 1) + 1) % 1; for (let k = -1; k < 5; k++) c.fillRect(.425, .69 + (k + f) * .066, .15, .026); c.restore();
  }
  R(c, .105, .45, .13, .2, .055, col(-16)); R(c, .765, .45, .13, .2, .055, col(-16)); R(c, .42, .37, .16, .08, .02, B.metal);
  R(c, .2, .4, .6, .33, .1, col(-14)); R(c, .2, .4, .6, .3, .1, col(0));
  R(c, .24, .44, .52, .235, .05, K.screen.glass); if (o.show != null) digits(c, String(o.show), .5, .5575, .158, K.screen.lit, K.screen.unlit);
  R(c, .475, .01, .05, .09, .02, B.metal); O(c, .5, -.005, .045, .045, col(12));
  R(c, .17, .07, .66, .33, .13, col(-12)); R(c, .17, .07, .66, .295, .13, col(4));
  if (D[1] < 0) { for (const y of [.155, .215, .275]) R(c, .36, y, .28, .028, .014, col(-18)); return; }
  const dx = D[0] * .045; R(c, .245 + dx, .125, .51, .2, .075, B.face);
  if (o.crushed) { for (const s of [-1, 1]) for (const k of [-1, 1]) { c.strokeStyle = B.eyes; c.lineWidth = .03; c.beginPath(); c.moveTo(.5 + s * .11 - .035 * k, .185); c.lineTo(.5 + s * .11 + .035 * k, .265); c.stroke(); } return; }
  const blink = performance.now() % 3900 < 130; for (const s of [-1, 1]) R(c, .5 + s * .105 + D[0] * .095 - .034, blink ? .215 : .173 + D[1] * .012, .068, blink ? .02 : .105, .03, B.eyes);
}
// a portal someone went into: the same portal, with that self dimmed in it, standing where they always stand
export const usedPortal = (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => {
  portalHole(c); portalEdge(c, performance.now() / 1000); sink(c, 0, 0, 1, o);
});
// someone going into a portal or coming out of one. `q` runs from 0, standing on the floor, to 1, inside it,
// so going in ends exactly on the picture above. It never changes place or size (Mike), it dims, and the
// near edge of the portal cuts off anything that reaches past it. (dx, dy) is how far they still are from its middle, in tiles
export const portalStep = (ctx, x, y, s, dx, dy, q, o) => unit(ctx, x, y, s, (c) => sink(c, dx, dy, q, o));
function sink(c, dx, dy, q, o) {
  const Z = STAND.size;
  const r = PR + (1 - q) * 1.5; c.save(); c.beginPath(); c.moveTo(.5 - r, -2); c.lineTo(.5 - r, .5); c.arc(.5, .5, r, Math.PI, 0, true); c.lineTo(.5 + r, -2); c.closePath(); c.clip();
  robot(c, dx + (1 - Z) / 2, dy + STAND.at - STAND.foot * Z, Z, { ...o, alpha: (1 - .45 * q) * (o.alpha ?? 1), shade: 1 - q }); c.restore();
}
// on the corner of a socket or lock someone stands on: the charge left in it, or its key
export const badge = (ctx, x, y, s, S, n) => unit(ctx, x, y, s, (c) => {
  R(c, -.02, .74, .46, .29, .08, K.badge.rim); R(c, .005, .765, .41, .24, .06, S.dark);
  if (n == null) { key(c, .21, .885, .42, 1.57); return; }
  bolt(c, .1, .885, .17, K.badge.bolt); if (n >= 900) infinity(c, .265, .885, .13, .1, K.badge.text, .03); else T(c, String(n), .265, .885, .21, K.badge.text);
});
// where someone had to go, when they went another way: a see-through robot with a dashed edge
export const ghost = (ctx, x, y, s, o) => unit(ctx, x + s * (1 - STAND.size) / 2, y + s * (STAND.at - STAND.foot * STAND.size), s * STAND.size, (c) => {
  robot(c, 0, 0, 1, { ...o, alpha: .3 * o.alpha, noShadow: true });
  c.globalAlpha = .9 * o.alpha; c.strokeStyle = "#fff"; c.lineWidth = .035; c.setLineDash([.09, .06]); c.stroke(edge); c.setLineDash([]);
});
// A small sign for something that happened, on a row of the timeline, `h` high and markWidth times as wide. They're
// drawn here on their own, so they stay simple and readable at 12 pixels. A plain battery or key was picked up; with
// an arrow down into a slot of its color it was put in, and with one up out of it, taken out
export const markWidth = (kind) => (/In$|Out$/.test(kind) ? 1.6 : 1);
export const mark = (ctx, x, y, h, kind, col) => unit(ctx, x, y, h, (c) => {
  const S = K.sets[col] ?? K.sets[0], what = kind.replace(/In$|Out$/, "");
  const thing = (x, y, u) => {
    c.save(); c.translate(x, y); c.scale(u, u);
    if (what === "batt") { R(c, -.5, -.32, .92, .64, .14, K.slot); R(c, .4, -.15, .14, .3, .05, K.slot); R(c, -.38, -.2, .68, .4, .06, K.battery.charge); }
    else {
      c.lineCap = c.lineJoin = "round";
      for (const [w, col] of [[.36, K.slot], [.17, K.key.face]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(-.24, 0, .17, 0, 7); c.moveTo(-.07, 0); c.lineTo(.42, 0); c.lineTo(.42, .2); c.moveTo(.2, 0); c.lineTo(.2, .16); c.stroke(); }
    }
    c.restore();
  };
  if (kind === "plate") { O(c, .5, .56, .5, .4, K.slot); O(c, .5, .56, .42, .32, S.main); O(c, .5, .47, .32, .22, S.on); }
  else if (kind === "crate") { R(c, .06, .06, .88, .88, .16, K.crate.grip); R(c, .15, .15, .7, .7, .08, K.crate.rim); c.strokeStyle = K.crate.grip; c.lineWidth = .11; c.beginPath(); c.moveTo(.22, .22); c.lineTo(.78, .78); c.moveTo(.78, .22); c.lineTo(.22, .78); c.stroke(); }
  else if (kind === "portal") { O(c, .5, .5, .5, .5, K.slot); O(c, .5, .5, .43, .43, K.portal.rim[1]); O(c, .5, .5, .25, .25, K.portal.hole); }
  else if (kind === what) thing(.5, .5, .95);
  else {
    // the item, then an arrow and the slot it goes into or comes out of
    R(c, -.02, -.02, 1.64, 1.04, .24, K.slot); thing(.46, .5, .8);
    const up = kind.endsWith("Out"), tip = up ? .12 : .64, tail = up ? .64 : .12, d = up ? .2 : -.2;
    c.strokeStyle = S.on; c.lineWidth = .13; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(1.22, tail); c.lineTo(1.22, tip); c.moveTo(1.02, tip + d); c.lineTo(1.22, tip); c.lineTo(1.42, tip + d); c.stroke();
    R(c, .96, .78, .52, .15, .05, S.on);
  }
});
