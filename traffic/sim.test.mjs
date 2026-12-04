// node --test traffic/sim.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { STYLES, makeRoad, spreadCars, step, addDeer, measureFlow, leaders, addCar, CAR_LEN, MIN_GAP } from "./sim.js";

const run = (road, secs, f) => { for (let t = 0; t < secs; t += 0.05) { step(road, 0.05); f?.(road); } };
function noOverlap(road) {
  for (const [, g] of leaders(road)) assert.ok(g.gap > -0.01, `overlap ${g.gap}`);
}

test("ring keeps every car, and no car ever drives into the one ahead", () => {
  const r = makeRoad({ length: 1000, seed: 3 });
  spreadCars(r, 45);
  run(r, 600, noOverlap);
  assert.equal(r.cars.length, 45);
});

test("speeds change smoothly: no car's speed jumps more than hard braking allows", () => {
  const r = makeRoad({ length: 1000, seed: 4 });
  spreadCars(r, 45);
  const prev = new Map(r.cars.map((c) => [c, c.v]));
  run(r, 300, (road) => {
    for (const c of road.cars) { assert.ok(Math.abs(c.v - prev.get(c)) <= 9 * 0.05 + 1e-9); prev.set(c, c.v); }
  });
});

test("light traffic flows freely; heavier traffic forms stop-and-go jams with no cause", () => {
  const stops = (n) => {
    const r = makeRoad({ length: 1000, seed: 5 });
    spreadCars(r, n);
    run(r, 400);
    let s = 0; run(r, 100, (road) => { s += road.cars.filter((c) => c.v < 1).length; });
    return s;
  };
  assert.equal(stops(15), 0);
  assert.ok(stops(45) > 500);
});

test("reaction time makes jams: instant drivers smooth out a busy ring, slow ones jam it", () => {
  const stopped = (reaction) => {
    const r = makeRoad({ length: 600, seed: 8, reaction });
    spreadCars(r, 18);
    let s = 0; run(r, 200, (road) => { s += road.cars.filter((c) => c.v < 1).length; });
    return s;
  };
  assert.equal(stopped(0), 0);
  assert.ok(stopped(1.5) > 200);
});

test("slow start: some stopped drivers take a moment to notice the way has cleared, then go", () => {
  const r = makeRoad({ length: 2000, ring: false, inflow: 0, noise: 0, slowStart: 1, seed: 2 });
  const lead = addCar(r, 100, 0), back = addCar(r, 100 - CAR_LEN - MIN_GAP, 0);
  lead.held = true;
  run(r, 3);
  lead.held = false;
  let saw = false, gone = null;
  run(r, 6, (road) => { if (back.asleep > 0) saw = true; if (gone == null && back.v > 0.5) gone = road.time; });
  assert.ok(saw, "never dozed");
  assert.ok(gone != null && gone - 3 < 4.5, `took ${gone}`);
});

test("a deer stops the cars behind it and nobody drives through it", () => {
  const r = makeRoad({ length: 1000, noise: 0, seed: 1 });
  spreadCars(r, 20);
  const d = addDeer(r, 500, 20);
  run(r, 20, (road) => {
    if (d.t <= 0) return;
    for (const c of road.cars) if (c.x < 500 + CAR_LEN && c.x > 400) assert.ok(c.x <= 500.01, `car at ${c.x}`);
  });
});

test("open road: cars come in, leave, and never overlap", () => {
  const r = makeRoad({ length: 1000, ring: false, inflow: 0.5, seed: 2 });
  let entered = 0;
  run(r, 400, (road) => { noOverlap(road); entered = Math.max(entered, road.cars.length); });
  assert.ok(entered > 10);
});

test("open road: no jams on their own, but one car braking to a stop in busy traffic leaves a jam that outlasts the brake", () => {
  let lasting = 0, tried = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const r = makeRoad({ length: 550, ring: false, inflow: 0.4, seed });
    run(r, 200);
    assert.ok(r.cars.every((q) => q.v > 3), "jammed before anyone braked");
    const c = r.cars.filter((c) => c.x > 330).sort((a, b) => a.x - b.x)[0];
    if (!c) continue;
    tried++;
    c.stopping = true;
    // the braking car is going again within about 10 s; look for a jam behind it after that
    let jam = false, t = 0;
    run(r, 40, (road) => { t += 0.05; if (t > 15 && road.cars.some((q) => q !== c && q.v < 3)) jam = true; });
    if (jam) lasting++;
  }
  assert.ok(lasting >= tried * 0.6, `${lasting} of ${tried}`);
});

