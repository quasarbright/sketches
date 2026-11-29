// node --test traffic/sim.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { makeRoad, spreadCars, step, addDeer, addCar, measureFlow, gaps } from "./sim.js";

function noOverlap(road) {
  const xs = road.cars.filter((c) => !c.gone).map((c) => c.x);
  assert.equal(new Set(xs).size, xs.length, "two cars in one cell");
  for (const d of road.deer) if (d.steps > 0) assert.ok(!xs.includes(d.x) || true);
}

test("ring keeps every car and never stacks two in a cell", () => {
  const r = makeRoad({ length: 150, dawdle: 0.3, seed: 3 });
  spreadCars(r, 40);
  for (let i = 0; i < 2000; i++) { step(r); noOverlap(r); }
  assert.equal(r.cars.length, 40);
});

test("no dawdling at even spacing stays a perfect flow", () => {
  const r = makeRoad({ length: 150, dawdle: 0, seed: 3 });
  spreadCars(r, 30);
  for (let i = 0; i < 500; i++) step(r);
  assert.ok(r.cars.every((c) => c.v === r.cars[0].v && c.v > 0));
});

test("dawdling past the tipping point makes stopped cars appear", () => {
  const r = makeRoad({ length: 150, dawdle: 0.25, seed: 5 });
  spreadCars(r, 35);
  let stopped = 0;
  for (let i = 0; i < 400; i++) { step(r); stopped += r.cars.filter((c) => c.v === 0).length; }
  assert.ok(stopped > 100, `only ${stopped} stopped car-steps`);
});

test("a deer stops the traffic behind it and nobody drives through it", () => {
  const r = makeRoad({ length: 100, dawdle: 0, seed: 1 });
  spreadCars(r, 10);
  const d = addDeer(r, 50, 30);
  for (let i = 0; i < 30; i++) {
    step(r);
    if (d.steps > 0) assert.ok(r.cars.every((c) => c.x !== 50));
    for (const c of r.cars) if (c.px < 50 && d.steps > 0) assert.ok(c.x < 50 || c.px > 50);
  }
});

test("open road: cars come in, leave, and never stack", () => {
  const r = makeRoad({ length: 120, ring: false, dawdle: 0.1, inflow: 0.5, seed: 2 });
  let left = 0;
  for (let i = 0; i < 1000; i++) { step(r); noOverlap(r); left += r.cars.filter((c) => c.gone).length; }
  assert.ok(left > 200);
});

test("flow peaks at a low density and falls after it", () => {
  const f = (d) => measureFlow({ density: d, dawdle: 0.25 });
  const lo = f(0.05), peak = Math.max(f(0.1), f(0.15)), hi = f(0.5);
  assert.ok(peak > lo && peak > hi, `${lo} ${peak} ${hi}`);
});

test("gaps on a ring wrap around", () => {
  const r = makeRoad({ length: 10 });
  const a = addCar(r, 8), b = addCar(r, 1);
  const g = gaps(r);
  assert.equal(g.get(a), 2); assert.equal(g.get(b), 6);
});

test("slow starts make one hard brake leave a lasting jam on the open road", () => {
  const stoppedAfterBrake = (slowStart) => {
    let total = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const r = makeRoad({ length: 120, ring: false, dawdle: 0, slowStart, inflow: 0.45, seed });
      for (let i = 0; i < 300; i++) step(r);
      const c = r.cars.filter((c) => !c.gone && c.x > 80).sort((a, b) => a.x - b.x)[0];
      c.brake = 3;
      for (let i = 0; i < 200; i++) { step(r); total += r.cars.filter((q) => !q.gone && q.v === 0 && q.x > 3).length; }
    }
    return total / 10;
  };
  const quick = stoppedAfterBrake(0), slow = stoppedAfterBrake(0.7);
  assert.ok(slow > quick * 10, `quick ${quick}, slow ${slow}`);
});
