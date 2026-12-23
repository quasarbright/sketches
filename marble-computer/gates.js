// Every logic gate, with marbles alone. A marble in the Stopper is a yes.
//
// The Stopper keeps one marble, and lets both go when a second one comes. So it's empty after 0 or 2 marbles
// and full after 1 or 3. That gives every gate from one shape:
//   XOR   both jars roll straight into the Stopper: one marble stays, two leave.
//   OR    a Flipper sends the first marble to the Stopper and the second down the drain behind.
//   AND   the same Flipper started the other way: the first is thrown out, the second is the answer.
//   NOT, NOR, NAND, XNOR   the same again, with a jar that always sends the Stopper one marble. A second
//   one coming takes it away, so yes turns into no.
import { Design, EAST, WEST, SOUTH, NORTH } from "./engine.js";

export const GATES = {
  NOT: { jars: ["A"], always: true, is: (a) => !a },
  AND: { jars: ["A", "B"], first: NORTH, is: (a, b) => a && b },
  OR: { jars: ["A", "B"], first: SOUTH, is: (a, b) => a || b },
  XOR: { jars: ["A", "B"], is: (a, b) => a !== b },
  NAND: { jars: ["A", "B"], first: NORTH, always: true, is: (a, b) => !(a && b) },
  NOR: { jars: ["A", "B"], first: SOUTH, always: true, is: (a, b) => !(a || b) },
  XNOR: { jars: ["A", "B"], always: true, is: (a, b) => a === b },
};

// A jar and its name. When it's off, its bulb is out and it drops nothing.
const jar = (d, x, y, z, name, on) => { d.add("label", x, y + 1, z, { text: name }); return d.add("source", x, y, z, on ? { every: "once" } : { every: "once", off: true }).id; };
// The jars stand left, right and behind, and roll their marbles in over (x, y, z). When two come at once, one waits.
export function jars(d, x, y, z, names, on) {
  return names.map((name, i) => {
    const [dx, dz, dir] = [[-1, 0, EAST], [1, 0, WEST], [0, -1, SOUTH]][i];
    d.add("track", x + dx, y, z + dz, { dir });
    return jar(d, x + dx, y + 1, z + dz, name, on[i]);
  });
}
// One gate over (x, z), at most 4 wide. `answer` is the Stopper: yes is a marble in it.
export function gate(d, name, x, z, on) {
  const g = GATES[name], ids = jars(d, x, 1, z, g.jars, on);
  if (g.first === undefined) d.add("track", x, 0, z, { dir: SOUTH });
  else { d.add("lever", x, 0, z, { dir: g.first }); d.add("drain", x, 0, z - 1); }
  const answer = d.add("stopper", x, 0, z + 1, { dir: SOUTH });
  if (g.always) { d.add("track", x + 1, 0, z + 1, { dir: WEST }); d.add("track", x + 2, 0, z + 1, { dir: WEST }); ids.push(d.add("source", x + 2, 1, z + 1, { every: "once" }).id); d.add("label", x + 2, 0, z + 2, { text: "Always" }); }
  if (g.always || g.first === undefined) d.add("drain", x, 0, z + 2);
  d.add("label", x, 0, z + 3, { text: name });
  return { name, jars: ids, answer: { id: answer.id } };
}
// Half adder: the Stopper is the sum. When it lets two marbles go, a Flipper throws one out and the other is the
// carry. With a third jar for a carry coming in, it's a full adder.
export function adds(d, x, z, on) {
  const ids = jars(d, x, 2, z, ["A", "B", "Carry in"].slice(0, on.length), on);
  d.add("track", x, 1, z, { dir: SOUTH });
  const sum = d.add("stopper", x, 1, z + 1, { dir: SOUTH });
  d.add("lever", x, 0, z + 2, { dir: NORTH }); d.add("drain", x, 0, z + 1);
  const carry = d.add("stopper", x, 0, z + 3, { dir: SOUTH });
  d.add("label", x + 1, 1, z + 1, { text: "Sum" }); d.add("label", x + 2, 0, z + 3, { text: "Carry" });
  d.add("label", x, 0, z + 5, { text: on.length > 2 ? "Full adder" : "Half adder" });
  return { jars: ids, sum: { id: sum.id }, carry: { id: carry.id } };
}
// everything in two rows, with a full adder at the end
export function gates() {
  const d = new Design(), on = [true, false, true];
  [["NOT", "AND", "OR", "XOR"], ["NAND", "NOR", "XNOR", null]].forEach((row, r) => row.forEach((name, i) => {
    const x = [-9, -4, 1, 6][i], z = r ? 4 : -4;
    if (name) gate(d, name, x, z, on); else adds(d, x, z + 2, on);   // (it's taller)
  }));
  return d;
}
