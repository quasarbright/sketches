// The rules of 3D Snake, with no drawing: a point flies through a cube, always forward, and leaves
// a thick tail along the path it took. You die when that point (the center of the screen) goes
// into a wall or into the tail, so a near miss that only clips the edge of your view is fine.

export const HALF = 6.5;           // the room is a cube from -HALF to HALF
export const RADIUS = 0.45;       // tail thickness
export const SPEED = 5.5;         // units a second
export const START_LENGTH = 5;
export const GROW = 7;            // how much longer each egg makes you
const GROW_RATE = 0.6;              // while growing, the end of the tail still moves, at 1 minus this of your speed
export const EAT_DISTANCE = 1.1;  // how close the center has to pass to an egg
export const WALL_MARGIN = 0.12;  // how close the eye gets before it counts as hitting the wall
export const STEP = 0.16;         // the path is stored as points this far apart
export const GAP = 1.4;           // the tail starts this far behind you, so a sharp turn can't hit your own neck
const SMOOTH = 4;                 // each stored point is averaged with this many on each side
const FRONT_ROUND = 0.6, TAPER = 4;
export const LUMPS = 10;           // how many swallowed eggs can show at once

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const spin = (v, axis, t) => { // rotate v about a unit axis it's perpendicular to
  const c = Math.cos(t), s = Math.sin(t), w = cross(axis, v);
  return [v[0] * c + w[0] * s, v[1] * c + w[1] * s, v[2] * c + w[2] * s];
};
export const vec = { add, sub, dot, cross, unit };

export function newGame(rng = Math.random) {
  const g = {
    // from one corner toward the opposite one, the longest way across
    pos: [1.8, 0, 1.8], fwd: unit([-1, 0, -1]), up: [0, 1, 0],
    s: 0,                 // distance traveled, counting the tail laid down before the start
    length: START_LENGTH, pending: 0,
    raw: [], base: 0,     // raw[k] is where you were (and which way was up) at distance (base + k) * STEP
    egg: null, score: 0, dead: null, rng,
  };
  const n = Math.ceil((START_LENGTH + GAP) / STEP);
  for (let i = 0; i <= n; i++) g.raw.push({ p: add(g.pos, g.fwd, -(n - i) * STEP), up: [0, 1, 0] });
  g.s = n * STEP;
  g.egg = add(add(g.pos, g.fwd, 6), [0.9, 0.8, -0.9]);
  return g;
}

// ---------- the tail as a curve ----------
export const frontOf = (g) => g.s - GAP;                       // where the tail starts, in distance traveled
export const endOf = (g) => g.s - GAP - g.length;              // where it ends
export const lastIndex = (g) => g.base + g.raw.length - 1;
/** Index of the newest point that won't move anymore (points near the head still get smoothed). */
export const settledIndex = (g) => lastIndex(g) - SMOOTH;

/** Point i of the tail's center line, smoothed so a flick of the mouse makes a bend, not a corner. */
export function tailPoint(g, i) {
  const k = i - g.base, w = Math.min(SMOOTH, k, g.raw.length - 1 - k);
  let x = 0, y = 0, z = 0, ux = 0, uy = 0, uz = 0, sum = 0;
  for (let j = -w; j <= w; j++) {
    const { p, up } = g.raw[k + j], m = w + 1 - Math.abs(j);
    x += p[0] * m; y += p[1] * m; z += p[2] * m;
    ux += up[0] * m; uy += up[1] * m; uz += up[2] * m;
    sum += m;
  }
  return { p: [x / sum, y / sum, z / sum], up: [ux, uy, uz] };
}

