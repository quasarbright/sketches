// Nothing on the page may move when a level ends (solved, a paradox, crushed), as its replay goes on, or when you undo out of it.
// node shift.check.cjs <url> [folder for screenshots]
const { chromium } = require("playwright");
const url = process.argv[2] || "http://localhost:8765/time-combinator/";
const SIZES = [["computer", 1440, 900], ["small window", 900, 640], ["short window", 1100, 520], ["narrow window", 520, 700], ["big screen", 2560, 1440], ["folded", 386, 534, 1], ["phone", 375, 640, 1], ["unfolded", 669, 755, 1], ["unfolded, on its side", 871, 553, 1]];
const PARADOX = "right right wait wait wait wait down down left left up up right right right down right right down down down".split(" ");
const CASES = [["solved", "head-start", null], ["solved", "one-plate", null], ["solved", "hold-the-door-battery", null], ["paradox", "one-plate", PARADOX], ["crushed", "closing-time", "right right right right right right right right down down up up right right wait wait wait wait".split(" ")]];
// where everything you can see is; things that hide or show don't count, things that move do
const measure = () => {
  const out = {};
  for (const q of ["#to-levels", "#level-name", "#edit-level", "#look", "#mute", "#board", "#timeline-wrap", "#bar", ".tc-keys", ".tc-undo", "[data-act=restart]", ".tc-acts", ".tc-pad", "footer", ".tc-footer"]) {
    const el = document.querySelector(q), r = el?.getBoundingClientRect();
    if (r && r.width && getComputedStyle(el).visibility !== "hidden") out[q] = q === ".tc-acts" ? [r.top, r.bottom] : [r.left, r.top, r.right, r.bottom];
  }
  out.page = [document.documentElement.scrollHeight, document.documentElement.scrollWidth];
  return out;
};
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [name, w, h, touch] of SIZES) {
    const q = await b.newPage({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch });
    q.on("pageerror", (e) => { bad++; console.log(e.message); });
    for (const [kind, id, tape] of CASES) {
      await q.goto(url); await q.waitForFunction(() => window.__tc);
      const moves = await q.evaluate(([id, tape]) => { const l = __tc.LEVELS.find((l) => l.id === id); __tc.playLevel(l); return tape || l.solution.flat(); }, [id, tape]);
      for (const m of moves.slice(0, -1)) { await q.evaluate((m) => __tc.act(m), m); await q.waitForTimeout(30); }
      await q.waitForTimeout(400);
      const start = await q.evaluate(measure), mode0 = await q.evaluate(() => __tc.S.mode);
      const diff = async (when) => {
        const now = await q.evaluate(measure);
        for (const k in now) if (start[k] && now[k].some((v, i) => Math.abs(v - start[k][i]) > .5)) { bad++; console.log(`BAD ${name}, ${kind} (${id}), ${when}: ${k} moved ${start[k].map(Math.round)} to ${now[k].map(Math.round)}`); }
      };
      await q.evaluate((m) => __tc.act(m), moves.at(-1));
      for (const ms of [30, 200, 700]) { await q.waitForTimeout(ms); await diff("as it ends"); }
      const mode = await q.evaluate(() => __tc.S.mode), want = { solved: "solved", paradox: "paradox", crushed: "fail" }[kind];
      if (mode0 !== "play" || mode !== want) { bad++; console.log(`BAD ${id}: expected ${want}, got ${mode0} then ${mode}`); }
      if (process.argv[3]) await q.screenshot({ path: `${process.argv[3]}/${name}-${kind}-${id}.png` });
      await q.waitForTimeout(500); await diff("as the replay goes on");
      if (process.argv[3]) await q.screenshot({ path: `${process.argv[3]}/${name}-${kind}-${id}-past.png` });
      await q.keyboard.press("z"); await q.waitForTimeout(500);
      await diff("after undo");
    }
    await q.close();
  }
  await b.close();
  console.log(bad ? `${bad} things moved or broke` : "OK: nothing moves when a level ends"); process.exit(bad ? 1 : 0);
})();
