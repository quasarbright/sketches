import { test } from "node:test";
import assert from "node:assert/strict";
import { Design, Sim } from "./engine.js";
import { EXAMPLES } from "./examples.js";
import { marbleAt, throwHits, throwPath, tipped, rock, STAND } from "./motion.js";

test("no throw in the examples goes through a wall or another part", () => {
  for (const x of EXAMPLES) {
    const d = x.make();
    for (const p of d.parts.values()) if (p.kind === "pad") assert.equal(throwHits(d, p), 0, `${x.id} pad at ${p.x},${p.y},${p.z}`);
  }
});

test("a throw clears the walls of whatever it lands in, from near and far", () => {
  for (const kind of ["source", "tally", "track", "lever", "gate", "trigger", "ramp", "pad"]) for (const [x, y, z] of [[3, 1, 0], [6, 5, 1], [14, 6, -2], [4, 0, 4], [0, 5, 0], [2, 9, 0]]) {
    const d = new Design(), p = d.add("pad", 0, 0, 0, { tx: x, ty: y, tz: z });
    d.add(kind, x, y, z);
    assert.equal(throwHits(d, p), 0, `${kind} at ${x},${y},${z}, g ${throwPath(d, p).g}`);
  }
});

test("marbles never jump between beats", () => {
  for (const x of EXAMPLES) {
    const s = new Sim(x.make()), was = new Map();
    for (let i = 0; i < 400; i++) {
      s.step();
      for (const m of s.marbles) {
        const a = marbleAt(s, m, 0), b = was.get(m.id);
        if (b) assert.ok(Math.hypot(...a.map((v, k) => v - b[k])) < 1e-6, `${x.id} beat ${s.beat} ${m.seg.kind}`);
      }
      was.clear();
      for (const m of s.marbles) was.set(m.id, marbleAt(s, m, 1));
    }
  }
});

test("every fall and throw has the same gravity", () => {
  const d = new Design();
  d.add("source", 0, 9, 0, { every: "once" }); d.add("tally", 0, 7, 0); d.add("track", 0, 0, 0);
  d.add("source", 5, 9, 0, { every: "once" }); d.add("track", 5, 8, 0, { dir: 0 });
  d.add("source", 9, 1, 0, { every: "once" }); d.add("pad", 9, 0, 0, { tx: 3, ty: 4, tz: 0 }); d.add("track", 12, 4, 0);
  const s = new Sim(d), ys = new Map(), n = 20;
  for (let i = 0; i < 6; i++) { s.step(); for (const m of s.marbles) for (let k = 0; k < n; k++) { if (!ys.has(m.id)) ys.set(m.id, []); ys.get(m.id).push(marbleAt(s, m, k / n)[1]); } }
  for (const [id, y] of ys) {
    const pulls = y.slice(2).map((v, i) => ((v - 2 * y[i + 1] + y[i]) * n * n)).map((a) => a.toFixed(2));
    assert.ok(pulls.filter((a) => a === "-2.00").length > 25, `marble ${id}: ${pulls}`);
  }
});

test("a gate's V stays tucked against the marble that tips it", () => {
  for (let x = -0.5; x <= 0.5; x += 0.01) {
    const k = tipped(x), up = STAND * (1 - k), low = STAND * k, h = 0.41 + rock(x);
    // the standing arm is ahead, the flat one behind; the marble is never inside either
    assert.ok(-x * Math.sin(up) + (h - 0.19) * Math.cos(up) > 0.219 || x > 0.2, `${x}`);
    assert.ok(x * Math.sin(low) + (h - 0.19) * Math.cos(low) > 0.219 || x < -0.2, `${x}`);
  }
});

test("a machine can be changed while marbles are in it", () => {
  for (let beats = 1; beats < 40; beats++) for (const x of EXAMPLES) {
    const s = new Sim(x.make());
    for (let i = 0; i < beats; i++) s.step();
    const near = s.marbles.flatMap((m) => [m.seg.from, m.seg.to]);
    for (const kind of [null, "track", "gate", "lever", "ramp", "pad", "tally"]) {
      const d = s.design = Design.from(JSON.parse(JSON.stringify(x.make())));
      for (const c of near) if (kind) d.add(kind, c[0], Math.max(0, c[1]), c[2]); else if (d.at(...c)) d.remove(d.at(...c).id);
      for (const m of s.marbles) for (const t of [0, 0.5, 1]) assert.ok(marbleAt(s, m, t).every(Number.isFinite), `${x.id} ${kind}`);
    }
  }
});

test("a marble meets a pusher's panel without a jump, after a straight track or a curve, and never goes past it", () => {
  for (const curve of [false, true]) {
    const d = new Design();
    if (curve) { d.add("track", 1, 0, 0, { dir: 1 }); d.add("track", 1, 0, 1, { dir: 0 }); } else d.add("track", 1, 0, 1, { dir: 0 });
    d.add("track", 2, 0, 1, { dir: 0 }); d.add("bumper", 3, 0, 1); d.add("source", 1, 2, curve ? 0 : 1, { every: "once" });
    const s = new Sim(d); let last = null, most = 0;
    for (let i = 0; i < 10; i++) {
      s.step();
      for (let k = 0; k <= 20; k++) for (const m of s.marbles) {
        const p = marbleAt(s, m, k / 20);
        if (last) assert.ok(Math.hypot(...p.map((v, j) => v - last[j])) < 0.2, `beat ${i} ${k}`);
        last = p; most = Math.max(most, p[0]);
      }
    }
    assert.ok(Math.abs(most - (3.015 - 0.22)) < 0.01, `${most}`);
  }
});
