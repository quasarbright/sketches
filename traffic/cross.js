// Traffic: crossings where two-way town streets meet, run by a traffic light, an all-way stop,
// yield signs on the side road, or a roundabout: one crossing on its own, or a grid of them, each
// run exactly like the lone one. The drivers are the same ones as on the other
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
// (on a one-way street its single lane runs down the middle)
let laneOff = LANE_W / 2;
const inPt = (k, r, o = [0, 0]) => { const [ux, uy] = ARMS[k], h = laneOff; return [o[0] + r * ux + h * uy, o[1] + r * uy - h * ux]; };
const outPt = (k, r, o = [0, 0]) => { const [ux, uy] = ARMS[k], h = laneOff; return [o[0] + r * ux - h * uy, o[1] + r * uy + h * ux]; };
const neg = ([x, y]) => [-x, -y];
const ringPt = (phi, o = [0, 0]) => [o[0] + RING_R * Math.cos(phi), o[1] + RING_R * Math.sin(phi)];
const ringDir = (phi) => [Math.sin(phi), -Math.cos(phi)];   // counterclockwise on screen: phi decreasing
const armAngle = (k) => -k * Math.PI / 2;

/** The streets: `rows` by `cols` crossings, `block` m apart, every street running out to `arm` m
 *  from the middle. Each crossing is built the same way, from its own lanes in and out; between
 *  two crossings, one's lane out is the next one's lane in. One-way streets alternate like
 *  Manhattan's: the top row runs east, the next west; the left column runs south, the next north. */
