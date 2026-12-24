// The first level with two rooms opens as one room that becomes two (split.js): it plays there and nowhere else, ends by
// itself with nothing left over the board, and a press ends it and counts. They're shelved, so the address needs ?doubles. node split.check.cjs <url>?doubles
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 640 } }); let bad = 0;
  const ok = (what, yes) => { if (!yes) { bad++; console.log("BAD ", what); } }; p.on("pageerror", (e) => ok(e.stack, false));
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/?doubles"); await p.waitForFunction(() => window.__tc);
  const open = (id) => p.evaluate((id) => __tc.playLevel(__tc.LEVELS.find((l) => l.id === id)), id), now = () => p.evaluate(() => ({ over: !document.getElementById("split").hidden, board: document.getElementById("board").style.visibility !== "hidden", n: __tc.S.game.tapes[0].length }));
  await open("double-vision"); await p.waitForTimeout(500); let s = await now(); ok("it plays", s.over && !s.board);
  await p.waitForTimeout(3200); s = await now(); ok("it ends by itself", !s.over && s.board);
  await p.keyboard.press("r"); await p.waitForTimeout(150); ok("not on restart", !(await now()).over);
  await open("double-vision"); await p.waitForTimeout(400); await p.keyboard.press("ArrowUp"); await p.waitForTimeout(100); s = await now(); ok("a press ends it and counts", !s.over && s.board && s.n === 1);
  await open("double-vision"); await p.waitForTimeout(300); await p.evaluate(() => __tc.showScreen("levels")); await p.waitForTimeout(200); s = await now(); ok("leaving ends it", !s.over && s.board);
  await open("next-door"); await p.waitForTimeout(200); ok("only on the first", !(await now()).over);
  // without ?doubles the levels aren't there, and someone who had been playing them gets a game that works
  await p.evaluate(() => {
    const L = __tc.LEVELS, lv = L.find((l) => l.id === "double-vision"), { map, name, solution: tapes } = lv, put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    put("tc:last-solve", { id: lv.id, name, map: map.trim(), tapes }); put("tc:best", { [lv.id]: { tapes } }); put("tc:edits", { "next-door": map.trim() }); put("tc:edit-base", { "next-door": "x" }); sessionStorage.setItem("tc:editing", "next-door");
    put("tc:solved", L.map((l) => l.id).filter((id) => id !== "all-hands-locker"));
  });
  const home = new URL("./", p.url()).href, url = home + "?doubles"; await p.goto(home); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(500);
  const v = await p.evaluate(() => { const S = __tc.S, title = [S.screen, !!S.scene]; __tc.showScreen("levels"); const shown = document.getElementById("levels-screen").textContent, n = __tc.LEVELS.length; document.getElementById("t-play").click(); return { title, shown, n, next: S.levelId, last: __tc.LEVELS.at(-1).id }; });
  ok(`title screen without them: ${v.title}`, v.title.join() === "title,true"); ok("not in the level list", !/Doubles|Double Vision|Next Door/.test(v.shown)); ok("the count leaves them out", v.shown.includes(`${v.n - 1} / ${v.n}`)); ok(`play goes to the one that's left: ${v.next}`, v.next === "all-hands-locker" && v.last === v.next);
  await p.evaluate(() => { for (const a of __tc.LEVELS.at(-1).solution.flat()) __tc.act(a); }); await p.waitForTimeout(1500); await p.keyboard.press("Space"); await p.waitForTimeout(300);
  ok("solving the last one leads to the level list", await p.evaluate(() => __tc.S.screen) === "levels");
  await p.goto(url); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(300); ok("with ?doubles they're back, solves and all", await p.evaluate(() => __tc.S.solved.has("crossed-wires") && __tc.LEVELS.at(-1).id === "crossed-wires"));
  console.log(bad ? `FAIL: ${bad}` : "OK: one room becomes two"); await b.close(); process.exit(bad ? 1 : 0);
})();
