// node --test marble-computer/
import test from "node:test";
import assert from "node:assert/strict";
import { Design, Sim, KINDS, DIRS, BLOCK, EAST, SOUTH, WEST, NORTH } from "./engine.js";
import { readFileSync } from "node:fs";
import { counter, adder, gym, GYM, EXAMPLES } from "./examples.js";

import { GATES, gate, adds } from "./gates.js";
// machines saved before cords, lamps, switches and plates went away. They have to keep working.
const OLD = JSON.parse(readFileSync(new URL("./old-machines.json", import.meta.url))), old = (name) => Design.from(OLD[name]);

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
  run(s, 4);
  assert.equal(s.lean(g), WEST, "a cord takes a beat");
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
  const kinds = ["track", "track", "ramp", "lever", "gate", "trigger", "pad", "source", "tally", "plate", "stopper", "wall", "bumper", "lamp", "switch", "lift", "lift", "lift", "note", "note"];
  for (let round = 0; round < 80; round++) {
    let d = new Design();
    for (let i = 0; i < 125; i++) {
      const y = rnd(6), k = kinds[rnd(kinds.length)];
      d.add(k, rnd(6), y, rnd(6), k === "source" ? { every: 1 + rnd(4) } : k === "pad" ? { tx: rnd(7) - 3, ty: 1 + rnd(5), tz: rnd(5) - 2 } : KINDS[k].turns ? { dir: rnd(4) } : {});
    }
    d = Design.from(JSON.parse(JSON.stringify(d)));
    const ids = [...d.parts.keys()];
    for (let i = 0; i < 8; i++) d.toggleCord(ids[rnd(ids.length)], ids[rnd(ids.length)]);
    const s = new Sim(d), twin = new Sim(Design.from(JSON.parse(JSON.stringify(d))));
    let alive = 0;
    for (let i = 0; i < 200; i++) {
      const before = new Set(s.lawn.balls.map((b) => b.id)), born = s.nextId;
      if (i % 9 === 0) for (const p of kind(d, "switch")) { s.press(p.id); twin.press(p.id); }
      s.step(); twin.step();
      alive += s.nextId - born - s.lawn.balls.filter((b) => !before.has(b.id)).length;
      assert.equal(s.marbles.length, alive);
      const cells = s.marbles.filter((m) => !m.fly).map((m) => [m.x, m.y, m.z].join());
      for (const c of new Set(cells)) {
        const n = cells.filter((x) => x === c).length, k = d.at(...c.split(",").map(Number))?.kind;
        assert.ok(n <= ({ track: 2, plate: 2, stopper: 2, note: 2, ramp: 3 }[k] ?? 1), `${n} in a ${k}`);
        assert.ok(k === "source" || !BLOCK.has(k), `inside a ${k}`);
      }
      const walled = (c) => { const p = d.at(...c); return ["track", "plate", "stopper", "lever", "gate"].includes(p?.kind) && p; };
      for (const m of s.marbles) if (m.seg.kind === "roll") {
        // it goes out of a side that's open, and in at one
        const way = DIRS.findIndex(([x, z]) => x === m.seg.to[0] - m.seg.from[0] && z === m.seg.to[2] - m.seg.from[2]), out = walled(m.seg.from), into = walled(m.seg.to);
        if (out) assert.ok(d.sides(out)[way], `out through the wall of a ${out.kind}`);
        if (into && m.seg.to[1] === m.seg.from[1]) assert.ok(d.sides(into)[(way + 2) % 4], `in through the wall of a ${into.kind}`);
        const [dx, dy, dz] = m.seg.to.map((v, i) => v - m.seg.from[i]);
        assert.ok(Math.abs(dx) + Math.abs(dz) <= 1 && dy >= -1 && (dy <= 0 || (dy === 1 && !dx && !dz)));
      }
      assert.equal(snap(s), snap(twin));
    }
  }
});

const shown = (sim, d) => kind(d, "lamp").reduce((n, l, i) => n + (sim.lit(l) << i), 0);
test("an old counter still counts on its lamps, and wraps", () => {
  const d = old("counter"), s = new Sim(d), levers = kind(d, "lever"), seen = [];
  for (let i = 0; i < 2500; i++) {
    s.step();
    if (s.marbles[0].fly && !s.pulls.length) {
      assert.equal(number(s, levers), shown(s, d));
      if (seen.at(-1) !== shown(s, d)) seen.push(shown(s, d));
    }
  }
  assert.ok(seen.length > 70);
  seen.forEach((n, i) => assert.equal(n, (i + 1) % 32));
});

