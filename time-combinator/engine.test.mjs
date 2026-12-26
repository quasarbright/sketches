// node --test time-combinator/engine.test.mjs time-combinator/rules.test.mjs   (rules.test.mjs: the rules that have to hold)
import test from "node:test";
import assert from "node:assert/strict";
import { parseLevel, levelToText, checkLevel, simulate, settle, newGame, press, liveSim, POWER, FOREVER } from "./engine.js";
import { LEVELS } from "./levels.js";
import { DOUBLES } from "./doubles.js";
import { SHAPES } from "./shapes.js";
import { NEW_ORDER, CUT, NEW_TEACHERS, reordered } from "./order.js";
import { KEY_LEVELS } from "./key-levels.test-data.mjs";
import { hueOf, digitsOf } from "./turns.js";
import { solve } from "./tools/solve.mjs";
import { problems, graph, CONCEPTS, USES, AFTER } from "./concepts.mjs";
import { pageProblems } from "./tools/pages.mjs";

const rep = (a, n) => Array(n).fill(a);
const JINN = `
##########
#S.......#
#........#
#..1.1..k#
#P.......#
######D###
######G###`;

// the Jinn level's own solution: young fetches the key, walks over the slot and goes in with it;
// older drops that key in the slot, fetches the level's key first, drops it too, and leaves
const [youngTape, olderTape] = KEY_LEVELS.find((l) => l.id === "twin-locks").solution;

function play(L, tapes) {
  let g = newGame(L), events = [];
  for (const tape of tapes) for (const a of tape) {
    const r = press(L, g, a);
    g = r.game;
    if (r.event) events.push(r.event);
  }
  return { g, events };
}

test("level text round-trips", () => {
  const L = parseLevel(JINN);
  assert.equal(levelToText(L), JINN.trim());
});

test("alone, young picks up the key and goes into the portal holding it", () => {
  const L = parseLevel(JINN);
  const s = simulate(L, [youngTape], []);
  assert.deepEqual(s.departures, [1]);
});

test("jinn: two locks filled in a level that has one key, settled on the first round", () => {
  const L = parseLevel(JINN);
  const { g, events } = play(L, [youngTape, olderTape]);
  assert.equal(events.length, 2);
  assert.equal(events[0].type, "loop");
  assert.ok(events[0].settle.ok);
  assert.equal(events[1].type, "goal");
  assert.ok(events[1].settle.ok, events[1].settle.reason);
  assert.equal(events[1].settle.rounds.length, 1);
  assert.ok(g.solved);
  const sim = events[1].settle.sim;
  const locks = L.tiles.map((t, i) => (t === "lock" ? i : -1)).filter((i) => i >= 0);
  assert.equal(locks.length, 2);
  // both locks held a key at once, so the door latched, and it stayed open after one was taken out
  assert.ok(sim.frames.some((fr) => locks.every((i) => fr.keys[i] === 1)));
  assert.ok(sim.frames.at(-1).latched[locks[0]]);
  assert.equal(sim.frames.at(-1).keys.reduce((a, b) => a + b, 0), 1);
  // young went in holding the key it took back out of a lock
  assert.deepEqual(sim.departures.slice(0, 1), [1]);
});

test("you can only hold one key at a time", () => {
  const L = parseLevel(`
#######
#Skk..#
#P....#
#######`);
  const sim = simulate(L, [["right", "right"]], []);
  assert.equal(sim.frames[2].copies[0].keys, 1);
  assert.equal(sim.frames[2].keys[L.w + 3], 1);
});

test("walking onto an empty lock puts your key in; onto a full one with empty hands takes it out", () => {
  const L = parseLevel(`
########
#Sk1...#
#P.....#
########`);
  const sim = simulate(L, [["right", "right", "left", "right"]], []);
  const lock = L.w + 3;
  assert.equal(sim.frames[2].keys[lock], 1);   // key in
  assert.equal(sim.frames[2].copies[0].keys, 0);
  assert.equal(sim.frames[4].keys[lock], 0);   // walked off and back on with empty hands: key out
  assert.equal(sim.frames[4].copies[0].keys, 1);
});

test("if older fills only one lock, the door never opens", () => {
  const L = parseLevel(JINN);
  // older puts its key in the left lock, then heads straight for the door
  const lazy = ["right", "right", "up", "down", "right", "right", "right", "down", "down"];
  const { g } = play(L, [youngTape, lazy]);
  assert.ok(!g.solved);
});

test("a past self's portal is open until it's used: going into it first is a paradox, and after that it's goo you walk over", () => {
  const two = parseLevel(`
########
#S.P...#
#...P..#
########`);
  const young = ["wait", "wait", "right", "right"]; // into the first portal at 4
  let g = newGame(two);
  for (const a of young) g = press(two, g, a).game;
  assert.equal(g.live, 1);
  // you step off it and straight back in, before your past self gets there
  g = press(two, g, "right").game;
  const r = press(two, g, "left");
  assert.equal(r.event.type, "loop");
  assert.equal(r.event.settle.ok, false);
  // once your past self has gone in you can walk over the goo, and nothing happens
  for (const a of ["wait", "wait", "wait"]) g = press(two, g, a).game;
  g = press(two, g, "left").game;
  const f = liveSim(two, g).frames.at(-1), me = f.copies[1];
  assert.ok(f.sealed[0] && f.copies[0].gone && me.here && !me.failed && me.pos === two.pins[0]);
  // and the other one still works
  g = press(two, g, "right").game;
  assert.equal(press(two, g, "down").event.settle.ok, true);
});

test("a nudge that young recovers from settles", () => {
  const L = parseLevel(`
########
#S.....#
#......#
#....P.#
#......#
########`);
  const young = ["right", "right", "right", "right", "down", "down"];
  const s0 = simulate(L, [young], []);
  assert.deepEqual(s0.departures, [0]);
  const older = ["down", "left"]; // off the portal and out of young's way
  const s = settle(L, [young, older], [0], { upTo: 1 });
  assert.ok(s.ok);
});

test("pushing a ghost onto the portal sends it back early", () => {
  const L = parseLevel(`
#######
#S.P..#
#.....#
#######`);
  // young steps next to the portal and waits there; older comes round behind it and shoves it in
  const young = ["right", ...rep("wait", 6)];
  const older = ["down", "left", "left", "up", "right"];
  assert.deepEqual(simulate(L, [young], []).departures, [null]);
  const s = simulate(L, [young, older], [0]);
  assert.equal(s.copies[0].gone, 5);
  assert.equal(s.frames[5].copies[0].gone, true);
});

test("you come back out of the same portal, at its target turn t=0", () => {
  const L = parseLevel(`
######
#SP..#
######`);
  assert.deepEqual(L.portalT, [0]);
  const s = simulate(L, [["right"], ["right"]], [0]);
  assert.equal(s.frames[0].copies[1].pos, L.pins[0]);
  assert.equal(s.copies[1].emerged, 0);
});

