// Traffic on a road of one or more lanes with the Intelligent Driver Model (IDM, Treiber, Hennecke and
// Helbing, 2000). Every driver looks only at the car ahead and picks an acceleration from three
// things: how far below their desired speed they are, how big the gap is, and how fast they're
// closing on it. Speeds and positions are continuous (meters, m/s), and the sim advances in
// small time steps.
//
// Two kinds of road: a ring (cars go round forever) and an open road (cars come in at the start
// and leave at the end). An open road can lose its left lane partway along (a merge). Deer are
// obstacles a car treats like a stopped car, in every lane.
//
// Lane changes follow MOBIL (Kesting, Treiber and Helbing, 2007): a driver moves over when the
// other lane lets them speed up by more than a threshold, counting what it costs the cars behind
// (scaled by how polite they are), and only if the car they'd cut in front of wouldn't have to
// brake harder than a safe limit. They signal first. Lane 0 is the right lane.
//
// No DOM in here, so the main view, the about modal's diagrams and the tests all run this code.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CAR_LEN = 4.5;     // m
export const MIN_GAP = 2;       // s0: bumper-to-bumper gap when stopped, m
export const HARD_BRAKE = 7;    // m/s², a driver slamming the brakes
export const MAX_BRAKE = 9;     // m/s², the most any car can brake

export const DEFAULTS = {
  v0: 30,          // desired speed (the speed limit), m/s
  T: 1,            // following time: how many seconds behind the car ahead a driver likes to be
  a: 0.6,          // how quickly drivers speed up, m/s²
  b: 1.5,          // comfortable braking, m/s²
  noise: 0.25,     // random wobble in each driver's acceleration, m/s²
  reaction: 1.5,   // seconds between seeing something and doing something about it
  dawdle: 1 / 60,  // how often a driver eases off for no reason, per second
  slowStart: 0.1,  // chance a stopped driver doesn't notice the car ahead pulling away
};
const EMERGENCY = 2;     // a driver who needs to brake harder than 2× comfortable reacts at once
const DAWDLE_EASE = 0.4; // m/s², easing off the gas while dawdling

/** How drivers drive. Each style tweaks the panel's settings rather than replacing them
 *  (v0 scales the speed limit: aggressive drivers do about 77 in a 70, cautious ones about 64). */
export const STYLES = {
  normal:   { name: "Normal" },
  middle:   { name: "Stay in the middle", middle: true },   // keeps the car behind in mind too
  aggressive: { name: "Aggressive", T: 0.45, s0: 0.5, a: 1.6, b: 1.6, v0: 1.1 },   // and cuts people off (laneOf below)
  cautious: { name: "Cautious", T: 1.8, s0: 1.5, a: 0.9, v0: 0.92 },
  perfect:  { name: "Perfect", perfect: true },   // copies the car ahead, no delay or wobble
};
/** The mix on a road where every kind of driver is out at once. */
export const MIX = { normal: 0.4, middle: 0.15, aggressive: 0.15, cautious: 0.2, perfect: 0.1 };

/** How each driver decides to change lanes. Every driver has a temper, from patient (0) to pushy
 *  (1), and their lane-change habits sit between these two ends. Most drivers are patient.
 *  want: how much better (m/s² of acceleration) the other lane must be before they bother
 *  persist: seconds the other lane has to stay that much better before they act on it
 *  ahead: m/s² per meter of extra room ahead in the other lane, worth taking even at the same
 *    speed (only the pushy bother to move up a few car lengths)
 *  safe: the hardest braking they'll make the car they pull in front of do (m/s²)
 *  polite: how much that car's slowdown counts against moving over
 *  signal: seconds of blinking before moving over; dur: seconds to drift across into the lane
 *  right: the pull back to the right lane, keep right except to pass (m/s²)
 *  cool: seconds after a change before they'll think about another
 *  yields: lets a car that has to merge in ahead of them */
