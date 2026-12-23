// Dragging the timeline: past now it waits, back again takes the waits back, one undo for the whole drag, and it
// stops when the run ends. node wait.check.cjs <url>
const { chromium } = require("playwright");
const url = process.argv[2] || "http://localhost:8765/time-combinator/";
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [name, width, height, touch] of [["computer", 1000, 700], ["folded", 386, 534, 1], ["on its side", 871, 553, 1]]) {
    const q = await b.newPage({ viewport: { width, height }, hasTouch: !!touch });
    q.on("pageerror", (e) => { bad++; console.log(e.message); });
    const ok = (what, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) bad++; console.log(`${g === w ? "ok  " : "BAD "} ${name}: ${what}${g === w ? "" : `: got ${g}, wanted ${w}`}`); };
    const start = async (id, tape) => {
      await q.goto(url); await q.waitForFunction(() => window.__tc);
      await q.evaluate((id) => __tc.playLevel(__tc.LEVELS.find((l) => l.id === id)), id);
      for (const m of tape) { await q.evaluate((m) => __tc.act(m), m); await q.waitForTimeout(40); }
      await q.waitForTimeout(500);
    };
    const tape = () => q.evaluate(() => __tc.S.game.tapes.at(-1).map((a) => a[0]).join(""));
    const at = (t) => q.evaluate((t) => { const g = __tc.timeline(), r = document.getElementById("timeline").getBoundingClientRect(), row = Math.min(__tc.S.game.live, 9); return [r.left + (g.lab + t / g.last * (g.W - g.lab - g.rightPad)) * r.width / g.W, r.top + 15 + row * 22]; }, t);
    const drag = async (...stops) => { await q.mouse.move(...await at(stops[0])); await q.mouse.down(); for (const t of stops.slice(1)) { await q.mouse.move(...await at(t), { steps: 4 }); await q.waitForTimeout(900); } };

    await start("one-plate", ["right"]);
    await drag(1, 6); ok("drag from 1 to 6 waits 5", await tape(), "rwwwww");
    await q.mouse.move(...await at(3)); await q.waitForTimeout(600); ok("back to 3 takes 3 back", await tape(), "rww");
    await q.mouse.move(...await at(0)); await q.waitForTimeout(600); ok("back past the start keeps what you played", [await tape(), await q.evaluate(() => __tc.S.viewTurn)], ["r", 0]);
    const [now, row] = await at(1); await q.mouse.move(now + 12, row); await q.waitForTimeout(400); ok("coming back a little too far doesn't wait", [await tape(), await q.evaluate(() => __tc.S.viewTurn)], ["r", null]);
    await q.mouse.move(...await at(5)); await q.waitForTimeout(900); await q.mouse.up(); await q.waitForTimeout(100); ok("ahead again", await tape(), "rwwww");
    await q.keyboard.press("z"); await q.waitForTimeout(300); ok("one undo for the drag", await tape(), "r");
    await q.keyboard.press("Control+Shift+z"); await q.waitForTimeout(300); ok("redo brings it all back", await tape(), "rwwww");
    await q.keyboard.press("ArrowRight"); await q.waitForTimeout(300); await q.keyboard.press("z"); await q.waitForTimeout(300); ok("a press after it undoes alone", await tape(), "rwwww");
    await drag(5, 5); await q.mouse.up(); await q.waitForTimeout(200); ok("a click on the handle does nothing", [await tape(), await q.evaluate(() => __tc.S.viewTurn)], ["rwwww", null]);
    const [x1, y] = await at(99); const right = await q.evaluate(() => document.getElementById("timeline").getBoundingClientRect().right - 1);
    await drag(5, 6); await q.mouse.move(Math.min(x1, right), y); await q.waitForTimeout(3500); const n = (await tape()).length; await q.mouse.up(); await q.waitForTimeout(500);
    ok("held at the far end it goes on waiting, and stops when you let go", [n > 12, (await tape()).length - n < 2], [true, true]);

    // standing in a doorway as the door is about to shut on you
    await start("head-start", Array(4).fill("right"));
    await drag(4, 8); ok("a drag that gets you crushed stops there", await q.evaluate(() => [__tc.S.mode, __tc.S.settle?.reason, !document.getElementById("card").hidden]), ["fail", "crushed", true]);
    await q.mouse.up(); await q.keyboard.press("z"); await q.waitForTimeout(400); ok("undo gets you out of it", await q.evaluate(() => __tc.S.mode), "play");
    await q.close();
  }
  await b.close(); console.log(bad ? `${bad} failed` : "OK"); process.exit(bad ? 1 : 0);
})();
