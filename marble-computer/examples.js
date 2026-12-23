// The machines you can open from the top of the page. Each one is an ordinary design, built here
// with a few loops instead of by hand.
import { Design, EAST, SOUTH, WEST, NORTH } from "./engine.js";
import { gates } from "./gates.js";

// what each column is worth, on a sign in front of its part
const worth = (d, parts, y, z) => parts.forEach((p, i) => d.add("label", p.x, y, z, { text: String(1 << i) }));

// A row of flippers holding a number, ones on the right. The first marble turns a flipper green and
// leaves at the front. The second turns it back to red and leaves at the back, where the track takes it
// around to the next flipper, worth twice as much. That's the carry.
export function counter(bits = 5) {
  const d = new Design(), end = -2 * bits, flippers = [];
  for (let i = 0; i < bits; i++) {
    const x = -2 * i;
    flippers.push(d.add("lever", x, 1, 0, { dir: SOUTH }));
    d.add("track", x, 1, -1, { dir: WEST });
    d.add("track", x - 1, 1, -1, { dir: SOUTH });
    d.add("track", x - 1, 1, 0, { dir: WEST });
  }
  // used marbles roll to the drain, and so does the carry out of the last flipper
  for (let x = 0; x > end; x--) d.add("track", x, 0, 1, { dir: WEST });
  d.add("track", end, 0, 1, { dir: NORTH });
  d.add("drain", end, 0, 0);
  worth(d, flippers, 0, 2);
  d.add("source", 0, 4, 0, { every: 16 });
  return d;
}

export const marbleCounter = counter;   // (its name in the grooved track mocks)

// A marble is a digit that's on, and no marble is one that's off. Each column has a stopper for its digit
// of the sum. It keeps one marble. When a second one comes it lets both go, and the flipper behind it sends
// one on to the next column, worth twice as much, and the other down the drain. It doesn't matter in what
// order they come. The two rows of jars are the two numbers, and a jar that's off drops nothing.
export function adder(a = 5, b = 3, bits = 3) {
  const d = new Design(), stoppers = [], rows = [[a, 3, -4], [b, 2, -2]];
  for (let i = 0; i <= bits; i++) {
    const x = -2 * i;
    stoppers.push(d.add("stopper", x, 0, 0, { dir: WEST }));
    if (i < bits) {
      d.add("lever", x - 1, 0, 0, { dir: NORTH, on: false });
      d.add("drain", x - 1, 0, 1);
      d.add("track", x - 1, 0, -1, { dir: WEST });
      for (let z = -4; z < 0; z++) d.add("track", x, 0, z, { dir: SOUTH });
      for (const [n, y, z] of rows) { d.add("source", x, y, z, (n >> i) & 1 ? { every: "once" } : { every: "once", off: true }); d.add("label", x, y + 1, z, { text: String(1 << i) }); }
    } else { d.add("track", x, 0, -1, { dir: SOUTH }); d.add("drain", x - 1, 0, 0); }   // (it never fills up twice)
  }
  worth(d, stoppers, 0, 2);
  const left = -2 * bits - 1;
  d.add("label", left + 1, 3, -4, { text: "A" });
  d.add("label", left + 1, 2, -2, { text: "+ B" });
  d.add("label", left - 1, 0, 2, { text: "= Sum" });
  return d;
}

