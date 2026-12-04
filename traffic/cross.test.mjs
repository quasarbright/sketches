// Tests for the crossing. Run: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { blocks, setClosed, boxBlockers, carPoint as boxCarPoint, segAt as boxSegAt, makeCross, stepCross, carPoint, carAhead, lightFor, onAsphalt, CONTROLS } from "./cross.js";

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
        assert.notEqual(lightFor({ time: c.goAt }, c.from), "red", `seed ${seed} t ${t.toFixed(1)}: car ${c.id} went on red`);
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
  const r = crossing("yield", 32, 5);
  let mainStops = 0, mainCars = 0, sideStops = 0, sideCars = 0;
  for (let t = 0; t < 300; t += 0.025) {
    stepCross(r, 0.025);
    for (const c of r.cars) {
      // the slowest each car goes in the last few meters before the line, counted once it's across
      if (c.si === 0 && c.path[0].len - c.off < 6) c.slowest = Math.min(c.slowest ?? Infinity, c.v);
      if (c.si === 0 || c.counted || c.slowest == null) continue;
      c.counted = true;
      const stopped = c.slowest < 1;
      if (c.from % 2 === 0) { mainCars++; if (stopped) mainStops++; } else { sideCars++; if (stopped) sideStops++; }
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

test("crossing: cars move smoothly, never backward, never faster than their speed, never snapping their heading", () => {
  const dt = 0.025;
  for (const control of CONTROLS) for (const seed of [1, 2]) for (const arm of [80, 105, 150]) {
    const r = makeCross({ control, arm, inflow: 24 / 60, seed, v0: 30 * MPH, a: 1.3 * MPH, behavior: "mixed" });
    const last = new Map();
    for (let t = 0; t < 150; t += dt) {
      const vBefore = new Map(r.cars.map((c) => [c, c.v]));
      stepCross(r, dt);
      for (const c of r.cars) {
        const q = carPoint(c), o = last.get(c);
        last.set(c, q);
        if (!o) continue;
        const where = `${control} arm ${arm} seed ${seed} t ${t.toFixed(2)} car ${c.id}`;
        const d = Math.hypot(q.x - o.x, q.y - o.y);
        const fwd = (q.x - o.x) * Math.cos(o.a) + (q.y - o.y) * Math.sin(o.a);
        assert.ok(fwd > -0.05, `${where} moved ${(-fwd).toFixed(2)} m backward`);
        assert.ok(d <= Math.max(c.v, vBefore.get(c)) * dt + 0.05, `${where} jumped ${d.toFixed(2)} m in one frame`);
        let da = Math.abs(q.a - o.a); if (da > Math.PI) da = 2 * Math.PI - da;
        // the tightest turn is a ~7 m radius; a car turns at most about 1/7 rad per meter it moves
        assert.ok(da <= 0.3 * d + 0.01, `${where} heading snapped ${da.toFixed(3)} rad over ${d.toFixed(2)} m`);
      }
    }
  }
});

test("crossing: every car's whole body stays on the street, curbs and roundabout included", () => {
  for (const control of CONTROLS) for (const seed of [1, 2]) {
    const r = crossing(control, 24, seed);
    for (let t = 0; t < 200; t += 0.1) {
      stepCross(r, 0.1);
      for (const c of r.cars) {
        const p = carPoint(c), ca = Math.cos(p.a), sa = Math.sin(p.a);
        for (const [l, w] of [[2.25, 0.9], [2.25, -0.9], [-2.25, 0.9], [-2.25, -0.9]]) {
          const x = p.x + l * ca - w * sa, y = p.y + l * sa + w * ca;
          if (Math.max(Math.abs(x), Math.abs(y)) > r.arm - 1) continue;   // coming on or going off the end
          assert.ok(onAsphalt(r, x, y), `${control} seed ${seed} t ${t.toFixed(1)}: car ${c.id} on ${c.path[c.si].id} has a corner off the street at (${x.toFixed(1)}, ${y.toFixed(1)})`);
        }
      }
    }
  }
});

test("crossing: nobody sits stopped with open road ahead of them", () => {
  for (const control of CONTROLS) for (const seed of [1, 2, 3]) {
    const r = crossing(control, 18, seed), since = new Map();
    for (let t = 0; t < 300; t += 0.025) {
      stepCross(r, 0.025);
      for (const c of r.cars) {
        const a = carAhead(c), line = c.si === 0 ? c.path[0].len - c.off : Infinity;
        if (!(c.v < 0.3 && (!a || a.gap > 8) && line > 8)) { since.delete(c); continue; }
        if (!since.has(c)) since.set(c, t);
        assert.ok(t - since.get(c) < 3, `${control} seed ${seed} t ${t.toFixed(1)}: car ${c.id} has sat stopped 3 s with ${a ? a.gap.toFixed(0) + " m" : "nothing"} ahead`);
      }
    }
  }
});

test("grid: nine crossings run by the same rules: no overlaps, no jumps, everyone on the street", () => {
  const dt = 0.05;
  for (const control of CONTROLS) {
    const r = makeCross({ control, rows: 3, cols: 3, block: 70, arm: 150, oneWay: true, inflow: 45 / 60, seed: 1, v0: 30 * MPH, a: 1.3 * MPH, behavior: "mixed" });
    const last = new Map();
    for (let t = 0; t < 200; t += dt) {
      const vBefore = new Map(r.cars.map((c) => [c, c.v]));
      stepCross(r, dt);
      const P = r.cars.map((c) => [c, carPoint(c)]);
      for (const [c, q] of P) {
        const o = last.get(c), where = `${control} t ${t.toFixed(1)} car ${c.id}`;
        last.set(c, q);
        if (o) {
          const d = Math.hypot(q.x - o.x, q.y - o.y), fwd = (q.x - o.x) * Math.cos(o.a) + (q.y - o.y) * Math.sin(o.a);
          assert.ok(fwd > -0.05 && d <= Math.max(c.v, vBefore.get(c)) * dt + 0.05, `${where} jumped`);
        }
        const ca = Math.cos(q.a), sa = Math.sin(q.a);
        for (const [l, w] of [[2.25, 0.9], [2.25, -0.9], [-2.25, 0.9], [-2.25, -0.9]]) {
          const x = q.x + l * ca - w * sa, y = q.y + l * sa + w * ca;
          if (Math.max(Math.abs(x), Math.abs(y)) > r.arm - 1) continue;
          assert.ok(onAsphalt(r, x, y), `${where} on ${c.path[c.si].id} is off the street`);
        }
      }
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        const [a, p] = P[i], [b, q] = P[j];
        assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 2.6 || a.path[a.si] === b.path[b.si], `${control} t ${t.toFixed(1)}: cars ${a.id} and ${b.id} overlap`);
      }
    }
    assert.ok(r.out.length > 30, `${control}: only ${r.out.length} cars made it through the grid`);
  }
});

