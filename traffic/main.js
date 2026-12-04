// Traffic: the view. Draws the road (a circle for the ring, a straight line for the open road),
// the cars on it, and deer. All the driving lives in sim.js.
import { isBackground } from "../shared/cohesion.js";
import { makeRoad, spreadCars, step, addCar, removeCar, addDeer, maxCars, setBehavior, laneOpen, CAR_LEN, MIN_GAP } from "./sim.js";
import { COLORS, speedCss, screenDpr } from "./colors.js";
import { makeCross, stepCross, seedCars, blocks, setClosed, carPoint as crossPoint, lightFor, segAt, LANE_W, ARMS, RING_R, BOX, RING_IN, CURB, RING_HALF, ISLAND_R, RAMP_W, ramps } from "./cross.js";
import "./about.js";

const background = isBackground();
const $ = (id) => document.getElementById(id);
const canvas = $("view");
let ctx = canvas.getContext("2d");   // (pointed at an offscreen canvas while the streets are cached)

const DT = 1 / 40;            // sim time step, s
const DEER_SECS = 2;          // how long a deer stands on the road, sim s
const WALK = 0.45;            // sim seconds a deer takes to step on or off the road
const ROAD_W = 3.7;           // m: a 12 ft highway lane
const CAR_W = 1.8;            // m: about 6 ft, a typical car
const TIME_SCALE = 2;
const EDGE = 16;              // px: the least room between any text on the canvas and the screen edge         // 1× on the speed control runs the sim at twice real time

// ---------------------------------------------------------------- state
// Driver settings are shared by both roads; each road has its own amount of traffic.
// Shown in US units; the sim itself works in meters and seconds.
const MILE = 1609.344, MPH = 0.44704;   // meters in a mile, m/s in a mph
export const settings = { lanes: 2, perMile: 64, perMin: 16, perMinMerge: 26, mph: 70, T: 1, aMph: 1.3, reaction: 1.5, slowStart: 0.1, behavior: "mixed",
  // the crossing: a town street, so its own speed limit and traffic
  control: "light", perMinCross: 14, mphCross: 30,
  // the grid of crossings: the same streets, rows by columns of them
  perMinGrid: 400, gridRows: 8, gridCols: 8 };
export const state = { kind: "ring", road: null, speed: 1, paused: false };
const fades = [];             // cars fading out after removal
const spawns = new Map();     // car -> wall time it was added (scale-in)
const dozing = new Map();     // car -> wall time to stop showing its zzz
const deerViews = new Map();  // deer -> {side, born (sim s), x}
const leaving = [];           // deer stepping off: {x, side, left (sim s)}

const perMeter = () => settings.perMile / MILE;
const isCross = () => state.kind === "crossing" || state.kind === "grid";   // both run on cross.js
const isGrid = () => state.kind === "grid";
/** The grid: crossings a short town block apart, as many rows and columns as you pick. */
const BLOCK = 70;
const grid = () => ({ rows: settings.gridRows, cols: settings.gridCols, block: BLOCK, oneWay: true });
/** The most cars per minute the slider goes to: the grid has many more ways in. */
const maxArrivals = () => (isGrid() ? 800 : 90);
const mphKey = () => (isCross() ? "mphCross" : "mph");
function driverParams() {
  return { v0: settings[mphKey()] * MPH, T: settings.T, a: settings.aMph * MPH, reaction: settings.reaction, slowStart: settings.slowStart };
}

const MERGE_AT = 0.62;        // the merge presets: where along the road the left lane ends
const MERGE_LEN = 600;        // m: merge roads are this long on any screen; the view shows the stretch around the merge
const isMerge = () => state.kind === "merge" || state.kind === "zipper";
/** Lanes on the road: the picker's, but a merge needs at least two. */
// the merges start busy enough to back up, so the two kinds of merging look different
const arrivalsKey = () => (isGrid() ? "perMinGrid" : isCross() ? "perMinCross" : isMerge() ? "perMinMerge" : "perMin");
const arrivals = () => settings[arrivalsKey()];
/** How far before the lane end early mergers start moving over: inside the view, so the ending
 *  lane is seen emptying out on any screen. Zipper drivers wait at least twice as long (sim.js). */
const earlyZone = () => Math.min(450, (L.path.len / L.ppm) * 0.45);
const laneCount = () => (isCross() ? 1 : isMerge() ? Math.max(2, settings.lanes) : settings.lanes);

/** How long each arm of the crossing is: far enough to run off every edge of the screen. */
const crossArm = () => Math.ceil(Math.hypot(W, H) / 2 / L.ppm + 15);
export function restart() {
  if (isCross()) {
    state.road = makeCross({ control: settings.control, arm: crossArm(), ...(isGrid() ? grid() : {}), inflow: arrivals() / 60, seed: (Math.random() * 1e9) | 0, ...driverParams() });
    setBehavior(state.road, settings.behavior);
    // the grid starts with its blocks already busy, so a jam can start soon
    if (isGrid()) seedCars(state.road, 0.8);
    for (let t = 0; t < (isGrid() ? 8 : 60); t += DT * 2) stepCross(state.road, DT * 2);
    fades.length = 0; spawns.clear(); dozing.clear(); stats.speed = null; stats.flow0 = null;
    return;
  }
  const len = roadLength();
  state.road = makeRoad({ length: len, ring: state.kind === "ring", lanes: laneCount(), inflow: arrivals() / 60, seed: (Math.random() * 1e9) | 0, ...driverParams(),
    drop: isMerge() ? { at: len * MERGE_AT, zipper: state.kind === "zipper", early: earlyZone() } : null });
  setBehavior(state.road, settings.behavior);
  if (state.kind === "ring") spreadCars(state.road, perMeter() * len);
  // the ring starts evenly spaced; the open road starts already flowing, end to end
  else for (let t = 0; t < 120; t += DT * 2) step(state.road, DT * 2);
  deerViews.clear(); leaving.length = 0; fades.length = 0; spawns.clear(); dozing.clear();
}