test("an old adder still adds every pair of numbers set with its switches, over and over, however fast you press go", () => {
  const d = old("adder"), s = new Sim(d), sw = kind(d, "switch"), go = sw[6];
  let a = 0, b = 0;
  finish(s); assert.equal(shown(s, d), 0);
  const order = Array.from({ length: 64 }, (_, i) => (i * 37) % 64);
  for (const n of order) {
    const [x, y] = [n & 7, n >> 3];
    for (let i = 0; i < 3; i++) { if (((a ^ x) >> i) & 1) s.press(sw[i].id); if (((b ^ y) >> i) & 1) s.press(sw[3 + i].id); }
    [a, b] = [x, y];
    s.press(go.id);
    // pressing go again while it works changes nothing
    if (n % 3 === 0) { run(s, 6); s.press(go.id); run(s, 9); s.press(go.id); }
    finish(s, s.beat + 400);
    assert.equal(shown(s, d), a + b, `${a}+${b}`);
  }
  const e = old("adder53"), u = new Sim(e); finish(u); assert.equal(shown(u, e), 8, "set up from the start");
});

test("a note rings when a marble lands on it, rolls over it, or its cord is pulled, and notes on one cord ring together", () => {
  const d = new Design(), n = d.add("note", 0, 0, 0, { dir: EAST, pitch: 4 }), m = d.add("note", 1, 0, 0, { dir: EAST, pitch: 7 }), far = [0, 4, 7].map((pitch, i) => d.add("note", i, 0, 5, { pitch })), p = d.add("plate", 2, 0, 0, { dir: EAST });
  d.add("source", 0, 3, 0, once); d.toggleCord(p.id, far[0].id); d.toggleCord(far[0].id, far[1].id); d.toggleCord(far[1].id, far[2].id);
  const s = new Sim(Design.from(JSON.parse(JSON.stringify(d)))), beats = [];
  assert.equal(s.design.parts.get(m.id).pitch, 7);
  for (let i = 0; i < 25; i++) { s.step(); const now = s.rings.filter((r) => !r.age); if (now.length) beats.push(now.map((r) => r.id)); assert.ok(now.every((r) => r.at >= 0 && r.at <= 1)); }
  assert.deepEqual(beats, [[n.id], [m.id], far.map((f) => f.id)]);
});

test("a drain takes marbles that roll in and marbles that fall in", () => {
  const d = new Design();
  d.add("source", 0, 3, 0, once); d.add("track", 0, 0, 0, { dir: EAST }); d.add("drain", 1, 0, 0);
  d.add("source", 1, 4, 0, once);
  const s = new Sim(d);
  finish(s);
  assert.equal(s.marbles.length + s.lawn.balls.length, 0);
});