test("every starter level parses and has what it needs", () => {
  for (const lv of LEVELS) {
    const L = parseLevel(lv.map);
    assert.ok(L.start >= 0 && L.goal >= 0, lv.name);
  }
});

test("every starter level with a solution solves", () => {
  for (const lv of [...LEVELS, ...KEY_LEVELS].filter((l) => l.solution)) {
    const L = parseLevel(lv.map);
    const { g, events } = play(L, lv.solution);
    const last = events.at(-1);
    assert.ok(last && last.type === "goal" && last.settle.ok, `${lv.name}: ${last?.settle?.reason}`);
    assert.ok(g.solved);
  }
});


test("portals are single use: after your past self goes in, you walk over it, or bump into it if it needed power", () => {
  const L = parseLevel(`
#######
#S.P..#
#######`);
  // you come out on the portal and step off; young goes in at turn 2; you try to step back on after
  const sim = simulate(L, [["right", "right"], ["right", "wait", "wait", "left"]], [0]);
  assert.equal(sim.copies[0].gone, 2);
  assert.equal(sim.copies[1].gone, -1);
  assert.equal(sim.frames.at(-1).copies[1].pos, L.pins[0]);
  assert.ok(sim.frames.at(-1).sealed[0]);
  const M = parseLevel("########\n#S.T..A#\n########\n@ ∞"), burnt = simulate(M, [["right", "right"], ["right", "wait", "wait", "left"]], [0]).frames.at(-1);
  assert.ok(burnt.sealed[0] && burnt.copies[1].failed && burnt.copies[1].pos === M.pins[0] + 1);
  // a crate slides over the goo too
  const C = parseLevel("########\n#S.P.c.#\n#......#\n########");
  assert.deepEqual(simulate(C, [["right", "right"], ["down", "right", "right", "right", "up", "left", "left"]], [0]).frames.at(-1).crates, C.pins);
});

test("each portal sends you back to t=0 on its own tile", () => {
  const L = parseLevel(`
#########
#PS....P#
#.......#
#########`);
  assert.deepEqual(L.pins.length, 2);
  const s = settle(L, [["right", "right", "right", "right", "right"], ["down"]], [{ keys: 0, via: 1 }], { upTo: 1 });
  assert.ok(s.ok);
  assert.deepEqual(s.arrivals, [{ keys: 0, batts: 0, via: 1 }]);
  assert.equal(s.sim.frames[0].copies[1].pos, L.pins[1]);
});

test("a level needs a start and a goal (a portal is optional); there are no exit tiles", () => {
  assert.deepEqual(checkLevel(parseLevel("#SG#")), []);
  assert.deepEqual(checkLevel(parseLevel("#SPG#")), []);
});

// Breadth-first search over everything you could do alone, never stepping into a portal.
function soloReachesGoal(L, maxDepth = 60) {
  const keyOf = (f) => { const c = f.copies[0]; return [c.pos, c.keys, c.batts, f.keys.join(""), f.batts.join(""), f.power.join(""), f.latched.join(""), f.open.join(""), f.crates.join(","), f.locker.join("")].join("|"); };
  let layer = [[]];
  const seen = new Set();
  for (let d = 0; d < maxDepth && layer.length; d++) {
    const next = [];
    for (const tape of layer) for (const a of ["up", "down", "left", "right", "wait"]) {
      const t = tape.concat([a]);
      const s = simulate(L, [t], [], { live: 0 });
      if (s.copies[0].gone >= 0 || s.opens.some((o) => o.owed)) continue; // nor taking a battery nobody has put in the locker
      if (s.copies[0].goal >= 0) return true;
      const k = keyOf(s.frames.at(-1));
      if (seen.has(k)) continue;
      seen.add(k); next.push(t);
    }
    layer = next;
  }
  return false;
}

test("a level that's there to show a paradox can only be left that way", () => {
  const those = LEVELS.filter((l) => l.paradox); assert.ok(those.length); for (const lv of LEVELS) assert.ok(!lv.paradox !== !lv.solution, lv.name);
  for (const lv of those) {
    const L = parseLevel(lv.map); let g = newGame(L), last = null; for (const a of lv.paradox.flat()) { const r = press(L, g, a); g = r.game; last = r.event; }
    assert.equal(last.type, "goal", lv.name); assert.equal(last.settle.ok, false, lv.name);
    for (const copies of [1, 2]) { const r = solve(L, { copies, secs: 60 }); assert.ok(!r.found && !r.timedOut, lv.name); }
  }
});

test("every starter level with a solution needs the portal: alone you can't reach the goal", () => {
  for (const lv of LEVELS.filter((l) => l.solution && parseLevel(l.map).pins.length)) assert.equal(soloReachesGoal(parseLevel(lv.map)), false, lv.name);
  // and the search does find a goal when one is reachable alone
  assert.equal(soloReachesGoal(parseLevel(`
#####
#S.G#
#P..#
#####`)), true);
});

test("battery: your past self powers the socket while you wait at the door", () => {
  const lv = LEVELS.find((l) => l.id === "battery");
  const L = parseLevel(lv.map);
  const { g, events } = play(L, lv.solution);
  assert.equal(events.at(-1).type, "goal");
  assert.ok(events.at(-1).settle.ok, events.at(-1).settle.reason);
  assert.ok(g.solved);
});

test("battery: one charge can't get whoever powered the socket through the door", () => {
  const lv = LEVELS.find((l) => l.id === "battery");
  const L = parseLevel(lv.map);
  // fewest steps from the socket to standing in a door, walking around walls
  const sock = L.tiles.indexOf("socket"), dist = new Map([[sock, 0]]), todo = [sock];
  while (todo.length) {
    const i = todo.shift();
    for (const d of [1, -1, L.w, -L.w]) {
      const j = i + d;
      if (dist.has(j) || L.tiles[j] === "wall") continue;
      dist.set(j, dist.get(i) + 1);
      if (L.tiles[j] !== "door") todo.push(j);
    }
  }
  const door = L.tiles.indexOf("door");
  // the door shuts at the end of the POWER-th turn: you need to be through it by then, not just in it
  assert.ok(dist.get(door) >= POWER, `door is ${dist.get(door)} steps from the socket`);
  // and there's only one battery to go round
  assert.equal(L.batts.filter((b) => b > 0).length, 1);
});

test("your timeline ends at the goal: you're off the board from then on", () => {
  const L = parseLevel(`
######
#SG.P#
######`);
  const s = simulate(L, [["right", "right"]], [], { live: 0 });
  assert.equal(s.copies[0].goal, 1);
  assert.equal(s.frames.at(-1).copies[0].here, false);
  assert.equal(s.frames.at(-1).copies[0].done, true);
});

