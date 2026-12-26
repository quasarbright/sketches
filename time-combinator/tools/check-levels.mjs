// Checks every level with a solution: the intended solution works when played, you can't do it
// with one fewer trip back in time, and every helper (portal, key, battery, crate) is needed.
//   node time-combinator/tools/check-levels.mjs [level id ...] [--secs S]
import { parseLevel, newGame, press } from "../engine.js";
import { LEVELS as OURS } from "../levels.js";
import { DOUBLES } from "../doubles.js";
import { SHAPES } from "../shapes.js";
import { solve, strippable, without } from "./solve.mjs";
const LEVELS = [...OURS, ...DOUBLES, ...SHAPES]; // the shelved ones too

const args = process.argv.slice(2);
const si = args.indexOf("--secs"), secs = si >= 0 ? Number(args[si + 1]) : 10;
const ids = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--secs");
const show = (r) => (r.found ? `SOLVED in ${r.turns}: ${r.tapes.map((t) => t.join(" ")).join(" || ")}` : r.timedOut ? "TIMED OUT" : "impossible");
let bad = 0;
for (const lv of LEVELS.filter((l) => l.solution && (!ids.length || ids.includes(l.id)))) {
  const L = parseLevel(lv.map), N = lv.solution.length;
  let g = newGame(L), last = null;
  for (const tape of lv.solution) for (const a of tape) { const r = press(L, g, a); g = r.game; if (r.event) last = r.event; }
  const ok = !!g.solved;
  const turns = ok ? g.solved.sim.frames.length - 1 : "-";
  console.log(`\n== ${lv.name} (${N - 1} trip${N === 2 ? "" : "s"} back): intended ${ok ? `solves in ${turns} turns` : `FAILS (${last?.type} ${last?.settle?.reason ?? ""})`}`);
  if (!ok) bad++;
  const fewer = solve(L, { copies: N - 1, secs });
  console.log(`  with ${N - 2} trip(s) back: ${show(fewer)}`);
  if (fewer.found) bad++;
  const best = solve(L, { copies: N, secs });
  console.log(`  shortest: ${show(best)}`);
  for (const o of strippable(L)) {
    const r = solve(without(L, o), { copies: N, secs });
    if (r.found || r.timedOut) { console.log(`  without the ${o.what} at ${o.i % L.w},${Math.floor(o.i / L.w)}: ${show(r)}`); if (r.found) bad++; }
  }
}
console.log(bad ? `\n${bad} problem(s)` : "\nall good");