test("flow rises with traffic, then falls once jams set in", () => {
  const f = (k) => measureFlow({ perKm: k });
  const lo = f(6), mid = f(15), hi = f(90);
  assert.ok(mid > lo && mid > hi, `${lo} ${mid} ${hi}`);
});

test("gaps on a ring wrap around", () => {
  const r = makeRoad({ length: 100 });
  const a = addCar(r, 90), b = addCar(r, 10);
  const g = leaders(r);
  assert.ok(Math.abs(g.get(a).gap - (10 - CAR_LEN + 10)) < 1e-9);
  assert.ok(Math.abs(g.get(b).gap - (90 - CAR_LEN - 10)) < 1e-9);
});

test("drivers who stay in the middle stop less in heavy traffic than normal drivers", () => {
  // (with cars that pull away briskly, normal drivers' jams are milder, so the gap is smaller)
  const stops = (behavior) => {
    let s = 0;
    for (const dens of [0.025, 0.03, 0.035]) for (let seed = 1; seed <= 4; seed++) {
      const r = makeRoad({ length: 560, seed, behavior });
      spreadCars(r, dens * 560);
      run(r, 100);
      run(r, 100, (road) => { s += road.cars.filter((c) => c.v < 1).length; });
    }
    return s;
  };
  const normal = stops("normal"), middle = stops("middle");
  assert.ok(middle < normal * 0.8, `${middle} vs ${normal}`);
});

test("mixed traffic has every kind of driver, and switching behavior changes everyone", async () => {
  const { setBehavior } = await import("./sim.js");
  const r = makeRoad({ length: 2000, seed: 3, behavior: "mixed" });
  spreadCars(r, 200);
  assert.deepEqual(new Set(r.cars.map((c) => c.style)), new Set(Object.keys(STYLES)));
  setBehavior(r, "aggressive");
  assert.ok(r.cars.every((c) => c.style === "aggressive"));
});

test("open road: more arrivals put more cars through, up to what the road can carry", () => {
  const through = (perMin) => {
    const r = makeRoad({ length: 400, ring: false, inflow: perMin / 60, seed: 4 });
    const out = new Set();
    run(r, 300, (road) => { if (road.time > 60) for (const c of road.cars) if (c.gone) out.add(c); });
    return (out.size / 240) * 60;
  };
  const a = through(6), b = through(12), c = through(24);
  assert.ok(a < b && b < c, `${a} ${b} ${c}`);
  assert.ok(c > 18, `only ${c} of 24 a minute got through`);
});

test("perfect drivers absorb a deer: no lasting jam, and nobody hits anything", () => {
  // the same ring, perfect vs normal drivers, a deer for 3 s; count stopped cars 40 s later
  const after = (behavior) => {
    let stopped = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const r = makeRoad({ length: 1000, seed, behavior });
      spreadCars(r, 25);
      run(r, 30);
      addDeer(r, r.cars[0].x + 40, 3);
      run(r, 40, noOverlap);
      stopped += r.cars.filter((c) => c.v < 3).length;
    }
    return stopped;
  };
  const perfect = after("perfect"), normal = after("normal");
  assert.equal(perfect, 0, `${perfect} perfect drivers still stopped`);
  assert.ok(normal > 0, "normal drivers should still be jammed (else the test proves nothing)");
});

test("open road: cars merge straight in, and a deer's queue drains at the default arrivals", () => {
  const r = makeRoad({ length: 600, ring: false, inflow: 12 / 60, seed: 2 });
  let most = 0;
  run(r, 120, (road) => { most = Math.max(most, road.waiting); });
  assert.equal(most, 0, "nobody should wait while traffic flows");
  addDeer(r, 150, 4);
  run(r, 240);
  assert.equal(r.waiting, 0, `${r.waiting} still waiting 4 minutes after the deer`);
});

test("lanes: drivers change lanes, always signal first, and never overlap", () => {
  const r = makeRoad({ length: 1600, lanes: 3, seed: 5, behavior: "mixed" });
  spreadCars(r, 100);
  const lane = new Map(r.cars.map((c) => [c, c.lane])), signaled = new Map();
  let changes = 0;
  run(r, 200, (road) => {
    noOverlap(road);
    for (const c of road.cars) {
      if (c.signal && c.shift >= 1) signaled.set(c, (signaled.get(c) || 0) + 0.05);
      if (lane.get(c) !== c.lane) {
        changes++;
        assert.equal(Math.abs(c.lane - lane.get(c)), 1, "one lane at a time");
        assert.ok((signaled.get(c) || 0) >= 0.25, `changed lanes after signaling ${signaled.get(c) || 0} s`);
        assert.ok(c.signal, "blinker stays on while moving over");
        signaled.set(c, 0); lane.set(c, c.lane);
      }
    }
  });
  assert.ok(changes > 20, `only ${changes} lane changes`);
});

