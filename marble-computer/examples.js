// The machines you can open from the top of the page. Each one is an ordinary design, built here
// with a few loops instead of by hand.
import { Design, EAST, SOUTH, WEST, NORTH } from "./engine.js";

const bitDir = (n, i) => ((n >> i) & 1 ? NORTH : SOUTH);   // a lever leaning back is a 1

// A row of levers holding a number, ones on the right. A marble dropped on a 0 turns it to 1 and
// leaves at the front. Dropped on a 1, it turns it to 0 and leaves at the back, where the track
// takes it around to the next lever: that's the carry.
function register(d, { x, y, z, bits, value = 0 }) {
  const levers = [];
  for (let i = 0; i < bits; i++) {
    const lx = x - 2 * i;
    levers.push(d.add("lever", lx, y, z, { dir: bitDir(value, i) }));
    d.add("track", lx, y, z - 1, { dir: WEST });
    d.add("track", lx - 1, y, z - 1, { dir: SOUTH });
    d.add("track", lx - 1, y, z, { dir: WEST });
  }
  return levers;
}
const weights = (d, parts, dy, dz) => parts.forEach((p, i) => d.add("label", p.x, p.y + dy, p.z + dz, { text: String(1 << i) }));

// Counts in binary, forever, with one marble
export function counter(bits = 5) {
  const d = new Design();
  const levers = register(d, { x: 0, y: 1, z: 0, bits });
  d.add("source", 4, 6, 0, { every: "once" });
  const tally = d.add("tally", 4, 5, 0);
  d.add("track", 4, 4, 0, { dir: WEST });
  d.add("ramp", 3, 3, 0, { dir: WEST });
  d.add("ramp", 2, 2, 0, { dir: WEST });
  d.add("ramp", 1, 1, 0, { dir: WEST });
  // every marble that leaves a lever at the front gets thrown back to the top
  const back = (x, y, z) => d.add("pad", x, y, z, { tx: 4 - x, ty: 6 - y, tz: -z });
  for (const l of levers) back(l.x, 0, 1);
  // the carry out of the last lever: they're all back at 0, so the tally goes back too
  const x = -2 * bits;
  const t = d.add("trigger", x, 1, 0);
  d.add("track", x, 0, 0, { dir: SOUTH });   // out from under the trigger, so the throw has a clear way up
  back(x, 0, 1);
  d.toggleCord(t.id, tally.id);
  weights(d, levers, -1, 3);
  return d;
}

// Two numbers and the machine that adds them: one marble per digit of B falls on B's gates. A 1
// sends it back onto the lever below, a 0 lets it fall past in front.
function addingMachine(d, { x, a, b, inBits, outBits, every }) {
  const levers = register(d, { x, y: 1, z: 0, bits: outBits, value: a });
  const sources = [], gates = [];
  for (let i = 0; i < inBits; i++) {
    sources.push(d.add("source", x - 2 * i, 6, 1, { every }));
    gates.push(d.add("gate", x - 2 * i, 4, 1, { dir: bitDir(b, i) }));
  }
  weights(d, levers, -1, 2);
  return { levers, gates, sources };
}

export function adder(a = 5, b = 3) {
  const d = new Design(), m = addingMachine(d, { x: 3, a, b, inBits: 3, outBits: 4, every: "once" });
  d.add("label", 5, 4, 1, { text: "B" });
  d.add("label", 5, 1, 0, { text: "A, then A + B" });
  return d;
}

// A × B: count A down to nothing, and add B once per count
export function multiplier(a = 3, b = 5) {
  const d = new Design(), aBits = 2, x = -5, z = 0, y = 3;
  const m = addingMachine(d, { x: 9, a: 0, b, inBits: 3, outBits: 5, every: "cord" });
  // counting down is counting up with the sides swapped: a 1 turns to 0 and we're done, a 0 turns
  // to 1 and borrows from the next lever
  d.add("source", x, y + 3, z, { every: "once" });
  let cord = m.sources[2];
  for (let i = 0; i < aBits; i++) {
    const lx = x - 2 * i;
    d.add("lever", lx, y, z, { dir: bitDir(a, i) });
    d.add("track", lx, y, z + 1, { dir: WEST });
    d.add("track", lx - 1, y, z + 1, { dir: NORTH });
    d.add("track", lx - 1, y, z, { dir: WEST });
    d.add("label", lx, y - 1, z + 2, { text: String(1 << i) });
    // counted one off: pull the cord on the adder's sources, and go again
    const t = d.add("trigger", lx, y - 1, z - 1);
    d.add("track", lx, 0, z - 1, { dir: NORTH });
    d.add("pad", lx, 0, z - 2, { tx: x - lx, ty: y + 3, tz: 2 });
    d.toggleCord(cord.id, t.id);
    cord = t;
  }
  d.toggleCord(m.sources[2].id, m.sources[1].id);
  d.toggleCord(m.sources[1].id, m.sources[0].id);
  d.add("label", x + 2, y, z, { text: "A" });
  d.add("label", 11, 4, 1, { text: "B" });
  d.add("label", 11, 1, 0, { text: "A × B" });
  return d;
}

export const EXAMPLES = [
  { id: "counter", name: "Counter", tip: "counts in binary with one marble", make: () => counter(), hint: "One marble, counting in binary. Add up the signs in front of the levers that show 1." },
  { id: "adder", name: "Adder", tip: "adds two numbers", make: () => adder(), hint: "The red levers start at A and end up at A + B. Double-click a lever or gate to change its bit." },
  { id: "multiplier", name: "Multiplier", tip: "multiplies by adding over and over", make: () => multiplier(), hint: "Counts A down to 0, adding B each time. The long row ends up at A × B." },
  { id: "yours", name: "Yours", tip: "a machine of your own, saved as you build", make: () => new Design(), hint: "" },
];