function build(control, arm, rows, cols, block, oneWay) {
  laneOff = oneWay ? 0 : LANE_W / 2;
  // which way traffic may go along arm k of crossing J: in toward it, or out away from it
  const outward = (J, k) => !oneWay || (k % 2 === 0 ? (J.r % 2 === 0) === (k === 0) : (J.q % 2 === 0) === (k === 3));
  const inward = (J, k) => !oneWay || !outward(J, k);
  const hw = oneWay ? LANE_W * 0.65 : LANE_W;   // half the street's width
  const g = { segs: [], J: [], entries: [], oneWay, hw, curb: control === "roundabout" ? 6 : BOX - hw };
  const add = (s) => (g.segs.push(s), s);
  const ring = control === "roundabout", stop = ring ? RING_IN : BOX;
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const o = [(q - (cols - 1) / 2) * block, (r - (rows - 1) / 2) * block];
    g.J.push({ id: g.J.length, r, q, o, inb: [], outb: [], conn: {}, ways: {}, round: null });
  }
  const at = (r, q) => (r >= 0 && r < rows && q >= 0 && q < cols ? g.J[r * cols + q] : null);
  const step = (J, k) => at(J.r + ARMS[k][1], J.q + ARMS[k][0]);
  const tag = (J) => (g.J.length > 1 ? `@${J.id}` : "");
  for (const J of g.J) for (let k = 0; k < 4; k++) {
    const N = step(J, k), out = stop + (ring ? RING_OUT : 0);
    if (N) {
      // the block between two crossings: J's lane out is N's lane in, from the far side
      if (!outward(J, k)) continue;   // (one way: built from the other end)
      const link = add(seg(`out${k}${tag(J)}`, [outPt(k, out, J.o), inPt((k + 2) % 4, stop, N.o)]));
      J.outb[k] = N.inb[(k + 2) % 4] = link;
      link.to = N; link.arm = (k + 2) % 4; link.street = true;
    } else {
      // out to the edge: how far this street still runs before it's out of sight
      const reach = arm - Math.abs(ARMS[k][0] ? J.o[0] : J.o[1]);
      if (inward(J, k)) {
        J.inb[k] = add(seg(`in${k}${tag(J)}`, [inPt(k, reach, J.o), inPt(k, stop, J.o)]));
        J.inb[k].to = J; J.inb[k].arm = k; J.inb[k].street = true;
        g.entries.push({ J, k, seg: J.inb[k] });
      }
      if (outward(J, k)) { J.outb[k] = add(seg(`out${k}${tag(J)}`, [outPt(k, out, J.o), outPt(k, reach, J.o)])); J.outb[k].street = true; }
    }
  }
  for (const J of g.J) {
    if (!ring) {
      for (let k = 0; k < 4; k++) for (const [turn, n] of Object.entries(TURNS)) {
        const j = (k + n) % 4;
        if (!J.inb[k] || !J.outb[j]) continue;
        const pts = turn === "straight" ? [inPt(k, stop, J.o), outPt(j, stop, J.o)] : bezier(inPt(k, stop, J.o), neg(ARMS[k]), outPt(j, stop, J.o), ARMS[j]);
        const c = add(seg(`c${k}${turn}${tag(J)}`, pts));
        c.box = true; c.from = k; c.to = j; c.turn = turn;
        J.conn[k + turn] = c;
        J.ways[k + turn] = [c];
      }
      // two ways through the box conflict where they cross or join (ways from the same arm just
      // follow each other)
      const conns = Object.values(J.conn);
      for (const a of conns) a.conflicts = new Set(conns.filter((b) => b !== a && b.from !== a.from && (b.to === a.to || crosses(a, b))));
      // how far along b a car's front has to be before its tail is past a's way (a car stopped
      // in the box beyond where the ways cross is no longer in a's way)
      for (const b of conns) {
        b.past = new Map(); b.start = new Map();
        for (const a of b.conflicts) {
          const A = dense(a);
          let first = Infinity, last = 0;
          for (let off = 0; off <= b.len + 0.01; off += 0.25) {
            const p = segAt(b, Math.min(b.len, off));
            if (A.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 2.6)) { first = Math.min(first, off); last = off; }
          }
          b.past.set(a, b.to === a.to ? Infinity : last + CAR_LEN + 0.5);
          b.start.set(a, b.to === a.to ? -Infinity : first);   // where a car's front reaches a's way
        }
      }
    } else {
      const R = { entry: [], exit: [], short: [], long: [] };
      const arc = (p0, p1, id) => {
        const n = Math.max(4, Math.ceil(Math.abs(p0 - p1) / 0.08)), pts = [];
        for (let i = 0; i <= n; i++) pts.push(ringPt(p0 + (p1 - p0) * (i / n), J.o));
        return add(seg(id, pts, Math.sqrt(LAT * RING_R)));
      };
      for (let k = 0; k < 4; k++) {
        const a = armAngle(k);
        R.short[k] = arc(a + RING_D, a - RING_D, `rs${k}${tag(J)}`);             // past arm k, from its exit to its entry
        R.long[k] = arc(a - RING_D, a - Math.PI / 2 + RING_D, `rl${k}${tag(J)}`); // from arm k's entry to the next arm's exit
        R.short[k].ring = R.long[k].ring = true;
        const ein = a - RING_D, eout = a + RING_D;
        if (J.inb[k]) { R.entry[k] = add(seg(`re${k}${tag(J)}`, bezier(inPt(k, stop, J.o), neg(ARMS[k]), ringPt(ein, J.o), ringDir(ein), 24, 0.5))); R.entry[k].from = k; }
        if (J.outb[k]) { R.exit[k] = add(seg(`rx${k}${tag(J)}`, bezier(ringPt(eout, J.o), ringDir(eout), outPt(k, stop + RING_OUT, J.o), ARMS[k], 24, 0.5))); R.exit[k].to = k; R.exit[k].exit = true; }
      }
      for (let k = 0; k < 4; k++) for (const [turn, n] of Object.entries(TURNS)) {
        const j = (k + n) % 4;
        if (!J.inb[k] || !J.outb[j]) continue;
        const w = [R.entry[k], R.long[k]];
        for (let m = 1; m < n; m++) w.push(R.short[(k + m) % 4], R.long[(k + m) % 4]);
        w.push(R.exit[j]);
        J.ways[k + turn] = w;
      }
      J.round = R;
    }
    // which segments lead into each one, for spotting cars about to join it
    for (let k = 0; k < 4; k++) for (const [turn, n] of Object.entries(TURNS)) {
      if (!J.ways[k + turn]) continue;
      const p = [J.inb[k], ...J.ways[k + turn], J.outb[(k + n) % 4]];
      for (let i = 1; i < p.length; i++) p[i].feeds.add(p[i - 1]);
    }
  }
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
  // (one crossing on its own: its lanes and roundabout, by arm)
  Object.assign(g, { inb: g.J[0].inb, outb: g.J[0].outb, round: g.J[0].round });
  return g;
}
function crosses(a, b) {
  const A = dense(a), B = dense(b);
  for (const p of A) for (const q of B) if (Math.hypot(p.x - q.x, p.y - q.y) < 2.4) return true;
  return false;
}
const dense = (s) => Array.from({ length: Math.ceil(s.len / 0.4) + 1 }, (_, i) => segAt(s, Math.min(s.len, i * 0.4)));

