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
//   plate       rolls the way the plate points, and pulls its cord
//   stopper     the same as a track, but it holds one marble until a second rolls in behind it, and then
//               lets both go. (In older machines with cords, each pull lets one go instead.)
//   trigger     falls, and pulls its cord (older machines only: a plate does this now)
//   tally       falls, and counts it (older machines only: lamps show results now)
//   source      falls out of the bottom (only its own marbles are ever in one)
//   lift        up a cell a beat with the lift cells above it, then out the way the top one points. It
//               gets on at the bottom. When the way out is full the whole lift stops.
//   note        rings, and rolls off the way it points
//   drain       gone: it drops down the hole
//   pad         thrown to the pad's landing cell
// Walls, sources, pushers (called "bumper" in saved machines), lamps and switches are solid. A marble stops
// against them, except that a pusher at the end of a track shoves it back one cell. Then the track brings it forward again.
// Parts joined by cords act together. A cord is pulled by a marble passing a plate or a lever or
// tipping a gate, or by someone clicking a switch. The part that pulled it reacts right away. The rest
// react a beat later, however long the cord is: levers, gates and lamps flip, notes ring, sources drop a marble,
// and stoppers that are holding a marble let it go. Nothing else happens in a cord: marbles do the
// computing.
// Marbles that meet just stop. One waits behind another until there's room, so they line up (two to a
// track and three to a ramp, where they touch) or stand on top of each other. If two want the same
// spot, whoever has waited longest goes first. A pad waits for a clear way
// before it throws, and a thrown marble that hits something drops straight down.

import { Lawn } from "./lawn.js";
import { throwPath, marbleAt, along, restY, lowOn, struck } from "./motion.js";
import { R } from "./lawn.js";

// the four ways a part can point: +x, +z, -x, -z
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const EAST = 0, SOUTH = 1, WEST = 2, NORTH = 3;
export const opposite = (d) => (d + 2) % 4;

