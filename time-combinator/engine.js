// Time Combinator engine: a turn-based grid where you can step into a portal and come back out of
// the same portal at turn 0, next to every earlier version of yourself. Pure functions, no DOM.
//
// Model
// - Copy 0 starts on S at turn 0. Copy k (k >= 1) is copy k-1 after it stepped into a portal:
//   comes back out of the same portal at turn 0 (portals move you through time, not space),
//   carrying whatever copy k-1 carried in. If the tile is occupied it waits inside until it's
//   clear, so copies never stack.
// - Portals are single use: once someone goes into one, it's sealed from then on (a wall). So a
//   level gives you one trip back per portal. Once you've been through one it's your past self's from
//   turn 0 on: anyone else bumps into it as if it were sealed already (Mike, 2026-12-23).
// - With `vanish` (L.vanish; Mike hasn't decided on it for every level yet) a portal that's been used is gone instead of a
//   wall: from t=0 it's bare floor to everyone but the past self whose portal it is, who still goes in there.
//   Then a crate can take a portal's one trip too: pushed into it at turn T, it's back on that square at turn 0, so until
//   T there are two of it. Like an older you, you only meet that one once you've gone back yourself, and only the crate that
//   went in goes in again: to the one that came out it's floor. Someone has to push that one off before then, or the
//   first can't get in, and the loop can't hold.
// - Every copy is a tape of button presses, one per turn of its own life. Ghosts replay their
//   tapes in a live simulation, so pushing one changes where it goes. A press that does nothing
//   (walking into a wall) fails quietly.
// - Keys: you hold at most one, and everything happens by walking (see pickUp below).
// - A timeline is consistent when what every copy carries into the portal equals what the next
//   copy came out with. settle() finds that by re-running the loop: start from what you played,
//   feed each round's departures back in as arrivals, and stop when two rounds match. A repeat
//   of an older round is a paradox: it would flip between timelines forever.

export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };
export const ACTIONS = ["up", "down", "left", "right", "wait"];

// Level text: one char per tile.
//   #  wall          .  floor        S  start         G  goal
//   P  portal: back to turn 0, on the same tile      k  key        b  battery
//   Things that open doors come in two colors, A and B, and only open doors of their own color:
//   p / q  plate (A / B): that color's doors open while every plate of that color is stood on
//   D / E  door (A / B)
//   1 / 2  lock (A / B): holds one key. Once every lock of a color holds a key, its doors open for good
//   s / t  socket (A / B): stepping on it with a battery uses the battery up and opens its doors
//          while it has charge. With several sockets of a color, all of them have to be powered at once
//   A / B  a socket (A / B) that starts with a battery in it (its charge comes from the "@" line)
//   J  locker: a spot with a battery out of the future on it, one that never runs out. The first of you to come with
//      empty hands takes it, though nobody has put one there yet. From then on it's an ordinary spot: empty until
//      somebody puts a battery on it, also for your past self when it gets there again. So an older you has to put
//      one there first; if your past self finds it empty, the loop can't hold
//   r  green socket: like s and t, for the battery doors (F)
//   F  battery door: open while a battery cell (u) has charge, or while the green sockets (r) are powered
//   u  battery cell: a battery built into the wall with N turns of charge (N from the "@" line, in
//      reading order with the gates). It burns one a turn and keeps battery doors (F) open while it lasts
//   g  gate (old, levels now use battery doors): open until it shuts at turn N for good (N comes from meta.gates, in reading order),
//      crushing anyone standing in it
//   L / M  a lock (A / B) that starts with a key in it
//   C  a crate already sitting on an A plate
//   > < ^ v  conveyor belt: at the start of each turn, before anyone steps, it carries whoever or
//      whatever crate is on it one tile its way
//   → ← ↑ ↓ / ⇒ ⇐ ⇑ ⇓  powered belt (A / B): only runs on turns that start with its color on (the
//      same thing that opens that color's doors)
//   c  crate: pushed one tile when you walk into it, if there's room. Holds plates down. Can only
//      sit on floor, plates and belts (and go through portals, with `vanish`)
export function parseLevel(text, meta = {}) {
  let rows = text.trim().split("\n").map((r) => r.trim());
  // an optional last line "@ 5 8" gives the gates' shut turns, so a level's text says everything
  const at = rows.findIndex((r) => r.startsWith("@"));
  if (at >= 0) { meta = { ...meta, gates: rows[at].slice(1).trim().split(/\s+/).filter(Boolean).map((n) => (n === "∞" ? FOREVER : Number(n))) }; rows = rows.filter((_, i) => i !== at); }
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const tiles = [], keys = [], lockN = [], batts = [], color = [], gateT = [], crates = [], belt = [];
  const BELTS = {};
  BELT_CHARS.forEach((set, k) => DIR4.forEach((d, j) => { BELTS[set[j]] = [d, k - 1]; }));
  let start = -1, goal = -1, gi = 0;
  const pins = [], pouts = [];
  const colored = { p: ["plate", 0], q: ["plate", 1], D: ["door", 0], E: ["door", 1], F: ["door", 2], s: ["socket", 0], t: ["socket", 1], r: ["socket", 2], 1: ["lock", 0], 2: ["lock", 1] };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = rows[y][x] ?? "#", i = y * w + x;
    keys[i] = 0; lockN[i] = 0; batts[i] = 0; color[i] = -1; gateT[i] = -1; belt[i] = null;
    let t = "floor";
    if (c === "#") t = "wall";
    else if (c === "S") start = i;
    else if (c === "G") { t = "goal"; goal = i; }
    else if (c === "J") t = "locker";
    else if (c === "P") { t = "portal"; pins.push(i); }
    else if (c === "k") keys[i] = 1;
    else if (c === "b") batts[i] = meta.gates?.[gi++] ?? POWER; // a battery's charge, in turns
    else if (c === "c") crates.push(i);
    else if (c === "C") { t = "plate"; color[i] = 0; crates.push(i); } // a crate already on a plate
    else if (BELTS[c]) { t = "belt"; [belt[i], color[i]] = BELTS[c]; }
    else if (c === "g") { t = "gate"; gateT[i] = meta.gates?.[gi++] ?? 8; }
    else if (c === "A" || c === "B") { t = "socket"; color[i] = c === "A" ? 0 : 1; gateT[i] = meta.gates?.[gi++] ?? FOREVER; }
    else if (c === "u") { t = "cell"; color[i] = 2; gateT[i] = meta.gates?.[gi++] ?? 8; }
    else if (c === "L" || c === "M") { t = "lock"; lockN[i] = 1; color[i] = c === "L" ? 0 : 1; keys[i] = 1; } // a lock that starts with a key in it
    else if (colored[c]) { [t, color[i]] = colored[c]; if (t === "lock") lockN[i] = 1; }
    else if (c >= "3" && c <= "9") { t = "lock"; lockN[i] = 1; color[i] = 0; }
    tiles[i] = t;
  }
  // pairOf[i] = which portal tile i is. A portal sends you back to its target turn (portalT) on its
  // own tile; every portal goes to t=0 for now
  const pairOf = tiles.map(() => -1);
  pins.forEach((i, n) => { pairOf[i] = n; pouts.push(i); });
  const portalT = pins.map(() => 0);
  return { w, h, tiles, keys, lockN, batts, color, gateT, crates, belt, start, goal, pins, pouts, pairOf, portalT, vanish: !!meta.vanish, pin: pins[0] ?? -1, pout: pouts[0] ?? -1 };
}

