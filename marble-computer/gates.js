// Every logic gate, with marbles alone. Two jars drop onto one Flipper. The first marble leaves on one side
// and the second on the other, so with 0, 1 or 2 marbles:
//   the first way out gets a marble if either jar dropped one    OR
//   the second way out gets one only if both did                 AND
//   the Flipper itself ends up turned if exactly one did         XOR
// The answer is always the color of a Flipper, and green is yes. A NOT is one Flipper that starts on green, so
// a marble turns it to red. NAND, NOR and XNOR are the other three with the answer started on green.
import { Design, EAST, WEST, SOUTH, NORTH } from "./engine.js";

export const GATES = {
  NOT: { jars: ["A"], start: true, is: (a) => !a },
  AND: { jars: ["A", "B"], second: true, is: (a, b) => a && b },
  OR: { jars: ["A", "B"], is: (a, b) => a || b },
  XOR: { jars: ["A", "B"], self: true, is: (a, b) => a !== b },
  NAND: { jars: ["A", "B"], second: true, start: true, is: (a, b) => !(a && b) },
  NOR: { jars: ["A", "B"], start: true, is: (a, b) => !(a || b) },
  XNOR: { jars: ["A", "B"], self: true, start: true, is: (a, b) => a === b },
};

// The jars stand around the gate and roll their marbles in over it. When two come at once, one waits.
function jars(d, x, y, z, names, on) {
  const spots = names.length === 1 ? [[0, 0]] : [[-1, 0, EAST], [1, 0, WEST], [0, -1, SOUTH]];
  names.forEach((name, i) => {
    const [dx, dz, dir] = spots[i], up = dir === undefined ? 0 : 1;
    if (up) d.add("track", x + dx, y, z + dz, { dir });
    d.add("source", x + dx, y + up, z + dz, on[i] ? { every: "once" } : { every: "once", off: true });
    d.add("label", x + dx, y + up + 1, z + dz, { text: name });
  });
}
// the answer: a Flipper seen from its open end, with its marble rolling out toward you
function answer(d, x, y, z, start) { d.add("drain", x, 0, z + 1); return d.add("lever", x, y, z, { dir: SOUTH, on: !!start }); }
// the Flipper the jars drop onto. `first` is where its first marble goes.
function shared(d, x, z, first) { d.add("drain", x, 0, z - 1); return d.add("lever", x, 2, z, { dir: first, on: false }); }

// One gate with its jars over (x, z). Gives back the Flipper that shows the answer.
export function gate(d, name, x, z, on) {
  const g = GATES[name]; let out;
  jars(d, x, 3, z, g.jars, on);
  if (g.self || name === "NOT") { out = answer(d, x, 1, z, g.start); if (g.self) d.add("drain", x, 0, z - 1); }
  else { shared(d, x, z, g.second ? NORTH : SOUTH); out = answer(d, x, 1, z + 1, g.start); }
  d.add("label", x, 0, z + 4, { text: name });
  return out;
}
// An XOR and an AND sharing their jars, and a third jar for a carry coming in: one column of an adder.
export function fullAdder(d, x, z, on) {
  jars(d, x, 3, z, ["A", "B", "Carry in"], on);
  const sum = shared(d, x, z, NORTH), carry = answer(d, x, 1, z + 1, false);
  d.add("label", x + 2, 2, z, { text: "Sum" }); d.add("label", x + 2, 1, z + 1, { text: "Carry" });
  d.add("label", x, 0, z + 4, { text: "Full adder" });
  return { sum, carry };
}
export function gates() {
  const d = new Design(), on = [true, false, true];
  ["NOT", "AND", "OR", "XOR", null, "NAND", "NOR", "XNOR"].forEach((name, i) => {
    const x = (i % 4) * 5 - 8, z = i < 4 ? -7 : 5;
    if (name) gate(d, name, x, z, on); else fullAdder(d, x, z, on);
  });
  return d;
}