const PATIENT = { want: 0.35, persist: 3, ahead: 0, safe: 1.5, polite: 0.5, signal: 2.5, dur: 4.5, right: 0.15, cool: 12 };
const PUSHY = { want: 0.05, persist: 0.8, ahead: 0.03, safe: 4, polite: 0, signal: 0.8, dur: 3, right: 0.03, cool: 3 };
const SEE = 60;   // m: how far ahead a driver judges the room in each lane
/** A driver's temper, 0 (patient) to 1 (pushy), from their style and their own nature. */
function temper(c) {
  if (c.style === "aggressive") return 0.85 + 0.15 * c.nature;
  if (c.style === "cautious" || c.style === "perfect") return 0;
  return c.nature ** 3 * 0.7;     // most people are patient; a few are pushy
}
function laneOf(c) {
  if (c.laneFor === c.style) return c.laneP;
  const k = temper(c), out = { yields: k < 0.6, temper: k };
  for (const key in PATIENT) out[key] = PATIENT[key] + (PUSHY[key] - PATIENT[key]) * k;
  if (c.style === "cautious") Object.assign(out, { want: 0.45, persist: 4, safe: 1, signal: 3, cool: 15, right: 0.25 });
  // perfect: moves over only when it slows nobody down, in either lane
  if (c.style === "perfect") Object.assign(out, { polite: 1, safe: 1, persist: 1.5, signal: 1.5, free: true });
  c.laneFor = c.style; c.laneP = out;
  return out;
}
const EARLY_ZONE = 450;   // early merge: drivers in the ending lane look to move over this far before it ends, m
const FORCED_SAFE = 4;    // m/s²: the braking a driver who must merge will ask of the car they cut in front of
const ZIP_ZONE = 70;      // zipper merge: they stay in it until this close to the end, m
const KD = 0.01, KV = 0.3;   // "stay in the middle": pull toward the midpoint, and match speeds
const PK_GAP = 0.12, PK_V = 0.9; // "perfect": settle back to the right gap and speed

export function pickStyle(road) {
  if (road.behavior !== "mixed") return road.behavior in STYLES ? road.behavior : "normal";
  let r = road.rng();
  for (const [k, w] of Object.entries(MIX)) { if ((r -= w) < 0) return k; }
  return "normal";
}
/** Switch everyone on the road to a new way of driving. */
export function setBehavior(road, behavior) {
  road.behavior = behavior;
  for (const c of road.cars) c.style = pickStyle(road);
}
/** The driver settings for one car: the road's, adjusted by the car's style. */
export function driverOf(road, c) {
  const st = STYLES[c.style] || STYLES.normal;
  if (!st.T && !st.a) return road;
  return { v0: road.v0 * (st.v0 ?? 1), T: road.T * (st.T ?? 1), s0: MIN_GAP * (st.s0 ?? 1), a: road.a * (st.a ?? 1), b: road.b * (st.b ?? 1) };
}

let nextId = 1;

export function makeRoad({ length, ring = true, inflow = 0.5, seed = 1, behavior = "normal", lanes = 1, drop = null, ...params } = {}) {
  return {
    length, ring, behavior,
    lanes,           // how many lanes; 0 is the right lane
    drop,            // open road only: {at, zipper, early}: the left lane ends at x = at (m); in an
                     // early merge, drivers start moving over `early` m before it
    inflow,          // open road: cars arriving per second, on average
    ...DEFAULTS, ...params,
    cars: [],        // {id, lane, x (front bumper, m), v, acc, stopping, held, gone, signal, ...}
    deer: [],        // {id, x, t}: blocks the road at x for t more seconds
    rng: mulberry32(seed),
    time: 0,
    waiting: 0,
  };
}

function sortCars(road) { road.cars.sort((a, b) => a.x - b.x); }

/** Each driver's own nature, 0 to 1, fixed for that car (a hash of its id, so it doesn't use up
 *  the road's random numbers). */
export function natureOf(id) { const x = Math.sin(id * 12.9898) * 43758.5453; return x - Math.floor(x); }
/** A new driver and car, with everything the driving model keeps per car. */
export function newCar(road, fields) {
  return { id: nextId++, style: pickStyle(road), v: 0, acc: 0, stopping: false, held: false, gone: false, noise: 0, moved: 0, dawdle: 0, asleep: null, seen: null,
    signal: 0, signalT: 0, think: (nextId % 7) / 14, shift: 1, nature: natureOf(nextId), lean: 0, leanT: 0, ...fields };
}
export function addCar(road, x, v = 0, lane = 0) {
  const car = newCar(road, { lane, x, v, fromLane: lane });
  road.cars.push(car);
  sortCars(road);
  return car;
}
export function removeCar(road, car) {
  const i = road.cars.indexOf(car);
  if (i >= 0) road.cars.splice(i, 1);
}
export function addDeer(road, x, t = 4) {
  const d = { id: nextId++, x, t };
  road.deer.push(d);
  return d;
}

