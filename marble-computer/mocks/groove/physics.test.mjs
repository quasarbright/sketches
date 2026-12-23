// Nothing overlaps, turns are whole quarters, and the hole and turnstile make a NOT that works round after round.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Machine, through, spot, REST } from "./physics.js";
const lane = (x, from) => through(Array.from({ length: 7 }, (_, i) => [x, from > 0 ? 3 - i : i - 3])), quarters = (w) => (w.a - REST) / (Math.PI / 2);
const run = (o, beats) => { const m = new Machine(o); while (m.t < beats) m.step(); assert.ok(m.worst > -0.002, `overlap ${m.worst}`); return m; };
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.05, `${a} is not ${b}`);
for (const arms of [4, 2]) for (const x of [1, -1]) for (const from of [1, -1]) test(`${arms} arms, a marble on lane ${x} going ${from > 0 ? "back" : "forward"}`, () => {
  const m = run({ wheels: [{ x: 0, z: 0, arms }], marbles: [{ path: lane(x, from), drive: 1 }] }, 9);
  near(quarters(m.wheels[0]), -x * from);
});
test("each turnstile turns the next one, both ways around and on either side", () => {
  for (const z of [1, -1]) for (const from of [1, -1]) {
    const m = run({ wheels: [{ x: 0, z: 0 }, { x: 2, z }, { x: 4, z: 0 }], marbles: [{ path: lane(-1, from), drive: 1 }] }, 16);
    [1, -1, 1].forEach((k, i) => near(quarters(m.wheels[i]), from * k));
  }
});
test("two marbles pushing opposite ways hold it still", () => {
  const m = run({ wheels: [{ x: 0, z: 0 }], marbles: [{ path: lane(1, 1), drive: 1 }, { path: lane(-1, 1), drive: 1 }] }, 10);
  near(quarters(m.wheels[0]), 0);
});
test("two arms: the second marble finds the way open", () => {
  const m = run({ wheels: [{ x: 0, z: 0, arms: 2 }], marbles: [{ path: lane(1, 1), drive: 1 }, { path: lane(1, 1), drive: 1, start: 5 }] }, 13);
  near(quarters(m.wheels[0]), -1); assert.ok(m.marbles.every((b) => b.gone));
});
test("NOT, eight rounds in a row", () => {
  const on = [1, 0, 0, 1, 1, 0, 1, 0], T = 8, marbles = [], left = () => through([[-1, -1], [-2, -1], [-3, -1], [-4, -1]]), back = () => through([[-1, -1], [-1, -2], [-1, -3], [-1, -4]]);
  for (let r = 0; r <= on.length; r++) {
    marbles.push({ path: through([[-1, 3], [-1, 2], [-1, 1], [-1, 0], [-1, -1]]), drive: 1, start: r * T, then: [left(), back()], round: r });
    if (on[r]) marbles.push({ path: lane(1, 1), drive: 1, start: r * T + 4 });
  }
  const m = run({ wheels: [{ x: 0, z: 0 }], holes: [[-1, -1]], marbles }, (on.length + 1) * T + 4);
  const said = m.marbles.filter((b) => b.round < on.length).map((b) => b.way && (spot(b.way, 1)[0] < -1.5 ? 1 : 0));
  assert.deepEqual(said, on);
});
