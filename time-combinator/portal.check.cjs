// Portals hold still (Mike asked twice): nothing about one pulses, flashes or fades, only its rim wavers. Plays levels
// on a clock this script steps, and compares pictures of the middle of every portal and, where the floor round them is
// bare, of that floor: once a step is over (and a used portal has melted) they must look just as they do seconds later,
// and a robot going in must never be see-through. The rings that sink away in a portal are turned off for that, and
// looked at on their own: together they never get brighter or darker. Then the same in the replay and on the title screen.
// And a used portal melts into goo when time goes on after someone went in, never when the view jumps to t=0 with them.
// node portal.check.cjs <url> [level ids]
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 640 } });
  let bad = 0; p.on("pageerror", (e) => { bad++; console.log(e.stack); });
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(400);
  await p.evaluate(() => {
    let clk = performance.now(); performance.now = () => clk; const raf = requestAnimationFrame; let frame = null; window.requestAnimationFrame = (f) => { frame = f; return 0; };
    window.tick = (ms) => { clk += ms; frame?.(clk); };
    const cv = document.getElementById("board"), c = cv.getContext("2d");
    // the pixels between two distances from the middle of a square, in tiles
    window.ring = (i, r0, r1) => {
      const L = __tc.S.L, s = cv.width / L.w, X = (i % L.w + .5) * s, Y = (Math.floor(i / L.w) + .5) * s, R = Math.ceil(r1 * s), d = c.getImageData(X - R, Y - R, 2 * R, 2 * R).data, out = [];
      for (let y = 0; y < 2 * R; y++) for (let x = 0; x < 2 * R; x++) { const q = Math.hypot(x - R, y - R) / s; if (q >= r0 && q < r1) { const o = (y * 2 * R + x) * 4; out.push(d[o], d[o + 1], d[o + 2], d[o + 3]); } }
      return out;
    };
    window.diff = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
    return new Promise((r) => raf(() => raf(r)));
  });
  const rings = (on) => p.evaluate(async (on) => { (await import(performance.getEntriesByType("resource").find((e) => /\/rings\.js/.test(e.name)).name)).RINGS.on = on; }, on);
  const swing = await p.evaluate(() => { __tc.playLevel(__tc.LEVELS.find((l) => l.id === "closing-time")); const i = __tc.S.L.tiles.indexOf("portal"), v = []; for (let n = 0; n < 30; n++) tick(16); for (let n = 0; n < 60; n++) { tick(150); const a = ring(i, 0, .3); v.push(a.reduce((x, y) => x + y, 0) / a.length); } return (Math.max(...v) - Math.min(...v)) / Math.max(...v); });
  if (!(swing > 0 && swing < .03)) { bad++; console.log("BAD  the rings pulse:", swing); } else console.log(`ok   the rings don't pulse: the portal's brightness stays within ${(swing * 100).toFixed(1)}%`);
  await rings(false);
  // nor does the line that shows where a past self is going, which wavers on purpose and shows over a portal's middle where a child stands on it
  await p.evaluate(async () => { const { K } = await import(performance.getEntriesByType("resource").find((e) => /\/look\.js/.test(e.name)).name); K.future = { ...K.future, soft: 0, line: 0, core: 0 }; });
  const all = await p.evaluate(() => __tc.LEVELS.filter((l) => l.solution).filter((l) => /P/.test(l.map) || __tc.parseLevel?.(l.map).pins.length).map((l) => l.id)), only = process.argv.slice(3), ids = only.length ? only : all;
  for (const id of ids) {
    const out = await p.evaluate(async ([id, bare]) => {
      const S = __tc.S, lv = __tc.LEVELS.find((l) => l.id === id), problems = new Set(); __tc.playLevel(lv); let looked = 0;
      const spots = [...new Set([...S.L.pins, ...S.L.pouts])].filter((i) => i >= 0), shot = () => spots.map((i) => [ring(i, 0, .3), bare ? ring(i, .56, 1) : []]);
      // at the end of a step, against `later` ms on: the timers of flashes and glows all run out by then
      const still = (what) => { const a = shot(); for (const later of [120, 380, 1500]) { tick(later); shot().forEach((z, n) => z.forEach((v, part) => { looked++; if (v.length && diff(a[n][part], v) > (part ? 2 : .6)) problems.add(`${what}: ${part ? "the floor round" : "inside"} the portal at ${spots[n]} changes within ${later} ms`); })); } };
      for (let i = 0; i < 30; i++) tick(16); still("at rest");
      let n = 0;
      for (const a of lv.solution.flat()) { __tc.act(a); n++; for (let i = 0; i < 80 && (S.anim || i < 2); i++) tick(16); for (let i = 0; i < 230; i++) tick(8); if (S.mode === "play") still(`after press ${n}`); }
      if (!S.game.solved) problems.add("not solved");
      return { problems: [...problems].slice(0, 5), spots: spots.length, looked };
    }, [id, id === "closing-time"]);
    if (out.problems.length) { bad++; console.log("BAD ", id, out.problems.join("; ")); } else console.log(`ok   ${id}: ${out.spots} portals, ${out.looked} pictures`);
  }
  // going in and coming out in play and in the replay: no robot is ever drawn see-through anywhere (Mike: "like, ever"), and no label on a portal
  const seen = await p.evaluate(async () => {
    const S = __tc.S, faint = new Set(), c = document.getElementById("board").getContext("2d"), text = c.fillText.bind(c), fill = c.fill.bind(c); let texts = 0, on = false;
    c.fillText = (t, ...a) => { if (on && t === "t=0") { texts++; if (c.globalAlpha < 1) faint.add("t=0 at " + c.globalAlpha.toFixed(2)); } return text(t, ...a); };
    c.fill = (...a) => { if (on && /^#/.test(c.fillStyle) && c.fillStyle === "#0e1624" && c.globalAlpha < 1) faint.add("a robot's face at " + c.globalAlpha.toFixed(2)); return fill(...a); };
    for (const id of ["closing-time", "two-plates", "relay", "airlock"]) {
      const lv = __tc.LEVELS.find((l) => l.id === id); on = false; __tc.playLevel(lv); for (let i = 0; i < 30; i++) tick(16); on = true;
      for (const a of lv.solution.flat()) { __tc.act(a); for (let i = 0; i < 30; i++) tick(16); }
      S.replay = { t0: performance.now(), laps: 0 }; for (let i = 0; i < 2500 && S.replay.laps < 2; i++) { on = true; tick(16); }
      // jumps: restart, and undo back over a portal
      __tc.playLevel(lv); for (const a of lv.solution[0]) { __tc.act(a); tick(400); } for (const a of ["undo", "right", "restart", "undo"]) { __tc.act(a); for (let i = 0; i < 20; i++) tick(16); }
    }
    on = false; return { faint: [...faint], texts };
  });
  if (seen.faint.length || !seen.texts) { bad++; console.log("BAD  see-through:", seen); } else console.log("ok   nobody and no label is see-through going in or out");
  // two portals in an empty room. What each looks like is read off closedPortal's k: 0 open, 1 goo
  const goo = await p.evaluate(() => {
    const S = __tc.S, wrong = []; __tc.showScreen(null); __tc.loadLevel("custom", "########\n#S...P.#\n#......#\n#..P..G#\n########", "");
    const run = (ms) => { for (let i = 0; i < ms / 16; i++) tick(16); }, look = () => S.L.pins.map((i) => { const q = __tc.portalShut(i); return q ? +q.k.toFixed(2) : "open"; }).join();
    const is = (what, want) => { if (look() !== want) wrong.push(`${what}: ${look()}, not ${want}`); }, go = (s) => { for (const a of s.split(" ")) { __tc.act(a); run(320); } };
    run(300); go("right right right"); __tc.act("right"); for (let i = 0; i < 40; i++) { tick(16); if (/[^0open,]/.test(look())) wrong.push("your own trip melts it: " + look()); } run(300);
    is("back at t=0", "open,open"); go("right down left"); is("before your past self goes in", "open,open"); __tc.act("left"); let seen = 0; for (let i = 0; i < 60; i++) { tick(16); const k = parseFloat(look()); if (k > 0 && k < 1) seen++; }
    if (seen < 20) wrong.push(`it melts in ${seen} pictures`); is("after", "1,open"); go("left down"); is("your second trip", "open,open"); go("right right wait wait wait wait wait wait right");
    if (S.mode !== "solved") wrong.push("not solved"); S.replay = { t0: performance.now(), laps: 0 }; const f = {}; for (let i = 0; i < 700; i++) { tick(16); f[S.viewTurn] = look(); } // the last picture of each turn
    if (f[3] !== "open,open" || f[8] !== "1,1") wrong.push("the replay: " + JSON.stringify(f)); return wrong;
  });
  if (goo.length) { bad++; console.log("BAD  goo:", goo.join("; ")); } else console.log("ok   used portals melt into goo, only when time goes on");
  const title = await p.evaluate(() => { localStorage.removeItem("tc:last-solve"); __tc.S.replay = null; __tc.S.mode = "play"; __tc.showScreen("title"); for (let i = 0; i < 20; i++) tick(16); const s = __tc.S, i = s.L.tiles.indexOf("portal"), a = ring(i, 0, .7); let most = 0; for (let n = 0; n < 40; n++) { tick(250); most = Math.max(most, diff(a, ring(i, 0, .7))); } return [!!s.scene, most]; });
  if (!title[0] || title[1] > .6) { bad++; console.log("BAD  the title screen's portal", title); } else console.log("ok   the robot on the title screen is frozen");
  console.log(bad ? `FAIL: ${bad}` : "OK: portals hold still"); await b.close(); process.exit(bad ? 1 : 0);
})();
