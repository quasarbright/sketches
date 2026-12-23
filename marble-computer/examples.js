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
  const back = (x, y, z) => d.add("pad", x, y, z, { tx: 4 - x, ty: 4 - y, tz: -z });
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

// ---------- with nothing but marbles ----------
// A marble is a digit that's on, and no marble is one that's off. A row of levers adds up whatever falls
// on it: the first marble turns a lever on and rolls out at the front, and the second turns it off and
// rolls on to the next lever, worth twice as much. That's the carry. It doesn't matter in what order they
// come. A lever that's on has its flag up, next to a sign that says what it's worth.
function row(d, bits) {
  const levers = register(d, { x: 0, y: 1, z: 0, bits }), end = -2 * bits;
  // used marbles roll to the drain, and so does the carry out of the last lever
  for (let x = 0; x > end; x--) d.add("track", x, 0, 1, { dir: WEST });
  d.add("track", end, 0, 1, { dir: NORTH });
  d.add("drain", end, 0, 0);
  worth(d, levers, 2, -1);
  return levers;
}
const worth = (d, parts, y, z) => parts.forEach((p, i) => d.add("label", p.x, y, z, { text: String(1 << i) }));
// Counts the marbles that fall in
export function marbleCounter(bits = 5) {
  const d = new Design();
  row(d, bits);
  d.add("source", 0, 4, 0, { every: 16 });
  return d;
}
// Adds whatever you drop: a click on a jar drops a marble worth what the sign over its column says
export function marbleAdder(bits = 3) {
  const d = new Design(), levers = row(d, bits + 1), left = -2 * bits;
  for (let i = 0; i < bits; i++) {
    const x = -2 * i;
    for (const back of [1, 2]) { d.add("track", x, 4, -back, { dir: SOUTH }); d.add("source", x, 4 + back, -back, { every: "cord" }); }
  }
  worth(d, levers.slice(0, bits), 7, -2);
  d.add("label", left, 6, -2, { text: "A" });
  d.add("label", left, 5, -1, { text: "+ B" });
  d.add("label", left - 2, 2, -1, { text: "= Sum" });
  return d;
}
// the jars to click to drop these numbers
export const jars = (d, a, b) => [[a, -2], [b, -1]].flatMap(([n, z]) => [...d.parts.values()].filter((p) => p.kind === "source" && p.z === z && (n >> (-p.x / 2)) & 1).map((p) => p.id));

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

// Two numbers set with switches, a go switch, and the sum on lamps. Each digit is one straight column:
// from the top, A's switch, B's switch, the lever that adds them, and the lamp. The levers are stairs, so
// a carry rolls out of one and drops onto the next. On the right one marble goes around a loop, once per
// go, and the three plates it rolls over are the three steps: turn the lamps off, drop A, drop B.
export function adder(a = 5, b = 3) {
  const d = new Design(), bits = 3, xs = [3, 1, -1, -3], right = 6, back = 7, front = 7;
  const levers = xs.map((x, i) => d.add("lever", x, 4 - i, 0, { dir: EAST }));
  xs.slice(0, bits).forEach((x, i) => d.add("track", x - 1, 4 - i, 0, { dir: WEST }));

  // a digit's marble falls on its gate. A 1 sends it back onto the lever, a 0 lets it fall in front.
  const row = (n, y, text) => {
    const sources = xs.slice(0, bits).map((x, i) => {
      const on = (n >> i) & 1, g = d.add("gate", x, y, 1, { dir: on ? NORTH : SOUTH });
      tie(d, d.add("switch", x + 1, y, 1, on ? { on: true } : {}), g);
      d.add("label", x + 1, y + 1, 1, { text: String(1 << i) });   // what it's worth
      return d.add("source", x, y + 1, 1, { every: "cord" });
    });
    d.add("label", xs[bits] + 1, y, 1, { text });
    return sources;
  };
  const A = row(a, 9, "A"), B = row(b, 6, "+ B");

  // turning a lamp off: this gate leans with the lever, and only a 1 sends its marble over the plate that flips them
  const plates = [], clear = xs.map((x, i) => {
    const g = d.add("gate", x, 1, 3, { dir: NORTH });
    plates.push(d.add("plate", x, 0, 4, { dir: NORTH }));
    tie(d, levers[i], g, plates[i]);
    d.add("track", x, 0, 3, { dir: NORTH });
    return d.add("source", x, 2, 3, { every: "cord" });
  });
  const out = lamps(d, plates, 6);
  weights(d, out, 7);
  d.add("label", xs[bits] - 2, 0, 6, { text: "= Sum" });

  // used marbles roll to the drain
  for (let x = 4; x > -5; x--) d.add("track", x, 0, 0, { dir: x > -4 ? WEST : SOUTH });
  d.add("track", -4, 0, 1, { dir: SOUTH });
  for (let x = 3; x > -5; x--) d.add("track", x, 0, 2, { dir: WEST });
  d.add("drain", -5, 0, 2);

  // the loop: up the lift, down past A and B, then the long way back so the carries are done first.
  // Its marble waits at the stopper, so pressing go while it's still out does nothing.
  const loop = (kind, x, y, z, dir) => d.add(kind, x, y, z, { dir }), top = 10;
  for (let y = 0; y <= top; y++) loop("lift", back, y, -1, WEST);
  loop("track", right, top, -1, SOUTH);
  const steps = [[loop("plate", right, top, 0, SOUTH), A], [loop("plate", right, 7, 1, SOUTH), B]];
  for (let z = 2; z < front; z++) loop("track", right, 0, z, SOUTH);
  loop("track", right, 0, front, EAST);
  for (let z = front; z > 4; z--) loop("track", back, 0, z, NORTH);
  const stop = loop("stopper", back, 0, 4, NORTH);
  steps.push([loop("plate", back, 0, 3, NORTH), clear]);
  for (let z = 2; z >= 0; z--) loop("track", back, 0, z, NORTH);
  for (const [p, row] of steps) tie(d, p, ...row);
  d.add("source", back, 2, 0, { every: "once" });   // it goes around once by itself
  tie(d, d.add("switch", back + 1, 0, 4), stop);
  d.add("label", back + 2, 0, 4, { text: "Go" });
  return d;
}

