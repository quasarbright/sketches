import { test } from "node:test";
import assert from "node:assert/strict";
import { Design, Sim } from "./engine.js";
import { EXAMPLES } from "./examples.js";
import { marbleAt, throwHits, throwPath } from "./motion.js";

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
