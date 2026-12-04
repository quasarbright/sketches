// Tests for the crossing. Run: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { makeCross, stepCross, carPoint, lightFor, CONTROLS } from "./cross.js";

const MPH = 0.44704;
const crossing = (control, perMin, seed) => makeCross({ control, inflow: perMin / 60, seed, v0: 30 * MPH, a: 1.3 * MPH, behavior: "mixed" });

test("crossing: no two cars ever overlap, under any control", () => {
  for (const control of CONTROLS) for (const seed of [1, 2]) {
    const r = crossing(control, 28, seed);
    for (let t = 0; t < 200; t += 0.025) {
      stepCross(r, 0.025);
      const P = r.cars.map((c) => [c, carPoint(c)]);
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        const [a, p] = P[i], [b, q] = P[j];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        assert.ok(d >= 2.6 || a.path[a.si] === b.path[b.si], `${control} seed ${seed} t ${t.toFixed(1)}: cars ${a.id} and ${b.id} ${d.toFixed(1)} m apart`);
      }
    }
  }
});

test("crossing: light traffic gets through every kind of crossing without backing up", () => {
  for (const control of CONTROLS) {
    const r = crossing(control, 12, 3);
    for (let t = 0; t < 300; t += 0.025) stepCross(r, 0.025);
    const perMin = r.out.filter((x) => x > 180).length / 2;
    assert.ok(perMin > 9 && r.waiting.every((w) => w <= 1), `${control}: ${perMin}/min through, waiting ${r.waiting}`);
  }
});

test("crossing: nobody starts across on a red light", () => {
  for (const seed of [1, 2, 3]) {
    const r = crossing("light", 25, seed);
    const go = new Set();
    for (let t = 0; t < 250; t += 0.025) {
      stepCross(r, 0.025);
      for (const c of r.cars) if (c.go && !go.has(c)) {
        go.add(c);
        assert.notEqual(lightFor(r, c.from), "red", `seed ${seed} t ${t.toFixed(1)}: car ${c.id} went on red`);
      }
    }
  }
});

test("crossing: at an all-way stop, every car stops at the line before going", () => {
  const r = crossing("stop", 20, 4);
  let n = 0;
  for (let t = 0; t < 250; t += 0.025) {
    stepCross(r, 0.025);
    for (const c of r.cars) if (c.si === 1 && !c.checked) { c.checked = true; n++; assert.ok(c.stoppedAt != null, `car ${c.id} rolled through`); }
  }
  assert.ok(n > 40, `only ${n} cars went through`);
});

test("crossing: at yield signs the main road keeps moving and the side road waits for gaps", () => {
  const r = crossing("yield", 20, 5);
  let mainStops = 0, mainCars = 0, sideStops = 0, sideCars = 0;
  for (let t = 0; t < 300; t += 0.025) {
    stepCross(r, 0.025);
    for (const c of r.cars) {
      if (c.si !== 0 || c.counted || c.path[0].len - c.off > 2) continue;
      c.counted = true;
      if (c.from % 2 === 0) { mainCars++; if (c.v < 1) mainStops++; } else { sideCars++; if (c.v < 1) sideStops++; }
    }
  }
  assert.ok(mainStops / mainCars < 0.35 && sideStops / sideCars > mainStops / mainCars + 0.1, `stopped at the line: main ${mainStops}/${mainCars}, side ${sideStops}/${sideCars}`);
});

test("crossing: on a roundabout, cars already going around don't stop for cars coming in", () => {
  const r = crossing("roundabout", 20, 6);
  let ring = 0, stopped = 0;
  for (let t = 0; t < 250; t += 0.025) {
    stepCross(r, 0.025);
    if (t < 60) continue;
    for (const c of r.cars) if (c.path[c.si].ring) { ring++; if (c.v < 0.5) stopped++; }
  }
  // (now and then one stops briefly behind a car slowing to leave; never for long)
  assert.ok(stopped / ring < 0.05, `${stopped} of ${ring} ring samples stopped`);
});
