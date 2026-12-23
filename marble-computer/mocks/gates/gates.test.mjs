import { test } from "node:test";
import assert from "node:assert/strict";
import { Design, Sim } from "../../engine.js";
import { GATES, gate, adds } from "./gates.js";
const combos = (n) => Array.from({ length: 2 ** n }, (_, i) => Array.from({ length: n }, (_, k) => !!((i >> k) & 1)));
// runs until nothing changes; the only marbles left are the ones sitting in an answer
const run = (d, answers) => {
  const s = new Sim(d);
  for (let n = 0; n < 60; n++) { s.step(); assert.equal(s.lawn.balls.length, 0, "a marble fell on the floor"); }
  assert.ok(s.done);
  assert.equal(s.marbles.length, answers.filter((a) => yes(s, d, a)).length, "a marble is stuck somewhere else");
  return s;
};
const yes = (s, d, a) => { const p = d.parts.get(a.id), n = s.marbles.filter((m) => m.x === p.x && m.y === p.y && m.z === p.z).length; assert.ok(n < 2); return n === 1; };
for (const [name, g] of Object.entries(GATES)) for (const on of combos(g.jars.length)) test(`${name} ${on.map(Number)}`, () => {
  const d = new Design(), o = gate(d, name, 0, 0, on), s = run(d, [o.answer]);
  assert.equal(yes(s, d, o.answer), g.is(...on));
  s.reset(); for (let n = 0; n < 60; n++) s.step();   // and again after a Restart
  assert.equal(yes(s, d, o.answer), g.is(...on));
});
for (const n of [2, 3]) for (const on of combos(n)) test(`adding ${on.map(Number)}`, () => {
  const d = new Design(), o = adds(d, 0, 0, on), s = run(d, [o.sum, o.carry]), sum = on.filter(Boolean).length;
  assert.equal(yes(s, d, o.sum), sum % 2 === 1); assert.equal(yes(s, d, o.carry), sum > 1);
});