/** The gap a driver settles at when everyone drives at speed v (IDM's steady state). */
export function equilibriumGap(v, p) {
  const r = 1 - (v / p.v0) ** 4;
  return r <= 0 ? Infinity : (MIN_GAP + v * p.T) / Math.sqrt(r);
}
/** The steady speed for a given gap (the inverse of equilibriumGap). */
export function equilibriumSpeed(gap, p) {
  let lo = 0, hi = p.v0;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; equilibriumGap(m, p) < gap ? (lo = m) : (hi = m); }
  return gap <= MIN_GAP ? 0 : lo;
}

export function maxCars(road) { return Math.floor(road.length / (CAR_LEN + MIN_GAP)) * road.lanes; }

/** Cars evenly spaced round the ring, shared out between the lanes, all at the speed their gap allows. */
export function spreadCars(road, n) {
  road.cars = [];
  n = Math.max(0, Math.min(maxCars(road), Math.round(n)));
  for (let l = 0; l < road.lanes; l++) {
    const k = Math.floor(n / road.lanes) + (l < n % road.lanes ? 1 : 0);
    if (!k) continue;
    const v = equilibriumSpeed(road.length / k - CAR_LEN, road);
    const off = (l / road.lanes) * (road.length / k);   // staggered, so lanes don't line up
    for (let i = 0; i < k; i++) addCar(road, ((i * road.length) / k + off) % road.length, v, l);
  }
}

/** Does lane l exist at x? (Only the open road's merge takes one away.) */
export function laneOpen(road, l, x) {
  if (l < 0 || l >= road.lanes) return false;
  return !(road.drop && l === road.lanes - 1 && x > road.drop.at);
}

/** Live cars in each lane, sorted front-bumper position. */
function byLane(road) {
  const out = Array.from({ length: road.lanes }, () => []);
  for (const c of road.cars) if (!c.gone) out[Math.min(c.lane, road.lanes - 1)].push(c);
  for (const l of out) l.sort((a, b) => a.x - b.x);
  return out;
}
/** In a lane's sorted list, the car ahead of position x and the car behind it (wrapping on a ring). */
function around(road, list, x, skip) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; list[m].x <= x ? (lo = m + 1) : (hi = m); }
  let ahead = list[lo], behind = list[lo - 1];
  if (behind === skip) behind = list[lo - 2];
  if (ahead === skip) ahead = list[lo + 1];
  if (road.ring && list.length) {
    if (!ahead) ahead = list[0] === skip ? list[1] : list[0];
    if (!behind) behind = list[list.length - 1] === skip ? list[list.length - 2] : list[list.length - 1];
  }
  return { ahead: ahead === skip ? null : ahead, behind: behind === skip ? null : behind };
}
/** Bumper-to-bumper gap from a car whose front is at x to the car ahead (wrapping on a ring). */
function gapTo(road, x, ahead) {
  if (!ahead) return Infinity;
  let d = ahead.x - CAR_LEN - x;
  if (road.ring && d < -CAR_LEN) d += road.length;
  return d;
}

/** What's ahead of each live car: the gap to it (m) and its speed. Cars never pass each other,
 *  so the car ahead is the next one along the road; deer are checked one by one. */
