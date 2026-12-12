// Time Combinator engine: a turn-based grid where you can step into a portal and come out at
// turn 0, next to every earlier version of yourself. Pure functions, no DOM.
//
// Model
// - Copy 0 starts on S at turn 0. Copy k (k >= 1) is copy k-1 after it stepped into a portal:
//   it comes out of that portal's exit at turn 0 carrying whatever copy k-1 carried in. If the exit
//   is occupied it waits inside until the tile is clear, so copies never stack.
// - Portals are single use: once someone goes into one, it's sealed from then on (a wall). So a
//   level gives you one extra life per portal. The n-th portal P (reading order) leads to the
//   n-th exit O.
// - Every copy is a tape of button presses, one per turn of its own life. Ghosts replay their
//   tapes in a live simulation, so pushing one changes where it goes. A press that does nothing
//   (walking into a wall, dropping with empty hands) fails quietly.
// - Keys: you hold at most one. Stepping onto a tile with empty hands (or being pushed onto it, or
//   coming out of an exit) picks up one key there, including out of a key slot. Drop puts one key on the tile you're standing on; it stays there until someone else
//   steps onto that tile. Handing a key to a past self means dropping it in its path.
// - A timeline is consistent when what every copy carries into the portal equals what the next
//   copy came out with. settle() finds that by re-running the loop: start from what you played,
//   feed each round's departures back in as arrivals, and stop when two rounds match. A repeat
//   of an older round is a paradox: it would flip between timelines forever.

export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const ACTIONS = ["up", "down", "left", "right", "wait", "drop"];

// Level text: one char per tile.
//   #  wall          .  floor        S  start         G  goal
//   P  portal (in)   O  portal exit (the n-th P leads to the n-th O)  k  key           p  plate (doors open while every plate is stood on)
//   D  door          1-9  key slot: drop keys into it; once it holds that many, doors open for good
//   b  battery       s  socket: stepping on it with a battery uses the battery up and opens doors
//                       for POWER turns
export function parseLevel(text) {
  const rows = text.trim().split("\n").map((r) => r.trim());
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const tiles = [], keys = [], lockN = [], batts = [];
  let start = -1, goal = -1;
  const pins = [], pouts = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = rows[y][x] ?? "#", i = y * w + x;
    keys[i] = 0; lockN[i] = 0; batts[i] = 0;
    let t = "floor";
    if (c === "#") t = "wall";
    else if (c === "S") start = i;
    else if (c === "G") { t = "goal"; goal = i; }
    else if (c === "P") { t = "portal"; pins.push(i); }
    else if (c === "O") { t = "exit"; pouts.push(i); }
    else if (c === "k") keys[i] = 1;
    else if (c === "b") batts[i] = 1;
    else if (c === "s") t = "socket";
    else if (c === "p") t = "plate";
    else if (c === "D") t = "door";
    else if (c >= "1" && c <= "9") { t = "lock"; lockN[i] = +c; }
    tiles[i] = t;
  }
  // pairOf[i] = which portal/exit pair tile i belongs to
  const pairOf = tiles.map(() => -1);
  pins.forEach((i, n) => (pairOf[i] = n)); pouts.forEach((i, n) => (pairOf[i] = n));
  return { w, h, tiles, keys, lockN, batts, start, goal, pins, pouts, pairOf, pin: pins[0] ?? -1, pout: pouts[0] ?? -1 };
}

export function levelToText(L) {
  let out = [];
  for (let y = 0; y < L.h; y++) {
    let r = "";
    for (let x = 0; x < L.w; x++) {
      const i = y * L.w + x, t = L.tiles[i];
      r += i === L.start ? "S" : t === "wall" ? "#" : t === "goal" ? "G" : t === "portal" ? "P"
        : t === "exit" ? "O" : t === "plate" ? "p" : t === "door" ? "D"
        : t === "lock" ? String(L.lockN[i]) : t === "socket" ? "s" : L.keys[i] ? "k" : L.batts?.[i] ? "b" : ".";
    }
    out.push(r);
  }
  return out.join("\n");
}

