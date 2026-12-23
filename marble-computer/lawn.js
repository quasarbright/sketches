// Marbles that have left the machine and roll around on the grass. They bump into parts and into each
// other, slow down and stop. They're only scenery: nothing on the grass can block a machine or get
// back into it, so a machine gives the same answer however many are lying around.
// It moves in beats like everything else, so pausing, stepping and copies all agree.
export const R = 0.22;
const STEPS = 12, DT = 1 / STEPS;
export const GRAVITY = 2;       // cells per beat, per beat; the same for falls, throws and bounces
const DRAG = 0.075;            // how much speed the grass takes, in cells per beat, per beat
const G = GRAVITY, BOUNCE = 0.3;
const MOST = 40, AGES = 64;   // how many can lie around, and for how many beats, before the oldest fades
export const FADE = 4;
const HALF = 0.485;
const SHOVE = 0.7;
const DIRS = [[0, 1], [1, 0], [-1, 0], [0, -1]];

export class Lawn {
  constructor() { this.balls = []; this.clacks = 0; this.shoves = []; }
  get moving() { return this.balls.some((b) => b.go || b.vx || b.vz || b.y || b.vy); }

  // a marble comes to the grass in cell (x, z), rolling the way `way`, or null if it dropped straight down.
  // It starts out `y` off the ground and falling at `drop`.
  add(design, id, x, z, way, y = 0, drop = 0) {
    const fell = y > 0 || drop > 0;
    const inside = design.at(x, 0, z), out = inside && inside.kind !== "label";
    let v = way && [...way], speed = fell ? 0.8 : 0.95;
    if (out) {
      // out from under a part, by a side that's clear
      const clear = (d) => { const p = design.at(x + d[0], 0, z + d[1]); return !p || p.kind === "label"; };
      const main = v && (Math.abs(v[0]) > Math.abs(v[1]) ? [Math.sign(v[0]), 0] : [0, Math.sign(v[1])]);
      v = main && clear(main) ? main : DIRS.find(clear) ?? null;
      speed = 0.6;
    } else {
      // no two land quite the same way
      const turn = way ? (((id * 0.618034) % 1) - 0.5) * (fell ? 0.7 : 0.12) : id * 2.39996;
      v ??= [1, 0];
      if (!way) speed = 0.16;
      v = [v[0] * Math.cos(turn) - v[1] * Math.sin(turn), v[0] * Math.sin(turn) + v[1] * Math.cos(turn)];
    }
    this.balls.push({ id, x: x + 0.5, z: z + 0.5, y, vx: 0, vz: 0, vy: -drop, go: v ? [v[0] * speed, v[1] * speed] : [0, 0], home: inside ? [x, z] : null, still: 0, fade: 0, path: [] });
  }

  step(design) {
    this.clacks = 0; this.shoves = [];
    this.balls = this.balls.filter((b) => b.fade < FADE);
    for (const b of this.balls) b.path = [b.x, b.y, b.z];
    for (let i = 0; i < STEPS; i++) { this.now = (i + 1) / STEPS; this.tick(design); }
    let over = this.balls.filter((b) => !b.fade).length - MOST;
    for (const b of this.balls) {
      b.still = b.vx || b.vz ? 0 : b.still + 1;
      if (b.fade || over-- > 0 || b.still > AGES) b.fade++;
    }
  }

