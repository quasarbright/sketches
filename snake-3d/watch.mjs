// Plans how the camera watches a tail crash: up close where the face shows, then out of the room without
// going through the snake.
import { HALF, RADIUS, vec } from "./game.mjs";

const { add, sub, dot } = vec;
const HEAD = 0.85;                   // room to leave for the head, which is wider than the body
const AWAY = 4;                      // how far off the bite is watched from
const DIRS = Array.from({ length: 120 }, (_, i) => { // spread evenly over a sphere
  const y = 1 - (2 * i + 1) / 120, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [r * Math.cos(a), y, r * Math.sin(a)];
});

/** A point along a curve from a to b that bends toward `via`. */
export const along = (a, via, b, t) => a.map((x, k) => x * (1 - t) ** 2 + 2 * via[k] * t * (1 - t) + b[k] * t * t);

/** body: points down the middle of the whole snake, tail: the same without the neck, head: the middle of
 *  the head. at, dir, over, side: the bite, which way the head faces, its top, and across it. far: where
 *  the camera ends up. */
export function planWatch({ body, tail, head, at, dir, over, side, far }) {
  const room = (p) => {
    let best = Math.hypot(...sub(p, head)) - HEAD;
    for (const b of body) best = Math.min(best, Math.hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2]) - RADIUS);
    return best;
  };

  // where the face shows: an eye looks out from each side of the head, a bit forward and up
  let seat = null;
  const nose = add(add(at, dir, -0.8), over, 0.35);
  let top = -Infinity;
  for (const way of DIRS) {
    const p = add(at, way, AWAY).map((x) => Math.min(HALF - 0.4, Math.max(0.4 - HALF, x))); // inside the room
    const d = sub(p, at), away = Math.hypot(...d);
    for (let k = 0; k < 3; k++) d[k] /= away;
    let gap = 1; // the nearest thing to the line of sight, leaving out the bite itself
    for (const b of body) {
      const q = sub(b, at), t = dot(q, d);
      if (Math.hypot(...q) > 1.4 && t > 0) gap = Math.min(gap, Math.hypot(...sub(q, d.map((x) => x * Math.min(t, away)))));
    }
    const face = Math.abs(dot(d, side)) * 0.8 + dot(d, over) * 0.35 + dot(d, dir) * 0.25;
    let open = 0.9; // the same for the line to the face, which the bitten tail itself can hide
    for (const b of tail) {
      const q = sub(b, nose), t = dot(q, d);
      if (t > 0) open = Math.min(open, Math.hypot(...sub(q, d.map((x) => x * t))));
    }
    const score = 3 * gap + 4 * open + 2.6 * face + 0.2 * d[1] - 2 * Math.max(0, Math.abs(d[1]) - 0.75) - 2.5 * Math.max(0, 3.4 - away);
    if (score > top) { top = score; seat = p; }
  }

  // bend the way out around whatever is in it
  const mid = add(seat, sub(far, seat), 0.5);
  let via = mid;
  top = -Infinity;
  for (const r of [0, 1.5, 3, 5, 8]) for (const d of r ? DIRS : [[0, 0, 0]]) {
    const v = add(mid, d, r);
    let gap = Infinity;
    for (let i = 0; i <= 24 && gap > -0.4; i++) gap = Math.min(gap, room(along(seat, v, far, i / 24)));
    const score = Math.min(gap, 0.7) * 10 - r * 0.35;
    if (score > top) { top = score; via = v; }
  }
  return { seat, via, room };
}