export function leaders(road) {
  const L = road.length;
  const lanes = byLane(road);
  const deer = road.deer.filter((d) => d.t > 0);
  const out = new Map();
  for (const live of lanes) {
    const n = live.length;
    for (let i = 0; i < n; i++) {
      const c = live[i];
      let bestD = Infinity, bestV = road.v0, bestA = 0;
      const next = road.ring ? live[(i + 1) % n] : live[i + 1];
      if (next && next !== c) { bestD = gapTo(road, c.x, next); bestV = next.v; bestA = leadAcc(next); }
      for (const o of deer) {
        let d = o.x - c.x;
        if (road.ring) d = ((d + CAR_LEN) % L + L) % L - CAR_LEN;
        if (d < -CAR_LEN * 0.5) continue;                         // behind us
        if (d < bestD) { bestD = d; bestV = 0; bestA = 0; }
      }
      // the end of a lane that's going away is like a car stopped there
      const end = laneEnd(road, c.lane, c.x);
      if (end < bestD) { bestD = end; bestV = 0; bestA = 0; }
      // and the car behind, for drivers who keep an eye on the mirror
      let back = Infinity, vb = 0;
      const prev = road.ring ? live[(i - 1 + n) % n] : live[i - 1];
      if (prev && prev !== c) { back = gapTo(road, prev.x, c); vb = prev.v; }
      out.set(c, { gap: bestD, v: bestV, la: bestA, back, vb });
    }
  }
  // once drivers in the ending lane have to get out (from far back in an early merge, near the
  // end in a zipper), they stop racing the other lane: they fall in behind the car beside them
  // (even one that's barely ahead) and slot in after it
  if (road.drop) {
    const end = road.lanes - 1;
    for (const c of lanes[end] || []) {
      if (!mustMerge(road, lanes, c)) continue;
      const { ahead: a } = around(road, lanes[end - 1], c.x - CAR_LEN * 0.5);
      if (!a) continue;
      const g = gapTo(road, c.x, a), cur = out.get(c);
      if (!(g < 40 && cur)) continue;
      // they never stop for the car beside them, though: when the line beside them is crawling or
      // stopped, they creep on, looking for someone to let them in, and only stop at the end of
      // their lane (or behind a car in it)
      const p = driverOf(road, c), hold = (p.s0 ?? MIN_GAP) + CREEP * p.T + 1;
      // (seen from far back at speed, they ease down to it rather than stand on the brakes)
      const lv = Math.max(a.v, CREEP), lg = Math.max(g, hold + Math.max(0, c.v * c.v - lv * lv) / (2 * p.b));
      if (lg < cur.gap) out.set(c, { ...cur, gap: lg, v: lv, la: leadAcc(a) });
    }
  }
  // letting someone in: a driver who has to merge (their lane is ending) and is signaling counts
  // as the car ahead for the car just behind them in the other lane, unless that driver won't yield
  if (road.drop) {
    for (const s of road.cars) {
      if (!s.signal || s.gone || !mustMerge(road, lanes, s)) continue;
      // the first car that can still ease off for them yields (one already too close to stop
      // gently goes on ahead), so they take turns without anyone slamming the brakes
      const list = lanes[s.lane + s.signal] || [];
      let { behind: f } = around(road, list, s.x - CAR_LEN - 1);
      while (f && gapTo(road, f.x, s) < MIN_GAP + (f.v * f.v) / (2 * FORCED_SAFE)) {
        const i = list.indexOf(f);
        f = i > 0 ? list[i - 1] : null;
      }
      if (!f || !laneOf(f).yields) continue;
      const g = gapTo(road, f.x, s), cur = out.get(f);
      if (cur && g > 1 && g < cur.gap) out.set(f, { ...cur, gap: g, v: s.v, la: leadAcc(s) });
    }
  }
  return out;
}
/** How far before the end of the ending lane a driver going v starts having to get out of it.
 *  Zipper: at the end, but at speed they need a few seconds of road to find a gap.
 *  (Both shrink on a short road, so there's still a stretch before it where nobody has to move.) */
/** Whether a driver in the lane that's ending has to get out now: inside the merge zone, or, in
 *  an early merge, on reaching the back of a queue in the other lane (early mergers don't drive
 *  past people waiting; they join the end of the line, which leaves their own lane empty). */
