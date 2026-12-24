// What a new player is told, on the level itself, once each, when it matters (Mike, 2026-12-23): the goal, that you can wait,
// what the portal did (everything stops for that one), and what a paradox is. Someone who knows is never stopped.
// node teach.check.cjs <url>
const { chromium } = require("playwright");
const url = process.argv[2] || "http://localhost:8765/time-combinator/", KEY = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", wait: " " };
const PARADOX = "right right wait wait wait wait down down left left up up right right right down right right down down down".split(" ");
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const ok = (what, got, want = true) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) { bad++; console.log(`BAD ${what}: got ${g}, wanted ${w}`); } else console.log("ok  " + what); };
  await Promise.all([["computer", 1280, 800], ["folded", 386, 534, 1], ["unfolded", 669, 755, 1], ["on its side", 871, 553, 1]].map(async ([name, width, height, touch]) => {
    const cx = await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch }), q = await cx.newPage(); q.on("pageerror", (e) => { bad++; console.log("page error:", e.message); });
    await q.goto(url); await q.waitForFunction(() => window.__tc);
    const say = () => q.evaluate(() => { const s = document.querySelector(".tc-says"); return s.hidden ? "" : s.textContent; }), n = () => q.evaluate(() => __tc.S.game.tapes.flat().length), is = async (what, got, want) => ok(`${name}: ${what}`, got, want);
    const open = (id) => q.evaluate((id) => __tc.openLevel(__tc.LEVELS.find((l) => l.id === id)), id), play = async (tape) => { for (const a of tape) { await q.keyboard.press(KEY[a]); await q.waitForTimeout(60); } };
    // no sign over a robot, the exit, a portal, a plate or a button
    const clear = () => q.evaluate(() => { const S = __tc.S, L = S.L, r = document.getElementById("board").getBoundingClientRect(), s = r.width / L.w, B = document.querySelector(".tc-says").getBoundingClientRect(), hit = (x0, y0, x1, y1) => Math.min(x1, B.right) - Math.max(x0, B.left) > 2 && Math.min(y1, B.bottom) - Math.max(y0, B.top) > 2;
      const at = (i) => { const x = r.left + i % L.w * s, y = r.top + Math.floor(i / L.w) * s; return hit(x, y, x + s, y + s); };
      return [L.tiles.flatMap((t, i) => (["goal", "portal", "plate", "door"].includes(t) && at(i) ? [t] : [])), __tc.frame().copies.filter((c) => c.here && at(c.pos)).map((c) => "robot " + c.k), [...document.querySelectorAll("#stage .btn")].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (__tc.S.mode === "play" || !e.closest(".tc-pad, .tc-keys")) /* (a dead one may be covered) */ && getComputedStyle(e).visibility !== "hidden" && hit(q.left, q.top, q.right, q.bottom); }).length, B.left >= 0 && B.right <= innerWidth]; });
    const CLEAR = [[], [], 0, true];
    await open("head-start"); await q.waitForTimeout(200); await is("the first level says the goal", await say(), "Get to the exit"); await is("clear of everything", await clear(), CLEAR);
    await open("closing-time"); await play([...Array(8).fill("right"), "down", "down"]); await play(["up", "up"]);
    await q.waitForTimeout(750); await is("the first trip back explains itself", /^You went back to t=0\./.test(await say())); await is("clear of everything", await clear(), CLEAR);
    await is("and nothing you hammered got through", await n(), 10);
    await q.keyboard.press("ArrowUp"); await is("moving does nothing meanwhile", await n(), 10); await q.waitForTimeout(600);
    if (touch) await q.touchscreen.tap(width / 2, height - 60); else await q.keyboard.press(" "); await q.waitForTimeout(120);
    await is("going on isn't a wait too", [await say(), await n()], ["", 10]); await play(["up"]); await is("then you move", await n(), 11);
    await open("closing-time"); await play([...Array(8).fill("right"), "down", "down"]); await q.waitForTimeout(800); await is("it never stops you again", [await say(), await q.evaluate(() => !!__tc.S.freeze)], ["", false]);
    await open("one-plate"); await q.waitForTimeout(150); await is("One Plate says you can wait", /wait/.test(await say())); await is("clear of everything", await clear(), CLEAR);
    await play(["right", "right", "wait", "wait"]); await is("still, after two waits", /wait/.test(await say())); await play(["wait"]); await q.waitForTimeout(60); await is("not after three", await say(), "");
    await open("threshold"); const R = (a, n) => Array(n).fill(a);
    await play(["right", "down", ...R("wait", 4), "up", ...R("left", 6), "down"]); await q.waitForTimeout(600); await play(["up", ...R("right", 5)]); await is("walking up to yourself says nothing", await say(), "");
    await play(["right"]); await q.waitForTimeout(150); await is("getting in its way does", await say(), "You got in your past self's way.It still has to reach its portal."); await is("clear of everything", await clear(), CLEAR);
    await q.waitForTimeout(4200); await q.keyboard.press("z"); await q.waitForTimeout(80); await is("undo takes that away", await say(), ""); await play(["right"]); await q.waitForTimeout(150); await is("it's said once", await say(), "");
    await open("one-plate"); await play(PARADOX); await q.waitForTimeout(500); await is("big letters", await q.evaluate(() => { const w = document.querySelector(".tc-word"); return !w.hidden && w.textContent; }), "Paradox");
    await q.waitForTimeout(1700); await is("then why", await say(), "Paradox: your past self misses the portalYou're only here because you went in, so your past self has to go in too."); await is("clear of everything", await clear(), CLEAR);
    await q.waitForTimeout(4200); await q.keyboard.press("z"); await q.waitForTimeout(80); await is("undo takes it away", await say(), "");
    await play(["down"]); await q.waitForTimeout(100); await q.keyboard.press("z"); await q.waitForTimeout(60); await is("and the letters at once", await q.evaluate(() => document.querySelector(".tc-word").hidden));
    await play(["down"]); await q.waitForTimeout(2300); await is("the next one is short", await say(), "Paradox: your past self misses the portal");
    await cx.close();
  }));
  await b.close(); console.log(bad ? `${bad} failed` : "OK"); process.exit(bad ? 1 : 0);
})();