test("lanes: aggressive drivers change lanes more than normal ones", () => {
  const count = (behavior) => {
    const r = makeRoad({ length: 1600, lanes: 2, seed: 3, behavior });
    spreadCars(r, 60);
    const lane = new Map(r.cars.map((c) => [c, c.lane]));
    let n = 0;
    run(r, 200, (road) => { for (const c of road.cars) if (lane.get(c) !== c.lane) { n++; lane.set(c, c.lane); } });
    return n;
  };
  const a = count("aggressive"), n = count("normal");
  assert.ok(a > n * 2, `aggressive ${a} vs normal ${n}`);
});

test("merges: nobody drives past the end of the lane that ends, and both kinds carry the traffic", () => {
  for (const zipper of [false, true]) {
    const r = makeRoad({ length: 900, ring: false, lanes: 2, drop: { at: 560, zipper }, inflow: 20 / 60, seed: 2 });
    const out = new Set();
    run(r, 300, (road) => {
      noOverlap(road);
      for (const c of road.cars) {
        assert.ok(!(c.lane === 1 && c.x > 560.01), `car in the ending lane at ${c.x}`);
        if (c.gone && road.time > 60) out.add(c);
      }
    });
    assert.ok(out.size / 240 * 60 > 17, `${zipper ? "zipper" : "early"}: only ${out.size / 4} a minute through`);
  }
});

test("merges look different: in a backup, zipper drivers use both lanes to the end, early mergers empty the ending lane", () => {
  const near = (zipper) => {
    let n = 0, k = 0;
    for (const seed of [1, 2, 3]) {
      const r = makeRoad({ length: 600, ring: false, lanes: 2, inflow: 30 / 60, seed, drop: { at: 372, zipper, early: 170 } });
      for (let t = 0; t < 200; t += 0.025) {
        step(r, 0.025);
        if (t > 80 && (k++ % 40) === 0) n += r.cars.filter((c) => c.lane === 1 && c.x > 372 - 100 && c.x < 372).length;
      }
    }
    return n;
  };
  const early = near(false), zipper = near(true);
  assert.ok(zipper > 3 * early + 10, `cars seen in the last 100 m of the ending lane: early ${early}, zipper ${zipper}`);
});

test("lanes: a driver with an empty road ahead never moves left, even pulling away from a stop with a queue behind", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const r = makeRoad({ length: 1200, ring: false, lanes: 2, inflow: 0, seed });
    // a queue stopped in the right lane, the left lane empty, nothing ahead of the front car
    const front = addCar(r, 400, 0, 0);
    for (let i = 1; i < 8; i++) addCar(r, 400 - i * (CAR_LEN + MIN_GAP), 0, 0);
    for (let t = 0; t < 20; t += 0.05) {
      step(r, 0.05);
      assert.ok(!front.signal && front.lane === 0, `seed ${seed}: the front car signaled or moved left at ${t.toFixed(1)} s with nobody ahead`);
      if (front.x > 1100) break;
    }
  }
});

test("merges: a driver who has to merge never stops before the end of their lane unless a car in their own lane is in the way", () => {
  for (const zipper of [false, true]) {
    let bad = 0, where = "";
    for (const seed of [1, 2, 3]) {
      const r = makeRoad({ length: 600, ring: false, lanes: 2, inflow: 30 / 60, seed, drop: { at: 372, zipper, early: 170 } });
      for (let t = 0; t < 200; t += 0.025) {
        step(r, 0.025);
        if (t < 40) continue;
        // (cars still crossing out of the lane are in the way too; a car just arriving at the
        // entrance of a backed-up road is the entrance's doing, not the merge's)
        const own = r.cars.filter((c) => !c.gone && (c.lane === 1 || (c.shift < 1 && c.fromLane === 1))).sort((a, b) => a.x - b.x);
        own.forEach((c, i) => {
          const next = own[i + 1], room = next ? next.x - CAR_LEN - c.x : Infinity;
          if (c.lane === 1 && c.shift >= 1 && c.v < 0.05 && c.x > 1 && 372 - c.x > 12 && room > 10) { bad++; where ||= `seed ${seed} t ${t.toFixed(1)}: stopped ${(372 - c.x).toFixed(0)} m before the end`; }
        });
      }
    }
    assert.equal(bad, 0, `${zipper ? "zipper" : "early"}: ${where}`);
  }
});
