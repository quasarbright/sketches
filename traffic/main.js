// Traffic: the view. Draws the road (a circle for the ring, a straight line for the open road),
// the cars on it, and deer. All the driving lives in sim.js.
import { isBackground } from "../shared/cohesion.js";
import { makeRoad, spreadCars, step, addCar, removeCar, addDeer, maxCars, setBehavior, CAR_LEN, MIN_GAP } from "./sim.js";
import { COLORS, speedCss } from "./colors.js";
import "./about.js";

const background = isBackground();
const $ = (id) => document.getElementById(id);
const canvas = $("view");
const ctx = canvas.getContext("2d");

const DT = 1 / 40;            // sim time step, s
const DEER_SECS = 2;          // how long a deer stands on the road, sim s
const WALK = 0.45;            // sim seconds a deer takes to step on or off the road
const ROAD_W = 3.7;           // m: a 12 ft highway lane
const CAR_W = 1.8;            // m: about 6 ft, a typical car
const TIME_SCALE = 2;         // 1× on the speed control runs the sim at twice real time

// ---------------------------------------------------------------- state
// Driver settings are shared by both roads; each road has its own amount of traffic.
// Shown in US units; the sim itself works in meters and seconds.
const MILE = 1609.344, MPH = 0.44704;   // meters in a mile, m/s in a mph
export const settings = { perMile: 32, perMin: 24, mph: 70, T: 1, aMph: 1.3, reaction: 1.5, slowStart: 0.1, behavior: "normal" };
export const state = { kind: "ring", road: null, speed: 1, paused: false, tool: "brake" };
const fades = [];             // cars fading out after removal
const spawns = new Map();     // car -> wall time it was added (scale-in)
const dozing = new Map();     // car -> wall time to stop showing its zzz
const deerViews = new Map();  // deer -> {side, born (sim s), x}
const leaving = [];           // deer stepping off: {x, side, left (sim s)}

const perMeter = () => settings.perMile / MILE;
function driverParams() {
  return { v0: settings.mph * MPH, T: settings.T, a: settings.aMph * MPH, reaction: settings.reaction, slowStart: settings.slowStart };
}

export function restart() {
  const len = roadLength();
  state.road = makeRoad({ length: len, ring: state.kind === "ring", inflow: settings.perMin / 60, seed: (Math.random() * 1e9) | 0, ...driverParams() });
  setBehavior(state.road, settings.behavior);
  if (state.kind === "ring") spreadCars(state.road, perMeter() * len);
  // the ring starts evenly spaced; the open road starts already flowing, end to end
  else for (let t = 0; t < 120; t += DT * 4) step(state.road, DT * 4);
  deerViews.clear(); leaving.length = 0; fades.length = 0; spawns.clear(); dozing.clear();
}

/** Keep the number of cars on the ring matching the traffic setting (cars per km). */
function matchTraffic() {
  const road = state.road;
  if (state.kind !== "ring") return;
  const want = Math.min(maxCars(road), Math.round(perMeter() * road.length));
  while (road.cars.length > want) {
    const c = road.cars[(Math.random() * road.cars.length) | 0];
    fades.push({ x: c.x, v: c.v, acc: 0, t0: performance.now() });
    removeCar(road, c);
  }
  while (road.cars.length < want) {
    const spot = biggestGap(road);
    if (!spot) break;
    // join halfway along the biggest gap, at the speed of the car ahead
    const c = addCar(road, spot.x, Math.min(spot.ahead ? spot.ahead.v : road.v0, road.v0));
    spawns.set(c, performance.now());
  }
}
function biggestGap(road) {
  const cs = road.cars.slice().sort((a, b) => a.x - b.x);
  if (!cs.length) return { x: 0, ahead: null };
  let best = -1, out = null;
  for (let i = 0; i < cs.length; i++) {
    const next = cs[(i + 1) % cs.length];
    const nx = i + 1 < cs.length ? next.x : next.x + road.length;
    const g = nx - CAR_LEN - cs[i].x;
    if (g > best) { best = g; out = { x: (cs[i].x + CAR_LEN + g / 2 + CAR_LEN / 2) % road.length, ahead: next }; }
  }
  return best > 2 * (CAR_LEN + MIN_GAP) ? out : null;
}

