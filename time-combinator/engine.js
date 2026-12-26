// Time Combinator engine: a turn-based grid where you can step into a portal and come back out of
// the same portal at turn 0, next to every earlier version of yourself. Pure functions, no DOM.
//
// Model
// - Copy 0 starts on S at turn 0. Copy k (k >= 1) is copy k-1 after it stepped into a portal:
//   comes back out of the same portal at turn 0 (portals move you through time, not space),
//   carrying whatever copy k-1 carried in. If the tile is occupied it waits inside until it's
//   clear, so copies never stack.
// - Portals are single use: a portal is open from turn 0 for anyone, and once someone goes into it it's sealed and
//   only goo on the floor that anyone can walk over (Mike, 2026-12-23), or, if it needs power, burnt out and in the way. So a level gives you one trip back per portal. If you go into the one
//   your past self still has to use, your past self can't, which is a paradox like any other.
// - Every copy is a tape of button presses, one per turn of its own life. Ghosts replay their
//   tapes in a live simulation, so pushing one changes where it goes. A press that does nothing
//   (walking into a wall) fails quietly.
// - Keys: you hold at most one, and everything happens by walking (see pickUp below).
// - Two rooms side by side: a map with two S and two G, the left half of it one room and the right half the other. Your
//   presses move a robot in each, so every stretch of your life is two copies, one per side: copies[life * 2 + side].
//   A portal or an exit takes you only when both of you are standing on one on the same turn; alone, you just stand on
//   it. Doors and whatever opens them are shared by both rooms.
// - You explode when your age hits 100 (Mike): every turn you've lived counts, over all your trips back. That turn
//   gets you nowhere, not even into the exit or a portal, so no past self was ever that old.
// - A timeline is consistent when what every copy carries into the portal equals what the next
//   copy came out with. settle() finds that by re-running the loop: start from what you played,
//   feed each round's departures back in as arrivals, and stop when two rounds match. A repeat
//   of an older round is a paradox: it would flip between timelines forever.

export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };
export const ACTIONS = ["up", "down", "left", "right", "wait"];

