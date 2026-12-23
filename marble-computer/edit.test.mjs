import test from "node:test";
import assert from "node:assert/strict";
import { Design, Sim, EAST, SOUTH, WEST, NORTH } from "./engine.js";
import { pick, paint, walk, autoDir, boxFrom, idsInBox, transform, copyOut, paste, remove, pivotOf, mirrorOf, boundsOf, History, clone } from "./edit.js";
import { EXAMPLES, counter, adder } from "./examples.js";

const all = (d) => [...d.parts.keys()], json = (d) => JSON.stringify(d);
// the same machine, whatever its ids and order
const shape = (d) => {
  const at = (id) => { const p = d.parts.get(id); return [p.x, p.y, p.z].join(); };
  return JSON.stringify([[...d.parts.values()].map(({ id, ...p }) => JSON.stringify(Object.entries(p).sort())).sort(), d.cords.map((c) => c.map(at).sort().join("|")).sort()]);
};

test("pointing at a part's top, side, the floor and a raised level", () => {
  const d = new Design(), p = d.add("source", 0, 0, 0);
  assert.deepEqual(pick(d, [0.5, 9, 0.5], [0, -1, 0]).next, [0, 1, 0]);
  const side = pick(d, [9, 0.5, 0.5], [-1, 0, 0]);
  assert.equal(side.part, p); assert.deepEqual(side.next, [1, 0, 0]);
  const floor = pick(d, [3.5, 9, 2.5], [0, -1, 0]);
  assert.equal(floor.part, null); assert.deepEqual(floor.next, [3, 0, 2]);
  assert.deepEqual(pick(d, [0.5, 9, 0.5], [0, -1, 0], 4).next, [0, 4, 0]);
  d.add("source", 0, 6, 0);
  assert.deepEqual(pick(d, [0.5, 9, 0.5], [0, -1, 0], 4).next, [0, 4, 0], "parts above the level are out of the way");
});

test("a track stroke joins up around corners and carries a marble to its end", () => {
  let cells = [[0, 1, 0]];
  for (const to of [[4, 1, 0], [4, 1, 3], [1, 1, 3]]) cells = walk(cells, to);
  const { design: d } = paint(new Design(), "track", cells);
  assert.equal(d.parts.size, 11);
  d.add("source", 0, 2, 0, { every: "once" });
  d.add("tally", 0, 1, 3);
  const s = new Sim(d);
  for (let i = 0; i < 20; i++) s.step();
  assert.deepEqual([...s.counts.values()], [1]);
});

test("a stroke skips what's there, or replaces it and keeps its cords", () => {
  const b = new Design(), l = b.add("lever", 2, 0, 0), g = b.add("gate", 5, 0, 5);
  b.toggleCord(l.id, g.id);
  const cells = walk([[0, 0, 0]], [4, 0, 0]);
  assert.equal(paint(b, "track", cells).design.at(2, 0, 0).kind, "lever");
  const r = paint(b, "gate", cells, { replace: true }).design;
  assert.equal(r.at(2, 0, 0).kind, "gate");
  assert.ok(r.hasCord(r.at(2, 0, 0).id, g.id));
  assert.equal(b.parts.size, 2, "the design it started from is untouched");
});

test("a ramp stroke goes down a level per cell and stops at the floor", () => {
  const d = paint(new Design(), "ramp", walk([[0, 3, 0]], [0, 3, 8])).design;
  assert.deepEqual([...d.parts.values()].map((p) => [p.x, p.y, p.z, p.dir]), [0, 1, 2, 3].map((i) => [0, 3 - i, i, SOUTH]));
});

test("a ramp stroke from the floor goes up, and marbles roll back down it", () => {
  const d = paint(new Design(), "ramp", walk([[0, 0, 0]], [3, 0, 0])).design;
  assert.deepEqual([...d.parts.values()].map((p) => [p.x, p.y, p.dir]), [0, 1, 2, 3].map((i) => [i, i, WEST]));
});

test("going back over a stroke takes its end away", () => {
  const cells = walk(walk([[0, 0, 0]], [3, 0, 0]), [1, 0, 0]);
  assert.deepEqual(cells, [[0, 0, 0], [1, 0, 0]]);
});

test("a group nudged through another part leaves it alone", () => {
  const d = new Design(), a = d.add("track", 0, 0, 0), b = d.add("lever", 1, 0, 0), g = d.add("gate", 9, 0, 9);
  d.toggleCord(b.id, g.id);
  const on = transform(d, [a.id], [{ dx: 1 }]), past = transform(d, [a.id], [{ dx: 1 }, { dx: 1 }]);
  assert.equal(on.replaced.length, 1);
  assert.equal(past.replaced.length, 0);
  assert.equal(past.design.parts.size, 3); assert.ok(past.design.hasCord(b.id, g.id));
});

test("a new part carries on from the track that feeds it", () => {
  const d = new Design();
  d.add("track", 0, 2, 0, { dir: NORTH });
  assert.equal(autoDir(d, "track", 0, 2, -1), NORTH);
  assert.equal(autoDir(d, "ramp", 0, 1, -1), NORTH);
  assert.equal(autoDir(d, "lever", 0, 2, -1), EAST);
  assert.equal(autoDir(d, "track", 9, 2, 9, WEST), WEST);
});