// A × B: count A down to nothing, and add B once per count
export function multiplier(a = 3, b = 5) {
  const d = new Design(), aBits = 2, x = -3, z = 0, h = 4, y = h + 3;
  const levers = register(d, { x: 9, y: 1, z: 0, bits: 5 }), m = digits(d, { x: 9, z: 1, n: b, bits: 3 });
  lamps(d, levers, 4);
  weights(d, levers, 5);
  // used marbles roll to the drain
  for (let i = 0; i < 5; i++) d.add("track", 9 - 2 * i, 0, 1, { dir: SOUTH });
  for (let i = 9; i >= 0; i--) d.add("track", i, 0, 2, { dir: WEST });
  d.add("drain", -1, 0, 2);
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
    const t = d.add("plate", lx, h, z - 1, { dir: NORTH });
    d.add("pad", lx, h, z - 2, { tx: x - lx, ty: y - h, tz: 2 });
    d.toggleCord(cord.id, t.id);
    cord = t;
  }
  d.toggleCord(m.sources[2].id, m.sources[1].id);
  d.toggleCord(m.sources[1].id, m.sources[0].id);
  d.add("drain", x - 2 * aBits, y - 1, z);
  d.add("label", x + 2, y, z, { text: "A" });
  d.add("label", 11, 4, 1, { text: "B" });
  d.add("label", 11, 1, 0, { text: "A × B" });
  return d;
}

