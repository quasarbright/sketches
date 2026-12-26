// Checks that no level comes before one that teaches something it needs. The graph itself is in ../concepts.mjs
//   node time-combinator/tools/check-concepts.mjs [--graph]
import { LEVELS as OURS } from "../levels.js";
import { DOUBLES } from "../doubles.js";
import { SHAPES } from "../shapes.js";
import { problems, graph, OPEN } from "../concepts.mjs";
const LEVELS = [...OURS, ...DOUBLES, ...SHAPES]; // the shelved ones too

if (process.argv.includes("--graph")) {
  const g = graph(LEVELS), name = Object.fromEntries(g.map((l) => [l.id, l.name]));
  let ch = 0, n = 0, last = null;
  for (const l of g) {
    if (l.chapter !== last) { last = l.chapter; ch++; n = 0; console.log(`\n${l.chapter}`); }
    console.log(`  ${ch}-${++n} ${l.name}${l.teaches.length ? `  teaches: ${l.teaches.join(", ")}` : ""}`);
    for (const [id, why] of Object.entries(l.needs)) console.log(`        needs ${name[id]}: ${why.join(", ")}`);
  }
  console.log();
}
const bad = problems(LEVELS);
for (const [id, c] of OPEN) console.log(`waiting on Mike: "${id}" needs "${c}" before it's taught`);
for (const b of bad) console.log(`✗ ${b}`);
console.log(bad.length ? `${bad.length} problem${bad.length > 1 ? "s" : ""}` : `✓ all ${LEVELS.length} levels come after what they need`);
process.exit(bad.length ? 1 : 0);