const SEE_SIGN = 400;
const CREEP = 1.5;      // m/s: how fast a driver who has to merge inches along beside a stopped line   // m: how far before the lane end drivers know it's ending
function mustMerge(road, lanes, c) {
  const drop = road.drop, end = road.lanes - 1;
  if (!drop || c.lane !== end || c.x > drop.at) return false;
  if (drop.at - c.x < mergeZone(drop, c.v)) return true;
  // (aggressive drivers don't: they ride the empty lane to the end and cut in there)
  if (drop.zipper || drop.at - c.x > SEE_SIGN || !laneOf(c).yields) return false;
  const { ahead: a } = around(road, lanes[end - 1], c.x - CAR_LEN);
  return !!a && gapTo(road, c.x, a) < 60 && a.v < 0.5 * road.v0;
}
function mergeZone(drop, v) {
  const early = Math.min(drop.early ?? EARLY_ZONE, drop.at * 0.7);
  // zipper drivers wait until well past where early mergers would have gone
  return drop.zipper ? Math.min(Math.max(ZIP_ZONE, v * 5), drop.at * 0.4, early * 0.5) : early;
}
/** How far a car at x in lane l can go before its lane ends (Infinity if it doesn't). */
function laneEnd(road, l, x) {
  if (!road.drop || l !== road.lanes - 1 || x > road.drop.at + 0.01) return Infinity;
  return road.drop.at - x;
}

/** How hard a driver can speed up at speed v: like a real car, much harder pulling away from a
 *  stop than when already near highway speed (pickup is the highway figure). */
export const LAUNCH = 2;
function launch(v, p) { return p.a * (1 + LAUNCH * Math.max(0, 1 - v / p.v0) ** 2); }

/** The IDM acceleration for speed v, gap s to a leader going vl. */
export function idm(v, s, vl, p) {
  const free = 1 - (v / p.v0) ** 4;
  if (!isFinite(s)) return launch(v, p) * free;
  const dv = v - vl;
  const sStar = (p.s0 ?? MIN_GAP) + Math.max(0, v * p.T + (v * dv) / (2 * Math.sqrt(p.a * p.b)));
  return launch(v, p) * (free - (sStar / Math.max(s, 0.01)) ** 2);
}

/** One driver's acceleration this step (sets c.acc), given what's ahead of them: the gap to it
 *  (m), its speed and acceleration, and the gap to and speed of the car behind. Every road uses
 *  this, so drivers drive the same everywhere. */
/** What the car ahead is doing, for drivers who match it: a car standing still isn't braking
 *  any more, whatever its foot is doing, so nobody behind it brakes to copy it. */
export const leadAcc = (o) => (o.v < 0.3 ? Math.max(0, o.acc || 0) : o.acc || 0);
export function drive(road, c, { gap, v: vl, la = 0, back = Infinity, vb = 0 }, dt) {
  const p = driverOf(road, c);
  let now = idm(c.v, gap, vl, p);
  // "perfect": does exactly what the car ahead does, the instant it does it, plus a gentle
  // pull back to the usual gap and speed. No reaction time, wobble, dawdling or dozing.
  if (STYLES[c.style]?.perfect) {
    const free = launch(c.v, p) * (1 - (c.v / p.v0) ** 4);
    let acc = isFinite(gap)
      ? Math.min(free, la + PK_V * (vl - c.v) + PK_GAP * (gap - MIN_GAP - c.v * p.T))
      : free;
    if (now < -p.b * EMERGENCY) acc = Math.min(acc, now);   // never closer than IDM allows in a pinch
    if (c.held || c.stopping) acc = Math.min(acc, -HARD_BRAKE);
    if (c.stopping && c.v <= 0 && !c.held) c.stopping = false;
    c.dawdle = 0; c.asleep = null;
    c.acc = Math.max(-MAX_BRAKE, Math.min(p.a * 2, acc));
    return;
  }
  // "stay in the middle": also drift toward the midpoint between the cars ahead and behind,
  // and toward the average of their speeds. Any real braking for the car ahead comes first.
  if (STYLES[c.style]?.middle && isFinite(gap) && isFinite(back) && now > -p.b) {
    now = Math.min(launch(c.v, p), now + KD * (gap - back) + KV * ((vl - c.v) - (c.v - vb)));
  }
  // reaction time: a driver acts on what they saw a moment ago. Anything scarier than a
  // comfortable stop they notice at once, so nobody drives into a car that's already stopped.
  let acc = now;
  if (road.reaction > 0) {
    // (a queue of [time, acc] pairs, read from a moving head so nothing gets copied each step)
    const m = (c.seen ||= { q: [], h: 0 }), q = m.q;
    q.push(road.time, now);
    while (m.h + 2 < q.length && q[m.h + 2] <= road.time - road.reaction + 1e-9) m.h += 2;
    acc = q[m.h + 1];
    if (m.h > 256) { q.splice(0, m.h); m.h = 0; }
    if (now < -road.b * EMERGENCY) acc = Math.min(acc, now);
  }
  // each driver's wobble drifts smoothly instead of jumping every step
  c.noise += (road.rng() * 2 - 1) * road.noise * Math.sqrt(dt) * 3 - c.noise * dt;
  acc += c.noise;
  // dawdling: now and then a driver's mind wanders and they ease off the gas for a moment
  if (c.dawdle > 0) { c.dawdle -= dt; acc = Math.min(acc, -DAWDLE_EASE); }
  else if (c.v > 3 && road.rng() < road.dawdle * dt) c.dawdle = 1 + road.rng() * 1.5;
  // slow start: stopped, and the way ahead has cleared, but some drivers don't notice yet
  // (they'd already have reacted to it by now, so this comes on top of their reaction time)
  if (c.v < 0.3 && acc > 0.15) {
    if (c.asleep == null) c.asleep = road.rng() < road.slowStart ? 0.4 + road.rng() * 0.6 : 0;
    if (c.asleep > 0) { c.asleep -= dt; acc = Math.min(acc, 0); }
  } else if (c.v > 1 || acc < -0.3) c.asleep = null;
  // someone slammed this car's brakes: it brakes hard until it stops (or while held)
  if (c.stopping && c.v <= 0 && !c.held) c.stopping = false;
  if (c.held || c.stopping) acc = Math.min(acc, -HARD_BRAKE);
  c.acc = Math.max(-MAX_BRAKE, acc);
}

