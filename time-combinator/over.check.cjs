// A robot is drawn over the whole portal, its rim too, never between the hole and the rim (Mike's bug). Watches everything
// painted on the board: once a robot is drawn near a portal, no part of that portal may be painted after it, and nothing may
// clip the robot. Walking in from all four sides and out again, waiting on a portal, undo and redo of a trip, restarts, with
// and without a battery, in play, in solved replays and in a paradox's. node over.check.cjs <url>
const { chromium } = require("playwright");
const ROOMS = ["left", "right", "up", "down"].flatMap((d) => ["", "b"].map((b) => [d, b]));
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 700, height: 560 } });
  let bad = 0; p.on("pageerror", (e) => { bad++; console.log(e.stack); });
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(400);
  await p.evaluate(async () => {
    const { K } = await import(performance.getEntriesByType("resource").find((e) => /\/look\.js/.test(e.name)).name);
    let clk = performance.now(); performance.now = () => clk; const raf = requestAnimationFrame; let frame = null; window.requestAnimationFrame = (f) => { frame = f; return 0; };
    const cv = document.getElementById("board"), P = CanvasRenderingContext2D.prototype; let bots = [], found = new Set(), pending = false, clips = [0], n = 0;
    const mid = (c) => { const m = c.getTransform(); return [m.a * .5 + m.c * .5 + m.e, m.b * .5 + m.d * .5 + m.f, Math.hypot(m.a, m.b)]; };
    const wrap = (name, f) => { const real = P[name]; P[name] = function (...a) { f(this, a); return real.apply(this, a); }; };
    const portal = (c, what) => { if (c.canvas !== cv) return; const [x, y, s] = mid(c); for (const r of bots) if (Math.hypot(x - r[0], y - r[1]) < s * .8) found.add(`a portal's ${what} over a robot ${((r[0] - x) / s).toFixed(1)}, ${((r[1] - y) / s).toFixed(1)} from it`); };
    const rim = () => K.portal.rim.map((q) => q.toLowerCase());
    wrap("stroke", (c) => { if (rim().includes(c.strokeStyle)) portal(c, "rim"); });
    wrap("fill", (c) => { if (c.fillStyle === K.portal.hole.toLowerCase()) portal(c, "hole"); else if (c.fillStyle === K.portal.goo.top || c.fillStyle === K.portal.goo.side) portal(c, "goo"); });
    wrap("save", (c) => { if (c.canvas === cv) clips.push(clips.at(-1)); }); wrap("restore", (c) => { if (c.canvas === cv && clips.length > 1) clips.pop(); }); wrap("clip", (c) => { if (c.canvas === cv) clips[clips.length - 1]++; });
    wrap("roundRect", (c, a) => { if (a[2] !== .26 || a[3] !== .05) return; if (c.canvas !== cv) { pending = true; return; } n++; bots.push(mid(c)); if (clips.at(-1)) found.add("a robot is clipped"); });
    wrap("drawImage", (c, a) => { if (c.canvas === cv && pending) { pending = false; n++; bots.push(mid(c)); if (clips.at(-1)) found.add("a robot is clipped"); } });
    window.tick = (ms = 16) => { bots = []; pending = false; clk += ms; frame?.(clk); };
    window.run = (ms) => { for (let i = 0; i < ms; i += 16) tick(); }; window.take = () => { const f = [[...found], n]; found = new Set(); n = 0; return f; };
    return new Promise((r) => raf(() => raf(r)));
  });
  const say = (what, [found, n], ok = true) => { if (found.length || !n || !ok) { bad++; console.log("BAD ", what, n, ok ? "" : "didn't play out", found.slice(0, 3).join("; ")); } else console.log(`ok   ${what}: ${n} robots drawn`); };
  // into a portal in the middle of a room from each side, and out of it to the exit
  for (const [dir, batt] of ROOMS) {
    const r = await p.evaluate(([dir, batt]) => {
      const S = __tc.S, back = { left: "right", right: "left", up: "down", down: "up" }, D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }, G = Array.from({ length: 7 }, (_, y) => Array.from({ length: 7 }, (_, x) => (x % 6 && y % 6 ? "." : "#")));
      const [dx, dy] = D[dir]; G[3][3] = "P"; G[3 - 2 * dy][3 - 2 * dx] = "S"; if (batt) G[3 - dy][3 - dx] = "b"; G[3 + 2 * dy][3 + 2 * dx] = "G";
      __tc.showScreen(null); __tc.loadLevel("custom", G.map((q) => q.join("")).join("\n") + (batt ? "\n@ ∞" : ""), ""); run(200); take();
      const go = (s) => { for (const a of s.split(" ")) { __tc.act(a); run(260); } };
      go(`${dir} ${dir}`); run(300); go("undo"); go("redo"); go("wait undo"); go(dir); if (!batt) go(dir); else go(dir);
      const ok = S.mode === "solved"; run(6000); return [take(), ok || S.mode];
    }, [dir, batt]);
    say(`going ${dir}${batt ? " with a battery" : ""}`, r[0], r[1] === true);
  }
  // shipped levels: play, restart, undo and the replay
  for (const id of ["closing-time", "relay", "handoff", "two-plates", "plug-in", "jump-start", "borrow", "all-hands"]) {
    const r = await p.evaluate((id) => { const S = __tc.S, lv = __tc.LEVELS.find((l) => l.id === id); __tc.playLevel(lv); run(100); take(); for (const a of lv.solution.flat()) { __tc.act(a); run(200); } const ok = S.mode === "solved"; S.replay = { t0: performance.now(), laps: 0 }; for (let i = 0; i < 3000 && S.replay.laps < 1; i++) tick(); const f = take(); __tc.playLevel(lv); for (const a of [...lv.solution[0], "undo", "redo", "restart", "undo"]) { __tc.act(a); run(96); } const g = take(); return [[[...f[0], ...g[0]], f[1] + g[1]], ok]; }, id);
    say(id, r[0], r[1]);
  }
  const par = await p.evaluate(() => { const S = __tc.S; __tc.playLevel(__tc.LEVELS.find((l) => l.id === "one-plate")); take(); for (const a of "right right wait wait wait wait down down left left up up right right right down right right down down down".split(" ")) { __tc.act(a); run(200); } const ok = S.mode === "paradox"; S.viewTurn = 0; S.replay = { t0: performance.now(), laps: 0 }; run(9000); return [take(), ok]; });
  say("a paradox and its replay", ...par);
  console.log(bad ? `FAIL: ${bad}` : "OK: robots go over the whole portal"); await b.close(); process.exit(bad ? 1 : 0);
})();