export const KINDS = {
  source: { cord: true }, track: { turns: true }, ramp: { turns: true }, lever: { turns: true, cord: true },
  gate: { turns: true, cord: true }, trigger: { cord: true }, pad: {}, tally: { cord: true }, label: {},
  plate: { turns: true, cord: true }, stopper: { turns: true, cord: true }, switch: { cord: true }, lamp: { cord: true }, wall: {}, bumper: {},
  lift: { turns: true }, drain: {}, note: { turns: true, cord: true },
};
export const LOW = -36, HIGH = 47;   // a note can be any key from C1 to B7; 0 is C4, the C in the middle of a piano
// what a marble can stand on; it falls through everything else
export const SOLID = new Set(["track", "plate", "stopper", "ramp", "lever", "gate", "pad", "lift", "drain", "note"]);
// parts with a green side and a red side
export const TWO_SIDED = new Set(["lever", "gate"]);
// what a marble can't get into at all
export const BLOCK = new Set(["wall", "bumper", "lamp", "switch", "source"]);
// parts a pusher can shove a marble back in
export const SHOVES = new Set(["track", "plate", "note"]);
// parts that roll marbles the one way they point
export const ONE_WAY = new Set(["track", "plate", "stopper", "ramp", "lift", "note"]);
// how many can wait in one
const ROOM = { track: 2, plate: 2, stopper: 2, note: 2, ramp: 3, source: 0, wall: 0, bumper: 0, lamp: 0, switch: 0 };
const CODE = { source: "s", track: "k", ramp: "r", lever: "l", gate: "g", trigger: "t", pad: "p", tally: "n", label: "a", plate: "q", stopper: "h", switch: "i", lamp: "o", wall: "w", bumper: "b", lift: "u", drain: "d", note: "m" };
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
    if (kind === "note") p.pitch = 0;
    Object.assign(p, props);
    if (TWO_SIDED.has(kind)) p.on ??= p.dir >= 2;   // which color is up at the start: green if it's on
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

  // Which sides of a part with walls are open: +x, +z, -x, -z. It's open where it points, and where a
  // neighbor sends marbles in. A lever or a gate is open on both of its sides.
  sides(p) {
    return DIRS.map(([x, z], d) => {
      if (d === p.dir || (!ONE_WAY.has(p.kind) && d % 2 === p.dir % 2)) return true;
      const n = this.at(p.x + x, p.y, p.z + z);
      return !!n && (ONE_WAY.has(n.kind) ? n.dir === opposite(d) : (n.kind === "lever" || n.kind === "gate") && n.dir % 2 === d % 2);
    });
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
      if (TWO_SIDED.has(p.kind)) r.push(p.on ? 1 : 0);
      if (p.kind === "source") { r.push(p.every); if (p.off) r.push(1); }
      if (p.kind === "pad") r.push(p.tx, p.ty, p.tz);
      if (p.kind === "label") r.push(p.text);
      if (p.kind === "note") r.push(p.pitch);
      if ((p.kind === "lamp" || p.kind === "switch") && p.on) r.push(1);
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
      if (TWO_SIDED.has(kind) && (b === 0 || b === 1)) props.on = !!b;
      if (kind === "source" && b === 1) props.off = true;
      if (kind === "source") props.every = a === "once" || a === "cord" || (int(a) && a > 0) ? a : 8;
      if (kind === "pad") {
        if (!int(a) || !int(b) || !int(c) || (!a && !b && !c) || y + b < 0) continue;
        Object.assign(props, { tx: a, ty: b, tz: c });
      }
      if ((kind === "lamp" || kind === "switch") && a === 1) props.on = true;
      if (kind === "note") props.pitch = int(b) && b >= LOW && b <= HIGH ? b : 0;
      if (kind === "label") props.text = String(a ?? "").slice(0, 80);
      d.nextId = id;
      d.add(kind, x, y, z, props);
    }
    d.nextId = Math.max(0, ...d.parts.keys()) + 1;
    // sources used to be open at the top. A throw into one, or onto one from above, lands where its marbles do.
    for (const p of d.parts.values()) if (p.kind === "pad") {
      const x = p.x + p.tx, z = p.z + p.tz, stops = (y) => { const k = d.at(x, y, z)?.kind; return SOLID.has(k) || (BLOCK.has(k) && k !== "source"); };
      let y = p.y + p.ty, through = false;
      while (y > 0 && !stops(y)) { through ||= d.at(x, y, z)?.kind === "source"; y--; }
      if (through) d.aim(p, x, SOLID.has(d.at(x, y, z)?.kind) || !y ? y : y + 1, z);
    }
    for (const c of Array.isArray(data?.c) ? data.c : []) {
      if (Array.isArray(c) && !d.hasCord(c[0], c[1])) d.toggleCord(c[0], c[1]);
    }
    // a source that waited for a cord or a click, and has no cord: that's one that's turned off now
    for (const p of d.parts.values()) if (p.kind === "source" && p.every === "cord" && !d.cords.some((c) => c.includes(p.id))) { p.every = "once"; p.off = true; }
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
    this.pulls = [];            // [puller, everything else on its cord], pulled this beat and acting in the next
    this.wasPulls = [];         // the same, one beat ago, for drawing
    this.acted = new Set();     // parts a cord moved this beat
    this.pressed = [];          // switches clicked since the last beat
    this.blocked = new Set();   // sources with a marble to drop and no room for it
    this.tried = new Set();     // the ones that tried this beat
    this.sunk = [];             // marbles going down a drain
    this.rings = [];            // notes ringing: when in its beat it was struck, and how many beats ago
    this.shoves = [];           // pusher panels that are out: which side, when in its beat it was touched, and how many beats ago
    this.stuck = new Set();
    this.open = new Set();      // stoppers letting a marble go
    this.pairs = new Map();     // stoppers letting two go -> how many are still to come
    this.passed = [];           // parts a marble went through this beat, for sounds and little movements
    this.nextId = 1;
    this.turn = 0;              // counts moves, for who got to a cell first
    this.hits = 0;              // marbles that bumped into each other this beat, for sounds
  }

  // Everything about this moment, to come back to later with `load`. The machine itself isn't in it.
  save() {
    const { design, lawn, ...now } = this;
    return structuredClone({ now, lawn: { ...lawn } });
  }
  load({ now, lawn }) { Object.assign(this, now); this.lawn = Object.assign(new Lawn(), lawn); }

  // the side a part leans now, and the bit that stands for: west or north is 1, east or south is 0
  lean(p) { return this.flipped.has(p.id) ? opposite(p.dir) : p.dir; }
  bit(p) { return this.lean(p) >= 2 ? 1 : 0; }
  // is its green side up?
  green(p) { return !!p.on !== this.flipped.has(p.id); }

  // the cell a marble in (x, y, z) goes to next: null if it's stuck, "fly" if it gets thrown. `via`
  // is the way it rolled in, or null if it dropped. `back` is set if a pusher just shoved it.
  next(x, y, z, via = null, back = false) {
    const p = this.design.at(x, y, z);
    if (p?.kind === "pad") return "fly";
    if (p?.kind === "drain") return null;
    if (!p || !SOLID.has(p.kind)) return [x, y - 1, z];
    if (p.kind === "stopper" && !this.open.has(p.id)) return null;
    if (p.kind === "lift" && this.top(p) !== p) return [x, y + 1, z];
    const dir = this.way(p, via, back), to = this.design.over(x, y, z, dir), into = to && this.design.at(...to);
    if (into?.kind === "lift" && this.design.at(to[0], to[1] - 1, to[2])?.kind === "lift") return null;   // you get on at the bottom
    return BLOCK.has(into?.kind) || (into?.kind === "gate" && this.lean(into) === dir) ? null : to;   // the high side of a gate is shut
  }

  // the lift cell at the top of the one p is in
  top(p) { for (let q; (q = this.design.at(p.x, p.y + 1, p.z))?.kind === "lift";) p = q; return p; }

  // which way a marble leaves p
  way(p, via, back) {
    if (back) return opposite(p.dir);
    return this.tips(p, via) ? via : p.kind === "lever" || p.kind === "gate" ? this.lean(p) : p.dir;
  }
  // can a pusher shove a marble back out of p? Only along a straight track.
  gives(p) { const [x, z] = DIRS[p.dir], q = this.design.at(p.x - x, p.y, p.z - z); return SHOVES.has(q?.kind) && q.dir === p.dir; }
  // someone clicked a switch
  press(id) {
    if (!this.flipped.delete(id)) this.flipped.add(id);
    this.pressed.push(id);
  }
  // is a lamp on, or a switch thrown?
  lit(p) { return !!p.on !== this.flipped.has(p.id); }

  // does a marble that rolled into p tip it on the way out?
  tips(p, via) { return p.kind === "gate" && via === opposite(this.lean(p)); }

  // nothing is moving and nothing will
  get done() {
    if (this.beat === 0 || this.lawn.moving || this.pressed.length || this.pulls.length || this.acted.size || this.sunk.length || this.shoves.length || this.rings.length) return false;
    if (this.marbles.some((m) => m.wait < 15)) return false;   // (a pad holds a marble for 12 at most)
    for (const p of this.design.parts.values()) {
      if (p.kind === "source" && !p.off && (typeof p.every === "number" || this.owed.get(p.id))) return false;
    }
    return true;
  }

  step() {
    const d = this.design, groups = d.groups();
    this.wasFlipped = new Set(this.flipped);
    const due = this.pulls;
    this.wasPulls = due; this.pulls = []; this.acted = new Set();
    this.passed = [];
    this.hits = 0;
    this.shoves = this.shoves.filter((s) => ++s.age < 3);
    this.rings = this.rings.filter((r) => ++r.age < 3);
    // down the drains
    const drained = (m) => !m.fly && d.at(m.x, m.y, m.z)?.kind === "drain";
    this.sunk = this.marbles.filter(drained);
    this.marbles = this.marbles.filter((m) => !drained(m));
    for (const m of this.sunk) { const was = { ...m.seg }; delete was.fly; m.seg = { kind: "sink", from: [m.x, m.y, m.z], to: [m.x, m.y, m.z], was }; this.passed.push(d.at(m.x, m.y, m.z)); }

    // 1. where every marble wants to go. All of them read the levers as they stood when the beat
    // began, so it doesn't matter what order they're looked at in.
    const here = new Map(), claims = [], pads = [];   // cell -> the marbles in it, first one first
    for (const m of this.marbles) {
      const from = [m.x, m.y, m.z];
      m.came = m.seg.kind === "roll" || m.seg.kind === "fall" ? m.seg.to.map((v, i) => v - m.seg.from[i]) : m.seg.kind === "land" ? [0, -1, 0] : m.seg.bump ? m.seg.bump.map((v) => -v) : null;   // its last move, for drawing
      m.seg = { kind: "rest", from, to: from, low: m.low, was: m.off };
      m.off = null;
      if (m.fly) {
        if (m.fly.left > 1) { m.fly.left--; m.seg.kind = "fly"; } else claims.push({ m, to: m.fly.to });
        continue;
      }
      const spot = key(...from), line = here.get(spot);
      if (line) line.push(m); else here.set(spot, [m]);
    }
    for (const line of here.values()) {
      line.sort((a, b) => a.order - b.order);
      const h = line.length > 1 && d.at(line[0].x, line[0].y, line[0].z);
      if (h && h.kind === "stopper" && !groups.has(h.id) && !this.pairs.has(h.id)) { this.pairs.set(h.id, 2); this.open.add(h.id); }
      for (const m of line.slice(1)) { m.claim = null; m.wait++; }   // only the first in line can go
      const m = line[0], from = [m.x, m.y, m.z], p = d.at(...from), to = this.next(...from, m.via, m.back);
      if (to === "fly") { pads.push({ m, p, line }); m.claim = null; m.wait++; continue; }
      m.claim = to && { m, p, to };
      if (to) { claims.push(m.claim); continue; }
      const dir = p.dir === undefined ? 0 : this.way(p, m.via, m.back), [dx, dz] = DIRS[dir], wall = d.at(m.x + dx, m.y, m.z + dz);
      if (wall?.kind === "bumper" && SHOVES.has(p.kind) && line.length === 1) {
        m.seg.bump = [dx, 0, dz]; m.back = this.gives(p); m.wait = 0;
        m.seg.hit = m.came && (m.came[0] || m.came[2]) ? 0.3 : 0.5;   // when it touches the panel
        this.shoves.push({ id: wall.id, side: opposite(dir), at: m.seg.hit, age: 0 });
        this.passed.push(wall);
      } else { m.wait++; m.back = false; }
    }

    // A pad holds its marble until nothing else is in its way or about to land in the same place, so
    // marbles thrown at one spot go one after another.
    pads.sort((a, b) => b.m.wait - a.m.wait || a.m.id - b.m.id);
    for (const { m, p, line } of pads) {
      const q = throwPath(d, p), to = [p.x + p.tx, p.y + p.ty, p.z + p.tz];
      if (!this.clear(q, to, here, m.wait)) continue;
      m.fly = { from: [p.x, p.y, p.z], to, q, left: q.beats - 1 };
      m.wait = 0; m.seg.kind = "fly";
      this.passed.push(p);
      here.set(key(p.x, p.y, p.z), line.slice(1));
    }

    // 2. one winner per cell, and a marble only moves if there's room, or someone is leaving right now.
    // A full ring of marbles all moves together; two marbles head on can't pass.
    const winner = new Map(), facing = claims.filter((c) => !c.m.fly && here.get(key(...c.to))?.[0]?.claim?.to.every((v, i) => v === c.m.seg.from[i]));
    for (const c of facing) c.no = true;
    for (const c of claims) {
      c.key = key(...c.to);
      if (c.no) continue;
      const w = winner.get(c.key);
      if (!w || c.m.wait > w.m.wait || (c.m.wait === w.m.wait && c.m.id < w.m.id)) winner.set(c.key, c);
    }
    const moves = (c) => {
      if (c.ok !== undefined) return c.ok;
      if (winner.get(c.key) !== c) return (c.ok = false);
      if (c.to[1] < c.m.y && d.at(...c.to)?.kind === "lift") return (c.ok = false);   // it has a lid
      if (c.p?.kind === "lift") {   // the cups are all on one chain
        c.ok = true;
        const q = this.top(c.p), o = q !== c.p && here.get(key(q.x, q.y, q.z))?.[0];
        if (o && !(o.claim && moves(o.claim))) return (c.ok = false);
        c.ok = undefined;
      }
      const line = here.get(c.key), o = line?.[0];
      if (!o) return (c.ok = room(...c.to) > 0);
      c.ok = true;                   // if the line of marbles ahead comes back around to this one, it's a ring
      return (c.ok = line.length - (o.claim && moves(o.claim) ? 1 : 0) < room(...c.to));
    };
    const room = (x, y, z) => ROOM[d.at(x, y, z)?.kind] ?? 1;
    for (const c of claims) moves(c);
    this.stuck = new Set();   // lifts that can't move, by their top cell
    for (const p of d.parts.values()) if (p.kind === "lift" && this.top(p) === p) {
      const o = here.get(key(p.x, p.y, p.z))?.[0];
      if (o && !o.claim?.ok) this.stuck.add(p.id);
    }

    const pulls = [], taken = new Set(), crowded = [];
    const leave = (p) => {
      if (!p) return;
      this.passed.push(p);
      if (p.kind === "tally") this.counts.set(p.id, (this.counts.get(p.id) ?? 0) + 1);
      if (p.kind === "trigger") pulls.push(p);
    };
    for (const c of claims) {
      const { m, p, to } = c;
      if (!c.ok) { if (!m.wait++) this.hits++; m.speed = 0; m.back = false; if (m.fly) crowded.push(m); continue; }
      m.wait = 0; m.order = ++this.turn;
      if (m.fly) { m.seg = { kind: "land", from: m.fly.from, to, fly: m.fly }; m.via = null; }
      else if (!p || !SOLID.has(p.kind)) {
        m.seg = { kind: "fall", from: m.seg.from, to, speed: m.speed, low: m.low };
        m.via = null;
        leave(p);
      } else {
        const tip = this.tips(p, m.via);
        m.via = DIRS.findIndex(([x, z]) => x === to[0] - m.x && z === to[2] - m.z);
        if (m.via < 0) m.via = null;   // straight up
        m.seg = { kind: "roll", from: m.seg.from, to, tip, was: m.seg.was };
        this.passed.push(p);
        if (p.kind === "lever" || p.kind === "plate" || tip) pulls.push(p);
        const more = (this.pairs.get(p.id) ?? 1) - 1;
        if (more) this.pairs.set(p.id, more); else { this.pairs.delete(p.id); this.open.delete(p.id); }
        m.back = false;   // one cell, and then the track takes it forward again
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
    const count = new Map(), spot = (m) => key(m.x, m.y, m.z), put = (m, n) => count.set(spot(m), (count.get(spot(m)) ?? 0) + n);
    const free = (x, y, z) => (count.get(key(x, y, z)) ?? 0) < room(x, y, z);
    const solid = (x, y, z) => SOLID.has(d.at(x, y, z)?.kind), stands = (m) => solid(m.x, m.y, m.z);
    for (const m of this.marbles) if (!m.fly || m.seg.kind === "land") put(m, 1);
    const down = new Set(falling);
    for (let n = 1; down.size; n++) for (const m of down) {
      if (m.y < 0 || stands(m) || n > m.speed) { down.delete(m); continue; }
      if (!free(m.x, m.y - 1, m.z) || d.at(m.x, m.y - 1, m.z)?.kind === "lift") { down.delete(m); m.speed = -2; this.hits++; continue; }   // on top of another marble
      leave(d.at(m.x, m.y, m.z));
      put(m, -1); m.y--; put(m, 1); m.order = ++this.turn;
    }
    // a throw into a full cell lands on top of whatever is there
    for (const m of crowded) {
      const to = [...m.fly.to];
      while (!free(...to) || (to[1] > m.fly.to[1] && solid(...to))) to[1]++;
      m.seg = { kind: "land", from: m.fly.from, to, fly: m.fly, top: true };
      [m.x, m.y, m.z] = to; m.via = null; m.wait = 0; m.order = ++this.turn; put(m, 1);
    }
    for (const m of this.marbles) {
      const s = m.seg, ground = m.y === 0 ? 0.18 : 0;
      s.to = [m.x, m.y, m.z];
      if (m.fly && s.kind !== "land") continue;
      if (s.kind !== "roll" && s.kind !== "rest") m.back = false;
      if (stands(m)) m.speed = m.low = 0;
      else if (s.kind === "fall") m.speed += 2;
      else if (s.kind === "roll") { m.low = ground || 0.25; m.speed = ground ? 0 : 1; }
      else if (s.kind === "land") { m.low = ground; m.speed = s.top ? 0 : Math.round(2 * m.fly.q.beats - m.fly.q.v); }
      if (s.kind === "land") m.fly = null;
    }
    this.settle();
    this.clash(count);
    for (const m of this.marbles) { m.seg.end = m.low; m.seg.off = m.off; }
    // under the bottom level is grass
    this.marbles = this.marbles.filter((m) => {
      if (m.y >= 0) return true;
      this.lawn.add(d, m.id, m.x, m.z, m.way ?? null, m.seg.from[1] + 0.18 - m.seg.low, m.seg.speed);
      return false;
    });
    for (const m of this.marbles) {
      const s = m.seg, on = !m.fly && s.kind !== "rest" && d.at(...s.to);
      if (on && on.kind === "note" && s.to.some((v, i) => v !== s.from[i])) this.rings.push({ id: on.id, at: struck(this, m), age: 0 });
    }
    this.lawn.step(d);
    for (const s of this.lawn.shoves) { this.shoves.push(s); this.passed.push(d.parts.get(s.id)); }
    for (const m of this.marbles) { delete m.claim; if (!m.fly) taken.add(key(m.x, m.y, m.z)); }

    // 3. what cords pulled in the last beat does now, and what was pulled in this one waits for the next.
    // Two pulls on one cord in the same beat flip things there and back.
    const flip = (id) => { if (!this.flipped.delete(id)) this.flipped.add(id); };
    for (const [, ids] of due) for (const q of ids.map((id) => d.parts.get(id)).filter(Boolean)) {
      this.acted.add(q.id);
      if (q.kind === "lever" || q.kind === "gate" || q.kind === "lamp") flip(q.id);
      else if (q.kind === "source") this.owed.set(q.id, (this.owed.get(q.id) ?? 0) + 1);
      else if (q.kind === "note") this.rings.push({ id: q.id, at: 0, age: 0 });
      else if (q.kind === "tally") this.counts.set(q.id, 0);
      else if (q.kind === "stopper" && this.marbles.some((m) => !m.fly && m.x === q.x && m.y === q.y && m.z === q.z)) this.open.add(q.id);
    }
    for (const p of pulls) if (p.kind === "lever" || p.kind === "gate") flip(p.id);
    for (const id of this.pressed) if (d.parts.has(id)) pulls.push(d.parts.get(id));
    this.pressed = [];
    for (const p of pulls) {
      const g = groups.get(p.id);
      if (g !== undefined) this.pulls.push([p.id, [...groups].filter(([id, n]) => n === g && id !== p.id).map(([id]) => id)]);
    }

    // 4. sources let marbles out, one at a time, when there's room
    this.blocked = new Set(); this.tried = new Set();
    for (const p of d.parts.values()) {
      if (p.kind !== "source" || p.off) continue;
      const due = this.acted.has(p.id) || (p.every === "once" ? this.beat === 0 : p.every !== "cord" && this.beat % p.every === 0);
      if (p.every === "once" ? this.beat === 0 : p.every !== "cord" && this.beat % p.every === 0) {
        this.owed.set(p.id, 1);   // one that's blocked doesn't save them up
      }
      const at = [p.x, p.y, p.z];
      if (this.owed.get(p.id) && !taken.has(key(...at))) {
        this.owed.set(p.id, this.owed.get(p.id) - 1);
        this.marbles.push({ id: this.nextId++, x: p.x, y: p.y, z: p.z, wait: 0, fly: null, via: null, back: false, speed: 0, low: 0, off: null, order: ++this.turn, seg: { kind: "new", from: at, to: at, low: 0, end: 0 } });
      } else if (this.owed.get(p.id)) { this.blocked.add(p.id); if (due) this.tried.add(p.id); }
    }
    this.beat++;
  }

  // can a pad throw along `q` now?
  clear(q, to, here, wait) {
    for (const m of this.marbles) if (m.fly) {
      const f = m.fly, gone = f.q.beats - f.left - 1;   // beats it's been in the air
      if (key(...f.to) === key(...to) && Math.abs(f.left + 1 - q.beats) < 2) return false;
      for (let i = 0, n = Math.min(f.left + 1, q.beats) * 24; i <= n; i++) {
        const a = along(q, i / 24 / q.beats), b = along(f.q, (gone + i / 24) / f.q.beats);
        if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 2.4 * R) return false;
      }
    }
    // if the way out leads back here, holding on would jam it for good, so it only waits so long
    return wait > 12 || !(here.get(key(...to)) ?? []).some((m) => m.wait > 0);
  }

  // Where waiting marbles sit. In a track or a ramp they line up from the front, each touching the
  // next (`off` is how far from the middle that is). In the open they stand on the marble below.
  settle() {
    const d = this.design, cells = new Map();
    const here = this.marbles.filter((m) => !m.fly && m.y >= 0).sort((a, b) => a.y - b.y || a.order - b.order);
    for (const m of here) { const k = key(m.x, m.y, m.z); if (cells.has(k)) cells.get(k).push(m); else cells.set(k, [m]); }
    for (const line of cells.values()) {
      const m = line[0], p = d.at(m.x, m.y, m.z);   // (one that's passing through is in the middle)
      if (!ROOM[p?.kind] || (line.length === 1 && (m.seg.kind !== "rest" || m.seg.bump))) continue;
      const [x, z] = DIRS[p.dir], n = d.at(m.x + x, m.y, m.z + z), ramp = p.kind === "ramp";
      // the first one stops at the edge if something is in the middle of the next cell, and in the
      // bottom of a V if it has that to itself. Otherwise it stops where it would touch a wall there.
      const v = ramp && n?.kind === "ramp" && n.dir === opposite(p.dir) && !cells.has(key(n.x, n.y, n.z));
      const front = p.kind === "stopper" ? 0.12 : v || ["lever", "gate", "pad", "lift"].includes(n?.kind) ? 0.5 : 0.28;
      line.forEach((q, i) => {
        const at = front - i * (ramp ? 0.315 : 2 * R);
        const side = i && !ramp && q.via !== null && q.via !== p.dir && front < 0.4;   // around a corner
        q.off = side ? [-DIRS[q.via][0] * 0.34, 0, -DIRS[q.via][1] * 0.34] : [x * at, ramp ? -at : 0, z * at];
      });
    }
    for (const m of here) if (!SOLID.has(d.at(m.x, m.y, m.z)?.kind)) m.low = this.lowest(m, cells.get(key(m.x, m.y - 1, m.z)));
  }
  // how far down in its cell a marble in the open is, with these below it
  lowest(m, below) {
    if (!m.y) return Math.min(0.18, m.low);
    const floor = this.design.at(m.x, m.y - 1, m.z)?.kind;
    if (lowOn(floor) !== null) { m.speed = 0; return lowOn(floor); }   // flat on top of it
    if (!below?.length) return Math.min(m.low, 1 + restY() - restY(floor));
    const most = Math.min(...below.map((q) => {
      const k = this.design.at(q.x, q.y, q.z)?.kind, y = restY(k) - (SOLID.has(k) ? 0 : q.low) + (q.off?.[1] ?? 0);
      return 1 + restY() - y - Math.sqrt(Math.max(0.02, 4 * R * R - (q.off ? q.off[0] ** 2 + q.off[2] ** 2 : 0)));
    }));
    if (m.speed > 0 && m.low < most) return m.low;   // still falling
    m.speed = 0;
    return most;
  }

  // A thrown marble that runs into one in the open or in a part loses its way and drops from there.
  // (Two throws never meet: see clear.)
  clash(count) {
    const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2], solid = (c) => { const k = this.design.at(...c)?.kind; return SOLID.has(k) || BLOCK.has(k); };
    for (const m of this.marbles) { m.seg.end = m.low; m.seg.off = m.off; }
    const air = this.marbles.filter((m) => m.seg.kind === "fly" || m.seg.kind === "land").sort((a, b) => a.id - b.id);
    for (const m of air) {
      const land = m.seg.kind === "land", f = land ? m.seg.fly : m.fly;
      let at = null, t = 1;
      for (const o of this.marbles) {
        if (o.fly || o.seg.kind === "land" || Math.abs(o.x - f.to[0]) > Math.abs(f.to[0] - f.from[0]) + 1) continue;
        if ([f.from, f.to].some((c) => same(c, o.seg.from) || same(c, o.seg.to))) continue;   // it's coming or going there itself
        if (land && o.x === f.to[0] && o.z === f.to[2]) continue;
        for (let i = 1; i <= 24 * t; i++) {
          const p = marbleAt(this, m, i / 24), q = marbleAt(this, o, i / 24);
          if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 2 * R) { at = p; t = i / 24; break; }
        }
      }
      if (!at || solid(at.map(Math.floor))) continue;
      this.hits++;
      if (land) count.set(key(...m.seg.to), count.get(key(...m.seg.to)) - 1);
      const to = at.map(Math.floor), rest = 1 - t, full = (c) => count.get(key(...c)) || solid(c);
      while (full(to)) to[1]++;
      m.low = to[1] + restY() - at[1] + rest * rest;
      while (m.low > 1 && to[1] && !full([to[0], to[1] - 1, to[2]])) { to[1]--; m.low--; }
      [m.x, m.y, m.z] = to;
      count.set(key(...to), 1);
      m.speed = Math.round(2 * rest);
      m.low = this.lowest(m, this.marbles.filter((o) => o !== m && !o.fly && same([o.x, o.y, o.z], [to[0], to[1] - 1, to[2]])));
      m.seg = { kind: "clash", from: to, to, at, t, fly: f, beat: land ? f.q.beats - 1 : f.q.beats - f.left - 1 };
      m.fly = m.off = m.via = null; m.order = ++this.turn;
    }
  }
}
