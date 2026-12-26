// How a level ends (Mike, 2026-12-23): no popups. Big letters over the level say it, then go. Solved
// stays as a green word under the level's name; why a run failed is on a sign on the level, clear of every button. Space goes on once you've won, but never by holding it or hammering it. A beaten
// level opens on your shortest solve, with undo and restart.   node end.check.cjs <url> [folder for screenshots]
const { chromium } = require("playwright");
const url = process.argv[2] || "http://localhost:8765/time-combinator/", dir = process.argv[3];
const PARADOX = "right right wait wait wait wait down down left left up up right right right down right right down down down".split(" "), CRUSH = "right right right right right right right right down down up up right right wait wait wait wait".split(" ");
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const ok = (what, got, want = true) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) { bad++; console.log(`BAD ${what}: got ${g}, wanted ${w}`); } else console.log("ok  " + what); };
  for (const look of ["dark", "bright"]) for (const [name, width, height, touch] of [["computer", 1280, 800], ["folded", 386, 534, 1], ["phone", 375, 640, 1], ["unfolded", 669, 755, 1], ["on its side", 871, 553, 1]]) {
    const cx = await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: dir ? 2 : 1 }), q = await cx.newPage();
    q.on("pageerror", (e) => { bad++; console.log("page error:", e.message); });
    await q.addInitScript((l) => localStorage.setItem("tc:look", l), look);
    await q.goto(url); await q.waitForFunction(() => window.__tc);
    for (const [kind, id, tape] of [["Solved", "one-plate"], ["Paradox", "one-plate", PARADOX], ["Crushed", "closing-time", CRUSH], ["Died of old age", "one-plate", Array(100).fill("wait")]]) {
      await q.evaluate(([id, tape]) => { const l = __tc.LEVELS.find((l) => l.id === id); __tc.playLevel(l); for (const a of tape || l.solution.flat()) __tc.act(a); }, [id, tape]);
      await q.waitForTimeout(kind === "Died of old age" ? 950 : 300); // the blast is seen first
      ok(`${look} ${name}: big letters`, await q.evaluate(() => { const w = document.querySelector(".tc-word"), r = w.getBoundingClientRect(); return [w.hidden, w.textContent.replace("\n", " "), r.left >= 0 && r.right <= innerWidth, getComputedStyle(w).pointerEvents]; }), [false, kind, true, "none"]);
      await q.waitForTimeout(2000); ok("which are gone", await q.evaluate(() => document.querySelector(".tc-word").hidden));
      const s = await q.evaluate(() => { const solved = __tc.S.mode === "solved", h = solved ? document.getElementById("hint") : document.querySelector(".tc-says"), r = document.createRange(); r.selectNodeContents(h); const w = h.querySelector(".tc-end, b"); const R = h.getBoundingClientRect(), hits = [...document.querySelectorAll("#stage .btn")].filter((b) => { const q = b.getBoundingClientRect(); return q.width && (__tc.S.mode === "play" || !b.closest(".tc-pad, .tc-keys")) /* (a dead one may be covered) */ && getComputedStyle(b).visibility !== "hidden" && Math.min(q.right, R.right) - Math.max(q.left, R.left) > 1 && Math.min(q.bottom, R.bottom) - Math.max(q.top, R.top) > 1; }).length, off = R.left < 0 || R.right > innerWidth || R.top < 0 || R.bottom > innerHeight;
        return { hits, off, solved, text: h.textContent, word: w?.textContent.replace(":", ""), lines: new Set([...r.getClientRects()].map((q) => Math.round(q.bottom / 8))).size, over: h.scrollWidth > h.clientWidth, color: w && getComputedStyle(w).color, next: getComputedStyle(document.querySelector(".tc-next")).display !== "none", replay: !!__tc.S.replay }; });
      ok(`${look} ${name}: ${s.text}`, [s.word, (s.lines <= 2 || !s.solved) && !s.over && !s.off && !s.hits, s.next, s.replay], [kind, true, kind === "Solved", kind === "Solved" || kind === "Paradox"]);
      if (dir) await q.screenshot({ path: `${dir}/${look}-${name}-${kind}.png` });
    }
    await cx.close();
  }
  const cx = await b.newContext({ viewport: { width: 1280, height: 800 } }), q = await cx.newPage(); q.on("pageerror", (e) => { bad++; console.log("page error:", e.message); });
  await q.goto(url); await q.waitForFunction(() => window.__tc);
  const st = () => q.evaluate(() => ({ id: __tc.S.levelId, mode: __tc.S.mode, n: __tc.S.game.tapes.flat().length, replay: !!__tc.S.replay }));
  const solve = (id, extra = 0) => q.evaluate(([id, extra]) => { const l = __tc.LEVELS.find((l) => l.id === id); __tc.playLevel(l); for (let i = 0; i < extra; i++) __tc.act("wait"); for (const a of l.solution.flat()) __tc.act(a); }, [id, extra]);
  await solve("paperweight", 3); const slow = await q.evaluate(() => document.getElementById("hint").textContent);
  for (let i = 0; i < 25; i++) { await q.keyboard.press(" "); await q.waitForTimeout(60); }
  ok("hammering Space doesn't skip the win", (await st()).id, "paperweight");
  await q.keyboard.down(" "); for (let i = 0; i < 40; i++) { await q.waitForTimeout(33); await q.keyboard.down(" "); } await q.keyboard.up(" ");
  ok("nor does holding it", (await st()).id, "paperweight");
  await q.waitForTimeout(600); await q.keyboard.down(" "); for (let i = 0; i < 30; i++) { await q.waitForTimeout(33); await q.keyboard.down(" "); } await q.keyboard.up(" ");
  const on = await st(); ok("a new press goes on, once, and holding it doesn't wait there", [on.id !== "paperweight", on.mode, on.n], [true, "play", 0]);
  await solve("paperweight"); const fast = await q.evaluate(() => document.getElementById("hint").textContent); console.log("    ", slow, "|", fast);
  ok("a shorter solve is your best yet", /your new best/.test(fast));
  await solve("paperweight", 2); ok("a longer one says your best", /your best is/.test(await q.evaluate(() => document.getElementById("hint").textContent)));
  const best = await q.evaluate(() => __tc.bestOf().n); ok("which is the shorter one", fast.includes(`${best} turns`));
  await q.reload(); await q.waitForFunction(() => window.__tc); await q.evaluate(() => __tc.showScreen("levels")); await q.waitForTimeout(300);
  ok("the level list says how long it was", await q.locator('.tc-lv:has-text("Paperweight") .tc-lv-best').textContent(), `${best} turns`);
  if (dir) await q.screenshot({ path: `${dir}/levels.png` });
  await q.click('.tc-lv:has-text("Paperweight")'); await q.waitForTimeout(500);
  let s = await st(); ok("a beaten level opens on its replay", [s.mode, s.replay], ["solved", true]); const n = s.n;
  await q.keyboard.press("z"); s = await st(); ok("undo works from there", [s.mode, s.n], ["play", n - 1]);
  await q.keyboard.press("Shift+Z"); s = await st(); ok("and redo wins again", [s.mode, s.n], ["solved", n]);
  await q.click("[data-act=restart]"); s = await st(); ok("restart plays it again", [s.mode, s.n, await q.evaluate(() => document.getElementById("hint").textContent)], ["play", 0, `Your best is ${best} turns`]);
  await q.keyboard.press("z"); s = await st(); ok("undoing the restart goes back to the replay", [s.mode, s.replay], ["solved", true]);
  await q.click("#edit-level"); ok("the editor says how long yours is", await q.locator("#v-best").textContent(), `${best} turns`);
  await q.evaluate(() => { localStorage.setItem("tc:best", JSON.stringify({ paperweight: { tapes: [["up", "up"]] } })); }); await q.reload(); await q.waitForFunction(() => window.__tc);
  await q.evaluate(() => { __tc.S.solved.add("paperweight"); __tc.openLevel(__tc.LEVELS.find((l) => l.id === "paperweight")); }); ok("a solve that no longer works is ignored", (await st()).mode, "play");
  await b.close(); console.log(bad ? `${bad} failed` : "OK"); process.exit(bad ? 1 : 0);
})();
