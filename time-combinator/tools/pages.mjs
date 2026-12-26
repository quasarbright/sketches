// The page behind each level's and screen's address (see ../pages.js).
//   node time-combinator/tools/pages.mjs           writes the ones that are missing or out of date
//   node time-combinator/tools/pages.mjs --check   only says what's wrong
// A page points at its level by id. So when a level gets a new name, its old page stays and still leads to it, and an old
// name that another level takes goes to that one. Don't delete the old folders.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LEVELS } from "../levels.js";
import { DOUBLES } from "../doubles.js";
import { SHAPES } from "../shapes.js";
import { SCREENS, KEPT, slugOf } from "../pages.js";

const HOME = new URL("../", import.meta.url), MARK = "<!-- written by tools/pages.mjs -->";
const fileOf = (slug) => new URL(`${slug}/index.html`, HOME);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const page = (go, name) => `<!doctype html>
${MARK}
<html lang="en">
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(name)} · Time Combinator</title>
<link rel="icon" href="../favicon.svg" type="image/svg+xml" />
<style>html { background: #0f141d; color: #e8ecf4; } a { color: inherit; }</style>
<script>location.replace("../?go=${go}" + location.search.replace("?", "&") + location.hash);</script>
<noscript><a href="../">Time Combinator</a></noscript>
</html>
`;

// what's wrong, as lines to print; `write` puts right what it can
export function pageProblems({ write = false, levels = [...LEVELS, ...DOUBLES, ...SHAPES] } = {}) {
  const bad = [], taken = new Map([...Object.keys(SCREENS), ...KEPT].map((s) => [s, "a screen"]));
  const want = Object.entries(SCREENS).map(([s, name]) => [s, s, name]);
  for (const lv of levels) {
    const slug = slugOf(lv);
    if (!slug) bad.push(`"${lv.name}" (${lv.id}) has no letters or digits to make an address from`);
    else if (taken.has(slug)) bad.push(`"${lv.name}" (${lv.id}) can't be at /${slug}: that's ${taken.get(slug)}. Give it another name`);
    else if (SCREENS[lv.id]) bad.push(`the id "${lv.id}" is a screen's name. Give the level another id`);
    else { taken.set(slug, `the level ${lv.id}`); want.push([slug, lv.id, lv.name]); }
  }
  for (const [slug, go, name] of want) {
    const file = fileOf(slug), now = existsSync(file) ? readFileSync(file, "utf8") : null, text = page(go, name);
    if (now === text) continue;
    if (now == null ? existsSync(new URL(`${slug}/`, HOME)) : !now.includes(MARK)) bad.push(`"${name}" can't be at /${slug}: there's something else in that folder`);
    else if (!write) bad.push(`/${slug} has no page, or an old one: run node time-combinator/tools/pages.mjs`);
    else { mkdirSync(new URL(`${slug}/`, HOME), { recursive: true }); writeFileSync(file, text); console.log(`wrote ${slug}/`); }
  }
  return bad;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bad = pageProblems({ write: !process.argv.includes("--check") });
  for (const b of bad) console.log(`✗ ${b}`);
  console.log(bad.length ? `${bad.length} problem${bad.length > 1 ? "s" : ""}` : "✓ every level and screen has its page");
  process.exit(bad.length ? 1 : 0);
}