export function step(road, dt = 0.05) {
  const L = road.length;
  road.cars = road.cars.filter((c) => !c.gone);
  const lead = leaders(road);
  for (const c of road.cars) drive(road, c, lead.get(c), dt);
  laneChanges(road, lead, dt);
  for (const c of road.cars) {
    let nv = c.v + c.acc * dt, dx;
    if (nv < 0) { dx = c.acc < 0 ? (c.v * c.v) / (-2 * c.acc) : 0; nv = 0; }   // stopped partway through the step
    else dx = ((c.v + nv) / 2) * dt;
    c.v = nv;
    c.moved = dx;
    c.x += dx;
    if (road.ring) { if (c.x >= L) c.x -= L; }
    else if (c.x - CAR_LEN > L) c.gone = true;
  }
  // never through the car ahead: a car that would overlap stops right behind it
  const after = leaders(road);
  for (const c of road.cars) {
    const g = after.get(c);
    if (c.gone || !g || g.gap >= 0.3) continue;
    c.x -= 0.3 - g.gap;
    if (road.ring && c.x < 0) c.x += L;
    c.v = Math.min(c.v, g.v);
  }
  sortCars(road);
  for (const d of road.deer) d.t -= dt;
  road.deer = road.deer.filter((d) => d.t > 0);
  if (!road.ring) enter(road, dt);
  road.time += dt;
}

/** The gap ahead of a car at x if it were in lane l, and the speed of whatever's there. */
function aheadIn(road, list, l, x, skip) {
  const { ahead } = around(road, list, x, skip);
  let gap = gapTo(road, x, ahead), v = ahead ? ahead.v : road.v0;
  const end = laneEnd(road, l, x);
  if (end < gap) { gap = end; v = 0; }
  for (const d of road.deer) {
    if (d.t <= 0) continue;
    let g = d.x - x;
    if (road.ring) g = ((g + CAR_LEN) % road.length + road.length) % road.length - CAR_LEN;
    if (g >= -CAR_LEN * 0.5 && g < gap) { gap = g; v = 0; }
  }
  return { ahead, gap, v };
}

