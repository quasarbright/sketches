// Traffic: one crossing where two two-way roads meet, run by a traffic light, an all-way stop,
// yield signs on the side road, or a roundabout. The drivers are the same ones as on the other
// roads (sim.js drive()): only what's ahead of them changes. Cars follow fixed paths made of
// segments (polylines in meters, the center of the crossing at 0,0, y pointing down the screen),
// and paths that share a segment share its cars, so a car follows whoever is ahead on its way.

import { newCar, drive, leadAcc, driverOf, idm, mulberry32, DEFAULTS, CAR_LEN, MIN_GAP } from "./sim.js";

export const LANE_W = 3.7;          // m, one lane each way
export const CONTROLS = ["light", "stop", "yield", "roundabout"];
/** How many arms on (counterclockwise) each turn leaves by: the next arm is a right turn. */
const TURNS = { right: 1, straight: 2, left: 3 };
export const TURN_MIX = { right: 0.25, straight: 0.5, left: 0.25 };
/** The main road (east-west) is busier: each of its arms gets this share of the arrivals. */
const MAIN_SHARE = 0.3;
/** Out from the center along each arm: east, north, west, south (screen y points down). Arm k+1
 *  is the next one counterclockwise, as seen from above. */
export const ARMS = [[1, 0], [0, -1], [-1, 0], [0, 1]];
const MAJOR = (k) => k % 2 === 0;   // east-west is the main road (it has the right of way at yield signs)

export const BOX = 9;                       // m from the center to the stop lines at a crossroads (curbs rounded for turning)
export const RING_R = 13;                  // m, the middle of the roundabout's lane
export const RING_IN = RING_R + LANE_W / 2 + 6;   // m from the center to a roundabout's yield lines
const RING_OUT = 0;                 // m further out that the exits straighten up, so they're gentler
const RING_D = 0.6;                  // radians either side of an arm where its lanes meet the ring
const LAT = 3.5;                    // m/s², how hard drivers are willing to corner
const LOOK = 120;                   // m, how far ahead a driver looks along their way

// the light: each road gets green, then yellow, then everyone has red for a moment
export const GREEN = 22, YELLOW = 3.5, ALL_RED = 1.5;
const CYCLE = 2 * (GREEN + YELLOW + ALL_RED);
// how much time drivers want before oncoming or crossing traffic gets there (s)
const GAP_LEFT = 4.5;               // a left turn across oncoming traffic
const GAP_SIDE = { right: 4.5, straight: 5, left: 5.5 };   // pulling out of the side road
const GAP_RING = 2.0;               // s: into a roundabout, at least this far ahead of a car already on it
const STOP_WAIT = 0.8;              // s: at a stop sign, a full stop lasts at least this long

// ---------------------------------------------------------------- geometry
function seg(id, pts, vmax = Infinity) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const s = { id, pts, cum, len: cum[cum.length - 1], vmax, cars: [], tails: [], feeds: new Set(), sibs: null };
  // a corner is only as fast as its tightest bend allows
  if (vmax === Infinity && pts.length > 2) s.vmax = Math.sqrt(LAT * tightest(pts));
  return s;
}
/** The radius of the tightest bend along a polyline, m. */
function tightest(pts) {
  let r = Infinity;
  for (let i = 1; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], [cx, cy] = pts[i + 1];
    const cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    if (Math.abs(cross) < 1e-9) continue;
    const a = Math.hypot(bx - ax, by - ay), b = Math.hypot(cx - bx, cy - by), c = Math.hypot(cx - ax, cy - ay);
    r = Math.min(r, (a * b * c) / (2 * Math.abs(cross)));
  }
  return r;
}
/** The point (and heading) a distance along a segment. */
export function segAt(s, off) {
  const { pts, cum } = s;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < off) i++;
  const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
  const t = Math.max(0, Math.min(1, (off - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1)));
  return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, a: Math.atan2(by - ay, bx - ax) };
}
function bezier(p0, d0, p3, d3, n = 24, kf = 0.5523) {
  const k = kf * Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) / Math.SQRT2;
  const p1 = [p0[0] + d0[0] * k, p0[1] + d0[1] * k], p2 = [p3[0] - d3[0] * k, p3[1] - d3[1] * k];
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([0, 1].map((j) => u * u * u * p0[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t * t * t * p3[j]));
  }
  return out;
}
// the lane coming in along arm k (on the driver's right) and the one going out, r m from the center
const inPt = (k, r) => { const [ux, uy] = ARMS[k], h = LANE_W / 2; return [r * ux + h * uy, r * uy - h * ux]; };
const outPt = (k, r) => { const [ux, uy] = ARMS[k], h = LANE_W / 2; return [r * ux - h * uy, r * uy + h * ux]; };
const neg = ([x, y]) => [-x, -y];
const ringPt = (phi) => [RING_R * Math.cos(phi), RING_R * Math.sin(phi)];
const ringDir = (phi) => [Math.sin(phi), -Math.cos(phi)];   // counterclockwise on screen: phi decreasing
const armAngle = (k) => -k * Math.PI / 2;