// Every case that isn't obvious, each on its own with a sign in front. Each one is a function that builds
// it with `put(kind, x, y, z, props)`, measured from the left end of its own spot. The third thing is where its sign goes, if not right in front.
const E = { dir: EAST }, W = { dir: WEST }, S = { dir: SOUTH }, N = { dir: NORTH }, every = (n) => ({ every: n });
const road = (put, from, to, y, z, dir, kind = "track") => { for (let x = from; x <= to; x++) put(kind, x, y, z, { dir }); };
export const GYM = [
  ["Marbles speed up as they fall", (put) => { put("source", 0, 9, 0, every(12)); put("drain", 0, 0, 0); put("source", 3, 9, 0, every(12)); put("track", 3, 7, 0, E); put("drain", 4, 0, 0); }],
  ["The V is full. The next ones wait on top", (put) => { put("source", 1, 3, 0, every(4)); put("ramp", 1, 0, 0, E); put("ramp", 2, 0, 0, W); }],
  ["The panel pushes it out", (put) => { put("source", 0, 2, 0, every(6)); put("track", 0, 0, 0, E); for (let y = 0; y < 4; y++) put("lift", 1, y, 0, E); put("track", 2, 3, 0, E); put("drain", 3, 0, 0); }],
  ["No way out, so the whole lift stops", (put) => { put("source", 0, 2, 0, every(6)); put("track", 0, 0, 0, E); for (let y = 0; y < 4; y++) put("lift", 1, y, 0, E); road(put, 2, 3, 3, 0, EAST); put("wall", 4, 3, 0); for (let y = 0; y < 3; y++) put("wall", 4, y, 0); }],

  ["Pushed back one cell, then it rolls on again", (put) => { put("source", 0, 2, 0, every("once")); road(put, 0, 3, 0, 0, EAST); put("bumper", 4, 0, 0); }],
  ["Full, so the source turns red", (put) => { put("source", 1, 1, 0, every(2)); road(put, 1, 2, 0, 0, EAST); put("wall", 3, 0, 0); }],
  ["The longest wait goes first", (put) => { put("source", 0, 2, 0, every(3)); road(put, 0, 1, 0, 0, EAST); put("source", 4, 2, 0, every(3)); road(put, 3, 4, 0, 0, WEST); put("track", 2, 0, 0, S); put("drain", 2, 0, 1); }],
  ["It tips over behind the first one, and now it's shut", (put) => { put("source", 0, 2, 0, every(5)); put("track", 0, 0, 0, E); put("gate", 1, 0, 0, W); put("track", 2, 0, 0, E); put("drain", 3, 0, 0); }],

  ["Dropped on, it stays the way it is", (put) => { put("source", 1, 3, 0, every(8)); put("gate", 1, 0, 0, E); put("track", 2, 0, 0, E); put("drain", 3, 0, 0); }],
  ["Each marble turns it over for the next one", (put) => { put("source", 2, 3, 0, every(8)); put("lever", 2, 0, 0, W); put("drain", 1, 0, 0); put("drain", 3, 0, 0); }],
  ["Nothing gets through a wall or a lid", (put) => { put("source", 1, 3, 0, every("once")); put("wall", 1, 0, 0); put("source", 3, 3, 0, every("once")); put("source", 3, 0, 0, { every: "once", off: true }); }],
  ["It keeps one marble. A second sends both on", (put) => { put("source", 0, 2, 0, every(10)); put("track", 0, 0, 0, E); put("stopper", 1, 0, 0, E); road(put, 2, 3, 0, 0, EAST); put("drain", 4, 0, 0); }],

  ["Head-on, both bounce back", (put) => { put("source", 0, 2, 0, every(80)); put("track", 0, 0, 0, E); put("source", 5, 2, 0, every(80)); put("track", 5, 0, 0, W); }, [2, 4]],
  ["At 90 degrees, they trade directions", (put) => { put("source", 0, 2, 0, every(80)); put("track", 0, 0, 0, E); put("source", 2, 2, -2, every(80)); put("track", 2, 0, -2, S); }, [5, 4]],
  ["A wall stops it", (put) => { put("source", 0, 2, 0, every(80)); put("track", 0, 0, 0, E); put("wall", 4, 0, 0); }, [2, 4]],
  ["Pushers keep sending it back", (put) => { put("source", 1, 3, 0, every(80)); put("track", 1, 1, 0, E); put("bumper", 4, 0, 0); put("bumper", 1, 0, 0); }, [0, 4]],
];
export function gym() {
  const d = new Design(), across = 8;
  let z = 0;
  GYM.forEach(([text, build, at = [2, 2]], i) => {
    const col = i % 4, row = Math.floor(i / 4), x0 = col * across - 14;
    if (i && !col) z += row > 2 ? 8 : row > 1 ? 7 : 6;
    build((kind, x, y, dz, props) => d.add(kind, x0 + x, y, z - 9 + dz, props));
    d.add("label", x0 + at[0], 0, z - 9 + at[1], { text });
  });
  return d;
}

export const EXAMPLES = [
  { id: "marble-counter", name: "Counter", tip: "counts marbles in binary", make: () => counter(), hint: "Every second marble rolls on to the next Flipper. Add up the signs of the green ones." },
  { id: "marble-adder", name: "Adder", tip: "adds two numbers you pick with light bulbs", make: () => adder(), hint: "Click the bulbs to pick A and B. Then add up the signs of the Stoppers with a marble in them." },
  { id: "gates", name: "Logic Gates", tip: "every logic gate, and a full adder", make: () => gates(), hint: "Click the bulbs to change what goes in. A marble in the Stopper means yes." },
  { id: "gym", name: "Gym", tip: "every odd case, side by side", make: () => gym(), hint: "Every odd case, each with a sign that says what happens and why." },
  { id: "yours", name: "Yours", tip: "a machine of your own, saved as you build", make: () => new Design(), hint: "" },
];
// machines that were here before. A tab for one only shows if you had changed it, and it still runs.
export const OLD_EXAMPLES = [["counter", "Old Counter"], ["adder", "Old Adder"], ["multiplier", "Old Multiplier"]].map(([id, name]) => ({ id, name, tip: "your version from before cords and lamps went away", hint: "", old: true }));