// Every case that isn't obvious, each on its own with a sign in front. Each one is a function that builds
// it with `put(kind, x, y, z, props)`, measured from the left end of its own spot.
const E = { dir: EAST }, W = { dir: WEST }, S = { dir: SOUTH }, N = { dir: NORTH }, every = (n) => ({ every: n });
const road = (put, from, to, y, z, dir, kind = "track") => { for (let x = from; x <= to; x++) put(kind, x, y, z, { dir }); };
export const GYM = [
  ["Marbles speed up as they fall", (put) => { put("source", 0, 9, 0, every(12)); put("drain", 0, 0, 0); put("source", 3, 9, 0, every(12)); put("track", 3, 7, 0, E); put("drain", 4, 0, 0); }],
  ["The V is full. The next ones wait on top", (put) => { put("source", 1, 3, 0, every(4)); put("ramp", 1, 0, 0, E); put("ramp", 2, 0, 0, W); }],
  ["The panel pushes it out", (put) => { put("source", 0, 2, 0, every(6)); put("track", 0, 0, 0, E); for (let y = 0; y < 4; y++) put("lift", 1, y, 0, E); put("track", 2, 3, 0, E); put("drain", 3, 0, 0); }],
  ["No way out, so the whole lift stops", (put) => { put("source", 0, 2, 0, every(6)); put("track", 0, 0, 0, E); for (let y = 0; y < 4; y++) put("lift", 1, y, 0, E); road(put, 2, 3, 3, 0, EAST); put("wall", 4, 3, 0); for (let y = 0; y < 3; y++) put("wall", 4, y, 0); }],

  ["Pushed back one cell, then it rolls on again", (put) => { put("source", 0, 2, 0, every("once")); road(put, 0, 3, 0, 0, EAST); put("bumper", 4, 0, 0); }],
  ["Full, so the source turns red", (put) => { put("source", 0, 2, 0, every(4)); road(put, 0, 3, 0, 0, EAST); put("wall", 4, 0, 0); }],
  ["The longest wait goes first", (put) => { put("source", 0, 2, 0, every(3)); road(put, 0, 1, 0, 0, EAST); put("source", 4, 2, 0, every(3)); road(put, 3, 4, 0, 0, WEST); put("track", 2, 0, 0, S); put("drain", 2, 0, 1); }],
  ["It tips shut. The plate opens it again", (put, tie) => { put("source", 0, 2, 0, every(5)); put("track", 0, 0, 0, E); const g = put("gate", 1, 0, 0, W); put("track", 2, 0, 0, E); tie(put("plate", 3, 0, 0, E), g); put("drain", 4, 0, 0); }],

  ["Near or far, a cord takes one beat", (put, tie) => { put("source", 0, 2, 0, every(8)); put("track", 0, 0, 0, E); const p = put("plate", 1, 0, 0, E); put("drain", 2, 0, 0); tie(p, put("lamp", 1, 0, -1)); tie(p, put("lamp", 5, 0, -1)); }],
  ["Two pulls in one beat cancel out", (put, tie) => { const p = [0, 3].map((x) => { put("source", x, 2, 0, every(8)); put("track", x, 0, 0, E); const q = put("plate", x + 1, 0, 0, E); put("drain", x + 2, 0, 0); return q; }), l = put("lamp", 2, 0, -1); for (const q of p) tie(q, l); }],
  ["Nothing gets through a wall or a lid", (put) => { put("source", 1, 3, 0, every("once")); put("wall", 1, 0, 0); put("source", 3, 3, 0, every("once")); put("source", 3, 0, 0, every("cord")); }],
  ["The spot is full, so it lands on top", (put) => { put("source", 3, 3, 0, every("once")); put("wall", 3, 0, 0); put("source", 0, 2, 0, every("once")); put("pad", 0, 0, 0, { tx: 3, ty: 1, tz: 0 }); }],

  ["Head-on, both bounce back", (put) => { put("source", 0, 2, 0, every(80)); put("track", 0, 0, 0, E); put("source", 5, 2, 0, every(80)); put("track", 5, 0, 0, W); }],
  ["At 90 degrees, they trade directions", (put) => { put("source", 0, 2, 0, every(80)); put("track", 0, 0, 0, E); put("source", 2, 2, -2, every(80)); put("track", 2, 0, -2, S); }],
  ["A wall stops it", (put) => { put("source", 0, 2, 0, every(80)); put("track", 0, 0, 0, E); put("wall", 4, 0, 0); }],
  ["Pushers keep sending it back", (put) => { put("source", 1, 3, 0, every(80)); put("track", 1, 1, 0, E); put("bumper", 4, 0, 0); put("bumper", 1, 0, 0); }],
];
export function gym() {
  const d = new Design(), across = 8;
  let z = 0;
  GYM.forEach(([text, build], i) => {
    const col = i % 4, row = Math.floor(i / 4), x0 = col * across - 14;
    if (i && !col) z += row > 1 ? 7 : 6;
    build((kind, x, y, dz, props) => d.add(kind, x0 + x, y, z - 9 + dz, props), (a, b) => d.toggleCord(a.id, b.id));
    d.add("label", x0 + 2, 0, z - 9 + 2, { text });
  });
  return d;
}

export const EXAMPLES = [
  { id: "counter", name: "Counter", tip: "counts in binary with one marble", make: () => counter(), hint: "One marble, counting in binary. Add up the signs in front of the lit lamps." },
  { id: "adder", name: "Adder", tip: "adds two numbers you set with switches", make: () => adder(), hint: "Click the switches to set A and B, then click Go. The lit lamps add up to the answer." },
  { id: "multiplier", name: "Multiplier", tip: "multiplies by adding over and over", make: () => multiplier(), hint: "Counts A down to nothing, adding B each time. The lamps end up at A × B." },
  { id: "marble-counter", name: "Counter, no cords", tip: "counts with marbles alone, no cords or lamps", make: () => marbleCounter(), hint: "Every second marble rolls on to the next lever. Add up the numbers with a raised flag." },
  { id: "marble-adder", name: "Adder, no cords", tip: "adds the marbles you drop, no cords or switches", make: () => marbleAdder(), first: (d) => jars(d, 5, 3), hint: "Click a jar to drop a marble. Add up the numbers with a raised flag. Restart clears it." },
  { id: "gym", name: "Gym", tip: "every odd case, side by side", make: () => gym(), hint: "Every odd case, each with a sign that says what happens and why." },
  { id: "yours", name: "Yours", tip: "a machine of your own, saved as you build", make: () => new Design(), hint: "" },
];
