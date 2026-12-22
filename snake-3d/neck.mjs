// Bends the neck to follow the head when it bites (inverse kinematics: the end is put where it has to
// be, and the joints behind it work out how to get there).
import { STEP, HALF, RADIUS, vec, tailPoint, lastIndex, endOf } from "./game.mjs";

const { add, sub, dot, cross, unit } = vec;
const LONG = 5;                      // how much of the neck can move
const LEAD = 6;                      // (fewer if the neck is short) the last few joints are inside the back of the head, so they point its way

/** For a snake that ran into its tail at `biteArc`. The function it returns takes where the end of
 *  the neck is, which way it points and which way is up, and gives the points of the bent neck. */
export function bendNeck(g, biteArc) {
  const last = lastIndex(g);
  // the bitten spot stays put, so a tight curl has less neck to work with
  const from = Math.min(last - 8, Math.max(g.base + 1, Math.ceil(endOf(g) / STEP) + 2, last - Math.round(LONG / STEP), Math.ceil(biteArc / STEP) + 3));
  const path = [];
  for (let i = from; i <= last; i++) path.push(tailPoint(g, i));
  path.push({ p: g.pos, up: g.up });
  const joints = path.map((q) => [...q.p]), n = joints.length, lead = Math.min(LEAD, Math.floor((n - 3) / 3));
  const others = []; // the rest of the snake, to stay out of
  for (let i = Math.max(g.base, Math.floor(endOf(g) / STEP)); i < from - 8; i += 2) {
    const q = tailPoint(g, i).p;
    if (Math.hypot(...sub(q, g.pos)) < LONG + 2) others.push(q);
  }
  let started = false;
  return (tip, fwd, up, rounds) => {
    for (let round = started ? 14 : Math.max(14, rounds); round > 0; round--) {
      for (let k = 0; k <= lead; k++) joints[n - 1 - k] = add(tip, fwd, -k * STEP);
      // even out the bends
      for (let i = 2; i < n - 1 - lead; i++) for (let a = 0; a < 3; a++) {
        joints[i][a] += 0.3 * ((joints[i - 1][a] + joints[i + 1][a]) / 2 - joints[i][a]);
      }
      // keep each piece close to its own length (a snake can bunch up a little), from both ends
      for (const way of [1, -1]) for (let k = 1; k < n; k++) {
        const i = way > 0 ? k : n - 1 - k, j = i - way, d = sub(joints[i], joints[j]), l = Math.hypot(...d) || 1e-6;
        const fixed = i < 2 || i >= n - 1 - lead, right = Math.min(STEP * 1.12, Math.max(STEP * 0.72, l));
        if (!fixed && l !== right) joints[i] = add(joints[i], d, (right / l - 1) * 0.5);
      }
      for (let i = 2; i < n - 1 - lead; i++) {
        for (const q of others) {
          const d = sub(joints[i], q), l2 = dot(d, d), room = 2 * RADIUS;
          if (l2 < room * room && l2 > 1e-6) joints[i] = add(joints[i], d, 0.5 * (room / Math.sqrt(l2) - 1));
        }
        joints[i] = joints[i].map((x) => Math.min(HALF - RADIUS, Math.max(RADIUS - HALF, x)));
      }
    }
    started = true;
    // carry "up" along the neck without twisting, then add the twist the head needs a bit at a time
    const ways = joints.map((p, i) => unit(i < n - 1 ? sub(joints[i + 1], p) : fwd));
    const flat = (v, w) => unit(add(v, w, -dot(v, w)));
    const ups = [flat(path[0].up, ways[0])];
    for (let i = 1; i < n; i++) ups.push(flat(ups[i - 1], ways[i]));
    const end = flat(up, ways[n - 1]), twist = Math.atan2(dot(cross(ups[n - 1], end), ways[n - 1]), dot(ups[n - 1], end));
    const points = joints.map((p, i) => {
      const t = i / (n - 1), a = twist * t * t * (3 - 2 * t);
      return { p, up: add(ups[i].map((x) => x * Math.cos(a)), cross(ways[i], ups[i]), Math.sin(a)) };
    });
    return { from, points: points.slice(0, -1), tip: { p: tip, fwd, up } };
  };
}