/** Tail thickness at a distance along the path: rounded at the front, pointed at the end. */
export function radiusAt(arc, front, end) {
  const f = Math.min(1, Math.max(0, (front - arc) / FRONT_ROUND));
  const t = Math.min(1, Math.max(0, (arc - end) / TAPER));
  return RADIUS * Math.sqrt(1 - (1 - f) ** 2) * (t > 0 ? 0.05 + 0.95 * Math.sin((t * Math.PI) / 2) : 0);
}
// the same thickness, for the vertex shader, plus lumps and dents that are only for show
export const RADIUS_GLSL = `
  float narrow(float s) {
    return s <= 0. ? 0. : .05 + .95 * sin(min(1., s / ${TAPER.toFixed(3)}) * 1.5707963);
  }
  // x: where the bite is, y: whether there is one, z: how hard it's squeezed
  uniform vec3 uBite;
  uniform vec2 uGulp[${LUMPS}]; // eggs on their way down, newest first: where each is, and how big a lump it makes
  float lump(float arc) {
    float k = 1. - uBite.z * exp(-pow((arc - uBite.x) / .4, 2.));
    for (int i = 0; i < ${LUMPS}; i++) if (uGulp[i].y > 0.) k += uGulp[i].y * exp(-pow((arc - uGulp[i].x) / .5, 2.));
    return k;
  }
  float radiusAt(float arc) {
    float f = clamp((uFront - arc) / ${FRONT_ROUND.toFixed(3)}, 0., 1.);
    return ${RADIUS.toFixed(3)} * sqrt(max(0., 1. - (1. - f) * (1. - f))) * narrow(arc - uEnd) * lump(arc);
  }
  // Where on the skin a ring is, counted back from the head, so the whole pattern always moves at
  // the snake's own speed (new length comes out at the tip). It advances faster where the tail is
  // thin, so the scales shrink with it and don't stretch.
  float skinFromTip(float s) {
    float sum = 0., d = clamp(s, 0., ${TAPER.toFixed(3)}) / 12.;
    for (int i = 0; i < 12; i++) sum += d / max(narrow((float(i) + .5) * d), .45);
    return sum + min(s, 0.) + max(s - ${TAPER.toFixed(3)}, 0.);
  }
  float skinAt(float arc) {
    return uEnd - uHead + ${TAPER.toFixed(3)} - skinFromTip(${TAPER.toFixed(3)}) + skinFromTip(arc - uEnd);
  }`;

function tailRange(g) {
  return [Math.max(g.base, Math.floor(endOf(g) / STEP)), Math.min(lastIndex(g), Math.ceil(frontOf(g) / STEP))];
}

/** Is this point inside the tail (or within extra of it)? */
export function insideTail(g, q, extra = 0) {
  const [lo, hi] = tailRange(g), front = frontOf(g), end = endOf(g), reach = RADIUS + extra + STEP;
  for (let i = lo; i < hi; i++) {
    const r = g.raw[i - g.base].p;
    if (Math.abs(r[0] - q[0]) > reach + 1 || Math.abs(r[1] - q[1]) > reach + 1 || Math.abs(r[2] - q[2]) > reach + 1) continue;
    const a = tailPoint(g, i).p, d = sub(tailPoint(g, i + 1).p, a), l = dot(d, d);
    const t = l ? Math.min(1, Math.max(0, dot(sub(q, a), d) / l)) : 0;
    const thick = radiusAt((i + t) * STEP, front, end);
    if (thick > 0 && Math.hypot(...sub(q, add(a, d, t))) < thick + extra) return true;
  }
  return false;
}

/** The spot on the tail nearest to a point, as a distance along the path. */
export function nearestOnTail(g, q) {
  const [lo, hi] = tailRange(g);
  let best = Infinity, arc = lo * STEP;
  for (let i = lo; i <= hi; i++) {
    const d = Math.hypot(...sub(tailPoint(g, i).p, q));
    if (d < best) { best = d; arc = i * STEP; }
  }
  return arc;
}

/** The nearest the tail comes to your eyes: how far its skin is, and which way it is, from -1 (left) to
 *  1 (right). The last stretch you flew doesn't count, so turning tightly isn't a near miss. */
export function besideTail(g, recent = 9) {
  const hi = Math.floor((g.s - recent) / STEP);
  let best = Infinity, way = null;
  for (let i = Math.max(g.base, Math.ceil(endOf(g) / STEP)); i <= hi; i += 2) {
    const d = sub(tailPoint(g, i).p, g.pos), l = Math.hypot(...d);
    if (l < best) { best = l; way = d; }
  }
  return { far: Math.max(0, best - RADIUS), side: way ? dot(way, cross(g.fwd, g.up)) / (best || 1) : 0 };
}

/** How far ahead the crosshair's line runs into the tail, up to `far` (Infinity if it doesn't). */
export function tailAhead(g, far, dir = g.fwd) {
  const [lo, hi] = tailRange(g), front = frontOf(g), end = endOf(g);
  let best = Infinity;
  for (let i = lo; i <= hi; i++) {
    const d = sub(g.raw[i - g.base].p, g.pos), t = dot(d, dir);
    if (t < 0 || t > far + RADIUS || t > best + RADIUS || dot(d, d) - t * t > 1) continue;
    const c = sub(tailPoint(g, i).p, g.pos), tc = dot(c, dir), off = dot(c, c) - tc * tc;
    const r = radiusAt(i * STEP, front, end);
    if (off < r * r) best = Math.min(best, Math.max(0, tc - Math.sqrt(r * r - off)));
  }
  return best <= far ? best : Infinity;
}