test("an old multiplier still multiplies, then stops", () => {
  const d = old("multiplier35"), s = new Sim(d);
  finish(s); assert.equal(shown(s, d), 15); assert.equal(s.lawn.balls.length, 0, "no marble on the floor");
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

test("a stopper lets one marble through per pull, and doesn't remember pulls while it's empty", () => {
  const d = new Design();
  d.add("source", 0, 2, 0, { every: 3 });
  for (let x = 0; x < 3; x++) d.add("track", x, 0, 0, { dir: EAST });
  const h = d.add("stopper", 3, 0, 0, { dir: EAST }), sw = d.add("switch", 3, 0, 3), n = d.add("plate", 4, 0, 0, { dir: EAST }), l = d.add("lamp", 6, 0, 3);
  d.toggleCord(h.id, sw.id); d.toggleCord(n.id, l.id);
  const s = new Sim(d);
  let through = 0;
  const go = (beats) => { for (let i = 0; i < beats; i++) { s.step(); through += s.marbles.filter((m) => m.seg.kind === "roll" && m.seg.from[0] === 3).length; } };
  s.press(sw.id); go(3); assert.equal(through, 0);
  go(40); assert.equal(through, 0, "the early pull is forgotten");
  for (let i = 1; i <= 4; i++) { s.press(sw.id); go(8); assert.equal(through, i); }
  s.press(sw.id); go(1); assert.equal(through, 4, "the cord takes a beat"); go(5); assert.equal(through, 5);
});

test("walls stop a marble on a track, and pushers send it back", () => {
  const line = (end, first = "wall") => {
    const d = new Design();
    d.add(first, 0, 0, 0);
    for (let x = 1; x < 6; x++) d.add("track", x, 0, 0, { dir: EAST });
    d.add(end, 6, 0, 0); d.add("source", 3, 2, 0, once);
    return new Sim(d);
  };
  const w = line("wall"); run(w, 30); assert.equal(w.marbles[0].x, 5); assert.ok(w.done);
  const b = line("bumper"), xs = [];
  for (let i = 0; i < 40; i++) { b.step(); xs.push(b.marbles[0]?.x); }
  // back one cell, and then the track brings it forward again
  assert.ok(xs.join("").includes("55455455"), xs.join()); assert.ok(!xs.includes(2));
  // on one piece of track there's nowhere to go back to
  const d = new Design(); d.add("track", 0, 0, 0, { dir: EAST }); d.add("bumper", 1, 0, 0); d.add("source", 0, 2, 0, once);
  const s = new Sim(d); let hits = 0;
  for (let i = 0; i < 20; i++) { s.step(); hits += s.shoves.filter((q) => !q.age).length; if (i > 3) assert.equal(s.marbles[0].x, 0); }
  assert.ok(hits > 10);
});

test("nothing gets into a source: marbles land on its lid and stop at its side", () => {
  const d = new Design();
  d.add("source", 0, 2, 0, { every: "cord" }); d.add("source", 0, 6, 0, once); d.add("track", -1, 2, 0, { dir: EAST }); d.add("source", -1, 4, 0, once);
  const s = new Sim(d); run(s, 20);
  assert.deepEqual(s.marbles.map((m) => [m.x, m.y]).sort(), [[-1, 2], [0, 3]]);
  // an old machine that threw marbles into one still works
  const old = new Design(); old.add("source", 3, 5, 0, { every: "cord" }); old.add("track", 3, 2, 0); const p = old.add("pad", 0, 0, 0, { tx: 3, ty: 5, tz: 0 });
  assert.equal(Design.from(old.toJSON()).parts.get(p.id).ty, 2);
});

test("only the panel a marble touches comes out, and two sides can be hit in the same beat", () => {
  const d = new Design(), hub = d.add("bumper", 0, 0, 0);
  for (const [x, z, dir] of [[2, 0, WEST], [1, 0, WEST], [0, 2, NORTH], [0, 1, NORTH]]) d.add("track", x, 0, z, { dir });
  d.add("source", 2, 1, 0, once); d.add("source", 0, 1, 2, once);
  const s = new Sim(d), hits = [];
  for (let i = 0; i < 12; i++) { s.step(); hits.push(s.shoves.filter((q) => !q.age && q.id === hub.id).map((q) => q.side).sort().join("")); }
  assert.deepEqual([...new Set(hits)].sort(), ["", "01"]);
});

test("on the floor the panel comes out on the side that was hit, and the machine isn't over until it's back in", () => {
  const d = new Design(), p = d.add("bumper", 0, 0, 0), s = new Sim(d), l = s.lawn;
  l.balls.push({ id: 1, x: -0.9, z: 0.5, y: 0, vx: 0.8, vz: 0, vy: 0, go: null, home: null, still: 0, fade: 0, path: [] });
  s.step(); s.step();
  assert.deepEqual(s.shoves.map((q) => [q.id, q.side]), [[p.id, 2]]);
  assert.ok(l.balls[0].vx < -0.5);
  l.balls = []; assert.ok(!s.done);
  run(s, 3); assert.equal(s.shoves.length, 0); assert.ok(s.done);
});

test("a marble that lands on a wall rests on top of it, and one can't be thrown inside", () => {
  const d = new Design();
  d.add("wall", 0, 0, 0); d.add("source", 0, 4, 0, once);
  const s = new Sim(d); run(s, 20);
  assert.deepEqual([s.marbles[0].x, s.marbles[0].y], [0, 1]);
});

test("a switch pulls its cord a beat after it's clicked, and lamps start the way they're set", () => {
  const d = new Design(), sw = d.add("switch", 0, 0, 0), a = d.add("lamp", 5, 0, 0, { on: true }), b = d.add("lamp", 40, 0, 0);
  d.toggleCord(sw.id, a.id); d.toggleCord(a.id, b.id);
  const s = new Sim(Design.from(JSON.parse(JSON.stringify(d)))), now = () => [a, b].map((l) => s.lit(s.design.parts.get(l.id)));
  run(s, 3); assert.ok(s.done); assert.deepEqual(now(), [true, false]);
  s.press(sw.id); assert.ok(!s.done);
  s.step(); assert.deepEqual(now(), [true, false]);
  s.step(); assert.deepEqual(now(), [false, true], "near or far, both at once");
  run(s, 2); assert.ok(s.done);
});

test("an old counter with a lift still counts right", () => {
  const d = old("liftCounter"), s = new Sim(d), seen = [];
  for (let i = 0; i < 2500; i++) { s.step(); if (!s.pulls.length && !s.acted.size && s.marbles[0]?.y === 3 && seen.at(-1) !== shown(s, d)) seen.push(shown(s, d)); }
  assert.ok(seen.length > 70); seen.forEach((n, i) => assert.equal(n, i % 32));
});

test("you get on a lift at the bottom, and it stops as one when the top can't get off", () => {
  const d = new Design();
  d.add("source", -2, 2, 0, { every: 2 }); d.add("track", -2, 0, 0, { dir: EAST }); d.add("track", -1, 0, 0, { dir: EAST });
  for (let y = 0; y < 4; y++) d.add("lift", 0, y, 0, { dir: EAST });
  d.add("track", 1, 3, 0, { dir: EAST }); const h = d.add("stopper", 2, 3, 0, { dir: EAST }), sw = d.add("switch", 5, 0, 5);
  d.toggleCord(h.id, sw.id);
  const s = new Sim(d); run(s, 60);
  const up = () => s.marbles.filter((m) => m.x === 0).map((m) => m.y).sort().join();
  const a = up(); assert.ok(a.endsWith("3")); run(s, 5); assert.equal(up(), a); assert.equal(s.stuck.size, 1);
  s.press(sw.id); run(s, 3); assert.notEqual(s.marbles.filter((m) => m.x > 2).length, 0);
  const side = new Design(); side.add("source", -1, 4, 0, once); side.add("track", -1, 2, 0, { dir: EAST });
  for (let y = 0; y < 4; y++) side.add("lift", 0, y, 0, { dir: EAST });
  const v = new Sim(side); run(v, 20); assert.equal(v.marbles[0].x, -1, "its sides are shut higher up");
});

test("a source with no room is blocked, and says so each time it tries", () => {
  const d = new Design(); d.add("source", 0, 1, 0, { every: 4 }); d.add("wall", 0, 0, 0);
  const s = new Sim(d); let tries = 0, last = -1; const gaps = new Set();
  for (let i = 0; i < 60; i++) { s.step(); if (s.tried.size) { if (last >= 0) gaps.add(i - last); last = i; tries++; } }
  assert.ok(tries > 8); assert.deepEqual([...gaps], [4]); assert.ok(s.blocked.size);
});

test("going back a beat and on again gives exactly the same machine", () => {
  for (const x of EXAMPLES) {
    const d = x.make(), s = new Sim(d), sw = [...d.parts.values()].filter((p) => p.kind === "switch"), kept = [], look = () => JSON.stringify(s.save(), (k, v) => (v instanceof Set || v instanceof Map ? [...v] : v));
    for (let i = 0; i < 120; i++) { if (i % 30 === 8) for (const p of sw) s.press(p.id); kept.push([s.save(), look()]); s.step(); }
    for (const back of [119, 60, 1]) {
      s.load(structuredClone(kept[back][0])); assert.equal(look(), kept[back][1], x.id);
      s.step(); if (back < 119 && (back + 1) % 30 !== 8) assert.equal(look(), kept[back + 1][1], x.id);
    }
  }
});

test("the gym's signs are true", () => {
  const all = gym(), signs = GYM.map(([text]) => text);
  assert.deepEqual(kind(all, "label").map((l) => l.text), signs); assert.ok(signs.every((t) => t.length <= 80));
  // each one alone, watched for a while
  const watch = (i, beats, look) => {
    const d = new Design(); GYM[i][1]((k, ...a) => d.add(k, ...a));
    const s = new Sim(d); for (let n = 0; n < beats; n++) { s.step(); look?.(s, n); } return s;
  };
  let s, seen = [];
  watch(4, 40, (q) => seen.push(q.marbles[0].x)); assert.ok(seen.join("").includes("33233233"));
  assert.equal(watch(5, 60).blocked.size, 1);
  s = watch(1, 60); assert.ok(s.blocked.size === 1 && s.marbles.length > 4, `${s.marbles.length}`);
  const falls = (x) => { const ys = []; watch(0, 12, (q) => { const m = q.marbles.find((o) => o.seg.kind === "fall" && o.x === x); if (m) ys.push(m.seg.from[1] - m.seg.to[1]); }); return ys; };
  assert.deepEqual(falls(0), [1, 3, 5]); assert.deepEqual(falls(4).slice(0, 2), [2, 4]);
  seen = []; watch(6, 200, (q) => { for (const m of q.marbles) if (m.seg.kind === "roll" && m.x === 2 && m.z === 0) seen.push(m.seg.from[0]); });
  assert.ok(seen.length > 20 && seen.slice(6).every((x, i, a) => !i || x !== a[i - 1]), seen.join());
  let through = 0; s = watch(7, 60, (q) => { through += q.sunk.length; }); assert.equal(through, 1); assert.equal(s.blocked.size, 1);
  through = 0; watch(2, 60, (q) => { through += q.sunk.length; }); assert.ok(through > 5);
  s = watch(3, 80); assert.equal(s.stuck.size, 1); assert.equal(s.blocked.size, 1);
  through = 0; s = watch(8, 60, (q) => { through += q.sunk.length; }); assert.ok(through > 4); assert.equal(s.flipped.size, 0);
  const out = []; watch(9, 80, (q) => { for (const m of q.sunk) out.push(m.x); }); assert.ok(out.length > 6 && out.every((x, i) => !i || x !== out[i - 1]), out.join());
  s = watch(10, 30); assert.deepEqual(s.marbles.map((m) => m.y), [1, 1]);
  const held = []; watch(11, 100, (q) => held.push([q.marbles.some((m) => m.x === 1 && m.y === 0), q.sunk.length]));
  assert.equal(held.reduce((n, h) => n + h[1], 0) % 2, 0); assert.ok(held.filter((h) => h[0]).length > 30);
  const balls = (i, beats) => { const v = []; watch(i, beats, (q) => { v.push(q.lawn.balls.map((b) => [b.x, b.z, b.vx, b.vz])); }); return v; };
  let v = balls(12, 30); assert.ok(v.some((q) => q.length === 2 && q[0][2] > 0.3) && v.some((q) => q.length === 2 && q.some((b) => b[0] < 3 && b[2] < -0.2) && q.some((b) => b[0] > 3 && b[2] > 0.2)), "both turn around");
  const last = watch(13, 14).lawn.balls; assert.ok(Math.abs(last[0].vz) > 4 * Math.abs(last[0].vx) && Math.abs(last[1].vx) > 4 * Math.abs(last[1].vz), "the one going right goes forward now");
  v = balls(14, 40); assert.ok(v.every((q) => q.every((b) => b[2] >= 0 && b[0] < 4)));
  let hits = 0; watch(15, 60, (q) => { hits += q.lawn.shoves.length; }); assert.ok(hits > 3, `${hits}`);
});

const worth = (d) => kind(d, "stopper").sort((a, b) => b.x - a.x), sum = (s, d) => worth(d).reduce((n, p, i) => n + (s.marbles.filter((m) => m.x === p.x && m.y === p.y && m.z === p.z).length << i), 0);
test("the counter counts every marble on its green flippers, whatever the pace", () => {
  for (const every of [1, 2, 3, 5, 8, 16]) {
    const d = counter(); kind(d, "source")[0].every = every; const s = new Sim(d), row = kind(d, "lever").sort((a, b) => b.x - a.x);
    for (let i = 0; i < 150; i++) s.step();
    kind(d, "source")[0].off = true; const n = s.nextId - 1; finish(s);
    assert.equal(row.reduce((t, l, i) => t + (s.green(l) << i), 0), n % 32, `${every}`); assert.equal(s.lawn.balls.length, 0);
  }
});
test("the adder leaves the sum of every pair in its stoppers", () => {
  for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) {
    const d = adder(a, b), s = new Sim(d); run(s, 60);
    assert.equal(sum(s, d), a + b, `${a}+${b}`); assert.equal(s.lawn.balls.length, 0);
    assert.equal(s.marbles.length, [...(a + b).toString(2)].filter((c) => c === "1").length, "one marble for each digit that's on");
  }
});
test("the adder is right with marbles dropped at any moment, in any order", () => {
  let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let go = 0; go < 200; go++) {
    const d = adder(0, 0), jars = kind(d, "source"); let total = 0;
    for (const p of jars) { delete p.off; p.every = "cord"; }
    const s = new Sim(d);
    for (let i = 0; i < 60; i++) { const p = jars[rnd(6)], w = 1 << (-p.x / 2); if (rnd(3) === 0 && total + w < 16) { total += w; s.owed.set(p.id, (s.owed.get(p.id) ?? 0) + 1); } s.step(); }
    run(s, 200); assert.equal(sum(s, d), total); assert.equal(s.lawn.balls.length, 0);
  }
});
test("a stopper with no cord keeps one marble and lets both go when a second comes", () => {
  const d = new Design(), p = d.add("stopper", 1, 0, 0, { dir: EAST });
  const a = d.add("source", 0, 2, 0, once); d.add("track", 0, 0, 0, { dir: EAST }); d.add("drain", 2, 0, 0);
  const s = new Sim(d); run(s, 30);
  assert.deepEqual(s.marbles.map((m) => [m.x, m.y]), [[p.x, 0]]);
  a.every = 40; let gone = 0; const u = new Sim(d); for (let i = 0; i < 60; i++) { u.step(); gone += u.sunk.length; }
  assert.equal(gone, 2); assert.equal(u.marbles.length, 0);
});
test("the start of a flipper, a seesaw and a bulb is saved, and older machines get one side green", () => {
  const d = new Design();
  for (const k of ["lever", "gate"]) for (const dir of [0, 1, 2, 3]) for (const on of [true, false]) d.add(k, dir, 0, (k === "gate" ? 9 : 0) + on, { dir, on });
  d.add("source", 0, 5, 20, { every: 4, off: true }); d.add("source", 2, 5, 20, { every: 4 });
  const e = Design.from(JSON.parse(JSON.stringify(d))), s = new Sim(e);
  for (const p of d.parts.values()) if (KINDS[p.kind] && p.kind !== "source") { const q = e.at(p.x, p.y, p.z); assert.equal(!!q.on, !!p.on); assert.equal(s.green(q), !!p.on); }
  run(s, 20); assert.ok(s.nextId > 3); assert.ok(s.marbles.every((m) => m.x !== 0), "one that's off drops nothing");
  const o = old("marbleAdder"), t = new Sim(o); for (const p of kind(o, "lever")) assert.equal(typeof t.green(p), "boolean");
});
test("every logic gate gives the right answer for everything that can go in, and so do the adders", () => {
  const combos = (n) => Array.from({ length: 2 ** n }, (_, i) => Array.from({ length: n }, (_, k) => !!((i >> k) & 1)));
  const answers = (d) => { const s = new Sim(d); for (let i = 0; i < 80; i++) { s.step(); assert.equal(s.lawn.balls.length, 0); } return ({ id }) => { const p = d.parts.get(id); return s.marbles.some((m) => m.x === p.x && m.y === p.y && m.z === p.z); }; };
  for (const [name, g] of Object.entries(GATES)) for (const on of combos(g.jars.length)) { const d = new Design(), o = gate(d, name, 0, 0, on); assert.equal(answers(d)(o.answer), !!g.is(...on), `${name} ${on}`); }
  for (const k of [2, 3]) for (const on of combos(k)) { const d = new Design(), { sum, carry } = adds(d, 0, 0, on), yes = answers(d), n = on.filter(Boolean).length; assert.equal(yes(sum), n % 2 === 1); assert.equal(yes(carry), n > 1); }
});
