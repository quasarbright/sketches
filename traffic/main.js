// Phantom Jams: the view. Draws the road as a rounded loop (a ring, or an open road with its two
// ends side by side), the cars on it, deer, and the space-time card inside the loop. All the
// traffic rules live in sim.js.
import { isBackground } from "../shared/cohesion.js";
import {
  makeRoad, spreadCars, step, addCar, removeCar, addDeer, isOccupied, row,
} from "./sim.js";
import { COLORS, hexRgb, speedCss, cardRgb, CARD_RGB, DEER_RGB } from "./colors.js";
import "./about.js";

const background = isBackground();
const $ = (id) => document.getElementById(id);
const canvas = $("view");
const ctx = canvas.getContext("2d");

export const CELLS = 120;
const HISTORY = 900;            // rows of space-time kept
const DEER_STEPS = 28;          // how long a deer blocks the road, in steps
const BRAKE_STEPS = 3;          // a tapped car stays stopped this many steps

export { COLORS };
// ---------------------------------------------------------------- state
const settings = {
  // the ring is the classic model (stopped drivers dawdle like everyone else); the open road has
  // no dawdling at all but slow starts, so a single hard brake leaves a jam that lasts
  ring: { cars: 26, dawdle: 0.25, slowStart: 0.25, vmax: 5 },
  open: { arrivals: 0.6, dawdle: 0, slowStart: 0.7, vmax: 5 },
};
export const state = {
  kind: "ring",
  road: null,
  stepsPerSec: 8,
  paused: false,
  tool: "brake",
};
const hist = { rows: [], buf: new Uint8Array(CELLS) };   // newest first
const effects = [];      // {kind, car|x, t0}: brake rings, spawn/despawn fades
const deerViews = new Map(); // sim deer -> {side, t0, leaveT}
const ghosts = [];       // removed cars fading out: {x, v, t0}

function cur() { return settings[state.kind]; }

export function restart({ prefill = 0 } = {}) {
  const s = cur();
  state.road = makeRoad({
    length: CELLS, ring: state.kind === "ring", vmax: s.vmax, dawdle: s.dawdle, slowStart: s.slowStart,
    inflow: s.arrivals ?? 0, seed: (Math.random() * 1e9) | 0,
  });
  if (state.kind === "ring") spreadCars(state.road, s.cars);
  else {
    // start with the road already flowing, as if it had been running a while
    for (let i = 0; i < CELLS * 2; i++) step(state.road);
  }
  hist.rows = [];
  deerViews.clear(); effects.length = 0; ghosts.length = 0;
  pushRow();
  // on first load the card starts full, so there's a picture the moment the page opens
  for (let i = 0; i < prefill; i++) simStep();
  acc = 0;
}

function pushRow() {
  hist.rows.unshift(row(state.road, new Uint8Array(CELLS)));
  if (hist.rows.length > HISTORY) hist.rows.pop();
  histDirty = true;
}

function simStep() {
  const road = state.road;
  const before = new Set(road.deer);
  step(road);
  for (const d of before) if (!road.deer.includes(d)) {
    const view = deerViews.get(d);
    if (view && view.leaveT == null) view.leaveT = performance.now();
  }
  pushRow();
}

