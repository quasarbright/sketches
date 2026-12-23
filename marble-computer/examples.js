// The machines you can open from the top of the page. Each one is an ordinary design, built here
// with a few loops instead of by hand.
import { Design, opposite, EAST, SOUTH, WEST, NORTH } from "./engine.js";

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
// what each place is worth, in front of its lamp
const weights = (d, parts, z) => parts.forEach((p, i) => d.add("label", p.x, 0, z, { text: String(1 << i) }));
// a lamp for each lever, lit while the lever is a 1
const lamps = (d, levers, z) => levers.map((l) => { const o = d.add("lamp", l.x, 0, z); d.toggleCord(l.id, o.id); return o; });

// Counts in binary, forever, with one marble
export function counter(bits = 5) {
  const d = new Design();
  const levers = register(d, { x: 0, y: 1, z: 0, bits });
  d.add("source", 4, 6, 0, { every: "once" });
  d.add("track", 4, 4, 0, { dir: WEST });
  d.add("ramp", 3, 3, 0, { dir: WEST });
  d.add("ramp", 2, 2, 0, { dir: WEST });
  d.add("ramp", 1, 1, 0, { dir: WEST });
  // every marble that leaves a lever at the front gets thrown back to the top
  const back = (x, y, z) => d.add("pad", x, y, z, { tx: 4 - x, ty: 6 - y, tz: -z });
  for (const l of levers) back(l.x, 0, 1);
  // the carry out of the last lever
  const x = -2 * bits;
  d.add("track", x, 0, 0, { dir: SOUTH });
  back(x, 0, 1);
  lamps(d, levers, 3);
  weights(d, levers, 4);
  return d;
}

// The counter again, with a track and a lift to bring the marbles back instead of jump pads
export function liftCounter(bits = 5, every = "once") {
  const d = new Design(), levers = register(d, { x: 0, y: 1, z: 0, bits }), end = -2 * bits;
  d.add("source", 3, 5, 0, { every });
  for (let i = 3; i > 0; i--) d.add("ramp", i, i, 0, { dir: WEST });
  d.add("track", end, 0, 0, { dir: SOUTH });   // the carry out of the last lever
  for (let x = end; x < 4; x++) d.add("track", x, 0, 1, { dir: EAST });
  d.add("track", 4, 0, 1, { dir: NORTH });
  for (let y = 0; y < 5; y++) d.add("lift", 4, y, 0, { dir: WEST });
  lamps(d, levers, 3);
  weights(d, levers, 4);
  return d;
}

// The part that adds: one marble per digit of a number falls on that digit's gate. A 1 sends it onto
// the lever below, a 0 lets it fall past.
function digits(d, { x, z, n, bits, every = "cord" }) {
  const sources = [], gates = [], one = z > 0 ? NORTH : SOUTH;
  for (let i = 0; i < bits; i++) {
    sources.push(d.add("source", x - 2 * i, 6, z, { every }));
    gates.push(d.add("gate", x - 2 * i, 4, z, { dir: (n >> i) & 1 ? one : opposite(one) }));
  }
  return { sources, gates };
}
const tie = (d, ...parts) => parts.slice(1).forEach((p, i) => d.toggleCord(parts[i].id, p.id));

// Two numbers set with switches, a go switch, and the sum on lamps. One marble goes around the loop on
// the right, once per go, and the three plates it rolls over are the three steps: set the row of
// levers to zero, drop A on it, drop B on it.
export function adder(a = 5, b = 3) {
  const d = new Design(), x = 3, bits = 3, right = 7;
  const levers = register(d, { x, y: 1, z: 0, bits: bits + 1 }), out = lamps(d, levers, 8);
  // setting a lever to zero: its gate leans the same way it does, and only a 1 sends the marble over the
  // plate that flips them both
  const clear = levers.map((l) => {
    const s = d.add("source", l.x, 4, -4, { every: "cord" }), g = d.add("gate", l.x, 2, -4, { dir: SOUTH }), p = d.add("plate", l.x, 2, -5, { dir: NORTH });
    tie(d, l, g, p);
    return s;
  });
  const A = digits(d, { x, z: -1, n: a, bits }), B = digits(d, { x, z: 1, n: b, bits });
  // the switches, over the lamps like a sum on paper
  [[A, a, 4, "A"], [B, b, 6, "+ B"]].forEach(([q, n, z, text]) => {
    q.gates.forEach((g, i) => tie(d, d.add("switch", x - 2 * i, 0, z, (n >> i) & 1 ? { on: true } : {}), g));
    d.add("label", x - 2 * bits - 2, 0, z, { text });
  });
  d.add("label", x - 2 * bits - 2, 0, 8, { text: "= Sum" });
  weights(d, out, 9);

  // the loop. Its marble waits at the stopper, so pressing go while it's still out does nothing.
  const steps = { 4: clear, [-3]: A.sources, [-6]: B.sources }, far = -8;
  const stop = d.add("stopper", right, 0, 6, { dir: NORTH });
  for (let z = 5; z > far; z--) {
    const p = d.add(steps[z] ? "plate" : "track", right, 0, z, { dir: NORTH });
    if (steps[z]) tie(d, p, ...steps[z]);
  }
  for (let i = 0; i < 2; i++) { d.add("track", right + i, 0, far, { dir: EAST }); d.add("track", right + 2 - i, 0, 6, { dir: WEST }); }
  for (let z = far; z < 6; z++) d.add("track", right + 2, 0, z, { dir: SOUTH });
  d.add("source", right, 2, 5, { every: "once" });   // it goes around once by itself
  tie(d, d.add("switch", right, 0, 8), stop);
  d.add("label", right + 1, 0, 8, { text: "Go" });
  return d;
}

// A × B: count A down to nothing, and add B once per count
export function multiplier(a = 3, b = 5) {
  const d = new Design(), aBits = 2, x = -5, z = 0, y = 3;
  const levers = register(d, { x: 9, y: 1, z: 0, bits: 5 }), m = digits(d, { x: 9, z: 1, n: b, bits: 3 });
  lamps(d, levers, 3);
  weights(d, levers, 4);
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
    // counted one off: pull the cord on the adder's sources, and go again
    const t = d.add("plate", lx, 0, z - 1, { dir: NORTH });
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
  { id: "counter", name: "Counter", tip: "counts in binary with one marble", make: () => counter(), hint: "One marble, counting in binary. Add up the signs in front of the lit lamps." },
  { id: "adder", name: "Adder", tip: "adds two numbers you set with switches", make: () => adder(), hint: "Click the switches to set A and B, then click Go. The lit lamps add up to the answer." },
  { id: "multiplier", name: "Multiplier", tip: "multiplies by adding over and over", make: () => multiplier(), hint: "Counts A down to nothing, adding B each time. The lamps end up at A × B." },
  { id: "yours", name: "Yours", tip: "a machine of your own, saved as you build", make: () => new Design(), hint: "" },
];
