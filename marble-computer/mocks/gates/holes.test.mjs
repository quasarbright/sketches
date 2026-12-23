// Every gate with every input, a column of the adder, and every sum of two numbers up to 7, in the mock's physics.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Design } from "../../engine.js";
import { Machine, REST } from "../groove/physics.js";
import { GATES, gate, adder, machine, full } from "./holes.js";
export function run(d, beats) {
  const m = new Machine(machine(d));
  while (m.t < beats) m.step();
  assert.ok(m.worst > -0.002, `overlap ${m.worst}`);
  for (const b of m.marbles) assert.ok(b.gone || Math.abs(b.v) < 0.05, "still rolling");
  for (const w of m.wheels) { const q = (w.a - REST) / (Math.PI / 2); assert.ok(Math.abs(q - Math.round(q)) < 0.03, `a turnstile stopped at ${q}`); }
  const holes = [...d.parts.values()].filter((p) => p.kind === "hole");
  assert.equal(m.marbles.filter((b) => !b.gone).length, holes.reduce((n, h) => n + full(m, h), 0), "a marble is stuck outside a hole");
  return (p) => { const n = full(m, p); assert.ok(n < 2); return n === 1; };
}
for (const [name, is] of Object.entries(GATES)) for (const on of name === "NOT" ? [[false], [true]] : [[false, false], [true, false], [false, true], [true, true]]) test(`${name} ${on.map(Number)}`, () => {
  const d = new Design(), out = gate(d, name, 0, 0, on);
  assert.equal(run(d, 25)(out), is(...on));
});
const [part, parts] = (process.env.PART ?? "0/1").split("/").map(Number);   // PART=0/4 runs a quarter of the sums
for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) if ((a * 8 + b) % parts === part) test(`${a} + ${b}`, () => {
  const { d, sums } = adder(a, b), has = run(d, 60);
  assert.equal(sums.reduce((n, p, i) => n + (has(p) ? 1 << i : 0), 0), a + b);
});
