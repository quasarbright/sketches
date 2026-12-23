// node --test marble-computer/
import test from "node:test";
import assert from "node:assert/strict";
import { Design, Sim, EAST, SOUTH, WEST, NORTH } from "./engine.js";
import { counter, adder, multiplier, EXAMPLES } from "./examples.js";

const kind = (d, k) => [...d.parts.values()].filter((p) => p.kind === k);
const number = (sim, levers) => levers.reduce((n, l, i) => n + (sim.bit(l) << i), 0);
const finish = (sim, max = 5000) => { while (!sim.done && sim.beat < max) sim.step(); assert.ok(sim.done, "never finished"); };
const run = (sim, n) => { for (let i = 0; i < n; i++) sim.step(); };
const snap = (s) => JSON.stringify([s.beat, s.marbles, [...s.flipped].sort(), [...s.counts], s.lawn.balls.map((b) => [b.id, b.x, b.y, b.z])]);
const once = { every: "once" };

test("a lever sends marbles to alternate sides", () => {
  const d = new Design();
  d.add("source", 0, 6, 0, { every: 3 });
  d.add("lever", 0, 4, 0, { dir: WEST });
  const l = d.add("tally", -1, 1, 0), r = d.add("tally", 1, 1, 0), s = new Sim(d);
  run(s, 300);
  const diff = s.counts.get(l.id) - s.counts.get(r.id);
  assert.ok(s.counts.get(l.id) > 40 && diff >= 0 && diff <= 1);
});

test("a gate stays put until its cord is pulled, however it's tied to the trigger", () => {
  const d = new Design();
  const g = d.add("gate", 0, 7, 0, { dir: WEST }), lev = d.add("lever", 9, 3, 0, { dir: EAST }), t = d.add("trigger", 5, 2, 0);
  d.toggleCord(g.id, lev.id); d.toggleCord(lev.id, t.id);
  d.add("source", 0, 9, 0, { every: 2 });
  d.add("source", 5, 9, 0, once);
  const s = new Sim(d);
  run(s, 3);
  assert.equal(s.lean(g), WEST);
  run(s, 1);
  assert.equal(s.lean(g), EAST); assert.equal(s.lean(lev), WEST);
});

test("track turns corners, ramps carry marbles down a level, and a ramp's side is solid", () => {
  const d = new Design();
  d.add("source", 0, 5, 0, once);
  d.add("track", 0, 4, 0, { dir: EAST });
  d.add("track", 1, 4, 0, { dir: SOUTH });
  d.add("ramp", 1, 3, 1, { dir: SOUTH });
  d.add("ramp", 1, 2, 2, { dir: SOUTH });
  const t = d.add("tally", 1, 2, 3), s = new Sim(d);
  run(s, 1 + 5 + 1);
  assert.equal(s.counts.get(t.id), 1, "a cell a beat, slopes included");

  const e = new Design();
  e.add("source", 0, 1, 0, once);
  e.add("track", 0, 0, 0, { dir: EAST });
  e.add("ramp", 1, 0, 0, { dir: EAST });
  const u = new Sim(e);
  run(u, 20);
  assert.equal(u.marbles[0].x, 0);
});

test("a full ring of marbles keeps turning, and marbles head on don't pass through each other", () => {
  const d = new Design(), ring = [[0, 0, EAST], [1, 0, SOUTH], [1, 1, WEST], [0, 1, NORTH]];
  for (const [x, z, dir] of ring) { d.add("track", x, 0, z, { dir }); d.add("source", x, 1, z, once); }
  const s = new Sim(d);
  run(s, 2);
  const x = s.marbles.map((m) => m.x);
  run(s, 1);
  assert.notDeepEqual(s.marbles.map((m) => m.x), x);
  run(s, 3);
  assert.deepEqual(s.marbles.map((m) => m.x), x);

  const e = new Design();
  e.add("track", 0, 0, 0, { dir: EAST }); e.add("track", 1, 0, 0, { dir: WEST });
  e.add("source", 0, 1, 0, once); e.add("source", 1, 1, 0, once);
  const u = new Sim(e);
  run(u, 10);
  assert.deepEqual(u.marbles.map((m) => m.x), [0, 1]);
});

