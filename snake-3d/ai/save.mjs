// Plays until the snake is some length and saves the game, for the start screen, which opens on a snake
// that's already tangled. node save.mjs [length] [seed] > home.json
import * as G from "../game.mjs";
import { LoopAI } from "./loop.mjs";
import { seeded } from "./seeded.mjs";

const [length = 600, seed = 1] = process.argv.slice(2).map(Number);
const g = G.newGame(seeded(seed)), ai = new LoopAI(g, { seed });
while (!g.dead && g.length < length) { ai.steer(); G.advance(g, 1 / 60); }
if (g.dead) throw new Error("it died first");
ai.follow();
const drop = Math.floor(G.endOf(g) / G.STEP) - g.base - 12;
const round = (v, d) => v.map((c) => +c.toFixed(d));
const { pos, fwd, up, s, pending, egg, score } = g;
process.stdout.write(JSON.stringify({
  pos, fwd, up, s, length: g.length, pending, egg, score,
  base: g.base + drop, raw: g.raw.slice(drop).map((r) => ({ p: round(r.p, 3), up: round(r.up, 2) })),
  path: ai.F.map((p) => round(p, 3)),
}));