function build(control, arm) {
  const g = { segs: [], inb: [], outb: [], conn: {}, paths: {}, round: null };
  const add = (s) => (g.segs.push(s), s);
  const stop = control === "roundabout" ? RING_IN : BOX;
  for (let k = 0; k < 4; k++) {
    g.inb[k] = add(seg(`in${k}`, [inPt(k, arm), inPt(k, stop)]));
    g.outb[k] = add(seg(`out${k}`, [outPt(k, stop + (control === "roundabout" ? RING_OUT : 0)), outPt(k, arm)]));
  }
  if (control !== "roundabout") {
    for (let k = 0; k < 4; k++) for (const [turn, n] of Object.entries(TURNS)) {
      const j = (k + n) % 4;
      const pts = turn === "straight" ? [inPt(k, stop), outPt(j, stop)] : bezier(inPt(k, stop), neg(ARMS[k]), outPt(j, stop), ARMS[j]);
      const c = add(seg(`c${k}${turn}`, pts));
      c.box = true; c.from = k; c.to = j; c.turn = turn;
      g.conn[k + turn] = c;
      g.paths[k + turn] = [g.inb[k], c, g.outb[j]];
    }
    // two ways through the box conflict where they cross or join (ways from the same arm just
    // follow each other)
    const conns = Object.values(g.conn);
    for (const a of conns) a.conflicts = new Set(conns.filter((b) => b !== a && b.from !== a.from && (b.to === a.to || crosses(a, b))));
  } else {
    const ring = { entry: [], exit: [], short: [], long: [] };
    const arc = (p0, p1, id) => {
      const n = Math.max(4, Math.ceil(Math.abs(p0 - p1) / 0.08)), pts = [];
      for (let i = 0; i <= n; i++) pts.push(ringPt(p0 + (p1 - p0) * (i / n)));
      return add(seg(id, pts, Math.sqrt(LAT * RING_R)));
    };
    for (let k = 0; k < 4; k++) {
      const a = armAngle(k);
      ring.short[k] = arc(a + RING_D, a - RING_D, `rs${k}`);             // past arm k, from its exit to its entry
      ring.long[k] = arc(a - RING_D, a - Math.PI / 2 + RING_D, `rl${k}`); // from arm k's entry to the next arm's exit
      ring.short[k].ring = ring.long[k].ring = true;
      const ein = a - RING_D, eout = a + RING_D;
      ring.entry[k] = add(seg(`re${k}`, bezier(inPt(k, stop), neg(ARMS[k]), ringPt(ein), ringDir(ein), 24, 0.5)));
      ring.exit[k] = add(seg(`rx${k}`, bezier(ringPt(eout), ringDir(eout), outPt(k, stop + RING_OUT), ARMS[k], 24, 0.5)));
      ring.entry[k].from = k; ring.exit[k].to = k;
    }
    for (let k = 0; k < 4; k++) for (const [turn, n] of Object.entries(TURNS)) {
      const j = (k + n) % 4, p = [g.inb[k], ring.entry[k], ring.long[k]];
      for (let m = 1; m < n; m++) p.push(ring.short[(k + m) % 4], ring.long[(k + m) % 4]);
      p.push(ring.exit[j], g.outb[j]);
      g.paths[k + turn] = p;
    }
    g.round = ring;
  }
  // which segments lead into each one, for spotting cars about to join it
  for (const p of Object.values(g.paths)) for (let i = 1; i < p.length; i++) p[i].feeds.add(p[i - 1]);
  // where ways fork, how far along each branch a car's tail is still in the way on the others
  for (const f of g.segs) {
    f.clear = CAR_LEN;
    const sibs = f.sibs = g.segs.filter((o) => o !== f && [...o.feeds].some((p) => f.feeds.has(p)));
    if (!sibs.length) continue;
    const pts = sibs.flatMap(dense);
    let off = 0;
    while (off < f.len && pts.some((q) => { const p = segAt(f, off); return Math.hypot(p.x - q.x, p.y - q.y) < 2.6; })) off += 0.25;
    f.clear = off + CAR_LEN;
  }
  return g;
}
function crosses(a, b) {
  const A = dense(a), B = dense(b);
  for (const p of A) for (const q of B) if (Math.hypot(p.x - q.x, p.y - q.y) < 2.4) return true;
  return false;
}
const dense = (s) => Array.from({ length: Math.ceil(s.len / 0.4) + 1 }, (_, i) => segAt(s, Math.min(s.len, i * 0.4)));

