// A past self's timeline row, its signs and its line on the floor always show its whole recorded life, up to its
// portal, whatever you do to it now, and the red X shows only once someone has really been crushed (Mike). After every
// press of every level's solution, and after standing still from there until something happens. node rows.check.cjs <url> [ids]
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 640 } }); let bad = 0;
  p.on("pageerror", (e) => { bad++; console.log(e.stack); });
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(500);
  const only = process.argv.slice(3), ids = (await p.evaluate(() => __tc.LEVELS.filter((l) => l.solution).map((l) => l.id))).filter((id) => !only.length || only.includes(id));
  let crushes = 0, looks = 0;
  for (const id of ids) {
    const out = await p.evaluate((id) => {
      const S = __tc.S, lv = __tc.LEVELS.find((l) => l.id === id), problems = new Set(), flat = lv.solution.flat(); let looks = 0, crushes = 0; __tc.playLevel(lv);
      const whole = new Map(); // what each past self's row looked like as you came out of the portal
      const look = (what) => {
        const d = __tc.derived(), rows = S.mode === "fail" ? __tc.crushedRows(S.settle.sim) : d.rows, real = S.mode === "fail" ? S.settle.sim : d.live; looks++;
        rows.copies.forEach((c, k) => {
          if (c.dead >= 0 && !(real.copies[k].dead >= 0)) problems.add(`${what}: an X for ${k}, who isn't crushed`);
          if (k >= S.game.live) return;
          const end = rows.frames.at(-1).copies[k], life = JSON.stringify([c.emerged, c.gone, c.via, rows.frames.map((f) => f.copies[k] && f.copies[k].pos).slice(0, c.gone + 1)]), key = JSON.stringify([S.game.tapes.slice(0, S.game.live), k]); // by what they pressed: standing still can carry you into the portal too, on a belt
          if (c.gone < 0 || !end.gone) problems.add(`${what}: past self ${k}'s row doesn't reach its portal`);
          if (!whole.has(key)) whole.set(key, life); else if (whole.get(key) !== life) problems.add(`${what}: past self ${k}'s row changed`);
        });
      };
      for (let n = 0; n <= flat.length; n++) {
        if (n) __tc.act(flat[n - 1]); if (S.mode !== "play") break; look(`press ${n}`);
        // stand still from here, as if a door were about to close
        let w = 0; while (w < 24 && S.mode === "play") { __tc.act("wait"); w++; if (S.mode === "play" || S.mode === "fail") look(`press ${n} and ${w} waits`); }
        if (S.mode === "fail") crushes++;
        while (w--) __tc.act("undo");
      }
      if (!S.game.solved) problems.add("not solved");
      return { problems: [...problems].slice(0, 4), looks, crushes };
    }, id);
    looks += out.looks; crushes += out.crushes; if (out.problems.length) { bad++; console.log("BAD ", id, out.problems.join("; ")); }
  }
  if (!only.length && !crushes) { bad++; console.log("BAD  nobody was ever crushed, so that wasn't tested"); }
  console.log(bad ? `FAIL: ${bad}` : `OK: ${looks} moments in ${ids.length} levels, ${crushes} of them ending crushed`); await b.close(); process.exit(bad ? 1 : 0);
})();
