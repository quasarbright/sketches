// Logic gates out of today's parts, with marbles alone. Mock for a "Logic gates" tab.
//
// Two jars drop onto one Flipper. The first marble leaves on the side it leans to and the second on the
// other side, so with 0, 1 or 2 marbles:
//   the first way out gets a marble if either jar dropped one    OR
//   the second way out gets one only if both did                 AND
//   the Flipper itself ends up turned if exactly one did         XOR
// The answer is always the color of a Flipper: green is yes. A NOT is the same Flipper started on green, so
// the marble turns it to red. That makes NAND, NOR and XNOR the other three with the answer started on green.
import { Design, EAST, WEST, SOUTH, NORTH } from "../../engine.js";

// `green` is the way the answer Flipper leans when the answer is yes. It always starts leaning back, so all
// that changes between a gate and its opposite is which side is painted green.
export const GATES = {
  NOT: { jars: ["A"], start: true, is: (a) => !a },
  AND: { jars: ["A", "B"], second: true, is: (a, b) => a && b },
  OR: { jars: ["A", "B"], is: (a, b) => a || b },
  XOR: { jars: ["A", "B"], self: true, is: (a, b) => a !== b },
  NAND: { jars: ["A", "B"], second: true, start: true, is: (a, b) => !(a && b) },
  NOR: { jars: ["A", "B"], start: true, is: (a, b) => !(a || b) },
  XNOR: { jars: ["A", "B"], self: true, start: true, is: (a, b) => a === b },
};

// The jars stand left and right of the gate and roll their marbles in over it. When both come at once, one waits.
export function jars(d, x, y, z, names, on) {
  const spots = names.length === 1 ? [[0, 0]] : [[-1, 0, EAST], [1, 0, WEST], [0, -1, SOUTH]];
  return names.map((name, i) => {
    const [dx, dz, dir] = spots[i], up = dir === undefined ? 0 : 1;
    if (up) d.add("track", x + dx, y, z + dz, { dir });
    const s = d.add("source", x + dx, y + up, z + dz, { every: on[i] ? "once" : "cord" });
    d.add("label", x + dx, y + up + 1, z + dz, { text: name });
    return s.id;
  });
}
// The answer: a Flipper seen from its open end, so you look right at its flap. Its marble rolls out toward you.
const answer = (d, x, y, z, start) => {
  const q = d.add("lever", x, y, z, { dir: SOUTH });
  d.add("drain", x, 0, z + 1);
  return { id: q.id, green: start ? SOUTH : NORTH };
};
// the Flipper both jars drop onto. `first` is where its first marble goes.
const shared = (d, x, z, first) => { d.add("drain", x, 0, z - 1); return d.add("lever", x, 2, z, { dir: first }); };
// One gate with its jars over (x, z), about 3 wide. Gives back its answer: { id, green } is a Flipper and the
// way it leans for yes.
export function gate(d, name, x, z, on) {
  const g = GATES[name], out = { name, jars: jars(d, x, 3, z, g.jars, on) };
  if (name === "NOT") out.answer = answer(d, x, 1, z, g.start);
  else if (g.self) { out.answer = answer(d, x, 1, z, g.start); d.add("drain", x, 0, z - 1); }
  else { shared(d, x, z, g.second ? NORTH : SOUTH); out.answer = answer(d, x, 1, z + 1, g.start); }
  d.add("label", x, 0, z + 3, { text: name });
  return out;
}
// XOR and AND sharing the same two jars. With a third jar for a carry coming in, it's a full adder.
export function adds(d, x, z, on) {
  const ids = jars(d, x, 3, z, ["A", "B", "Carry in"].slice(0, on.length), on), sum = shared(d, x, z, NORTH), carry = answer(d, x, 1, z + 1, false);
  d.add("label", x + 1, 2, z + 1, { text: "Sum" }); d.add("label", x + 1, 1, z + 1, { text: "Carry" });
  d.add("label", x, 0, z + 3, { text: on.length > 2 ? "Full adder" : "Half adder" });
  return { jars: ids, sum: { id: sum.id, green: SOUTH }, carry };
}
