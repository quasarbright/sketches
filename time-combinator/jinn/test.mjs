// node --test time-combinator/jinn/test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { parseLevel, levelToText, newGame, press, liveSim, FOREVER } from "./engine.js";
import { LEVELS } from "./levels.js";
import { solve } from "./solve.mjs";
const play = (map, tapes) => { const L = parseLevel(map); let g = newGame(L), last = null; for (const a of tapes.flat()) { const r = press(L, g, a); g = r.game; if (r.event) last = r.event; } return { L, g, last }; };
const [borrow, delivery] = LEVELS, go = (s) => s.split(" ");

for (const lv of LEVELS) test(`${lv.name}: the text round-trips and the solution plays`, () => {
  const { L, g } = play(lv.map, lv.solution);
  assert.equal(levelToText(L), lv.map.trim());
  assert.ok(g.solved);
  assert.ok(g.solved.sim.opens.every((o) => !o.owed));
});
test("walking out alone with a battery nobody put in is a paradox", () => {
  const { g, last } = play(borrow.map, [go("right right right right right right right right right down left down down")]);
  assert.equal(g.solved, null); assert.equal(last.settle.reason, "debt");
  assert.equal(last.settle.owed.t, 6);
  // what really happens: the locker is empty and the door never opens
  assert.ok(last.settle.sim.frames.every((f) => f.copies[0].batts === 0 && !f.open[0]));
});
const slow = go("right right right right right right right right right down wait wait wait wait wait wait wait wait up down left left down");
test("putting it in after it was taken is a paradox too", () => {
  const { last } = play(borrow.map, [slow, go("wait wait wait wait wait wait wait up up left right right down down down")]);
  assert.equal(last.type, "goal"); assert.equal(last.settle.reason, "debt");
});
test("keeping it is a paradox", () => {
  const { last } = play(borrow.map, [borrow.solution[0], go("up right wait wait wait wait wait wait down down")]);
  assert.equal(last.type, "goal"); assert.equal(last.settle.reason, "debt");
});
test("a locker gives something on credit once, and keeps what is put in", () => {
  const { g, L } = play("#####\n#SJ.#\n#..G#\n#####", [go("right right left")]);
  let r = press(L, g, "left"); r = press(L, r.game, "right"); // put back in, then taken out again: still owed
  assert.ok(r.game);
});
test("Both Ways: you can walk out alone, and it's a paradox", () => {
  const solo = go("down right right down up up right right right right down right down left left left down up up up right right right up right right");
  const { last } = play(LEVELS[2].map, [solo]);
  assert.equal(last?.type, "goal"); assert.equal(last.settle.reason, "debt");
});
test("the locker works once: a battery brought back late stays in your hand", () => {
  const L = parseLevel("######\n#SJ.G#\n######"); let g = newGame(L);
  for (const a of go("right right left")) g = press(L, g, a).game;
  const f = liveSim(L, g).frames.at(-1);
  assert.equal(f.copies[0].batts, FOREVER); assert.equal(f.locker[2], 0);
});
// a playtester's way round it: your past self put the battery in on the way back from the socket, then took it out again
test("you can't pay your own debt by putting it in and taking it out", () => {
  const { last } = play(borrow.map, [go("down right right right right right right right right right up left left left left right left down down"), go("up right right right right up down left down down")]);
  assert.notEqual(last?.type === "goal" && last.settle.ok, true);
});
test("a later you with empty hands gets nothing from a locker someone already borrowed from", () => {
  const L = parseLevel("#######\n#S.J.P#\n#..s..#\n#...G.#\n#######"); let g = newGame(L);
  for (const a of go("wait wait wait wait wait wait wait wait right right right right")) g = press(L, g, a).game;
  assert.equal(g.live, 1);
  for (const a of go("down left left left up right")) g = press(L, g, a).game; // drops it in the socket, then steps on the locker
  const me = liveSim(L, g).frames.at(-1).copies[1];
  assert.equal(me.pos % L.w, 3); assert.equal(me.batts, 0);
});
// a later you could once shove your past self around the locker and hand them the battery through a socket, so nobody ever
// paid it back. This looks at every timeline two selves could make (search.cpp asks the same with "paper")
for (const lv of LEVELS) test(`${lv.name}: no way to win without paying the locker back`, () => {
  const r = solve(parseLevel(lv.map), { copies: 2, secs: 60, unpaid: true });
  assert.equal(r.timedOut, false); assert.equal(r.found, false);
});
test("the check above finds the way round in an open room", () => {
  const r = solve(parseLevel("############\n#S.....J..s#\n#..........#\n#.....P..D##\n#########G##\n############"), { copies: 2, secs: 60, unpaid: true });
  assert.ok(r.found);
});