// ---------------------------------------------------------------- the crossing
export function makeCross({ control = "light", arm = 150, rows = 1, cols = 1, block = 70, oneWay = false, inflow = 0.5, seed = 1, behavior = "normal", ...params } = {}) {
  const g = build(control, arm, rows, cols, block, oneWay);
  return {
    cross: true, control, arm, rows, cols, block, behavior, inflow, ...DEFAULTS, ...params,
    ...g, cars: [], deer: [], rng: mulberry32(seed), time: 0,
    // one queue of cars waiting to drive in for each street end
    waiting: g.entries.map(() => 0), next: g.entries.map(() => null),
    out: [],         // sim times cars left the crossing, for the flow readout
  };
}

/** What the light shows arm k: "green", "yellow" or "red". */
export function lightFor(road, k) {
  const t = road.time % CYCLE, mine = MAJOR(k) ? 0 : CYCLE / 2;
  const u = (t - mine + CYCLE) % CYCLE;
  return u < GREEN ? "green" : u < GREEN + YELLOW ? "yellow" : "red";
}

/** A turn at random from the usual mix, among the ones crossing J allows coming in on arm k. */
function pickTurn(road, J = road.J[0], k = 0) {
  // (never onto a closed street, unless every way on is closed)
  let ok = Object.entries(TURN_MIX).filter(([t]) => openWay(J, k, t));
  if (!ok.length) ok = Object.entries(TURN_MIX).filter(([t]) => J.ways[k + t]);
  let r = road.rng() * ok.reduce((a, [, w]) => a + w, 0);
  for (const [t, w] of ok) if ((r -= w) < 0) return t;
  return ok.at(-1)[0];
}

/** Can a car coming in on arm k of crossing J turn `t` there, onto a street that's open? */
const openWay = (J, k, t) => J.ways[k + t] && !J.outb[(k + TURNS[t]) % 4]?.closed;
/** The streets between crossings, which can be closed (the grid's blocks). */
export const blocks = (road) => (road.blockSegs ??= road.segs.filter((s) => s.street && typeof s.to === "object" && s.id.startsWith("out")));
/** Close a street (or open it again). Drivers who planned to use it find another way, except one
 *  already pulling out onto it. */
export function setClosed(road, seg, closed) {
  seg.closed = closed;
  if (!closed) return;
  for (const c of road.cars) {
    if (c.gone) continue;
    const i = c.legs.findIndex((L, n) => n >= c.leg && L.outSi < c.path.length && c.path[L.outSi] === seg);
    if (i < 0) continue;
    const L = c.legs[i];
    if (i === c.leg && (c.go || c.si > L.si)) continue;
    const way = routeOn(road, c.path.slice(0, L.si + 1), c.legs.slice(0, i), L.J, L.from);
    if (way.path[way.legs[i].outSi] === seg) continue;   // (no other way on)
    const stoppedAt = c.stoppedAt;
    c.path = way.path; c.legs = way.legs;
    if (i === c.leg) { toLeg(c, i); c.stoppedAt = stoppedAt; }
  }
}
/** A car's way through the streets, coming in at entry e: at each crossing it turns at random
 *  (the same mix as at the lone crossing) until a street takes it out of sight. `legs` are the
 *  crossings on the way: where it comes up to each line, which arm it comes in on and its turn. */