// Level text: one char per tile.
//   #  wall          .  floor        S  start         G  goal
//   Y  exit for your younger self: the level is done once a past self gets out through it and you've gone back into the portal
//      you came out of, with the same hands (see closedLoop)
//   P  portal: back to turn 0, on the same tile      k  key        b  battery
//   T / U / V  powered portal (teal / blue / green): you can only go in while its color is on, the way you can only go
//          through a door while it's open (the turn it comes on counts). Coming back out of it at t=0 takes no power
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
//   w  battery built into the wall that never runs out, in a color of its own: it keeps the portals W on
//   g  gate (old, levels now use battery doors): open until it shuts at turn N for good (N comes from meta.gates, in reading order),
//      crushing anyone standing in it
//   L / M  a lock (A / B) that starts with a key in it
//   C  a crate already sitting on an A plate
//   > < ^ v  conveyor belt: at the start of each turn, before anyone steps, it carries whoever or
//      whatever crate is on it one tile its way
//   → ← ↑ ↓ / ⇒ ⇐ ⇑ ⇓  powered belt (A / B): only runs on turns that start with its color on (the
//      same thing that opens that color's doors)
//   ] [ ' ,  the plain belts > < ^ v with a crate already riding on them
//   x  crumbling floor: holds one thing (a self or a crate) once, for as long as it stays. When that leaves, the floor
//      falls away, and there's a pit for the rest of the timeline. Whoever comes next falls in, also someone right
//      behind on the same turn, and so does a crate
//   c  crate: pushed one tile when you walk into it, if there's room. Holds plates down. Can only
//      sit on floor and plates
export function parseLevel(text, meta = {}) {
  let rows = text.trim().split("\n").map((r) => r.trim());
  // an optional last line "@ 5 8" gives the gates' shut turns, so a level's text says everything
  const at = rows.findIndex((r) => r.startsWith("@"));
  if (at >= 0) { meta = { ...meta, gates: rows[at].slice(1).trim().split(/\s+/).filter(Boolean).map((n) => (n === "∞" ? FOREVER : Number(n))) }; rows = rows.filter((_, i) => i !== at); }
  // and an optional line "~ 1 1" the shape its timeline has to have: how many portals the way from the start to the exit goes
  // through, then how many each loop beside it does (see shapeOf). "~ 0 1 1": straight out, and two portals that each lead to themselves
  const tilde = rows.findIndex((r) => r.startsWith("~")), wants = tilde >= 0 ? rows[tilde].slice(1).trim().split(/\s+/).map(Number) : null;
  if (tilde >= 0) rows = rows.filter((_, i) => i !== tilde);
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const tiles = [], keys = [], lockN = [], batts = [], color = [], gateT = [], crates = [], belt = [];
  const BELTS = {};
  BELT_CHARS.forEach((set, k) => DIR4.forEach((d, j) => { BELTS[set[j]] = [d, k - 1]; }));
  for (const [c, under] of Object.entries(RIDING)) BELTS[c] = BELTS[under];
  let gi = 0;
  const starts = [], goals = []; let torch = false;
  const pins = [], pouts = [];
  const colored = { p: ["plate", 0], q: ["plate", 1], D: ["door", 0], E: ["door", 1], F: ["door", 2], s: ["socket", 0], t: ["socket", 1], r: ["socket", 2], T: ["portal", 0], U: ["portal", 1], V: ["portal", 2], W: ["portal", 3], 1: ["lock", 0], 2: ["lock", 1] };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = rows[y][x] ?? "#", i = y * w + x;
    keys[i] = 0; lockN[i] = 0; batts[i] = 0; color[i] = -1; gateT[i] = -1; belt[i] = null;
    let t = "floor";
    if (c === "#") t = "wall";
    else if (c === "S") starts.push(i);
    else if (c === "G" || c === "Y") { t = "goal"; goals.push(i); torch ||= c === "Y"; }
    else if (c === "J") t = "locker";
    else if (c === "x") t = "crumble";
    else if (c === "P") { t = "portal"; pins.push(i); }
    else if (c === "k") keys[i] = 1;
    else if (c === "b") batts[i] = meta.gates?.[gi++] ?? POWER; // a battery's charge, in turns
    else if (c === "c") crates.push(i);
    else if (c === "C") { t = "plate"; color[i] = 0; crates.push(i); } // a crate already on a plate
    else if (BELTS[c]) { t = "belt"; [belt[i], color[i]] = BELTS[c]; if (RIDING[c]) crates.push(i); }
    else if (c === "g") { t = "gate"; gateT[i] = meta.gates?.[gi++] ?? 8; }
    else if (c === "A" || c === "B") { t = "socket"; color[i] = c === "A" ? 0 : 1; gateT[i] = meta.gates?.[gi++] ?? FOREVER; }
    else if (c === "u") { t = "cell"; color[i] = 2; gateT[i] = meta.gates?.[gi++] ?? 8; }
    else if (c === "w") { t = "cell"; color[i] = ALWAYS; gateT[i] = FOREVER; }
    else if (c === "L" || c === "M") { t = "lock"; lockN[i] = 1; color[i] = c === "L" ? 0 : 1; keys[i] = 1; } // a lock that starts with a key in it
    else if (colored[c]) { [t, color[i]] = colored[c]; if (t === "lock") lockN[i] = 1; if (t === "portal") pins.push(i); }
    else if (c >= "3" && c <= "9") { t = "lock"; lockN[i] = 1; color[i] = 0; }
    tiles[i] = t;
  }
  // pairOf[i] = which portal tile i is. A portal sends you back to its target turn (portalT) on its
  // own tile; every portal goes to t=0 for now
  const pairOf = tiles.map(() => -1);
  pins.forEach((i, n) => { pairOf[i] = n; pouts.push(i); });
  const portalT = pins.map(() => 0);
  // two starts, one in each half: two rooms, left then right
  const side = (i) => (i % w < w / 2 ? 0 : 1), sides = starts.some((i) => side(i) !== side(starts[0])) ? 2 : 1;
  const bySide = (all) => (sides === 1 ? all.slice(-1) : [0, 1].flatMap((n) => all.filter((i) => side(i) === n).slice(-1)));
  const start = bySide(starts)[0] ?? -1, goal = bySide(goals)[0] ?? -1;
  return { w, h, tiles, keys, lockN, batts, color, gateT, crates, belt, start, goal, starts: bySide(starts), goals: bySide(goals), torch, ...(wants && { wants }), sides, pins, pouts, pairOf, portalT, pin: pins[0] ?? -1, pout: pouts[0] ?? -1 };
}