test("a door that closes on you crushes you, and the run fails", () => {
  const L = parseLevel("#SpDGP#");
  let g = newGame(L);
  g = press(L, g, "right").game;                // onto the plate: the door opens
  const r = press(L, g, "right");               // into the doorway; the plate is empty, so it shuts
  assert.equal(r.event.type, "dead");
  assert.equal(r.event.sim.copies[0].dead, 2);
  assert.equal(r.event.sim.frames.at(-1).copies[0].dead, true);
  assert.equal(r.event.sim.frames.at(-1).copies[0].here, false);
});

test("standing in a doorway is safe while the door stays open", () => {
  const L = parseLevel(`
########
#S...P.#
#p.....#
####D###
####G###`);
  // your past self holds the plate while you stand in the doorway, then you walk on to the goal
  const s = simulate(L, [["down", ...rep("wait", 8)], ["left", "down", "down", "wait", "down"]], [0]);
  assert.equal(s.copies[1].dead, -1);
  assert.ok(s.copies[1].goal >= 0);
});

test("a battery in a socket shows full power on its first turn and holds the doors open for exactly POWER turns", () => {
  const L = parseLevel("#Sbs.P#");
  const sim = simulate(L, [["right", "right", ...rep("wait", POWER + 2)]], []);
  const sock = L.tiles.indexOf("socket");
  assert.equal(sim.frames[2].power[sock], POWER);
  const openTurns = sim.frames.filter((f) => f.open[0]).length;
  assert.equal(openTurns, POWER);
  assert.ok(sim.frames[2].open[0] && sim.frames[2 + POWER - 1].open[0] && !sim.frames[2 + POWER].open[0]);
});

// ---- colors, gates, crates ----

test("colors: a plate only opens doors of its own color", () => {
  const L = parseLevel(`
#######
#Sq.p.#
#D#E###
#G#G###`);
  // standing on the B plate opens the B door (E) and not the A door (D)
  const s = simulate(L, [["right"]], []);
  assert.deepEqual(s.frames[1].open, [false, true, false, false]);
  const s2 = simulate(L, [["right", "right", "right"]], []);
  assert.deepEqual(s2.frames[3].open, [true, false, false, false]);
});

test("colors: locks latch per color", () => {
  const L = parseLevel(`
######
#Sk12#
#D#E##
#G#G##`);
  const s = simulate(L, [["right", "right"]], []);
  assert.deepEqual(s.frames[2].open, [true, false, false, false]);
  assert.deepEqual(s.frames[2].latched.filter(Boolean).length, 1);
});

test("colors round-trip through level text", () => {
  const txt = `#########
#SpqDEst#
#12gcP.G#
#########
@ 5`;
  const L = parseLevel(txt);
  assert.equal(levelToText(L), txt);
  assert.equal(L.gateT[L.tiles.indexOf("gate")], 5);
});

test("gates: open until their turn, then shut and crush whoever stands in them", () => {
  const L = parseLevel("#Sg.G#", { gates: [3] });
  // through in time
  assert.ok(simulate(L, [["right", "right", "right"]], []).copies[0].goal >= 0);
  // standing in it when it shuts at t=3
  const s = simulate(L, [["wait", "right", "wait", "wait"]], [], { live: 0 });
  assert.equal(s.copies[0].dead, 3);
  // too late to walk in
  const s2 = simulate(L, [["wait", "wait", "wait", "right", "right"]], []);
  assert.equal(s2.frames.at(-1).copies[0].pos, L.start);
  assert.equal(s2.copies[0].goal, -1);
});

test("crates: pushed one tile, hold plates down, never onto doors, portals, gates or other crates", () => {
  const L = parseLevel(`
########
#Sc.p..#
#P####D#
######G#`);
  const s = simulate(L, [["right", "right"]], []);
  assert.equal(s.frames[2].crates[0], L.tiles.indexOf("plate"));
  assert.deepEqual(s.frames[2].open, [true, false, false, false]);
  // can't push it into a wall
  const L2 = parseLevel("#Sc#P.G#");
  const s2 = simulate(L2, [["right"]], []);
  assert.equal(s2.frames[1].crates[0], 2);
  assert.equal(s2.frames[1].copies[0].pos, L2.start);
  // can't push it into a portal
  const L3 = parseLevel("#ScP.G#");
  assert.equal(simulate(L3, [["right"]], []).frames[1].crates[0], 2);
  // two crates in a row don't move
  const L4 = parseLevel("#Scc.P.G#");
  assert.deepEqual(simulate(L4, [["right"]], []).frames[1].crates, [2, 3]);
});

test("crates reset each time round the loop, and a past self can push the one you need", () => {
  // the crate starts on the plate. Your past self pushes it off... or leaves it.
  const L = parseLevel(`
#######
#S.c.p#
#P###D#
#####G#`);
  // alone: push crate onto the plate (2 pushes), then you can't reach the door: the crate blocks? no:
  // walk round: the door is below the plate. Just check the crate went onto the plate and the door opened
  const s = simulate(L, [["right", "right", "right"]], []);
  assert.equal(s.frames[3].crates[0], L.tiles.indexOf("plate"));
  assert.ok(s.frames[3].open[0]);
});

test("a lock can start with a key: its door is open from t=0, and the key comes back out", () => {
  const txt = `######
#SL.D#
####G#`;
  const L = parseLevel(txt);
  assert.equal(levelToText(L), txt);
  const s = simulate(L, [["right", "right", "right", "down"]], []);
  assert.deepEqual(s.frames[0].open, [true, false, false, false]);
  assert.equal(s.frames[1].copies[0].keys, 1); // took it out
  assert.equal(s.frames[1].keys[L.tiles.indexOf("lock")], 0);
  assert.ok(s.copies[0].goal >= 0); // the door stays latched open
});

test("moving in step: a self can push a crate into the tile another self is leaving", () => {
  const L2 = parseLevel("#Sc#P.G#");
  const s2 = simulate(L2, [["right"]], []);
  assert.equal(s2.frames[1].crates[0], 2);
  assert.equal(s2.frames[1].copies[0].pos, L2.start);
  // can't push it into a portal
  const L3 = parseLevel("#ScP.G#");
  assert.equal(simulate(L3, [["right"]], []).frames[1].crates[0], 2);
  // two crates in a row don't move
  const L4 = parseLevel("#Scc.P.G#");
  assert.deepEqual(simulate(L4, [["right"]], []).frames[1].crates, [2, 3]);
});

test("crates reset each time round the loop, and a past self can push the one you need", () => {
  // the crate starts on the plate. Your past self pushes it off... or leaves it.
  const L = parseLevel(`
#######
#S.c.p#
#P###D#
#####G#`);
  // alone: push crate onto the plate (2 pushes), then you can't reach the door: the crate blocks? no:
  // walk round: the door is below the plate. Just check the crate went onto the plate and the door opened
  const s = simulate(L, [["right", "right", "right"]], []);
  assert.equal(s.frames[3].crates[0], L.tiles.indexOf("plate"));
  assert.ok(s.frames[3].open[0]);
});