function route(road, e) {
  return routeOn(road, [e.seg], [], e.J, e.k);
}
/** The rest of a way, from the line on arm k of crossing J (the last segment of `path`), taking
 *  turn `first` there if given. */
function routeOn(road, path, legs, J, k, first) {
  for (let n = 0; ; n++) {
    // (on a long way round, it heads straight on out sooner or later)
    const turn = n === 0 && first ? first : n < 12 || !openWay(J, k, "straight") ? pickTurn(road, J, k) : "straight", j = (k + TURNS[turn]) % 4;
    legs.push({ J, from: k, turn, si: path.length - 1 });
    path.push(...J.ways[k + turn]);
    const out = J.outb[j];
    path.push(out);
    legs.at(-1).outSi = path.length - 1;
    if (!out.to) return { path, legs };
    J = out.to; k = out.arm;
  }
}
/** A driver who has sat at the line a while because the street they want is backed up past the
 *  crossing, or the crossing is blocked, takes the next best way: one that has room and a clear
 *  path through the box, if there is one (Mike: whenever a car's best way is blocked, it picks
 *  the next best, at a roundabout or anywhere). That's what lets a gridlock clear
 *  once cars stop coming. */
const REROUTE = 15;   // s
const REROUTE_BLOCKED = 1;   // s: a beat to see it
function reroute(road, c) {
  const J = c.J, k = c.from;
  for (const t of Object.keys(TURN_MIX)) {
    if (t === c.turn || !openWay(J, k, t) || !roomOn(J.outb[(k + TURNS[t]) % 4])) continue;
    const { path, legs } = routeOn(road, c.path.slice(0, c.si + 1), c.legs.slice(0, c.leg), J, k, t);
    if (path[c.si + 1].conflicts && !boxClear(road, path[c.si + 1], c)) continue;   // (that way is blocked in the box too)
    const stoppedAt = c.stoppedAt;
    c.path = path; c.legs = legs; toLeg(c, c.leg); c.stoppedAt = stoppedAt; c.stuckSince = null;
    return;
  }
}
/** On a roundabout, a driver coming up to their exit while the street beyond is backed up to it
 *  doesn't stop on the ring: they stay on it and take the next exit that has room (once round,
 *  if need be), as real drivers do. */
function goRoundAgain(road, c) {
  const next = c.path[c.si + 1];
  if (!c.path[c.si].ring || !next?.exit || c.off < c.path[c.si].len - 12) return;
  const full = (o) => o.cars.length && o.cars[0].off - CAR_LEN < CAR_LEN + MIN_GAP + 1;
  const J = c.J, R = J.round, j = next.to;
  if (!full(J.outb[j])) return;
  const ring = [];
  for (let m = 0; m < 4; m++) {
    const e = (j + m) % 4;
    if (m > 0 && J.outb[e] && !J.outb[e].closed && !full(J.outb[e])) {
      const path = [...c.path.slice(0, c.si + 1), ...ring, R.exit[e], J.outb[e]];
      const legs = c.legs.slice(0, c.leg + 1).map((l) => ({ ...l }));
      legs.at(-1).outSi = path.length - 1;
      const out = J.outb[e];
      const way = out.to ? routeOn(road, path, legs, out.to, out.arm) : { path, legs };
      c.path = way.path; c.legs = way.legs;
      return;
    }
    ring.push(R.short[e], R.long[e]);
  }
  // (every exit backed up: once more round, toward the one they wanted)
  const path = [...c.path.slice(0, c.si + 1), ...ring, ...c.path.slice(c.si + 1)];
  for (const l of c.legs) { if (l.si > c.si) l.si += ring.length; if (l.outSi > c.si) l.outSi += ring.length; }
  c.path = path;
}
/** Put car c on the next crossing of its way: the line it comes up to, and its turn there. */
function toLeg(c, i) {
  const L = c.legs[i];
  Object.assign(c, { leg: i, J: L.J, from: L.from, turn: L.turn, lineSi: L.si, go: false, goAt: null, stoppedAt: null });
}