// ---------------------------------------------------------------- the crossing
export function makeCross({ control = "light", arm = 150, inflow = 0.5, seed = 1, behavior = "normal", ...params } = {}) {
  const g = build(control, arm);
  return {
    cross: true, control, arm, behavior, inflow, ...DEFAULTS, ...params,
    ...g, cars: [], deer: [], rng: mulberry32(seed), time: 0,
    waiting: [0, 0, 0, 0], next: [null, null, null, null],
    out: [],         // sim times cars left the crossing, for the flow readout
  };
}

/** What the light shows arm k: "green", "yellow" or "red". */
export function lightFor(road, k) {
  const t = road.time % CYCLE, mine = MAJOR(k) ? 0 : CYCLE / 2;
  const u = (t - mine + CYCLE) % CYCLE;
  return u < GREEN ? "green" : u < GREEN + YELLOW ? "yellow" : "red";
}

function pickTurn(road) {
  let r = road.rng();
  for (const [k, w] of Object.entries(TURN_MIX)) if ((r -= w) < 0) return k;
  return "straight";
}

/** Cars arrive at the far end of each arm and drive in at whatever speed fits the gap. */
function enter(road) {
  for (let k = 0; k < 4; k++) {
    // inflow is for the whole crossing
    const mean = 1 / Math.max(road.inflow * (MAJOR(k) ? MAIN_SHARE : 0.5 - MAIN_SHARE), 1e-9);
    if (road.inflow > 0) {
      road.next[k] ??= road.time + mean * road.rng();
      while (road.next[k] <= road.time) { road.waiting[k] = Math.min(99, road.waiting[k] + 1); road.next[k] += mean * (0.6 + 0.8 * road.rng()); }
    } else road.next[k] = null;
    if (!road.waiting[k]) continue;
    const s = road.inb[k], first = s.cars[0];
    const room = first ? first.off - CAR_LEN : Infinity;
    if (room < MIN_GAP + 3) continue;
    const turn = pickTurn(road);
    const c = newCar(road, { turn, from: k, path: road.paths[k + turn], si: 0, off: 0, go: false });
    c.v = Math.min(road.v0, first ? Math.max(0, Math.min(first.v + 2, (room - MIN_GAP) / road.T)) : road.v0);
    road.cars.push(c); s.cars.unshift(c);
    road.waiting[k]--;
  }
}

function index(road) {
  for (const s of road.segs) { s.cars.length = 0; s.tails.length = 0; }
  for (const c of road.cars) {
    if (c.gone) continue;
    c.path[c.si].cars.push(c);
    // a car just past a fork still has its tail back before it, in everyone's way there
    if (c.si > 0 && c.off < c.path[c.si].clear) { const p = c.path[c.si - 1]; p.tails.push({ car: c, off: p.len + c.off }); }
  }
  for (const s of road.segs) s.cars.sort((a, b) => a.off - b.off);
}

/** The car ahead of c along its way, and the gap to it (bumper to bumper, m). Where its way
 *  joins another (into a roundabout, out of a crossing), a car on the other way that's closer to
 *  the join counts as ahead too, so whoever gets there first goes first. */