const CHAR = { plate: "pq", door: "DEF", socket: "str", lock: "12" };
// belt chars by power color (none, A, B), in the order of DIR4
const DIR4 = ["right", "left", "up", "down"];
const RIDING = { "]": ">", "[": "<", "'": "^", ",": "v" };
const BELT_CHARS = [[">", "<", "^", "v"], ["→", "←", "↑", "↓"], ["⇒", "⇐", "⇑", "⇓"]];
export function levelToText(L) {
  let out = [];
  for (let y = 0; y < L.h; y++) {
    let r = "";
    for (let x = 0; x < L.w; x++) {
      const i = y * L.w + x, t = L.tiles[i];
      r += L.tiles[i] === "plate" && L.crates?.includes(i) && !(L.color?.[i] > 0) ? "C" : (L.starts ?? [L.start]).includes(i) ? "S" : t === "wall" ? "#" : t === "locker" ? "J" : t === "crumble" ? "x" : t === "goal" ? (L.torch ? "Y" : "G") : t === "portal" ? "PTUVW"[(L.color?.[i] ?? -1) + 1] : t === "gate" ? "g" : t === "cell" ? (L.color[i] === ALWAYS ? "w" : "u") : t === "belt" && !(L.color?.[i] >= 0) && L.crates?.includes(i) ? "][',"[DIR4.indexOf(L.belt[i])] : t === "belt" ? BELT_CHARS[(L.color?.[i] ?? -1) + 1][DIR4.indexOf(L.belt[i])]
        : t === "lock" && L.keys[i] ? "LM"[Math.max(0, L.color?.[i] ?? 0)]
        : t === "socket" && L.gateT?.[i] > 0 ? "AB"[Math.max(0, L.color?.[i] ?? 0)]
        : CHAR[t] ? CHAR[t][Math.max(0, L.color?.[i] ?? 0)]
        : L.crates?.includes(i) ? "c" : L.keys[i] ? "k" : L.batts?.[i] ? "b" : ".";
    }
    out.push(r);
  }
  // the "@" line: each gate's shut turn, battery cell's and battery's charge, in reading order
  const nums = [];
  L.tiles.forEach((t, i) => { if (L.gateT?.[i] >= 0 && L.color[i] !== ALWAYS) nums.push(L.gateT[i]); else if (L.batts?.[i] > 0 && t !== "cell") nums.push(L.batts[i]); });
  if (L.wants) out.push("~ " + L.wants.join(" "));
  if (nums.length) out.push("@ " + nums.map((n) => (n === FOREVER ? "∞" : n)).join(" "));
  return out.join("\n");
}

// the gates' shut turns in reading order, for a level's meta
export const gatesOf = (L) => L.gateT.filter((n) => n >= 0);

export function checkLevel(L) {
  const missing = [];
  if (L.start < 0) missing.push("a start");
  if (L.goal < 0 || L.goals?.length < L.sides) missing.push(L.sides > 1 ? "an exit in each room" : "an exit");
  return missing;
}

