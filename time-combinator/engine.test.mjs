// node --test time-combinator/engine.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { parseLevel, levelToText, checkLevel, simulate, settle, newGame, press, liveSim, POWER } from "./engine.js";
import { LEVELS } from "./levels.js";

const rep = (a, n) => Array(n).fill(a);
const JINN = `
##########
#S.......#
#........#
#..1.1..k#
#P......O#
######D###
######G###`;

// the Jinn level's own solution: young fetches the key, walks over the slot and goes in with it;
// older drops that key in the slot, fetches the level's key first, drops it too, and leaves
const [youngTape, olderTape] = LEVELS.find((l) => l.id === "jinn").solution;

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
#P...O#
#######`);
  const sim = simulate(L, [["right", "right"]], []);
  assert.equal(sim.frames[2].copies[0].keys, 1);
  assert.equal(sim.frames[2].keys[L.w + 3], 1);
});

test("walking onto an empty lock puts your key in; onto a full one with empty hands takes it out", () => {
  const L = parseLevel(`
########
#Sk1...#
#P....O#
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
  // older puts its key in the right lock, then heads straight for the door
  const lazy = ["left", "left", "left", "up", "down", "right", "down", "down"];
  const { g } = play(L, [youngTape, lazy]);
  assert.ok(!g.solved);
});

const GRANDFATHER = `
#######
####P##
#S..x##
####O##
#######`.replace("x", ".");

test("grandfather: blocking young from the portal flips between two timelines forever", () => {
  const L = parseLevel(GRANDFATHER);
  const young = ["right", "right", "right", "up"];
  const older = ["up"]; // step into the corner young needs, with a wall behind
  const s = settle(L, [young, older], [null], { upTo: 1 });
  assert.equal(s.ok, false);
  assert.equal(s.reason, "cycle");
  assert.deepEqual(s.cycle, [[null], [{ keys: 0, batts: 0, via: 0 }]]);
});

test("a nudge that young recovers from settles", () => {
  const L = parseLevel(`
########
#S.....#
#......#
#....P.#
#O.....#
########`);
  // young walks right then down into the portal; older pushes it down a row early on
  const young = ["right", "right", "right", "right", "down", "down"];
  const s0 = simulate(L, [young], []);
  assert.deepEqual(s0.departures, [0]);
  const older = ["up", "up"]; // from O (1,4): up to (1,3), up to (1,2)... young is long gone; harmless
  const s = settle(L, [young, older], [0], { upTo: 1 });
  assert.ok(s.ok);
});

test("pushing a ghost onto the portal sends it back early", () => {
  const L = parseLevel(`
#######
#S.P..#
#.....#
#O....#
#######`);
  // young steps next to the portal and waits there; older comes up behind it and shoves it in
  const young = ["right", "wait", "wait", "wait", "wait"];
  const older = ["up", "up", "right"];
  assert.deepEqual(simulate(L, [young], []).departures, [null]);
  const s = simulate(L, [young, older], [0]);
  assert.equal(s.copies[0].gone, 3);
  assert.equal(s.frames[3].copies[0].nudged, true);
});

test("the exit holds arrivals until it's clear, so copies never share a tile", () => {
  const L = parseLevel(`
######
#SP..#
#O...#
######`);
  // young steps straight in; copy 1 comes out, also steps in; copy 2 comes out
  const s = simulate(L, [["right"], ["up", "right"], []], [0, 0]);
  for (const f of s.frames) {
    const here = f.copies.filter((c) => c.here).map((c) => c.pos);
    assert.equal(new Set(here).size, here.length);
  }
});

test("every starter level parses and has what it needs", () => {
  for (const lv of LEVELS) {
    const L = parseLevel(lv.map);
    assert.ok(L.start >= 0 && L.pin >= 0 && L.pout >= 0 && L.goal >= 0, lv.name);
  }
});

test("every starter level with a solution solves", () => {
  for (const lv of LEVELS.filter((l) => l.solution)) {
    const L = parseLevel(lv.map);
    const { g, events } = play(L, lv.solution);
    const last = events.at(-1);
    assert.ok(last && last.type === "goal" && last.settle.ok, `${lv.name}: ${last?.settle?.reason}`);
    assert.ok(g.solved);
  }
});


test("portals are single use: after someone goes in, the next copy bumps into it", () => {
  const L = parseLevel(`
#######
#S.P.O#
#######`);
  // life 1 goes in at turn 2; life 2 comes out of O and tries to walk back into the sealed portal
  const sim = simulate(L, [["right", "right"], ["left", "left", "left"]], [0]);
  assert.equal(sim.copies[0].gone, 2);
  assert.equal(sim.copies[1].gone, -1);
  assert.ok(sim.frames.at(-1).sealed[0]);
});

test("each portal leads to its own exit (n-th P to n-th O)", () => {
  const L = parseLevel(`
#########
#PS....P#
#O.....O#
#########`);
  assert.deepEqual(L.pins.length, 2);
  // life 1 goes into the right portal (pair 1), so life 2 comes out of the right exit
  const s = settle(L, [["right", "right", "right", "right", "right"], []], [{ keys: 0, via: 1 }], { upTo: 1 });
  assert.ok(s.ok);
  assert.deepEqual(s.arrivals, [{ keys: 0, batts: 0, via: 1 }]);
  assert.equal(s.sim.frames[0].copies[1].pos, L.pouts[1]);
});

test("a level needs an exit for every portal", () => {
  assert.deepEqual(checkLevel(parseLevel("#SPPOG#")), ["an exit for every portal"]);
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
  assert.ok(dist.get(door) > POWER, `door is ${dist.get(door)} steps from the socket`);
  // and there's only one battery to go round
  assert.equal(L.batts.reduce((a, b) => a + b, 0), 1);
});

test("shove: pushing your past self onto the plate opens the door, and walls put it back on its route", () => {
  const lv = LEVELS.find((l) => l.id === "shove");
  const L = parseLevel(lv.map);
  const [young, older] = lv.solution;
  const ok = play(L, [young, older]);
  assert.ok(ok.g.solved);
  const sim = ok.events.at(-1).settle.sim;
  assert.ok(sim.frames.some((f) => f.copies[0].nudged), "the solution pushes the past self");
  // the same moves without the shove (wait instead of stepping into it) never open the door
  const noShove = play(L, [young, ["right", "wait", "right", "down", "down", "right", "right"]]);
  assert.ok(!noShove.g.solved);
  // and without its spare presses the shoved past self comes up short of the portal: a paradox
  const noPad = [...rep("down", 4), ...rep("down", 1), ...rep("left", 3)];
  const r = play(L, [noPad, older]);
  assert.ok(!r.g.solved);
});