test("grid: a jam clears once no more cars come, with every driver keeping the box clear, and with mixed drivers away from yield signs", () => {
  // (mixed drivers at yield signs can lock a loop of streets around a block for good: see the next test)
  const runs = [];
  for (const behavior of ["cautious", "perfect"]) for (const [rows, cols, controls] of [[4, 4, CONTROLS], [8, 8, ["light", "roundabout"]]]) for (const control of controls) runs.push([behavior, rows, cols, control]);
  for (const control of ["light", "stop", "roundabout"]) runs.push(["mixed", 4, 4, control]);
  for (const [behavior, rows, cols, control] of runs) {
    const r = makeCross({ control, rows, cols, block: 70, arm: 400, oneWay: true, inflow: 400 / 60, seed: 1, v0: 30 * MPH, a: 1.3 * MPH, behavior });
    for (let t = 0; t < 300; t += 0.05) stepCross(r, 0.05);
    const jam = r.cars.length;
    r.inflow = 0; r.waiting = r.waiting.map(() => 0);
    for (let t = 0; t < 900; t += 0.05) stepCross(r, 0.05);
    assert.ok(jam > 250 && r.cars.length <= jam * 0.05, `${behavior} ${control} ${rows}x${cols}: ${r.cars.length} of ${jam} cars still in the grid 15 minutes after the last one came`);
  }
});

