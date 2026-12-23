// The marble machine, with no drawing and no clock: a design (what's built) and a sim (what's
// happening), stepped one beat at a time. Everything is whole numbers on a 3D grid of cells, so
// the same machine always does the same thing. y is up and the floor is y = 0.
//
// In one beat a marble moves to a neighboring cell. The part it's in decides which:
//   nothing     falls, faster every beat (see step). At the bottom it rolls off over the grass and is out of the machine
//   track       rolls the way the track points
//   ramp        rolls the way the ramp points; it takes marbles from above, or off the cell
//               behind and above its high end
//   lever       rolls to the side the lever leans, then the lever flips
//   gate        a seesaw with one side down. A marble that drops on it rolls off the low side. One that
//               rolls in from the low side goes straight over and tips it. From the high side it's shut.
//   trigger     falls, and pulls its cord
//   tally       falls, and counts it
//   source      falls (and the source drops marbles of its own)
//   pad         thrown to the pad's landing cell
// Parts joined by cords act together: when a marble pulls the cord (by passing a lever or a
// trigger, or tipping a gate), every lever and gate on it flips, every source on it drops a marble, and every tally
// on it goes back to 0.
// Two marbles never share a cell. If two want the same one, whoever has waited longest goes first.

import { Lawn } from "./lawn.js";
import { throwPath } from "./motion.js";

// the four ways a part can point: +x, +z, -x, -z
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const EAST = 0, SOUTH = 1, WEST = 2, NORTH = 3;
export const opposite = (d) => (d + 2) % 4;

export const KINDS = {
  source: { cord: true }, track: { turns: true }, ramp: { turns: true }, lever: { turns: true, cord: true },
  gate: { turns: true, cord: true }, trigger: { cord: true }, pad: {}, tally: { cord: true }, label: {},
};
// what a marble can stand on; it falls through everything else
export const SOLID = new Set(["track", "ramp", "lever", "gate", "pad"]);
const CODE = { source: "s", track: "k", ramp: "r", lever: "l", gate: "g", trigger: "t", pad: "p", tally: "n", label: "a" };
const KIND = Object.fromEntries(Object.entries(CODE).map(([k, c]) => [c, k]));
const key = (x, y, z) => x + "," + y + "," + z;

export class Design {
  constructor() { this.parts = new Map(); this.cells = new Map(); this.cords = []; this.nextId = 1; this.version = 0; }

  at(x, y, z) { return this.parts.get(this.cells.get(key(x, y, z))); }

  // put a part in a cell, replacing what's there
  add(kind, x, y, z, props = {}) {
    const old = this.at(x, y, z);
    if (old) this.remove(old.id);
    const p = { id: this.nextId++, kind, x, y, z };
    if (KINDS[kind].turns) p.dir = EAST;
    if (kind === "source") p.every = 8;                       // beats between marbles; "once" and "cord" are the other modes
    if (kind === "pad") { p.tx = 0; p.ty = 4; p.tz = 0; }     // the landing cell, relative to the pad
    if (kind === "label") p.text = "";
    Object.assign(p, props);
    this.parts.set(p.id, p);
    this.cells.set(key(x, y, z), p.id);
    this.version++;
    return p;
  }
  remove(id) {
    const p = this.parts.get(id);
    if (!p) return;
    this.parts.delete(id);
    this.cells.delete(key(p.x, p.y, p.z));
    this.version++;
    this.cords = this.cords.filter(([a, b]) => a !== id && b !== id);
  }
  // move a part to a free cell; a pad's landing cell stays where it was
  move(id, x, y, z) {
    const p = this.parts.get(id);
    if (!p || y < 0 || this.at(x, y, z)) return false;
    this.cells.delete(key(p.x, p.y, p.z));
    if (p.kind === "pad") this.aim(p, p.x + p.tx, p.y + p.ty, p.z + p.tz, x, y, z);
    p.x = x; p.y = y; p.z = z;
    this.cells.set(key(x, y, z), id);
    this.version++;
    return true;
  }
  // point a pad at a cell (never its own)
  aim(p, x, y, z, px = p.x, py = p.y, pz = p.z) {
    if (y < 0 || (x === px && y === py && z === pz)) return false;
    p.tx = x - px; p.ty = y - py; p.tz = z - pz;
    return true;
  }

