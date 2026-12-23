import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../game.mjs";
import { LoopAI } from "./loop.mjs";
import { seeded, tidy } from "./run.mjs";

test("plays 60 eggs, always with a clear way to its own tail tip", () => {
  const g = G.newGame(seeded(1)), ai = new LoopAI(g, { seed: 1 });
  let last = 0;
  while (!g.dead && g.score < 60 && g.s < 6000) {
    ai.steer();
    G.advance(g, 1 / 60);
    if (g.score >= 10 && g.s - last > 25) { // the first path starts in a corner, which takes a few eggs to clear (0.8 apart until then)
      last = g.s;
      const w = ai.worst();
      assert.ok(w.gap > 0.75, /* touching is 0.9, a crash 0.45 */ `strands ${w.gap.toFixed(2)} apart at length ${Math.round(g.length)}`);
      assert.ok(ai.free > g.pending + 2, "the way out is longer than the tail has left to grow");
    }
  }
  assert.equal(g.dead, null);
  assert.equal(g.score, 60);
  const t = tidy(g);
  assert.ok(t.overlapping < 0.02 && t.inWall < 0.02, JSON.stringify(t));
});

test("the same seed plays the same game", () => {
  const play = () => { const g = G.newGame(seeded(5)), ai = new LoopAI(g, { seed: 5 }); for (let i = 0; i < 1500 && !g.dead; i++) { ai.steer(); G.advance(g, 1 / 60); } return [...g.pos, g.score]; };
  assert.deepEqual(play(), play());
});