// ---------------------------------------------------------------- live settings
export function setCars(n) {
  const road = state.road;
  settings.ring.cars = n;
  if (state.kind !== "ring") return;
  const live = road.cars.filter((c) => !c.gone);
  if (n < live.length) {
    // take away random cars, each fading out where it is
    for (let k = live.length - n; k > 0; k--) {
      const c = road.cars[(Math.random() * road.cars.length) | 0];
      ghosts.push({ x: c.x, v: c.v, t0: performance.now() });
      removeCar(road, c);
    }
  } else {
    for (let k = n - live.length; k > 0; k--) {
      const x = biggestGapMiddle(road);
      if (x == null) break;
      const c = addCar(road, x, 0);
      effects.push({ kind: "spawn", car: c, t0: performance.now() });
    }
  }
}
function biggestGapMiddle(road) {
  const xs = road.cars.map((c) => c.x).sort((a, b) => a - b);
  if (xs.length >= road.length) return null;
  if (!xs.length) return 0;
  let best = -1, at = 0;
  for (let i = 0; i < xs.length; i++) {
    const next = i + 1 < xs.length ? xs[i + 1] : xs[0] + road.length;
    const g = next - xs[i] - 1;
    if (g > best) { best = g; at = xs[i] + 1 + Math.floor(g / 2); }
  }
  return at % road.length;
}
export function setDawdle(p) { cur().dawdle = p; state.road.dawdle = p; }
export function setSlowStart(p) { cur().slowStart = p; state.road.slowStart = p; }
export function setVmax(v) { cur().vmax = v; state.road.vmax = v; }
export function setArrivals(p) { settings.open.arrivals = p; if (state.kind === "open") state.road.inflow = p; }
export function setKind(k) { if (k === state.kind) return; state.kind = k; restart({ prefill: 600 }); }
export function getSettings() { return cur(); }

// ---------------------------------------------------------------- layout
let W = 0, H = 0, dpr = 1;
const L = {};   // layout: loop path + card rect
function measureChrome() {
  const out = { top: 12, left: 12, bottom: H - 12, right: W - 12 };
  if (background) return out;
  const head = document.querySelector(".tj-head")?.getBoundingClientRect();
  const rail = $("rail")?.getBoundingClientRect();
  const bar = $("bar")?.getBoundingClientRect();
  const panel = document.querySelector("control-panel")?.getBoundingClientRect();
  const panelOpen = panel && !document.querySelector("control-panel").hasAttribute("collapsed");
  if (head) out.top = Math.max(out.top, head.bottom + 10);
  if (rail && rail.width) out.left = rail.right + 14;
  if (bar && bar.height) out.bottom = bar.top - 14;
  if (panel && panel.width) {
    if (panelOpen && W >= 900) out.right = panel.left - 16;
    else out.top = Math.max(out.top, panel.top + Math.min(panel.height, 44) + 10);
  }
  // on wide screens keep the rail's width clear on the right too, so the loop sits centered
  if (W >= 900 && rail && rail.width && !(panelOpen && W >= 900)) out.right = Math.min(out.right, W - (rail.right + 14));
  return out;
}

function roundedLoop(x0, y0, x1, y1, r) {
  const segs = [];
  const line = (ax, ay, bx, by) => segs.push({ line: true, ax, ay, bx, by, len: Math.hypot(bx - ax, by - ay) });
  const arc = (cx, cy, a0) => segs.push({ line: false, cx, cy, a0, len: (Math.PI / 2) * r });
  line(x0 + r, y0, x1 - r, y0); arc(x1 - r, y0 + r, -Math.PI / 2);
  line(x1, y0 + r, x1, y1 - r); arc(x1 - r, y1 - r, 0);
  line(x1 - r, y1, x0 + r, y1); arc(x0 + r, y1 - r, Math.PI / 2);
  line(x0, y1 - r, x0, y0 + r); arc(x0 + r, y0 + r, Math.PI);
  const len = segs.reduce((a, s) => a + s.len, 0);
  function at(s) {
    s = ((s % len) + len) % len;
    for (const g of segs) {
      if (s <= g.len || g === segs[segs.length - 1]) {
        if (g.line) {
          const t = g.len ? s / g.len : 0;
          return { x: g.ax + (g.bx - g.ax) * t, y: g.ay + (g.by - g.ay) * t, a: Math.atan2(g.by - g.ay, g.bx - g.ax) };
        }
        const a = g.a0 + s / r;
        return { x: g.cx + r * Math.cos(a), y: g.cy + r * Math.sin(a), a: a + Math.PI / 2 };
      }
      s -= g.len;
    }
  }
  const samples = [];
  const N = 720;
  for (let i = 0; i <= N; i++) { const s = (i / N) * len; samples.push({ s, ...at(s) }); }
  return { len, at, samples };
}