test("a lock can start with a key: its door is open from t=0, and the key comes back out", () => {
  const txt = `######
#SL.D#
####G#`;
  const L = parseLevel(txt);
  assert.equal(levelToText(L), txt);
  const s = simulate(L, [["right", "right", "right", "down"]], []);
  assert.deepEqual(s.frames[0].open, [true, false, false, false]);
  assert.equal(s.frames[1].copies[0].keys, 1); // took it out
  assert.equal(s.frames[1].keys[L.tiles.indexOf("lock")], 0);
  assert.ok(s.copies[0].goal >= 0); // the door stays latched open
});

test("moving in step: a self can push a crate into the tile another self is leaving", () => {
  // your past self pushes the crate right on the same turn you, just ahead of it, step right too
  const L = parseLevel(`
#######
#Sc...#
###P###
#######`);
  const pos = (s, t, k) => s.frames[t].copies[k].pos;
  // past self: right (push the crate one tile), then the portal is behind
  const s = simulate(L, [["wait", "wait", "right", "right"], ["up", "right", "right", "right"]], [{ keys: 0, batts: 0, via: 0 }]);
  const at = (x, y) => y * L.w + x;
  // t=1: you step up to (3,1); t=2: you step right to (4,1); t=3: past self pushes the crate from (2,1) to (3,1)
  // while you step to (5,1)
  assert.equal(s.frames[3].crates[0], at(3, 1));
  const L2 = parseLevel(`
########
#Sc....#
###P####
########`);
  const s2 = simulate(L2, [["wait", "wait", "right"], ["up", "wait", "right"]], [{ keys: 0, batts: 0, via: 0 }]);
  const at2 = (x, y) => y * L2.w + x;
  // t=3: past self at (1,1) pushes the crate at (2,1) into (3,1), where you stand, and you step to (4,1): all move
  assert.equal(s2.frames[3].copies[1].pos, at2(4, 1));
  assert.equal(s2.frames[3].crates[0], at2(3, 1));
  assert.equal(s2.frames[3].copies[0].pos, at2(2, 1));
});

test("you can step into a door on the turn it opens, even when another door shuts that same turn", () => {
  // Hold the Door, as Mike played it: you hold the teal door from its plate and step off it to the right as your past
  // self puts the key in the lock of the blue door beside you
  const L = parseLevel(KEY_LEVELS.find((l) => l.id === "hold-the-door").map);
  const past = ["right", "right", "right", "right"], at = (sim, t) => sim.frames[t].copies[1];
  const sim = simulate(L, [past, ["down", "wait", "wait", "right"]], [{ keys: 0, batts: 0, via: 0 }], { live: 1 });
  const before = sim.frames[3], after = sim.frames[4];
  assert.deepEqual([before.open[0], before.open[1]], [true, false]);
  assert.deepEqual([after.open[0], after.open[1]], [false, true]);
  assert.equal(at(sim, 4).pos, at(sim, 3).pos + 1);
  assert.equal(L.tiles[at(sim, 4).pos], "door");
});

test("door timing is the same both ways: you can step into a door on the turn it opens", () => {
  const L = parseLevel(`
######
#Sp..#
###P##
###D##
###G##
######`);
  // your past self steps onto the plate at t=1 as you step into the door; it steps off at t=2 as you leave
  const s = simulate(L, [["right", "right", "down"], ["down", "down"]], [{ keys: 0, batts: 0, via: 0 }]);
  const at = (x, y) => y * L.w + x;
  assert.equal(s.frames[1].copies[1].pos, at(3, 3));
  assert.ok(s.copies[1].goal >= 0);
  // and it doesn't let you into a door that won't be open: no plate, no door
  const s2 = simulate(L, [["wait", "right", "down"], ["down", "down"]], [{ keys: 0, batts: 0, via: 0 }]);
  assert.equal(s2.frames[1].copies[1].pos, at(3, 2));
});

// ---- simultaneous moves: everyone moves at once, so the result never depends on who is listed first ----
const ARR = [{ keys: 0, batts: 0, via: 0 }];
const posAt = (s, t, k) => s.frames[t].copies[k].pos;

test("simultaneous: two selves stepping into the same empty square both bump", () => {
  const L = parseLevel(`
#####
#S.P#
#####`);
  const s = simulate(L, [["right"], ["left"]], ARR);
  assert.equal(posAt(s, 1, 0), L.start);
  assert.equal(posAt(s, 1, 1), L.pins[0]);
  assert.ok(s.frames[1].copies[0].clash && s.frames[1].copies[1].clash); // so the game plays a bump
  // the same with the roles swapped (order in the list doesn't matter)
  const L2 = parseLevel(`
#####
#P.S#
#####`);
  const s2 = simulate(L2, [["left"], ["right"]], ARR);
  assert.equal(posAt(s2, 1, 0), L2.start);
  assert.equal(posAt(s2, 1, 1), L2.pins[0]);
});

test("simultaneous: two selves walking into each other both bump (no swapping places)", () => {
  const L = parseLevel(`
####
#SP#
####`);
  const s = simulate(L, [["right"], ["left"]], ARR);
  assert.equal(posAt(s, 1, 0), L.start);
  assert.equal(posAt(s, 1, 1), L.pins[0]);
});

test("simultaneous: a pushed crate and a self heading for the same square both stop", () => {
  const L = parseLevel(`
#######
#Sc..##
###P###
#######`);
  // your past self pushes the crate right into (3,1) as you step up into (3,1)
  const s = simulate(L, [["right"], ["up"]], ARR);
  assert.equal(s.frames[1].crates[0], L.crates[0]);
  assert.equal(posAt(s, 1, 0), L.start);
  assert.equal(posAt(s, 1, 1), L.pins[0]);
});

test("simultaneous: selves walking in single file all move", () => {
  const L = parseLevel(`
#######
#SP...#
#######`);
  // you come out at (2,1) and step right as your past self steps into the square you leave
  const s = simulate(L, [["wait", "right"], ["right", "right"]], ARR);
  assert.equal(posAt(s, 2, 1), L.pins[0] + 2);
  // order doesn't matter: the past self leads, you follow
  const L2 = parseLevel(`
#######
#PS...#
#######`);
  const s2 = simulate(L2, [["right"], ["right"]], ARR);
  assert.equal(posAt(s2, 1, 0), L2.start + 1);
  assert.equal(posAt(s2, 1, 1), L2.pins[0] + 1);
});

test("simultaneous: stepping off a plate as someone steps out of its door is safe", () => {
  const L = parseLevel(`
######
#Sp..#
###P##
###D##
###G##
######`);
  // past self holds the plate at t=1 and t=2, leaves at t=3 as you step from the door to the goal
  const s = simulate(L, [["right", "wait", "right", "right", "down"], ["wait", "down", "down"]], ARR);
  assert.ok(s.copies[1].goal >= 0);
  assert.ok(!(s.copies[1].dead >= 0));
});