export function carAhead(c) {
  let d = -c.off, best = null;
  const take = (o, gap) => { if (!best || gap < best.gap) best = { car: o, gap }; };
  for (let i = c.si; i < c.path.length && d < LOOK; i++) {
    const s = c.path[i];
    if (best && best.gap < d) break;
    // (only the join just ahead: further on, whoever runs the crossing keeps them apart, and a
    // car still waiting at its line isn't racing anyone)
    if (i === c.si + 1) for (const f of s.feeds) {
      if (f === c.path[i - 1]) continue;
      for (const o of f.cars) { const od = f.len - o.off; if (od < d) take(o, d - od - CAR_LEN); }
    }
    for (const o of s.cars) if (o !== c && (i > c.si || o.off > c.off || (o.off === c.off && o.id > c.id))) { take(o, d + o.off - CAR_LEN); break; }
    // just past a fork, the cars ahead on the other branch are still alongside
    if (i === c.si && s.sibs && c.off < s.clear) for (const g of s.sibs) for (const o of g.cars) if (o.off > c.off && o.off - CAR_LEN < g.clear) take(o, o.off - c.off - CAR_LEN);
    for (const t of s.tails) if (t.car !== c && c.path[i + 1] !== t.car.path[t.car.si] && (i > c.si || t.off > c.off)) take(t.car, d + t.off - CAR_LEN);
    d += s.len;
  }
  return best;
}
/** How far the front of c is from the end of its way's first segment (the stop or yield line). */
const toLine = (c) => (c.si === 0 ? c.path[0].len - c.off : -1);
/** Is car o in the box (or committed to it), on a way through it that conflicts with conn? */
function inBoxOn(o) {
  const s = o.path[o.si];
  if (s.box) return s;
  if (o.si > 0 && o.path[o.si - 1].box && o.off < CAR_LEN) return o.path[o.si - 1];   // its tail is still in it
  if (o.si === 0 && o.go) return o.path[1];                                          // about to go in
  return null;
}
function boxClear(road, conn, me) {
  for (const o of road.cars) {
    if (o === me || o.gone) continue;
    const b = inBoxOn(o);
    if (b && conn.conflicts.has(b)) return false;
  }
  return true;
}
/** Room to get out the other side, so nobody stops in the middle of the crossing. */
function exitRoom(c) {
  const out = c.path[c.path.length - 1], last = out.cars[0];
  return !last || last.off - CAR_LEN > MIN_GAP + 1;
}
const eta = (o, d) => d / Math.max(o.v, 0.5);

