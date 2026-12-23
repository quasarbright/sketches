import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../game.mjs";
import { LoopAI, DEFAULTS } from "./loop.mjs";
import { seeded } from "./seeded.mjs";
import { Playback, LOOK } from "./playback.mjs";

/** The AI's game, and the same flight the way the worker sends it. */
function flight(eggs) {
  const g = G.newGame(seeded(3)), ai = new LoopAI(g, { seed: 3 }), film = new Playback({ egg: g.egg, s: g.s });
  let sent = 0;
  const collect = () => { const points = []; for (; sent <= G.lastIndex(g); sent++) points.push(...g.raw[sent - g.base].p, ...g.raw[sent - g.base].up, g.length); return new Float32Array(points); };
  while (g.score < eggs && !g.dead) {
    const at = g.egg; ai.steer(1 / 60);
    const events = G.advance(g, 1 / 60) === "egg" ? [{ s: g.s, at, egg: g.egg, score: g.score }] : [];
    film.add({ points: collect(), events, dead: null });
  }
  return { g, film };
}

test("playback shows the same snake, at any speed, and stops where the flight isn't known yet", () => {
  for (const speed of [0.25, 10]) {
    const { g, film } = flight(20);
    let eaten = 0;
    for (let i = 0; i < 200000 && film.g.s < film.known - 1e-6; i++) {
      eaten += film.move((speed * G.SPEED) / 60).length;
      assert.ok(!G.insideTail(film.g, film.g.pos, -0.02));
    }
    assert.ok(film.g.s <= g.s && film.g.s > g.s - LOOK - 1);
    assert.ok(eaten === film.g.score && eaten >= 18);
    const s = film.g.s; film.move(50); assert.equal(film.g.s, s);
  }
});

test("the snake turns no faster than a player could, and playback shows it at a steady speed", () => {
  const { film } = flight(20); film.move(0);
  let was = film.g.fwd, at = film.g.pos;
  const turns = [], off = (a, b) => (Math.acos(Math.min(1, G.vec.dot(a, b))) * 180) / Math.PI;
  while (film.g.s < film.known - 0.2) {
    film.move(G.SPEED / 60);
    turns.push(off(was, film.g.fwd) * 60); was = film.g.fwd;
    const moved = Math.hypot(...G.vec.sub(film.g.pos, at)); at = film.g.pos;
    assert.ok(moved > (G.SPEED / 60) * 0.97 && moved < (G.SPEED / 60) * 1.001);
    assert.ok(Math.abs(G.vec.dot(film.g.fwd, film.g.up)) < 1e-6);
  }
  turns.sort((a, b) => a - b);
  const most = (G.SPEED / DEFAULTS.bend) * (180 / Math.PI), q = (x) => turns[Math.floor(x * (turns.length - 1))];
  console.log(`turning, degrees a second: median ${q(0.5) | 0}, 90% ${q(0.9) | 0}, most ${q(1) | 0}`);
  assert.ok(q(1) < most * 1.4);
});