  tick(design) {
    const all = this.balls;
    for (const b of all) {
      if (b.go && !b.y) { [b.vx, b.vz] = b.go; b.go = null; }   // it rolls off once it's down
      b.x += b.vx * DT; b.z += b.vz * DT;
      const v = Math.hypot(b.vx, b.vz), k = Math.max(0, v - DRAG * DT) / (v || 1);
      if (v * k < 0.012) b.vx = b.vz = 0; else { b.vx *= k; b.vz *= k; }
      if (b.y || b.vy) {
        b.y += b.vy * DT - (G / 2) * DT * DT; b.vy -= G * DT;
        if (b.y <= 0) { b.y = 0; b.vy = b.vy < -0.55 ? -b.vy * BOUNCE : 0; }
      }
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (Math.abs(a.y - b.y) > 0.35) continue;
      let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= 2 * R) continue;
      if (d < 1e-6) { dx = Math.cos(b.id * 2.4); dz = Math.sin(b.id * 2.4); d = 1; } else { dx /= d; dz /= d; }
      const push = Math.min((2 * R - (d === 1 ? 0 : d)) / 2, 0.03);   // eased apart, never snapped
      a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push;
      const hit = (a.vx - b.vx) * dx + (a.vz - b.vz) * dz;
      if (hit > 0) {
        const s = hit * 0.94;   // equal weights: the speed along the line between them changes hands
        a.vx -= s * dx; a.vz -= s * dz; b.vx += s * dx; b.vz += s * dz;
        if (hit > 0.12) this.clacks++;
      }
    }
    for (const b of all) { this.walls(design, b); b.path.push(b.x, b.y, b.z); }
  }

  // the panel a marble touched. At a corner, the one it's more in front of, if there's room for it.
  shove(design, p, dx, dz) {
    const ways = [[Math.sign(dx), 0, Math.abs(dx)], [0, Math.sign(dz), Math.abs(dz)]].sort((a, b) => b[2] - a[2]);
    const w = ways.find(([x, z, n]) => { const q = n > 1e-6 && design.at(p.x + x, 0, p.z + z); return n > 1e-6 && (!q || q.kind === "label"); });
    if (w) this.shoves.push({ id: p.id, side: w[0] > 0 ? 0 : w[1] > 0 ? 1 : w[0] < 0 ? 2 : 3, at: this.now, age: 0 });
  }

  walls(design, b) {
    if (b.go) return;
    const x0 = Math.floor(b.x - R), x1 = Math.floor(b.x + R), z0 = Math.floor(b.z - R), z1 = Math.floor(b.z + R);
    if (b.home && (b.home[0] < x0 || b.home[0] > x1 || b.home[1] < z0 || b.home[1] > z1)) b.home = null;   // it's all the way out
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const p = design.at(x, 0, z);
      if (!p || (b.home && x === b.home[0] && z === b.home[1])) continue;
      const h = p.kind === "label" ? 0.2 : HALF, cx = x + 0.5, cz = z + 0.5;
      const qx = Math.min(cx + h, Math.max(cx - h, b.x)), qz = Math.min(cz + h, Math.max(cz - h, b.z));
      let dx = b.x - qx, dz = b.z - qz, d = Math.hypot(dx, dz);
      if (d >= R) continue;
      if (d < 1e-6) {   // something was built on top of it: out by the nearest side
        const ax = h - Math.abs(b.x - cx), az = h - Math.abs(b.z - cz);
        if (ax < az) { dx = Math.sign(b.x - cx) || 1; dz = 0; d = -ax; } else { dx = 0; dz = Math.sign(b.z - cz) || 1; d = -az; }
      } else { dx /= d; dz /= d; }
      b.x += dx * (R - d); b.z += dz * (R - d);
      const v = b.vx * dx + b.vz * dz;
      if (v >= 0) continue;
      const k = p.kind === "bumper" ? 2 : 1, off = k * v - (k === 2 ? Math.max(0, SHOVE + v) : 0);
      b.vx -= off * dx; b.vz -= off * dz;   // only a pusher sends it back, and never slower than SHOVE
      if (k === 2) this.shove(design, p, dx, dz); else if (v < -0.12) this.clacks++;
    }
  }
}
// where one is, `t` of the way through the beat: [x, height, z]
export function ballAt(b, t) {
  const f = Math.min(0.99999, Math.max(0, t)) * STEPS, i = Math.floor(f), u = t >= 1 ? 1 : f - i, p = b.path;
  return [0, 1, 2].map((k) => p[i * 3 + k] + (p[i * 3 + 3 + k] - p[i * 3 + k]) * u + (k === 1 ? R : 0));
}
