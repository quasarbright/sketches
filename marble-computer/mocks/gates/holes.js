// The Adder and every logic gate with no Stoppers: only track, floor holes, Flippers and turnstiles.
// A marble in the answer's hole is a yes.
//
//   A hole keeps the first marble. A second one bumps it out and takes its place, so exactly one always leaves:
//     OR    one hole, with a drain behind it.
//     AND   two holes in a row. The second only gets a marble if both jars drop one.
//   A turnstile empties a hole: a marble passing on the back lane turns it, and an arm shoves the waiting one out.
//     NOT   a marble always waits in the hole, and A knocks it out. NOR and NAND are an OR and an AND going past.
//   A Flipper in front of the turnstile sends the first marble into the hole and the second past the back.
//     XOR   and one column of an adder. The marble that goes past the back is the carry.
import { Design, KINDS, DIRS, EAST, WEST, SOUTH, NORTH } from "../../engine.js";
import { through } from "../groove/physics.js";
Object.assign(KINDS, { floor: {}, hole: {}, turnstile: {} });

const track = (d, x, z, dir) => d.add("track", x, 0, z, { dir });
const sign = (d, x, y, z, text) => d.add("label", x, y, z, { text });
// a jar over a track that takes its marble away
function jar(d, x, z, dir, name, on = true, over = track(d, x, z, dir)) { sign(d, x, 2, z, name); return d.add("source", x, 1, z, on ? { every: "once" } : { every: "once", off: true }); }

// A turnstile at (x, z) with the answer's hole at its front left corner and a lane along its back. Whatever
// takes the lane empties the hole. It comes out of the lane at (x - 2, z - 1).
function clearer(d, x, z) {
  for (const i of [1, 0, -1]) track(d, x + i, z - 1, WEST);
  d.add("turnstile", x, 0, z, { arms: 4 }); d.add("drain", x - 1, 0, z + 2);
  return d.add("hole", x - 1, 0, z + 1);
}
// The same with a Flipper at (x + 2, z), which marbles reach from the right. One goes into the hole along the
// front, and the next goes along the back. `first` is the way the first one goes.
function toggle(d, x, z, first = SOUTH) {
  const hole = clearer(d, x, z);
  d.add("lever", x + 2, 0, z, { dir: first });
  track(d, x + 2, z - 1, WEST);
  for (const i of [2, 1, 0]) track(d, x + i, z + 1, WEST);
  return hole;
}
// The two jars that feed that Flipper. A's marble rolls in from further back, so B's marble
// is out of the way by then. If they came one right behind the other, they'd push the turnstile opposite ways and jam.
const BACK = 4;
function feed(d, x, z, a, b, names = ["A", "B"]) {
  jar(d, x + 3, z, WEST, names[1], b);
  for (let i = 1; i < BACK; i++) track(d, x + 3, z - i, SOUTH);
  jar(d, x + 3, z - BACK, SOUTH, names[0], a);
}
export const GATES = { NOT: (a) => !a, AND: (a, b) => a && b, OR: (a, b) => a || b, XOR: (a, b) => a !== b, NAND: (a, b) => !(a && b), NOR: (a, b) => !(a || b), XNOR: (a, b) => a === b };
// One gate, about 7 wide and 4 deep. Gives back the hole with its answer.
export function gate(d, name, x, z, [a, b]) {
  const always = () => jar(d, x - 1, z + 1, null, "Always", true, out);   // right over the hole, so it drops in
  let out;
  if (name === "OR" || name === "AND") {
    jar(d, x + 1, z, WEST, "A", a); jar(d, x + 2, z, WEST, "B", b);
    const first = d.add("hole", x, 0, z);
    if (name === "OR") { out = first; d.add("drain", x - 1, 0, z); } else out = d.add("hole", x - 1, 0, z);
  } else if (name === "XOR" || name === "XNOR") {
    out = toggle(d, x, z, name === "XOR" ? SOUTH : NORTH);
    feed(d, x, z, a, b);
    d.add("drain", x - 2, 0, z - 1); if (name === "XNOR") always();
  } else {
    out = clearer(d, x, z); d.add("drain", x - 2, 0, z - 1); always();
    if (name === "NAND") d.add("hole", x + 2, 0, z - 1);
    const at = x + (name === "NAND" ? 3 : 2);
    jar(d, at, z - 1, WEST, "A", a); if (name !== "NOT") jar(d, at + 1, z - 1, WEST, "B", b);
  }
  if (d.at(out.x, 0, out.z + 1)) sign(d, out.x - 2, 0, out.z, "Answer"); else sign(d, out.x, 0, out.z + 1, "Answer");
  sign(d, x + 1, 0, z + 4, name);
  return out;
}
// Adds two numbers. Columns are 5 wide, and the marble that goes past the back of one is the next one's carry.
export function adder(a = 5, b = 3, bits = 3) {
  const d = new Design(), sums = [];
  for (let i = 0; i < bits; i++) {
    const x = -5 * i, on = (n) => !!((n >> i) & 1);
    sums.push(toggle(d, x, 0));
    feed(d, x, 0, on(a), on(b), [String(1 << i), String(1 << i)]);
    sign(d, x - 2, 0, 1, String(1 << i));
  }
  const x = -5 * bits + 1;   // the last carry is a digit of its own, in line with the others
  for (const i of [1, 2]) track(d, x + i, -1, WEST); track(d, x, -1, SOUTH); track(d, x, 0, SOUTH);
  sums.push(d.add("hole", x, 0, 1)); sign(d, x - 1, 0, 1, String(1 << bits));
  sign(d, x - 3, 0, 1, "= Sum"); sign(d, x + 5, 2, -BACK, "A"); sign(d, x + 5, 2, 0, "+ B");
  return { d, sums };
}

