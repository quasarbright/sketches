// Plays the AI's game away from the page, ahead of what's on screen, so the picture never waits for it
// to think. It sends the flight in pieces: a point every G.STEP along the way, and what happened when.
//   in:  { seed } starts a game (with from, a saved one from save.mjs, it carries on from there), { at } says how far the page has shown
//   out: { points: Float32Array of [x, y, z, up x, y, z, tail length], events: [{ s, at, egg, score }], dead }
import * as G from "../game.mjs";
import { LoopAI } from "./loop.mjs";
import { seeded } from "./seeded.mjs";

const AHEAD = 700, SLICE = 40; // how far ahead to play (units), and how long to go between messages (ms)
let g = null, ai = null, shown = 0, sent = 0, timer = 0;

onmessage = ({ data }) => {
  if ("seed" in data) {
    g = G.newGame(seeded(data.seed));
    const { path, ...game } = data.from ?? {};
    Object.assign(g, game);
    ai = new LoopAI(g, { seed: data.seed, path });
    shown = g.s; sent = g.base;
    postMessage({ begin: { egg: g.egg, s: g.s, base: g.base, score: g.score } });
  }
  if ("at" in data) shown = data.at;
  clearTimeout(timer); run();
};

function run() {
  if (!g || g.dead || g.s - shown > AHEAD) return;
  const points = [], events = [], until = performance.now() + SLICE;
  // everything laid down since last time; the first go also sends the tail it starts with
  const collect = () => {
    for (; sent <= G.lastIndex(g); sent++) {
      const { p, up } = g.raw[sent - g.base];
      points.push(...p, ...up, g.length);
    }
  };
  collect();
  while (!g.dead && g.s - shown <= AHEAD && performance.now() < until) {
    const at = g.egg;
    ai.steer();
    if (G.advance(g, 1 / 60) === "egg") events.push({ s: g.s, at, egg: g.egg, score: g.score });
    collect();
  }
  const data = new Float32Array(points);
  postMessage({ points: data, events, dead: g.dead && { s: g.s, why: g.dead, fwd: g.fwd } }, [data.buffer]);
  timer = setTimeout(run, 0);
}