  hasCord(a, b) { return this.cords.some(([p, q]) => (p === a && q === b) || (p === b && q === a)); }
  canCord(id) { return !!KINDS[this.parts.get(id)?.kind]?.cord; }
  // tie two parts together, or untie them if they already are
  toggleCord(a, b) {
    if (a === b || !this.canCord(a) || !this.canCord(b)) return false;
    if (this.hasCord(a, b)) this.cords = this.cords.filter(([p, q]) => !((p === a && q === b) || (p === b && q === a)));
    else this.cords.push([a, b]);
    return true;
  }
  // which parts share a cord: id -> a group number (parts with no cord aren't in it)
  groups() {
    const up = new Map(), find = (a) => { while (up.get(a) !== a) a = up.get(a); return a; };
    for (const [a, b] of this.cords) {
      if (!up.has(a)) up.set(a, a);
      if (!up.has(b)) up.set(b, b);
      up.set(find(a), find(b));
    }
    const num = new Map(), out = new Map();
    for (const id of up.keys()) {
      const r = find(id);
      if (!num.has(r)) num.set(r, num.size);
      out.set(id, num.get(r));
    }
    return out;
  }

  // where a marble leaving (x, y, z) toward `dir` ends up, or null if something solid is there
  over(x, y, z, dir) {
    const nx = x + DIRS[dir][0], nz = z + DIRS[dir][1], there = this.at(nx, y, nz);
    if (there?.kind === "ramp") return null;    // a ramp's sides are solid; it's entered from above
    if (!there || there.kind === "label") {
      const below = this.at(nx, y - 1, nz);
      if (below?.kind === "ramp" && below.dir === dir) return [nx, y - 1, nz];
    }
    return [nx, y, nz];
  }

  // the box around everything, landing cells included; null when nothing is built
  bounds() {
    let b = null;
    const grow = (...c) => {
      b ??= { min: [...c], max: [...c] };
      c.forEach((v, i) => { b.min[i] = Math.min(b.min[i], v); b.max[i] = Math.max(b.max[i], v); });
    };
    for (const p of this.parts.values()) {
      grow(p.x, p.y, p.z);
      if (p.kind === "pad") grow(p.x + p.tx, p.y + p.ty, p.z + p.tz);
    }
    return b;
  }

  toJSON() {
    const parts = [...this.parts.values()].map((p) => {
      const r = [p.id, CODE[p.kind], p.x, p.y, p.z];
      if (KINDS[p.kind].turns) r.push(p.dir);
      if (p.kind === "source") r.push(p.every);
      if (p.kind === "pad") r.push(p.tx, p.ty, p.tz);
      if (p.kind === "label") r.push(p.text);
      return r;
    });
    return { p: parts, c: this.cords };
  }
  // reads what toJSON wrote; anything malformed (a mangled link) is skipped
  static from(data) {
    const d = new Design(), int = Number.isSafeInteger;
    for (const [id, code, x, y, z, a, b, c] of Array.isArray(data?.p) ? data.p.filter(Array.isArray) : []) {
      const kind = Object.hasOwn(KIND, code) ? KIND[code] : null;
      if (!kind || !int(id) || id < 1 || !int(x) || !int(y) || y < 0 || !int(z) || d.parts.has(id) || d.at(x, y, z)) continue;
      const props = {};
      if (KINDS[kind].turns) props.dir = DIRS[a] ? a : EAST;
      if (kind === "source") props.every = a === "once" || a === "cord" || (int(a) && a > 0) ? a : 8;
      if (kind === "pad") {
        if (!int(a) || !int(b) || !int(c) || (!a && !b && !c) || y + b < 0) continue;
        Object.assign(props, { tx: a, ty: b, tz: c });
      }
      if (kind === "label") props.text = String(a ?? "").slice(0, 60);
      d.nextId = id;
      d.add(kind, x, y, z, props);
    }
    d.nextId = Math.max(0, ...d.parts.keys()) + 1;
    for (const c of Array.isArray(data?.c) ? data.c : []) {
      if (Array.isArray(c) && !d.hasCord(c[0], c[1])) d.toggleCord(c[0], c[1]);
    }
    return d;
  }
}

export const flightBeats = (design, pad) => throwPath(design, pad).beats;

export class Sim {
  constructor(design) { this.design = design; this.reset(); }

  reset() {
    this.beat = 0;
    this.lawn = new Lawn();     // marbles that have rolled off onto the grass
    this.marbles = [];          // { id, x, y, z, wait, fly, seg }
    this.flipped = new Set();   // levers and gates now leaning the other way from how they were built
    this.wasFlipped = new Set();   // the same, one beat ago
    this.counts = new Map();    // tally id -> marbles
    this.owed = new Map();      // source id -> marbles waiting to come out
    this.pulled = new Set();    // parts whose cord was pulled this beat
    this.passed = [];           // parts a marble went through this beat, for sounds and little movements
    this.nextId = 1;
  }

