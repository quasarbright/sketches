// While you play the timeline is only a picture: dragging it does nothing. Holding Space keeps waiting, holding undo and
// redo repeats, and a touch wait button repeats too. In a solved replay the timeline can still be dragged. (Mike,
// 2026-12-23) node wait.check.cjs <url>
const { chromium } = require("playwright");
const url = process.argv[2] || "http://localhost:8765/time-combinator/";
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [name, width, height, touch] of [["computer", 1000, 700], ["folded", 386, 534, 1], ["on its side", 871, 553, 1]]) {
    const q = await b.newPage({ viewport: { width, height }, hasTouch: !!touch }); q.on("pageerror", (e) => { bad++; console.log(e.message); });
    const ok = (what, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) bad++; console.log(`${g === w ? "ok  " : "BAD "} ${name}: ${what}${g === w ? "" : `: got ${g}, wanted ${w}`}`); };
    await q.goto(url); await q.waitForFunction(() => window.__tc); await q.waitForTimeout(500);
    await q.evaluate(() => { __tc.playLevel(__tc.LEVELS.find((l) => l.id === "one-plate")); __tc.act("right"); __tc.act("wait"); }); await q.waitForTimeout(400);
    const tape = () => q.evaluate(() => __tc.S.game.tapes.at(-1).map((a) => a[0]).join("")), view = () => q.evaluate(() => __tc.S.viewTurn);
    const at = (t) => q.evaluate((t) => { const g = __tc.timeline(), r = document.getElementById("timeline").getBoundingClientRect(); return [r.left + (g.lab + t / g.last * (g.W - g.lab - g.rightPad)) * r.width / g.W, r.top + r.height * .4]; }, t);
    const drag = async (a, c) => { await q.mouse.move(...await at(a)); await q.mouse.down(); await q.mouse.move(...await at(c), { steps: 5 }); await q.waitForTimeout(400); };
    for (const [a, c] of [[2, 9], [2, 0]]) { await drag(a, c); ok(`dragging from ${a} to ${c} does nothing in play`, [await tape(), await view()], ["rw", null]); await q.mouse.up(); }
    await q.keyboard.down(" "); for (let i = 0; i < 30; i++) { await q.waitForTimeout(33); await q.keyboard.down(" "); } await q.keyboard.up(" ");
    const held = (await tape()).length - 2; ok("holding Space keeps waiting, at a walking pace", held >= 3 && held <= 6, true);
    await q.keyboard.down("z"); for (let i = 0; i < 40; i++) { await q.waitForTimeout(33); await q.keyboard.down("z"); } await q.keyboard.up("z");
    ok("holding Z takes them back one at a time", (await tape()).length < 2 + held - 2, true);
    if (touch) { await q.evaluate(() => __tc.act("restart")); const r = await (await q.$(".tc-wait")).boundingBox(); await q.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await q.mouse.down(); await q.waitForTimeout(1300); await q.mouse.up(); const n = (await tape()).length; ok("holding the wait button keeps waiting", n >= 4, true); }
    await q.evaluate(() => { const l = __tc.LEVELS.find((l) => l.id === "one-plate"); __tc.playLevel(l); for (const a of l.solution.flat()) __tc.act(a); }); await q.waitForTimeout(900);
    await q.click("#card >> text=hide"); await q.waitForTimeout(400);
    await drag(5, 3); ok("dragging a solved replay looks at a turn", await view(), 3); await q.mouse.up(); await q.close();
  }
  await b.close(); console.log(bad ? `${bad} failed` : "OK"); process.exit(bad ? 1 : 0);
})();
