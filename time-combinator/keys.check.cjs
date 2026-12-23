// Keys are out of the game, but a level someone shared or saved with keys in it still opens, plays and solves, and can be
// edited; the editor just has no key or lock to add. node keys.check.cjs <url>
const { chromium } = require("playwright");
(async () => {
  const { KEY_LEVELS } = await import("./key-levels.test-data.mjs"), url = process.argv[2] || "http://localhost:8765/time-combinator/";
  const b = await chromium.launch(); let bad = 0; const say = (name, ok, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "BAD ", name, more); };
  for (const lv of KEY_LEVELS) {
    const p = await b.newPage({ viewport: { width: 1100, height: 760 } }), errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(url + "#map=" + encodeURIComponent(lv.map.trim().replace(/\n/g, "/"))); await p.waitForFunction(() => window.__tc?.S.L); await p.waitForTimeout(400);
    const r = await p.evaluate(async (tapes) => { const S = __tc.S, keys = S.L.keys.reduce((a, n) => a + n, 0); if (S.editing) document.getElementById("play-it").click(); for (const a of tapes.flat()) { __tc.act(a); await new Promise((r) => setTimeout(r, 60)); } return { id: S.levelId, keys, mode: S.mode }; }, lv.solution);
    say(`${lv.name}, from an old link`, r.id === "custom" && r.keys === 1 && r.mode === "solved" && !errs.length, JSON.stringify(r) + errs.join());
    if (lv.id === "jinn") {
      await p.click("#edit-level"); await p.waitForTimeout(200); const tools = await p.evaluate(() => [...document.querySelectorAll("#tools .tool")].map((t) => t.dataset.tool));
      say("no key or lock among the editor's tools", tools.includes("socket") && !tools.some((t) => /^(key|lock[BC]?)$/.test(t)), tools.length);
      const at = await p.evaluate(() => { const L = __tc.S.L, i = L.tiles.indexOf("lock"), r = document.getElementById("board").getBoundingClientRect(), s = r.width / L.w; return [r.left + (i % L.w + .5) * s, r.top + (Math.floor(i / L.w) + .5) * s]; });
      await p.keyboard.down("Alt"); await p.mouse.click(...at); await p.keyboard.up("Alt"); say("picking a lock off the board changes nothing", await p.evaluate(() => __tc.S.tool) === "move" && !errs.length, errs.join());
    }
    await p.close();
  }
  const p = await b.newPage(); await p.goto(url); await p.waitForFunction(() => window.__tc); await p.click("#t-levels"); await p.waitForTimeout(300); const names = await p.locator(".tc-lv-name").allTextContents();
  say("no key versions in the level list", names.length === 35 && !names.some((n) => n.includes("∞")), names.length);
  console.log(bad ? `FAIL: ${bad}` : "OK"); await b.close(); process.exit(bad ? 1 : 0);
})();