test("marbles never crowd a cell, none go missing, and a copy does exactly the same, in crowded random machines", () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const kinds = ["track", "track", "ramp", "lever", "gate", "trigger", "pad", "source", "tally"];
  for (let round = 0; round < 80; round++) {
    const d = new Design();
    for (let i = 0; i < 90; i++) {
      const y = rnd(6), k = kinds[rnd(kinds.length)];
      d.add(k, rnd(6), y, rnd(6), k === "source" ? { every: 1 + rnd(4) } : k === "pad" ? { tx: rnd(7) - 3, ty: 1 + rnd(5), tz: rnd(5) - 2 } : k === "tally" || k === "trigger" ? {} : { dir: rnd(4) });
    }
    const ids = [...d.parts.keys()];
    for (let i = 0; i < 8; i++) d.toggleCord(ids[rnd(ids.length)], ids[rnd(ids.length)]);
    const s = new Sim(d), twin = new Sim(Design.from(JSON.parse(JSON.stringify(d))));
    let alive = 0;
    for (let i = 0; i < 200; i++) {
      const before = new Set(s.lawn.balls.map((b) => b.id)), born = s.nextId;
      s.step(); twin.step();
      alive += s.nextId - born - s.lawn.balls.filter((b) => !before.has(b.id)).length;
      assert.equal(s.marbles.length, alive);
      const cells = s.marbles.filter((m) => !m.fly).map((m) => [m.x, m.y, m.z].join());
      for (const c of new Set(cells)) {
        const n = cells.filter((x) => x === c).length, k = d.at(...c.split(",").map(Number))?.kind;
        assert.ok(n <= ({ track: 2, ramp: 3 }[k] ?? 1), `${n} in a ${k}`);
      }
      for (const m of s.marbles) if (m.seg.kind === "roll") {
        const [dx, dy, dz] = m.seg.to.map((v, i) => v - m.seg.from[i]);
        assert.ok(Math.abs(dx) + Math.abs(dz) <= 1 && dy <= 0 && dy >= -1);
      }
      assert.equal(snap(s), snap(twin));
    }
  }
});

test("the counter counts, and wraps with its tally", () => {
  const d = counter(), s = new Sim(d), levers = kind(d, "lever"), tally = kind(d, "tally")[0], seen = [];
  for (let i = 0; i < 2500; i++) {
    s.step();
    if (s.marbles[0].fly && !s.pulled.size) {
      assert.equal(number(s, levers), s.counts.get(tally.id));
      if (seen.at(-1) !== number(s, levers)) seen.push(number(s, levers));
    }
  }
  assert.ok(seen.length > 70);
  seen.forEach((n, i) => assert.equal(n, (i + 1) % 32));
});

test("the adder adds every pair of numbers", () => {
  for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) {
    const d = adder(a, b), s = new Sim(d);
    finish(s);
    assert.equal(number(s, kind(d, "lever")), a + b, `${a}+${b}`);
  }
});

test("the multiplier multiplies every pair, then stops", () => {
  for (let a = 0; a < 4; a++) for (let b = 0; b < 8; b++) {
    const d = multiplier(a, b), s = new Sim(d);
    finish(s);
    assert.equal(number(s, kind(d, "lever").slice(0, 5)), a * b, `${a}*${b}`);
  }
});

test("a gate and a trigger can set a bit to 0 whatever it was", () => {
  for (const start of [NORTH, SOUTH]) {
    const d = new Design();
    d.add("source", 0, 4, 0, once);
    const x = d.add("gate", 0, 3, 0, { dir: start }), t = d.add("trigger", 0, 1, -1);
    d.toggleCord(x.id, t.id);
    const s = new Sim(d);
    finish(s);
    assert.equal(s.bit(x), 0);
  }
});

test("designs survive a round trip, and junk is skipped", () => {
  for (const e of EXAMPLES) {
    const d = e.make();
    assert.deepEqual(Design.from(JSON.parse(JSON.stringify(d))).toJSON(), JSON.parse(JSON.stringify(d)));
  }
  for (const junk of [null, {}, { p: 3 }, { p: [1, [1], [1, "zz", 0, 0, 0], [1, "constructor", 0, 0, 0], [2, "p", 0, 0, 0, 0, 0, 0], [3, "r", 1e99, 0, 0], [4, "k", 0, -1, 0]], c: [[1, 2], 5] }]) {
    assert.equal(Design.from(junk).parts.size, 0);
  }
});

test("a gate read from above stays put; rolled through from its low side it tips, and its high side is shut", () => {
  const make = (dir) => {
    const d = new Design();
    d.add("source", -1, 1, 0, once); d.add("track", -1, 0, 0, { dir: EAST });
    const g = d.add("gate", 0, 0, 0, { dir }), far = d.add("lever", 9, 0, 9);
    d.add("track", 1, 0, 0, { dir: EAST }); d.toggleCord(g.id, far.id);
    return { d, g, far, s: new Sim(d) };
  };
  const low = make(WEST); run(low.s, 5);
  assert.equal(low.s.lean(low.g), EAST); assert.ok(low.s.flipped.has(low.far.id), "its cord goes with it");
  assert.ok(low.s.marbles.length === 0 || low.s.marbles[0].x > 0);
  const high = make(EAST); run(high.s, 20);
  assert.equal(high.s.lean(high.g), EAST); assert.equal(high.s.marbles[0].x, -1);

  const d = new Design(); d.add("source", 0, 3, 0, { every: 4 });
  const g = d.add("gate", 0, 1, 0, { dir: NORTH }), t = d.add("tally", 0, 0, -1), s = new Sim(d);
  run(s, 60);
  assert.equal(s.lean(g), NORTH); assert.ok(s.counts.get(t.id) > 10);
});