export const hitsWall = (p) => p.some((c) => Math.abs(c) > HALF - WALL_MARGIN);
/** Distance to the wall in a direction. */
export function wallAhead(p, dir) {
  let t = Infinity;
  for (let k = 0; k < 3; k++) if (Math.abs(dir[k]) > 1e-9) t = Math.min(t, (Math.sign(dir[k]) * HALF - p[k]) / dir[k]);
  return t;
}

// ---------- playing ----------
/** Turn from where you're looking: right, up and clockwise, in radians. */
export function turn(g, right, up, roll = 0) {
  g.fwd = spin(g.fwd, g.up, -right);
  const side = cross(g.fwd, g.up);
  g.fwd = spin(g.fwd, side, up);
  g.up = spin(g.up, side, up);
  if (roll) g.up = spin(g.up, g.fwd, roll);
  g.fwd = unit(g.fwd);
  g.up = unit(sub(g.up, g.fwd.map((c) => c * dot(g.up, g.fwd))));
}

/** Move forward for dt seconds. Returns "egg", "wall", "tail" or null. */
export function advance(g, dt, speed = SPEED) {
  let left = dt * speed, event = null;
  while (left > 1e-9 && !g.dead) {
    const next = (lastIndex(g) + 1) * STEP;
    const d = Math.min(left, next - g.s, STEP / 2);
    left -= d;
    g.pos = add(g.pos, g.fwd, d);
    g.s += d;
    const grown = Math.min(g.pending, d * GROW_RATE);
    g.pending -= grown;
    g.length += grown;
    if (next - g.s < 1e-6) { g.s = next; g.raw.push({ p: g.pos, up: g.up }); }
    if (hitsWall(g.pos)) g.dead = "wall";
    else if (insideTail(g, g.pos)) g.dead = "tail";
    else if (Math.hypot(...sub(g.egg, g.pos)) < EAT_DISTANCE) {
      g.score++;
      g.pending += GROW;
      placeEgg(g);
      event = "egg";
    }
  }
  const drop = Math.floor(endOf(g) / STEP) - g.base - SMOOTH - 2;
  if (drop > 400) { g.raw.splice(0, drop); g.base += drop; }
  return g.dead || event;
}

/** Put the egg somewhere random with no wall or tail around it, and not right in front of you. */
export function placeEgg(g) {
  const reach = HALF - 1.5;
  let best = null, room = 1.6;
  for (let i = 0; i < 400; i++) {
    const q = [0, 1, 2].map(() => (g.rng() * 2 - 1) * reach);
    if (i % 40 === 39) room *= 0.8; // a very full room: settle for less space
    if (Math.hypot(...sub(q, g.pos)) < 4 || insideTail(g, q, room)) continue;
    best = q;
    break;
  }
  g.egg = best || g.egg.map((c) => -c);
}

// ---------- the autopilot behind the start screen ----------
const LOOKS = [];
for (let i = 0; i < 90; i++) { // directions spread evenly over a sphere
  const y = 1 - (2 * i + 1) / 90, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  LOOKS.push([r * Math.cos(a), y, r * Math.sin(a)]);
}
export function autopilot(g, dt, rate = 4.5) {
  const toEgg = unit(sub(g.egg, g.pos)), FAR = 7;
  let aim = g.fwd, best = -Infinity;
  for (const d of [toEgg, g.fwd, ...LOOKS]) {
    const ahead = dot(d, g.fwd);
    if (ahead < -0.3) continue;
    const eggNear = Math.hypot(...sub(g.egg, g.pos));
    const clear = Math.min(FAR, wallAhead(g.pos, d), tailAhead(g, FAR, d));
    const need = d === toEgg ? Math.min(FAR, eggNear + 1.5) : FAR;
    const v = 2 * dot(d, toEgg) + ahead * 0.6 - 7 * Math.max(0, 1 - clear / need);
    if (v > best) { best = v; aim = d; }
  }
  const side = cross(g.fwd, g.up);
  const x = dot(aim, side), y = dot(aim, g.up), z = dot(aim, g.fwd), off = Math.atan2(Math.hypot(x, y), z);
  if (off < 1e-4) return;
  const a = Math.min(off, rate * dt), l = Math.hypot(x, y) || 1;
  turn(g, a * x / l, a * y / l);
}
