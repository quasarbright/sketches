// The title screen plays your latest solve just as you did it, also after a reload; a new player, or someone whose
// saved solve no longer works, gets a robot in a portal. node title.check.cjs <url>
const { chromium } = require("playwright");
const url = process.argv[2] || "http://localhost:8765/time-combinator/";
(async () => {
  const b = await chromium.launch(), q = await b.newPage({ viewport: { width: 1440, height: 800 } }); let bad = 0;
  q.on("pageerror", (e) => { bad++; console.log(e.message); });
  const ok = (what, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) bad++; console.log(`${g === w ? "ok  " : "BAD "} ${what}${g === w ? "" : `: got ${g}, wanted ${w}`}`); };
  const open = async () => { await q.goto(url); await q.waitForFunction(() => window.__tc); await q.waitForTimeout(300); };
  const title = () => q.evaluate(() => { const S = __tc.S; return S.scene ? "scene" : [S.levelId, S.mode, !!S.replay, S.game.tapes.flat().map((a) => a[0]).join("")].join(" "); });
  const play = async (id, tape) => { await q.evaluate(([id, tape]) => { const l = __tc.LEVELS.find((l) => l.id === id); __tc.playLevel(l); for (const a of tape || (l.solution ?? l.paradox).flat()) __tc.act(a); }, [id, tape]); };
  const home = async () => { await q.evaluate(() => __tc.showScreen("title")); await q.waitForTimeout(400); };
  await open(); ok("new player", await title(), "scene");
  // a slower way through One Plate than the one that comes with the game
  const mine = await q.evaluate(() => ["wait", ...__tc.LEVELS.find((l) => l.id === "head-start").solution.flat()]);
  await play("head-start", mine); const lettered = mine.map((a) => a[0]).join("");
  await q.waitForTimeout(900); await home(); ok("straight after a solve", await title(), `head-start solved true ${lettered}`);
  await open(); ok("after a reload", await title(), `head-start solved true ${lettered}`);
  await play("roadblock"); const ids = await q.evaluate(() => __tc.LEVELS.filter((l) => l.solution).map((l) => l.id)); let n = 0;
  for (const id of ids) { await play(id); await q.waitForTimeout(150); await open(); const t = await title(); if (t.startsWith(`${id} solved true`)) n++; else console.log("BAD ", id, t); }
  ok("every level's solve plays after a reload", n, ids.length);
  await play("one-plate", "right right wait wait wait wait down down left left up up right right right down right right down down down".split(" "));
  await q.waitForTimeout(1500); await home(); ok("after a paradox: your latest solve", (await title()).split(" ").slice(0, 3).join(" "), `${ids.at(-1)} solved true`);
  await q.waitForTimeout(1200); ok("still going", await q.evaluate(() => __tc.S.mode + !!__tc.S.replay), "solvedtrue");
  await q.evaluate(() => { const o = JSON.parse(localStorage.getItem("tc:last-solve")); o.tapes[0] = ["wait"]; localStorage.setItem("tc:last-solve", JSON.stringify(o)); });
  await open(); ok("a solve that no longer works", await title(), "scene");
  await q.click("#t-play"); await q.waitForTimeout(300); ok("play works from there (all solved: the last one opens on its replay)", await q.evaluate(() => [__tc.S.scene, __tc.S.mode, __tc.S.screen]), [false, "solved", null]);
  await b.close(); console.log(bad ? `${bad} failed` : "OK"); process.exit(bad ? 1 : 0);
})();