test("grid: drivers who pull into a crossing they can't get out of lock it up", () => {
  // normal drivers go whenever there's space in front of them: with enough cars, some crossings
  // end up with cars stuck in the middle, and the grid stays locked even after cars stop coming
  const r = makeCross({ control: "yield", rows: 4, cols: 4, block: 70, arm: 400, oneWay: true, inflow: 120 / 60, seed: 1, v0: 30 * MPH, a: 1.3 * MPH, behavior: "normal" });
  for (let t = 0; t < 300; t += 0.05) stepCross(r, 0.05);
  r.inflow = 0; r.waiting = r.waiting.map(() => 0);
  for (let t = 0; t < 600; t += 0.05) stepCross(r, 0.05);
  const inBox = r.cars.filter((c) => c.path[c.si].box && c.v < 0.3).length;
  assert.ok(inBox >= 4 && r.cars.length > 100, `only ${inBox} cars stuck in a crossing, ${r.cars.length} left`);
});

test("grid: a car stopped at the far side of a crossing doesn't block a turn whose way it's already past", () => {
  // (Mike's screenshot: a car stuck at the end of the box, and the car at the next line wrongly
  // waiting for it although its own way doesn't come near it)
  const r = makeCross({ control: "light", rows: 4, cols: 4, block: 70, arm: 150, oneWay: true, inflow: 120 / 60, seed: 3, v0: 30 * MPH, a: 1.3 * MPH, behavior: "normal" });
  let checked = 0;
  for (let t = 0; t < 240; t += 0.05) {
    stepCross(r, 0.05);
    if (Math.round(t * 20) % 20) continue;
    for (const c of r.cars) {
      if (c.si !== c.lineSi || c.go || c.path[c.si].len - c.off > 2 || !c.path[c.si + 1]?.box) continue;
      const way = c.path[c.si + 1], pts = Array.from({ length: Math.ceil(way.len / 0.5) + 1 }, (_, i) => boxSegAt(way, Math.min(way.len, i * 0.5)));
      for (const o of boxBlockers(r, c)) {
        // (about to go in, still moving through, or not yet at our way: fair to wait for)
        if (o.si === o.lineSi || o.v > 0.3 || !(o.path[o.si].box && o.path[o.si].to !== way.to && o.off >= o.path[o.si].start.get(way))) continue;
        const p = boxCarPoint(o), near = Math.min(...pts.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
        checked++;
        assert.ok(near < 2.6 + 2.5, `t ${t.toFixed(0)}: car ${c.id} (${c.turn}) waits for car ${o.id} (${o.turn}, ${o.path[o.si].box ? "box off " + o.off.toFixed(1) + "/" + o.path[o.si].len.toFixed(1) : "past box, off " + o.off.toFixed(1)}, same exit ${o.path[o.si].box ? o.path[o.si].to === way.to : "?"}), ${near.toFixed(1)} m from its way`);
      }
    }
  }
  assert.ok(checked > 0, "no waits to check");
});

test("grid: nobody drives onto a closed street, except a car already pulling out onto it", () => {
  const r = makeCross({ control: "light", rows: 4, cols: 4, block: 70, arm: 150, oneWay: true, inflow: 3, seed: 1, v0: 30 * MPH, a: 1.3 * MPH, behavior: "mixed" });
  for (let t = 0; t < 60; t += 0.05) stepCross(r, 0.05);
  // close every other block in the middle of the grid (never a crossing's only way out)
  const shut = blocks(r).filter((s, i) => i % 3 === 1);
  for (const s of shut) setClosed(r, s, true);
  const on = new Set(shut.flatMap((s) => s.cars));
  const pulling = new Set(r.cars.filter((c) => shut.includes(c.path[c.legs[c.leg].outSi]) && (c.go || c.si > c.legs[c.leg].si)));
  for (let t = 0; t < 120; t += 0.05) {
    stepCross(r, 0.05);
    for (const s of shut) for (const c of s.cars) assert.ok(on.has(c) || pulling.has(c), `car ${c.id} drove onto closed ${s.id} at t ${r.time.toFixed(1)}`);
  }
  for (const s of shut) setClosed(r, s, false);
  for (let t = 0; t < 120; t += 0.05) stepCross(r, 0.05);
  assert.ok(shut.some((s) => s.cars.length), "reopened streets get traffic again");
});