export function checkLevel(L) {
  const missing = [];
  if (L.start < 0) missing.push("a start");
  if (!L.pins.length) missing.push("a portal");
  if (L.pouts.length < L.pins.length) missing.push(L.pins.length > 1 ? "an exit for every portal" : "a portal exit");
  if (L.pouts.length > L.pins.length) missing.push("a portal for every exit");
  if (L.goal < 0) missing.push("a goal");
  return missing;
}

const MAX_TURNS = 600;
export const POWER = 4;
const arrival = (a) => (a == null ? null : typeof a === "number" ? { keys: a, batts: 0, via: 0 } : { keys: a.keys, batts: a.batts ?? 0, via: a.via });

// Run the whole timeline.
//   tapes:    one array of actions per copy (copy 0 first)
//   arrivals: arrivals[k] = { keys, via }: copy k+1 comes out of exit `via` with `keys`, or null
//             if copy k never went in (then copy k+1 and everyone after it never exist).
//             A bare number means { keys: n, via: 0 }.
//   live:     index of the copy you're playing, or -1 when re-running a finished timeline.
//             The live copy's tape is all it has done so far; the run stops there.
// Returns every turn's state plus what each copy did.
export function simulate(L, tapes, arrivals, { live = -1 } = {}) {
  const n = tapes.length;
  arrivals = arrivals.map(arrival);
  // who exists: copy k exists if every earlier copy went in (according to the arrivals guess)
  let exists = 1;
  for (let k = 0; k < n - 1; k++) { if (arrivals[k] == null) break; exists++; }
  const copies = [];
  for (let k = 0; k < exists; k++) copies.push({
    k, pos: -1, keys: k === 0 ? 0 : arrivals[k - 1].keys, batts: k === 0 ? 0 : arrivals[k - 1].batts, goneBatts: null, face: "down", emerged: -1, gone: -1,
    exit: k === 0 ? -1 : L.pouts[arrivals[k - 1].via] ?? -1, via: -1, goneKeys: null, goal: -1, local: 0, nudged: false, failed: false, last: null,
  });
  const keys = L.keys.slice(), batts = (L.batts || L.keys.map(() => 0)).slice();
  const power = L.tiles.map(() => 0);
  let latched = L.lockN.map(() => false);
  const sealed = L.pins.map(() => false);
  const queue = copies.slice(1);
  copies[0].pos = L.start; copies[0].emerged = 0;
  const pickUp = (c) => {
    // you can only hold one key: walking onto keys with empty hands takes one (out of a slot too)
    if (keys[c.pos] > 0 && c.keys === 0) { c.keys = 1; keys[c.pos]--; }
    if (batts[c.pos] > 0) { c.batts += batts[c.pos]; batts[c.pos] = 0; }
    // a socket takes one battery and burns through it
    if (L.tiles[c.pos] === "socket" && power[c.pos] === 0 && c.batts > 0) { c.batts--; power[c.pos] = POWER; }
  };
  pickUp(copies[0]);
  const frames = [];
  const occupant = (i) => copies.find((c) => c.pos === i && c.gone < 0 && c.emerged >= 0);
  const doorsOpen = () => {
    // every plate needs someone on it at once
    const plates = L.tiles.map((t, i) => (t === "plate" ? i : -1)).filter((i) => i >= 0);
    const pressed = plates.length > 0 && plates.every((i) => copies.some((c) => c.emerged >= 0 && c.gone < 0 && c.pos === i));
    return pressed || latched.some(Boolean) || power.some((p) => p > 0);
  };
  let open = false;
  const blocked = (i, open) => {
    const t = L.tiles[i];
    return t === "wall" || (t === "door" && !open) || (t === "portal" && sealed[L.pairOf[i]]);
  };
  const inBounds = (x, y) => x >= 0 && y >= 0 && x < L.w && y < L.h;
  const snap = (t) => frames.push({
    t, open, keys: keys.slice(), batts: batts.slice(), power: power.slice(), latched: latched.slice(), sealed: sealed.slice(),
    copies: copies.map((c) => ({ k: c.k, local: c.local, pos: c.pos, keys: c.keys, batts: c.batts, face: c.face, here: c.emerged >= 0 && c.gone < 0,
      waiting: c.emerged < 0, gone: c.gone >= 0, via: c.via, exit: c.exit, nudged: c.nudged, failed: c.failed, act: c.last })),
  });
  let stuck = false;
  for (let t = 0; t <= MAX_TURNS; t++) {
    // arrivals come out of the exit one at a time, when it's clear
    // the next in line comes out once its exit is clear; anyone behind waits for them
    if (queue.length && queue[0].exit >= 0 && !occupant(queue[0].exit)) { const c = queue.shift(); c.pos = c.exit; c.emerged = t; pickUp(c); }
    snap(t);
    // is the run over?
    if (live >= 0) {
      const me = copies[live];
      if (!me || me.gone >= 0 || me.goal >= 0) break;
      if (me.emerged >= 0 && me.local >= tapes[live].length) break;
      if (t === MAX_TURNS) { stuck = true; break; }
    } else {
      const acting = copies.filter((c) => c.emerged >= 0 && c.gone < 0 && c.local < tapes[c.k].length);
      if (!acting.length) {
        if (!queue.length) break;
        // nobody has presses left, but someone is still waiting inside the portal behind a blocked exit
        if (queue[0].exit < 0 || occupant(queue[0].exit)) { stuck = true; break; }
      }
      if (t === MAX_TURNS) { stuck = true; break; }
    }
    for (const c of copies) { c.nudged = false; c.failed = false; c.last = null; }
    // everyone acts, oldest life first
    for (const c of copies) {
      if (c.emerged < 0 || c.gone >= 0) continue;
      const a = tapes[c.k][c.local] ?? "wait";
      c.local++;
      c.last = a;
      if (DIRS[a]) {
        c.face = a;
        const [dx, dy] = DIRS[a];
        const x = c.pos % L.w + dx, y = Math.floor(c.pos / L.w) + dy;
        if (!inBounds(x, y)) { c.failed = true; continue; }
        const to = y * L.w + x;
        if (blocked(to, open)) { c.failed = true; continue; }
        const other = occupant(to);
        if (other) {
          // a push: the copy in the way moves one tile along, if there's room
          const bx = x + dx, by = y + dy, beyond = by * L.w + bx;
          if (!inBounds(bx, by) || blocked(beyond, open) || occupant(beyond)) { c.failed = true; continue; }
          other.pos = beyond; other.nudged = true;
          enter(other, t);
        }
        c.pos = to;
        enter(c, t);
      } else if (a === "drop") {
        // a key if you have one, else a battery
        if (c.keys > 0) { c.keys--; keys[c.pos]++; }
        else if (c.batts > 0) { c.batts--; batts[c.pos]++; }
        else c.failed = true;
      }
    }
    // a key slot latches for good once it holds enough keys; plates only count while stood on
    for (let i = 0; i < keys.length; i++) if (L.tiles[i] === "lock" && keys[i] >= L.lockN[i]) latched[i] = true;
    // a door can't close on someone standing in it
    open = doorsOpen() || copies.some((c) => c.emerged >= 0 && c.gone < 0 && L.tiles[c.pos] === "door");
    for (let i = 0; i < power.length; i++) if (power[i] > 0) power[i]--;
  }
  function enter(c, t) {
    pickUp(c);
    const p = L.tiles[c.pos] === "portal" ? L.pairOf[c.pos] : -1;
    if (p >= 0 && !sealed[p]) { c.gone = t + 1; c.goneKeys = c.keys; c.goneBatts = c.batts; c.via = p; sealed[p] = true; }
    else if (L.tiles[c.pos] === "goal" && c.goal < 0) c.goal = t + 1;
  }
  return {
    frames, stuck,
    copies: copies.map((c) => ({ k: c.k, emerged: c.emerged, gone: c.gone, goneKeys: c.goneKeys, via: c.via, exit: c.exit, goal: c.goal, keys: c.keys })),
    exists,
    // departures[k] = keys copy k carried in, or null if it never went in
    departures: tapes.map((_, k) => (copies[k] && copies[k].gone >= 0 ? copies[k].goneKeys : null)),
    // leaves[k] = { keys, via }: what copy k carried in and which portal, or null. The next copy's arrival.
    leaves: tapes.map((_, k) => (copies[k] && copies[k].gone >= 0 ? { keys: copies[k].goneKeys, batts: copies[k].goneBatts, via: copies[k].via } : null)),
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Find the consistent timeline. `start` is round 0: the departures from what you played.
//   upTo: copies 0..upTo-1 must all go into the portal (the copies whose tapes are complete)
//   goalCopy: if set, that copy must reach the goal in the settled timeline
// Returns { ok, reason, rounds, arrivals, sim, cycle }
export function settle(L, tapes, start, { upTo, goalCopy = -1, maxRounds = 24 } = {}) {
  start = start.map(arrival);
  const rounds = [start];
  let D = start;
  for (let r = 0; r < maxRounds; r++) {
    const sim = simulate(L, tapes, D);
    const next = sim.leaves.slice(0, upTo);
    const prevIdx = rounds.findIndex((x) => same(x, next));
    if (prevIdx === rounds.length - 1) {
      // two rounds in a row agree: consistent
      const missing = next.findIndex((d) => d == null);
      if (missing >= 0) return { ok: false, reason: "vanish", copy: missing, rounds, arrivals: next, sim };
      if (goalCopy >= 0 && !(sim.copies[goalCopy] && sim.copies[goalCopy].goal >= 0))
        return { ok: false, reason: "nogoal", copy: goalCopy, rounds, arrivals: next, sim };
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

// ---- a playthrough: the state the page keeps, with undo ----

export function newGame(L) {
  return { tapes: [[]], arrivals: [], live: 0, solved: null };
}

// what the live copy sees right now
export function liveSim(L, g) {
  return simulate(L, g.tapes.slice(0, g.live + 1), g.arrivals, { live: g.live });
}

// Press a button as the live copy. Returns { game, event } where event is null, or
//   { type: "loop", settle } when you went into the portal (settle.ok says whether it held)
//   { type: "goal", settle } when you reached the goal
// Turns where the live copy is still inside the portal (the exit is blocked) pass by themselves.
export function press(L, g, action) {
  const tapes = g.tapes.map((t) => t.slice());
  tapes[g.live].push(action);
  const game = { ...g, tapes };
  const sim = liveSim(L, game);
  const me = sim.copies[g.live];
  if (me && me.gone >= 0) {
    // round 0 is what you played; past selves that haven't reached their portal yet are assumed
    // to do what they did last time
    const start = sim.leaves.slice(0, g.live + 1).map((l, k) => l ?? (k < g.live ? g.arrivals[k] : null));
    const s = settle(L, tapes, start, { upTo: g.live + 1 });
    if (!s.ok) return { game, event: { type: "loop", settle: s } };
    return {
      game: { tapes: tapes.concat([[]]), arrivals: s.arrivals, live: g.live + 1, solved: null },
      event: { type: "loop", settle: s },
    };
  }
  if (me && me.goal >= 0) {
    const start = sim.leaves.slice(0, g.live).map((l, k) => l ?? g.arrivals[k]);
    const s = settle(L, tapes, start, { upTo: g.live, goalCopy: g.live });
    return { game: { ...game, solved: s.ok ? s : null }, event: { type: "goal", settle: s } };
  }
  return { game, event: null };
}
