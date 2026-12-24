// node time-combinator/locker.check.cjs <page url>
// Mike: once you've taken a locker's battery and gone back, it's an empty table, never a battery and never the wavy portal.
// In every level with a locker it plays the first life of the solution, goes back, and looks at the locker's square on the
// canvas: from the first frame at t=0 until the past self comes for it, and right after undoing the trip, when it's goo.
// With another portal still to go, the portal opens on the table two turns before they take a battery nobody has put back.
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1000, height: 900 } }), errs = [];
  let bad = 0; const ok = (what, fine, more = "") => { console.log(`${fine ? "ok  " : "BAD "} ${what}${fine ? "" : " " + more}`); if (!fine) bad++; };
  p.on("pageerror", (e) => errs.push(e.message));
  await p.clock.install();
  await p.goto(process.argv[2]); await p.clock.runFor(1500);
  const act = async (a, ms = 400) => { await p.evaluate((a) => __tc.act(a), a); if (ms) await p.clock.runFor(ms); };
  // how much of the locker's square is the bright green of a battery's charge or of the portal's rim
  const look = () => p.evaluate(() => {
    const { S } = __tc, c = document.getElementById("board"), i = S.L.tiles.indexOf("locker"), s = c.width / S.L.w, f = __tc.frame();
    const x = i % S.L.w, y = Math.floor(i / S.L.w), px = c.getContext("2d").getImageData(Math.round((x + .1) * s), Math.round((y + .1) * s), Math.round(.8 * s), Math.round(.8 * s)).data;
    let n = 0; for (let k = 0; k < px.length; k += 4) if (px[k + 1] > 165 && px[k + 1] - px[k] > 60 && px[k + 1] - px[k + 2] > 90) n++;
    const o = __tc.derived().expected?.opens.find((o) => o.i === i && o.owed), due = !!o && f.t >= o.t - 2 && S.game.live < S.L.pins.length;
    return { due, offer: f.offer[i], bright: n / (px.length / 4), t: f.t, live: S.game.live, stood: f.copies.some((q) => q.here && q.pos === i), full: f.locker[i], shut: f.closed[i] };
  });
  const levels = await p.evaluate(() => __tc.LEVELS.filter((l) => l.map.includes("J") && l.solution).map((l) => [l.id, l.solution[0]]));
  ok("there are levels with a locker", levels.length > 0);
  for (const [id, tape] of levels) {
    await p.evaluate((id) => __tc.playLevel(__tc.LEVELS.find((l) => l.id === id), true), id); await p.clock.runFor(1500);
    ok(`${id}: it starts out bright`, (await look()).bright > .1);
    let undid = null;
    for (const a of tape.slice(0, -1)) {
      await act(a); if (undid != null || !(await look()).shut) continue;
      await p.keyboard.press("z"); undid = []; await p.clock.runFor(240); for (let k = 0; k < 12; k++) { await p.clock.runFor(33); const q = await look(); if (q.offer && !q.stood) undid.push(q.bright); }
      await p.keyboard.press("Shift+z"); await p.clock.runFor(700);
    }
    ok(`${id}: undoing the pickup puts the portal straight back, never a battery on goo`, undid?.length > 5 && Math.max(...undid) - Math.min(...undid) < .04, `it changes: ${undid?.map((q) => (q * 100).toFixed(0)).join(" ")}% bright`);
    await act(tape.at(-1), 0);
    let worst = 0, at = "", n = 0, opened = null; const see = async () => { const q = await look(); if (q.live !== 1 || q.stood || q.full || q.shut) return false; if (q.due) { opened = Math.max(opened ?? 0, q.bright); return true; } n++; if (q.bright > worst) { worst = q.bright; at = `t=${q.t}`; } return true; };
    for (let k = 0; k < 40; k++) { await p.clock.runFor(33); await see(); }
    await p.keyboard.press("z"); let undone = 0; for (let k = 0; k < 20; k++) { await p.clock.runFor(33); const q = await look(); if (q.live === 0 && !q.stood) undone = Math.max(undone, q.bright); }
    ok(`${id}: undoing the trip shows goo, not the portal`, undone < .01, `${(undone * 100).toFixed(1)}% bright`);
    await p.keyboard.press("Shift+z"); await p.clock.runFor(1200);
    for (let k = 0; k < 40 && await see(); k++) await act("wait");
    ok(`${id}: an empty table once you've gone back (${n} looks)`, n > 20 && worst < .01, `${(worst * 100).toFixed(1)}% bright at ${at}`);
    if (opened != null) ok(`${id}: the portal opens on it for a past self you haven't paid back`, opened > .1, `${(opened * 100).toFixed(1)}% bright`);
  }
  ok("no errors", !errs.length, errs.join("; "));
  console.log(bad ? `${bad} BAD` : "OK: a locker you've taken from is an empty table"); await b.close(); process.exit(bad ? 1 : 0);
})();