// two rooms: how many robots you are at once, and which stretch of your life copy k is in
export const sidesOf = (L) => L?.sides ?? 1;
export const lifeOf = (L, k) => Math.floor(k / sidesOf(L));
const MAX_TURNS = 600;
export const POWER = 4;
// the age that kills you
export const OLD = 100;
// a battery that never runs out, written ∞ on a level's "@" line
export const FOREVER = 999;
// the color of a battery built into the wall that never runs out (w), and of the portals it keeps on (W). No door has it
export const ALWAYS = 3;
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
  // ages: how old each stretch of your life starts out. Left out (a search), nobody dies of old age
  constructor(L, arrivals, n, credit = true, lent = {}, ages = null) {
    this.L = L; this.ages = ages; this.last = n - 1; this.credit = credit; this.lent = lent;
    // with a portal still to go, a later you can still pay a locker back, so until then a past self keeps what it took
    if (!L) return; // clone() fills the rest in
    const N = (this.sides = sidesOf(L));
    this.onLoan = credit && (n - 1) * N < L.pins.length;
    arrivals = arrivals.map(arrival);
    // who exists: copy k exists if every earlier copy went in (according to the arrivals guess)
    let exists = N;
    for (let k = 0; k < n - 1; k++) { if (Array.from({ length: N }, (_, j) => arrivals[k * N + j]).some((a) => a == null)) break; exists += N; }
    this.exists = exists;
    this.copies = [];
    for (let k = 0; k < exists; k++) this.copies.push({
      k, life: Math.floor(k / N), pos: -1, keys: k < N ? 0 : arrivals[k - N].keys, batts: k < N ? 0 : arrivals[k - N].batts, goneBatts: null, face: "down", emerged: -1, gone: -1,
      exit: k < N ? -1 : L.pouts[arrivals[k - N].via] ?? -1, at: k < N ? 0 : L.portalT?.[arrivals[k - N].via] ?? 0, via: -1, goneKeys: null, goal: -1, dead: -1, fell: false, boom: false, local: 0, nudged: false, failed: false, last: null,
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
    this.crates = (L.crates || []).slice();
    // crumbling floor that has fallen away, and the pit each crate that's gone (at -1) fell into
    this.broken = L.tiles.map(() => false); this.sunk = this.crates.map(() => -1); this.jammed = this.crates.map(() => false);
    this.queue = this.copies.slice(N).map((c) => c.k);
    for (const c of this.copies.slice(0, N)) { c.pos = L.starts?.[c.k] ?? L.start; c.emerged = 0; this.pickUp(c); }
    this.latch();
    this.open = this.doorsOpen();
  }
  clone() {
    const w = new World(null);
    w.L = this.L; w.sides = this.sides; w.last = this.last; w.ages = this.ages; w.credit = this.credit; w.onLoan = this.onLoan; w.lent = this.lent; w.locker = this.locker.slice(); w.stocked = this.stocked.slice(); w.opens = this.opens.slice(); w.closed = this.closed.slice(); w.exists = this.exists;
    w.copies = this.copies.map((c) => ({ ...c }));
    w.keys = this.keys.slice(); w.batts = this.batts.slice(); w.power = this.power.slice(); w.latched = this.latched.slice();
    w.film = this.film; w.sealed = this.sealed.slice(); w.crates = this.crates.slice(); w.broken = this.broken.slice(); w.sunk = this.sunk.slice(); w.jammed = this.jammed.slice(); w.queue = this.queue.slice(); w.open = this.open.slice();
    return w;
  }
  // on the board: came out, hasn't gone into a portal, hasn't reached the goal (your timeline ends
  // there) and hasn't been crushed
  present(c) { return c.emerged >= 0 && c.gone < 0 && c.goal < 0 && c.dead < 0; }
  occupant(i) { return this.copies.find((c) => c.pos === i && this.present(c)); }
  isStart(i) { return this.L.starts?.includes(i) ?? i === this.L.start; }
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
    return [0, 1, 2, ALWAYS].map((col) => {
      const ps = plates.filter((i) => colorOf(i) === col), cs = powered.filter((i) => colorOf(i) === col);
      const pressed = ps.length > 0 && ps.every((i) => this.crateAt(i) >= 0 || this.occupant(i));
      return pressed || locks.some((i) => colorOf(i) === col && this.latched[i]) || (cs.length > 0 && cs.every((i) => this.power[i] > 0));
    });
  }
  // a gate shuts for good at its turn
  shut(i, t) { return this.L.tiles[i] === "gate" && infoOf(this.L).gateT[i] <= t; }
  // where a used portal was. A plain one is goo, which is as good as floor; one that needs power is burnt out, and blocks (Mike)
  goo(i) { return this.L.tiles[i] === "portal" && this.sealed[this.L.pairOf[i]] && !(this.L.color?.[i] >= 0); }
  burnt(i) { return this.L.tiles[i] === "portal" && this.sealed[this.L.pairOf[i]] && this.L.color?.[i] >= 0; }
  // a portal of a color works only while that color is on
  dark(i) { const col = this.L.tiles[i] === "portal" ? this.L.color?.[i] ?? -1 : -1; return col >= 0 && !this.open[col]; }
  // is square i closed to c?
  blocked(i, t, c) {
    const L = this.L, tl = L.tiles[i];
    return tl === "wall" || tl === "cell" || (tl === "door" && !this.open[infoOf(L).colorOf(i)]) || this.burnt(i) || this.dark(i) || this.shut(i, t);
  }
  // a crate only goes onto bare floor or a plate
  crateFits(i) {
    const L = this.L;
    return (this.goo(i) || L.tiles[i] === "floor" || L.tiles[i] === "plate" || L.tiles[i] === "belt" || L.tiles[i] === "crumble") && !this.isStart(i) && !this.keys[i] && !this.batts[i] && this.crateAt(i) < 0 && !this.occupant(i);
  }
  // arrivals come out of their portal at its target turn: everyone due comes out at once, each from
  // their own portal, as soon as that tile is clear
  emerge(t) {
    for (const k of this.queue.slice()) {
      const c = this.copies[k];
      // (two rooms: both of you come out together)
      const pair = this.copies.filter((o) => o.life === c.life);
      if (pair.some((o) => o.exit < 0 || t < o.at || (o.emerged < 0 && this.occupant(o.exit)))) continue;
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
    for (const k of ["keys", "batts", "power", "latched", "sealed", "crates", "queue", "locker", "stocked", "opens", "closed", "broken", "sunk", "jammed"]) this[k].splice(0, this[k].length, ...w[k]);
    this.mid = w.mid ?? null;
    // a door that closes on someone standing in it crushes them, and so does a gate when it shuts
    this.open = this.doorsOpen();
    for (const c of this.copies) if (this.present(c) && ((this.L.tiles[c.pos] === "door" && !this.open[colorOf(c.pos)]) || this.shut(c.pos, t + 1))) c.dead = t + 1;
    // a portal that needs power is a door too (Mike): losing it on the very turn you go in crushes you, and you never went.
    // Only its closing does that, so coming out of one that has no power is fine
    const closing = (c) => { const col = this.L.tiles[c.pos] === "portal" ? this.L.color?.[c.pos] ?? -1 : -1; return col >= 0 && before[col] && !this.open[col]; };
    for (const c of this.copies) if ((this.present(c) || c.gone === t + 1) && closing(c)) {
      this.staysHere(c.life, t); // (two rooms: then the other one of you hasn't left either)
      c.dead = t + 1;
    }
    if (this.ages) for (const c of this.copies) if ((this.present(c) || c.gone === t + 1 || c.goal === t + 1) && this.ages[c.life] + c.local >= OLD) { this.staysHere(c.life, t); c.dead = t + 1; c.boom = true; }
  }
  // someone who went into a portal or the exit this turn never got to
  staysHere(life, t) {
    for (const o of this.copies) if (o.life === life) {
      if (o.gone === t + 1) { this.sealed[o.via] = false; o.gone = -1; o.via = -1; o.goneKeys = o.goneBatts = 0; }
      if (o.goal === t + 1) o.goal = -1;
    }
  }
  // what stands on crumbling floor right now: [tile, self or crate number]
  loads() {
    const L = this.L, on = (i) => i >= 0 && L.tiles[i] === "crumble";
    return [...this.copies.filter((c) => this.present(c) && on(c.pos)).map((c) => [c.pos, c]), ...this.crates.flatMap((p, box) => (on(p) ? [[p, box]] : []))];
  }
  // whoever and whatever is over a pit falls in
  drop(t) {
    for (const [i, who] of this.loads()) if (this.broken[i]) { if (typeof who === "number") { this.crates[who] = -1; this.sunk[who] = i; } else { who.dead = t + 1; who.fell = true; } }
  }
  // powered belts go by what was on when the turn started (on), not by a door assumed open
  step(t, actionOf, on = this.open) {
    const L = this.L, copies = this.copies;
    for (const c of copies) { c.nudged = false; c.failed = false; c.clash = false; c.refused = false; c.belted = false; c.last = null; c.strain = false; c.belt = null; c.walled = false; }
    const from = copies.map((c) => c.pos); this.jammed.fill(false);
    // a powered socket burns one bar per turn. It burns at the start of the turn, so a battery that
    // goes in this turn shows all POWER bars and keeps the doors open for exactly POWER turns
    for (let i = 0; i < this.power.length; i++) if (this.power[i] > 0 && this.power[i] !== FOREVER) this.power[i]--;
    const inBounds = (x, y) => x >= 0 && y >= 0 && x < L.w && y < L.h;
    // Everyone moves at once. A move into a tile that someone (or the crate they'd push) is about to
    // leave waits until they've gone, so a line of selves and crates all stepping the same way moves
    // together like a train. Moves still stuck when nothing else can go fail.
    const floor = L.tiles.includes("crumble"), stood = floor ? this.loads() : [];
    this.belts(t, on);
    if (floor) { this.drop(t); stood.push(...this.loads()); }
    // the moment between the belts' push and everyone's own step, for the page to show: what the push alone did
    if (this.film && this.pushes) this.mid = { ...this.frame(t), open: on.slice(), pushes: this.pushes };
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
        if (!this.crateFits(beyond)) return leaving(this.occupant(beyond)) ? "wait" : "fail";
        this.crates[box] = beyond;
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
    const claims = new Map(), claim = (i, c) => claims.set(i, [...(claims.get(i) || []), c]), pushers = this.crates.map(() => 0);
    for (const c of pending) {
      const [dx, dy] = DIRS[c.last];
      const x = c.pos % L.w + dx, y = Math.floor(c.pos / L.w) + dy;
      if (!inBounds(x, y)) continue;
      const to = y * L.w + x;
      claim(to, c); const box = this.crateAt(to); if (box >= 0) pushers[box]++;
      const bx = x + dx, by = y + dy, other = this.occupant(to);
      if (inBounds(bx, by) && (this.crateAt(to) >= 0 || (other && !pending.includes(other)))) claim(by * L.w + bx, c);
    }
    for (const cs of claims.values()) {
      const who = [...new Set(cs)];
      if (who.length > 1) for (const c of who) { c.failed = true; c.clash = true; pending = pending.filter((o) => o !== c); }
    }
    pushers.forEach((n, box) => { this.jammed[box] = n > 1; }); // two selves pushing one crate: it goes nowhere, and the page shows why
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
    // floor that something has left falls away, and then whoever took its place goes down with it
    if (floor) { for (const [i, who] of stood) if ((typeof who === "number" ? this.crates[who] : who.pos) !== i) this.broken[i] = true; this.drop(t); }
    if (this.sides > 1) this.leaveTogether(t);
    this.latch();
  }
  // Belts run first, all at once: each carries whoever or whatever crate is on it one tile its way.
  // A rider stops if the way is blocked or someone not on a belt is there; it can follow a rider
  // who's leaving, so a line on a belt moves together; two riders headed for one square both stop
  belts(t, on = this.open) {
    const L = this.L; this.pushes = null;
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
    for (const rs of claims.values()) if (rs.length > 1) for (const r of rs) { r.clash = true; if (r.c) r.c.clash = true; pending = pending.filter((o) => o !== r); }
    const riderAt = (i) => pending.find((r) => r.pos === i);
    while (pending.length) {
      let progress = false;
      for (const r of pending.slice()) {
        const to = dest(r);
        let ok = to >= 0;
        if (r.c) { r.c.belt = r.dir; if (!ok || this.blocked(to, t, r.c)) { ok = false; r.c.walled = true; } }
        if (ok && r.box != null) ok = (this.goo(to) || ["floor", "plate", "belt", "crumble"].includes(L.tiles[to])) && !this.isStart(to) && !this.keys[to] && !this.batts[to];
        if (ok && (this.occupant(to) || this.crateAt(to) >= 0)) {
          if (riderAt(to)) continue; // wait for the rider ahead to move on
          ok = false;
        }
        if (ok) {
          if (r.c) { r.c.pos = to; r.c.belted = true; this.enter(r.c, t); }
          else this.crates[r.box] = to;
          r.ok = true;
        }
        pending = pending.filter((o) => o !== r);
        progress = true;
      }
      if (!progress) break;
    }
    // who was on a running belt, which way it went, and whether it got them anywhere
    if (riders.length) this.pushes = riders.map((r) => ({ k: r.c?.k, box: r.box, dir: r.dir, ok: !!r.ok, clash: !!r.clash }));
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
    if (this.sides > 1) return; // see leaveTogether
    const p = this.portalUnder(c);
    if (p >= 0) this.goIn(c, p, t);
    else if (L.tiles[c.pos] === "goal" && c.goal < 0) c.goal = t + 1;
  }
  // the portal c stands on, if it can go in, or -1
  portalUnder(c) { const p = this.L.tiles[c.pos] === "portal" ? this.L.pairOf[c.pos] : -1; return p >= 0 && !this.sealed[p] ? p : -1; }
  goIn(c, p, t) { c.gone = t + 1; c.goneKeys = c.keys; c.goneBatts = c.batts; c.via = p; this.sealed[p] = true; }
  // two rooms: a portal or the exit takes you once everyone has moved, and only if both of you are on one
  leaveTogether(t) {
    for (let k = 0; k < this.copies.length; k += this.sides) {
      const pair = this.copies.slice(k, k + this.sides);
      if (!pair.every((c) => this.present(c))) continue;
      const ps = pair.map((c) => (this.dark?.(c.pos) ? -1 : this.portalUnder(c)));
      if (ps.every((p) => p >= 0)) pair.forEach((c, i) => this.goIn(c, ps[i], t));
      else if (pair.every((c) => this.L.tiles[c.pos] === "goal")) for (const c of pair) c.goal = t + 1;
    }
  }
  frame(t) {
    return {
      ...(this.mid && { mid: this.mid }), t, open: this.open.slice(), crates: this.crates.slice(), broken: this.broken.slice(), sunk: this.sunk.slice(), jammed: this.jammed.slice(), keys: this.keys.slice(), batts: this.batts.slice(), power: this.power.slice(), locker: this.locker.slice(), closed: this.closed.slice(), offer: this.L.tiles.map((_, i) => this.offers(i)), latched: this.latched.slice(), sealed: this.sealed.slice(),
      copies: this.copies.map((c) => ({ k: c.k, life: c.life, local: c.local, pos: c.pos, keys: c.keys, batts: c.batts, face: c.face, here: this.present(c), done: c.goal >= 0, dead: c.dead >= 0, fell: c.fell, boom: c.boom,
        waiting: c.emerged < 0, gone: c.gone >= 0, via: c.via, exit: c.exit, nudged: c.nudged, failed: c.failed, clash: c.clash, refused: !!c.refused, strain: c.strain, act: c.last })),
    };
  }
}

// Run the whole timeline.
//   tapes:    one array of actions per copy (copy 0 first)
//   arrivals: arrivals[k] = { keys, batts, via }: copy k+1 comes back out of portal `via` carrying
//             those, or null if copy k never went in (then copy k+1 and everyone after it never
//             exist). A bare number means { keys: n, via: 0 }.
//   live:     index of the copy you're playing, or -1 when re-running a finished timeline.
//             The live copy's tape is all it has done so far; the run stops there.
// Returns every turn's state plus what each copy did.
export function simulate(L, tapes, arrivals, { live = -1, credit = true } = {}) {
  // which of your past selves took each locker's battery out of the future, in the life you've had so far
  const lent = {};
  if (tapes.length > 1 && L.tiles.includes("locker")) for (let n = 1; n < tapes.length; n++) for (const o of simulate(L, tapes.slice(0, n), arrivals.slice(0, (n - 1) * sidesOf(L))).opens) if (o.owed) lent[o.i] ??= o.k;
  const ages = tapes.map((_, k) => tapes.slice(0, k).reduce((n, t) => n + t.length, 0));
  const W = new World(L, arrivals, tapes.length, credit, lent, ages), copies = W.copies;
  W.film = true;
  const frames = [];
  let stuck = false;
  for (let t = 0; t <= MAX_TURNS; t++) {
    W.emerge(t);
    frames.push(W.frame(t));
    // is the run over?
    if (live >= 0) {
      const both = copies.filter((c) => c.life === live), me = both[0];
      if (!me || both.some((c) => c.gone >= 0 || c.goal >= 0 || c.dead >= 0)) break;
      if (me.emerged >= 0 && me.local >= tapes[live].length) break;
      if (t === MAX_TURNS) { stuck = true; break; }
    } else {
      const acting = copies.filter((c) => W.present(c) && c.local < tapes[c.life].length);
      if (!acting.length) {
        if (!W.queue.length) break;
        // nobody has presses left, but someone is still waiting inside the portal behind a blocked exit
        if (W.queue.every((k) => copies[k].exit < 0 || W.occupant(copies[k].exit))) { stuck = true; break; }
      }
      if (t === MAX_TURNS) { stuck = true; break; }
    }
    W.turn(t, (c) => tapes[c.life][c.local]);
  }
  const bodies = Array.from({ length: tapes.length * sidesOf(L) }, (_, k) => k);
  return {
    frames, stuck, opens: W.opens,
    copies: copies.map((c) => ({ k: c.k, life: c.life, emerged: c.emerged, gone: c.gone, goneKeys: c.goneKeys, via: c.via, exit: c.exit, goal: c.goal, dead: c.dead, fell: c.fell, boom: c.boom, keys: c.keys })),
    exists: W.exists,
    // departures[k] = keys copy k carried in, or null if it never went in
    departures: bodies.map((k) => (copies[k] && copies[k].gone >= 0 ? copies[k].goneKeys : null)),
    // leaves[k] = { keys, batts, via }: what copy k carried in and which portal, or null. The next copy's arrival.
    leaves: bodies.map((k) => (copies[k] && copies[k].gone >= 0 ? { keys: copies[k].goneKeys, batts: copies[k].goneBatts, via: copies[k].via } : null)),
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Find the consistent timeline. `start` is round 0: the departures from what you played.
//   upTo: copies 0..upTo-1 must all go into the portal (the copies whose tapes are complete)
//   goalCopy: if set, that copy must reach the goal in the settled timeline
// (both count stretches of your life: with two rooms, each is two copies)
// Returns { ok, reason, rounds, arrivals, sim, cycle }
export function settle(L, tapes, start, { upTo, goalCopy = -1, maxRounds = 24 } = {}) {
  start = start.map(arrival);
  const N = sidesOf(L), last = goalCopy < 0 ? [] : Array.from({ length: N }, (_, j) => goalCopy * N + j);
  const rounds = [start];
  let D = start;
  for (let r = 0; r < maxRounds; r++) {
    const sim = simulate(L, tapes, D);
    const next = sim.leaves.slice(0, upTo * N);
    const prevIdx = rounds.findIndex((x) => same(x, next));
    if (prevIdx === rounds.length - 1) {
      // two rounds in a row agree: consistent
      const missing = next.findIndex((d) => d == null);
      if (missing >= 0) return { ok: false, reason: "vanish", copy: missing, rounds, arrivals: next, sim };
      const lost = last.find((k) => !(sim.copies[k]?.goal >= 0));
      if (lost != null)
        return { ok: false, reason: "nogoal", copy: lost, rounds, arrivals: next, sim };
      if (sim.stuck) return { ok: false, reason: "stuck", rounds, arrivals: next, sim };
      return { ok: true, rounds, arrivals: next, sim };
    }
    if (prevIdx >= 0) {
      const cycle = rounds.slice(prevIdx);
      return { ok: false, reason: "cycle", rounds: rounds.concat([next]), cycle, arrivals: next, sim };
    }
    rounds.push(next);
    D = next;
  }
  return { ok: false, reason: "diverge", rounds, arrivals: D, sim: simulate(L, tapes, D) };
}

// What went into every portal is what came out of it, and one of you got out: then the timeline holds, whoever that one is and
// whoever comes out of which portal. The rest of you may only ever go round (Mike: "your young self escapes and your old self
// kind of jinns"; spawn maps to exit, and portal maps to portal). Returns that timeline, or null
function closedLoop(L, tapes, arrivals, live) {
  if (!live || sidesOf(L) > 1 || L.tiles.includes("locker")) return null;
  const came = arrivals.slice(0, live), sim = simulate(L, tapes, came), into = came.map((a) => sim.leaves.find((l) => l?.via === a.via));
  return sim.copies.filter((c) => c.goal >= 0).length === 1 && sim.copies.every((c) => c.dead < 0) && same(into, came) ? { ok: true, rounds: [came], arrivals: came, sim } : null;
}
// The way through a timeline that holds: who comes next after each of you (-1 after the exit), the ones on the way from the start
// to the exit, the loops beside it, and its shape as a level's "~" line says it
export function shapeOf(L, sim) {
  const next = sim.copies.map((c) => (c.goal >= 0 ? -1 : sim.copies.findIndex((d) => d.k > 0 && d.exit === L.pouts[c.via]))), seen = new Set();
  const walk = (k) => { const way = []; while (k >= 0 && !seen.has(k)) { seen.add(k); way.push(k); k = next[k]; } return way; };
  const trip = walk(0), loops = []; for (const c of sim.copies) if (!seen.has(c.k)) loops.push(walk(c.k));
  return { trip, loops, shape: [trip.length - 1, ...loops.map((l) => l.length).sort()] };
}
// a level that asks for a shape: any timeline that holds ends it, and it's solved if that's the one
const asked = (L, settle) => (same(shapeOf(L, settle.sim).shape, L.wants) ? settle : { ...settle, ok: false, reason: "shape" });
const ended = (game, settle) => ({ game: { ...game, solved: settle.ok ? settle : null }, event: { type: "goal", settle } });

// ---- a playthrough: the state the page keeps, with undo ----

export function newGame(L) {
  return { tapes: [[]], arrivals: [], live: 0, solved: null };
}

// what the live copy sees right now
export function liveSim(L, g) {
  return simulate(L, g.tapes.slice(0, g.live + 1), g.arrivals, { live: g.live });
}

// A run ended, but someone took a battery from a locker that nobody put there: what really happens is that they find
// it empty. The settled timeline for that, or null
function emptyLocker(L, tapes, start, s) {
  if (!L.tiles.includes("locker") || (s.ok && !s.sim.opens.some((o) => o.owed))) return null;
  const arrivals = s.ok ? s.arrivals : start.map(arrival), sim = simulate(L, tapes, arrivals, { credit: false }), owed = sim.opens.find((o) => o.owed);
  return owed ? { ...s, ok: false, reason: "empty", copy: owed.k, owed, arrivals, sim } : null;
}

// Press a button as the live copy. Returns { game, event } where event is null, or
//   { type: "loop", settle } when you went into the portal (settle.ok says whether it held)
//   { type: "goal", settle } when you reached the goal, or your past self did and that's what the level is about (Y)
//   { type: "dead", sim } when a door closed on you, you fell or you turned 100
// Turns where the live copy is still inside the portal (the exit is blocked) pass by themselves.
export function press(L, g, action) {
  const tapes = g.tapes.map((t) => t.slice());
  tapes[g.live].push(action);
  const game = { ...g, tapes };
  const sim = liveSim(L, game);
  const N = sidesOf(L), both = sim.copies.filter((c) => c.life === g.live), me = both[0];
  if (both.some((c) => c.dead >= 0)) return { game, event: { type: "dead", sim } };
  if (me && me.gone >= 0) {
    const closed = closedLoop(L, tapes, g.arrivals, g.live);
    if (closed && L.wants) return ended(game, asked(L, closed));
    if (closed) return L.torch ? { game: { ...game, solved: closed }, event: { type: "goal", settle: closed } } : { game, event: { type: "loop", settle: { ...closed, ok: false, reason: "stuck", copy: g.live } } };
    // round 0 is what you played; past selves that haven't reached their portal yet are assumed
    // to do what they did last time
    const start = sim.leaves.slice(0, (g.live + 1) * N).map((l, k) => l ?? (k < g.live * N ? g.arrivals[k] : null));
    const s = settle(L, tapes, start, { upTo: g.live + 1 });
    if (!s.ok) return { game, event: { type: "loop", settle: emptyLocker(L, tapes, start, s) ?? s } };
    return {
      game: { tapes: tapes.concat([[]]), arrivals: s.arrivals, live: g.live + 1, solved: null },
      event: { type: "loop", settle: s },
    };
  }
  if (me && me.goal >= 0) {
    const start = sim.leaves.slice(0, g.live * N).map((l, k) => l ?? g.arrivals[k]);
    const s = settle(L, tapes, start, { upTo: g.live, goalCopy: g.live });
    const empty = emptyLocker(L, tapes, start, s);
    if (empty) return { game, event: { type: "goal", settle: empty } };
    if (L.wants && (s.ok || g.live)) { const held = closedLoop(L, tapes, g.arrivals, g.live) ?? (s.ok ? s : null); if (held) return ended(game, asked(L, held)); }
    return { game: { ...game, solved: s.ok ? s : null }, event: { type: "goal", settle: s } };
  }
  return { game, event: null };
}