function layout() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 3);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  const R = measureChrome();
  let w = Math.max(120, R.right - R.left), h = Math.max(120, R.bottom - R.top);
  // the road's width follows how much room each car gets
  const roadW = Math.max(9, Math.min(20, Math.min(w, h) * 0.035 + 4));
  // cap how stretched the loop gets, so the corners stay round on very wide screens
  const maxAspect = 2.4;
  if (w > h * maxAspect) w = h * maxAspect;
  const cx = (R.left + R.right) / 2, cy = (R.top + R.bottom) / 2;
  const pad = roadW / 2 + 10;   // room for a deer stepping onto the road from outside
  const x0 = cx - w / 2 + pad, x1 = cx + w / 2 - pad, y0 = cy - h / 2 + pad, y1 = cy + h / 2 - pad;
  const r = Math.min(x1 - x0, y1 - y0) * 0.26;
  L.path = roundedLoop(x0, y0, x1, y1, r);
  L.roadW = roadW;
  // the open road leaves a gap where its two ends meet (top left, after the corner)
  L.gap = Math.max(roadW * 1.6, L.path.len / CELLS * 2.5);
  const inset = roadW / 2 + Math.max(16, Math.min(w, h) * 0.06);
  L.card = { x: x0 + inset, y: y0 + inset, w: x1 - x0 - 2 * inset, h: y1 - y0 - 2 * inset };
  L.rowPx = 2;
  histDirty = true;
}

/** Arc length along the loop for a (fractional) cell position. */
function cellS(xf) {
  const len = L.path.len;
  if (state.kind === "ring") return ((xf + 0.5) / CELLS) * len;
  const a = L.gap / 2;
  return a + ((xf + 0.5) / CELLS) * (len - L.gap);
}
function cellLen() {
  return state.kind === "ring" ? L.path.len / CELLS : (L.path.len - L.gap) / CELLS;
}
function nearestS(px, py) {
  let best = Infinity, bs = 0;
  for (const p of L.path.samples) {
    const d = (p.x - px) ** 2 + (p.y - py) ** 2;
    if (d < best) { best = d; bs = p.s; }
  }
  return { s: bs, dist: Math.sqrt(best) };
}
function sToCell(s) {
  if (state.kind === "ring") return Math.floor((s / L.path.len) * CELLS) % CELLS;
  const a = L.gap / 2;
  const c = Math.floor(((s - a) / (L.path.len - L.gap)) * CELLS);
  return c < 0 || c >= CELLS ? null : c;
}

// ---------------------------------------------------------------- drawing
let histCanvas = document.createElement("canvas");
let histDirty = true;
const hctx = histCanvas.getContext("2d");
function rebuildHist() {
  const rows = Math.max(1, Math.min(HISTORY, Math.ceil(L.card.h / L.rowPx)));
  if (histCanvas.width !== CELLS || histCanvas.height !== rows) { histCanvas.width = CELLS; histCanvas.height = rows; }
  const img = hctx.createImageData(CELLS, rows);
  const d = img.data;
  const road = CARD_RGB, deer = DEER_RGB;
  const vmax = state.road.vmax;
  const lut = [];
  for (let v = 0; v <= 12; v++) lut.push(cardRgb(v, vmax));
  for (let y = 0; y < rows; y++) {
    const r = hist.rows[y];
    for (let x = 0; x < CELLS; x++) {
      const k = (y * CELLS + x) * 4;
      const c = !r || r[x] === 0 ? road : r[x] === 255 ? deer : lut[Math.min(12, r[x] - 1)];
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
    }
  }
  hctx.putImageData(img, 0, 0);
  histDirty = false;
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function drawRoad() {
  const { path, roadW } = L;
  ctx.save();
  ctx.lineWidth = roadW; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.strokeStyle = COLORS.road;
  ctx.shadowColor = "rgba(70, 58, 36, .22)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  ctx.beginPath();
  if (state.kind === "ring") {
    path.samples.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  } else {
    const a = L.gap / 2, b = path.len - L.gap / 2;
    let first = true;
    for (let s = a; s <= b; s += 3) { const p = path.at(s); first ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); first = false; }
    const pb = path.at(b); ctx.lineTo(pb.x, pb.y);
  }
  ctx.stroke();
  ctx.restore();
  if (state.kind === "open") {
    // small arrows painted at the entrance and exit, in the direction of travel
    for (const s of [L.gap / 2 + cellLen() * 1.5, L.path.len - L.gap / 2 - cellLen() * 1.5]) {
      const p = path.at(s);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
      const k = roadW * 0.26;
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = Math.max(1.5, roadW * 0.12);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(-k, -k); ctx.lineTo(0, 0); ctx.lineTo(-k, k); ctx.stroke();
      ctx.restore();
    }
  }
}