// ---------------------------------------------------------------- layout
let W = 0, H = 0, dpr = 1;
export const L = {};
function measureChrome() {
  const out = { top: 12, left: 12, bottom: H - 12, right: W - 12 };
  if (background) return out;
  const head = document.querySelector(".tj-head")?.getBoundingClientRect();
  const rail = $("rail")?.getBoundingClientRect();
  const bar = $("bar")?.getBoundingClientRect();
  const panelEl = document.querySelector("control-panel");
  const panel = panelEl?.getBoundingClientRect();
  const panelOpen = panelEl && !panelEl.hasAttribute("collapsed");
  if (head) out.top = Math.max(out.top, head.bottom + 10);
  if (rail && rail.width) out.left = rail.right + 14;
  if (bar && bar.height) out.bottom = bar.top - 14;
  if (panel && panel.width) {
    if (panelOpen && W >= 900) out.right = panel.left - 16;
    else out.top = Math.max(out.top, panel.top + Math.min(panel.height, 44) + 10);
  }
  if (W >= 900 && rail && rail.width && !(panelOpen && W >= 900)) out.right = Math.min(out.right, W - (rail.right + 14));
  return out;
}

export function layout() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 3);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  const R = measureChrome();
  let w = Math.max(120, R.right - R.left), h = Math.max(120, R.bottom - R.top);
  if (w > h * 2.4) w = h * 2.4;
  const cx = (R.left + R.right) / 2, cy = (R.top + R.bottom) / 2;
  // pixels per meter: big enough that a car reads as a car on a phone
  L.ppm = Math.max(2.4, Math.min(6, Math.min(w, h) / 190));
  L.roadW = ROAD_W * L.ppm;
  const pad = L.roadW / 2 + 12;   // room for a deer stepping onto the road from outside
  if (state.kind === "ring") L.path = circleLoop(cx, cy, Math.min(w, h) / 2 - pad);
  else if (R.right - R.left >= R.bottom - R.top) L.path = straight(R.left + pad, cy, R.right - pad, cy);
  else L.path = straight(cx, R.top + pad, cx, R.bottom - pad);
  L.gap = 0;
  rescaleRoad();
}
function roadLength() {
  return state.kind === "ring" ? L.path.len / L.ppm : (L.path.len - L.gap) / L.ppm;
}
/** On resize the road changes length: stretch everyone along it and keep the traffic per km. */
function rescaleRoad() {
  const road = state.road;
  if (!road) return;
  const next = roadLength(), k = next / road.length;
  if (Math.abs(k - 1) < 1e-6) return;
  road.length = next;
  for (const c of road.cars) c.x *= k;
  for (const d of road.deer) d.x *= k;
  for (const [, v] of deerViews) v.x *= k;
  matchTraffic();
}

/** Screen position and heading for a distance x (m) along the road. */
export function roadAt(x) {
  return L.path.at(state.kind === "ring" ? x * L.ppm : L.gap / 2 + x * L.ppm);
}
function nearestX(px, py) {
  let best = Infinity, bs = 0;
  for (const p of L.path.samples) {
    const d = (p.x - px) ** 2 + (p.y - py) ** 2;
    if (d < best) { best = d; bs = p.s; }
  }
  const x = state.kind === "ring" ? bs / L.ppm : (bs - L.gap / 2) / L.ppm;
  if (state.kind === "open" && (x < 0 || x > state.road.length)) return { x: null, dist: Infinity };
  return { x, dist: Math.sqrt(best) };
}

// ---------------------------------------------------------------- drawing
function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

/** A path made of one shape: its length in pixels, the point and heading at a distance along
 *  it, and samples for finding the nearest point to the pointer. */
function makePath(len, at) {
  const samples = [];
  const N = 900;
  for (let i = 0; i <= N; i++) { const s = (i / N) * len; samples.push({ s, ...at(s) }); }
  return { len, at, samples };
}
/** A circle, starting at the top and going clockwise. */
function circleLoop(cx, cy, r) {
  const len = 2 * Math.PI * r;
  return makePath(len, (s) => {
    const a = -Math.PI / 2 + (((s % len) + len) % len) / r;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), a: a + Math.PI / 2 };
  });
}
function straight(ax, ay, bx, by) {
  const len = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax);
  return makePath(len, (s) => {
    const t = Math.max(0, Math.min(1, s / len));
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, a };
  });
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
    for (let s = a, first = true; s <= b; s += 3, first = false) { const p = path.at(s); first ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); }
    const pb = path.at(b); ctx.lineTo(pb.x, pb.y);
  }
  ctx.stroke();
  ctx.restore();
  if (state.kind === "open") {
    // arrows painted at the entrance and exit, in the direction of travel
    for (const s of [L.gap / 2 + roadW * 1.3, path.len - L.gap / 2 - roadW * 1.3]) {
      const p = path.at(s);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
      const k = roadW * 0.22;
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = Math.max(1.5, roadW * 0.1);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(-k, -k); ctx.lineTo(0, 0); ctx.lineTo(-k, k); ctx.stroke();
      ctx.restore();
    }
  }
}