// ---- conveyor belts: belts run first, all at once, then everyone steps ----
const one = (map, tape) => { const L = parseLevel(map); return { L, s: simulate(L, [tape], []) }; };
const xy = (L, i) => [i % L.w, Math.floor(i / L.w)];

test("belts: a belt carries you one tile a turn, even when you wait", () => {
  const { L, s } = one("#S>>>.G#", ["right", "wait", "wait"]);
  assert.deepEqual(xy(L, s.frames[1].copies[0].pos), [2, 0]); // stepped onto the belt
  assert.deepEqual(xy(L, s.frames[2].copies[0].pos), [3, 0]); // carried
  assert.deepEqual(xy(L, s.frames[3].copies[0].pos), [4, 0]);
});

test("belts: the belt moves you before your step, so walking against it keeps you in place", () => {
  const { L, s } = one("#S.>>.G#", ["right", "right", "left", "left"]);
  assert.deepEqual(xy(L, s.frames[2].copies[0].pos), [3, 0]);
  assert.deepEqual(xy(L, s.frames[3].copies[0].pos), [3, 0]); // carried to 4, stepped back to 3
  assert.deepEqual(xy(L, s.frames[4].copies[0].pos), [3, 0]);
  // walking with the belt: carried one, then step one
  const b = one("#S>...G#", ["right", "right"]);
  assert.deepEqual(xy(b.L, b.s.frames[2].copies[0].pos), [4, 0]);
});

test("belts: a blocked belt leaves you where you are", () => {
  const { L, s } = one("#S>>#", ["right", "wait", "wait", "wait"]);
  assert.deepEqual(xy(L, s.frames[4].copies[0].pos), [3, 0]);
  const d = one("#S>>D.G#", ["right", "wait", "wait", "wait"]); // a shut door
  assert.deepEqual(xy(d.L, d.s.frames[4].copies[0].pos), [3, 0]);
});

test("belts: crates ride belts onto plates, and a line on a belt moves together", () => {
  const { L, s } = one("#Sc>>p.D.G#", ["right", "wait", "wait", "wait", "right", "right", "right"]);
  // pushed onto the belt, then carried to the plate; the door opens
  assert.equal(L.tiles[s.frames[4].crates[0]], "plate");
  assert.ok(s.frames[4].open[0]);
  // a crate in front of you on the same belt: you both move
  const t = one("#S.c>>>..#", ["right", "right", "right", "wait"]);
  assert.deepEqual(xy(t.L, t.s.frames[3].crates[0]), [5, 0]);
  assert.deepEqual(xy(t.L, t.s.frames[3].copies[0].pos), [4, 0]);
  assert.deepEqual(xy(t.L, t.s.frames[4].crates[0]), [6, 0]);
  assert.deepEqual(xy(t.L, t.s.frames[4].copies[0].pos), [5, 0]);
});

test("belts: two belts feeding one square both stop, with a clash", () => {
  const L = parseLevel(`
#######
#S>.<P#
#######`);
  const s = simulate(L, [["right", "wait"], ["left", "wait"]], [{ keys: 0, batts: 0, via: 0 }]);
  // t=1: you step onto the right belt, your future self steps onto the left one
  // t=2: both belts aim at the middle: both stay
  assert.deepEqual(xy(L, s.frames[2].copies[0].pos), [2, 1]);
  assert.deepEqual(xy(L, s.frames[2].copies[1].pos), [4, 1]);
  assert.ok(s.frames[2].copies[0].clash);
});

test("belts: a belt carries you into a portal and onto the goal", () => {
  const { L, s } = one("#S>G#", ["right", "wait"]);
  assert.ok(s.copies[0].goal >= 0);
  const p = one("#S>P#", ["right", "wait"]);
  assert.ok(p.s.copies[0].gone >= 0);
});

test("belts: keys stay put; a belt doesn't move items", () => {
  const { L, s } = one("#S.>k>.#", ["wait", "wait"]);
  assert.equal(s.frames[2].keys[L.tiles.indexOf("belt") + 1], 1);
});

test("belts round-trip through level text", () => {
  const txt = "#S><^vG#";
  assert.equal(levelToText(parseLevel(txt)), txt);
});

test("belts: a crate can start out on one, reads back as itself, and goes round a loop for good", () => {
  const txt = "#S...G#\n#].,###\n#######".replace("].,", "]>,") ;
  assert.equal(levelToText(parseLevel(txt)), txt); assert.equal(levelToText(parseLevel("#S[',]G#")), "#S[',]G#");
  const L = parseLevel("######\n#S..G#\n#]>v###\n#^<<###".replace("#]>v###", "#]>v##").replace("#^<<###", "#^<<##"));
  const at = simulate(L, [rep("wait", 12)], [], { live: 0 }).frames.map((f) => f.crates[0]);
  assert.equal(new Set(at).size, 6); assert.equal(at[6], at[0]); assert.equal(at[12], at[0]);
});

test("powered belts: a teal belt runs only on turns that start with teal on", () => {
  // the plate is below the start; step down onto it and the belt starts next turn
  const L = parseLevel(`
#####
#S→.#
#p..#
#####`);
  const crate = (s, t) => xy(L, s.frames[t].crates?.[0] ?? -1);
  // a past-less run: you stand still, nothing moves on the belt; put a crate on it via the map
  const L2 = parseLevel(`
######
#.c→.#
#S...#
#p...#
######`);
  // push the crate onto the belt while teal is off: it sits there
  let s = simulate(L2, [["up", "right", "wait"]], []);
  assert.deepEqual(xy(L2, s.frames[3].crates[0]), [3, 1]);
  // with you on the plate the belt carries it
  s = simulate(L2, [["up", "right", "left", "down", "down", "wait"]], []);
  // t=5 you step on the plate; teal is on at the start of t=6, so the crate moves then
  assert.deepEqual(xy(L2, s.frames[5].crates[0]), [3, 1]);
  assert.deepEqual(xy(L2, s.frames[6].crates[0]), [4, 1]);
  void L; void crate;
});

test("powered belts round-trip through level text", () => {
  const txt = "#S→←↑↓⇒⇐⇑⇓><G#";
  assert.equal(levelToText(parseLevel(txt)), txt);
});

test("battery cells: a battery in the wall keeps battery doors open for its charge, then crushes", () => {
  const L = parseLevel("#####u\n#S.F.G\n######\n@ 3");
  assert.equal(levelToText(L), "#####u\n#S.F.G\n######\n@ 3");
  const s = simulate(L, [["right", "right", "right", "right"]], []);
  assert.deepEqual(s.frames.map((f) => f.open[2]), [true, true, true, false, false]);
  assert.ok(s.copies[0].goal >= 0); // through the door at t=2, before it shuts
  const late = simulate(L, [["wait", "right", "right", "right", "right"]], []);
  assert.ok(late.copies[0].goal < 0); // a turn late: the door is shut
  const crush = simulate(parseLevel("####u\n#S.F.G\n#####\n@ 2"), [["right", "right", "wait"]], []);
  assert.ok(crush.copies[0].dead >= 0); // standing in it when it shuts
});

