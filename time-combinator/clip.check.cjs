// No robot is ever cut off (Mike's bug: the replay drew half of one, out in the open). Watches every clip that is on
// while a robot is drawn: whatever part of its body a clip hides has to be inside the portal it is sliding into, and
// has to be drawn by the clip for that portal's hole. Every level, in the replay, at three press speeds, on the title
// screen and in a paradox. node clip.check.cjs <url> [level ids]
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 640 } });
  let bad = 0; p.on("pageerror", (e) => { bad++; console.log(e.stack); });
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(400);
  await p.evaluate(() => {
    let clk = performance.now(); performance.now = () => clk; const raf = requestAnimationFrame; let frame = null; window.requestAnimationFrame = (f) => { frame = f; return 0; };
    const cv = document.getElementById("board"), c = cv.getContext("2d");
    // keep the clips that are on, as paths in board pixels, next to the canvas's own state
    let on = [], stack = [], path = new Path2D(), drawn = [];
    const at = () => c.getTransform(), into = (add) => { const q = new Path2D(); add(q); path.addPath(q, at()); };
    const wrap = (name, f) => { const real = c[name].bind(c); c[name] = (...a) => { f(...a); return real(...a); }; };
    wrap("save", () => stack.push(on)); wrap("restore", () => { on = stack.pop() ?? []; }); wrap("beginPath", () => { path = new Path2D(); });
    wrap("clip", (rule) => { on = [...on, [path, rule === "evenodd" ? rule : "nonzero"]]; });
    wrap("rect", (...a) => into((q) => q.rect(...a))); wrap("ellipse", (...a) => into((q) => q.ellipse(...a)));
    let pen = null; const probe = document.createElement("canvas").getContext("2d");
    // arcs and straight lines of one clip are one shape: keep them in order in a path of their own, in the same units
    const seg = []; wrap("beginPath", () => { seg.length = 0; pen = null; });
    for (const n of ["arc", "lineTo", "moveTo", "closePath"]) wrap(n, (...a) => { const m = at(); if (!pen || pen.m.a !== m.a || pen.m.e !== m.e || pen.m.f !== m.f) { pen = { m, from: seg.length }; } seg.push([n, a]); });
    const clip = c.clip; c.clip = (...a) => { const q = new Path2D(); for (const [n, args] of seg) q[n](...args); if (seg.length) path.addPath(q, pen.m); return clip(...a); };
    // a robot's chest is one of the first shapes with its body color: the widest part of it, .57 of a tile
    const rr = c.roundRect.bind(c); c.roundRect = (x, y, w, h, r) => { if (w === .57 && h === .54) { const m = at(), pts = [[.23, .4], [.5, .25], [.77, .4], [.23, .65], [.5, .76], [.77, .65], [.5, .5]].map(([X, Y]) => [m.a * X + m.c * Y + m.e, m.b * X + m.d * Y + m.f]); drawn.push({ m, mid: pts.at(-1), show: pts.map(([X, Y]) => on.every(([q, rule]) => probe.isPointInPath(q, X, Y, rule))), pts }); } return rr(x, y, w, h, r); };
    window.tick = (ms) => {
      drawn = []; clk += ms; frame?.(clk); const L = __tc.S.L, s = cv.width / L.w, found = [];
      // the same robot can be drawn in two parts, one inside the hole: together they have to be whole
      const bots = []; for (const d of drawn) { const o = bots.find((o) => Math.hypot(o.mid[0] - d.mid[0], o.mid[1] - d.mid[1]) < .5); if (o) o.show = o.show.map((v, i) => v || d.show[i]); else bots.push({ ...d }); }
      for (const o of bots) o.show.forEach((v, i) => { if (!v) found.push(`a robot at ${(o.mid[0] / s - .5).toFixed(2)}, ${(o.mid[1] / s - .5).toFixed(2)} is cut off`); });
      window.looked = (window.looked ?? 0) + bots.length; return found;
    };
    return new Promise((r) => raf(() => raf(r)));
  });
  const all = await p.evaluate(() => __tc.LEVELS.filter((l) => l.solution).map((l) => l.id)), only = process.argv.slice(3), ids = only.length ? only : all;
  for (const id of ids) {
    const out = await p.evaluate(async (id) => {
      const S = __tc.S, lv = __tc.LEVELS.find((l) => l.id === id), found = new Map(); window.looked = 0;
      const see = (what, ms) => { for (const f of tick(ms)) if (!found.has(f)) found.set(f, `${what}, t=${S.viewTurn ?? S.game.tapes[S.game.live].length}: ${f}`); };
      for (const gap of [48, 112, 400]) { __tc.playLevel(lv); for (const a of lv.solution.flat()) { __tc.act(a); for (let t = 0; t < gap; t += 16) see(`a press every ${gap} ms`, 16); } }
      if (!S.game.solved) found.set("x", "not solved");
      for (const ms of [16, 37, 90]) { S.replay = { t0: performance.now(), laps: 0 }; for (let i = 0; i < 9000 && S.replay.laps < 2; i++) see("replay", ms); }
      __tc.showScreen("title"); for (let i = 0; i < 60; i++) see("title screen", 50); __tc.showScreen(null);
      return { found: [...found.values()], looked };
    }, id);
    if (out.found.length || !out.looked) { bad++; console.log("BAD ", id, out.found.length, out.found.slice(0, 3).join("; ")); } else console.log(`ok   ${id}: ${out.looked} robots drawn`);
  }
  // a paradox, all the way through its replay
  const par = await p.evaluate(() => {
    const S = __tc.S, found = new Set(); __tc.playLevel(__tc.LEVELS.find((l) => l.id === "one-plate")); window.looked = 0;
    for (const a of "right right wait wait wait wait down down left left up up right right right down right right down down down".split(" ")) { __tc.act(a); for (let i = 0; i < 20; i++) for (const f of tick(16)) found.add(f); }
    const mode = S.mode; if (mode === "paradox") { S.viewTurn = 0; S.replay = { t0: performance.now(), laps: 0 }; for (let i = 0; i < 3000 && S.replay.laps < 2; i++) for (const f of tick(16)) found.add(f); }
    return { mode, found: [...found], looked };
  });
  if (par.found.length || par.mode !== "paradox") { bad++; console.log("BAD  paradox", par); } else console.log(`ok   a paradox and its replay: ${par.looked} robots drawn`);
  console.log(bad ? `FAIL: ${bad}` : "OK: no robot is ever cut off"); await b.close(); process.exit(bad ? 1 : 0);
})();