function drawCard() {
  const c = L.card;
  if (c.w < 40 || c.h < 40) return;
  if (histDirty) rebuildHist();
  const rows = histCanvas.height;
  ctx.save();
  ctx.shadowColor = "rgba(70, 58, 36, .18)"; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  roundRect(ctx, c.x, c.y, c.w, c.h, 12);
  ctx.fillStyle = COLORS.road; ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, c.x, c.y, c.w, c.h, 12); ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(histCanvas, 0, 0, CELLS, rows, c.x, c.y, c.w, rows * L.rowPx);
  ctx.restore();
}

function carPose(car, t) {
  const xf = car.px + (car.x - car.px + (state.kind === "ring" && car.x < car.px ? CELLS : 0)) * t;
  return { xf, p: L.path.at(cellS(xf)) };
}

function drawCarAt(p, color, alpha = 1, scale = 1) {
  const cl = Math.min(cellLen() * 0.8, L.roadW * 1.7) * scale;
  const cw = L.roadW * 0.58 * scale;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y); ctx.rotate(p.a);
  roundRect(ctx, -cl / 2, -cw / 2, cl, cw, Math.min(cw, cl) * 0.32);
  ctx.fillStyle = color; ctx.fill();
  // windshield: a lighter band toward the front, so you can tell which way it faces
  if (cl > 9) {
    ctx.fillStyle = "rgba(255,255,255,.38)";
    roundRect(ctx, cl * 0.08, -cw * 0.32, cl * 0.16, cw * 0.64, cw * 0.1); ctx.fill();
  }
  ctx.restore();
}