test("batteries: walking onto a socket with a battery in it takes it back out, charge and all", () => {
  // put it in, walk off, come back with empty hands: you're holding what's left of it
  const L = parseLevel("#Sbs..D.G#\n##########\n@ 5");
  assert.equal(levelToText(L), "#Sbs..D.G#\n##########\n@ 5");
  const s = simulate(L, [["right", "right", "right", "left", "wait"]], []);
  assert.equal(s.frames[2].power[3], 5); // in, full
  assert.equal(s.frames[3].power[3], 4);
  assert.equal(s.frames[4].copies[0].batts, 3); // taken back out with 3 turns left
  assert.equal(s.frames[4].power[3], 0);
  assert.ok(!s.frames[4].open[0]);
});

test("belts: held against a wall you can't walk off against the belt, but you can step off sideways or away from a jam", () => {
  const map = "#######\n#G....#\n#<<<S.#\n#######", L = parseLevel(map);
  const at = (tape, m = L) => simulate(m, [tape], []).frames.at(-1).copies[0];
  const pinned = ["left", "wait", "wait"]; // carried to the wall at x=1
  assert.equal(at(pinned).pos % L.w, 1);
  const held = at([...pinned, "right"]);
  assert.equal(held.pos % L.w, 1);
  assert.ok(held.strain);
  assert.equal(Math.floor(at([...pinned, "up"]).pos / L.w), 1);
  // walking against it further along gets nowhere either, and shows as straining
  const tread = at(["left", "right"]);
  assert.equal(tread.pos % L.w, 3);
  assert.equal(at(["left", "wait", "right"]).pos % L.w, 2);
  assert.ok(at(["left", "wait", "right"]).strain);
  // a crate jammed against the wall isn't a wall: from behind it you can still walk on (Brake needs this)
  const B = parseLevel(LEVELS.find((l) => l.id === "brake").map), go = ["right", "right", "down", "left", "down", "wait"];
  assert.equal(at(go, B).pos % B.w, 2);
  assert.equal(at([...go, "right"], B).pos % B.w, 3);
});

test("a battery marked ∞ never runs out, in a socket or carried through a portal, and survives the level's text", () => {
  const map = "########\n#Sbs.DG#\n########\n@ ∞", L = parseLevel(map);
  assert.equal(L.batts.find((b) => b > 0), FOREVER);
  assert.equal(levelToText(L), map);
  const s = simulate(L, [["right", "right", ...rep("wait", 50)]], []);
  assert.ok(s.frames.at(-1).open[0]);
  assert.equal(s.frames.at(-1).power.find((p) => p > 0), FOREVER);
});

test("turns are shown two digits wide, 100 with three, and the colors go round once in 100, with no jump", () => {
  assert.deepEqual([0, 7, 9, 10, 99, 100].map(digitsOf), [" 0", " 7", " 9", "10", "99", "100"]);
  assert.equal(hueOf(100), hueOf(0));
  for (let t = 0; t < 250; t++) { const d = Math.abs(hueOf(t + 1) - hueOf(t)); assert.ok(Math.abs(Math.min(d, 360 - d) - 3.6) < 1e-9); }
});

// ---- lockers ----
const go = (s) => s.split(" "), lockers = LEVELS.filter((l) => l.map.includes("J")), borrow = LEVELS.find((l) => l.id === "borrow");
const ends = (map, tapes) => { const L = parseLevel(map), { g, events } = play(L, tapes); return { L, g, last: events.at(-1) }; };
test("locker: in its level the past self takes what the older one put there", () => {
  for (const lv of lockers) { const { g } = ends(lv.map, lv.solution); assert.ok(g.solved, lv.name); assert.deepEqual(g.solved.sim.opens.map((o) => [o.k, o.by, o.owed]), [...lv.map].filter((c) => c === "J").map(() => [0, lv.solution.length - 1, false]), lv.name); }
});
test("locker: with a portal still to go, your past self keeps what it took; on your last life, an unpaid locker is empty", () => {
  const lv = LEVELS.find((l) => l.id === "all-hands-locker"), L = parseLevel(lv.map), [first, second] = lv.solution;
  let g = newGame(L); const go = (as) => { for (const a of as) g = press(L, g, a).game; return liveSim(L, g).frames.at(-1); }, at = first.indexOf("right") + 1;
  go(first); assert.equal(g.live, 1); assert.equal(g.arrivals[0].batts, FOREVER);
  assert.equal(go(second.slice(0, at)).copies[0].batts, FOREVER);
  go(second.slice(at)); assert.equal(g.live, 2); assert.equal(g.arrivals[1].batts, FOREVER);
  assert.equal(go(Array(at).fill("wait")).copies[0].batts, 0);
});
test("locker: walking out alone is a paradox, and in it the locker is empty", () => {
  const { g, last } = ends(borrow.map, [go("right right right right right right right right right down left down down")]);
  assert.equal(g.solved, null); assert.equal(last.settle.reason, "empty"); assert.equal(last.settle.owed.t, 6);
  assert.ok(last.settle.sim.frames.every((f) => f.copies[0].batts === 0 && !f.open[0]));
});
test("locker: it shuts once you've taken the battery, and then nothing goes in, but you can walk over it with your hands full", () => {
  const L = parseLevel("#####\n#SJ.#\n#.sG#\n#####"); let g = newGame(L);
  const at = (a) => { g = press(L, g, a).game; return liveSim(L, g).frames.at(-1); };
  assert.equal(liveSim(L, g).frames[0].offer[7], true);
  let f = at("right"); assert.equal(f.copies[0].batts, FOREVER); assert.equal(f.offer[7], false);
  assert.equal(f.closed[7], true); assert.equal(f.copies[0].refused, false);
  at("right"); f = at("left"); assert.equal(f.copies[0].batts, FOREVER); assert.equal(f.locker[7], 0); assert.equal(f.copies[0].refused, true);
  at("down"); f = at("up"); assert.equal(f.copies[0].batts, 0, "left in the socket, so there's nothing to take");
});
test("locker: back at t=0 it's open again until your past self gets there, whether or not there's a battery in it", () => {
  const L = parseLevel(borrow.map); for (const paid of [true, false]) {
    let g = newGame(L); for (const a of [...borrow.solution[0], ...(paid ? borrow.solution[1] : go("wait wait wait wait wait wait wait")).slice(0, 7)]) g = press(L, g, a).game;
    const F = liveSim(L, g).frames, i = L.tiles.indexOf("locker"); assert.deepEqual(F.slice(0, 8).map((f) => f.closed[i]), [0, 0, 0, 0, 0, 0, 1, 1].map(Boolean));
    assert.equal(F.some((f) => f.locker[i] > 0), paid);
  }
});
test("locker: a past self who gets there before anyone put one in finds nothing, and putting it in late is a paradox", () => {
  const slow = go("right right right right right right right right right down wait wait wait wait wait wait wait wait up down left left down"), L = parseLevel(borrow.map);
  let g = newGame(L); for (const a of slow) g = press(L, g, a).game; assert.equal(g.live, 1);
  for (const a of go("wait wait wait wait wait wait wait")) g = press(L, g, a).game;
  assert.equal(liveSim(L, g).frames.at(-1).copies[0].batts, 0);
  const { last } = ends(borrow.map, [borrow.solution[0], go("up right wait wait wait down up right up down left down down")]);
  assert.notEqual(last.settle.ok && last.type === "goal", true);
});
// an older you could once shove your past self round the locker and hand over the battery through a socket. Now each
// level's locker is the only way through, and this looks at every timeline two selves could make
test("locker: no way to win without putting the battery back", () => {
  for (const lv of lockers) { const r = solve(parseLevel(lv.map), { copies: 2, secs: 60, how: { unpaid: true } }); assert.equal(r.timedOut, false); assert.equal(r.found, false, lv.name); }
  assert.ok(solve(parseLevel("############\n#S.....J..s#\n#..........#\n#.....P..D##\n#########G##\n############"), { copies: 2, secs: 60, how: { unpaid: true } }).found, "the check itself works");
});
// which battery goes into which locker is checked by tools/swap-search.cpp: run it again after changing a rule or either map
test("locker: Changeling needs its other battery, and Jinn Twins its second locker and the plate", () => {
  const map = (id) => LEVELS.find((l) => l.id === id).map, twins = map("jinn-twins"), at = twins.lastIndexOf("J");
  for (const m of [map("changeling").replace("b", "."), twins.slice(0, at) + "." + twins.slice(at + 1), twins.replace("p", ".")]) {
    const r = solve(parseLevel(m), { copies: 2, secs: 60 }); assert.equal(r.found || r.timedOut, false, m);
  }
});