  // the side a part leans now, and the bit that stands for: west or north is 1, east or south is 0
  lean(p) { return this.flipped.has(p.id) ? opposite(p.dir) : p.dir; }
  bit(p) { return this.lean(p) >= 2 ? 1 : 0; }

  // the cell a marble in (x, y, z) goes to next: null if it's stuck, "fly" if it gets thrown. `via`
  // is the way it rolled in, or null if it dropped.
  next(x, y, z, via = null) {
    const p = this.design.at(x, y, z);
    if (p?.kind === "pad") return "fly";
    if (!p || !SOLID.has(p.kind)) return [x, y - 1, z];
    const dir = this.tips(p, via) ? via : p.kind === "lever" || p.kind === "gate" ? this.lean(p) : p.dir;
    const to = this.design.over(x, y, z, dir), into = to && this.design.at(...to);
    return into?.kind === "gate" && this.lean(into) === dir ? null : to;   // the high side of a gate is shut
  }

  // does a marble that rolled into p tip it on the way out?
  tips(p, via) { return p.kind === "gate" && via === opposite(this.lean(p)); }

  // nothing is moving and nothing will
  get done() {
    if (this.beat === 0 || this.marbles.length || this.lawn.moving) return false;
    for (const p of this.design.parts.values()) {
      if (p.kind === "source" && (typeof p.every === "number" || this.owed.get(p.id))) return false;
    }
    return true;
  }