/** May the first car at arm k's line go now? */
function mayGo(road, c) {
  const k = c.from, d = toLine(c), conn = c.path[1];
  if (!exitRoom(c)) return false;
  switch (road.control) {
    case "light": {
      const l = lightFor(road, k);
      if (l === "red") return false;
      if (l === "yellow") {
        // too close to stop comfortably: keep going; a left turn already waiting at the line
        // finishes once the oncoming traffic has stopped
        const late = c.v > 2 && d < (c.v * c.v) / (2 * 3) + 1;
        if (!late && !(c.turn === "left" && d < 3)) return false;
        if (!late && !oncomingClear(road, c)) return false;
      }
      if (c.turn === "left" && !oncomingClear(road, c)) return false;
      return boxClear(road, conn, c);
    }
    case "stop": {
      // a full stop at the line, then first come, first served among ways that cross
      if (c.stoppedAt == null || road.time - c.stoppedAt < STOP_WAIT) return false;
      for (const o of firsts(road)) {
        if (o === c || o.stoppedAt == null || o.go) continue;
        if (o.stoppedAt < c.stoppedAt && conn.conflicts.has(o.path[1])) return false;
      }
      return boxClear(road, conn, c);
    }
    case "yield": {
      if (MAJOR(k)) return (c.turn !== "left" || oncomingClear(road, c)) && boxClear(road, conn, c);
      if (!boxClear(road, conn, c)) return false;
      // the side road waits for a big enough gap in main-road traffic that crosses its way
      for (const o of road.cars) {
        // (a main-road car standing still is waiting on something itself, and will check the
        // crossing is clear before it moves)
        if (o.gone || o.si !== 0 || !MAJOR(o.from) || o.go || o.v < 1) continue;
        if (!conn.conflicts.has(o.path[1])) continue;
        if (eta(o, toLine(o)) < GAP_SIDE[c.turn]) return false;
      }
      return true;
    }
    case "roundabout": return ringClear(road, c);
  }
  return true;
}
/** Nobody coming the other way soon enough to hit a left turn (they're going straight or right). */
function oncomingClear(road, c) {
  const o = (c.from + 2) % 4, conn = c.path[1];
  // the oncoming line, front first, until a car that's waiting to turn left itself: nobody
  // behind it is coming through
  const line = road.inb[o].cars;
  for (let i = line.length - 1; i >= 0; i--) {
    const x = line[i];
    if (x.turn === "left") { if (!x.go) break; continue; }
    if (road.control === "light" && lightFor(road, o) === "red" && !x.go) break;
    if (eta(x, toLine(x)) < GAP_LEFT) return false;
  }
  for (const x of road.cars) {
    if (x.gone || x.from !== o || x.turn === "left" || x.si === 0) continue;
    const b = inBoxOn(x);
    if (b && conn.conflicts.has(b)) return false;
  }
  return true;
}
/** A roundabout: wait for a gap among the cars already going around toward this entrance. */
function ringClear(road, c) {
  const k = c.from, r = road.round;
  const sh = r.short[k], down = r.long[k];
  // how long until they'd be on the ring, pulling away from where they are
  const d0 = toLine(c) + r.entry[k].len, a = 1.5;
  const mine = (-c.v + Math.sqrt(c.v * c.v + 2 * a * d0)) / a;
  for (const o of road.cars) {
    if (o === c || o.gone) continue;
    const s = o.path[o.si];
    if (s === down && o.off < CAR_LEN + 1) return false;   // still across the entrance
    if (s === r.entry[k]) return false;                    // someone from here still pulling in
    if (o.si === 0 && !o.go) continue;                     // still waiting at its own line
    // how far it has to go, along its own way, to get past this entrance (if it's coming this way)
    let d = -o.off, j = o.si;
    for (; j < o.path.length && o.path[j] !== sh && d < 80; j++) d += o.path[j].len;
    if (o.path[j] !== sh) continue;
    d += sh.len;
    // (judged at the ring's own speed: a car that's slowed for a moment will be back up to it by
    // the time it gets here, and shouldn't have to brake for someone who pulled in just ahead)
    if (d < 6 || d / Math.max(o.v, sh.vmax) < mine + GAP_RING) return false;
  }
  return true;
}
function firsts(road) {
  const out = [];
  for (const s of road.inb) if (s.cars.length) out.push(s.cars[s.cars.length - 1]);
  return out;
}

/** What c reacts to: the candidate (a car, the line, a bend coming up) that calls for the
 *  most braking. */
function leaderFor(road, c) {
  const p = driverOf(road, c);
  let best = { gap: Infinity, v: p.v0, la: 0 }, worst = Infinity;
  const consider = (cand) => {
    const a = idm(c.v, cand.gap, cand.v, p);
    if (a < worst) { worst = a; best = cand; }
  };
  const a = carAhead(c);
  if (a) consider({ gap: a.gap, v: a.car.v, la: leadAcc(a.car) });
  // the line: a car that may not go yet treats it like a stopped car right there
  if (c.si === 0 && !c.go) {
    const d = toLine(c);
    if (d < LOOK) consider({ gap: Math.max(0.01, d + (p.s0 ?? MIN_GAP) - 0.6), v: 0, la: 0 });
  }
  // bends: slow to their safe speed before getting there, like following a car going that speed
  let d = -c.off;
  for (let i = c.si; i < c.path.length && d < LOOK; i++) {
    const s = c.path[i];
    if (s.vmax < p.v0) consider({ gap: Math.max(0, d) + (p.s0 ?? MIN_GAP) + s.vmax * p.T, v: s.vmax, la: 0 });
    d += s.len;
  }
  return best;
}

