// Nagel–Schreckenberg traffic: a one-lane road cut into cells about one car long. Each step,
// every car runs four rules in order: speed up by one (up to the speed limit), slow down to the
// gap ahead so it can't hit anything, with some chance slow down by one more for no reason
// (dawdle), then move forward by its speed. All cars update together.
//
// Optional "slow start" (Barlovic et al. 1998): a car that was stopped dawdles with its own,
// usually higher, chance, because pulling away from a standstill takes a moment. That makes
// jams last: they lose cars from the front more slowly than free traffic can feed them.
//
// Two kinds of road: a ring (cars go round forever) and an open straight road (cars come in at
// the start and leave at the end). Deer are obstacles that block one cell for a while.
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

let nextId = 1;

export function makeRoad({ length, ring = true, vmax = 5, dawdle = 0.25, slowStart = null, inflow = 0.35, seed = 1 } = {}) {
  return {
    // slowStart: the dawdle chance for a car that was stopped (null = same as everyone)
    length, ring, vmax, dawdle, slowStart, inflow,
    cars: [],          // {id, x, v, px, brake, held, gone}; px is x before the last move
    deer: [],          // {id, x, steps}: blocks cell x while steps > 0
    rng: mulberry32(seed),
    time: 0,
    moved: 0,          // sum of every car's move in the last step (for flow)
  };
}

export function addCar(road, x, v = 0) {
  const car = { id: nextId++, x, v, px: x, brake: 0, held: false, gone: false };
  road.cars.push(car);
  sortCars(road);
  return car;
}

export function removeCar(road, car) {
  const i = road.cars.indexOf(car);
  if (i >= 0) road.cars.splice(i, 1);
}

export function addDeer(road, x, steps = 24) {
  const d = { id: nextId++, x, steps };
  road.deer.push(d);
  return d;
}

function sortCars(road) { road.cars.sort((a, b) => a.x - b.x); }

/** Cars spaced as evenly as the cells allow, everyone at the speed their gap allows. */
export function spreadCars(road, n) {
  road.cars = [];
  n = Math.max(0, Math.min(road.length, Math.round(n)));
  for (let i = 0; i < n; i++) addCar(road, Math.floor((i * road.length) / n));
  const gap = n ? Math.floor(road.length / n) - 1 : 0;
  for (const c of road.cars) c.v = Math.min(road.vmax, gap);
}

export function isOccupied(road, x) {
  return road.cars.some((c) => !c.gone && c.x === x) || road.deer.some((d) => d.steps > 0 && d.x === x);
}

/** Empty cells between each live car and the next car or deer ahead of it. */
export function gaps(road) {
  const L = road.length;
  const live = road.cars.filter((c) => !c.gone);
  const blocks = live.map((c) => c.x).concat(road.deer.filter((d) => d.steps > 0).map((d) => d.x));
  const out = new Map();
  for (const c of live) {
    let best = Infinity;
    for (const b of blocks) {
      if (b === c.x) continue;
      let d = b - c.x;
      if (road.ring) d = ((d % L) + L) % L;
      else if (d < 0) continue;
      if (d < best) best = d;
    }
    if (best === Infinity) out.set(c, road.ring ? L - 1 : Infinity);
    else out.set(c, best - 1);
  }
  return out;
}

// The four rules, one function each, so the about modal can show them one at a time.
export function accelerate(road) {
  for (const c of road.cars) {
    if (c.gone) continue;
    c.stopped = c.v === 0;   // remembered for slow starts
    c.v = Math.min(c.v + 1, road.vmax);
  }
}
export function slowToGap(road) {
  const g = gaps(road);
  for (const c of road.cars) if (!c.gone) c.v = Math.min(c.v, g.get(c));
}
export function dawdle(road) {
  for (const c of road.cars) {
    if (c.gone) continue;
    const p = c.stopped && road.slowStart != null ? road.slowStart : road.dawdle;
    if (road.rng() < p) c.v = Math.max(c.v - 1, 0);
    // a car someone is braking stops dead, on top of the rules
    if (c.held || c.brake > 0) { c.v = 0; if (c.brake > 0) c.brake--; }
  }
}
export function move(road) {
  const L = road.length;
  road.moved = 0;
  for (const c of road.cars) {
    if (c.gone) continue;
    c.px = c.x;
    c.x += c.v;
    road.moved += c.v;
    if (road.ring) c.x %= L;
    else if (c.x >= L) c.gone = true;   // drawn sliding off the end for one more step
  }
  sortCars(road);
}

/** Open road: a car comes in at the start with chance `inflow`, if the first cell is free. */
export function enter(road) {
  if (road.ring || road.rng() >= road.inflow) return null;
  // a car only pulls in when there's room to get going (two clear cells)
  if (isOccupied(road, 0) || isOccupied(road, 1)) return null;
  const car = addCar(road, 0);
  const g = gaps(road).get(car);
  car.v = Math.min(road.vmax, g);
  car.px = -car.v;            // it slid in from before the start of the road
  return car;
}

export function step(road) {
  road.cars = road.cars.filter((c) => !c.gone);
  for (const c of road.cars) c.px = c.x;
  accelerate(road);
  slowToGap(road);
  dawdle(road);
  move(road);
  for (const d of road.deer) if (d.steps > 0) d.steps--;
  road.deer = road.deer.filter((d) => d.steps > 0);
  enter(road);
  road.time++;
}

/** One row of a space-time picture: 0 empty, 1 + speed for a car, 255 for a deer. */
export function row(road, out = new Uint8Array(road.length)) {
  out.fill(0);
  for (const d of road.deer) if (d.steps > 0) out[d.x] = 255;
  for (const c of road.cars) if (!c.gone && c.x >= 0 && c.x < road.length) out[c.x] = 1 + c.v;
  return out;
}

/** Average flow on a ring: cars passing a point per step, measured after a warm-up. */
export function measureFlow({ length = 200, density, dawdle, vmax = 5, warm = 200, steps = 400, seed = 7 }) {
  const road = makeRoad({ length, ring: true, vmax, dawdle, seed });
  spreadCars(road, density * length);
  for (let i = 0; i < warm; i++) step(road);
  let total = 0;
  for (let i = 0; i < steps; i++) { step(road); total += road.moved; }
  return total / steps / length;
}
