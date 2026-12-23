// node --test time-combinator/all-hands/test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { parseLevel, levelToText, newGame, press, simulate } from "./engine.js";
import { LEVELS } from "./levels.js";
const play = (map, tapes) => { const L = parseLevel(map); let g = newGame(L), last = null; for (const a of tapes.flat()) { const r = press(L, g, a); g = r.game; if (r.event) last = r.event; } return { L, g, last }; };
const lv = LEVELS[0];
test("the text round-trips, green socket included, and the solution plays", () => {
  const { L, g, last } = play(lv.map, lv.solution);
  assert.equal(levelToText(L), lv.map.trim());
  assert.ok(g.solved, JSON.stringify(last?.settle?.reason ?? last?.type));
});
test("the green door is open only while the battery is in the green socket", () => {
  const map = "######\n#Sbr.#\n#FG..#\n######\n@ ∞", L = parseLevel(map);
  const open = (keys) => simulate(L, [keys], [], { live: 0 }).frames.at(-1).open[2];
  assert.equal(open(["right"]), false);
  assert.equal(open(["right", "right"]), true);
  assert.equal(open(["right", "right", "right"]), true); // stepping off leaves it in
  assert.equal(open(["right", "right", "right", "left"]), false); // stepping back on takes it out
});