export function stepCross(road, dt = 0.05) {
  road.cars = road.cars.filter((c) => !c.gone);
  index(road);
  enter(road);
  // who may go: the first car at each line decides, and once it goes it's committed
  for (const c of firsts(road)) {
    if (c.go) continue;
    const d = toLine(c);
    if (road.control === "stop" && c.stoppedAt == null && d < 3 && c.v < 0.3) c.stoppedAt = road.time;
    if (d < Math.max(12, c.v * 2.5) && mayGo(road, c)) {
      c.go = true; c.goAt = road.time;
      // their own call (a gap, their turn): they've been watching for it, so no reaction delay.
      // A light turning green they still have to notice.
      if (road.control !== "light" || c.turn === "left") c.seen = null;
    }
  }
  for (const c of road.cars) {
    drive(road, c, leaderFor(road, c), dt);
    // blinkers: for a turn, from a little before the line until they're round the corner; on a
    // roundabout, right as they come up to their exit
    const s = c.path[c.si], next = c.path[c.si + 1];
    if (road.round) c.signal = next && next === road.round.exit[next.to] ? -1 : 0;
    else c.signal = c.turn !== "straight" && (s.box || (c.si === 0 && toLine(c) < 45)) ? (c.turn === "left" ? 1 : -1) : 0;
  }
  for (const c of road.cars) {
    let nv = c.v + c.acc * dt, dx;
    if (nv < 0) { dx = c.acc < 0 ? (c.v * c.v) / (-2 * c.acc) : 0; nv = 0; } else dx = ((c.v + nv) / 2) * dt;
    // a car not allowed through never rolls past the line
    if (c.si === 0 && !c.go) dx = Math.min(dx, Math.max(0, toLine(c) - 0.3));
    c.v = nv; c.moved = dx; c.off += dx;
    while (c.off > c.path[c.si].len && c.si < c.path.length - 1) { c.off -= c.path[c.si].len; c.si++; }
    if (c.si === c.path.length - 1 && c.off > c.path[c.si].len + CAR_LEN) { c.gone = true; road.out.push(road.time); }
  }
  // never through the car ahead
  index(road);
  for (const c of road.cars) {
    if (c.gone) continue;
    const a = carAhead(c);
    // (it only gives back what it just moved: a car never jumps backward)
    if (a && a.gap < 0.3) { const back = Math.min(0.3 - a.gap, c.moved, c.off); c.off -= back; c.v = Math.min(c.v, a.car.v); }
  }
  while (road.out.length && road.out[0] < road.time - 120) road.out.shift();
  road.time += dt;
}

/** The street surface, in one place for drawing it and for testing that cars stay on it. Each
 *  arm is a lane each way; the curbs are rounded where two arms meet; a roundabout adds its
 *  ring (around a grass island) and its entry and exit lanes, each paved along the way cars take. */
export const CURB = { cross: BOX - LANE_W, ring: 6 };
export const RING_HALF = (LANE_W + 1.4) / 2, ISLAND_R = RING_R - LANE_W / 2 - 0.7, RAMP_W = LANE_W;
export const ramps = (road) => (road.round ? [...road.round.entry, ...road.round.exit] : []);
function nearPolyline(pts, x, y, r) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(ax + t * dx - x, ay + t * dy - y) <= r) return true;
  }
  return false;
}
export function onAsphalt(road, x, y) {
  const ring = !!road.round, ax = Math.abs(x), ay = Math.abs(y);
  if (ring && Math.hypot(x, y) < ISLAND_R) return false;
  if ((ay <= LANE_W && ax <= road.arm) || (ax <= LANE_W && ay <= road.arm)) return true;
  // the rounded corner: the curb follows sqrt(u) + sqrt(v) = sqrt(curb) (a quadratic curve)
  const curb = ring ? CURB.ring : CURB.cross, u = ax - LANE_W, v = ay - LANE_W;
  if (u >= 0 && v >= 0 && Math.sqrt(u) + Math.sqrt(v) <= Math.sqrt(curb)) return true;
  if (ring && Math.abs(Math.hypot(x, y) - RING_R) <= RING_HALF) return true;
  return ramps(road).some((s) => nearPolyline(s.pts, x, y, RAMP_W / 2));
}

/** The point on c's way `back` meters behind its front bumper. */
function behind(c, back) {
  let si = c.si, off = c.off - back;
  while (off < 0 && si > 0) { si--; off += c.path[si].len; }
  return segAt(c.path[si], Math.max(0, off));
}
/** Where a car is: its middle, in meters, and its heading. The heading is the line from its rear
 *  wheels to its front wheels, both on its way, so it turns smoothly through every bend and
 *  join instead of snapping from one piece of the path to the next. */
export function carPoint(c) {
  const mid = behind(c, CAR_LEN / 2), f = behind(c, CAR_LEN * 0.18), r = behind(c, CAR_LEN * 0.82);
  if (Math.hypot(f.x - r.x, f.y - r.y) > 0.5) mid.a = Math.atan2(f.y - r.y, f.x - r.x);
  return mid;
}
