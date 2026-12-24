// A turn on a belt is two things you can see: a quick push, then your own step (Mike). Small rooms on a clock this script
// steps: where everyone goes, what they do there and when it's heard, in play, undone, in a replay and pressing very fast.
// node belt.check.cjs <url>
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 640 } }); let bad = 0;
  const ok = (what, yes, got) => { if (!yes) bad++; console.log(yes ? "ok  " : "BAD ", what, yes ? "" : JSON.stringify(got)); };
  p.on("pageerror", (e) => { bad++; console.log(e.stack); });
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(400);
  await p.evaluate(async () => {
    const { sfx } = await import(performance.getEntriesByType("resource").find((e) => /\/sound\.js/.test(e.name)).name);
    let clk = performance.now(), frame = null, timers = [], heard = []; performance.now = () => clk; const raf = requestAnimationFrame;
    window.requestAnimationFrame = (f) => { frame = f; return 0; }; await new Promise((r) => raf(() => raf(r)));
    window.setTimeout = (f, ms = 0) => { timers.push({ f, at: clk + ms }); return timers.length; };
    for (const k of Object.keys(sfx)) sfx[k] = () => heard.push(k);
    const tick = (ms = 16) => { clk += ms; const due = timers.filter((t) => t.at <= clk); timers = timers.filter((t) => t.at > clk); due.forEach((t) => t.f()); frame?.(clk); };
    // plays `moves` with a press every `gap` ms; gives each turn's path as [ms, x, y, sounds] of the robot numbered k
    window.go = (map, moves, gap = 400, k = 0) => {
      __tc.playLevel({ id: "belt-check", name: "Belt", map }); for (let i = 0; i < 30; i++) tick();
      const S = __tc.S, turns = [], watch = (ms) => { const row = []; for (let t = 16; t <= ms; t += 16) { const n = heard.length; tick(); const d = S.drawn?.find((d) => d.k === k); row.push([t, d?.x, d?.y, (t === 16 ? heard : heard.slice(n)).join(" "), S.anim ? 1 : 0]); } return row; };
      for (const m of moves) { heard = []; const a = { L: "left", R: "right", U: "up", D: "down", W: "wait" }[m]; if (a) __tc.act(a); else document.querySelector("#bar [data-act=undo]").click(); turns.push(watch(gap)); }
      const laps = []; if (S.mode === "solved") { for (let i = 0; i < 2000 && S.replay?.laps !== 1; i++) tick(); let t = S.viewTurn, row = []; for (let i = 0; i < 2000 && S.replay?.laps === 1; i++) { tick(); if (S.viewTurn !== t) { laps.push(row); row = []; t = S.viewTurn; } const d = S.drawn?.find((d) => d.k === k); if (d) row.push([0, d.x, d.y]); } }
      return { turns, laps, mode: S.mode, power: S.L.tiles.map((_, i) => __tc.frame().power[i]).filter(Boolean) };
    };
  });
  const go = (...a) => p.evaluate((a) => go(...a), a), most = (row) => Math.max(...row.map((r) => r[1])), when = (row, snd) => row.find((r) => r[3].split(" ").includes(snd))?.[0], end = (row) => row.at(-1).slice(1, 3).join(), len = (row) => row.filter((r) => r[4]).length * 16;
  const ROOM = "#######\n#S>A.G#\n#######\n@ 9";
  let r = await go(ROOM, "RLWZZ"), [on, mikes, wait, undoWait, undo] = r.turns;
  ok("against the belt with a battery beyond it: onto the socket and back", most(mikes) > 2.95 && end(mikes) === "2,1", mikes);
  ok("the battery is taken as the push ends, before the step back", when(mikes, "key") <= 96 && when(mikes, "key") <= when(mikes, "step"), mikes);
  ok("the turn takes as long as any other", Math.abs(len(mikes) - len(on)) <= 16, [len(mikes), len(on)]);
  ok("waiting: only the push, and the battery goes back in", end(wait) === "3,1" && wait[4][1] > 2.95 && when(wait, "battery") <= 96 && when(wait, "step") == null, wait);
  ok("undoing just a push starts at once", undoWait[1][1] < 2.9 && end(undoWait) === "2,1", undoWait);
  ok("undoing the push and the step goes by way of the socket", most(undo) > 2.95 && end(undo) === "2,1", undo);
  const D = "#######\n#S>>..#\n#....G#\n#######"; r = await go(D, "RD");
  ok("off to the side: along the belt first, then down, never across the corner", r.turns[1].every(([, x, y]) => x > 2.95 || y < 1.05) && end(r.turns[1]) === "3,2", r.turns[1]);
  r = await go("########\n#S>p..G#\n########", "RWL"); ok("a plate the push puts you on clicks at once", when(r.turns[1], "plateDown") <= 96, r.turns[1]);
  r = await go("#####\n#S>##\n#..G#\n#####", "RWL"); ok("held against a wall: the push shows as a small knock", most(r.turns[1]) > 2.05 && most(r.turns[1]) < 2.2 && end(r.turns[1]) === "2,1", r.turns[1]);
  r = await go("########\n#S>>>.G#\n########", "RRRR"); ok("with the belt: solved", r.mode === "solved", r.mode);
  const lap = r.laps.flat(); ok("and the replay goes the same way without a jump", lap.length > 30 && lap.every((q, i) => !i || q[1] < lap[i - 1][1] || q[1] - lap[i - 1][1] < .56), lap.map((q) => q[1].toFixed(2)).join(" "));
  for (const gap of [64, 96, 160, 240]) for (const [what, map, moves] of [["with", "################\n#S>>>>>>>>>>>.G#\n################", "RRRRRR"], ["against", "#########\n#S.>>>>G#\n#########", "RRLLLLLWWLL"], ["against, held back", "##########\n#G<<<<<.S#\n##########", "LLRRRLR"], ["round a corner", "########\n#S>>>v.#\n#G...v.#\n#....>.#\n########", "RRUWWDL"]]) {
    const { turns } = await go(map, moves, gap), all = turns.flat().filter((q) => q[1] != null), far = Math.max(...all.map((q, i) => (i ? Math.hypot(q[1] - all[i - 1][1], q[2] - all[i - 1][2]) : 0)));
    ok(`${what}, a press every ${gap} ms: farthest in a frame ${far.toFixed(2)}`, far < .56, far);
  }
  console.log(bad ? `FAIL: ${bad}` : "OK: pushed first, then the step"); await b.close(); process.exit(bad ? 1 : 0);
})();
