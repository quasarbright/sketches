import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../game.mjs";
import { LoopAI } from "./loop.mjs";
import { seeded } from "./seeded.mjs";
import { Playback, MOST, LOOK } from "./playback.mjs";

/** The AI's game, and the same flight the way the worker sends it. */
function flight(eggs) {
  const g = G.newGame(seeded(3)), ai = new LoopAI(g, { seed: 3 }), film = new Playback({ egg: g.egg, s: g.s });
  let sent = 0;
  const collect = () => { const points = []; for (; sent <= G.lastIndex(g); sent++) points.push(...g.raw[sent - g.base].p, ...g.raw[sent - g.base].up, g.length); return new Float32Array(points); };
  while (g.score < eggs && !g.dead) {
    const at = g.egg; ai.steer();
    const events = G.advance(g, 1 / 60) === "egg" ? [{ s: g.s, at, egg: g.egg, score: g.score }] : [];
    film.add({ points: collect(), events, dead: null });
  }
  return { g, film };
}

test("playback shows the same snake, at any speed, and stops where the flight isn't known yet", () => {
  for (const speed of [0.25, 10]) {
    const { g, film } = flight(20);
    let eaten = 0;
    for (let i = 0; i < 40000 && film.g.s < film.known - 1e-6; i++) {
      eaten += film.move((speed * G.SPEED) / 60).length;
      assert.ok(!G.insideTail(film.g, film.g.pos, -0.02));
    }
    assert.ok(film.g.s <= g.s && film.g.s > g.s - LOOK - 1);
    assert.ok(eaten === film.g.score && eaten >= 18);
    const s = film.g.s; film.move(50); assert.equal(film.g.s, s);
  }
});

test("the first-person view never swings around quickly", () => {
  const { film } = flight(20); film.move(0);
  let was = film.look(0).fwd, turns = [], off = [];
  while (film.g.s < film.known - 0.2) {
    film.move(G.SPEED / 60);
    const { fwd, up } = film.look(1 / 60);
    turns.push(Math.acos(Math.min(1, G.vec.dot(was, fwd))) * 60); was = fwd;
    off.push(Math.acos(Math.min(1, G.vec.dot(film.g.fwd, fwd))));
    assert.ok(Math.abs(G.vec.dot(fwd, up)) < 1e-6);
  }
  turns.sort((a, b) => a - b); off.sort((a, b) => a - b);
  const deg = (l, q) => Math.round(l[Math.floor(q * (l.length - 1))] * 57.3);
  console.log(`turning, degrees a second: median ${deg(turns, 0.5)}, most ${deg(turns, 1)}; off the flight: median ${deg(off, 0.5)}, 90% ${deg(off, 0.9)}`);
  assert.ok(turns.at(-1) <= MOST + 0.01);
});