/** MOBIL: is moving one lane over (dir +1 left, -1 right) worth it, and is it safe? */
function mobil(road, lanes, lead, c, dir) {
  const nl = c.lane + dir;
  if (!laneOpen(road, nl, c.x + 10)) return null;
  const drop = road.drop;
  // nobody moves into a lane that's about to end
  if (drop && nl === road.lanes - 1 && c.x > drop.at - mergeZone(drop, road.v0) * 1.2) return null;
  const me = laneOf(c), p = driverOf(road, c);
  const cur = lead.get(c);
  const aOld = idm(c.v, cur.gap, cur.v, p);
  const there = aheadIn(road, lanes[nl], nl, c.x);
  const aNew = idm(c.v, there.gap, there.v, p);
  const { behind: f } = around(road, lanes[nl], c.x);
  let safe = there.gap > 1 && !(c.held || c.stopping);
  let fCost = 0;
  if (f && f !== c) {
    const gb = gapTo(road, f.x, c), pf = driverOf(road, f);
    const fAfter = idm(f.v, gb, c.v, pf);
    const fBefore = idm(f.v, gapTo(road, f.x, there.ahead), there.ahead ? there.ahead.v : road.v0, pf);
    if (gb < 1 || fAfter < -me.safe) safe = false;
    fCost = fAfter - fBefore;
    if (me.free && fCost < -0.05) safe = false;
  }
  // what's in it for them: how much harder they could speed up there than here, plus (for pushy
  // drivers) a few car lengths of extra room even when both lanes go the same speed, less what
  // it costs the driver they'd pull in front of, plus the pull to keep right. Only their own
  // gain counts: nobody moves over just to get out of the way of the car behind them.
  const room = Math.min(there.gap, SEE) - Math.min(cur.gap, SEE);
  let gain = aNew - aOld + me.ahead * room + me.polite * fCost + (dir < 0 ? me.right : -me.right);
  // a lane that's ending: past the point where they mean to merge, they have to get out
  let forced = false;
  if (drop && c.lane === road.lanes - 1 && c.x < drop.at && dir < 0) {
    if (mustMerge(road, lanes, c)) { forced = true; gain += 5; }
  }
  // a driver whose lane is running out takes a gap that makes the car behind brake firmly,
  // which is how a real merge goes when traffic in the other lane won't slow down for them
  if (forced && !safe && f && f !== c) {
    const gb = gapTo(road, f.x, c);
    const fAfter = idm(f.v, gb, c.v, driverOf(road, f));
    safe = there.gap > 1 && gb > 1 && fAfter >= -Math.max(me.safe, FORCED_SAFE) && !(c.held || c.stopping);
  }
  // zipper signs say "use both lanes" once traffic backs up: in a slow queue, drivers in the
  // ending lane stay in it until the merge point (moving freely, they move over when it suits them)
  if (drop && drop.zipper && !forced && c.lane === road.lanes - 1 && dir < 0 && c.x < drop.at && c.v < 0.6 * road.v0) return null;
  // keep right except to pass: back into the lane to the right whenever it's no worse there
  const keepRight = dir < 0 && aNew - aOld > -0.05;
  // a lane that's ending ahead: once they've seen the sign, any safe gap will do, and they don't
  // wait to be sure about it (it only gets more urgent)
  const urgent = !!drop && c.lane === road.lanes - 1 && dir < 0 && c.x < drop.at && drop.at - c.x < SEE_SIGN;
  return { gain, safe, forced, keepRight: keepRight || urgent, urgent, want: me.want };
}

/** How much road (m) a lane change takes at speed v: dur seconds' worth, but at least
 *  enough to steer across at low speed. */
export function steerLen(v, dur) { return Math.max(14, v * dur); }