const CHAR = { plate: "pq", door: "DEF", socket: "str", lock: "12" };
// belt chars by power color (none, A, B), in the order of DIR4
const DIR4 = ["right", "left", "up", "down"];
const BELT_CHARS = [[">", "<", "^", "v"], ["→", "←", "↑", "↓"], ["⇒", "⇐", "⇑", "⇓"]];
export function levelToText(L) {
  let out = [];
  for (let y = 0; y < L.h; y++) {
    let r = "";
    for (let x = 0; x < L.w; x++) {
      const i = y * L.w + x, t = L.tiles[i];
      r += L.tiles[i] === "plate" && L.crates?.includes(i) && !(L.color?.[i] > 0) ? "C" : i === L.start ? "S" : t === "wall" ? "#" : t === "locker" ? "J" : t === "goal" ? "G" : t === "portal" ? "P" : t === "gate" ? "g" : t === "cell" ? "u" : t === "belt" ? BELT_CHARS[(L.color?.[i] ?? -1) + 1][DIR4.indexOf(L.belt[i])]
        : t === "lock" && L.keys[i] ? "LM"[Math.max(0, L.color?.[i] ?? 0)]
        : t === "socket" && L.gateT?.[i] > 0 ? "AB"[Math.max(0, L.color?.[i] ?? 0)]
        : CHAR[t] ? CHAR[t][Math.max(0, L.color?.[i] ?? 0)]
        : L.crates?.includes(i) ? "c" : L.keys[i] ? "k" : L.batts?.[i] ? "b" : ".";
    }
    out.push(r);
  }
  // the "@" line: each gate's shut turn, battery cell's and battery's charge, in reading order
  const nums = [];
  L.tiles.forEach((t, i) => { if (L.gateT?.[i] >= 0) nums.push(L.gateT[i]); else if (L.batts?.[i] > 0 && t !== "cell") nums.push(L.batts[i]); });
  if (nums.length) out.push("@ " + nums.map((n) => (n === FOREVER ? "∞" : n)).join(" "));
  return out.join("\n");
}

// the gates' shut turns in reading order, for a level's meta
export const gatesOf = (L) => L.gateT.filter((n) => n >= 0);

