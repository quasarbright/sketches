// The buttons on a phone, and what comes after leaving the page: quick taps never select a button's text, a held button
// stops however the finger goes away, two thumbs don't stop each other, and sound gets a fresh start after the page was left.
// Also: undoing a trip through a portal walks you back out of it, and the replay never shows t=0 on a used portal.
// node touch.check.cjs <url>
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 386, height: 534 }, hasTouch: true, isMobile: true }), p = await c.newPage(); let bad = 0;
  const say = (name, ok, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "BAD ", name, more); };
  p.on("pageerror", (e) => { bad++; console.log(e.stack); });
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(300);
  const fresh = () => p.evaluate(() => __tc.playLevel(__tc.LEVELS.find((l) => l.id === "closing-time"))), waits = () => p.evaluate(() => __tc.S.game.tapes.flat().length);
  const cdp = await c.newCDPSession(p), at = async (a) => { const r = await p.locator(`.tc-pad [data-act=${a}]`).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
  await fresh(); const W = { ...await at("wait"), id: 1 };
  for (let i = 0; i < 8; i++) { await touch("touchStart", [W]); await touch("touchEnd", []); await p.waitForTimeout(40); }
  say("eight quick taps wait eight turns", await waits() === 8, await waits()); await p.waitForTimeout(700); say("and it isn't stuck down", await waits() === 8);
  say("no text selected, and it can't be", await p.evaluate(() => getSelection().toString() === "" && [...document.querySelectorAll("#bar .btn, #bar .btn *")].every((e) => getComputedStyle(e).userSelect === "none")));
  await touch("touchStart", [W]); await p.waitForTimeout(900); const held = await waits(); say("holding keeps waiting", held > 9, held);
  await touch("touchMove", [{ ...W, x: W.x - 160, y: W.y - 260 }]); await p.waitForTimeout(60); const slid = await waits(); await p.waitForTimeout(700); say("sliding off the button lets go", await waits() === slid, slid);
  for (const how of ["contextmenu", "blur", "touchcancel"]) {
    // the finger's end never arrives as a pointerup, only this does
    await fresh(); await p.evaluate(() => { const w = document.querySelector("[data-act=wait]"); w.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 77, button: 0, bubbles: true, cancelable: true })); });
    await p.waitForTimeout(500); await p.evaluate((h) => (h === "blur" ? window : document.querySelector("[data-act=wait]")).dispatchEvent(h === "touchcancel" ? new TouchEvent(h, { bubbles: true, touches: [] }) : new Event(h, { bubbles: true })), how);
    const n = await waits(); await p.waitForTimeout(700); say(`it lets go on ${how}`, n >= 2 && await waits() === n, n);
  }
  await touch("touchEnd", []); await fresh();
  await p.evaluate(() => { const ev = (t, a, id) => document.querySelector(`[data-act=${a}]`).dispatchEvent(new PointerEvent(t, { pointerId: id, button: 0, bubbles: true, cancelable: true })); ev("pointerdown", "up", 81); ev("pointerdown", "wait", 82); ev("pointerup", "up", 81); });
  await p.waitForTimeout(1100); const two = await waits(); await p.evaluate(() => document.querySelector("[data-act=wait]").dispatchEvent(new PointerEvent("pointerup", { pointerId: 82, bubbles: true })));
  say("lifting one thumb doesn't stop the other", two >= 4, two); await p.waitForTimeout(500); say("and lifting that one does", await waits() === two);
  // sound
  const sound = () => p.evaluate(() => __tcSound().context); say("sound runs after a tap", await sound() === "running", await sound());
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); say("leaving the page lets it go", await sound() === "none");
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); await touch("touchStart", [W]); await touch("touchEnd", []); await p.waitForTimeout(200);
  say("the first tap back starts it again", await sound() === "running", await sound());
  // portals, on a clock this script steps
  await p.evaluate(() => { let clk = performance.now(); performance.now = () => clk; const raf = requestAnimationFrame; let f = null; window.requestAnimationFrame = (g) => { f = g; return 0; }; window.tick = (ms) => { clk += ms; f?.(clk); }; return new Promise((r) => raf(() => raf(r))); });
  for (const id of ["closing-time", "relay", "ballast", "all-hands", "handoff"]) {
    const r = await p.evaluate((id) => {
      const S = __tc.S, lv = __tc.LEVELS.find((l) => l.id === id), L0 = () => S.L; __tc.playLevel(lv); const out = { jumps: 0, far: 0, t0: 0 };
      const you = () => S.drawn.find((d) => d.k === S.game.live), run = (n) => { for (let i = 0; i < n; i++) tick(16); };
      lv.solution.forEach((tape, n) => { for (const a of tape) { __tc.act(a); run(30); }
        if (n === lv.solution.length - 1) return;
        const p0 = you(); __tc.act("undo"); let last = p0; for (let i = 0; i < 30; i++) { tick(16); const q = you(); out.jumps = Math.max(out.jumps, Math.hypot(q.x - last.x, q.y - last.y)); last = q; }
        out.far = Math.max(out.far, Math.hypot(last.x - p0.x, last.y - p0.y)); __tc.act("redo"); run(40); });
      // the replay: every portal is open at first, and says t=0 (Mike)
      const c = document.getElementById("board").getContext("2d"), text = c.fillText.bind(c); c.fillText = (t, ...a) => { if (t === "t=0") out.t0++; return text(t, ...a); };
      if (S.mode !== "solved") out.unsolved = true; S.replay = { t0: performance.now(), laps: 0 }; out.short = 1; out.back = 0; let was = null;
      for (let i = 0; i < 4000 && S.replay.laps < 2; i++) { tick(16); const g = __tc.timeline(), full = g.end / g.last * (g.W - g.lab - g.rightPad), at = (g.px - g.lab) / full; out.short = Math.min(out.short, 1 - at); if (was != null && at < was - 1e-6) { out.back++; if (at > .001) out.tween = at; } was = at; } delete c.fillText; out.laps = S.replay.laps; return out;
    }, id);
    say(`${id}: undo walks you out of the portal`, !r.unsolved && r.far === 1 && r.jumps < .4, JSON.stringify(r)); say(`${id}: an open portal says t=0 in the replay`, r.t0 > 0 && r.laps === 2);
    say(`${id}: the replay's handle goes to the very end, then cuts back`, r.short < .012 && r.back >= 1 && r.tween == null, JSON.stringify([r.short, r.back, r.tween]));
  }
  // a past self's trail turns red from where you knock it off course, and undo takes that back
  const red = await p.evaluate(() => { const S = __tc.S, lv = __tc.LEVELS.find((l) => l.id === "ballast"), at = () => { const t = __tc.derived().live.frames.length - 1, q = __tc.knockedAt(0, t); return q === Infinity ? -1 : q - t; }; __tc.playLevel(lv); for (const a of lv.solution[0]) __tc.act(a); const out = [at()]; for (const a of ["down", "down", "wait", "undo"]) { __tc.act(a); out.push(at()); } return out; });
  say("the trail is red only while you stand in its way, and only past you", red[0] === -1 && red[1] === -1 && red[2] === -1 && red[3] > 5 && red[4] === -1, red.join());
  console.log(bad ? `FAIL: ${bad}` : "OK"); await b.close(); process.exit(bad ? 1 : 0);
})();
