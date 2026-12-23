import { test } from "node:test";
import assert from "node:assert/strict";
import { Design, Sim, EAST, SOUTH } from "./engine.js";
import { EXAMPLES } from "./examples.js";
import { Lawn, ballAt, R } from "./lawn.js";
import { marbleAt, flapWith, gone, FLAT } from "./motion.js";

const run = (d, n, each = () => {}) => { const s = new Sim(d); for (let i = 0; i < n; i++) { s.step(); each(s); } return s; };

test("a marble that leaves the machine keeps rolling the same way, slows down and stops", () => {
  const d = new Design();
  d.add("source", 0, 3, 0, { every: "once" }); d.add("track", 0, 1, 0, { dir: EAST });
  const s = run(d, 60), [b] = s.lawn.balls;
  assert.ok(b.x > 4 && Math.abs(b.z - 0.5) < 2.5, `${b.x}, ${b.z}`);
  assert.equal(b.y, 0); assert.ok(!s.lawn.moving); assert.ok(s.done);
});

test("one that drops straight down bounces and settles near where it landed", () => {
  const d = new Design(); d.add("source", 0, 5, 0, { every: "once" });
  const s = run(d, 40), [b] = s.lawn.balls;
  assert.ok(Math.hypot(b.x - 0.5, b.z - 0.5) < 1); assert.ok(s.done);
});

test("it bumps into parts and other marbles instead of going through them", () => {
  const d = new Design();
  d.add("source", 0, 3, 0, { every: 3 }); d.add("track", 0, 1, 0, { dir: EAST }); d.add("tally", 5, 0, 0); d.add("track", 5, 0, 1, { dir: SOUTH }); d.add("track", 5, 0, -1, { dir: SOUTH });
  let bumps = 0;
  run(d, 300, (s) => {
    bumps += s.lawn.clacks;
    for (const b of s.lawn.balls) for (const p of d.parts.values()) if (p.y === 0) {
      const dx = Math.max(p.x + 0.015 - b.x, 0, b.x - p.x - 0.985), dz = Math.max(p.z + 0.015 - b.z, 0, b.z - p.z - 0.985);
      assert.ok(Math.hypot(dx, dz) > R - 0.02);
    }
    assert.ok(s.lawn.balls.length < 48);
  });
  assert.ok(bumps > 10);
});

test("marbles go from the machine to the grass without a jump, in every example and under every part", () => {
  const designs = EXAMPLES.map((e) => e.make());
  for (const k of ["trigger", "tally", "label", "lever", "track", "ramp", "gate"]) { const d = new Design(); d.add("source", 0, 3, 0, { every: 5 }); d.add(k, 0, 0, 0); designs.push(d); }
  for (const d of designs) {
    let last = new Map();
    run(d, 150, (s) => {
      const all = [...s.marbles.map((m) => [m.id, (t) => marbleAt(s, m, t)]), ...s.lawn.balls.map((b) => [b.id, (t) => ballAt(b, t)])], now = new Map();
      for (const [id, at] of all) {
        if (last.has(id)) assert.ok(Math.hypot(...at(0).map((v, i) => v - last.get(id)[i])) < 1e-3);
        for (const t of [0, 0.3, 0.6, 1]) { const [x, y, z] = at(t); assert.ok(y >= R - 1e-6 || d.at(Math.floor(x), 0, Math.floor(z))?.kind === "drain", "above the grass"); }
        now.set(id, at(1));
      }
      last = now;
    });
  }
});

test("a lever's flap comes up before the marble moves, and always touches it while it shoves", () => {
  const d = new Design();
  d.add("source", 0, 3, 0, { every: "once" }); d.add("lever", 0, 1, 0, { dir: EAST });
  const s = new Sim(d);
  while (s.marbles[0]?.seg.from[1] !== 1 || s.marbles[0].seg.to[0] !== 1) s.step();
  const m = s.marbles[0]; let was = 0, shoved = 0;
  for (let t = 0; t <= 1; t += 0.01) {
    const at = marbleAt(s, m, t), x = gone(m, at), a = flapWith(x, t);
    assert.ok(a >= was - 1e-9, "it only swings one way"); was = a;
    if (x > 0) assert.ok(a > 0.25, "it's up before the marble goes");
    // the marble's middle, seen from the hinge, stays a radius in front of the flap
    const ahead = x * Math.sin(a) + R * Math.cos(a);
    if (x > 0.05 && x < 0.65) { assert.ok(Math.abs(ahead - R) < 0.02, `${t} ${ahead}`); shoved++; }
  }
  assert.ok(shoved > 15); assert.ok(Math.abs(was - (Math.PI - FLAT)) < 0.01);
});

// marbles put straight on the floor: [x, z, vx, vz]
const table = (...list) => {
  const l = new Lawn(), d = new Design();
  l.balls = list.map(([x, z, vx, vz], i) => ({ id: i + 1, x, z, y: 0, vx, vz, vy: 0, go: null, home: null, still: 0, fade: 0, path: [] }));
  return (beats) => { for (let i = 0; i < beats; i++) l.step(d); return l.balls; };
};
const near = (v, w, by = 0.1) => assert.ok(Math.abs(v - w) < by, `${v.toFixed(3)} should be about ${w}`);

test("on the floor, a marble that hits a resting one stops and the other rolls off, down a whole row", () => {
  const [a, b] = table([0, 0, 1, 0], [2, 0, 0, 0])(3);
  near(a.vx, 0); assert.ok(b.vx > 0.6 && b.x > 2.4);
  const row = table([0, 0, 1, 0], [2, 0, 0, 0], [2.44, 0, 0, 0], [2.88, 0, 0, 0], [3.32, 0, 0, 0])(4);
  for (const m of row.slice(0, 4)) near(m.vx, 0, 0.12);
  assert.ok(row[4].vx > 0.45, `the last one goes: ${row.map((m) => m.vx.toFixed(2))}`);
});
test("on the floor, two that meet head on bounce apart", () => {
  const [a, b] = table([0, 0, 0.9, 0], [3, 0, -0.9, 0])(3);
  assert.ok(a.vx < -0.5 && b.vx > 0.5); near(a.vz, 0, 0.01); near(a.vx, -b.vx, 0.01);
});
test("on the floor, two that meet at 90 degrees leave by the other two sides", () => {
  // one from the west and one from the north, reaching the middle together
  const [a, b] = table([-1.5, 0, 0.9, 0], [0, -1.5, 0, 0.9])(3);
  near(a.vx, 0, 0.12); near(b.vz, 0, 0.12);
  assert.ok(a.vz > 0.5 && b.vx > 0.5, `south and east: ${[a.vx, a.vz, b.vx, b.vz].map((v) => v.toFixed(2))}`);
});