  step() {
    const d = this.design, groups = d.groups();
    this.wasFlipped = new Set(this.flipped);
    this.pulled = new Set();
    this.passed = [];

    // 1. where every marble wants to go. All of them read the levers as they stood when the beat
    // began, so it doesn't matter what order they're looked at in.
    const here = new Map(), claims = [];   // cell -> the marble in it
    for (const m of this.marbles) {
      const from = [m.x, m.y, m.z];
      m.came = m.seg.kind === "roll" || m.seg.kind === "fall" ? m.seg.to.map((v, i) => v - m.seg.from[i]) : m.seg.kind === "land" ? [0, -1, 0] : null;   // its last move, for drawing
      m.seg = { kind: "rest", from, to: from, low: m.low };
      if (m.fly) {
        if (m.fly.left > 1) { m.fly.left--; m.seg.kind = "fly"; } else claims.push({ m, to: m.fly.to });
        continue;
      }
      const p = d.at(...from), to = this.next(...from, m.via);
      if (to === "fly") {
        const q = throwPath(d, p);
        m.fly = { from, to: [p.x + p.tx, p.y + p.ty, p.z + p.tz], q, left: q.beats - 1 };
        m.wait = 0;
        m.seg.kind = "fly";
        this.passed.push(p);
        continue;
      }
      here.set(key(...from), m);
      m.claim = to && { m, p, to };
      if (to) claims.push(m.claim); else m.wait++;
    }

    // 2. one winner per cell, and a marble only moves if its cell is empty or being left right now.
    // A full ring of marbles all moves together; two marbles head on can't pass.
    const winner = new Map();
    for (const c of claims) {
      c.key = key(...c.to);
      const w = winner.get(c.key);
      if (!w || c.m.wait > w.m.wait || (c.m.wait === w.m.wait && c.m.id < w.m.id)) winner.set(c.key, c);
    }
    const moves = (c) => {
      if (c.ok !== undefined) return c.ok;
      if (winner.get(c.key) !== c) return (c.ok = false);
      const o = here.get(c.key);
      if (!o) return (c.ok = true);
      if (!o.claim || (!c.m.fly && o.claim.key === key(c.m.x, c.m.y, c.m.z))) return (c.ok = false);
      c.ok = true;                   // if the line of marbles ahead comes back around to this one, it's a ring
      return (c.ok = moves(o.claim));
    };
    for (const c of claims) moves(c);

    const pulls = [], taken = new Set();
    const leave = (p) => {
      if (!p) return;
      this.passed.push(p);
      if (p.kind === "tally") this.counts.set(p.id, (this.counts.get(p.id) ?? 0) + 1);
      if (p.kind === "trigger") pulls.push(p);
    };
    for (const c of claims) {
      const { m, p, to } = c;
      if (!c.ok) { m.wait++; m.speed = 0; if (m.fly) m.seg.kind = "hover"; continue; }
      const late = m.wait > 0;
      m.wait = 0;
      if (m.fly) { m.seg = { kind: "land", from: m.fly.from, to, fly: m.fly, late }; m.via = null; }
      else if (!p || !SOLID.has(p.kind)) {
        m.seg = { kind: "fall", from: m.seg.from, to, speed: m.speed, low: m.low };
        m.via = null;
        leave(p);
      } else {
        const tip = this.tips(p, m.via);
        m.via = DIRS.findIndex(([x, z]) => x === to[0] - m.x && z === to[2] - m.z);
        m.seg = { kind: "roll", from: m.seg.from, to, tip };
        this.passed.push(p);
        if (p.kind === "lever" || tip) pulls.push(p);
      }
      const s = m.seg.from, dx = to[0] - s[0], dz = to[2] - s[2], far = Math.hypot(dx, dz);
      if (far) m.way = [dx / far, dz / far];   // the way it last went sideways
      [m.x, m.y, m.z] = to;
    }

    // Falling speeds up by 2 cells a beat, every beat, the same as in a throw. From a standstill that's
    // 1 cell, then 3, then 5. A marble that rolls off an edge has half a beat of falling behind it when
    // it gets to the next cell, a quarter of a cell down (`low`), so it goes 2, then 4, then 6.
    // The first cell was above; the rest are one at a time, lowest marbles first, so none are skipped.
    const falling = this.marbles.filter((m) => m.seg.kind === "fall").sort((a, b) => a.y - b.y || a.id - b.id);
    const full = new Set(this.marbles.filter((m) => !m.fly || m.seg.kind === "land").map((m) => key(m.x, m.y, m.z)));
    const stands = (m) => SOLID.has(d.at(m.x, m.y, m.z)?.kind);
    const down = new Set(falling);
    for (let n = 1; down.size; n++) for (const m of down) {
      if (m.y < 0 || stands(m) || n > m.speed) { down.delete(m); continue; }
      if (full.has(key(m.x, m.y - 1, m.z))) { down.delete(m); m.speed = -2; continue; }   // on top of another marble
      leave(d.at(m.x, m.y, m.z));
      full.delete(key(m.x, m.y, m.z)); m.y--; full.add(key(m.x, m.y, m.z));
    }
    for (const m of this.marbles) {
      const s = m.seg, ground = m.y === 0 ? 0.18 : 0;
      s.to = [m.x, m.y, m.z];
      if (m.fly && s.kind !== "land") continue;
      if (stands(m)) m.speed = m.low = 0;
      else if (s.kind === "fall") m.speed += 2;
      else if (s.kind === "roll") { m.low = ground || 0.25; m.speed = ground ? 0 : 1; }
      else if (s.kind === "land") { m.low = ground; m.speed = Math.round(2 * m.fly.q.beats - m.fly.q.v); }
      if (s.kind === "land") m.fly = null;
      s.end = m.low;
    }
    // under the bottom level is grass
    this.marbles = this.marbles.filter((m) => {
      if (m.y >= 0) return true;
      this.lawn.add(d, m.id, m.x, m.z, m.way ?? null, m.seg.from[1] + 0.18 - m.seg.low, m.seg.speed);
      return false;
    });
    this.lawn.step(d);
    for (const m of this.marbles) { delete m.claim; if (!m.fly) taken.add(key(m.x, m.y, m.z)); }

    // 3. pull the cords. Two pulls on one cord in the same beat flip it there and back.
    for (const p of pulls) {
      const g = groups.get(p.id);
      const all = g === undefined ? [p] : [...groups].filter(([, n]) => n === g).map(([id]) => d.parts.get(id));
      for (const q of all) {
        this.pulled.add(q.id);
        if (q.kind === "lever" || q.kind === "gate") {
          if (!this.flipped.delete(q.id)) this.flipped.add(q.id);
        } else if (q.kind === "source") this.owed.set(q.id, (this.owed.get(q.id) ?? 0) + 1);
        else if (q.kind === "tally") this.counts.set(q.id, 0);
      }
    }

    // 4. sources let marbles out, one at a time, when there's room
    for (const p of d.parts.values()) {
      if (p.kind !== "source") continue;
      if (p.every === "once" ? this.beat === 0 : p.every !== "cord" && this.beat % p.every === 0) {
        this.owed.set(p.id, (this.owed.get(p.id) ?? 0) + 1);
      }
      const at = [p.x, p.y, p.z];
      if (this.owed.get(p.id) && !taken.has(key(...at))) {
        this.owed.set(p.id, this.owed.get(p.id) - 1);
        this.marbles.push({ id: this.nextId++, x: p.x, y: p.y, z: p.z, wait: 0, fly: null, via: null, speed: 0, low: 0, seg: { kind: "new", from: at, to: at, low: 0 } });
      }
    }
    this.beat++;
  }
}