export function checkLevel(L) {
  const missing = [];
  if (L.start < 0) missing.push("a start");
  if (L.goal < 0) missing.push("a goal");
  return missing;
}

// what owner says for a portal that crate `i` goes through, where a self would be its number
export const crateId = (i) => "crate" + i;

const MAX_TURNS = 600;
export const POWER = 4;
// a battery that never runs out, written ∞ on a level's "@" line
export const FOREVER = 999;
const arrival = (a) => (a == null ? null : typeof a === "number" ? { keys: a, batts: 0, via: 0 } : { keys: a.keys, batts: a.batts ?? 0, via: a.via });

// Static facts about a level that every turn needs
const statics = new WeakMap();
function infoOf(L) {
  let I = statics.get(L);
  if (!I) {
    const idx = (t) => L.tiles.map((x, i) => (x === t ? i : -1)).filter((i) => i >= 0);
    I = { locks: idx("lock"), powered: idx("socket").concat(idx("cell")), plates: idx("plate"), colorOf: (i) => Math.max(0, L.color?.[i] ?? 0), gateT: L.gateT || L.tiles.map(() => -1) };
    statics.set(L, I);
  }
  return I;
}

// The state of one timeline at one moment, and the rules that move it on one turn. simulate() runs
// a whole timeline with it; a search can clone it to try several presses from the same moment.
export class World {
  constructor(L, arrivals, n, credit = true, lent = {}, through = []) {
    this.L = L; this.last = n - 1; this.credit = credit; this.lent = lent;
    // with a portal still to go, a later you can still pay a locker back, so until then a past self keeps what it took
    this.onLoan = !!L && credit && n - 1 < L.pins.length;
    if (!L) return; // clone() fills the rest in
    arrivals = arrivals.map(arrival);
    // who exists: copy k exists if every earlier copy went in (according to the arrivals guess)
    let exists = 1;
    for (let k = 0; k < n - 1; k++) { if (arrivals[k] == null) break; exists++; }
    this.exists = exists;
    this.copies = [];
    for (let k = 0; k < exists; k++) this.copies.push({
      k, pos: -1, keys: k === 0 ? 0 : arrivals[k - 1].keys, batts: k === 0 ? 0 : arrivals[k - 1].batts, goneBatts: null, face: "down", emerged: -1, gone: -1,
      exit: k === 0 ? -1 : L.pouts[arrivals[k - 1].via] ?? -1, at: k === 0 ? 0 : L.portalT?.[arrivals[k - 1].via] ?? 0, via: -1, goneKeys: null, goal: -1, dead: -1, local: 0, nudged: false, failed: false, last: null,
    });
    this.keys = L.keys.slice(); this.batts = (L.batts || L.keys.map(() => 0)).slice();
    this.power = L.tiles.map((t, i) => (t === "cell" || t === "socket" ? Math.max(0, L.gateT?.[i] ?? 0) : 0));
    this.latched = L.lockN.map(() => false);
    // lockers: the battery in each and who put it there, and every time someone came with empty hands and should have
    // got one: { i, k, t, owed, by }. owed: there was none, so it came out of the future, or it wasn't there at all
    // closed: whether a locker has shut. It does once the self whose battery it is has come for it: from then on nothing
    // put there could reach them, so nothing goes in (Mike: "it could like close")
    this.locker = L.tiles.map(() => 0); this.stocked = L.tiles.map(() => -1); this.opens = []; this.closed = L.tiles.map(() => false);
    this.sealed = L.pins.map(() => false);
    // whose portal each one is: a portal you've gone into is taken from t=0 on, and only that past self can go in (Mike)
    this.owner = L.pins.map((_, p) => { const k = arrivals.slice(0, exists - 1).findIndex((a) => a.via === p); return k < 0 ? (through[p] != null ? crateId(through[p]) : null) : k; });
    // the crates on the map, then one place for each portal, for the crate that comes out of it at t=0. -1: not on the board
    this.crates = (L.crates || []).slice();
    if (L.vanish && this.crates.length) L.pins.forEach((i, p) => this.crates.push(this.owner[p] != null && through[p] != null ? i : -1));
    this.through = L.pins.map(() => null); // which crate has gone into each portal this time round
    this.queue = this.copies.slice(1).map((c) => c.k);
    const c0 = this.copies[0];
    c0.pos = L.start; c0.emerged = 0;
    this.pickUp(c0);
    this.latch();
    this.open = this.doorsOpen();
  }
  clone() {
    const w = new World(null);
    w.L = this.L; w.last = this.last; w.credit = this.credit; w.onLoan = this.onLoan; w.lent = this.lent; w.locker = this.locker.slice(); w.stocked = this.stocked.slice(); w.opens = this.opens.slice(); w.closed = this.closed.slice(); w.exists = this.exists;
    w.copies = this.copies.map((c) => ({ ...c }));
    w.keys = this.keys.slice(); w.batts = this.batts.slice(); w.power = this.power.slice(); w.latched = this.latched.slice();
    w.owner = this.owner; w.sealed = this.sealed.slice(); w.crates = this.crates.slice(); w.through = this.through.slice(); w.queue = this.queue.slice(); w.open = this.open.slice();
    return w;
  }
  // on the board: came out, hasn't gone into a portal, hasn't reached the goal (your timeline ends
  // there) and hasn't been crushed
  present(c) { return c.emerged >= 0 && c.gone < 0 && c.goal < 0 && c.dead < 0; }
  occupant(i) { return this.copies.find((c) => c.pos === i && this.present(c)); }
  crateAt(i) { return this.crates.indexOf(i); }
  // does locker i still have its battery out of the future? It's for the one who's living now, once: lent says which
  // past self already took it (simulate)
  offers(i) { return this.credit && this.L.tiles[i] === "locker" && this.lent[i] == null && !this.opens.some((o) => o.i === i && o.owed); }
  useLocker(c, t) {
    const i = c.pos;
    if (this.closed[i]) { c.refused = c.batts > 0; return; }
    if (c.batts > 0) { if (!this.locker[i]) { this.locker[i] = c.batts; this.stocked[i] = c.k; c.batts = 0; } return; }
    const mine = c.k === (this.lent[i] ?? this.last);
    if (this.locker[i]) { this.opens.push({ i, k: c.k, t, owed: false, by: this.stocked[i] }); c.batts = this.locker[i]; this.locker[i] = 0; this.closed[i] = this.lent[i] === c.k; return; }
    if (!mine || this.opens.some((o) => o.i === i && (o.owed || o.k === c.k))) return;
    if (this.offers(i) || (this.onLoan && this.lent[i] === c.k)) c.batts = FOREVER;
    this.opens.push({ i, k: c.k, t, owed: true }); this.closed[i] = true;
  }
  pickUp(c, t = 0) {
    // everything happens by walking. You hold one key at most: stepping onto a key with empty hands
    // picks it up; stepping onto an empty lock with a key puts it in; onto a full lock with empty
    // hands takes it back out
    const L = this.L, keys = this.keys;
    if (L.tiles[c.pos] === "lock" && c.keys > 0 && keys[c.pos] === 0) { c.keys--; keys[c.pos] = 1; }
    else if (keys[c.pos] > 0 && c.keys === 0) { c.keys = 1; keys[c.pos]--; }
    // batteries work like keys: you carry one at most, and c.batts is its charge in turns (0 = none).
    // Stepping onto one with empty hands picks it up; onto an empty socket puts yours in, where it
    // burns a turn of charge each turn; onto a socket with a battery in it with empty hands takes it
    // back out, with whatever charge it has left
    if (this.batts[c.pos] > 0 && c.batts === 0) { c.batts = this.batts[c.pos]; this.batts[c.pos] = 0; }
    if (L.tiles[c.pos] === "locker") this.useLocker(c, t);
    if (L.tiles[c.pos] === "socket") {
      if (this.power[c.pos] === 0 && c.batts > 0) { this.power[c.pos] = c.batts; c.batts = 0; }
      else if (this.power[c.pos] > 0 && c.batts === 0) { c.batts = this.power[c.pos]; this.power[c.pos] = 0; }
    }
  }
  // doors of a color open while every plate of that color is held down (by someone or a crate), or
  // once every lock of that color has held a key at the same time, or while every socket (or battery cell)
  // of that color is powered
  doorsOpen() {
    const { plates, locks, powered, colorOf } = infoOf(this.L);
    return [0, 1, 2].map((col) => {
      const ps = plates.filter((i) => colorOf(i) === col), cs = powered.filter((i) => colorOf(i) === col);
      const pressed = ps.length > 0 && ps.every((i) => this.crateAt(i) >= 0 || this.occupant(i));
      return pressed || locks.some((i) => colorOf(i) === col && this.latched[i]) || (cs.length > 0 && cs.every((i) => this.power[i] > 0));
    });
  }
  // a gate shuts for good at its turn
  shut(i, t) { return this.L.tiles[i] === "gate" && infoOf(this.L).gateT[i] <= t; }
  // a portal that `c` can't go into: used, or a past self's to use
  taken(p, c) { return this.sealed[p] || (this.owner[p] != null && this.owner[p] !== c?.k); }
  // a used portal that's bare floor to `c` (a self, or a crate's { k: crateId })
  gone(i, c) { return this.L.vanish && this.L.tiles[i] === "portal" && this.taken(this.L.pairOf[i], c); }
  // is square i closed to c?
  blocked(i, t, c) {
    const L = this.L, tl = L.tiles[i];
    return tl === "wall" || tl === "cell" || (tl === "door" && !this.open[infoOf(L).colorOf(i)]) || (tl === "portal" && !L.vanish && this.taken(L.pairOf[i], c)) || this.shut(i, t);
  }
  // the kinds of square crate `box` can go onto: bare floor, a plate, a belt, and with `vanish` a portal, used or not
  crateSits(i, box) {
    const L = this.L, tl = L.tiles[i];
    return (tl === "floor" || tl === "plate" || tl === "belt" || (tl === "portal" && L.vanish && !this.blocked(i, 0, { k: crateId(box) }))) && i !== L.start && !this.keys[i] && !this.batts[i];
  }
  crateFits(i, box) { return this.crateSits(i, box) && this.crateAt(i) < 0 && !this.occupant(i); }
  // put crate `box` on square i, or in the portal there if it's one it can go into
  moveCrate(box, i) {
    const p = this.L.tiles[i] === "portal" && !this.gone(i, { k: crateId(box) }) ? this.L.pairOf[i] : -1;
    this.crates[box] = p < 0 ? i : -1;
    if (p >= 0) { this.sealed[p] = true; this.through[p] = box; }
  }
  // arrivals come out of their portal at its target turn: everyone due comes out at once, each from
  // their own portal, as soon as that tile is clear
  emerge(t) {
    for (const k of this.queue.slice()) {
      const c = this.copies[k];
      if (c.exit < 0 || t < c.at || this.occupant(c.exit)) continue;
      this.queue.splice(this.queue.indexOf(k), 1); c.pos = c.exit; c.emerged = t; this.pickUp(c, t);
    }
  }
  // one turn: everyone present presses actionOf(copy), oldest first
  // One turn. A door counts as open for stepping into if it's open at the end of the turn, the same
  // way you can step out of a door on the turn it closes. So the moves are tried with the doors as
  // they are; if that opens some, they're tried again with those open too, leaving out any that don't
  // really end up open. A door that was already open may shut meanwhile: that changes nothing for the rest.
  turn(t, actionOf) {
    const { colorOf } = infoOf(this.L);
    const base = this.clone(), before = this.open.slice();
    let w = base.clone(); w.step(t, actionOf, before);
    let opening = w.doorsOpen().map((o, i) => o && !before[i]);
    while (opening.some(Boolean)) {
      const w2 = base.clone(); w2.open = before.map((o, i) => o || opening[i]); w2.step(t, actionOf, before);
      const end = w2.doorsOpen();
      if (opening.every((o, i) => !o || end[i])) { w = w2; break; }
      opening = opening.map((o, i) => o && end[i]);
    }
    // keep this world's own objects (callers hold on to its copies), just with the chosen turn's values
    this.copies.forEach((c, i) => Object.assign(c, w.copies[i]));
    for (const k of ["keys", "batts", "power", "latched", "sealed", "crates", "through", "queue", "locker", "stocked", "opens", "closed"]) this[k].splice(0, this[k].length, ...w[k]);
    // a door that closes on someone standing in it crushes them, and so does a gate when it shuts
    this.open = this.doorsOpen();
    for (const c of this.copies) if (this.present(c) && ((this.L.tiles[c.pos] === "door" && !this.open[colorOf(c.pos)]) || this.shut(c.pos, t + 1))) c.dead = t + 1;
  }
  // powered belts go by what was on when the turn started (on), not by a door assumed open
  step(t, actionOf, on = this.open) {
    const L = this.L, copies = this.copies;
    for (const c of copies) { c.nudged = false; c.failed = false; c.clash = false; c.refused = false; c.belted = false; c.last = null; c.strain = false; c.belt = null; c.walled = false; }
    const from = copies.map((c) => c.pos);
    // a powered socket burns one bar per turn. It burns at the start of the turn, so a battery that
    // goes in this turn shows all POWER bars and keeps the doors open for exactly POWER turns
    for (let i = 0; i < this.power.length; i++) if (this.power[i] > 0 && this.power[i] !== FOREVER) this.power[i]--;
    const inBounds = (x, y) => x >= 0 && y >= 0 && x < L.w && y < L.h;
    // Everyone moves at once. A move into a tile that someone (or the crate they'd push) is about to
    // leave waits until they've gone, so a line of selves and crates all stepping the same way moves
    // together like a train. Moves still stuck when nothing else can go fail.
    this.belts(t, on);
    let pending = [];
    for (const c of copies) {
      if (!this.present(c)) continue;
      const a = actionOf(c) ?? "wait";
      c.local++;
      c.last = a;
      if (!DIRS[a]) continue;
      c.face = a;
      // held against a wall by the belt under you, you can't walk off it the other way (Mike). Only
      // something solid holds you like that: a crate or another self in the way is a jam, and then you can
      if (c.walled && c.belt === OPPOSITE[a]) { c.strain = true; continue; }
      pending.push(c);
    }
    const tryMove = (c) => {
      const [dx, dy] = DIRS[c.last];
      const x = c.pos % L.w + dx, y = Math.floor(c.pos / L.w) + dy;
      if (!inBounds(x, y)) return "fail";
      const to = y * L.w + x;
      if (this.blocked(to, t, c)) return "fail";
      const other = this.occupant(to), box = this.crateAt(to);
      const bx = x + dx, by = y + dy, beyond = by * L.w + bx;
      const leaving = (o) => o && o !== c && pending.includes(o);
      if (box >= 0) {
        // a crate in the way slides one tile along, if there's room
        if (!inBounds(bx, by)) return "fail";
        if (!this.crateFits(beyond, box)) return leaving(this.occupant(beyond)) ? "wait" : "fail";
        this.moveCrate(box, beyond);
      } else if (other) {
        // someone about to step away: wait for them rather than shove them
        if (leaving(other)) return "wait";
        // a push: the copy in the way moves one tile along, if there's room
        if (!inBounds(bx, by) || this.blocked(beyond, t, other) || this.crateAt(beyond) >= 0) return "fail";
        if (this.occupant(beyond)) return leaving(this.occupant(beyond)) ? "wait" : "fail";
        other.pos = beyond; other.nudged = true;
        this.enter(other, t);
      }
      c.pos = to;
      this.enter(c, t);
      return "moved";
    };
    // two things headed for the same square (two selves, or a self and a crate someone pushes, or
    // a self someone shoves) all stop: nobody gets there first just because of the order they're listed
    const claims = new Map(), claim = (i, c) => claims.set(i, [...(claims.get(i) || []), c]);
    for (const c of pending) {
      const [dx, dy] = DIRS[c.last];
      const x = c.pos % L.w + dx, y = Math.floor(c.pos / L.w) + dy;
      if (!inBounds(x, y)) continue;
      const to = y * L.w + x;
      claim(to, c);
      const bx = x + dx, by = y + dy, other = this.occupant(to);
      if (inBounds(bx, by) && (this.crateAt(to) >= 0 || (other && !pending.includes(other)))) claim(by * L.w + bx, c);
    }
    for (const cs of claims.values()) {
      const who = [...new Set(cs)];
      if (who.length > 1) for (const c of who) { c.failed = true; c.clash = true; pending = pending.filter((o) => o !== c); }
    }
    while (pending.length) {
      let progress = false;
      for (const c of pending.slice()) {
        const r = tryMove(c);
        if (r === "wait") continue;
        if (r === "fail") c.failed = true;
        pending = pending.filter((o) => o !== c);
        progress = true;
      }
      if (!progress) { for (const c of pending) c.failed = true; break; }
    }
    // walking against a belt and getting nowhere
    for (const c of copies) if (c.belted && c.belt === OPPOSITE[c.last] && c.pos === from[c.k]) c.strain = true;
    this.latch();
  }
  // Belts run first, all at once: each carries whoever or whatever crate is on it one tile its way.
  // A rider stops if the way is blocked or someone not on a belt is there; it can follow a rider
  // who's leaving, so a line on a belt moves together; two riders headed for one square both stop
  belts(t, on = this.open) {
    const L = this.L;
    if (!L.belt || !L.belt.some(Boolean)) return;
    const riders = [];
    // a powered belt runs on turns that start with its color on
    const runs = (i) => L.belt[i] && (!(L.color?.[i] >= 0) || on[L.color[i]]);
    for (const c of this.copies) if (this.present(c) && runs(c.pos)) riders.push({ c, pos: c.pos, dir: L.belt[c.pos] });
    this.crates.forEach((p, box) => { if (runs(p)) riders.push({ box, pos: p, dir: L.belt[p] }); });
    const dest = (r) => {
      const [dx, dy] = DIRS[r.dir], x = r.pos % L.w + dx, y = Math.floor(r.pos / L.w) + dy;
      return x >= 0 && y >= 0 && x < L.w && y < L.h ? y * L.w + x : -1;
    };
    let pending = riders.slice();
    const claims = new Map();
    for (const r of pending) { const d = dest(r); if (d >= 0) claims.set(d, [...(claims.get(d) || []), r]); }
    for (const rs of claims.values()) if (rs.length > 1) for (const r of rs) { if (r.c) r.c.clash = true; pending = pending.filter((o) => o !== r); }
    const riderAt = (i) => pending.find((r) => r.pos === i);
    while (pending.length) {
      let progress = false;
      for (const r of pending.slice()) {
        const to = dest(r);
        let ok = to >= 0;
        if (r.c) { r.c.belt = r.dir; if (!ok || this.blocked(to, t, r.c)) { ok = false; r.c.walled = true; } }
        if (ok && r.box != null) ok = this.crateSits(to, r.box);
        if (ok && (this.occupant(to) || this.crateAt(to) >= 0)) {
          if (riderAt(to)) continue; // wait for the rider ahead to move on
          ok = false;
        }
        if (ok) {
          if (r.c) { r.c.pos = to; r.c.belted = true; this.enter(r.c, t); }
          else this.moveCrate(r.box, to);
        }
        pending = pending.filter((o) => o !== r);
        progress = true;
      }
      if (!progress) break;
    }
  }
  // once every lock of a color holds a key at the same time, its doors open for good
  latch() {
    const { locks, colorOf } = infoOf(this.L);
    for (const col of [0, 1]) {
      const ls = locks.filter((i) => colorOf(i) === col);
      if (ls.length && ls.every((i) => this.keys[i] > 0)) for (const i of ls) this.latched[i] = true;
    }
  }
  enter(c, t) {
    const L = this.L;
    this.pickUp(c, t + 1);
    const p = L.tiles[c.pos] === "portal" ? L.pairOf[c.pos] : -1;
    if (p >= 0 && !this.taken(p, c)) { c.gone = t + 1; c.goneKeys = c.keys; c.goneBatts = c.batts; c.via = p; this.sealed[p] = true; }
    else if (L.tiles[c.pos] === "goal" && c.goal < 0) c.goal = t + 1;
  }
  frame(t) {
    return {
      t, open: this.open.slice(), crates: this.crates.slice(), keys: this.keys.slice(), batts: this.batts.slice(), power: this.power.slice(), locker: this.locker.slice(), closed: this.closed.slice(), offer: this.L.tiles.map((_, i) => this.offers(i)), latched: this.latched.slice(), sealed: this.sealed.slice(), through: this.through.slice(), owner: this.owner,
      copies: this.copies.map((c) => ({ k: c.k, local: c.local, pos: c.pos, keys: c.keys, batts: c.batts, face: c.face, here: this.present(c), done: c.goal >= 0, dead: c.dead >= 0,
        waiting: c.emerged < 0, gone: c.gone >= 0, via: c.via, exit: c.exit, nudged: c.nudged, failed: c.failed, clash: c.clash, refused: !!c.refused, strain: c.strain, act: c.last })),
    };
  }
}

