// Plans how the camera watches the snake bite its tail: step out of the tail, swing around to where the
// face shows, then leave the room, without going through the snake on the way.
import { HALF, RADIUS, vec } from "./game.mjs";

const { add, sub, dot, unit } = vec;
const HEAD = 0.85;                   // room to leave for the head, which is wider than the body
const AWAY = 4.5;                    // how far off the bite is watched from
const DIRS = Array.from({ length: 120 }, (_, i) => { // spread evenly over a sphere
  const y = 1 - (2 * i + 1) / 120, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [r * Math.cos(a), y, r * Math.sin(a)];
});
const inside = (p, gap) => p.every((x) => Math.abs(x) < HALF - gap);

/** A point along a curve from a to b that bends toward `via`. */
export const along = (a, via, b, t) => a.map((x, k) => x * (1 - t) ** 2 + 2 * via[k] * t * (1 - t) + b[k] * t * t);

/** body: points down the middle of the snake, neck: the same for its bent neck, heads: where the head
 *  goes. eye: where you were, facing fwd. at, dir, over, side: the bite, which way the head faces, the
 *  top of the head, and across it. far: outside the room. */
export function planWatch({ body, neck, heads, eye, fwd, at, dir, over, side, far }) {
  const clear = (p, solid = body) => {
    let best = Infinity;
    for (const b of solid) best = Math.min(best, Math.hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2]) - RADIUS);
    return best;
  };
  const all = [...body, ...neck];
  const room = (p) => Math.min(clear(p, all), ...heads.map((h) => Math.hypot(...sub(p, h)) - HEAD));

  // the nearest place that's outside the tail, backward if possible
  let start = add(eye, fwd, -0.35), top = clear(start) > 0.3 ? Infinity : -Infinity;
  if (top < 0) for (const r of [0.4, 0.6, 0.9, 1.3, 1.8, 2.5]) for (const d of DIRS) {
    const p = add(eye, d, r), score = Math.min(0.45, clear(p)) * 6 - r - 0.4 * dot(d, fwd);
    if (inside(p, 0.15) && score > top) { top = score; start = p; }
  }

  // where the face shows: an eye looks out from each side of the head, a bit forward and up
  let seat = null;
  const nose = add(add(at, dir, -0.8), over, 0.35);
  top = -Infinity;
  for (const d of DIRS) {
    const p = add(at, d, AWAY), out = Math.max(...p.map(Math.abs)) - (HALF - 0.4);
    let gap = 1; // the nearest thing to the line of sight, leaving out the bite itself
    for (const b of all) {
      const q = sub(b, at), t = dot(q, d);
      if (Math.hypot(...q) > 1.4 && t > 0) gap = Math.min(gap, Math.hypot(...sub(q, d.map((x) => x * Math.min(t, AWAY)))));
    }
    const face = Math.abs(dot(d, side)) * 0.8 + dot(d, over) * 0.35 + dot(d, dir) * 0.25;
    let open = 0.9; // the same for the line to the face, which the bitten tail itself can hide
    for (const b of body) {
      const q = sub(b, nose), t = dot(q, d);
      if (t > 0) open = Math.min(open, Math.hypot(...sub(q, d.map((x) => x * t))));
    }
    const score = 3 * gap + 4 * open + 2.6 * face + 0.2 * d[1] - 2 * Math.max(0, Math.abs(d[1]) - 0.75) - 1.5 * Math.max(0, out);
    if (score > top) { top = score; seat = p; }
  }

  // bend each way there around whatever is in it
  const bend = (a, b, from) => {
    const mid = add(a, sub(b, a), 0.5);
    let via = mid, most = -Infinity;
    for (const r of [0, 1.5, 3, 5, 8]) for (const d of r ? DIRS : [[0, 0, 0]]) {
      const v = add(mid, d, r);
      let gap = Infinity;
      for (let i = from; i <= 24 && gap > -0.4; i++) gap = Math.min(gap, room(along(a, v, b, i / 24)));
      const score = Math.min(gap, 0.7) * 10 - r * 0.35;
      if (score > most) { most = score; via = v; }
    }
    return via;
  };
  return { start, seat, viaIn: bend(start, seat, 1), viaOut: bend(seat, far, 0), room };
}