function laneChanges(road, lead, dt) {
  if (road.lanes < 2) return;
  const lanes = byLane(road);
  for (const c of road.cars) {
    if (c.gone) continue;
    if (c.shift < 1) {                 // crossing into the new lane; the blinker stays on until they're in
      // a car steers across: it covers the lane change over a stretch of road, so it only moves
      // sideways while it's moving forward (never straight sideways, and not at all when stopped)
      c.shiftLen = steerLen(c.v, c.shiftDur || 2);
      c.shift = Math.min(1, c.shift + (c.v * dt) / c.shiftLen);
      if (c.shift >= 1) { c.signal = 0; c.cool = laneOf(c).cool; }
      continue;
    }
    if (c.signal) {
      c.signalT += dt;
      const m = mobil(road, lanes, lead, c, c.signal);
      // once the blinker is on, a driver sticks with it: they only give up when the move stops
      // making sense at all, or when no gap has come after a few seconds of waiting
      if (!m || (!m.forced && !m.urgent && (m.gain < -1 || c.signalT > laneOf(c).signal + 4))) { c.signal = 0; c.cool = laneOf(c).cool; continue; }
      // a driver whose lane is ending doesn't dawdle over it: a short blink and a quick move
      const hurry = m.forced || m.urgent;
      if (c.signalT >= (hurry ? Math.min(1.5, laneOf(c).signal) : laneOf(c).signal) && m.safe) {
        const old = lanes[c.lane];
        old.splice(old.indexOf(c), 1);
        c.fromLane = c.lane; c.lane += c.signal; c.shift = 0;
        // a lane change by choice is a slow drift; getting out of a lane that's ending is quicker
        c.shiftDur = hurry ? Math.min(2, laneOf(c).dur) : laneOf(c).dur;
        c.seen = null;                   // eyes on the new lane
        const nu = lanes[c.lane];
        let i = 0; while (i < nu.length && nu[i].x < c.x) i++;
        nu.splice(i, 0, c);
      }
      continue;
    }
    c.think -= dt; c.cool = (c.cool || 0) - dt;
    if (c.think > 0) continue;
    c.think = 0.4 + road.rng() * 0.4;
    let best = null, bestDir = 0;
    for (const dir of [-1, 1]) {
      const m = mobil(road, lanes, lead, c, dir);
      // a driver whose lane is ending signals the whole way, gap or no gap
      if (m && m.forced) { best = m; bestDir = dir; break; }
      if (m && m.safe && c.cool <= 0 && (m.gain > m.want || m.keepRight) && (!best || m.gain > best.gain)) { best = m; bestDir = dir; }
    }
    // a better lane has to stay better for a few seconds (less for pushy drivers) before they
    // act on it, so a car ahead tapping its brakes doesn't send anyone over
    if (best && !best.forced && !best.urgent) {
      if (c.lean !== bestDir) { c.lean = bestDir; c.leanT = road.time; }
      if (road.time - c.leanT < laneOf(c).persist) best = null;
    } else if (!best) c.lean = 0;
    if (best) { c.signal = bestDir; c.signalT = 0; c.lean = 0; }
  }
}

/** Open road: cars arrive (inflow per second) and merge in right away, like an on-ramp.
 *  They only wait when the entrance itself is backed up. */
function enter(road, dt) {
  // arrivals come from the road upstream, so they're spread out (not bunched like pure chance)
  if (road.inflow > 0) {
    const mean = 1 / road.inflow;
    road.nextArrival = Math.min(road.nextArrival ?? road.time, road.time + mean * 1.4);
    while (road.nextArrival <= road.time) {
      road.waiting = Math.min(road.waiting + 1, 99);
      road.nextArrival += mean * (0.6 + 0.8 * road.rng());
    }
  } else road.nextArrival = undefined;
  if (!road.waiting) return null;
  if (road.deer.some((d) => d.t > 0 && d.x < 20)) return null;
  // the lane with the most room at the entrance (ties go to the right lane)
  const lanes = byLane(road);
  let lane = 0, first = lanes[0][0], room = first ? first.x : Infinity;
  for (let l = 1; l < road.lanes; l++) {
    const f0 = lanes[l][0], r0 = f0 ? f0.x : Infinity;
    if (r0 > room + 1) { lane = l; first = f0; room = r0; }
  }
  let v = road.v0;
  if (first) {
    const gap = first.x - CAR_LEN;
    // merge like an on-ramp: come in right away, at a speed that's safe for the gap
    // (their usual following distance for that speed). Cars only wait when the
    // entrance itself is backed up.
    if (gap < MIN_GAP + 3) return null;
    v = Math.min(road.v0, Math.max(first.v, 0), (gap - MIN_GAP) / road.T);
  }
  road.waiting--;
  const car = addCar(road, 0, v, lane);
  car.fresh = true;
  return car;
}

/** Average flow on a ring, in cars per hour past a point, after a warm-up. */
export function measureFlow({ length = 1000, perKm, warm = 300, secs = 300, seed = 7, ...params }) {
  const road = makeRoad({ length, ring: true, seed, ...params });
  spreadCars(road, (perKm * length) / 1000);
  const dt = 0.1;
  for (let t = 0; t < warm; t += dt) step(road, dt);
  let dist = 0;
  for (let t = 0; t < secs; t += dt) { step(road, dt); for (const c of road.cars) dist += c.moved; }
  return (dist / secs / length) * 3600;
}