// Run the whole timeline.
//   tapes:    one array of actions per copy (copy 0 first)
//   arrivals: arrivals[k] = { keys, batts, via }: copy k+1 comes back out of portal `via` carrying
//             those, or null if copy k never went in (then copy k+1 and everyone after it never
//             exist). A bare number means { keys: n, via: 0 }.
//   through:  through[p] is the crate (its number in World.crates) that goes into portal p, so it's on that square at
//             t=0, or null
//   live:     index of the copy you're playing, or -1 when re-running a finished timeline.
//             The live copy's tape is all it has done so far; the run stops there.
// Returns every turn's state plus what each copy did.
export function simulate(L, tapes, arrivals, { live = -1, credit = true, through = [] } = {}) {
  // which of your past selves took each locker's battery out of the future, in the life you've had so far
  const lent = {};
  if (tapes.length > 1 && L.tiles.includes("locker")) for (let n = 1; n < tapes.length; n++) for (const o of simulate(L, tapes.slice(0, n), arrivals.slice(0, n - 1), { through }).opens) if (o.owed) lent[o.i] ??= o.k;
  const W = new World(L, arrivals, tapes.length, credit, lent, through), copies = W.copies;
  const frames = [];
  let stuck = false;
  for (let t = 0; t <= MAX_TURNS; t++) {
    W.emerge(t);
    frames.push(W.frame(t));
    // is the run over?
    if (live >= 0) {
      const me = copies[live];
      if (!me || me.gone >= 0 || me.goal >= 0 || me.dead >= 0) break;
      if (me.emerged >= 0 && me.local >= tapes[live].length) break;
      if (t === MAX_TURNS) { stuck = true; break; }
    } else {
      const acting = copies.filter((c) => W.present(c) && c.local < tapes[c.k].length);
      if (!acting.length) {
        if (!W.queue.length) break;
        // nobody has presses left, but someone is still waiting inside the portal behind a blocked exit
        if (W.queue.every((k) => copies[k].exit < 0 || W.occupant(copies[k].exit))) { stuck = true; break; }
      }
      if (t === MAX_TURNS) { stuck = true; break; }
    }
    W.turn(t, (c) => tapes[c.k][c.local]);
  }
  return {
    frames, stuck, opens: W.opens, through: W.through.slice(),
    copies: copies.map((c) => ({ k: c.k, emerged: c.emerged, gone: c.gone, goneKeys: c.goneKeys, via: c.via, exit: c.exit, goal: c.goal, dead: c.dead, keys: c.keys })),
    exists: W.exists,
    // departures[k] = keys copy k carried in, or null if it never went in
    departures: tapes.map((_, k) => (copies[k] && copies[k].gone >= 0 ? copies[k].goneKeys : null)),
    // leaves[k] = { keys, batts, via }: what copy k carried in and which portal, or null. The next copy's arrival.
    leaves: tapes.map((_, k) => (copies[k] && copies[k].gone >= 0 ? { keys: copies[k].goneKeys, batts: copies[k].goneBatts, via: copies[k].via } : null)),
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Find the consistent timeline. `start` is round 0: the departures from what you played, and `through` the crates
// that went into a portal in it (see simulate).
//   upTo: copies 0..upTo-1 must all go into the portal (the copies whose tapes are complete)
//   goalCopy: if set, that copy must reach the goal in the settled timeline
// Returns { ok, reason, rounds, arrivals, through, sim, cycle }. A round is { arrivals, through }
export function settle(L, tapes, start, { upTo, goalCopy = -1, maxRounds = 24, through = [] } = {}) {
  let D = { arrivals: start.map(arrival), through: L.pins.map((_, p) => through[p] ?? null) };
  const rounds = [D];
  for (let r = 0; r < maxRounds; r++) {
    const sim = simulate(L, tapes, D.arrivals, { through: D.through });
    const next = { arrivals: sim.leaves.slice(0, upTo), through: sim.through };
    const prevIdx = rounds.findIndex((x) => same(x, next));
    const end = (res) => ({ rounds, ...next, sim, ...res });
    if (prevIdx === rounds.length - 1) {
      // two rounds in a row agree: consistent
      const missing = next.arrivals.findIndex((d) => d == null);
      if (missing >= 0) return end({ ok: false, reason: "vanish", copy: missing });
      if (goalCopy >= 0 && !(sim.copies[goalCopy] && sim.copies[goalCopy].goal >= 0)) return end({ ok: false, reason: "nogoal", copy: goalCopy });
      if (sim.stuck) return end({ ok: false, reason: "stuck" });
      return end({ ok: true });
    }
    if (prevIdx >= 0) return end({ ok: false, reason: "cycle", rounds: rounds.concat([next]), cycle: rounds.slice(prevIdx) });
    rounds.push(next);
    D = next;
  }
  return { ok: false, reason: "diverge", rounds, ...D, sim: simulate(L, tapes, D.arrivals, { through: D.through }) };
}

// ---- a playthrough: the state the page keeps, with undo ----

export function newGame(L) {
  return { tapes: [[]], arrivals: [], through: [], live: 0, solved: null };
}

// what the live copy sees right now
export function liveSim(L, g) {
  return simulate(L, g.tapes.slice(0, g.live + 1), g.arrivals, { live: g.live, through: g.through });
}

// A run ended, but someone took a battery from a locker that nobody put there: what really happens is that they find
// it empty. The settled timeline for that, or null
function emptyLocker(L, tapes, start, s) {
  if (!L.tiles.includes("locker") || (s.ok && !s.sim.opens.some((o) => o.owed))) return null;
  const arrivals = s.ok ? s.arrivals : start.map(arrival), sim = simulate(L, tapes, arrivals, { credit: false, through: s.through }), owed = sim.opens.find((o) => o.owed);
  return owed ? { ...s, ok: false, reason: "empty", copy: owed.k, owed, arrivals, sim } : null;
}

// Press a button as the live copy. Returns { game, event } where event is null, or
//   { type: "loop", settle } when you went into the portal (settle.ok says whether it held)
//   { type: "goal", settle } when you reached the goal
//   { type: "dead", sim } when a door closed on you
// Turns where the live copy is still inside the portal (the exit is blocked) pass by themselves.
export function press(L, g, action) {
  const tapes = g.tapes.map((t) => t.slice());
  tapes[g.live].push(action);
  const game = { ...g, tapes };
  const sim = liveSim(L, game);
  const me = sim.copies[g.live];
  // the crates in portals: as you played it, and one that hasn't gone in yet is assumed to, like a past self below
  const through = L.pins.map((_, p) => sim.through[p] ?? g.through?.[p] ?? null);
  if (me && me.dead >= 0) return { game, event: { type: "dead", sim } };
  if (me && me.gone >= 0) {
    // round 0 is what you played; past selves that haven't reached their portal yet are assumed
    // to do what they did last time
    const start = sim.leaves.slice(0, g.live + 1).map((l, k) => l ?? (k < g.live ? g.arrivals[k] : null));
    const s = settle(L, tapes, start, { upTo: g.live + 1, through });
    if (!s.ok) return { game, event: { type: "loop", settle: emptyLocker(L, tapes, start, s) ?? s } };
    return {
      game: { tapes: tapes.concat([[]]), arrivals: s.arrivals, through: s.through, before: g.through, live: g.live + 1, solved: null },
      event: { type: "loop", settle: s },
    };
  }
  if (me && me.goal >= 0) {
    const start = sim.leaves.slice(0, g.live).map((l, k) => l ?? g.arrivals[k]);
    const s = settle(L, tapes, start, { upTo: g.live, goalCopy: g.live, through });
    const empty = emptyLocker(L, tapes, start, s);
    if (empty) return { game, event: { type: "goal", settle: empty } };
    return { game: { ...game, solved: s.ok ? s : null }, event: { type: "goal", settle: s } };
  }
  return { game, event: null };
}
