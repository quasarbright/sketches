// Bends the neck to follow the head when it bites (inverse kinematics: the end is put where it has to
// be, and the joints behind it work out how to get there).
import { STEP, HALF, RADIUS, vec, tailPoint, lastIndex, endOf } from "./game.mjs";

const { add, sub, dot, cross, unit } = vec;
const LONG = 5;                      // how much of the neck can move
const TIGHT = 0.55;                  // the smallest circle the neck should bend around
const LEAD = 4;                      // (fewer if the neck is short) the last few joints are inside the back of the head, so they point its way

/** The bent neck of a snake that ran into its tail at `biteArc`: tip is where the neck has to end, fwd
 *  and up are how the head sits on it. */
export function bendNeck(g, biteArc, tip, fwd, up) {
  const last = lastIndex(g);
  // the bitten spot stays put, so a tight curl has less neck to work with
  const from = Math.min(last - 8, Math.max(g.base + 1, Math.ceil(endOf(g) / STEP) + 2, last - Math.round(LONG / STEP), Math.ceil(biteArc / STEP) + 3));
  const path = [];
  for (let i = from; i <= last; i++) path.push(tailPoint(g, i));
  path.push({ p: g.pos, up: g.up });
  const n = path.length, lead = Math.min(LEAD, Math.floor((n - 3) / 3)), end = n - 1 - lead;
  const others = []; // the rest of the snake, to stay out of
  for (let i = Math.max(g.base, Math.floor(endOf(g) / STEP)); i < from - 8; i += 2) {
    const q = tailPoint(g, i).p;
    if (Math.hypot(...sub(q, g.pos)) < LONG + 2) others.push(q);
  }
  // Each joint moves by a share of what the head moves by, easing in along the neck, so the bend is
  // spread over all of it and the neck's own curves stay.
  const goal = (i) => sub(add(tip, fwd, (i - (n - 1)) * STEP), path[i].p);
  const away = goal(end), slope = sub(goal(end), goal(end + 1)).map((x) => -x * (end - 1));
  const moves = path.map((_, i) => {
    if (i >= end) return goal(i);
    const t = Math.max(0, i - 1) / (end - 1);
    return away.map((x, a) => x * t * t * (3 - 2 * t) + slope[a] * t * t * (t - 1));
  });
  const joints = path.map((q, i) => add(q.p, moves[i]));
  // then it's pushed out of the walls and the rest of the snake, smoothing the pushes as they add up
  for (let round = 0; round < 160; round++) {
    let touched = false;
    for (let i = 2; i < end; i++) {
      const was = joints[i];
      for (const q of others) {
        const d = sub(joints[i], q), l2 = dot(d, d), room = 2 * RADIUS;
        if (l2 < room * room && l2 > 1e-6) joints[i] = add(joints[i], d, 0.3 * (room / Math.sqrt(l2) - 1));
      }
      joints[i] = joints[i].map((x) => Math.min(HALF - RADIUS, Math.max(RADIUS - HALF, x)));
      // and round off a bend that's tighter than the body is thick
      const a = joints[i - 2], b = joints[Math.min(n - 1, i + 2)], mid = add(a, sub(b, a), 0.5), off = sub(mid, joints[i]), long = Math.hypot(...sub(b, a)) / 2;
      const most = (long * long) / (2 * TIGHT), l = Math.hypot(...off);
      if (l > most) joints[i] = add(joints[i], off, 0.5 * (1 - most / l));
      if (joints[i] === was || joints[i].every((x, a) => x === was[a])) continue;
      touched = true;
      moves[i] = sub(joints[i], path[i].p);
    }
    if (!touched) break;
    for (let k = 0; k < 6; k++) {
      const m = moves.map((v) => [...v]);
      for (let i = 2; i < end; i++) for (let a = 0; a < 3; a++) {
        moves[i][a] -= 0.06 * (m[i - 2][a] - 4 * m[i - 1][a] + 6 * m[i][a] - 4 * m[i + 1][a] + m[i + 2][a]);
      }
    }
    for (let i = 2; i < end; i++) joints[i] = add(path[i].p, moves[i]);
  }
  // carry "up" along the neck without twisting, then add the twist the head needs a bit at a time
  const ways = joints.map((p, i) => unit(i < n - 1 ? sub(joints[i + 1], p) : fwd));
  const flat = (v, w) => unit(add(v, w, -dot(v, w)));
  const ups = [flat(path[0].up, ways[0])];
  for (let i = 1; i < n; i++) ups.push(flat(ups[i - 1], ways[i]));
  const crown = flat(up, ways[n - 1]), twist = Math.atan2(dot(cross(ups[n - 1], crown), ways[n - 1]), dot(ups[n - 1], crown));
  const points = joints.map((p, i) => {
    const t = i / (n - 1), a = twist * t * t * (3 - 2 * t);
    return { p, up: add(ups[i].map((x) => x * Math.cos(a)), cross(ways[i], ups[i]), Math.sin(a)) };
  });
  return { from, points: points.slice(0, -1), tip: { p: tip, fwd, up } };
}