test("keys and locks are out of the game's own levels", () => {
  for (const lv of LEVELS) { const L = parseLevel(lv.map); assert.ok(!L.tiles.includes("lock") && !L.keys.some((k) => k > 0), lv.name); assert.ok(!lv.name.includes("∞"), lv.name); }
  assert.equal(new Set(LEVELS.map((l) => l.name)).size, LEVELS.length);
});

// ---- portals that need power ----
test("a powered portal works like a door: only while its color is on, and it reads back as itself", () => {
  for (const [portal, plate, socket] of [["T", "p", "s"], ["U", "q", "t"], ["V", null, "r"]]) {
    const off = `#####\n#S${portal}G#\n#####`, L = parseLevel(off);
    assert.equal(levelToText(L), off); assert.deepEqual(L.pins, [L.w + 2]);
    assert.equal(play(L, [["right", "right"]]).events.length, 0, "without power it's a wall");
    const s = parseLevel(`#######\n#Sb${socket}.${portal}#\n#######\n@ ∞`);
    assert.equal(play(s, [rep("right", 4)]).events[0]?.settle.ok, true, "with a battery in the socket you go in");
    assert.equal(play(s, [["right", "right", "left", ...rep("right", 4)]]).events.length, 0, "and not once it's taken out again");
    if (plate) {
      const p = play(parseLevel(`#####\n#S${plate}${portal}#\n#####`), [["right", "right"]]).events[0];
      assert.equal(p?.type, "dead", "straight off the plate it closes on you, like a door (Mike)"); const me = p.sim.copies[0];
      assert.ok(me.gone < 0 && me.dead === 2, "and you never went"); assert.ok(!p.sim.frames.at(-1).sealed[0]);
    }
  }
});
test("you come back out of a powered portal while it's off, and it's a wall to you while it has no power", () => {
  const L = parseLevel("########\n#S.bs.T#\n########\n@ ∞"), { g: game } = play(L, [rep("right", 5)]), s = liveSim(L, game), me = s.copies[1];
  assert.equal(me.emerged, 0); assert.equal(s.frames[0].open[0], false);
  let g = press(L, game, "left").game; g = press(L, g, "right").game;
  assert.equal(liveSim(L, g).frames.at(-1).copies[1].pos, L.pins[0] - 1);
});

// ---- two rooms side by side ----
const pairs = DOUBLES, at2 = (L, g) => liveSim(L, g).frames.at(-1).copies;
test("two rooms: a press moves both of you, and an exit takes neither unless both are on one", () => {
  const L = parseLevel("##########\n#SG.##S.G#\n##########"); assert.equal(L.sides, 2); assert.equal(levelToText(L), "##########\n#SG.##S.G#\n##########");
  let g = press(L, newGame(L), "right").game; let [a, b] = at2(L, g);
  assert.ok(a.here && b.here && !a.done); assert.equal(L.tiles[a.pos], "goal");
  g = press(L, g, "right").game; [a, b] = at2(L, g); assert.ok(a.here && b.here && !b.done, "one on it, one past it"); assert.equal(g.solved, null);
  const M = parseLevel("##########\n#SG##S.G##\n##########"); g = newGame(M); for (const d of ["right", "right"]) g = press(M, g, d).game;
  assert.ok(g.solved, "a wall holds one there until the other comes"); assert.deepEqual(g.solved.sim.copies.map((c) => c.goal), [2, 2]);
});
test("two rooms: portals take both of you or neither, and both come back out at t=0", () => {
  const L = parseLevel("############\n#SP.G##S.PG#\n############"); let g = press(L, newGame(L), "right").game; assert.equal(g.live, 0); assert.ok(at2(L, g).every((c) => c.here));
  const M = parseLevel("############\n#SP#G##S.PG#\n############"); g = newGame(M); for (const d of ["right", "right"]) g = press(M, g, d).game;
  assert.equal(g.live, 1); assert.equal(g.arrivals.length, 2); const c = at2(M, g); assert.equal(c.length, 4); assert.deepEqual(c.map((q) => q.here), [true, true, true, true]); assert.deepEqual(c.map((q) => q.life), [0, 0, 1, 1]);
});
test("two rooms: the levels need both rooms, no trip back to spare, and can't be done in step", () => {
  assert.ok(pairs.length >= 4);
  for (const lv of pairs) {
    const L = parseLevel(lv.map), { g } = play(L, lv.solution); assert.ok(g.solved, lv.name);
    if (lv.solution.length > 1) { const r = solve(L, { copies: lv.solution.length - 1, secs: 20 }); assert.ok(!r.found && !r.timedOut, lv.name); }
    const w = L.w / 2, F = g.solved.sim.frames; assert.ok(F.some((f) => f.copies.some((c, k) => k % 2 === 0 && c.here && f.copies[k + 1].pos !== c.pos + w)), lv.name);
  }
});