/** Cars arrive at the far end of each street and drive in at whatever speed fits the gap. The main
 *  roads (east-west) get MAIN_SHARE of the arrivals per side, the side roads the rest. */
function enter(road) {
  const side = [0, 0, 0, 0];
  for (const e of road.entries) side[e.k]++;
  road.entries.forEach((e, i) => {
    const share = (MAJOR(e.k) ? MAIN_SHARE : 0.5 - MAIN_SHARE) / side[e.k];
    const mean = 1 / Math.max(road.inflow * share, 1e-9);
    if (road.inflow > 0) {
      road.next[i] ??= road.time + mean * road.rng();
      while (road.next[i] <= road.time) { road.waiting[i] = Math.min(99, road.waiting[i] + 1); road.next[i] += mean * (0.6 + 0.8 * road.rng()); }
    } else road.next[i] = null;
    if (!road.waiting[i]) return;
    const s = e.seg, first = s.cars[0];
    const room = first ? first.off - CAR_LEN : Infinity;
    if (room < MIN_GAP + 3) return;
    const { path, legs } = route(road, e);
    const c = newCar(road, { path, legs, si: 0, off: 0 });
    toLeg(c, 0);
    c.v = Math.min(road.v0, first ? Math.max(0, Math.min(first.v + 2, (room - MIN_GAP) / road.T)) : road.v0);
    road.cars.push(c); s.cars.unshift(c);
    road.waiting[i]--;
  });
}

/** Fill the grid's blocks with cars already on their way, `fill` of the way to bumper to bumper,
 *  so a busy grid starts busy instead of waiting for cars to drive in from the edges. */
export function seedCars(road, fill) {
  const space = CAR_LEN + MIN_GAP + 2;
  for (const s of road.segs) {
    if (!s.street || typeof s.to !== "object" || !s.id.startsWith("out")) continue;   // the blocks between crossings
    const room = s.len - 6 - CAR_LEN, n = Math.floor(room / space * Math.min(0.9, fill)), d = room / Math.max(1, n);
    for (let i = 0; i < n; i++) {
      const off = CAR_LEN + d * i + (d - space) * road.rng();   // (never closer than `space`)
      const { path, legs } = routeOn(road, [s], [], s.to, s.arm);
      const c = newCar(road, { path, legs, si: 0, off });
      toLeg(c, 0);
      c.v = 0;
      road.cars.push(c); s.cars.push(c);
    }
  }
  road.used = null;
}