/** Keep the number of cars on the ring matching the traffic setting (cars per km). */
function matchTraffic() {
  const road = state.road;
  if (state.kind !== "ring") return;
  const want = Math.min(maxCars(road), Math.round(perMeter() * road.length));
  while (road.cars.length > want) {
    const c = road.cars[(Math.random() * road.cars.length) | 0];
    fades.push({ x: c.x, v: c.v, acc: 0, lane: c.lane, t0: performance.now() });
    removeCar(road, c);
  }
  while (road.cars.length < want) {
    const spot = biggestGap(road);
    if (!spot) break;
    // join halfway along the biggest gap, at the speed of the car ahead
    const c = addCar(road, spot.x, Math.min(spot.ahead ? spot.ahead.v : road.v0, road.v0), spot.lane);
    spawns.set(c, performance.now());
  }
}
function biggestGap(road) {
  let best = -1, out = null;
  for (let l = 0; l < road.lanes; l++) {
    const cs = road.cars.filter((c) => c.lane === l).sort((a, b) => a.x - b.x);
    if (!cs.length) { if (road.length > best) { best = road.length; out = { x: (l / road.lanes) * road.length, ahead: null, lane: l }; } continue; }
    for (let i = 0; i < cs.length; i++) {
      const next = cs[(i + 1) % cs.length];
      const nx = i + 1 < cs.length ? next.x : next.x + road.length;
      const g = nx - CAR_LEN - cs[i].x;
      if (g > best) { best = g; out = { x: (cs[i].x + CAR_LEN + g / 2 + CAR_LEN / 2) % road.length, ahead: next, lane: l }; }
    }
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
  dpr = screenDpr();
  // the visual viewport is the truest measure of what's on screen (iOS Chrome's inner* can lag)
  W = Math.round(Math.max(innerWidth, visualViewport?.width || 0));
  H = Math.round(Math.max(innerHeight, visualViewport?.height || 0));
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  const R = measureChrome();
  // where text drawn over the scene may go: clear of the header, panel and bar, and off the edges
  L.safe = { left: Math.max(R.left, EDGE), right: Math.min(R.right, W - EDGE), top: Math.max(R.top, EDGE), bottom: Math.min(R.bottom, H - EDGE) };
  let w = Math.max(120, R.right - R.left), h = Math.max(120, R.bottom - R.top);
  if (w > h * 2.4) w = h * 2.4;
  const cx = (R.left + R.right) / 2, cy = (R.top + R.bottom) / 2;
  // pixels per meter: big enough that a car reads as a car on a phone
  L.ppm = Math.max(2.4, Math.min(6, Math.min(w, h) / 190));
  L.laneW = ROAD_W * L.ppm;
  L.lanes = laneCount();
  L.roadW = L.laneW * L.lanes;
  if (isCross()) {
    // the crossing sits in the middle, close enough in to see each car turn
    // (the grid: every crossing in view, as close in as fits)
    L.ppm = isGrid() ? Math.max(0.3, Math.min(6, w / ((settings.gridCols - 1) * BLOCK + 46), h / ((settings.gridRows - 1) * BLOCK + 46)))
      : Math.max(2.4, Math.min(9, Math.min(w, h) / 75));
    L.center = { x: cx, y: cy };
    // the band the streets may be drawn in: clear of the header above and the bar below, so no
    // text ever sits on the asphalt
    L.band = { top: R.top, bottom: R.bottom };
    L.path = straight(cx, cy, cx + 1, cy);   // (unused: nothing runs along one line here)
    // a bigger screen than the crossing was built for needs longer arms
    if (state.road?.cross && (state.road.arm < crossArm() - 10 || (isGrid() ? state.road.rows !== settings.gridRows || state.road.cols !== settings.gridCols : state.road.J.length !== 1))) restart();
    return;
  }
  const pad = L.roadW / 2 + 12;   // room for a deer stepping onto the road from outside
  // where the open road starts; the merges run past it, but their labels line up with it
  L.entry = { x: R.left + pad, y: R.top + pad };
  if (state.kind === "ring") L.path = circleLoop(cx, cy, Math.min(w, h) / 2 - pad);
  // a merge road runs off both sides of the screen, since it's longer than the view
  else if (R.right - R.left >= R.bottom - R.top) L.path = isMerge() ? straight(0, cy, W, cy) : straight(R.left + pad, cy, R.right - pad, cy);
  else L.path = straight(cx, R.top + pad, cx, R.bottom - pad);
  L.gap = 0;
  rescaleRoad();
}
function roadLength() {
  if (state.kind === "ring") return L.path.len / L.ppm;
  return isMerge() ? Math.max(MERGE_LEN, L.path.len / L.ppm) : L.path.len / L.ppm;
}
/** Merge roads are longer than the screen: how far along the road (m) the view starts.
 *  The merge sits in the middle of the screen. */
function viewOff() {
  const road = state.road;
  if (!road || !road.drop) return 0;
  const vis = L.path.len / L.ppm;
  return Math.max(0, Math.min(road.length - vis, road.drop.at - 0.5 * vis));
}
/** On resize the road changes length: stretch everyone along it and keep the traffic per km. */
function rescaleRoad() {
  const road = state.road;
  if (!road || road.cross) return;
  if (road.drop) road.drop.early = earlyZone();
  const next = roadLength(), k = next / road.length;
  if (Math.abs(k - 1) < 1e-6) return;
  road.length = next;
  if (road.drop) road.drop.at *= k;
  for (const c of road.cars) c.x *= k;
  for (const d of road.deer) d.x *= k;
  for (const [, v] of deerViews) v.x *= k;
  matchTraffic();
}

/** Screen position and heading for a distance x (m) along the road. */
export function roadAt(x) {
  return L.path.at(state.kind === "ring" ? x * L.ppm : (x - viewOff()) * L.ppm);
}
function nearestX(px, py) {
  let best = Infinity, bs = 0;
  for (const p of L.path.samples) {
    const d = (p.x - px) ** 2 + (p.y - py) ** 2;
    if (d < best) { best = d; bs = p.s; }
  }
  const x = state.kind === "ring" ? bs / L.ppm : bs / L.ppm + viewOff();
  if (state.kind !== "ring" && (x < 0 || x > state.road.length)) return { x: null, dist: Infinity };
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

/** Sideways offset (px, + is the driver's right) of the middle of lane l, which may be fractional. */
function laneLat(l) { return ((L.lanes - 1) / 2 - l) * L.laneW; }
/** Points along the road from s0 to s1 (px along the path), shifted sideways by lat px. */
function offsetPts(lat, s0, s1, stepPx = 3) {
  const pts = [];
  for (let s = s0; ; s += stepPx) {
    const t = Math.min(s, s1), p = L.path.at(t);
    pts.push({ x: p.x - Math.sin(p.a) * lat, y: p.y + Math.cos(p.a) * lat });
    if (t >= s1) break;
  }
  return pts;
}
function strokePts(pts, close = false) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  if (close) ctx.closePath();
  ctx.stroke();
}
const sOf = (x) => (state.kind === "ring" ? x * L.ppm : (x - viewOff()) * L.ppm);

function drawRoad() {
  const { path, roadW, laneW, lanes } = L;
  const ring = state.kind === "ring", drop = state.road?.drop;
  const s0 = 0, s1 = path.len;
  // a merge road runs on past both edges of the view
  const off = viewOff(), startShown = off <= 0.01, endShown = !state.road || off + path.len / L.ppm >= state.road.length - 0.01;
  ctx.save();
  ctx.strokeStyle = COLORS.road; ctx.fillStyle = COLORS.road;
  ctx.lineCap = ring || !startShown || !endShown ? "butt" : "round"; ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(70, 58, 36, .22)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  if (!drop) {
    ctx.lineWidth = roadW;
    strokePts(ring ? path.samples : offsetPts(0, s0, s1), ring);
  } else {
    // the lanes that go all the way, then the left lane up to where it ends, tapering off
    const keep = lanes - 1, at = sOf(drop.at), taper = Math.min(45, state.road.length * 0.08) * L.ppm;
    ctx.lineWidth = keep * laneW;
    strokePts(offsetPts(laneW / 2, s0, s1));
    const outer = -roadW / 2, inner = outer + laneW;
    const edge = offsetPts(outer, s0, at, 6).concat(offsetPts(inner, at + taper, at + taper));
    const back = offsetPts(inner + 1, s0, at + taper, 6).reverse();
    ctx.beginPath();
    edge.concat(back).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath(); ctx.fill();
    // round off the start of that lane like the rest of the road
    if (startShown) {
      const st = offsetPts(outer + laneW / 2, s0, s0)[0];
      ctx.beginPath(); ctx.arc(st.x, st.y, laneW / 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  // dashed lines between lanes: 10 ft painted, 30 ft gap
  if (lanes > 1) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = Math.max(1, L.ppm * 0.15);
    ctx.setLineDash([3 * L.ppm, 9 * L.ppm]);
    for (let i = 0; i < lanes - 1; i++) {
      const lat = laneLat(i) - laneW / 2;
      const end = drop && i === lanes - 2 ? sOf(drop.at) : s1;
      if (ring) strokePts(offsetPts(lat, 0, path.len, 4), true);
      else strokePts(offsetPts(lat, s0 + (startShown ? laneW : 0), end - (end === s1 && endShown ? laneW : 0), 4));
    }
    ctx.restore();
  }

  if (!ring) {
    // arrows painted at the entrance and exit, in the direction of travel, in every lane
    const arrow = (s, lat, bend = 0) => {
      const p = offsetPts(lat, s, s)[0], a = path.at(s).a + bend;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
      const k = laneW * 0.22;
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = Math.max(1.5, laneW * 0.1);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(-k, -k); ctx.lineTo(0, 0); ctx.lineTo(-k, k);
      if (bend) { ctx.moveTo(0, 0); ctx.lineTo(-k * 2.4, 0); }
      ctx.stroke();
      ctx.restore();
    };
    for (let l = 0; l < lanes; l++) {
      // at both ends of what's on screen, whether or not the road goes on past it
      arrow(s0 + laneW * 1.3, laneLat(l));
      if (!drop || l < lanes - 1) arrow(s1 - laneW * 1.3, laneLat(l));
    }
    // merge arrows in the lane that ends, bending right
    if (drop) for (const back of [70, 35]) arrow(sOf(drop.at - back), laneLat(lanes - 1), 0.5);
    if (drop) drawLaneEndsSign(drop);
  }
}

// ---------------------------------------------------------------- the crossing
/** Screen point for a point in the crossing's meters (center at 0,0). */
const XY = (x, y) => ({ x: L.center.x + x * L.ppm, y: L.center.y + y * L.ppm });
function drawCross() {
  ctx.save();
  // (the band is on the screen, so it stays put while you zoom)
  screenTransform();
  ctx.beginPath(); ctx.rect(0, L.band.top, W, L.band.bottom - L.band.top); ctx.clip();
  worldTransform();
  drawCrossing();
  screenTransform();
  // the streets fade out where the band ends, as if they run on out of sight
  const fade = Math.min(36, (L.band.bottom - L.band.top) * 0.08);
  for (const [y, dir] of [[L.band.top, 1], [L.band.bottom, -1]]) {
    const g = ctx.createLinearGradient(0, y, 0, y + dir * fade);
    g.addColorStop(0, COLORS.land); g.addColorStop(1, "rgba(236,230,216,0)");
    ctx.fillStyle = g; ctx.fillRect(0, Math.min(y, y + dir * fade), W, fade);
  }
  ctx.restore();
  worldTransform();
  if (!isGrid()) drawCrossWaiting();
}
/** The streets don't change from frame to frame, so they're drawn once into an offscreen canvas
 *  (their soft shadow is the slowest thing on a big grid) and copied each frame. */
let streetCache = null;
function drawCrossing() {
  const road = state.road, cv = ctx.canvas;
  const key = [cv.width, cv.height, L.ppm, L.center.x, L.center.y].join();
  // two pictures of the streets: the whole scene unzoomed (always there to fall back on), and a
  // sharp one at the current zoom
  if (!streetCache || streetCache.road !== road || streetCache.key !== key) {
    streetCache = { road, key, base: renderStreets(streetCache?.base, 1, 0, 0), sharp: null };
  }
  const c = streetCache, sharp = c.sharp;
  const fit = sharp && sharp.z === view.z && sharp.x === view.x && sharp.y === view.y;
  if (!fit && (view.z === 1 && view.x === 0 && view.y === 0)) { stretch(c.base); }
  else if (!fit && performance.now() - view.changed < 160) {
    // mid-zoom or mid-pan: stretch what we have (redrawing the big grid every frame is slow): the
    // whole scene first, so nothing is ever blank, then the last sharp picture over it
    stretch(c.base);
    if (sharp) stretch(sharp);
  } else {
    if (!fit) c.sharp = renderStreets(sharp?.canvas, view.z, view.x, view.y);
    stretch(c.sharp);
  }
  drawCrossTraffic();
}
/** Draw a street picture made at view (z, x, y) where it belongs in the current view. */
function stretch(p) {
  const k = view.z / p.z;
  ctx.save(); ctx.setTransform(k, 0, 0, k, dpr * (view.x - p.x * k), dpr * (view.y - p.y * k));
  ctx.drawImage(p.canvas, 0, 0); ctx.restore();
}
/** The streets drawn offscreen at view (z, x, y). */
function renderStreets(old, z, x, y) {
  const cv = ctx.canvas, off = old?.canvas ?? old ?? document.createElement("canvas");
  off.width = cv.width; off.height = cv.height;
  const real = ctx;
  ctx = off.getContext("2d"); ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * x, dpr * y);
  try { drawStreets(); } finally { ctx = real; }
  return { canvas: off, z, x, y };
}
function drawStreets() {
  const road = state.road, k = L.ppm, ring = road.control === "roundabout";
  const reach = road.arm * k, half = road.hw * k;
  const at = (J, x, y) => XY(J.o[0] + x, J.o[1] + y);   // m from crossing J's center, on screen
  ctx.save();
  ctx.fillStyle = COLORS.road; ctx.strokeStyle = COLORS.road;
  ctx.shadowColor = "rgba(70, 58, 36, .22)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  // the streets, end to end, and the curbs rounded off at every corner where two meet, all one
  // shape so the shadow falls once
  const curb = road.curb * k;
  const xs = [...new Set(road.J.map((J) => J.o[0]))], ys = [...new Set(road.J.map((J) => J.o[1]))];
  ctx.beginPath();
  for (const y of ys) { const p = XY(0, y); ctx.rect(p.x - reach, p.y - half, 2 * reach, 2 * half); }
  for (const x of xs) { const p = XY(x, 0); ctx.rect(p.x - half, p.y - reach, 2 * half, 2 * reach); }
  for (const J of road.J) for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const c = at(J, 0, 0), x0 = c.x + sx * half, y0 = c.y + sy * half;
    ctx.moveTo(x0 + sx * curb, y0);
    ctx.quadraticCurveTo(x0, y0, x0, y0 + sy * curb);
    ctx.lineTo(x0, y0); ctx.closePath();
  }
  ctx.fill();
  ctx.shadowColor = "transparent";
  if (ring) {
    for (const J of road.J) {
      const c = at(J, 0, 0);
      ctx.lineWidth = 2 * RING_HALF * k;
      ctx.beginPath(); ctx.arc(c.x, c.y, RING_R * k, 0, Math.PI * 2); ctx.stroke();
    }
    // the lanes into and out of each, paved along the way cars take
    ctx.lineWidth = RAMP_W * k; ctx.lineCap = "butt"; ctx.lineJoin = "round";
    for (const s of ramps(road)) {
      ctx.beginPath();
      s.pts.forEach(([x, y], i) => { const p = XY(x, y); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
      ctx.stroke();
    }
    for (const J of road.J) {
      const c = at(J, 0, 0);
      ctx.fillStyle = "#cfd8b4";
      ctx.beginPath(); ctx.arc(c.x, c.y, ISLAND_R * k, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#b9c79a";
      ctx.beginPath(); ctx.arc(c.x, c.y, (RING_R - LANE_W / 2 - 2.2) * k, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  // paint: the line down the middle of each street, and the lines drivers stop or yield at
  const stop = ring ? RING_IN : BOX;
  ctx.save();
  // (two-way streets in the US get a double yellow line down the middle), from each crossing out
  // to the next one's (meeting halfway) or the end of the street
  ctx.strokeStyle = "rgba(242, 194, 48, .85)"; ctx.lineWidth = Math.max(1, k * 0.12);
  if (!road.oneWay) for (const J of road.J) for (let a = 0; a < 4; a++) {
    const [ux, uy] = ARMS[a], end = J.outb[a].to ? road.block / 2 : road.arm;
    for (const side of [-0.15, 0.15]) {
      const p = at(J, ux * stop + side * uy, uy * stop - side * ux), q = at(J, ux * end + side * uy, uy * end - side * ux);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
  }
  // one-way streets: an arrow down the middle of every block, and on every street coming in
  if (road.oneWay) {
    ctx.fillStyle = "rgba(255,255,255,.55)";
    for (const seg of road.segs) if (seg.street) {
      const [[x0, y0], [x1, y1]] = seg.pts, L2 = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / L2, dy = (y1 - y0) / L2;
      const m = XY(x1 - dx * Math.min(L2 / 2, 30), y1 - dy * Math.min(L2 / 2, 30)), a = 1.1 * k, len = 3.2 * k;
      ctx.beginPath();
      ctx.moveTo(m.x + dx * len, m.y + dy * len);
      ctx.lineTo(m.x - dy * a * 1.4, m.y + dx * a * 1.4);
      ctx.lineTo(m.x + dy * a * 1.4, m.y - dx * a * 1.4);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = a * 0.8;
      ctx.beginPath(); ctx.moveTo(m.x - dx * len, m.y - dy * len); ctx.lineTo(m.x, m.y); ctx.stroke();
    }
  }
  for (const J of road.J) for (let a = 0; a < 4; a++) {
    const [ux, uy] = ARMS[a], line = J.inb[a];
    if (!line) continue;
    const p = segAt(line, line.len);
    // across the incoming lane: solid where drivers may have to stop, teeth where they yield
    const ex = uy, ey = -ux;   // across the road, toward the curb
    const yieldHere = ring || (road.control === "yield" && a % 2 === 1);
    if (road.control === "yield" && a % 2 === 0) continue;   // the main road just goes
    ctx.fillStyle = "rgba(255,255,255,.75)";
    if (yieldHere) {
      for (let i = 0; i < 4; i++) {
        const off = -LANE_W / 2 + (i + 0.5) * LANE_W / 4, m = XY(p.x + ex * off, p.y + ey * off), t = 0.35 * k;
        ctx.beginPath();
        // shark's teeth: each one points at the drivers coming up to it
        ctx.moveTo(m.x + ex * t * 1.2 - ux * t * 0.2, m.y + ey * t * 1.2 - uy * t * 0.2);
        ctx.lineTo(m.x - ex * t * 1.2 - ux * t * 0.2, m.y - ey * t * 1.2 - uy * t * 0.2);
        ctx.lineTo(m.x + ux * t * 2.2, m.y + uy * t * 2.2);
        ctx.closePath(); ctx.fill();
      }
    } else {
      const s0 = XY(p.x - ex * LANE_W / 2, p.y - ey * LANE_W / 2), s1 = XY(p.x + ex * LANE_W / 2, p.y + ey * LANE_W / 2);
      ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = Math.max(2, 0.45 * k);
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();
    }
  }
  ctx.restore();
}
function drawCrossTraffic() {
  const road = state.road, k = L.ppm, ring = road.control === "roundabout", stop = ring ? RING_IN : BOX;
  const at = (J, x, y) => XY(J.o[0] + x, J.o[1] + y);
  if (isGrid()) for (const seg of blocks(road)) if (seg.closed) drawClosed(seg, 1);
  for (const car of road.cars) {
    const q = crossPoint(car), p = XY(q.x, q.y);
    drawCar(car, 1, 1, null, { x: p.x, y: p.y, a: q.a });
  }
  // signs and lights on the right-hand curb at each line, drawn over the cars that pass them
  for (const J of road.J) for (let a = 0; a < 4; a++) {
    const [ux, uy] = ARMS[a];
    if (!J.inb[a]) continue;
    const r = stop + 1.5, side = road.hw + 1.6;
    const p = at(J, r * ux + side * uy, r * uy - side * ux);
    let ex = 0, ey = 0;
    if (road.control === "light" && !ring) {
      drawLight(p, lightFor(road, a), [-ux, -uy]);
      const r = signSize() * 0.36, along = r * 3.8, across = r * 1.45;
      [ex, ey] = ux ? [along, across] : [across, along];
    } else if (road.control === "stop" && !ring) { drawStopSign(p); ex = ey = signSize(); }
    else if (ring || a % 2 === 1) { drawYieldSign(p); ex = ey = signSize() * 1.15; }
    if (ex) signBoxes.push({ id: `sign${J.id}.${a}`, left: p.x - ex, right: p.x + ex, top: p.y - ey, bottom: p.y + ey });
  }
}
/** How many cars are queued to come in on each side, where the middle street on that side comes
 *  into view (one street per side at the lone crossing). */
function drawCrossWaiting() {
  const road = state.road;
  for (let a = 0; a < 4; a++) {
    const ends = road.entries.map((e, i) => ({ ...e, n: road.waiting[i] })).filter((e) => e.k === a);
    const n = ends.reduce((t, e) => t + e.n, 0);
    if (!n) continue;
    const J = ends[(ends.length - 1) >> 1].J, c = XY(J.o[0], J.o[1]);
    const [ux, uy] = ARMS[a];
    // where the street comes on screen, beside its incoming lane
    const room = ux > 0 ? W - c.x : ux < 0 ? c.x : uy < 0 ? c.y - L.band.top : L.band.bottom - c.y;
    const lim = Math.min(room / L.ppm, road.arm - Math.abs(ux ? J.o[0] : J.o[1])) - 8;
    // just off the curb beside the incoming lane, reading away from the street
    const e = XY(J.o[0] + lim * ux + LANE_W * uy, J.o[1] + lim * uy - LANE_W * ux), gap = 6;
    // (never on a sign or light: slide it further from the street until it's clear)
    const clear = (x, y, align) => {
      ctx.save(); ctx.font = `600 13px ${COLORS.ui}`; const tw = ctx.measureText(`${n} waiting`).width; ctx.restore();
      const hw = LANE_W * L.ppm, xs = road.J.map((J) => XY(J.o[0], 0).x), ys = road.J.map((J) => XY(0, J.o[1]).y);
      const box = (x, y) => { const l = align === "right" ? x - tw : x; return { left: l - 3, right: l + tw + 3, top: y - 11, bottom: y + 11 }; };
      const hits = (b) => signBoxes.find((o) => o.left < b.right && b.left < o.right && o.top < b.bottom && b.top < o.bottom);
      const onStreet = (b) => xs.some((sx) => b.left < sx + hw && b.right > sx - hw) || ys.some((sy) => b.top < sy + hw && b.bottom > sy - hw);
      // where it goes, else slid off the sign it hit: away from the street, then along it either way
      const tries = [[x, y]];
      for (let i = 0; i < tries.length && i < 12; i++) {
        const [tx, ty] = tries[i], b = box(tx, ty), hit = hits(b);
        if (!hit && !onStreet(b)) return [tx, ty];
        if (!hit) continue;
        if (ux) tries.push([tx, ux > 0 ? hit.top - 12 : hit.bottom + 12], [hit.left - 4 - (align === "right" ? 0 : tw), ty], [hit.right + 4 + (align === "right" ? tw : 0), ty]);
        else tries.push([uy > 0 ? hit.right + 8 : hit.left - 8, ty], [tx, hit.top - 12], [tx, hit.bottom + 12]);
      }
      return [x, y];
    };
    if (ux) {
      // (between the last cross street and the screen edge; on a narrow screen with no room there,
      // in the block just inside it)
      ctx.save(); ctx.font = `600 13px ${COLORS.ui}`; const tw = ctx.measureText(`${n} waiting`).width; ctx.restore();
      const hw = LANE_W * L.ppm, x = ux > 0 ? Math.min(e.x, L.safe.right) : Math.max(e.x, L.safe.left);
      const tight = ux > 0 ? x - tw < c.x + hw + gap : x + tw > c.x - hw - gap;
      const align = ux > 0 ? "right" : "left";
      const [px, py] = clear(tight ? c.x - ux * (hw + gap) : x, e.y + (ux > 0 ? -1 : 1) * (gap + 8), align);
      overlayText(`${n} waiting`, px, py, { align, id: `waiting${a}` });
    }
    else {
      const align = uy > 0 ? "left" : "right";
      const [px, py] = clear(e.x + (uy > 0 ? gap : -gap), e.y + (uy > 0 ? -8 : 8), align);
      overlayText(`${n} waiting`, px, py, { align, id: `waiting${a}` });
    }
  }
}
/** One scale for every sign and light: with the street, down to the smallest grid. */
const signSize = () => Math.max(2, Math.min(12, L.ppm * 1.3));
/** Soft shadows and glows cost a lot to draw: only where there are few signs (the lone crossing). */
const fewSigns = () => !(state.road?.J?.length > 1);
function drawStopSign(p) {
  const r = signSize();
  ctx.save(); ctx.translate(p.x, p.y);
  if (fewSigns()) { ctx.shadowColor = "rgba(70, 58, 36, .25)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1; }
  ctx.fillStyle = "#c8463c"; ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(1, r * 0.14);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const t = Math.PI / 8 + (i * Math.PI) / 4; ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r); }
  ctx.closePath(); ctx.fill(); ctx.shadowColor = "transparent"; ctx.stroke();
  ctx.restore();
}
function drawYieldSign(p) {
  const r = signSize();
  ctx.save(); ctx.translate(p.x, p.y);
  if (fewSigns()) { ctx.shadowColor = "rgba(70, 58, 36, .25)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1; }
  const tri = (s) => { ctx.beginPath(); ctx.moveTo(-s, -s * 0.6); ctx.lineTo(s, -s * 0.6); ctx.lineTo(0, s * 1.1); ctx.closePath(); };
  ctx.fillStyle = "#c8463c"; tri(r); ctx.fill();
  ctx.shadowColor = "transparent"; ctx.fillStyle = "#fff"; tri(r * 0.55); ctx.translate(0, -r * 0.08); ctx.fill();
  ctx.restore();
}
/** A traffic light seen from above, turned to the drivers it's for: its long side runs along
 *  their lane, red at the end farthest ahead of them (the top, from where they sit). `toward` is
 *  the way those drivers are going. */
function drawLight(p, on, [dx, dy] = [0, -1]) {
  const r = signSize() * 0.36, w = r * 2.9, h = r * 7.6;
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(dx, -dy));
  const glow = fewSigns();
  if (glow) { ctx.shadowColor = "rgba(70, 58, 36, .3)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1; }
  ctx.fillStyle = "#2f3237"; roundRect(ctx, -w / 2, -h / 2, w, h, r); ctx.fill();
  ctx.shadowColor = "transparent";
  const lamps = [["red", "#ff5a4a"], ["yellow", "#ffc83a"], ["green", "#47d17a"]];
  lamps.forEach(([name, col], i) => {
    const y = -h / 2 + r * 1.3 + i * r * 2.5;
    ctx.fillStyle = name === on ? col : "rgba(255,255,255,.12)";
    if (name === on && glow) { ctx.shadowColor = col; ctx.shadowBlur = r * 2.5; }
    ctx.beginPath(); ctx.arc(0, y, r * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.shadowColor = "transparent";
  });
  ctx.restore();
}

/** A yellow "lane ends" diamond beside the ending lane, a way ahead of the merge. */
function drawLaneEndsSign(drop) {
  const vis = L.path.len / L.ppm, off = viewOff();
  const x = Math.max(off + vis * 0.1, drop.at - Math.min(120, vis * 0.35));
  // on the right shoulder, where the sign really goes (and clear of the labels above the road)
  const p = L.path.at(sOf(x)), lat = L.roadW / 2 + 15;
  const cx = p.x - Math.sin(p.a) * lat, cy = p.y + Math.cos(p.a) * lat, r = 10;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#f2c230"; ctx.strokeStyle = "#3b3326"; ctx.lineWidth = 1.2;
  ctx.shadowColor = "rgba(70, 58, 36, .25)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
  ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0; ctx.stroke();
  // the usual picture: two lanes, the left one bending into the right, drawn in the road's direction
  ctx.rotate(p.a + Math.PI / 2);   // "up" on the sign points along the road
  ctx.lineWidth = 1.6; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(2.2, 5); ctx.lineTo(2.2, -5);                       // the lane that goes on
  ctx.moveTo(-2.6, 5); ctx.lineTo(-2.6, 0.5); ctx.quadraticCurveTo(-2.6, -2.5, 1.2, -4.5);   // the one that ends
  ctx.stroke();
  ctx.restore();
}

/** Where a car whose front bumper is at x (m) is drawn: its middle. */
function carPose(x, lat = 0) {
  const p = roadAt(x - CAR_LEN / 2);
  return { x: p.x - Math.sin(p.a) * lat, y: p.y + Math.cos(p.a) * lat, a: p.a };
}
const smooth = (t) => t * t * (3 - 2 * t);
/** Where a car is across the road (px), steering along an S-curve from its old lane while it
 *  changes lanes, and how far its nose is turned along that curve. */
function carLat(car) {
  if (car.lane == null) return { lat: 0, tilt: 0 };
  const from = car.fromLane ?? car.lane, u = car.shift ?? 1;
  if (u >= 1 || from === car.lane) return { lat: laneLat(car.lane), tilt: 0 };
  const lat = laneLat(from + (car.lane - from) * smooth(u));
  // sideways speed against forward speed, both in m/s
  // heading follows the slope of the S-curve: sideways meters per meter of road
  const slope = (laneLat(car.lane) - laneLat(from)) / L.ppm * 6 * u * (1 - u) / (car.shiftLen || 14);
  return { lat, tilt: Math.atan(slope) };
}

function drawCar(car, alpha = 1, scale = 1, fill = null, pose = null) {
  const { lat, tilt } = pose ? { lat: 0, tilt: 0 } : carLat(car);
  const p = pose || carPose(car.x, lat);
  // at least 6 px wide, so the roof marks stay readable on a phone (length stays to scale)
  // (but never wider than half its length, on a big grid seen from far out)
  const cl = CAR_LEN * L.ppm * scale, cw = Math.max(Math.min(6, cl * 0.55), CAR_W * L.ppm * scale);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y); ctx.rotate(p.a + tilt);
  roundRect(ctx, -cl / 2, -cw / 2, cl, cw, Math.min(cw, cl) * 0.32);
  ctx.fillStyle = fill || speedCss(car.v, state.road.v0); ctx.fill();
  if (!fill) {
    // windshield, so you can tell which way it faces
    ctx.fillStyle = "rgba(255,255,255,.4)";
    roundRect(ctx, cl * 0.06, -cw * 0.33, cl * 0.17, cw * 0.66, cw * 0.1); ctx.fill();
    // with mixed drivers, a white roof mark says which kind each one is (color is for speed)
    if (state.road.behavior === "mixed" && car.style && car.style !== "normal") drawMark(car.style, -cl * 0.17, 0, cw * 0.42);
    // brake lights, glowing in proportion to how hard it's braking
    const brake = Math.max(0, Math.min(1, (-(car.acc || 0) - 0.8) / 4));
    if (brake > 0.02) {
      ctx.fillStyle = `rgba(190, 18, 18, ${0.3 + 0.7 * brake})`;
      const r = cw * 0.17;   // (in proportion to the car, however small)
      ctx.beginPath(); ctx.arc(-cl / 2 + r * 0.9, -cw / 2 + r * 1.1, r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-cl / 2 + r * 0.9, cw / 2 - r * 1.1, r, 0, Math.PI * 2); ctx.fill();
    }
    // turn signal: amber, front and back corners on the side they're moving to, blinking
    // (about 1.5 flashes a second like a real one, whatever the sim speed)
    if (car.signal && (performance.now() / 1000 * 1.5) % 1 < 0.55) {
      // small lamps tucked inside the corners, like the brake lights
      // (a faint halo for the glow: a real blur on every blinking car is slow to draw)
      const r = cw * 0.15, side = -car.signal * (cw / 2 - r * 1.1);
      for (const fx of [cl / 2 - r * 1.1, -cl / 2 + r * 1.1]) {
        ctx.fillStyle = "rgba(255, 196, 0, .35)"; ctx.beginPath(); ctx.arc(fx, side, r * 2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffc400"; ctx.beginPath(); ctx.arc(fx, side, r, 0, Math.PI * 2); ctx.fill();
      }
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
  else if (style === "aggressive") { c.moveTo(x + r, y); c.lineTo(x - r * 0.8, y - r); c.lineTo(x - r * 0.8, y + r); c.closePath(); c.fill(); } // arrow forward
  else if (style === "cautious") { c.rect(x - r * 0.3, y - r, r * 0.6, r * 2); c.fill(); }        // bar across, like a stop line
  else if (style === "perfect") { c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); c.stroke(); } // plus
  c.restore();
}

/** The panel's key to the roof marks: little cars drawn by the same code as the ones on the road. */
function drawKey() {
  const dpr = screenDpr();
  for (const cv of document.querySelectorAll("canvas.tj-mark")) {
    const w = cv.clientWidth || 22, h = cv.clientHeight || 10;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const c = cv.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, w / 2 * dpr, h / 2 * dpr);
    roundRect(c, -w / 2, -h / 2, w, h, h * 0.32);
    c.fillStyle = COLORS.go; c.fill();
    c.fillStyle = "rgba(255,255,255,.4)";
    roundRect(c, w * 0.06, -h * 0.33, w * 0.17, h * 0.66, h * 0.1); c.fill();
    if (cv.dataset.style) drawMark(cv.dataset.style, -w * 0.17, 0, h * 0.42, c);
  }
}

/** Three little z's drifting up from a driver who isn't paying attention. They're overlay text
 *  like the labels: upright, inside the safe area, and on whichever side of the road is clear. */
function drawZzz(car, t, fade = 1) {
  const p = carPose(car.x, carLat(car).lat);
  const size = Math.max(14, Math.min(18, L.laneW * 0.8));
  const w = size * 1.6, h = size * 2.3, off = L.laneW * 0.5 + 4;
  // above the car on a road across the screen, beside it on a road down the screen; the other
  // side if a label is already there
  const across = Math.abs(Math.cos(p.a)) > 0.5;
  const box = placeBox(w, h, across
    ? [[p.x - w * 0.2, p.y - off - h], [p.x - w * 0.2, p.y + off]]
    : [[p.x + off, p.y - h * 0.6], [p.x - off - w, p.y - h * 0.6]], "zzz");
  if (!box) return;
  ctx.save();
  screenTransform();
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(251,248,241,.85)"; ctx.fillStyle = "#3d5a80";
  for (let i = 0; i < 3; i++) {
    const k = ((t * 1.4 + i / 3) % 1);         // each z rises and fades, one after another
    const s = size * (0.65 + 0.45 * k);
    const x = box.left + w * (0.3 + 0.4 * k), y = box.bottom - s * 0.5 - (h - s) * k;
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

// ---------------------------------------------------------------- zoom and pan
// The scene is drawn in "world" pixels (the layout at zoom 1) and shown at screen = world·z + p.
// Text over the scene (labels, z's) stays in screen space: upright, the same size, in the safe area.
const view = { z: 1, x: 0, y: 0, kind: null, changed: 0 };
const MAX_ZOOM = 8;
const toScreen = (x, y) => ({ x: x * view.z + view.x, y: y * view.z + view.y });
const toWorld = (x, y) => ({ x: (x - view.x) / view.z, y: (y - view.y) / view.z });
/** Keep the view on the scene: never smaller than the screen, never panned off it. */
function clampView(moved = true) {
  view.z = Math.max(1, Math.min(MAX_ZOOM, view.z));
  view.x = Math.max(W - W * view.z, Math.min(0, view.x));
  view.y = Math.max(H - H * view.z, Math.min(0, view.y));
  if (moved) view.changed = performance.now();
}
/** Zoom by k around the screen point (sx, sy), which stays put. */
function zoomAt(sx, sy, k) {
  const w = toWorld(sx, sy);
  view.z = Math.max(1, Math.min(MAX_ZOOM, view.z * k));
  view.x = sx - w.x * view.z; view.y = sy - w.y * view.z;
  clampView();
}
function resetView() { view.z = 1; view.x = 0; view.y = 0; view.changed = performance.now(); }
const worldTransform = () => ctx.setTransform(dpr * view.z, 0, 0, dpr * view.z, dpr * view.x, dpr * view.y);
const screenTransform = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

let hover = null;
function draw(now) {
  // a new road opens fitted (the grid: every crossing in view); a new grid size keeps the zoom
  if (view.kind !== state.kind) { view.kind = state.kind; resetView(); }
  clampView(false);   // (the screen may have changed size)
  screenTransform();
  ctx.fillStyle = COLORS.land; ctx.fillRect(0, 0, W, H);
  worldTransform();
  overlayBoxes.length = 0; signBoxes.length = 0;
  if (isCross()) { drawCross(); drawHover(); return; }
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
    if (state.kind !== "ring") {
      const lo = viewOff(), hi = Math.min(road.length, lo + L.path.len / L.ppm);
      alpha = Math.max(0, Math.min(1, (car.x - CAR_LEN - lo) / CAR_LEN, (hi - car.x + CAR_LEN) / CAR_LEN));
    }
    const t0 = spawns.get(car);
    if (t0 != null) { const k = Math.min(1, (now - t0) / 250); scale = 0.5 + 0.5 * ease(k); alpha *= k; if (k >= 1) spawns.delete(car); }
    if (alpha > 0) drawCar(car, alpha, scale);
  }
  // a driver who hasn't noticed the car ahead pulling away
  // (kept up for a moment after they wake, since the doze itself is over in a blink at 1×)
  for (const car of road.cars) if (car.asleep > 0) dozing.set(car, now + 700);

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
  drawQueue();
  // after the labels, so the z's keep clear of them
  for (const [car, until] of dozing) {
    if (until < now || car.gone || !road.cars.includes(car)) { dozing.delete(car); continue; }
    drawZzz(car, now / 1000, Math.min(1, (until - now) / 250));
  }
  drawHover();
  if (DEBUG) drawStripes();
}

// ?debug: an on-screen readout of the scaling numbers, for finding why the canvas looks soft on a
// phone (the same check as Mini KSP's). The stripes below are one device pixel wide, drawn into
// the main canvas; the patch in the readout is the same pattern on a tiny separate canvas. If the
// readout's stripes are crisp and the main canvas's are mush, the main canvas is being resampled.
const DEBUG = new URLSearchParams(location.search).has("debug");
function drawStripes() {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const x0 = Math.round(canvas.width / 2 - 60), y0 = Math.round(canvas.height * 0.35);
  for (let x = 0; x < 120; x++) { ctx.fillStyle = x % 2 ? "#fff" : "#000"; ctx.fillRect(x0 + x, y0, 1, 40); }
  ctx.restore();
}
if (DEBUG) {
  // ?debug&fixed puts the canvas back to position: fixed, to compare the two on a phone
  if (new URLSearchParams(location.search).has("fixed")) canvas.style.position = "fixed";
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:8px;top:45%;z-index:99;background:#000d;color:#0f0;font:12px/1.35 monospace;padding:8px;white-space:pre;pointer-events:none;border-radius:6px";
  const text = document.createElement("div"), mini = document.createElement("canvas");
  const mdpr = screenDpr();
  mini.width = 120; mini.height = 30;
  mini.style.cssText = `display:block;margin-top:6px;width:${120 / mdpr}px;height:${30 / mdpr}px`;
  const mg = mini.getContext("2d");
  for (let x = 0; x < 120; x++) { mg.fillStyle = x % 2 ? "#fff" : "#000"; mg.fillRect(x, 0, 1, 30); }
  box.append(text, mini);
  document.body.append(box);
  let hw = 1;
  for (const r of [4, 3, 2.5, 2, 1.5]) if (matchMedia(`(-webkit-min-device-pixel-ratio: ${r})`).matches) { hw = r; break; }
  setInterval(() => {
    const r = canvas.getBoundingClientRect(), vv = visualViewport;
    text.textContent = [
      `inner     ${innerWidth} x ${innerHeight}`,
      `vv        ${vv?.width.toFixed(1)} x ${vv?.height.toFixed(1)} scale ${vv?.scale.toFixed(3)}`,
      `dpr       ${devicePixelRatio}  hw ${hw}  used ${dpr.toFixed(3)}`,
      `backing   ${canvas.width} x ${canvas.height}`,
      `css size  ${canvas.style.width} x ${canvas.style.height}  ${getComputedStyle(canvas).position}`,
      `laid out  ${r.width.toFixed(1)} x ${r.height.toFixed(1)} at ${r.x.toFixed(1)},${r.y.toFixed(1)}`,
      `px/css    ${(canvas.width / r.width).toFixed(3)} x ${(canvas.height / r.height).toFixed(3)}`,
      `docW      ${document.documentElement.clientWidth}  screen ${screen.width} x ${screen.height}`,
      `ua        ${navigator.userAgent.match(/(CriOS|Version)\/[\d.]+/)?.[0] || ""}`,
    ].join("\n");
  }, 400);
}

// ---------------------------------------------------------------- text over the scene
// Every label drawn on the canvas goes through overlayText, on every road, so they all keep the
// same margins: each one is nudged to stay inside L.safe. overlayBoxes lists what was drawn this
// frame (the UI test checks them).
const overlayBoxes = [];
/** The signs and lights drawn this frame (screen boxes), for keeping text off them. */
const signBoxes = [];
/** Draw text with its anchor at (x, y), kept inside the safe area. align: left | center | right. */
/** The first of the candidate spots (left, top) for a w×h box that, once moved inside the safe
 *  area, doesn't cover anything already drawn over the scene. Records it; null if none fits. */
function placeBox(w, h, spots, id) {
  for (const [wx, wy] of spots) {
    const { x, y } = toScreen(wx, wy);
    const left = Math.max(L.safe.left, Math.min(L.safe.right - w, x));
    const top = Math.max(L.safe.top, Math.min(L.safe.bottom - h, y));
    const box = { id, left, top, right: left + w, bottom: top + h };
    if (overlayBoxes.some((b) => b.left < box.right && box.left < b.right && b.top < box.bottom && box.top < b.bottom)) continue;
    overlayBoxes.push(box);
    return box;
  }
  return null;
}

function overlayText(text, wx, wy, { align = "left", size = 13, alpha = 1, maxW = Infinity, id = text } = {}) {
  const { x, y } = toScreen(wx, wy);
  ctx.save();
  screenTransform();
  let s = size;
  ctx.font = `600 ${s}px ${COLORS.ui}`;
  while (s > 12 && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = `600 ${s}px ${COLORS.ui}`; }
  const w = ctx.measureText(text).width, h = s * 1.2;
  let left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  left = Math.max(L.safe.left, Math.min(L.safe.right - w, left));
  const top = Math.max(L.safe.top, Math.min(L.safe.bottom - h, y - h / 2));
  ctx.globalAlpha = alpha; ctx.fillStyle = COLORS.muted;
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText(text, left, top + h / 2);
  ctx.restore();
  overlayBoxes.push({ id, left, top, right: left + w, bottom: top + h });
}

/** Any road with an entrance: how many cars are queued up there, waiting for room to pull in.
 *  Next to where the road comes on screen. */
function drawQueue() {
  const road = state.road;
  if (road.ring || !road.waiting) return;
  const p = L.path.at(0);
  const text = `${road.waiting} waiting`;
  // above a horizontal road; beside a vertical one, clear of the asphalt
  // (at the open road's starting point, even on a merge road that runs off the screen)
  if (Math.abs(Math.cos(p.a)) > 0.5) overlayText(text, Math.max(p.x, L.entry.x), p.y - L.roadW / 2 - 13, { id: "waiting" });
  else overlayText(text, p.x + L.roadW / 2 + 10, Math.max(p.y, L.entry.y) + 13, { id: "waiting" });
}

/** In the middle of the ring, until the first deer: what to do. */
function drawCenterHint(now) {
  if (background || state.kind !== "ring") return;
  const a = state.tappedAt ? 1 - (now - state.tappedAt) / 600 : 1;
  if (a <= 0) return;
  const c = roadAt(state.road.length / 2), top = roadAt(0);
  const cx = top.x, cy = (top.y + c.y) / 2, r = (c.y - top.y) / 2;
  if (r < 70) return;
  overlayText(`${verb()} the road to send a deer across`, cx, cy, { align: "center", size: Math.max(15, Math.min(22, r / 9)), alpha: a, maxW: r * 1.7, id: "center-hint" });
}

// ---------------------------------------------------------------- closing streets (the grid)
/** The block of street nearest (x, y) on screen (world px), if it's close enough to mean it. */
function pickBlock(x, y) {
  if (!isGrid()) return null;
  const road = state.road, reach = Math.max(14 / view.z, road.hw * L.ppm * 1.8);
  let best = null, bd = reach;
  for (const seg of blocks(road)) {
    const [[x0, y0], [x1, y1]] = seg.pts, a = XY(x0, y0), b = XY(x1, y1);
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = ((x - a.x) * dx + (y - a.y) * dy) / l2;
    if (t < 0.05 || t > 0.95) continue;   // (not the crossings themselves)
    const d = Math.hypot(a.x + t * dx - x, a.y + t * dy - y);
    if (d < bd) { bd = d; best = seg; }
  }
  return best;
}
/** A street may close unless it's the last way out of the crossing it leaves. */
function canClose(seg) {
  const J = state.road.J.find((J) => J.outb.includes(seg));
  return !J || J.outb.some((o) => o && o !== seg && !o.closed);
}
/** A closed block: faded, with a striped barrier across each end. */
function drawClosed(seg, alpha) {
  const road = state.road, k = L.ppm;
  const [[x0, y0], [x1, y1]] = seg.pts, len = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / len, dy = (y1 - y0) / len;
  const half = road.hw * k, a = XY(x0, y0), b = XY(x1, y1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(236,230,216,.55)";
  ctx.translate(a.x, a.y); ctx.rotate(Math.atan2(dy, dx));
  const L2 = len * k;
  ctx.fillRect(0, -half, L2, half * 2);
  const bar = Math.max(1.5, 1.4 * k), n = 6;
  for (const at of [1.5 * k, L2 - 1.5 * k - bar]) {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? "#fbf8f1" : "#e07a2f";
      ctx.fillRect(at, -half + (2 * half * i) / n, bar, (2 * half) / n);
    }
  }
  ctx.restore();
}
function toggleBlock(seg) {
  if (!seg.closed && !canClose(seg)) return false;
  setClosed(state.road, seg, !seg.closed);
  markChange();
  return true;
}

function drawHover() {
  if (hover && isGrid() && !gesture.drag && !background) {
    const w = toWorld(hover.x, hover.y), seg = pickBlock(w.x, w.y);
    if (seg && !seg.closed && canClose(seg)) drawClosed(seg, 0.45);
    canvas.style.cursor = seg && (seg.closed || canClose(seg)) ? "pointer" : "default";
    return;
  }
  if (!hover || background || gesture.drag) { canvas.style.cursor = gesture.drag ? "grabbing" : "default"; return; }
  const w = toWorld(hover.x, hover.y), target = pick(w.x, w.y);
  if (target.x != null) drawDeerAt(deerSpot(target.x), 0, 1, 0.45);
  canvas.style.cursor = target.x != null ? "pointer" : "default";
}

// ---------------------------------------------------------------- picking and tools
function pick(px, py) {
  if (isCross()) return { car: null, x: null };   // no deer in town
  const reach = Math.max(20, L.roadW * 1.6);
  let car = null, best = reach;
  for (const c of state.road.cars) {
    if (c.gone) continue;
    const p = carPose(c.x, carLat(c).lat);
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

// One finger or the mouse: a tap sends a deer, a drag pans. Two fingers pinch to zoom and pan.
const gesture = { pts: new Map(), drag: false, start: null, last: null };
const TAP_SLOP = 8;
function onDown(e) {
  if (background) return;
  canvas.setPointerCapture?.(e.pointerId);
  gesture.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture.pts.size === 1) { gesture.start = { x: e.clientX, y: e.clientY }; gesture.drag = false; }
  else gesture.drag = true;   // a second finger: never a tap
  gesture.last = pinchOf();
}
/** The middle of the fingers and how far apart they are. */
function pinchOf() {
  const ps = [...gesture.pts.values()], n = ps.length;
  if (!n) return null;
  const x = ps.reduce((a, p) => a + p.x, 0) / n, y = ps.reduce((a, p) => a + p.y, 0) / n;
  return { x, y, d: n > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0, n };
}
function onMove(e) {
  if (!gesture.pts.has(e.pointerId)) return;
  gesture.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!gesture.drag && Math.hypot(e.clientX - gesture.start.x, e.clientY - gesture.start.y) > TAP_SLOP) gesture.drag = true;
  if (!gesture.drag) return;
  const now = pinchOf(), was = gesture.last;
  if (was && now.n === was.n) {
    if (now.n > 1 && was.d > 0) zoomAt(was.x, was.y, now.d / was.d);
    view.x += now.x - was.x; view.y += now.y - was.y;
    clampView();
  }
  gesture.last = now;
}
function onUp(e) {
  if (!gesture.pts.has(e.pointerId)) return;
  gesture.pts.delete(e.pointerId);
  if (!gesture.pts.size && !gesture.drag && e.type === "pointerup") onTap(e);
  gesture.last = pinchOf();
  if (!gesture.pts.size) gesture.drag = false;
}
function onTap(e) {
  if (background) return;
  const w = toWorld(e.clientX, e.clientY);
  if (isGrid()) { const seg = pickBlock(w.x, w.y); if (seg) toggleBlock(seg); return; }
  const { x } = pick(w.x, w.y);
  if (x == null) return;
  addDeer(state.road, deerSpot(x), DEER_SECS);
  if (!state.tappedAt) { state.tappedAt = performance.now(); syncHint(); }
}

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
  if (state.road.cross) {
    // the crossing: everyone on screen, and cars through it in the last minute
    const road = state.road, cars = road.cars.filter((c) => !c.gone), n = cars.length;
    const mean = n ? cars.reduce((a, c) => a + c.v, 0) / n : 0;
    const last = road.out.filter((t) => t > road.time - 60).length, span = Math.min(60, road.time);
    const k = stats.speed == null ? 1 : Math.min(1, dt / 5);
    stats.speed = n ? (stats.speed ?? mean) + k * (mean - (stats.speed ?? mean)) : null;
    stats.flow = span > 0 ? (last / span) * 3600 : 0;
    if (road.J.length > 1) {
      // the grid: cars per hour past a point on its blocks, on average (cars per meter of block
      // times their speed), since a trip across it takes minutes
      const blocks = (road.blocks ??= road.segs.filter((s) => s.street && typeof s.to === "object" && s.id.startsWith("out")));
      const len = blocks.reduce((a, s) => a + s.len, 0), v = blocks.reduce((a, s) => a + s.cars.reduce((b, c) => b + c.v, 0), 0);
      const now = len ? (v / len) * 3600 : 0;
      stats.flow = stats.flow0 == null ? now : stats.flow0 + k * (now - stats.flow0);
      stats.flow0 = stats.flow;
    }
    stats.stopped = cars.filter((c) => c.v < 2 * MPH).length;
    return;
  }
  // the stretch of road on screen (all of it, except on the merges, which run past the edges)
  const road = state.road, lo = road.ring ? 0 : viewOff(), len = road.ring ? road.length : Math.min(road.length - lo, L.path.len / L.ppm);
  let cars = road.cars.filter((c) => !c.gone && c.x >= lo && c.x <= lo + len + CAR_LEN);
  // never say "no cars" while there are cars: if none are in view, count the whole road
  if (!cars.length) cars = road.cars.filter((c) => !c.gone);
  const n = cars.length;
  const mean = n ? cars.reduce((a, c) => a + c.v, 0) / n : 0;
  const flow = (cars.reduce((a, c) => a + c.v, 0) / len) * 3600;
  const stopped = cars.filter((c) => c.v < 2 * MPH).length;
  const k = stats.speed == null ? 1 : Math.min(1, dt / 5);
  stats.speed = n ? (stats.speed ?? mean) + k * (mean - (stats.speed ?? mean)) : null;
  stats.flow += k * (flow - stats.flow);
  stats.stopped = stopped;   // a count you can check against the road, so not smoothed
}
let statsShown = 0;
function showStats(now) {
  if (now - statsShown < 250 || !$("stats")) return;
  statsShown = now;
  const fmt = (x) => Math.round(x).toLocaleString("en-US");
  // (counts of a thousand or more as 1.4k or 12k, so the line fits on a phone)
  const fmtK = (x) => (x < 1000 ? fmt(x) : x < 9950 ? `${(x / 1000).toFixed(1)}k` : `${Math.round(x / 1000)}k`);
  const none = stats.speed == null;
  $("stats").classList.toggle("tj-none", none);
  $("graph-wrap")?.classList.toggle("tj-none", none && !graph.pts.length);
  if (!$("s-wait-wrap").hidden || graph.metric !== "waiting") drawGraph();
  else { graph.metric = "speed"; syncGraphPick(); }
  $("s-none").textContent = none ? "no cars" : "";
  if (none) return;
  $("s-speed").textContent = `${fmt(stats.speed / MPH)} mph`;
  $("s-flow").textContent = fmtK(Math.round(stats.flow / 10) * 10);
  $("s-stopped").textContent = fmtK(stats.stopped);
  // the grid has too many ways in to label each: one total, up here
  $("s-wait-wrap").hidden = !isGrid();
  if (isGrid()) $("s-wait").textContent = fmtK(state.road.waiting.reduce((a, b) => a + b, 0));
}

// ---------------------------------------------------------------- the graph
// A rolling window of one stat over the last few minutes of sim time, with a line at each change
// of setting, so you can see what the change did.
const GRAPH_SECS = 240;
const METRICS = {
  speed: { get: () => (stats.speed == null ? null : stats.speed / MPH), unit: "mph" },
  flow: { get: () => stats.flow, unit: "cars/hr" },
  stopped: { get: () => stats.stopped, unit: "stopped" },
  waiting: { get: () => (isGrid() ? state.road.waiting.reduce((a, b) => a + b, 0) : null), unit: "waiting" },
};
const graph = { metric: "speed", t: 0, pts: [], marks: [], kind: null, road: null, last: 0 };
/** Each second of sim time, note every stat (so switching what's graphed shows its history too). */
function recordGraph() {
  const road = state.road;
  if (graph.kind !== state.kind) { graph.kind = state.kind; graph.pts.length = 0; graph.marks.length = 0; graph.road = road; graph.last = road.time; }
  // (a restart, from a new grid size say, keeps the history, with a line where it happened)
  if (graph.road !== road) { if (graph.road) markChange(); graph.road = road; graph.last = road.time; }
  graph.t += road.time - graph.last; graph.last = road.time;
  const lastT = graph.pts.at(-1)?.t ?? -Infinity;
  if (graph.t - lastT < 1) return;
  const p = { t: graph.t };
  for (const [k, m] of Object.entries(METRICS)) p[k] = m.get();
  graph.pts.push(p);
  while (graph.pts.length && graph.pts[0].t < graph.t - GRAPH_SECS) graph.pts.shift();
  while (graph.marks.length && graph.marks[0] < graph.t - GRAPH_SECS) graph.marks.shift();
}
/** A setting changed: a line in the graph here (a slider dragged for a while makes one line). */
function markChange() {
  if (graph.marks.length && graph.t - graph.marks.at(-1) < 3) graph.marks[graph.marks.length - 1] = graph.t;
  else graph.marks.push(graph.t);
}
function drawGraph() {
  const cv = $("graph"); if (!cv) return;
  const w = cv.clientWidth, h = cv.clientHeight, r = screenDpr();
  if (!w || !h) return;
  if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
  const g = cv.getContext("2d");
  g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement), ink = css.getPropertyValue("--accent").trim() || "#3d5a80", muted = css.getPropertyValue("--muted").trim() || "#5f5b54";
  const key = graph.metric, pts = graph.pts.filter((p) => p[key] != null);
  const t1 = graph.t, t0 = t1 - GRAPH_SECS, top = 12, bottom = h - 2;
  const X = (t) => ((t - t0) / GRAPH_SECS) * w;
  const max = Math.max(1, ...pts.map((p) => p[key])) * 1.1;
  const Y = (v) => bottom - (v / max) * (bottom - top);
  // the floor, and the scale at the top left
  g.strokeStyle = "rgba(95,91,84,.35)"; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, bottom + 0.5); g.lineTo(w, bottom + 0.5); g.stroke();
  g.fillStyle = muted; g.font = `500 9px ${css.getPropertyValue("--font-mono") || "monospace"}`; g.textBaseline = "top";
  const fmt = (x) => (x >= 1000 ? `${(x / 1000).toFixed(x >= 9950 ? 0 : 1)}k` : `${Math.round(x)}`);
  g.fillText(`${fmt(max / 1.1)} ${METRICS[key].unit} max`, 0, 0);
  // a line at each change of setting
  g.strokeStyle = "rgba(95,91,84,.7)"; g.setLineDash([2, 2]);
  for (const m of graph.marks) { const x = Math.round(X(m)) + 0.5; g.beginPath(); g.moveTo(x, top - 2); g.lineTo(x, bottom); g.stroke(); }
  g.setLineDash([]);
  if (pts.length < 2) return;
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(X(p.t), Y(p[key])) : g.moveTo(X(p.t), Y(p[key]))));
  g.strokeStyle = ink; g.lineWidth = 1.5; g.lineJoin = "round"; g.stroke();
}
function syncGraphPick() {
  for (const el of document.querySelectorAll("[data-metric]")) el.classList.toggle("is-graphed", el.dataset.metric === graph.metric);
}

function tick(now) {
  const dt = lastT ? Math.min(0.1, frameTime((now - lastT) / 1000)) : 1 / 60;
  lastT = now;
  if (!state.paused) {
    // the sim always steps by DT; each frame runs as many as real time times the speed calls for
    simAcc = Math.min(simAcc + dt * state.speed * TIME_SCALE, 4);
    // (the crossings take a longer step: their drivers are as smooth at it and a big grid has
    // many cars. And never more than ~12 ms of sim per frame: when the computer can't keep up,
    // the sim runs slower instead of the page stuttering)
    const h = state.road.cross ? 1 / 20 : DT, t0 = performance.now();
    while (simAcc >= h) {
      simAcc -= h; (state.road.cross ? stepCross : step)(state.road, h); measure(h); recordGraph();
      if (performance.now() - t0 > 12) { simAcc = 0; break; }
    }
  }
  draw(now);
  showStats(now);
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------- UI
const coarse = matchMedia("(pointer: coarse)");
const verb = () => (coarse.matches ? "Tap" : "Click");
/** While the ring's center says what to tap, the header only adds the rest. */
const centerHintUp = () => !background && state.kind === "ring" && !state.tappedAt;
/** What drivers do on each merge road, said in the header line. */
const CAPTIONS = {
  merge: "Early merge: drivers leave the ending lane as soon as they see it's ending.",
  zipper: "Zipper merge: in a backup, both lanes run to the end, then cars take turns.",
};
/** What each kind of crossing does, said in the header line. */
const CROSS_CAPTIONS = {
  light: "Traffic light: each road gets green in turn. Left turns wait for a gap in oncoming traffic.",
  stop: "All-way stop: everyone stops, then goes in the order they got there.",
  yield: "Yield signs: the side road waits for a gap in main-road traffic.",
  roundabout: "Roundabout: cars coming in yield to cars already going around.",
};
const GRID_CAPTIONS = {
  light: "A grid of crossings, each with a traffic light.",
  stop: "A grid of crossings, each an all-way stop.",
  yield: "A grid of crossings, the side streets yielding at each.",
  roundabout: "A grid of roundabouts.",
};
function hintFor(kind, centerUp, control = settings.control) {
  if (kind === "grid") return `${GRID_CAPTIONS[control]} Cars turn at random at every crossing. ${verb()} a street to close it.`;
  if (kind === "crossing") return CROSS_CAPTIONS[control];
  const cap = CAPTIONS[kind];
  return cap ? `${cap} ${verb()} the road for a deer.`
    : centerUp ? "Cars brake for deer, and the slowdown spreads back."
    : `${verb()} the road to send a deer across. Cars stop for it.`;
}
function syncHint() {
  const el = $("hint");
  if (!el) return;
  // the header is as tall as its longest line ever gets, so the road sits at the same height on
  // every road instead of moving when a caption wraps onto another line
  el.style.minHeight = "";
  let tallest = 0;
  for (const kind of ["ring", "open", "merge", "zipper"]) for (const up of [true, false]) {
    el.textContent = hintFor(kind, up); tallest = Math.max(tallest, el.getBoundingClientRect().height);
  }
  for (const kind of ["crossing", "grid"]) for (const control of Object.keys(CROSS_CAPTIONS)) {
    el.textContent = hintFor(kind, false, control); tallest = Math.max(tallest, el.getBoundingClientRect().height);
  }
  el.style.minHeight = tallest + "px";
  el.textContent = hintFor(state.kind, centerHintUp());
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
  $("c-lanes").hidden = isCross();
  $("c-control").hidden = !isCross();
  for (const b of document.querySelectorAll("#control .btn")) b.classList.toggle("is-active", b.dataset.control === settings.control);
  $("c-arrivals").hidden = state.kind === "ring";
  for (const b of document.querySelectorAll("#lanes .btn")) {
    b.classList.toggle("is-active", +b.dataset.lanes === laneCount());
    b.disabled = isMerge() && +b.dataset.lanes < 2;
    b.title = b.disabled ? "A merge needs at least two lanes: one of them ends." : `${b.dataset.lanes} lane${b.dataset.lanes > 1 ? "s" : ""}`;
  }
  $("traffic").value = settings.perMile; $("v-traffic").textContent = `${settings.perMile}`;
  $("behavior").value = settings.behavior;
  $("mix-key").hidden = settings.behavior !== "mixed";
  if (settings.behavior === "mixed") drawKey();
  // what the chosen behavior means, right under the menu (phones can't hover for the tooltip)
  $("behavior-desc").textContent = $("behavior").selectedOptions[0]?.title || "";
  $("arrivals").max = maxArrivals(); $("arrivals").step = isGrid() ? 5 : 1;
  $("c-grid").hidden = !isGrid();
  $("rows").value = settings.gridRows; $("v-rows").textContent = `${settings.gridRows}`;
  $("cols").value = settings.gridCols; $("v-cols").textContent = `${settings.gridCols}`;
  $("arrivals").value = arrivals(); $("v-arrivals").textContent = `${arrivals()}`;
  $("mph").value = settings[mphKey()]; $("v-mph").textContent = `${settings[mphKey()]} mph`;
  $("follow").value = settings.T; $("v-follow").textContent = `${settings.T.toFixed(1)} s`;
  $("reaction").value = settings.reaction; $("v-reaction").textContent = `${settings.reaction.toFixed(1)} s`;
  $("snooze").value = settings.slowStart; $("v-snooze").textContent = `${Math.round(settings.slowStart * 100)}%`;
  $("pickup").value = settings.aMph; $("v-pickup").textContent = `${settings.aMph.toFixed(1)} mph/s`;
}
/** Forget the cars queued to come in (one count on most roads, one per arm at the crossing). */
function clearBacklog(road) { road.waiting = Array.isArray(road.waiting) ? road.waiting.map(() => 0) : 0; }
function applyDrivers() { Object.assign(state.road, driverParams()); }

if (!background) {
  for (const b of document.querySelectorAll("#roads .btn")) b.addEventListener("click", () => {
    if (b.dataset.road === state.kind) return;
    state.kind = b.dataset.road; state.road = null; layout(); restart(); syncPanel(); syncHint();
  });
  for (const b of document.querySelectorAll("#control .btn")) b.addEventListener("click", () => {
    if (b.dataset.control === settings.control) return;
    settings.control = b.dataset.control; restart(); syncPanel(); syncHint();
  });
  for (const b of document.querySelectorAll("#lanes .btn")) b.addEventListener("click", () => {
    if (b.disabled || +b.dataset.lanes === laneCount()) return;
    // keep the same traffic in each lane
    settings.perMile = Math.min(300, Math.round(settings.perMile * +b.dataset.lanes / laneCount()));
    settings.lanes = +b.dataset.lanes; state.road = null; layout(); restart(); syncPanel();
  });
  $("traffic").addEventListener("input", (e) => { settings.perMile = +e.target.value; matchTraffic(); syncPanel(); });
  $("behavior").addEventListener("change", (e) => { settings.behavior = e.target.value; setBehavior(state.road, settings.behavior); syncPanel(); });
  $("arrivals").addEventListener("input", (e) => { settings[arrivalsKey()] = +e.target.value; state.road.inflow = arrivals() / 60; clearBacklog(state.road);   // a new rate is new demand: the old backlog took another route
    syncPanel(); });
  for (const [id, key] of [["rows", "gridRows"], ["cols", "gridCols"]]) $(id).addEventListener("input", (e) => {
    if (+e.target.value === settings[key]) return;
    settings[key] = +e.target.value; layout(); syncPanel();
  });
  $("mph").addEventListener("input", (e) => { settings[mphKey()] = +e.target.value; applyDrivers(); syncPanel(); });
  $("follow").addEventListener("input", (e) => { settings.T = +e.target.value; applyDrivers(); syncPanel(); });
  $("pickup").addEventListener("input", (e) => { settings.aMph = +e.target.value; applyDrivers(); syncPanel(); });
  $("reaction").addEventListener("input", (e) => { settings.reaction = +e.target.value; applyDrivers(); syncPanel(); });
  $("snooze").addEventListener("input", (e) => { settings.slowStart = +e.target.value; applyDrivers(); syncPanel(); });

  $("pause").addEventListener("click", () => { state.paused = !state.paused; syncPause(); });
  $("slower").addEventListener("click", slower);
  $("faster").addEventListener("click", faster);
  $("restart").addEventListener("click", () => restart());

  // the graph: tap a number to graph it; a line wherever a setting changes
  for (const el of document.querySelectorAll("[data-metric]")) el.addEventListener("click", () => { graph.metric = el.dataset.metric; syncGraphPick(); drawGraph(); });
  syncGraphPick();
  const panelEl = document.querySelector("control-panel");
  panelEl?.addEventListener("input", (e) => { if (e.target.matches("input, select")) markChange(); });
  panelEl?.addEventListener("change", (e) => { if (e.target.matches("select")) markChange(); });
  panelEl?.addEventListener("click", (e) => { if (e.target.closest("#control .btn, #lanes .btn")) markChange(); });
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", (e) => { onMove(e); hover = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY } : null; });
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", () => { hover = null; });
  canvas.addEventListener("wheel", (e) => {
    if (background) return;
    e.preventDefault();
    // a mouse wheel's notch and a trackpad's pinch (which comes as ctrl + wheel) both zoom
    const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoomAt(e.clientX, e.clientY, Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });

  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea")) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector(".cohesion-modal")) return;
    const k = e.key.toLowerCase();
    if (e.code === "Space") { e.preventDefault(); state.paused = !state.paused; syncPause(); }
    else if (k === "r") restart();
    else if (k === "0") resetView();
    else if (e.key === "[" || e.key === "-") slower();
    else if (e.key === "]" || e.key === "=" || e.key === "+") faster();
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
// iOS: redraw sharp if the visual viewport (zoom, URL bar) changes, and for a while after load,
// since iOS restores zoom and settles the window size without firing any event
visualViewport?.addEventListener("resize", () => layout());
{
  let sig = "";
  const watch = setInterval(() => {
    const s = `${innerWidth},${innerHeight},${visualViewport?.scale || 1},${devicePixelRatio}`;
    if (s !== sig) { sig = s; layout(); }
  }, 400);
  setTimeout(() => clearInterval(watch), 15000);
}

layout();
restart();
syncPanel(); syncPause(); syncSpeed(); syncHint();
document.fonts?.ready.then(() => layout());
requestAnimationFrame(tick);

window.traffic = { blocks: () => blocks(state.road).map((s) => ({ id: s.id, closed: !!s.closed, mid: toScreen(XY((s.pts[0][0] + s.pts[1][0]) / 2, (s.pts[0][1] + s.pts[1][1]) / 2).x, XY((s.pts[0][0] + s.pts[1][0]) / 2, (s.pts[0][1] + s.pts[1][1]) / 2).y) })), graph: () => ({ pts: graph.pts.length, marks: graph.marks.length, metric: graph.metric }), state, settings, restart, layout, L, roadAt, carPose, overlays: () => overlayBoxes.slice(), signs: () => signBoxes.slice(), zoom: () => ({ ...view }), toScreen, screen: () => ({ W, H, EDGE }),
  // the stretch of road on screen (m), for checking the stats against what's drawn
  view: () => (state.road.ring ? { lo: 0, hi: state.road.length } : { lo: viewOff(), hi: Math.min(state.road.length, viewOff() + L.path.len / L.ppm) }) };
