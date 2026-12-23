import { test } from "node:test";
import assert from "node:assert/strict";
import { Design, Sim } from "../../engine.js";
import { GATES, gate, adds } from "./gates.js";
const combos = (n) => Array.from({ length: 2 ** n }, (_, i) => Array.from({ length: n }, (_, k) => !!((i >> k) & 1)));
const run = (d) => { const s = new Sim(d); let n = 0; while (!(s.done || (n > 5 && !s.marbles.length && !s.lawn.moving)) && n++ < 200) { s.step(); assert.equal(s.lawn.balls.length, 0, "a marble fell on the floor"); } assert.ok(n < 200); assert.equal(s.marbles.length, 0); return s; };
const yes = (s, d, a) => s.lean(d.parts.get(a.id)) === a.green;
for (const [name, g] of Object.entries(GATES)) for (const on of combos(g.jars.length)) test(`${name} ${on.map(Number)}`, () => {
  const d = new Design(), o = gate(d, name, 0, 0, on), s = run(d);
  assert.equal(yes(s, d, o.answer), g.is(...on));
});
for (const n of [2, 3]) for (const on of combos(n)) test(`adding ${on.map(Number)}`, () => {
  const d = new Design(), o = adds(d, 0, 0, on), s = run(d), sum = on.filter(Boolean).length;
  assert.equal(yes(s, d, o.sum), sum % 2 === 1); assert.equal(yes(s, d, o.carry), sum > 1);
});