function index(road) {
  // (only the segments that had cars last time need clearing: most of a big grid is empty)
  // (and the street ends, where enter() adds cars between indexings)
  for (const s of road.used ?? road.segs) { s.cars.length = 0; s.tails.length = 0; }
  for (const e of road.entries) { e.seg.cars.length = 0; e.seg.tails.length = 0; }
  for (const s of road.streets ??= road.segs.filter((s) => s.street)) s.committed = 0;
  const used = road.used = [];
  for (const c of road.cars) {
    if (c.gone) continue;
    const s = c.path[c.si];
    // (cars let through a crossing, still on their way to the street past it)
    if (c.go && c.si < c.legs[c.leg].outSi) c.path[c.legs[c.leg].outSi].committed++;
    if (!s.cars.length && !s.tails.length) used.push(s);
    s.cars.push(c);
    // a car just past a fork still has its tail back before it, in everyone's way there
    if (c.si > 0 && c.off < s.clear) { const p = c.path[c.si - 1]; if (!p.cars.length && !p.tails.length) used.push(p); p.tails.push({ car: c, off: p.len + c.off }); }
  }
  for (const s of used) if (s.cars.length > 1) s.cars.sort((a, b) => a.off - b.off);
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
const toLine = (c) => (c.si === c.lineSi ? c.path[c.si].len - c.off : -1);
/** Is car o in the box (or committed to it), on a way through it that conflicts with conn? */
function inBoxOn(o) {
  const s = o.path[o.si];
  if (s.box) return s;
  if (o.si > 0 && o.path[o.si - 1].box && o.off < CAR_LEN) return o.path[o.si - 1];   // its tail is still in it
  if (o.si === o.lineSi && o.go) return o.path[o.si + 1];                            // about to go in
  return null;
}
/** Is car o, on way b through the box, in the way of conn? Not once its tail is past where
 *  the two ways cross (a car stuck at the far side of the box doesn't block a turn behind it). */
function inWay(o, b, conn) {
  if (!b || !conn.conflicts.has(b)) return false;
  const off = o.path[o.si] === b ? o.off : o.path[o.si - 1] === b ? b.len + o.off : -Infinity;
  if (off >= (b.past?.get(conn) ?? Infinity)) return false;
  // stopped in the box short of conn's way, queued behind a stopped car: it waits for whoever is
  // crossing in front of it (crossingAhead) before it moves again
  if (o.path[o.si] === b && o.v < 0.3 && off < (b.start?.get(conn) ?? -Infinity) - 1.5) {
    const a = carAhead(o);
    if (a && a.gap < 3 && a.car.v < 0.3) return false;
  }
  return true;
}
/** For a car in the box: the nearest car crossing its way just ahead, which it waits for. */
function crossingAhead(road, c) {
  const b = c.path[c.si];
  if (!b.box || !b.start) return null;
  let best = null;
  for (const a of b.conflicts) {
    const st = b.start.get(a);
    if (!isFinite(st) || st < c.off) continue;
    for (const o of a.cars) {
      // (only someone already on the part of its way that crosses ours, and not yet past it)
      if (o.off < a.start.get(b) || o.off >= a.past.get(b)) continue;
      const gap = st - c.off - 1;
      if (!best || gap < best) best = gap;
    }
  }
  return best;
}
function boxClear(road, conn, me) {
  for (const o of road.cars) {
    if (o === me || o.gone) continue;
    if (inWay(o, inBoxOn(o), conn)) return false;
  }
  return true;
}
/** (for tests) the cars in the box that keep c, first at its line, from starting across */
export function boxBlockers(road, c) {
  const conn = c.path[c.si + 1];
  return road.cars.filter((o) => o !== c && !o.gone && inWay(o, inBoxOn(o), conn));
}
/** Who keeps the box clear: cautious and perfect drivers wait at the line until there's room to
 *  get out the other side. Everyone else goes whenever there's space in front of them, even if
 *  they'll end up stopped in the middle of the crossing, which is what locks up a grid. */
export const waitsForRoom = (c) => c.style === "cautious" || c.style === "perfect";
/** Room to get all the way out the other side, past whoever's already on their way there, so
 *  nobody stops in the middle of the crossing. */
function exitRoom(c) { return roomOn(c.path[c.legs[c.leg].outSi]); }
function roomOn(out) {
  // (a street that's moving makes its own room: count where its last car will be in a couple of
  // seconds, by when anyone let through now gets there)
  const last = out.cars[0], free = last ? last.off - CAR_LEN + last.v * 2 : Infinity;
  return free > (out.committed + 1) * (CAR_LEN + MIN_GAP) - CAR_LEN + 1;
}
const eta = (o, d) => d / Math.max(o.v, 0.5);

/** May the first car at arm k's line go now? */
function mayGo(road, c) {
  const k = c.from, d = toLine(c), conn = c.path[c.si + 1];
  if (waitsForRoom(c) && !exitRoom(c)) return false;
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
      for (const o of firsts(c.J)) {
        if (o === c || o.stoppedAt == null || o.go) continue;
        if (o.stoppedAt < c.stoppedAt && conn.conflicts.has(o.path[o.si + 1])) return false;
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
        if (o.gone || o.J !== c.J || o.si !== o.lineSi || !MAJOR(o.from) || o.go || o.v < 1) continue;
        if (!conn.conflicts.has(o.path[o.si + 1])) continue;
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
  const o = (c.from + 2) % 4, conn = c.path[c.si + 1];
  // the oncoming line, front first, until a car that's waiting to turn left itself: nobody
  // behind it is coming through
  if (!c.J.inb[o]) return true;   // (a one-way street: nobody comes the other way)
  const line = c.J.inb[o].cars;
  for (let i = line.length - 1; i >= 0; i--) {
    const x = line[i];
    if (x.turn === "left") { if (!x.go) break; continue; }
    if (road.control === "light" && lightFor(road, o) === "red" && !x.go) break;
    if (eta(x, toLine(x)) < GAP_LEFT) return false;
  }
  for (const x of road.cars) {
    if (x.gone || x.J !== c.J || x.from !== o || x.turn === "left" || x.si <= x.lineSi) continue;
    if (inWay(x, inBoxOn(x), conn)) return false;
  }
  return true;
}
/** A roundabout: wait for a gap among the cars already going around toward this entrance. */
function ringClear(road, c) {
  const k = c.from, r = c.J.round;
  const sh = r.short[k], down = r.long[k];
  // how long until they'd be on the ring, pulling away from where they are
  const d0 = toLine(c) + r.entry[k].len, a = 1.5;
  const mine = (-c.v + Math.sqrt(c.v * c.v + 2 * a * d0)) / a;
  for (const o of road.cars) {
    if (o === c || o.gone) continue;
    const s = o.path[o.si];
    if (s === down && o.off < CAR_LEN + 1) return false;   // still across the entrance
    if (s === r.entry[k]) return false;                    // someone from here still pulling in
    // how far it has to go, along its own way, to get past this entrance (if it's coming this way
    // round the ring, and not still to give way at a line itself first)
    let d = -o.off, j = o.si, held = false;
    for (; j < o.path.length && o.path[j] !== sh && d < 80; j++) {
      if (o.legs.some((L, i) => L.si === j && (i > o.leg || !o.go))) { held = true; break; }
      d += o.path[j].len;
    }
    if (held || o.path[j] !== sh) continue;
    d += sh.len;
    // (judged at the ring's own speed: a car that's slowed for a moment will be back up to it by
    // the time it gets here, and shouldn't have to brake for someone who pulled in just ahead)
    if (d < 6 || d / Math.max(o.v, sh.vmax) < mine + GAP_RING) return false;
  }
  return true;
}
/** The first car at each line of crossing J (or of every crossing). */
function firsts(J) {
  const out = [];
  for (const s of J.inb) if (s && s.cars.length) { const c = s.cars[s.cars.length - 1]; if (c.J === J && c.si === c.lineSi) out.push(c); }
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
  const x = crossingAhead(road, c);
  if (x != null) consider({ gap: Math.max(0.01, x), v: 0, la: 0 });
  // the line: a car that may not go yet treats it like a stopped car right there
  if (c.si === c.lineSi && !c.go) {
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
  for (const c of road.J.flatMap(firsts)) {
    if (c.go) continue;
    const d = toLine(c);
    if (road.control === "stop" && c.stoppedAt == null && d < 3 && c.v < 0.3) c.stoppedAt = road.time;
    // (stuck at the line, behind a full street or a box full of cars that can't get out: after a
    // while, try another way. Not at a red light, where everyone waits their turn.)
    if (d < 2 && c.v < 0.3 && !(road.control === "light" && lightFor(road, c.from) !== "green") && !mayGo(road, c)) {
      c.stuckSince ??= road.time;
      // (their way blocked outright, by a street backed up to the crossing or a car stuck in it:
      // they take the next best way at once. Only waiting a turn at the crossing: a while first)
      const blocked = !exitRoom(c) || road.cars.some((o) => o.v < 0.3 && o.path[o.si].box && inWay(o, o.path[o.si], c.path[c.si + 1]));
      if (road.time - c.stuckSince > (blocked ? REROUTE_BLOCKED : REROUTE)) reroute(road, c);
    } else c.stuckSince = null;
    if (d < Math.max(12, c.v * 2.5) && mayGo(road, c)) {
      c.go = true; c.goAt = road.time; c.path[c.legs[c.leg].outSi].committed++;
      // their own call (a gap, their turn): they've been watching for it, so no reaction delay.
      // A light turning green they still have to notice.
      if (road.control !== "light" || c.turn === "left") c.seen = null;
    }
  }
  for (const c of road.cars) {
    if (road.control === "roundabout") goRoundAgain(road, c);
    drive(road, c, leaderFor(road, c), dt);
    // blinkers: for a turn, from a little before the line until they're round the corner; on a
    // roundabout, right as they come up to their exit
    const s = c.path[c.si], next = c.path[c.si + 1];
    if (road.control === "roundabout") c.signal = next && next.exit ? -1 : 0;
    else c.signal = c.turn !== "straight" && (s.box || (c.si === c.lineSi && toLine(c) < 45)) ? (c.turn === "left" ? 1 : -1) : 0;
  }
  for (const c of road.cars) {
    let nv = c.v + c.acc * dt, dx;
    if (nv < 0) { dx = c.acc < 0 ? (c.v * c.v) / (-2 * c.acc) : 0; nv = 0; } else dx = ((c.v + nv) / 2) * dt;
    // a car not allowed through never rolls past the line
    if (c.si === c.lineSi && !c.go) dx = Math.min(dx, Math.max(0, toLine(c) - 0.3));
    c.v = nv; c.moved = dx; c.off += dx;
    while (c.off > c.path[c.si].len && c.si < c.path.length - 1) { c.off -= c.path[c.si].len; c.si++; }
    // on to the next crossing's street: its line is the one to watch now
    if (c.leg + 1 < c.legs.length && c.si >= c.legs[c.leg + 1].si) toLeg(c, c.leg + 1);
    if (c.si === c.path.length - 1 && c.off > c.path[c.si].len + CAR_LEN) { c.gone = true; road.out.push(road.time); }
  }
  // never through the car ahead
  index(road);
  for (const c of road.cars) {
    if (c.gone || !c.moved) continue;   // (a car that didn't move can't have run into anyone)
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
export const ramps = (road) => road.J.flatMap((J) => (J.round ? [...J.round.entry, ...J.round.exit].filter(Boolean) : []));
function nearPolyline(pts, x, y, r) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(ax + t * dx - x, ay + t * dy - y) <= r) return true;
  }
  return false;
}
export function onAsphalt(road, x, y) {
  const ring = road.control === "roundabout";
  for (const J of road.J) if (ring && Math.hypot(x - J.o[0], y - J.o[1]) < ISLAND_R) return false;
  // the streets, end to end
  const hw = road.hw;
  if (Math.abs(x) <= road.arm && road.J.some((J) => Math.abs(y - J.o[1]) <= hw)) return true;
  if (Math.abs(y) <= road.arm && road.J.some((J) => Math.abs(x - J.o[0]) <= hw)) return true;
  for (const J of road.J) {
    const ax = Math.abs(x - J.o[0]), ay = Math.abs(y - J.o[1]);
    // the rounded corner: the curb follows sqrt(u) + sqrt(v) = sqrt(curb) (a quadratic curve)
    const curb = road.curb, u = ax - hw, v = ay - hw;
    if (u >= 0 && v >= 0 && Math.sqrt(u) + Math.sqrt(v) <= Math.sqrt(curb)) return true;
    if (ring && Math.abs(Math.hypot(ax, ay) - RING_R) <= RING_HALF) return true;
  }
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
