// The timeline's scale and the undo, redo and restart buttons (Mike, 2026-12-23): moves don't shift the timeline, it
// grows rarely and in one go, never shrinks in a level, and "drag to wait" stands still at its right end; Z, Ctrl Z and
// Cmd Z undo, the same with Shift redoes, and a button with nothing to do stays put, dimmed. node bar.check.cjs <url>
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [name, width, height, touch] of [["computer", 1200, 800], ["narrow window", 620, 700], ["folded", 386, 534, 1], ["phone", 375, 640, 1], ["unfolded", 669, 755, 1], ["on its side", 871, 553, 1]]) {
    const q = await b.newPage({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch }); q.on("pageerror", (e) => { bad++; console.log(e.message); });
    const ok = (what, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) bad++; console.log(`${g === w ? "ok  " : "BAD "} ${name}: ${what}${g === w ? "" : `: got ${g}, wanted ${w}`}`); };
    await q.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await q.waitForFunction(() => window.__tc); await q.waitForTimeout(500);
    const res = await q.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)), c = document.getElementById("timeline").getContext("2d"), text = c.fillText.bind(c); let said = null; const at = new Set();
      c.fillText = (t, x, y) => { if (/wait/.test(t)) { said = t; at.add(Math.round(x + c.measureText(t).width)); } return text(t, x, y); };
      const out = {};
      for (const [id, n] of [["head-start", 14], ["two-plates", 30], ["all-hands", 34]]) {
        const lv = __tc.LEVELS.find((l) => l.id === id); __tc.playLevel(lv); await wait(80); at.clear();
        const first = __tc.timeline().last, sizes = new Set(); let near = 99;
        const see = () => { const g = __tc.timeline(), t = __tc.S.game.tapes.at(-1).length; near = Math.min(near, g.last - t); if (g.last % 1 === 0) sizes.add(g.last); };
        const free = id === "head-start" ? "left" : "up";
        for (let i = 0; i < n; i++) { __tc.act(i % 2 ? "wait" : free); await wait(45); see(); }
        await wait(700); see(); const top = __tc.timeline().last; for (let i = 0; i < n; i++) __tc.act("undo"); await wait(400); const undone = __tc.timeline().last; __tc.act("restart"); await wait(400);
        out[id] = { first, sizes: sizes.size, kept: undone === top && __tc.timeline().last === top, near: near > 1, ends: [...at].length };
      }
      return { out, said };
    });
    ok("room for 20 turns or more at the start", Object.values(res.out).every((r) => r.first >= 20), true);
    ok("grows at most twice in a long run", Object.values(res.out).every((r) => r.sizes <= 3), true);
    ok("never shrinks on undo or restart", Object.values(res.out).every((r) => r.kept), true);
    ok("always room ahead", Object.values(res.out).every((r) => r.near), true);
    ok('"drag to wait" ends in one place', Object.values(res.out).map((r) => r.ends), [1, 1, 1]);
    // the buttons
    const state = () => q.evaluate(() => ["undo", "redo", "restart"].map((a) => { const e = document.querySelector(`#bar [data-act=${a}]`), r = e.getBoundingClientRect(); return [a, e.disabled, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }));
    await q.evaluate(() => { __tc.playLevel(__tc.LEVELS.find((l) => l.id === "one-plate")); }); await q.waitForTimeout(200);
    const s0 = await state(); ok("nothing to undo or redo at the start", s0.map((s) => s[1]), [true, true, false]);
    ok("the three buttons fit", s0.every((s) => s[2] >= 0 && s[2] + s[4] <= width && s[3] + s[5] <= height), true);
    ok("and are the same height", new Set(s0.map((s) => s[5])).size, 1);
    const tape = () => q.evaluate(() => __tc.S.game.tapes.at(-1).length);
    for (const mod of ["", "Control+", "Meta+"]) {
      await q.keyboard.press("ArrowRight"); await q.keyboard.press("ArrowRight"); await q.waitForTimeout(60); const n = await tape();
      await q.keyboard.press(mod + "z"); const u = await tape(); await q.waitForTimeout(60); const s1 = await state();
      await q.keyboard.press(mod + "Shift+Z"); const r = await tape(); ok(`${mod}Z undoes and ${mod}Shift+Z redoes`, [u - n, r - n], [-1, 0]);
      ok("with redo lit in between, and nothing moved", [s1[1][1], s1.map((s) => s.slice(2).join())], [false, s0.map((s) => s.slice(2).join())]);
    }
    await q.close();
  }
  console.log(bad ? `FAIL: ${bad}` : "OK"); await b.close(); process.exit(bad ? 1 : 0);
})();
