// What a robot holds on screen is what it holds in the game, whoever is frozen in a portal with something in hand: that
// one is also out walking, before it picked it up, and the two once shared a hand. Plays every level on a
// clock this script steps, and looks once every step is over. node hands.check.cjs <url> [level ids]
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 640 } });
  let bad = 0; p.on("pageerror", (e) => { bad++; console.log(e.stack); });
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(400);
  await p.evaluate(() => {
    let clk = performance.now(); performance.now = () => clk; const raf = requestAnimationFrame; let frame = null; window.requestAnimationFrame = (f) => { frame = f; return 0; };
    window.tick = (ms) => { clk += ms; frame?.(clk); }; return new Promise((r) => raf(() => raf(r)));
  });
  const only = process.argv.slice(3), ids = only.length ? only : await p.evaluate(() => __tc.LEVELS.map((l) => l.id)); let looked = 0, carried = 0;
  for (const id of ids) {
    const out = await p.evaluate((id) => {
      const S = __tc.S, lv = __tc.LEVELS.find((l) => l.id === id), problems = new Set(); let looked = 0, carried = 0; __tc.playLevel(lv); for (let i = 0; i < 20; i++) tick(16);
      const look = (when) => { const f = __tc.frame(); for (const c of f?.copies || []) if (c.here) { const o = __tc.looks(c, 0, 0, 40); looked++; for (const [n, k] of [["batts", "battsIn"], ["keys", "keysIn"]]) { if (c[n]) carried++; if (Math.abs(o[k] - (c[n] ? 1 : 0)) > .02) problems.add(`${when}: self ${c.k} holds ${c[n] || 0} ${n}, drawn ${o[k].toFixed(2)}`); } } };
      let n = 0; for (const a of lv.solution.flat()) { __tc.act(a); n++; for (let i = 0; i < 100 && (S.anim || i < 25); i++) tick(16); if (S.mode === "play") look(`after press ${n}`); }
      if (!S.game.solved) problems.add("not solved");
      return { problems: [...problems].slice(0, 4), looked, carried };
    }, id);
    looked += out.looked; carried += out.carried; if (out.problems.length) { bad++; console.log("BAD ", id, out.problems.join("; ")); }
  }
  if (!looked || (!only.length && !carried)) { bad++; console.log("BAD  nothing looked at"); }
  console.log(bad ? `FAIL: ${bad}` : `OK: ${looked} hands as they should be, ${carried} of them full`); await b.close(); process.exit(bad ? 1 : 0);
})();
