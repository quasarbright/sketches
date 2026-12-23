// Plays 3D Snake with no screen and reports how long the snake gets and what ends each game.
// node run.mjs <player> [games] [first seed] [option=value ...]      players: autopilot, free, loop, both
import * as G from "../game.mjs";
import { LoopAI } from "./loop.mjs";
import { FreeAI } from "./free.mjs";
import { writeFileSync } from "node:fs";
import { seeded } from "./seeded.mjs";

export { seeded };
const DT = 1 / 60;
/** How tidy the tail looks: the share of it whose neighbor strands overlap it, and that pokes into a wall. */
export function tidy(g) {
  const P = []; let through = 0, over = 0, min = 9;
  for (let i = Math.max(g.base, Math.ceil(G.endOf(g) / G.STEP)); i <= G.lastIndex(g); i += 2) P.push([...G.tailPoint(g, i).p, i * G.STEP]);
  for (const p of P) {
    let near = 9;
    for (const q of P) if (Math.abs(q[3] - p[3]) > 1.6) near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    if (near < 2 * G.RADIUS - 0.05) over++;
    if (Math.max(...p.slice(0, 3).map(Math.abs)) > G.HALF - G.RADIUS + 0.05) through++;
    min = Math.min(min, near);
  }
  return { overlapping: +(over / P.length).toFixed(3), inWall: +(through / P.length).toFixed(3), closest: +min.toFixed(2) };
}
/** How fast it turns, in degrees a second: the middle, the top 10%, the top 1% and the most. */
const turning = (r) => { r.sort((a, b) => a - b); return [0.5, 0.9, 0.99, 1].map((q) => Math.round(r[Math.floor(q * (r.length - 1))])); };
export const PLAYERS = {
  autopilot: (g) => ({ steer: () => G.autopilot(g, DT) }),
  free: (g, o) => new FreeAI(g, o),
  loop: (g, o) => new LoopAI(g, { routes: false, pregrow: 2000, spare: 5000, most: 1450, ...o }),
  both: (g, o) => new LoopAI(g, o),
};

/** One whole game. Stops when the snake dies, or when it has gone `patience` units without an egg. */
export function play(player, seed, options = {}, watch) {
  const g = G.newGame(seeded(seed)), t0 = performance.now(), marks = [];
  const { patience = 12000, minutes = 30, ...rest } = options;
  const ai = PLAYERS[player](g, { seed, ...rest });
  const start = g.s; let ate = g.s, why = null, closest = 9;
  const rates = []; let was = g.fwd;
  while (!g.dead) {
    ai.steer(DT);
    rates.push(Math.acos(Math.min(1, G.vec.dot(was, g.fwd))) * (180 / Math.PI) / DT); was = g.fwd; // degrees a second
    if (G.advance(g, DT) === "egg") { ate = g.s; if (g.score % 10 === 0) marks.push([g.score, Math.round((g.s - start) / G.SPEED)]); }
    watch?.(g, ai);
    if (g.s - ate > patience) { why = "gave up"; break; }
    if (performance.now() - t0 > minutes * 60000) { why = "out of time"; break; }
  }
  return { player, seed, eggs: g.score, length: Math.round(g.length), end: g.dead || why, clock: Math.round((g.s - start) / G.SPEED), cpu: Math.round((performance.now() - t0) / 1000), free: ai.free && Math.round(ai.free), pending: Math.round(g.pending), turning: turning(rates), tidy: tidy(g), stats: ai.stats, marks };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [player = "both", games = 4, first = 1, ...more] = process.argv.slice(2);
  const options = Object.fromEntries(more.filter((a) => a.includes("=")).map((a) => a.split("=")).map(([k, v]) => [k, +v]));
  const save = more.find((a) => a.startsWith("save:"))?.slice(5); // keep the whole flight, for film.mjs
  for (let s = +first; s < +first + +games; s++) {
    const rec = [];
    let at = -1;
    console.log(JSON.stringify(play(player, s, options, save && ((g) => {
      if (g.s - at < G.STEP * 0.99) return;
      at = g.s;
      rec.push(...g.pos, ...g.fwd, ...g.up, ...g.egg, g.s, g.length, g.score);
    }))));
    if (save) writeFileSync(`${save}-${s}.f32`, Buffer.from(new Float32Array(rec).buffer));
  }
}
