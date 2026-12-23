// The replay after you solve a level (Mike):
// 1. Nothing but the timeline, undo or restart stops it: clicks on the board, the empty space or the
//    Solved card, and move keys, leave it running. Paused on the timeline, a click or key carries on.
// 2. It plays the "back to t=0" portal sound on each lap only when someone really comes out of a
// portal at t=0 (Mike: Head Start has no portal, so it must not sound like it does).
//   node time-combinator/replay.check.cjs <page url>
const { chromium } = require("playwright");
const LEVELS = { "head-start": false, paperweight: false, "closing-time": true, "two-plates": true };
const KEY = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", wait: "Space" };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 900, height: 700 } });
  let bad = 0;
  p.on("pageerror", (e) => { bad++; console.log("page error:", e.message); });
  for (const [id, portal] of Object.entries(LEVELS)) {
    await p.goto(process.argv[2]);
    await p.waitForTimeout(500);
    // the page's own copies of the modules, so the sounds can be counted
    const lv = await p.evaluate(async (id) => {
      const mod = (name) => import(performance.getEntriesByType("resource").map((r) => r.name).find((n) => n.includes("/" + name)));
      const { sfx } = await mod("sound.js"), { LEVELS } = await mod("levels.js");
      window.heard = [];
      for (const k of Object.keys(sfx)) { const f = sfx[k]; sfx[k] = () => { window.heard.push(k); return f(); }; }
      const lv = LEVELS.find((l) => l.id === id);
      return { name: lv.name, tape: lv.solution.flat() };
    }, id);
    await p.click("#t-levels");
    await p.click(`.tc-lv:has-text("${lv.name}")`);
    for (const a of lv.tape) { await p.keyboard.press(KEY[a]); await p.waitForTimeout(160); }
    await p.waitForFunction(() => window.__tc.S.replay?.laps >= 1, null, { timeout: 20000 });
    await p.evaluate(() => { window.heard = []; });
    await p.waitForFunction(() => window.__tc.S.replay?.laps >= 3, null, { timeout: 30000 });
    await p.waitForTimeout(100);
    const heard = await p.evaluate(() => window.heard);
    const back = heard.filter((k) => k === "back").length;
    const ok = !heard.includes("step") && (portal ? back === 2 : back === 0 && !heard.includes("portal"));
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${id}: ${back} portal sound(s) at t=0 in 2 laps, expected ${portal ? 2 : 0}`);
  }
  // the last level is still replaying: poke at it
  const st = () => p.evaluate(() => ({ on: !!window.__tc.S.replay, turn: window.__tc.S.viewTurn }));
  const expect = async (what, on) => {
    await p.waitForTimeout(80);
    const s = await st(), ok = s.on === on;
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${what}: ${s.on ? "replaying" : "stopped"}`);
  };
  const box = await p.locator("#board").boundingBox(), mid = [box.x + box.width / 2, box.y + box.height / 2];
  const line = await p.locator("#timeline-wrap").boundingBox();
  await p.mouse.click(...mid); await expect("click the board, card up", true);
  await p.locator("#card h2").click(); await expect("click the card's title", true);
  await p.keyboard.press("ArrowRight"); await expect("move key", true);
  await p.keyboard.press("Space"); await expect("wait key", true);
  await p.mouse.click(5, 400); await expect("click the empty space", true);
  await p.click("#card >> text=hide"); await p.mouse.click(...mid); await expect("click the board while the card fades", true);
  await p.waitForTimeout(400);
  await p.mouse.click(...mid); await expect("click the board, card gone", true);
  const pause = async () => { const g = await p.evaluate(() => { const g = window.__tc.timeline(); return (g.lab + 3 / g.last * (g.W - g.lab - g.rightPad)) / g.W; }); await p.mouse.click(line.x + line.width * g, line.y + line.height * .6); await expect("click the timeline", false); return (await st()).turn; };
  for (const [what, go] of [["click the board when paused", () => p.mouse.click(...mid)]]) {
    const t = await pause();
    await go(); await expect(what, true);
    const now = (await st()).turn;
    if (now !== t && now !== t + 1) { bad++; console.log(`FAIL carried on from turn ${now}, not ${t}`); }
  }
  // paused on an earlier turn, a move key undoes back to that turn and moves from there (Mike)
  const from = await pause(); await p.keyboard.press("ArrowUp"); await p.waitForTimeout(80);
  const now = await p.evaluate(() => ({ mode: window.__tc.S.mode, n: window.__tc.S.game.tapes[window.__tc.S.game.live].length }));
  if (now.mode !== "play" || now.n !== from + 1) bad++;
  console.log(`${now.mode === "play" && now.n === from + 1 ? "ok  " : "FAIL"} move key when paused at turn ${from}: playing, ${now.n} presses in`);
  await p.keyboard.press("z"); await expect("undo", false);
  // looking back in a level you haven't solved: a click still brings you back to now
  await pause(); await p.mouse.click(...mid);
  const back = await st();
  if (back.on || back.turn !== null) bad++;
  console.log(`${back.turn === null ? "ok  " : "FAIL"} click the board when looking back, unsolved: back to now`);
  await b.close();
  process.exit(bad ? 1 : 0);
})();
