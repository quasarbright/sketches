import { test } from "node:test";
import assert from "node:assert/strict";
import { Design, Sim, EAST, SOUTH, WEST } from "./engine.js";
import { marbleAt } from "./motion.js";
import { R } from "./lawn.js";

const once = { every: "once" };
// step a machine, checking at every moment that no two marbles are inside each other, and none hang in the air
function watch(d, beats, { each = () => {}, near = 2 * R - 0.05 } = {}) {
  const s = new Sim(d); let last = new Map(), worst = 9;
  for (let i = 0; i < beats; i++) {
    s.step();
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const all = s.marbles.filter((m) => m.seg.kind !== "new" || t > 0.7), at = all.map((m) => marbleAt(s, m, t));   // new ones grow in last
      at.forEach((p, a) => at.forEach((q, b) => { if (b > a) { const n = Math.hypot(...p.map((v, k) => v - q[k])); if (n < worst) worst = n; assert.ok(n > near, `beat ${s.beat} t ${t}: ${n.toFixed(3)} apart ${JSON.stringify([all[a].seg, all[b].seg])}`); } }));
    }
    for (const m of s.marbles) { const p = marbleAt(s, m, 0), q = last.get(m.id); if (q) assert.ok(Math.hypot(...p.map((v, k) => v - q[k])) < 1e-6, `jump at beat ${s.beat} ${JSON.stringify(m.seg)}`); }
    last = new Map(s.marbles.map((m) => [m.id, marbleAt(s, m, 1)]));
    each(s);
  }
  return s;
}

test("two ramps in a V: marbles meet at the bottom, line up both sides, and the sources stop", () => {
  const d = new Design();
  for (const [x, y, dir] of [[0, 1, EAST], [1, 0, EAST], [2, 0, WEST], [3, 1, WEST]]) d.add("ramp", x, y, 0, { dir });
  d.add("source", 0, 3, 0, { every: 4 }); d.add("source", 3, 3, 0, { every: 4 });
  const s = watch(d, 120), n = s.marbles.length;
  const low = s.marbles.map((m) => marbleAt(s, m, 1)).sort((a, b) => a[1] - b[1]);
  assert.ok(Math.abs(Math.hypot(...low[0].map((v, i) => v - low[1][i])) - 2 * R) < 0.02, "the bottom two touch");
  assert.equal(n, 2 * (3 + 3 + 2));
  for (let i = 0; i < 20; i++) s.step();
  assert.equal(s.marbles.length, n); assert.equal(s.hits, 0);
});

test("one marble alone rolls to the bottom of a V", () => {
  const d = new Design();
  d.add("ramp", 0, 0, 0, { dir: EAST }); d.add("ramp", 1, 0, 0, { dir: WEST }); d.add("source", 0, 2, 0, once);
  const s = watch(d, 12), p = marbleAt(s, s.marbles[0], 1);
  assert.ok(Math.abs(p[0] - 1) < 1e-6 && p[1] < 0.5);
});

test("head on, both stop where they touch, and a line forms behind", () => {
  const d = new Design();
  for (let x = 0; x < 6; x++) d.add("track", x, 0, 0, { dir: x < 3 ? EAST : WEST });
  d.add("source", 0, 2, 0, { every: 5 }); d.add("source", 5, 2, 0, { every: 5 });
  const s = watch(d, 120), xs = s.marbles.filter((m) => m.y === 0).map((m) => marbleAt(s, m, 1)[0]).sort((a, b) => a - b);
  assert.equal(xs.length, 12);
  assert.ok(Math.abs(xs[6] - xs[5] - 2 * R) < 1e-6);
});

test("a line moves on when the one in front does", () => {
  const d = new Design();
  d.add("source", 0, 2, 0, { every: 3 });
  for (let x = 0; x < 4; x++) d.add("track", x, 0, 0, { dir: EAST });
  const g = d.add("gate", 4, 0, 0, { dir: EAST }), s = watch(d, 60);
  assert.equal(s.marbles.length, 10);
  s.flipped.add(g.id);   // open it
  const before = s.marbles[0].id;
  s.step(); s.step();
  assert.equal(s.marbles.find((m) => m.id === before)?.x, 5);
});

test("two pads aimed at one spot throw one after the other", () => {
  const d = new Design();
  for (const s of [-1, 1]) { d.add("pad", 3 * s, 0, 0, { tx: -3 * s, ty: 2, tz: 0 }); d.add("source", 3 * s, 1, 0, { every: 5 }); }
  const t = d.add("tally", 0, 2, 0);
  const s = watch(d, 101);
  assert.ok(s.counts.get(t.id) >= 36, String(s.counts.get(t.id)));
});

test("throws that would cross take turns, and both arrive", () => {
  const d = new Design(), tallies = [];
  for (const [x, w] of [[0, 1], [8, -1]]) { d.add("pad", x, 0, 0, { tx: 8 * w, ty: 3, tz: 0 }); d.add("source", x, 1, 0, once); }
  d.add("tally", 0, 3, 0); d.add("tally", 8, 3, 0);
  const n = [...watch(d, 12).counts.values()];
  assert.ok(n.length === 2 && n.every((c) => c >= 1), String(n));
});

test("a thrown marble that hits a falling one drops from there", () => {
  for (let x = 1; x < 4; x++) for (let wait = 1; wait < 6; wait++) {
    const d = new Design();
    d.add("pad", 0, 0, 0, { tx: 5, ty: 1, tz: 0 }); d.add("source", 0, 1, 0, once); d.add("source", x, 6, 0, { every: wait });
    watch(d, 30, { near: 0.1 });
  }
});

test("a full loop through a pad doesn't jam", () => {
  const d = new Design();
  d.add("pad", 0, 0, 0, { tx: 0, ty: 2, tz: 1 }); d.add("track", 0, 2, 1, { dir: SOUTH }); d.add("ramp", 0, 1, 2, { dir: SOUTH });
  d.add("track", 0, 1, 3, { dir: EAST }); d.add("ramp", 1, 0, 3, { dir: EAST }); d.add("track", 2, 0, 3, { dir: 3 }); d.add("track", 2, 0, 2, { dir: 3 }); d.add("track", 2, 0, 1, { dir: 3 }); d.add("track", 2, 0, 0, { dir: WEST }); d.add("track", 1, 0, 0, { dir: WEST });
  d.add("source", 0, 3, 3, { every: 1 });
  let last = 0, throws = 0;
  watch(d, 200, { near: 0, each: (s) => { if (s.passed.some((p) => p.kind === "pad")) { last = s.beat; throws++; } } });
  assert.ok(last > 170 && throws > 10, `${throws}, last ${last}`);
});

test("a throw into a full spot lands on top instead of hanging in the air", () => {
  const d = new Design();
  d.add("source", 0, 2, -1, { every: 3 }); d.add("track", 0, 0, -1, { dir: SOUTH }); d.add("pad", 0, 0, 0, { tx: 3, ty: 2, tz: 0 });
  d.add("lever", 3, 2, 0, { dir: EAST }); for (const x of [2, 4]) d.add("ramp", x, 2, 0, { dir: SOUTH });
  watch(d, 60, { near: 0.33, each: (s) => { for (const m of s.marbles) assert.notEqual(m.seg.kind, "hover"); } });
});
