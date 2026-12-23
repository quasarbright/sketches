// The first level with two rooms opens as one room that becomes two (split.js): it plays there and nowhere else, ends by
// itself with nothing left over the board, and a press ends it and counts. node split.check.cjs <url>
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 640 } }); let bad = 0;
  const ok = (what, yes) => { if (!yes) { bad++; console.log("BAD ", what); } }; p.on("pageerror", (e) => ok(e.stack, false));
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await p.waitForFunction(() => window.__tc);
  const open = (id) => p.evaluate((id) => __tc.playLevel(__tc.LEVELS.find((l) => l.id === id)), id), now = () => p.evaluate(() => ({ over: !document.getElementById("split").hidden, board: document.getElementById("board").style.visibility !== "hidden", n: __tc.S.game.tapes[0].length }));
  await open("double-vision"); await p.waitForTimeout(500); let s = await now(); ok("it plays", s.over && !s.board);
  await p.waitForTimeout(3200); s = await now(); ok("it ends by itself", !s.over && s.board);
  await p.keyboard.press("r"); await p.waitForTimeout(150); ok("not on restart", !(await now()).over);
  await open("double-vision"); await p.waitForTimeout(400); await p.keyboard.press("ArrowUp"); await p.waitForTimeout(100); s = await now(); ok("a press ends it and counts", !s.over && s.board && s.n === 1);
  await open("double-vision"); await p.waitForTimeout(300); await p.evaluate(() => __tc.showScreen("levels")); await p.waitForTimeout(200); s = await now(); ok("leaving ends it", !s.over && s.board);
  await open("next-door"); await p.waitForTimeout(200); ok("only on the first", !(await now()).over);
  console.log(bad ? `FAIL: ${bad}` : "OK: one room becomes two"); await b.close(); process.exit(bad ? 1 : 0);
})();