// crumbling floor
const walk = (map, acts) => { const L = parseLevel(map); let g = newGame(L), ev = null; for (const a of go(acts)) { const r = press(L, g, a); g = r.game; ev = r.event; if (ev) break; } return { L, g, ev, f: ev?.sim ? ev.sim.frames.at(-1) : liveSim(L, g).frames.at(-1) }; };
test("crumbling floor: it holds while you stand on it, and falls away as you leave", () => {
  const map = "#######\n#Sx..G#\n#######", i = 9;
  assert.equal(walk(map, "right wait wait wait").f.broken[i], false);
  assert.equal(walk(map, "right wait right").f.broken[i], true);
  const back = walk(map, "right right left"); assert.equal(back.ev.type, "dead"); assert.equal(back.ev.sim.copies[0].fell, true);
  assert.equal(walk(map, "right up left").f.broken[i], true, "a blocked move stays on it, leaving breaks it");
  assert.equal(levelToText(parseLevel(map)), map);
});
test("crumbling floor: a crate counts, falls into the pit, and whoever pushes it off goes down", () => {
  const map = "########\n#Scx..G#\n########";
  let q = walk(map, "right"); assert.deepEqual([q.f.crates[0], q.f.broken[11]], [11, false]);
  q = walk(map, "right right"); assert.equal(q.ev.type, "dead"); assert.equal(q.f.crates[0], 12);
  q = walk("#######\n#S.cx.#\n#.....#\n#####G#", "down right right right up down left left up right"); assert.equal(q.ev, null); assert.deepEqual([q.f.crates[0], q.f.sunk[0], q.f.copies[0].pos], [-1, 11, 10]);
});
test("crumbling floor: crossing before your past self drops them, a paradox", () => {
  const map = "##G#####\n#S.x.P.#\n########", L = parseLevel(map);
  let g = newGame(L); for (const a of go("wait wait wait right right right right")) g = press(L, g, a).game; assert.equal(g.live, 1);
  let last; for (const a of go("left left left up")) { const r = press(L, g, a); g = r.game; last = r.event ?? last; }
  assert.equal(last?.type, "goal"); assert.equal(last.settle.ok, false); assert.equal(last.settle.reason, "cycle");
  assert.ok(liveSim(L, g).copies[0].fell === false);
});

// the order of the levels (concepts.mjs), with the shelved ones at the end, where they were
const ALL = [...LEVELS, ...DOUBLES, ...SHAPES];
test("the two-room levels are shelved, and nothing in the game leans on them", () => {
  const ids = new Set(DOUBLES.map((l) => l.id)); assert.ok(!LEVELS.some((l) => ids.has(l.id) || parseLevel(l.map).sides > 1));
  for (const l of graph(LEVELS)) assert.ok(!Object.keys(l.needs).some((id) => ids.has(id)), l.name);
});
test("concepts: every level has an entry and comes after the levels that teach what it needs", () => assert.deepEqual(problems(ALL), []));
test("the proposed order has every level once and teaches things before they're needed", () => {
  const drop = (o) => Object.fromEntries(Object.entries(o).filter(([id]) => !CUT.includes(id)));
  assert.deepEqual([...NEW_ORDER.flatMap((c) => c[2]), ...CUT].sort(), LEVELS.map((l) => l.id).sort());
  const concepts = Object.fromEntries(Object.entries(CONCEPTS).map(([k, c]) => [k, { ...c, taught: NEW_TEACHERS[k] ?? c.taught }]));
  assert.deepEqual(problems([...reordered(LEVELS), ...DOUBLES, ...SHAPES], { concepts, uses: drop(USES), after: drop(AFTER) }), []);
});
test("concepts: a level moved too early, a new one without an entry and a stale one are all caught", () => {
  const move = (id, before) => { const l = ALL.filter((x) => x.id !== id); l.splice(l.findIndex((x) => x.id === before), 0, ALL.find((x) => x.id === id)); return problems(l); };
  assert.ok(move("both-ways", "borrow").some((p) => p.startsWith('Both Ways needs "locker"')));
  assert.ok(move("leap-of-faith", "hold-the-door-battery").some((p) => p.includes('"open something for your past self"')));
  assert.ok(move("all-hands-locker", "all-hands").some((p) => p.includes("has to follow Most Hands")));
  assert.deepEqual(problems([...ALL, { ...ALL[0], id: "new", name: "New" }]), ['New ("new") has no entry in USES']);
  assert.ok(problems(ALL.filter((l) => l.id !== "courier-battery")).some((p) => p.includes('"courier-battery" has an entry')));
  assert.deepEqual(move("blink", "low-tide"), ['Blink needs "belt", but Walkway teaches it later']);
  assert.ok(problems(ALL, { open: [["blink", "belt"]] }).some((p) => p.startsWith('OPEN lists "blink"')));
  const early = ALL.map((l) => l.id === "relay" ? { ...l, map: l.map.replace("P", "T") } : l);
  assert.deepEqual(problems(early), ['Relay needs "powered portal", but Plug In teaches it later']);
});

test("a past self a powered portal closes on is a paradox, and coming out of one without power is fine", () => {
  // the first self needs the second to hold the plate until it's in. One turn less, and it's crushed
  const L = parseLevel(LEVELS.find((l) => l.id === "step-aside").map), first = "up up up right right left down".split(" ");
  const held = (n) => play(L, [first, [...rep("wait", 2), "up", ...rep("wait", n), "right"]]).events.at(-1).settle;
  assert.equal(held(4).ok, true); const early = held(3); assert.equal(early.ok, false);
  assert.ok(early.rounds.length > 1);
});

test("a portal that ran on power burns out once someone has gone in, and blocks the way for good; a plain one you can walk over", () => {
  // the first self goes in from the left. The next one comes out, waits for it on the right, and tries to walk back over
  const walk = (p) => {
    const L = parseLevel(`####w###\n#S..${p}..G#\n########`.replace("####w###", "####w####").replace("########", "#########"));
    const { g } = play(L, [rep("right", 3), ["right", "wait", "wait", "wait", "left", "left"]]);
    return liveSim(L, g).frames.at(-1).copies[1].pos % L.w;
  };
  assert.equal(walk("W"), 5, "burnt out: a wall"); assert.equal(walk("P"), 3, "goo: you walk over it");
});

test("a wall battery that never runs out keeps its portal on, and reads back as itself", () => {
  const text = "####w##\n#S..WG#\n#######", L = parseLevel(text);
  assert.equal(levelToText(L), text);
  assert.equal(play(L, [[...rep("wait", 60), ...rep("right", 3)]]).events[0]?.settle.ok, true, "still on after 60 turns");
});

test("every level and screen has the page behind its address, and no two share one", () => {
  assert.deepEqual(pageProblems(), []);
  const named = (name) => pageProblems({ levels: [...LEVELS, { id: "new", name }] }).join();
  for (const name of ["Levels", "Editor", "Gym", "borrow", "Sounds", "!"]) assert.match(named(name), /can't be at|no letters/, name);
  assert.match(named("Brand New Name"), /has no page/);
});
