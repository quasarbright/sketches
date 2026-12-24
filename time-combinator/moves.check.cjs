// The header's copy button: what it copies, at any moment, plays back to the same place, in the page (its link) and in
// tools/moves.mjs. node moves.check.cjs <url>
const { chromium } = require("playwright"), { execFileSync } = require("child_process");
(async () => {
  const url = process.argv[2] || "http://localhost:8765/time-combinator/", b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1100, height: 760 }, permissions: ["clipboard-read", "clipboard-write"] }), p = await ctx.newPage();
  let bad = 0; const say = (what, ok, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "BAD ", what, ok ? "" : more); };
  p.on("pageerror", (e) => { bad++; console.log(e.stack); });
  await p.goto(url + (url.includes("?") ? "&" : "?") + "copy"); await p.waitForFunction(() => window.__tc); await p.waitForTimeout(400);
  const copy = async (how) => { await p.evaluate(() => navigator.clipboard.writeText("nothing")); how ? await p.keyboard.press(how) : await p.click("#copy-moves"); await p.waitForTimeout(80); return p.evaluate(() => navigator.clipboard.readText()); };
  const state = (q) => q.evaluate(() => { const S = __tc.S; return { mode: S.mode, tapes: S.game.tapes, live: S.game.live, map: S.L.tiles.join() }; });
  const again = async (what, text) => {
    const was = await state(p), link = text.match(/https?:\S+/)?.[0], q = await ctx.newPage(); q.on("pageerror", (e) => { bad++; console.log(e.stack); });
    say(`${what}: has a link`, !!link, text); if (!link) return; await q.goto(link); await q.waitForFunction(() => window.__tc); await q.waitForTimeout(300);
    const now = await state(q); say(`${what}: the link plays to the same place`, JSON.stringify(now) === JSON.stringify(was), JSON.stringify([was, now])); await q.close();
    const plain = text.replace(/https?:\S+/, ""), run = (t) => execFileSync("node", [__dirname + "/tools/moves.mjs"], { input: t }).toString().trim().split("\n").at(-1), ends = [run(text), run(plain)], want = { play: "still playing", solved: "solved", paradox: "paradox", fail: "crushed" }[was.mode];
    say(`${what}: so does the tool, with and without the link`, ends.every((e) => e.startsWith("end: " + want)), ends.join(" | "));
  };
  const play = (id, cut, extra = []) => p.evaluate(async ([id, cut, extra]) => { const lv = __tc.LEVELS.find((l) => l.id === id); __tc.playLevel(lv); for (const a of [...lv.solution.flat().slice(0, cut), ...extra]) { __tc.act(a); await new Promise((r) => setTimeout(r, 25)); } }, [id, cut, extra]);
  await play("low-tide", 0); say("nothing pressed yet: copies the level", (await copy()).includes("My moves (0")); say("says so", await p.evaluate(() => /Copied the level/.test(document.querySelector("#copy-moves").textContent)));
  await play("low-tide", 14); await again("mid-level", await copy()); await again("with C", await copy("c"));
  await play("low-tide", 99); await again("solved", await copy());
  await play("closing-time", 99, []); await play("closing-time", 12, ["undo", "undo", "right"]); await again("after undo", await copy());
  // a paradox: block the way your past self took
  let hit = null; for (const [id, cut] of [["threshold", 0], ["one-plate", 0], ["paperweight", 0], ["two-plates", 0], ["closing-time", 0]]) {
    hit = await p.evaluate(async (id) => { const lv = __tc.LEVELS.find((l) => l.id === id), first = lv.solution[0]; for (let seed = 1; seed < 60; seed++) { let x = seed; __tc.playLevel(lv); for (const a of first) __tc.act(a); for (let i = 0; i < 40 && __tc.S.mode === "play"; i++) { x = (x * 1103515245 + 12345) % 2147483648; __tc.act(["up", "down", "left", "right", "wait"][(x >> 8) % 5]); } if (__tc.S.mode === "paradox") return id; } return null; }, id); if (hit) break; }
  say("found a paradox to copy", !!hit); if (hit) await again(`paradox in ${hit}`, await copy());
  const two = await p.evaluate(() => __tc.LEVELS.find((l) => l.map.split("S").length > 2)?.id); if (two) { await play(two, 6); await again("two rooms", await copy()); }
  await p.evaluate(() => __tc.S.L && document.querySelector("#edit-level").click()); say("not in the editor", await p.isHidden("#copy-moves"));
  console.log(bad ? `FAIL: ${bad}` : "OK"); await b.close(); process.exit(bad ? 1 : 0);
})();
