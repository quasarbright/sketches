// A paradox's replay sounds like what the robots drawn at full strength do, never like the dim one that shows where
// someone should have gone (Mike). Makes paradoxes by pressing at random after a level's first stretch, on a clock this
// script steps, and compares every sound in one lap with what the timeline says happens on that turn.
// node sound.check.cjs <url>
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 640 } });
  let bad = 0; p.on("pageerror", (e) => { bad++; console.log(e.stack); });
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(400);
  const out = await p.evaluate(async () => {
    const { sfx } = await import(performance.getEntriesByType("resource").find((e) => /\/sound\.js/.test(e.name)).name), S = __tc.S;
    let clk = performance.now(), frame = null, log = null, timers = []; performance.now = () => clk;
    const raf = requestAnimationFrame; window.requestAnimationFrame = (f) => { frame = f; return 0; }; await new Promise((r) => raf(() => raf(r)));
    window.setTimeout = (f, ms = 0) => { timers.push({ f, at: clk + ms }); return timers.length; };
    for (const k of Object.keys(sfx)) sfx[k] = (arg) => log?.push([S.viewTurn ?? "play", k, k === "step" ? arg.length : 1].join(" "));
    const tick = (ms) => { clk += ms; const due = timers.filter((t) => t.at <= clk); timers = timers.filter((t) => t.at > clk); due.forEach((t) => t.f()); frame?.(clk); };
    // the sounds a turn should have, from the timeline alone
    // (a turn with a belt that carries someone is two: what its push does, then everyone's own step)
    const wants = (L, F, t, N) => { const m = F[t].mid; return m?.pushes.some((r) => r.ok) ? [...between(L, F[t - 1], m, F[t], t, N, true), ...between(L, m, F[t], F[t], t, N, false, true)] : between(L, F[t - 1], F[t], F[t], t, N); };
    const between = (L, w, f, end, t, N, belt, own) => {
      const w0 = [], has = (test) => f.copies.some((c, i) => test(c, w.copies[i] ?? {}, i));
      if (!w) return f.copies.some((c, i) => i >= N && c.here) ? ["back"] : [];
      const step = new Set(f.copies.filter((c, i) => w.copies[i]?.here && w.copies[i].pos !== c.pos).map((c) => Math.floor(c.k / N))).size; if (step && !belt) w0.push("step" + step);
      if (belt ? f.pushes.some((r) => r.clash) : has((c) => c.failed || (c.clash && !own))) w0.push("bump"); if (has((c, o) => c.refused && !(own && o.refused))) w0.push("bump");
      if (has((c, o) => o.waiting && c.here)) w0.push("back");
      if (belt || has((c) => c.nudged) || f.crates.some((c, i) => c !== w.crates[i])) w0.push("push");
      const on = (q) => L.tiles.map((t, i) => (t === "plate" && (q.crates.includes(i) || q.copies.some((c) => c.here && c.pos === i)) ? i : -1)).filter((i) => i >= 0), A = on(w), B = on(f);
      if (B.some((i) => !A.includes(i))) w0.push("plateDown"); else if (A.some((i) => !B.includes(i))) w0.push("plateUp");
      if (has((c, o) => c.batts > o.batts)) w0.push("key");
      if (f.power.some((v, i) => L.tiles[i] === "socket" && v > 0 && !w.power[i])) w0.push("battery");
      if (has((c, o) => L.tiles[c.pos] === "locker" && c.batts > o.batts)) w0.push("back"); if (f.locker?.some((v, i) => v && !w.locker[i])) w0.push("key", "portal");
      if (f.open.some((o, i) => o && !w.open[i])) w0.push("open"); else if (f.open.some((o, i) => !o && w.open[i])) w0.push("close");
      if (!belt && L.gateT.some((n, i) => L.tiles[i] !== "socket" && n === t)) w0.push("gate");
      if (f.broken.some((b, i) => b && !w.broken[i])) w0.push("crumble");
      if (has((c, o) => c.fell && !o.fell) || f.sunk.some((q, i) => q >= 0 && !(w.sunk[i] >= 0))) w0.push("fall");
      if (has((c, o, i) => c.gone && end.copies[i].gone && !o.gone)) w0.push("portal"); if (has((c, o) => c.done && !o.done)) w0.push("goal"); if (has((c, o) => c.dead && !c.fell && !c.boom && !o.dead)) w0.push("crush"); if (has((c, o) => c.boom && !o.boom)) w0.push("boom");
      return w0;
    };
    const wrong = [], heard = {}; let laps = 0;
    for (const lv of __tc.LEVELS.filter((l) => l.solution?.length > 1)) for (let seed = 1, got = 0; seed <= 40 && got < 4; seed++) {
      let x = seed * 7919; __tc.playLevel(lv); log = null; timers = []; tick(16);
      for (const a of lv.solution[0]) { __tc.act(a); tick(400); }
      for (let i = 0; i < 30 && S.mode === "play"; i++) { x = (x * 1103515245 + 12345) % 2147483648; const real = lv.solution[1][i]; __tc.act((x >> 8) % 4 && real ? real : ["up", "down", "left", "right", "wait"][(x >> 12) % 5]); tick(400); }
      if (S.mode !== "paradox") continue; got++; laps++;
      const F = S.settle.sim.frames, end = S.settle.break.end, N = Math.max(1, S.L.starts.length);
      for (let i = 0; i < 4000 && !S.replay; i++) tick(16); // the first time round, then a whole lap
      for (let i = 0, held = 0; i < 6000 && !S.replay.laps; i++) { if (S.viewTurn === end && ++held > 40) log ??= []; tick(16); } // its own sounds are over
      let full = log; for (let i = 0; i < 6000 && S.replay.laps < 2; i++) { full = log.slice(); tick(16); } // not the start of the next one
      log = full;
      const at = {}; let seen = -1; for (const l of log) { const [t, k, n] = l.split(" "); (at[t] ??= []).push(k === "step" ? k + n : k); }
      for (let t = 0; t <= end; t++) { const want = wants(S.L, F, t, N).sort().join(), have = (at[t] ?? []).sort().join(); want.split(",").forEach((w) => (heard[w] = (heard[w] ?? 0) + 1)); if (want !== have) wrong.push(`${lv.id} seed ${seed} t=${t}: should be [${want}], heard [${have}]`); }
    }
    return { wrong, laps, heard };
  });
  out.wrong.slice(0, 12).forEach((w) => console.log("BAD ", w)); bad += out.wrong.length;
  for (const k of ["back", "bump", "step1", "step2", "plateDown", "battery", "key", "open", "close", "portal"]) if (!out.heard[k]) { bad++; console.log("BAD  never came up:", k); }
  console.log(JSON.stringify(out.heard)); console.log(bad ? `FAIL: ${bad}` : `OK: ${out.laps} paradoxes sound like what happens in them`); await b.close(); process.exit(bad ? 1 : 0);
})();
