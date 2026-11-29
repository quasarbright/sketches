// Traffic on a one-lane road with the Intelligent Driver Model (IDM, Treiber, Hennecke and
// Helbing, 2000). Every driver looks only at the car ahead and picks an acceleration from three
// things: how far below their desired speed they are, how big the gap is, and how fast they're
// closing on it. Speeds and positions are continuous (meters, m/s), and the sim advances in
// small time steps.
//
// Two kinds of road: a ring (cars go round forever) and an open road (cars come in at the start
// and leave at the end). Deer are obstacles a car treats like a stopped car.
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

/** How drivers drive. Each style tweaks the panel's settings rather than replacing them. */
export const STYLES = {
  normal:   { name: "Normal" },
  middle:   { name: "Stay in the middle", middle: true },   // keeps the car behind in mind too
  tailgate: { name: "Tailgate", T: 0.45, s0: 0.5, a: 1.6, b: 1.6 },
  cautious: { name: "Cautious", T: 1.8, s0: 1.5, a: 0.9 },
  perfect:  { name: "Perfect", perfect: true },   // copies the car ahead, no delay or wobble
};
/** The mix on a road where every kind of driver is out at once. */
export const MIX = { normal: 0.4, middle: 0.15, tailgate: 0.15, cautious: 0.2, perfect: 0.1 };
const KD = 0.01, KV = 0.15;   // "stay in the middle": pull toward the midpoint, and match speeds
const PK_GAP = 0.12, PK_V = 0.9; // "perfect": settle back to the right gap and speed

function pickStyle(road) {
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
function driverOf(road, c) {
  const st = STYLES[c.style] || STYLES.normal;
  if (!st.T && !st.a) return road;
  return { v0: road.v0, T: road.T * (st.T ?? 1), s0: MIN_GAP * (st.s0 ?? 1), a: road.a * (st.a ?? 1), b: road.b * (st.b ?? 1) };
}

let nextId = 1;

export function makeRoad({ length, ring = true, inflow = 0.5, seed = 1, behavior = "normal", ...params } = {}) {
  return {
    length, ring, behavior,
    inflow,          // open road: cars arriving per second, on average
    ...DEFAULTS, ...params,
    cars: [],        // {id, x (front bumper, m), v, acc, stopping, held, gone}
    deer: [],        // {id, x, t}: blocks the road at x for t more seconds
    rng: mulberry32(seed),
    time: 0,
    waiting: 0,
  };
}

function sortCars(road) { road.cars.sort((a, b) => a.x - b.x); }

export function addCar(road, x, v = 0) {
  const car = { id: nextId++, style: pickStyle(road), x, v, acc: 0, stopping: false, held: false, gone: false, noise: 0, moved: 0, dawdle: 0, asleep: null, seen: null };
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

export function maxCars(road) { return Math.floor(road.length / (CAR_LEN + MIN_GAP)); }

/** Cars evenly spaced round the ring, all at the speed their gap allows. */
export function spreadCars(road, n) {
  road.cars = [];
  n = Math.max(0, Math.min(maxCars(road), Math.round(n)));
  const v = n ? equilibriumSpeed(road.length / n - CAR_LEN, road) : 0;
  for (let i = 0; i < n; i++) addCar(road, (i * road.length) / n, v);
}

/** What's ahead of each live car: the gap to it (m) and its speed. Cars never pass each other,
 *  so the car ahead is the next one along the road; deer are checked one by one. */
export function leaders(road) {
  const L = road.length;
  const live = road.cars.filter((c) => !c.gone).sort((a, b) => a.x - b.x);
  const deer = road.deer.filter((d) => d.t > 0);
  const out = new Map();
  const n = live.length;
  for (let i = 0; i < n; i++) {
    const c = live[i];
    let bestD = Infinity, bestV = road.v0, bestA = 0;
    const next = road.ring ? live[(i + 1) % n] : live[i + 1];
    if (next && next !== c) {
      let d = next.x - CAR_LEN - c.x;
      if (road.ring && d < -CAR_LEN) d += L;
      bestD = d; bestV = next.v; bestA = next.acc || 0;
    }
    for (const o of deer) {
      let d = o.x - c.x;
      if (road.ring) d = ((d + CAR_LEN) % L + L) % L - CAR_LEN;
      if (d < -CAR_LEN * 0.5) continue;                         // behind us
      if (d < bestD) { bestD = d; bestV = 0; bestA = 0; }
    }
    // and the car behind, for drivers who keep an eye on the mirror
    let back = Infinity, vb = 0;
    const prev = road.ring ? live[(i - 1 + n) % n] : live[i - 1];
    if (prev && prev !== c) {
      back = c.x - CAR_LEN - prev.x;
      if (road.ring && back < -CAR_LEN) back += L;
      vb = prev.v;
    }
    out.set(c, { gap: bestD, v: bestV, la: bestA, back, vb });
  }
  return out;
}

/** The IDM acceleration for speed v, gap s to a leader going vl. */
export function idm(v, s, vl, p) {
  const free = 1 - (v / p.v0) ** 4;
  if (!isFinite(s)) return p.a * free;
  const dv = v - vl;
  const sStar = (p.s0 ?? MIN_GAP) + Math.max(0, v * p.T + (v * dv) / (2 * Math.sqrt(p.a * p.b)));
  return p.a * (free - (sStar / Math.max(s, 0.01)) ** 2);
}

export function step(road, dt = 0.05) {
  const L = road.length;
  road.cars = road.cars.filter((c) => !c.gone);
  const lead = leaders(road);
  for (const c of road.cars) {
    const { gap, v: vl, la, back, vb } = lead.get(c);
    const p = driverOf(road, c);
    let now = idm(c.v, gap, vl, p);
    // "perfect": does exactly what the car ahead does, the instant it does it, plus a gentle
    // pull back to the usual gap and speed. No reaction time, wobble, dawdling or dozing.
    if (STYLES[c.style]?.perfect) {
      const free = p.a * (1 - (c.v / p.v0) ** 4);
      let acc = isFinite(gap)
        ? Math.min(free, la + PK_V * (vl - c.v) + PK_GAP * (gap - MIN_GAP - c.v * p.T))
        : free;
      if (now < -p.b * EMERGENCY) acc = Math.min(acc, now);   // never closer than IDM allows in a pinch
      if (c.held || c.stopping) acc = Math.min(acc, -HARD_BRAKE);
      if (c.stopping && c.v <= 0 && !c.held) c.stopping = false;
      c.dawdle = 0; c.asleep = null;
      c.acc = Math.max(-MAX_BRAKE, Math.min(p.a * 2, acc));
      continue;
    }
    // "stay in the middle": also drift toward the midpoint between the cars ahead and behind,
    // and toward the average of their speeds. Any real braking for the car ahead comes first.
    if (STYLES[c.style]?.middle && isFinite(gap) && isFinite(back) && now > -p.b) {
      now = Math.min(p.a, now + KD * (gap - back) + KV * ((vl - c.v) - (c.v - vb)));
    }
    // reaction time: a driver acts on what they saw a moment ago. Anything scarier than a
    // comfortable stop they notice at once, so nobody drives into a car that's already stopped.
    let acc = now;
    if (road.reaction > 0) {
      (c.seen ||= []).push({ t: road.time, acc: now });
      while (c.seen.length > 1 && c.seen[1].t <= road.time - road.reaction + 1e-9) c.seen.shift();
      acc = c.seen[0].acc;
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
  const live = road.cars.filter((c) => !c.gone);
  const first = live[0];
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
  const car = addCar(road, 0, v);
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