/** Where a car whose front bumper is at x (m) is drawn: its middle. */
function carPose(x) { return roadAt(x - CAR_LEN / 2); }

function drawCar(car, alpha = 1, scale = 1, fill = null) {
  const p = carPose(car.x);
  const cl = CAR_LEN * L.ppm * scale, cw = CAR_W * L.ppm * scale;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y); ctx.rotate(p.a);
  roundRect(ctx, -cl / 2, -cw / 2, cl, cw, Math.min(cw, cl) * 0.32);
  ctx.fillStyle = fill || speedCss(car.v, state.road.v0); ctx.fill();
  if (!fill) {
    // windshield, so you can tell which way it faces
    ctx.fillStyle = "rgba(255,255,255,.4)";
    roundRect(ctx, cl * 0.06, -cw * 0.33, cl * 0.17, cw * 0.66, cw * 0.1); ctx.fill();
    // with mixed drivers, a white roof mark says which kind each one is (color is for speed)
    if (state.road.behavior === "mixed" && car.style && car.style !== "normal") drawMark(car.style, -cl * 0.17, 0, cw * 0.34);
    // brake lights, glowing in proportion to how hard it's braking
    const brake = Math.max(0, Math.min(1, (-(car.acc || 0) - 0.8) / 4));
    if (brake > 0.02) {
      ctx.fillStyle = `rgba(190, 18, 18, ${0.3 + 0.7 * brake})`;
      const r = Math.max(0.9, cw * 0.17);
      ctx.beginPath(); ctx.arc(-cl / 2 + r * 0.9, -cw / 2 + r * 1.1, r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-cl / 2 + r * 0.9, cw / 2 - r * 1.1, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/** The roof mark for a kind of driver, centered at (x, y) with radius r. Also drawn in the key. */
function drawMark(style, x, y, r, c = ctx) {
  c.save();
  c.fillStyle = "#fff"; c.strokeStyle = "#fff"; c.lineWidth = Math.max(1, r * 0.45);
  c.beginPath();
  if (style === "middle") { c.arc(x, y, r * 0.85, 0, Math.PI * 2); c.fill(); }                        // dot
  else if (style === "tailgate") { c.moveTo(x + r, y); c.lineTo(x - r * 0.8, y - r); c.lineTo(x - r * 0.8, y + r); c.closePath(); c.fill(); } // arrow forward
  else if (style === "cautious") { c.rect(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5); c.stroke(); } // hollow square
  c.restore();
}

/** Three little z's drifting up from a driver who isn't paying attention. */
function drawZzz(car, t, fade = 1) {
  const p = carPose(car.x);
  const size = Math.max(14, Math.min(18, L.roadW * 0.8));
  ctx.save();
  ctx.font = `800 ${size}px ${COLORS.ui}`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(251,248,241,.85)"; ctx.fillStyle = "#3d5a80";
  for (let i = 0; i < 3; i++) {
    const k = ((t * 1.4 + i / 3) % 1);         // each z rises and fades, one after another
    const x = p.x + size * (0.15 + 0.5 * k), y = p.y - L.roadW * 0.45 - size * (0.2 + 1.3 * k);
    const s = size * (0.65 + 0.45 * k);
    ctx.globalAlpha = fade * Math.min(1, (1 - k) * 2.2) * Math.min(1, k * 5);
    ctx.font = `800 ${s}px ${COLORS.ui}`;
    ctx.strokeText("z", x, y); ctx.fillText("z", x, y);
  }
  ctx.restore();
}

/** A deer seen from above, side-on to the road: a body, a head and two short antlers. */
function drawDeerAt(x, off, side, alpha) {
  const base = roadAt(x);
  const nx = Math.cos(base.a + Math.PI / 2), ny = Math.sin(base.a + Math.PI / 2);
  const s = L.ppm / 2.4;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(base.x + nx * off, base.y + ny * off);
  ctx.rotate(base.a + (side > 0 ? Math.PI / 2 : -Math.PI / 2)); // faces where it walks
  ctx.scale(s, s);
  ctx.fillStyle = COLORS.deer;
  ctx.beginPath(); ctx.ellipse(-1.5, 0, 6.5, 3.4, 0, 0, Math.PI * 2); ctx.fill();        // body
  ctx.beginPath(); ctx.ellipse(6.2, 0, 2.8, 2.1, 0, 0, Math.PI * 2); ctx.fill();         // head
  ctx.strokeStyle = "#6e4a2c"; ctx.lineWidth = 1.3; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(5.2, -1.4); ctx.lineTo(3.6, -4.2); ctx.moveTo(5.2, 1.4); ctx.lineTo(3.6, 4.2); ctx.stroke();
  ctx.fillStyle = "#f6efe2"; ctx.beginPath(); ctx.arc(-7.6, 0, 1.5, 0, Math.PI * 2); ctx.fill(); // white tail
  ctx.restore();
}
const ease = (t) => 1 - (1 - t) * (1 - t);

let hover = null;
function draw(now) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = COLORS.land; ctx.fillRect(0, 0, W, H);
  drawRoad();
  const road = state.road;
  const far = L.roadW / 2 + 10;

  for (const f of fades.slice()) {
    const k = (now - f.t0) / 250;
    if (k >= 1) { fades.splice(fades.indexOf(f), 1); continue; }
    drawCar(f, 1 - k, 1 - 0.3 * k);
  }
  for (const car of road.cars) {
    let alpha = 1, scale = 1;
    // open road: fade in over the first car length on the road, out over the last
    if (state.kind === "open") alpha = Math.max(0, Math.min(1, (car.x - CAR_LEN) / CAR_LEN, (road.length - car.x + CAR_LEN) / CAR_LEN));
    const t0 = spawns.get(car);
    if (t0 != null) { const k = Math.min(1, (now - t0) / 250); scale = 0.5 + 0.5 * ease(k); alpha *= k; if (k >= 1) spawns.delete(car); }
    if (alpha > 0) drawCar(car, alpha, scale);
  }
  // a driver who hasn't noticed the car ahead pulling away
  // (kept up for a moment after they wake, since the doze itself is over in a blink at 1×)
  for (const car of road.cars) {
    if (car.asleep > 0) dozing.set(car, now + 700);
    const until = dozing.get(car);
    if (until == null) continue;
    if (until < now) { dozing.delete(car); continue; }
    drawZzz(car, now / 1000, Math.min(1, (until - now) / 250));
  }

  // deer on top, walking in sim time so they keep pace with the cars at any speed
  for (const d of road.deer) if (!deerViews.has(d)) deerViews.set(d, { side: Math.random() < 0.5 ? 1 : -1, born: road.time, x: d.x });
  for (const [d, v] of deerViews) {
    if (!road.deer.includes(d)) { leaving.push({ x: v.x, side: v.side, left: road.time }); deerViews.delete(d); continue; }
    const k = ease(Math.min(1, (road.time - v.born) / WALK));
    drawDeerAt(v.x, -v.side * far * (1 - k), v.side, Math.min(1, k * 2));
  }
  for (const g of leaving.slice()) {
    const k = (road.time - g.left) / WALK;
    if (k >= 1 || k < 0) { leaving.splice(leaving.indexOf(g), 1); continue; }
    drawDeerAt(g.x, g.side * far * ease(k), g.side, 1 - k);
  }
  drawCenterHint(now);
  drawHover();
}

/** In the middle of the ring, until the first tap: what to do. */
function drawCenterHint(now) {
  if (background || state.kind !== "ring" || state.tool !== "brake") return;
  const a = state.tappedAt ? 1 - (now - state.tappedAt) / 600 : 1;
  if (a <= 0) return;
  const c = roadAt(state.road.length / 2), top = roadAt(0);
  const cx = top.x, cy = (top.y + c.y) / 2, r = (c.y - top.y) / 2;
  if (r < 70) return;
  const size = Math.max(15, Math.min(22, r / 9));
  ctx.save();
  ctx.globalAlpha = Math.max(0, a);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = COLORS.muted;
  ctx.font = `600 ${size}px ${COLORS.ui}`;
  const text = `${verb()} a car to slam its brakes`;
  let s = size;
  ctx.font = `600 ${s}px ${COLORS.ui}`;
  while (s > 12 && ctx.measureText(text).width > r * 1.7) { s -= 1; ctx.font = `600 ${s}px ${COLORS.ui}`; }
  ctx.fillText(text, cx, cy);
  ctx.restore();
}

function drawHover() {
  if (!hover || background) { canvas.style.cursor = "default"; return; }
  const target = pick(hover.x, hover.y);
  let cursor = "default";
  if (state.tool === "brake" || state.tool === "remove") {
    if (target.car && target.car !== holding) {
      cursor = "pointer";
      const p = carPose(target.car.x);
      ctx.save();
      ctx.strokeStyle = state.tool === "remove" ? COLORS.danger : COLORS.text;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, CAR_LEN * L.ppm * 0.75, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  } else if (target.x != null) {
    if (state.tool === "add") {
      const x = addSpot(target.x);
      if (x != null) { cursor = "pointer"; drawCar({ x, v: 0 }, 0.6, 1, "#ffffff"); }
      else cursor = "not-allowed";
    } else {
      cursor = "pointer";
      drawDeerAt(deerSpot(target.x), 0, 1, 0.45);
    }
  }
  canvas.style.cursor = cursor;
}

// ---------------------------------------------------------------- picking and tools
function pick(px, py) {
  const reach = Math.max(20, L.roadW * 1.6);
  let car = null, best = reach;
  for (const c of state.road.cars) {
    if (c.gone) continue;
    const p = carPose(c.x);
    const d = Math.hypot(p.x - px, p.y - py);
    if (d < best) { best = d; car = c; }
  }
  const n = nearestX(px, py);
  return { car, x: n.dist <= reach ? n.x : null };
}
function dist(road, a, b) {
  const d = Math.abs(a - b);
  return road.ring ? Math.min(d, road.length - d) : d;
}
/** Where a new car would go for a tap at x: the front bumper, nudged up to a few meters to fit. */
function addSpot(x) {
  const road = state.road;
  for (const dx of [0, 2, -2, 4, -4, 6, -6]) {
    let front = x + CAR_LEN / 2 + dx;
    if (road.ring) front = ((front % road.length) + road.length) % road.length;
    else if (front < CAR_LEN || front > road.length) continue;
    if (road.cars.every((c) => dist(road, c.x, front) >= CAR_LEN + MIN_GAP)) return front;
  }
  return null;
}
/** A deer steps into the road at x, or just behind the car that's there. */
function deerSpot(x) {
  const road = state.road;
  for (const c of road.cars) {
    const back = c.x - CAR_LEN;
    const inside = road.ring ? dist(road, x, c.x - CAR_LEN / 2) < CAR_LEN / 2 + 0.5 : x > back - 0.5 && x < c.x + 0.5;
    if (inside) return road.ring ? (back - 1 + road.length) % road.length : back - 1;
  }
  return x;
}

let holding = null;
function onDown(e) {
  if (background) return;
  canvas.setPointerCapture?.(e.pointerId);
  const { car, x } = pick(e.clientX, e.clientY);
  const road = state.road;
  if (state.tool === "brake" && car) {
    car.stopping = true; car.held = true; holding = car;
    if (!state.tappedAt) { state.tappedAt = performance.now(); syncHint(); }
  } else if (state.tool === "remove" && car) {
    fades.push({ x: car.x, v: car.v, acc: car.acc, t0: performance.now() });
    removeCar(road, car);
    if (road.ring) { settings.perMile = Math.round((road.cars.length * MILE) / road.length); syncPanel(); }
  } else if (state.tool === "add" && x != null) {
    const front = addSpot(x);
    if (front == null) return;
    const c = addCar(road, front, 0);
    spawns.set(c, performance.now());
    if (road.ring) { settings.perMile = Math.round((road.cars.length * MILE) / road.length); syncPanel(); }
  } else if (state.tool === "deer" && x != null) {
    addDeer(road, deerSpot(x), DEER_SECS);
  }
}
function onUp() { if (holding) { holding.held = false; holding = null; } }

// ---------------------------------------------------------------- loop
let lastT = 0, avgDt = 0, simAcc = 0;
const RATES = [60, 75, 90, 100, 120, 144, 165, 240];
function frameTime(dt) {
  avgDt = avgDt ? avgDt + 0.05 * (dt - avgDt) : dt;
  const hz = RATES.reduce((a, b) => (Math.abs(b - 1 / avgDt) < Math.abs(a - 1 / avgDt) ? b : a));
  return Math.abs(dt - avgDt) < 0.5 * avgDt ? 1 / hz : dt;
}
// ---------------------------------------------------------------- stats
// Smoothed over about five seconds of sim time, so the numbers move with the traffic but don't
// flicker. Flow is cars per hour past any one point: the cars per meter times their average speed.
const stats = { speed: null, flow: 0, stopped: 0 };
function measure(dt) {
  const road = state.road, cars = road.cars.filter((c) => !c.gone && c.x >= 0 && c.x <= road.length + CAR_LEN);
  const n = cars.length;
  const mean = n ? cars.reduce((a, c) => a + c.v, 0) / n : 0;
  const flow = (cars.reduce((a, c) => a + c.v, 0) / road.length) * 3600;
  const stopped = cars.filter((c) => c.v < 2 * MPH).length;
  const k = stats.speed == null ? 1 : Math.min(1, dt / 5);
  stats.speed = n ? (stats.speed ?? mean) + k * (mean - (stats.speed ?? mean)) : null;
  stats.flow += k * (flow - stats.flow);
  stats.stopped += k * (stopped - stats.stopped);
}
let statsShown = 0;
function showStats(now) {
  if (now - statsShown < 250 || !$("stats")) return;
  statsShown = now;
  const fmt = (x) => Math.round(x).toLocaleString("en-US");
  $("s-speed").textContent = stats.speed == null ? "–" : `${fmt(stats.speed / MPH)} mph`;
  $("s-flow").textContent = fmt(Math.round(stats.flow / 10) * 10);
  $("s-stopped").textContent = `${Math.round(stats.stopped)}`;
}

function tick(now) {
  const dt = lastT ? Math.min(0.1, frameTime((now - lastT) / 1000)) : 1 / 60;
  lastT = now;
  if (!state.paused) {
    // the sim always steps by DT; each frame runs as many as real time times the speed calls for
    simAcc = Math.min(simAcc + dt * state.speed * TIME_SCALE, 4);
    while (simAcc >= DT) { simAcc -= DT; step(state.road, DT); measure(DT); }
  }
  draw(now);
  showStats(now);
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------- UI
const coarse = matchMedia("(pointer: coarse)");
const verb = () => (coarse.matches ? "Tap" : "Click");
const HINTS = {
  brake: () => `${verb()} a car to slam its brakes. Hold to keep it stopped.`,
  deer: () => `${verb()} the road to send a deer across.`,
  add: () => `${verb()} the road to add a car.`,
  remove: () => `${verb()} a car to take it off the road.`,
};
const TIPS = {
  brake: () => `Brake (B): ${verb().toLowerCase()} a car to make it brake hard to a stop. Hold to keep it stopped.`,
  deer: () => `Deer (D): ${verb().toLowerCase()} the road to send a deer across. Cars stop for it.`,
  add: () => `Add Car (A): ${verb().toLowerCase()} the road to put a car there.`,
  remove: () => `Remove Car (X): ${verb().toLowerCase()} a car to take it off the road.`,
};
/** While the ring's center says "tap a car to slam its brakes", the header only adds the rest. */
const centerHintUp = () => !background && state.kind === "ring" && state.tool === "brake" && !state.tappedAt;
function syncHint() {
  const el = $("hint");
  if (el) el.textContent = centerHintUp() ? "Hold to keep it stopped." : HINTS[state.tool]();
  for (const b of document.querySelectorAll(".tool[data-tool]")) b.dataset.tooltip = TIPS[b.dataset.tool]();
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
const fmtSpeed = (s) => (s >= 1 ? `${s}×` : s === 0.5 ? "½×" : "¼×");
function syncSpeed() { if ($("speed")) $("speed").textContent = fmtSpeed(state.speed); }
function slower() { state.speed = Math.max(0.25, state.speed / 2); syncSpeed(); }
function faster() { state.speed = Math.min(32, state.speed * 2); syncSpeed(); }

function syncPanel() {
  if (!$("traffic")) return;
  for (const b of document.querySelectorAll("#roads .btn")) b.classList.toggle("is-active", b.dataset.road === state.kind);
  $("c-traffic").hidden = state.kind !== "ring";
  $("c-arrivals").hidden = state.kind !== "open";
  $("traffic").value = settings.perMile; $("v-traffic").textContent = `${settings.perMile} cars/mi`;
  $("behavior").value = settings.behavior;
  $("mix-key").hidden = settings.behavior !== "mixed";
  // what the chosen behavior means, right under the menu (phones can't hover for the tooltip)
  $("behavior-desc").textContent = $("behavior").selectedOptions[0]?.title || "";
  $("arrivals").value = settings.perMin; $("v-arrivals").textContent = `${settings.perMin} cars/min`;
  $("mph").value = settings.mph; $("v-mph").textContent = `${settings.mph} mph`;
  $("follow").value = settings.T; $("v-follow").textContent = `${settings.T.toFixed(1)} s`;
  $("reaction").value = settings.reaction; $("v-reaction").textContent = `${settings.reaction.toFixed(1)} s`;
  $("snooze").value = settings.slowStart; $("v-snooze").textContent = `${Math.round(settings.slowStart * 100)}%`;
  $("pickup").value = settings.aMph; $("v-pickup").textContent = `${settings.aMph.toFixed(1)} mph/s`;
}
function applyDrivers() { Object.assign(state.road, driverParams()); }

if (!background) {
  for (const b of document.querySelectorAll(".tool[data-tool]")) b.addEventListener("click", () => setTool(b.dataset.tool));
  for (const b of document.querySelectorAll("#roads .btn")) b.addEventListener("click", () => {
    if (b.dataset.road === state.kind) return;
    state.kind = b.dataset.road; state.road = null; layout(); restart(); syncPanel(); syncHint();
  });
  $("traffic").addEventListener("input", (e) => { settings.perMile = +e.target.value; matchTraffic(); syncPanel(); });
  $("behavior").addEventListener("change", (e) => { settings.behavior = e.target.value; setBehavior(state.road, settings.behavior); syncPanel(); });
  $("arrivals").addEventListener("input", (e) => { settings.perMin = +e.target.value; state.road.inflow = settings.perMin / 60; syncPanel(); });
  $("mph").addEventListener("input", (e) => { settings.mph = +e.target.value; applyDrivers(); syncPanel(); });
  $("follow").addEventListener("input", (e) => { settings.T = +e.target.value; applyDrivers(); syncPanel(); });
  $("pickup").addEventListener("input", (e) => { settings.aMph = +e.target.value; applyDrivers(); syncPanel(); });
  $("reaction").addEventListener("input", (e) => { settings.reaction = +e.target.value; applyDrivers(); syncPanel(); });
  $("snooze").addEventListener("input", (e) => { settings.slowStart = +e.target.value; applyDrivers(); syncPanel(); });

  $("pause").addEventListener("click", () => { state.paused = !state.paused; syncPause(); });
  $("slower").addEventListener("click", slower);
  $("faster").addEventListener("click", faster);
  $("restart").addEventListener("click", () => restart());

  canvas.addEventListener("pointerdown", onDown);
  addEventListener("pointerup", onUp);
  addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointermove", (e) => { hover = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY } : null; });
  canvas.addEventListener("pointerleave", () => { hover = null; });

  const KEYS = { b: "brake", d: "deer", a: "add", x: "remove" };
  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea")) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector(".cohesion-modal")) return;
    const k = e.key.toLowerCase();
    if (e.code === "Space") { e.preventDefault(); state.paused = !state.paused; syncPause(); }
    else if (k === "r") restart();
    else if (e.key === "[" || e.key === "-") slower();
    else if (e.key === "]" || e.key === "=" || e.key === "+") faster();
    else if (KEYS[k]) setTool(KEYS[k]);
  });
  coarse.addEventListener?.("change", syncHint);

  const panel = document.querySelector("control-panel");
  if (panel) {
    if (innerWidth < 900) panel.setAttribute("collapsed", "");
    new ResizeObserver(() => layout()).observe(panel);
    // where the open panel floats over the road, a tap anywhere else folds it back up
    addEventListener("pointerdown", (e) => {
      if (innerWidth >= 900 || panel.hasAttribute("collapsed") || panel.contains(e.target)) return;
      panel.setAttribute("collapsed", "");
    }, true);
  }
}

addEventListener("resize", () => { layout(); syncHint(); });

layout();
restart();
syncPanel(); syncPause(); syncSpeed(); syncHint();
document.fonts?.ready.then(() => layout());
requestAnimationFrame(tick);

window.traffic = { state, settings, restart, layout, L, setTool, roadAt, carPose };
