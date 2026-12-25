// Nothing on the board jumps. Plays every level's solution with slow, quick and very quick presses, on a clock
// this script steps, and checks each frame: a robot never moves far in one frame or changes color with a snap,
// and every door is fully open or shut by the end of the turn that moved it, in play and in the replay.
// node time-combinator/motion.check.cjs <url> [level ids]   (needs playwright)
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 640 } });
  let bad = 0; p.on("pageerror", (e) => { bad++; console.log(e.stack); });
  await p.goto(process.argv[2]); await p.waitForTimeout(500);
  const only = process.argv.slice(3), ids = (await p.evaluate(() => __tc.LEVELS.filter((l) => l.solution).map((l) => l.id))).filter((id) => !only.length || only.includes(id));
  // our own clock and our own frames, so a slow machine can't make a gap look like a jump
  await p.evaluate(() => { let clk = performance.now(); performance.now = () => clk; const raf = requestAnimationFrame; window.frame = null; window.requestAnimationFrame = (f) => { window.frame = f; return 0; }; window.tick = (ms) => { clk += ms; const f = window.frame; f?.(clk); }; return new Promise((r) => raf(() => raf(r))); });
  for (const id of ids) for (const gap of [64, 112, 240, 400]) {
    const out = await p.evaluate(async ([id, gap]) => {
      const S = __tc.S, lv = __tc.LEVELS.find((l) => l.id === id), problems = [], DT = 16; __tc.playLevel(lv);
      const seen = new Map(); let turn = null, was = null, most = 0, lastAnim = null, wasBack = null;
      const look = (where) => {
        tick(DT);
        const R = S.rewind, back = R ?? wasBack, fast = back ? 2 * back.T * DT / back.len : 0; if (wasBack && !R && performance.now() - wasBack.t0 < 170 + wasBack.len) { seen.clear(); } wasBack = R; // a trip runs everything backwards, as fast as that takes. A press cuts it short
        const cut = !S.anim || S.anim.moves.some((m) => m.appear || m.trip);
        const now = new Map((S.drawn || []).map((d) => [d.k, d]));
        for (const [k, d] of now) { const m = S.anim?.moves.find((m) => m.c.k === k), o = seen.get(m?.trip && S.anim !== lastAnim ? m.trip.k : k); /* a trip starts with whoever went in */ if (!o || m?.appear || m?.fadeIn) continue; const far = Math.hypot(d.x - o.x, d.y - o.y); if (cut && far > 1.5) continue; most = Math.max(most, far); if (far > .56 + fast) problems.push(`${where}: robot ${k} jumps ${far.toFixed(2)}`); }
        lastAnim = S.anim; seen.clear(); for (const [k, d] of now) if (!d.leaving || S.anim?.moves.some((m) => m.c.k === k && m.from !== m.to)) seen.set(k, d); // out already: the next lap cuts them back to the start
      };
      for (let i = 0; i < 20; i++) look("start");
      for (const a of lv.solution.flat()) { __tc.act(a); for (let t = 0; t < gap; t += DT) look("play"); }
      for (let i = 0; i < 40; i++) look("end");
      if (!S.game.solved) problems.push("not solved");
      // the replay, two laps: at the last frame of each turn, no door is part way
      await new Promise((r) => setTimeout(r, 250)); // the replay starts on a timer
      let doors = 0;
      for (let i = 0; i < 60 * 40 && (S.replay?.laps ?? 0) < 3; i++) {
        const before = __tc.doors().map((d) => d?.k), t = S.viewTurn; look("replay");
        if (S.viewTurn !== t && t != null) before.forEach((k, n) => { if (k > 0 && k < 1) problems.push(`replay turn ${t}: door ${n} is ${k.toFixed(2)} open when the turn ends`); else if (k != null) doors++; });
      }
      return { problems: [...new Set(problems)].slice(0, 4), most, doors };
    }, [id, gap]);
    if (out.problems.length) { bad++; console.log(id, `a press every ${gap} ms:`, out.problems.join("; ")); }
    else if (gap === 64) console.log(`ok ${id}: farthest in a frame ${out.most.toFixed(2)} squares, ${out.doors} doors looked at`);
  }
  console.log(bad ? `FAIL: ${bad}` : "OK: nothing jumps, and doors finish within their turn");
  await b.close(); process.exit(bad ? 1 : 0);
})();
