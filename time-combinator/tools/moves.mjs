// Reads what the copy button in the header gives (the level and every press so far) and plays it again:
//   node time-combinator/tools/moves.mjs pasted.txt          or paste it on stdin, or give the link alone in quotes
//   --frames   draw the board after every press; --turn N just that press; without either, how it started and ended
// Text whose code blocks were lost in a chat still works as long as the link at the end is there.
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { parseLevel, newGame, press, liveSim, levelToText } from "../engine.js";
import { LEVELS as OURS } from "../levels.js";
import { DOUBLES } from "../doubles.js";
import { SHAPES } from "../shapes.js";
const LEVELS = [...OURS, ...DOUBLES, ...SHAPES]; // the shelved ones too

const PRESS = { U: "up", D: "down", L: "left", R: "right", W: "wait" };
export function readMoves(text) {
  const link = text.match(/#z=([\w-]+)&moves=([UDLRW-]*)/);
  if (link) return { map: inflateRawSync(Buffer.from(link[1], "base64url")).toString(), tapes: link[2].split("-").map((t) => [...t].map((l) => PRESS[l])) };
  const map = text.match(/```\n([\s\S]*?)\n```/)?.[1], tapes = [...text.matchAll(/^\d+: ?([UDLRW]*)$/gm)].map((m) => [...m[1]].map((l) => PRESS[l]));
  if (!map || !tapes.length) throw new Error("no level and moves in this text");
  return { map, tapes };
}
// every press: { game, event, sim, k }, one after the other, up to the first that ends it
export function playAgain({ map, tapes }) {
  const L = parseLevel(map), steps = []; let game = newGame(L);
  for (const [n, tape] of tapes.entries()) for (const a of tape) {
    if (game.live !== n) throw new Error(`the moves go on after the game stopped at stretch ${game.live + 1}`);
    const r = press(L, game, a), s = r.event?.settle, bad = r.event && (r.event.type === "dead" || !s.ok);
    steps.push({ a, stretch: n + 1, event: r.event, game: r.game, sim: r.event?.sim ?? (bad ? s.sim : liveSim(L, r.game)) }); game = r.game;
    if (bad) return { L, steps, end: r.event.type === "dead" ? (r.event.sim.copies[game.live]?.boom ? "exploded" : "crushed") : `paradox (${s.reason})` };
    if (game.solved) return { L, steps, end: `solved, ${game.solved.sim.frames.length - 1}-turn loop` };
  }
  return { L, steps, end: "still playing" };
}
// the board as text: the map with the robots on it as 1, 2, 3 and crates, batteries and open doors where they are now
function draw(L, f) {
  const base = levelToText(L).split("\n").slice(0, L.h).map((r) => [...r.padEnd(L.w, "#")]);
  L.tiles.forEach((t, i) => { const y = Math.floor(i / L.w), x = i % L.w; if ("cCb".includes(base[y][x])) base[y][x] = t === "plate" ? "p" : "."; if (t === "door" && f.open?.[Math.max(0, L.color[i])]) base[y][x] = "_"; if (f.batts?.[i]) base[y][x] = "b"; if (base[y][x] === "S") base[y][x] = "."; });
  for (const i of f.crates) base[Math.floor(i / L.w)][i % L.w] = "c";
  const held = []; for (const c of f.copies) if (c.here) { base[Math.floor(c.pos / L.w)][c.pos % L.w] = String(c.k + 1); if (c.batts) held.push(`${c.k + 1} holds a battery`); }
  f.power?.forEach((p, i) => { if (p > 0 && L.tiles[i] === "socket") held.push(`socket ${i % L.w},${Math.floor(i / L.w)} is powered`); });
  return base.map((r) => r.join("")).join("\n") + (held.length ? `\n(${held.join(", ")})` : "");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), ti = args.indexOf("--turn"), turn = ti >= 0 ? Number(args[ti + 1]) : null, src = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--turn");
  const got = readMoves(!src ? readFileSync(0, "utf8") : /#z=/.test(src) ? src : readFileSync(src, "utf8")), { L, steps, end } = playAgain(got);
  const same = LEVELS.find((l) => levelToText(parseLevel(l.map)) === levelToText(L));
  console.log(`${same ? `${same.name} (id: ${same.id}), as it is in the game now` : "not one of the game's levels as they are now (edited, homemade, or changed since)"}\n${got.map}\n`);
  got.tapes.forEach((t, i) => console.log(`${i + 1}: ${t.join(" ") || "(nothing yet)"}`));
  steps.forEach((s, n) => {
    if (s.event) console.log(`press ${n + 1} (${s.a}, stretch ${s.stretch}): ${s.event.type === "loop" ? "into a portal" : s.event.type}${s.event.settle && !s.event.settle.ok ? `, paradox: ${s.event.settle.reason}` : ""}`);
    if (args.includes("--frames") || turn === n + 1 || (turn == null && n === steps.length - 1)) console.log(`after press ${n + 1} (${s.a}):\n${draw(L, s.sim.frames.at(-1))}\n`);
  });
  console.log(`end: ${end}`);
}