function drawDeer(d, now) {
  const view = deerViews.get(d.sim) || d;
  const base = L.path.at(cellS(d.x));
  const nx = Math.cos(base.a + Math.PI / 2), ny = Math.sin(base.a + Math.PI / 2);
  const walk = 380; // ms to step onto or off the road
  const far = L.roadW * 0.5 + 14;
  let off = 0, alpha = 1;
  const tin = Math.min(1, (now - view.t0) / walk);
  off = -view.side * far * (1 - ease(tin));
  if (view.leaveT != null) {
    const tout = Math.min(1, (now - view.leaveT) / walk);
    off = view.side * far * ease(tout);
    alpha = 1 - tout;
  }
  alpha *= Math.min(1, tin * 2);
  const x = base.x + nx * off, y = base.y + ny * off;
  const s = Math.max(0.7, L.roadW / 14);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(base.a + (view.side > 0 ? Math.PI / 2 : -Math.PI / 2)); // faces where it walks
  ctx.scale(s, s);
  ctx.fillStyle = COLORS.deer;
  // body
  ctx.beginPath(); ctx.ellipse(-2, 0, 7, 4.2, 0, 0, Math.PI * 2); ctx.fill();
  // head
  ctx.beginPath(); ctx.ellipse(6.5, 0, 3.2, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  // antlers
  ctx.strokeStyle = "#6e4a2c"; ctx.lineWidth = 1.2; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(6, -2); ctx.lineTo(4.5, -6); ctx.lineTo(3, -7.5); ctx.moveTo(4.8, -5.2); ctx.lineTo(6.8, -7);
  ctx.moveTo(6, 2); ctx.lineTo(4.5, 6); ctx.lineTo(3, 7.5); ctx.moveTo(4.8, 5.2); ctx.lineTo(6.8, 7);
  ctx.stroke();
  // white tail
  ctx.fillStyle = "#f6efe2"; ctx.beginPath(); ctx.arc(-8.6, 0, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
const ease = (t) => 1 - (1 - t) * (1 - t);

let hover = null; // {x, y} in CSS px, mouse only
function draw(now) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = COLORS.land; ctx.fillRect(0, 0, W, H);
  drawRoad();
  drawCard();

  const t = state.stepsPerSec > 30 ? 1 : Math.min(1, acc);
  const road = state.road;
  const vmax = road.vmax;

  // deer under the cars that are still pulling up to them
  for (const d of road.deer) {
    if (!deerViews.has(d)) deerViews.set(d, { side: Math.random() < 0.5 ? 1 : -1, t0: now, x: d.x });
  }
  for (const [d, view] of deerViews) {
    if (view.leaveT != null && now - view.leaveT > 400) { deerViews.delete(d); continue; }
    drawDeer({ x: view.x, sim: d }, now);
  }

  for (const g of ghosts.slice()) {
    const k = (now - g.t0) / 220;
    if (k >= 1) { ghosts.splice(ghosts.indexOf(g), 1); continue; }
    drawCarAt(L.path.at(cellS(g.x)), speedCss(g.v, vmax), 1 - k, 1 - 0.4 * k);
  }

  for (const car of road.cars) {
    const { xf, p } = carPose(car, t);
    let alpha = 1, scale = 1;
    if (state.kind === "open") {
      // fade in over the entrance gap, out past the exit
      if (xf < 0) alpha = Math.max(0, 1 + xf / 2.5);
      if (xf > CELLS - 1) alpha = Math.max(0, 1 - (xf - (CELLS - 1)) / 2.5);
      if (car.gone && t >= 1) alpha = 0;
    }
    const sp = effects.find((e) => e.kind === "spawn" && e.car === car);
    if (sp) { const k = Math.min(1, (now - sp.t0) / 220); scale = 0.4 + 0.6 * ease(k); alpha *= k; }
    if (alpha <= 0) continue;
    drawCarAt(p, speedCss(car.v, vmax), alpha, scale);
  }

  // brake rings: a short red pulse around the car someone braked
  for (const e of effects.slice()) {
    const k = (now - e.t0) / 600;
    if (e.kind === "spawn") { if (k > 0.4) effects.splice(effects.indexOf(e), 1); continue; }
    if (k >= 1 && !(e.car && e.car.held)) { effects.splice(effects.indexOf(e), 1); continue; }
    if (!road.cars.includes(e.car)) { effects.splice(effects.indexOf(e), 1); continue; }
    const { p } = carPose(e.car, t);
    const kk = e.car.held ? 0.35 : k;
    ctx.save();
    ctx.globalAlpha = 1 - kk;
    ctx.strokeStyle = COLORS.stop; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, L.roadW * (0.75 + kk * 0.6), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  drawHover(t);
}

function drawHover(t) {
  if (!hover || background) return;
  const target = pick(hover.x, hover.y, t);
  ctx.save();
  if (state.tool === "brake" || state.tool === "remove") {
    if (target.car) {
      const { p } = carPose(target.car, t);
      ctx.strokeStyle = state.tool === "remove" ? COLORS.danger : "#2b2e33";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, L.roadW * 0.85, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (target.cell != null) {
    const p = L.path.at(cellS(target.cell));
    if (state.tool === "add") {
      if (!isOccupied(state.road, target.cell)) drawCarAt(p, "rgba(43,46,51,.35)");
    } else {
      ctx.globalAlpha = 0.45;
      ctx.translate(p.x, p.y);
      ctx.fillStyle = COLORS.deer;
      ctx.beginPath(); ctx.arc(0, 0, L.roadW * 0.45, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  canvas.style.cursor = (target.car && (state.tool === "brake" || state.tool === "remove")) ||
    (target.cell != null && (state.tool === "deer" || state.tool === "add")) ? "pointer" : "default";
}

// ---------------------------------------------------------------- picking
function pick(x, y, t) {
  const road = state.road;
  const reach = Math.max(18, L.roadW * 1.4);
  let car = null, best = reach;
  for (const c of road.cars) {
    if (c.gone) continue;
    const { p } = carPose(c, t);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < best) { best = d; car = c; }
  }
  const ns = nearestS(x, y);
  const cell = ns.dist <= reach ? sToCell(ns.s) : null;
  return { car, cell };
}

function nearestFree(road, x) {
  for (let k = 0; k <= 3; k++) for (const s of [x + k, x - k]) {
    let c = s;
    if (road.ring) c = ((c % road.length) + road.length) % road.length;
    else if (c < 0 || c >= road.length) continue;
    if (!isOccupied(road, c)) return c;
  }
  return null;
}

let holding = null;
function onDown(e) {
  if (background) return;
  canvas.setPointerCapture?.(e.pointerId);
  const t = state.stepsPerSec > 30 ? 1 : Math.min(1, acc);
  const { car, cell } = pick(e.clientX, e.clientY, t);
  const road = state.road;
  const now = performance.now();
  if (state.tool === "brake" && car) {
    car.brake = BRAKE_STEPS; car.held = true; holding = car;
    effects.push({ kind: "brake", car, t0: now });
  } else if (state.tool === "remove" && car) {
    ghosts.push({ x: carPose(car, t).xf, v: car.v, t0: now });
    removeCar(road, car);
    if (road.ring) { settings.ring.cars = road.cars.length; syncPanel(); }
  } else if (state.tool === "add" && cell != null) {
    const x = nearestFree(road, cell);
    if (x != null) {
      const c = addCar(road, x, 0);
      effects.push({ kind: "spawn", car: c, t0: now });
      if (road.ring) { settings.ring.cars = road.cars.length; syncPanel(); }
    }
  } else if (state.tool === "deer" && cell != null) {
    addDeer(road, cell, DEER_STEPS);
  }
}
function onUp() { if (holding) { holding.held = false; holding = null; } }

// ---------------------------------------------------------------- loop
let acc = 0, lastT = 0, avgDt = 0;
const RATES = [60, 75, 90, 100, 120, 144, 165, 240];
function frameTime(dt) {
  avgDt = avgDt ? avgDt + 0.05 * (dt - avgDt) : dt;
  const hz = RATES.reduce((a, b) => (Math.abs(b - 1 / avgDt) < Math.abs(a - 1 / avgDt) ? b : a));
  return Math.abs(dt - avgDt) < 0.5 * avgDt ? 1 / hz : dt;
}
function tick(now) {
  const dt = lastT ? Math.min(0.1, frameTime((now - lastT) / 1000)) : 1 / 60;
  lastT = now;
  if (!state.paused) {
    acc += state.stepsPerSec * dt;
    if (acc > 16) acc = 16;
    while (acc >= 1) { acc -= 1; simStep(); }
  }
  draw(now);
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------- UI
const HINTS = {
  brake: ["{Tap} a car to make it brake hard. Hold to keep it stopped.", "{Tap} a car to brake hard"],
  deer: ["{Tap} the road to send a deer across.", "{Tap} the road to send a deer"],
  add: ["{Tap} the road to add a car.", "{Tap} the road to add a car"],
  remove: ["{Tap} a car to take it off the road.", "{Tap} a car to remove it"],
};
const coarse = matchMedia("(pointer: coarse)");
function syncHint() {
  const el = $("hint"); if (!el) return;
  const [long, short] = HINTS[state.tool];
  const verb = coarse.matches ? "Tap" : "Click";
  el.textContent = (innerWidth <= 420 ? short : long).replace("{Tap}", verb);
}

export function setTool(t) {
  state.tool = t;
  for (const b of document.querySelectorAll(".tool[data-tool]")) b.classList.toggle("is-active", b.dataset.tool === t);
  syncHint();
}

const PAUSE_SVG = '<svg viewBox="0 0 24 24"><rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/></svg>';
const PLAY_SVG = '<svg viewBox="0 0 24 24"><polygon points="6 3 20 12 6 21 6 3"/></svg>';
function syncPause() {
  const b = $("pause"); if (!b) return;
  b.innerHTML = state.paused ? PLAY_SVG : PAUSE_SVG;
  b.setAttribute("aria-label", state.paused ? "play" : "pause");
}
function syncSpeed() { if ($("speed")) $("speed").textContent = `${state.stepsPerSec}/s`; }

function syncPanel() {
  if (!$("cars")) return;
  const s = cur();
  for (const b of document.querySelectorAll("#roads .btn")) b.classList.toggle("is-active", b.dataset.road === state.kind);
  $("c-cars").hidden = state.kind !== "ring";
  $("c-arrivals").hidden = state.kind !== "open";
  $("cars").value = settings.ring.cars;
  $("v-cars").textContent = `${settings.ring.cars}`;
  $("arrivals").value = Math.round(settings.open.arrivals * 100);
  $("v-arrivals").textContent = `${Math.round(settings.open.arrivals * 100)}%`;
  $("dawdle").value = Math.round(s.dawdle * 100);
  $("v-dawdle").textContent = `${Math.round(s.dawdle * 100)}%`;
  $("slowstart").value = Math.round(s.slowStart * 100);
  $("v-slowstart").textContent = `${Math.round(s.slowStart * 100)}%`;
  $("vmax").value = s.vmax;
  $("v-vmax").textContent = `${s.vmax}`;
}

if (!background) {
  for (const b of document.querySelectorAll(".tool[data-tool]")) b.addEventListener("click", () => setTool(b.dataset.tool));
  for (const b of document.querySelectorAll("#roads .btn")) b.addEventListener("click", () => { setKind(b.dataset.road); syncPanel(); });
  $("cars").addEventListener("input", (e) => { setCars(+e.target.value); syncPanel(); });
  $("arrivals").addEventListener("input", (e) => { setArrivals(+e.target.value / 100); syncPanel(); });
  $("dawdle").addEventListener("input", (e) => { setDawdle(+e.target.value / 100); syncPanel(); });
  $("slowstart").addEventListener("input", (e) => { setSlowStart(+e.target.value / 100); syncPanel(); });
  $("vmax").addEventListener("input", (e) => { setVmax(+e.target.value); histDirty = true; syncPanel(); });

  $("pause").addEventListener("click", () => { state.paused = !state.paused; syncPause(); });
  $("slower").addEventListener("click", () => { state.stepsPerSec = Math.max(1, state.stepsPerSec / 2); syncSpeed(); });
  $("faster").addEventListener("click", () => { state.stepsPerSec = Math.min(512, state.stepsPerSec * 2); syncSpeed(); });
  $("restart").addEventListener("click", () => restart());

  canvas.addEventListener("pointerdown", onDown);
  addEventListener("pointerup", onUp);
  addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointermove", (e) => { hover = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY } : null; });
  canvas.addEventListener("pointerleave", () => { hover = null; });

  const KEYS = { b: "brake", d: "deer", a: "add", e: "remove" };
  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea")) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector(".cohesion-modal")) return;
    const k = e.key.toLowerCase();
    if (e.code === "Space") { e.preventDefault(); state.paused = !state.paused; syncPause(); }
    else if (k === "r") restart();
    else if (KEYS[k]) setTool(KEYS[k]);
  });
  coarse.addEventListener?.("change", syncHint);

  // the loop makes room for the panel when it's open on a wide screen
  const panel = document.querySelector("control-panel");
  if (panel) {
    if (innerWidth < 900) panel.setAttribute("collapsed", "");
    new ResizeObserver(() => layout()).observe(panel);
  }
}

let resizeTimer;
addEventListener("resize", () => { layout(); syncHint(); clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 150); });

restart({ prefill: 600 });
layout();
syncPanel(); syncPause(); syncSpeed(); syncHint();
document.fonts?.ready.then(() => layout());
requestAnimationFrame(tick);

window.traffic = { state, settings, restart, step: simStep, layout, L, setTool };
