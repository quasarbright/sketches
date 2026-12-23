// What each mock shows. A scene builds a design, and may run some marbles through the mock's own physics.
import { Design, Sim, EAST as E, SOUTH as S, WEST as W, NORTH as N } from "../../engine.js";
import { marbleCounter, adder as todaysAdder } from "../../examples.js";
import { DIP } from "./sizes.js";
import { through } from "./physics.js";
import { gate, adder, machine } from "../gates/holes.js";

const cells = (...c) => through(c);
const rest = (...c) => Object.assign(through(c), { stop: true });   // it ends in a hole
const run = (a, b, z) => { const o = []; for (let x = a; a < b ? x <= b : x >= b; x += Math.sign(b - a)) o.push([x, z]); return o; };
const down = (x, a, b) => { const o = []; for (let z = a; a < b ? z <= b : z >= b; z += Math.sign(b - a)) o.push([x, z]); return o; };
const kit = () => {
  const d = new Design(), at = (k, x, z, p = {}, y = 0) => d.add(k, x, y, z, p);
  return { d, at, plain: (x, z, ...ways) => at("track", x, z, { plain: true, ways }), boost: (x, z, dir, ...from) => at("track", x, z, { dir, ways: [dir, ...from] }), plus: (x, z, arms = 4) => at("turnstile", x, z, { arms }) };
};
// the wheel in the middle, the lane that turns it on the right, and a marble waiting back left
function release(arms) {
  const { d, boost, at, plus } = kit(), up = down(1, 4, -4);
  for (let z = 4; z > -4; z--) boost(1, z, N, S);
  at("drain", 1, -4, { ways: [S] });
  plus(0, 0, arms);
  if (arms === 2) {   // two arms only reach the corners they're about to sweep: front left, for this lane
    at("hole", -1, 1, { ways: [W, S] }); boost(-2, 1, E, W); boost(-3, 1, E); boost(-1, 2, S, N); boost(-1, 3, S, N); at("drain", -1, 4, { ways: [N] });
    return { d, up, out: down(-1, 1, 4), wait: cells([-3, 1], [-2, 1], [-1, 1]) };
  }
  at("hole", -1, -1, { ways: [N, W] }); boost(-1, -2, S, N); boost(-1, -3, S);
  boost(-2, -1, W, E); boost(-3, -1, S, E); for (const z of [0, 1, 2]) boost(-3, z, S, N); at("drain", -3, 3, { ways: [N] });
  return { d, up, out: [[-1, -1], [-2, -1], [-3, -1], ...down(-3, 0, 3)], wait: cells([-1, -3], [-1, -2], [-1, -1]) };
}
export const SCENES = {
  parts: { name: "Parts", title: "Track is a block with a groove", says: "Plain wood is track: a marble keeps its own direction. Green is boosted track: it drives marbles along the arrows.", yaw: -0.5, pitch: 0.82, make() {
    const { d, at, plain, boost } = kit();
    boost(-5, -2, E); boost(-4, -2, E, W); boost(-3, -2, S, W); boost(-3, -1, S, N); boost(-3, 0, E, N); boost(-2, 0, E, W);
    plain(-1, 0, E, W); plain(0, 0, E, W, N, S); plain(1, 0, E, W); plain(0, 1, N, S); plain(0, -1, S, N); plain(0, 2, N, S);
    for (const x of [2, 3, 4]) for (const z of [-1, 0, 1]) at("floor", x, z);
    at("wall", 5, 0); at("wall", 5, 1); at("wall", 5, -1);
    d.add("ramp", -1, 0, -4, { dir: E }); d.add("track", -2, 1, -4, { dir: E, ways: [E] }); boost(0, -4, E, W); boost(1, -4, E, W); at("drain", 2, -4, { ways: [W] });
    at("hole", -4, 1); boost(-5, 1, E);
    return { d, still: [[-4.1, -2], [0, 1.2], [3, 0.4], [-4, 1, -DIP], [1, -4]], tags: [["Boosted track", -4, 0.35, -1.1], ["Track", -1, 0.35, 0.7], ["Crossing", 0, 0.35, 2.75], ["Floor", 3, 0.2, 1.75], ["Wall", 5, 0.7, 1.8], ["Ramp", -1, 1.5, -4.6], ["Hole", -4.2, 0.35, 1.8], ["Drain", 2, 0.35, -5.1]] };
  } },
  arrows: { name: "Arrows on top", title: "Arrows on top, like the lift", says: "Boosted track, a lift and a Flipper side by side. The Flipper's green is brighter, and has a pale stripe.", yaw: -0.5, pitch: 0.8, make: () => greens() },
  holes: { name: "Hole and drain", title: "A hole keeps a marble, a drain swallows it", zoom: 0.95, says: "The hole is a flat piece of floor. A marble sits in it until something shoves it, and leaves the way it was shoved.", yaw: 0, pitch: 1.05, make() {
    const { at, boost, d } = kit(), still = [];
    [-2, 1].forEach((z, i) => {
      boost(-5, z, E); at("hole", -4, z); boost(-3, z, E, W);
      for (const x of [-1, 0, 1]) at(x ? "floor" : "hole", x, z);
      boost(3, z, E); at("drain", 4, z, { ways: [W] });
      if (i) still.push([-4, z, -DIP], [0, z, -DIP], [4.02, z, -0.3]);
    });
    return { d, still, tags: [["Hole, empty", -4, 0.3, -1.1], ["Holding a marble", -4, 0.3, 1.9], ["In a floor", 0, 0.3, -1.1], ["In a floor, full", 0, 0.3, 1.9], ["Drain", 4, 0.3, -1.1], ["Swallowing one", 4, 0.3, 1.9]] };
  } },
  plus: { name: "Plus turnstile", title: "One marble lets another one go", says: "The marble on the right pushes an arm. A quarter turn later, the back arm shoves the waiting marble out of its hole.", yaw: -0.35, pitch: 0.95, long: 15, make() {
    const { d, up, out, wait } = release(4);
    return { d, machine: { wheels: [{ x: 0, z: 0 }], holes: [[-1, -1]], marbles: [{ path: wait, drive: 1, then: [cells(...out)] }, { path: cells(...up), drive: 1, start: 2.6 }] } };
  } },
  minus: { name: "Minus turnstile", title: "Two arms: one turn, then the way is open", says: "The first marble turns it and lets the waiting one go. That leaves no arm in the way, so the second marble rolls past.", yaw: -0.35, pitch: 0.95, long: 15, make() {
    const { d, up, out, wait } = release(2);
    return { d, machine: { wheels: [{ x: 0, z: 0, arms: 2 }], holes: [[-1, 1]], marbles: [{ path: wait, drive: 1, then: [cells(...out)] }, { path: cells(...up), drive: 1, start: 2.6 }, { path: cells(...up), drive: 1, start: 7.5 }] } };
  } },
  blocked: { name: "What blocks it", title: "A turnstile needs its 9 cells to itself", says: "Arms pass over track, floor, holes and drains. Whatever is in the way pulses red, and the turnstile can't go there.", yaw: 0, pitch: 0.95, zoom: 1.03, long: 19.2, make() {
    const { d, at, plain, plus } = kit(), bad = new Set();
    for (const [i, x] of [-9, -4, 1, 6].entries()) {
      plus(x, 0); for (const z of [-1, 0, 1]) plain(x - 1, z, N, S); at("hole", x + 1, -1);
      if (i === 1) bad.add(at("wall", x + 1, 1).id);
      if (i === 2) bad.add(at("bumper", x + 1, 1).id);
      if (i === 3) bad.add(plus(x + 2, 1).id);
    }
    return { d, bad, tags: [["Fits", -9, 0.3, 2.2], ["Wall in the way", -4, 0.3, 2.2], ["Pusher in the way", 1, 0.3, 2.2], ["Turnstile in the way", 7.2, 0.3, 3.2]] };
  } },
  floor: { name: "Floor", title: "The floor is exact", says: "Head-on, both bounce straight back. Side by side, a marble keeps its line. The blueprint around it stays wild.", yaw: -0.4, pitch: 0.95, long: 9, make() {
    const { d, at, boost } = kit();
    for (let x = -3; x < 4; x++) for (const z of [-1, 0, 1]) at("floor", x, z);
    boost(-4, 0, E, W); boost(-5, 0, E); boost(4, 0, W, E); boost(5, 0, W); boost(-4, 1, E); at("wall", 4, 1); at("wall", 4, -1); at("wall", -4, -1);
    const on = (s) => (p) => (Math.abs(p[0]) > 3.5 ? s : 0);
    return { d, machine: { marbles: [{ path: cells(...run(-5, 5, 0)), on: on(1) }, { path: cells(...run(5, -5, 0)), on: on(1) }, { path: cells(...run(-4, 3, 1)), on: on(1), drive: 0 }], ends: true } };
  } },
  not: { name: "NOT", title: "NOT, with a hole and a turnstile", says: "A marble waits in the hole every round. If A drops one, the wheel sends it left. If not, the next one bumps it out at the back.", yaw: -0.3, pitch: 0.95, zoom: 1.02, long: 22, make() {
    const { d, boost, at, plus } = kit(), turns = [1, 0], T = 8;
    for (let z = 4; z > 0; z--) { boost(1, z, N, S); boost(-1, z, N, S); } boost(1, 0, N, S); boost(-1, 0, N, S);
    for (const z of [-1, -2]) boost(1, z, N, S); at("drain", 1, -3, { ways: [S] });
    plus(0, 0); at("hole", -1, -1, { ways: [N, W, S] });
    for (const x of [-2, -3]) boost(x, -1, W, E); at("hole", -4, -1);
    for (const z of [-2, -3]) boost(-1, z, N, S); at("hole", -1, -4);
    const m = [];
    for (let r = 0; r <= turns.length; r++) {
      m.push({ path: cells(...down(-1, 4, -1)), drive: 1, start: r * T, then: [rest(...run(-1, -3, -1), [-4, -1]), rest(...down(-1, -1, -3), [-1, -4])] });
      if (turns[r]) m.push({ path: cells(...down(1, 4, -3)), drive: 1, start: r * T + 3 });
    }
    return { d, machine: { wheels: [{ x: 0, z: 0 }], holes: [[-1, -1], [-4, -1], [-1, -4]], marbles: m }, tags: [["A", 1, 0.3, 4.8], ["One every round", -1, 0.3, 4.8], ["A was on", -4, 0.3, -0.1], ["NOT A", -1, 0.3, -5.5]] };
  } },
  counter: { name: "Counter, new look", title: "The Counter with grooved track", says: "The same machine as today, with the same marbles in the same places.", yaw: -0.42, pitch: 0.6, long: 60, make: count },
  today: { name: "Counter, today", title: "The Counter today", says: "Track with walls, for comparison.", yaw: -0.42, pitch: 0.6, long: 60, today: true, make: count },
  gates: { name: "NOT, OR, AND", title: "A marble in the hole is a yes", says: "A is on and B is off. A hole keeps the first marble, and a second one bumps it out.", yaw: 0, pitch: 0.75, zoom: 0.9, long: 20, make: () => some([["NOT", -6], ["OR", 0], ["AND", 5]]) },
  more: { name: "NOR, NAND", title: "NOR and NAND are the opposites", says: "A is on and B is off. A marble that rolls past the back turns the wheel, and the wheel knocks the answer out.", yaw: 0, pitch: 0.75, zoom: 0.9, long: 24, make: () => some([["NOR", -4], ["NAND", 4]]) },
  xor: { name: "XOR, XNOR", title: "XOR and XNOR", says: "A is on and B is off. The Flipper sends one marble into the hole, and the next one past the back.", yaw: 0, pitch: 0.75, zoom: 0.9, long: 26, make: () => some([["XOR", -4], ["XNOR", 4]]) },
  adder: { name: "Adder, holes", title: "The Adder with holes: 5 + 3 = 8", says: "One Flipper, hole and turnstile for each digit. The marble that rolls past the back is the carry.", yaw: 0, pitch: 0.75, zoom: 0.9, long: 56, make: () => sum(5, 3) },
  adderNow: { name: "Adder, today", title: "The Adder today: 5 + 3 = 8", says: "One Stopper and Flipper for each digit.", yaw: 0, pitch: 0.75, zoom: 0.9, long: 50, today: true, make: () => ({ sim: todaysAdder(5, 3) }) },
};
// the Counter, with each number standing right behind its own Flipper
function count() {
  const d = marbleCounter(), signs = [...d.parts.values()].filter((p) => p.kind === "label"), flippers = [...d.parts.values()].filter((p) => p.kind === "lever");
  for (const s of signs) { const f = flippers.find((p) => p.x === s.x); d.move(s.id, f.x, f.y, f.z - 2); }
  return { sim: d };
}
function greens() {
  const { d, at, boost } = kit();
  boost(-4, 0, E); boost(-3, 0, E, W); boost(-2, 0, N, W); boost(-2, -1, E, S); boost(-1, -1, E, W); boost(-1, 0, E); boost(0, 0, E, W); boost(0, -1, E, W);
  for (let y = 0; y < 3; y++) d.add("lift", 1, y, -1, { dir: E });
  d.add("lever", 1, 0, 0, { dir: E, on: true }); boost(2, 0, E, W); boost(1, 1, E); boost(2, 1, E, W); d.add("lever", 3, 0, 1, { dir: E, on: false });
  boost(3, 0, E, W); boost(4, 0, S, W); at("track", 4, 1, { dir: S, ways: [S, N, W] }); at("drain", 4, 2, { ways: [N] });
  return { d, still: [[-3, 0], [-1, -1], [2, 1]], tags: [["Lift", 1, 3, -1], ["Flipper on green", 2.1, 1.0, 0], ["Flipper on red", 3, 0.3, 1.9], ["Boosted track", -3, 0.3, 0.8]] };
}
export function some(list, on = [true, false]) {
  const d = new Design();
  for (const [name, x] of list) {
    const out = gate(d, name, x, 0, on), front = d.at(out.x, 0, out.z + 1)?.kind === "drain" ? 2 : 1;
    d.add("label", out.x, 0, out.z + front, { text: "Answer" }); d.add("label", x + 1, 0, 4, { text: name });
  }
  return { d, machine: machine(d) };
}
export function sum(a, b) { const { d } = adder(a, b); return { d, machine: machine(d) }; }