test("a box reaches up to the tallest thing standing in it", () => {
  const d = counter(), b = boxFrom(d, [[0, 0, 1], [-2, 0, -1]]);
  assert.deepEqual(b, { min: [-2, 0, -1], max: [0, 4, 1] });
  assert.ok(idsInBox(d, b).length > 6);
  assert.equal(boxFrom(d, [[0, 0, 1], [-2, 0, -1]], 2).max[1], 2);
});

test("a box started high up reaches down to what's under it", () => {
  const d = new Design();
  const floor = [0, 1, 2].map((x) => d.add("track", x, 0, 0).id), high = d.add("track", 0, 1, 0).id;
  d.add("track", 4, 0, 0);
  for (const level of [null, 1]) {
    const b = boxFrom(d, [[0, 1, 0], [2, 1, 0]], level);
    assert.deepEqual(b, { min: [0, 0, 0], max: [2, 1, 0] });
    assert.deepEqual(idsInBox(d, b, level).sort(), [...floor, high].sort());
  }
});

test("a raised grid doesn't cover the parts below it for selecting, but does for building", () => {
  const d = new Design(), p = d.add("track", 0, 0, 0), ray = [[0.5, 9, 0.5], [0, -1, 0], 3];
  assert.equal(pick(d, ...ray).part, null);
  assert.equal(pick(d, ...ray, true).part.id, p.id);
  const q = d.add("track", 0, 3, 0);
  assert.equal(pick(d, ...ray, true).part.id, q.id);
});

test("turning four times or mirroring twice changes nothing, and moving there and back", () => {
  for (const e of EXAMPLES.slice(0, 3)) {
    const d = e.make(), pivot = pivotOf(boundsOf(d, all(d)));
    let t = d, m = d;
    for (let i = 0; i < 4; i++) t = transform(t, all(t), { turns: 1, pivot }).design;
    for (const axis of [0, 2]) for (let i = 0; i < 2; i++) {
      m = transform(m, all(m), { mirror: mirrorOf(boundsOf(m, all(m)), axis), pivot }).design;
      assert.equal(json(boundsOf(m, all(m))), json(boundsOf(d, all(d))), "a mirrored group stays in its own box");
    }
    assert.equal(shape(t), shape(d)); assert.equal(shape(m), shape(d));
    const away = transform(d, all(d), { dx: 3, dy: 2, dz: -5 }).design;
    assert.equal(shape(transform(away, all(away), { dx: -3, dy: -2, dz: 5 }).design), shape(d));
  }
});

test("a machine still works after it's turned, mirrored, and copied", () => {
  const d = adder(6, 7), pivot = pivotOf(boundsOf(d, all(d)));
  for (const turns of [0, 1, 2, 3]) for (const mirror of [null, ...[0, 2].map((axis) => mirrorOf(boundsOf(d, all(d)), axis))]) {
    const w = paste(d, copyOut(d, all(d)), { dx: 40, turns, mirror, pivot }).design;
    assert.equal(w.parts.size, 2 * d.parts.size);
    const s = new Sim(w);
    while (!s.done && s.beat < 500) s.step();
    const levers = [...w.parts.values()].filter((p) => p.kind === "lever"), n = levers.length / 2;
    // each copied lever flipped exactly when its original did
    for (let i = 0; i < n; i++) assert.equal(s.flipped.has(levers[i].id), s.flipped.has(levers[i + n].id));
    assert.equal(s.marbles.length, 2 * 3, "13 is three marbles");
  }
});

test("moving keeps ids and cords, copying makes new ones", () => {
  const d = adder(), g = d.add("gate", 9, 0, 9), l = [...d.parts.values()].find((p) => p.kind === "lever");
  const cords = d.cords.length; d.toggleCord(g.id, l.id);
  const m = transform(d, [g.id], { dz: 30 });
  assert.deepEqual(m.ids, [g.id]); assert.ok(m.design.hasCord(g.id, l.id));
  const c = transform(d, [g.id, l.id], { dz: 20 }, true);
  assert.equal(c.design.cords.length, cords + 2); assert.equal(c.design.parts.size, d.parts.size + 2);
});

test("a pad keeps aiming at a part that stays put, and its aim moves with the group otherwise", () => {
  const d = new Design(), s = d.add("source", 0, 5, 0), p = d.add("pad", 3, 0, 0, { tx: -3, ty: 5, tz: 0 });
  let q = transform(d, [p.id], { dx: 2 }).design.parts.get(p.id);
  assert.deepEqual([q.x + q.tx, q.y + q.ty], [0, 5]);
  q = transform(d, [p.id, s.id], { dx: 2 }).design.parts.get(p.id);
  assert.deepEqual([q.x + q.tx, q.y + q.ty], [2, 5]);
});

test("moving replaces what it lands on, says so, and never goes under the floor", () => {
  const d = new Design(), a = d.add("track", 0, 1, 0), b = d.add("lever", 1, 0, 0);
  const r = transform(d, [a.id], { dx: 1, dy: -9 });
  assert.deepEqual(r.replaced.map((p) => p.id), [b.id]);
  assert.equal(r.design.at(1, 0, 0).id, a.id); assert.equal(r.design.parts.size, 1);
  assert.equal(remove(d, [a.id, b.id]).parts.size, 0);
});

test("undo and redo", () => {
  const h = new History("a");
  h.push("b"); h.push("b"); h.push("c");
  assert.equal(h.undo(), "b"); assert.equal(h.undo(), "a"); assert.equal(h.undo(), null);
  assert.equal(h.redo(), "b"); h.push("d"); assert.equal(h.redo(), null); assert.equal(h.undo(), "b");
});