// ---------- running one in the mock's physics ----------
// Follows the parts from a cell until something has to be decided: a Flipper, a hole or a drain.
function walk(d, x, z, dir) {
  const cells = [[x, z]]; let p;
  for (let n = 0; n < 99; n++) {
    x += DIRS[dir][0]; z += DIRS[dir][1]; cells.push([x, z]); p = d.at(x, 0, z);
    if (p?.kind === "track") dir = p.dir;
    else if (p?.kind !== "floor") break;
  }
  if (!["lever", "hole", "drain"].includes(p?.kind)) throw Error(`a marble rolls off at ${x}, ${z}`);
  const path = through(cells); path.cells = cells;
  if (p.kind === "lever") path.lever = p.id;
  if (p.kind === "hole") path.then = () => ways(d, p);
  return path;
}
// the ways out of a hole: anywhere there's something to roll onto that isn't rolling in
const ways = (d, p) => [0, 1, 2, 3].flatMap((dir) => {
  const q = d.at(p.x + DIRS[dir][0], 0, p.z + DIRS[dir][1]);
  return q && ["track", "floor", "hole", "drain"].includes(q.kind) && !(q.kind === "track" && q.dir === (dir + 2) % 4) ? [walk(d, p.x, p.z, dir)] : [];
});
// dropped straight into a hole
const into = (d, p) => Object.assign(through([[p.x - 0.01, p.z], [p.x, p.z]]), { then: () => ways(d, p) });
export function machine(d) {
  const all = [...d.parts.values()], of = (k) => all.filter((p) => p.kind === k), at = (p) => [p.x, p.z];
  return {
    wheels: of("turnstile").map((p) => ({ x: p.x, z: p.z, arms: p.arms })), holes: of("hole").map(at),
    levers: new Map(of("lever").map((p) => [p.id, { lean: p.dir, out: (dir) => walk(d, p.x, p.z, dir) }])),
    marbles: of("source").filter((p) => !p.off).map((p) => ({ path: d.at(p.x, 0, p.z).kind === "hole" ? into(d, d.at(p.x, 0, p.z)) : walk(d, p.x, p.z, d.at(p.x, 0, p.z).dir), drive: 1, start: 1, falls: true })),
  };
}
export const full = (m, p) => m.marbles.filter((b) => !b.gone && Math.hypot(...[0, 1].map((i) => at(b)[i] - [p.x, p.z][i])) < 0.1).length;
const at = (b) => b.path.points[b.s < b.path.long / 2 ? 0 : b.path.points.length - 1];
