// Every level and screen has its own address: opening it, refreshing, back and forward, the editor, and the old links.
// node address.check.cjs <url>
const { chromium } = require("playwright");
(async () => {
  const url = process.argv[2] || "http://localhost:8765/time-combinator/", b = await chromium.launch(); let bad = 0;
  const say = (name, ok, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "BAD ", name, ok ? "" : JSON.stringify(more)); };
  const fresh = async () => { const c = await b.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] }), p = await c.newPage(); p.on("pageerror", (e) => { bad++; console.log(e.stack); }); p.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(url)) { bad++; console.log("BAD ", r.status(), r.url()); } }); return p; };
  const ready = async (p) => { await p.waitForFunction(() => window.__tc && !location.search.includes("go=")); await p.waitForTimeout(60); };
  const open = async (p, path) => { await p.goto(url + path, { waitUntil: "commit" }); await ready(p); };
  // where the address says we are, and where the game is
  const at = (p) => p.evaluate((u) => { const S = __tc.S; return `${location.href.slice(u.length).replace(/z=[\w-]+/, "z")} ${S.screen ?? (S.editing ? "edit " : "play ") + S.levelId}`; }, url);
  const is = async (p, name, want) => { await p.waitForTimeout(120); const got = await at(p); say(`${name}: ${want}`, got === want, got); };
  const move = async (p, way) => { await p.evaluate((w) => history[w](), way).catch(() => {}); /* it may load a page */ await p.waitForTimeout(250); await ready(p); };

  const { slugOf } = await import("./pages.js"), { LEVELS } = await import("./levels.js"), { DOUBLES } = await import("./doubles.js"), { SHAPES } = await import("./shapes.js");
  const todo = [...LEVELS.map((l) => [l, ""]), ...DOUBLES.map((l) => [l, "?doubles"]), ...SHAPES.map((l) => [l, "?shapes"])], wrong = [], count = todo.length;
  await Promise.all([1, 2, 3, 4].map(async () => { const p = await fresh(); for (let t; (t = todo.shift());) { const [l, q] = t; await open(p, slugOf(l) + q); const got = await at(p), title = await p.title(); if (got !== `${slugOf(l)}${q} play ${l.id}` || title !== `${l.name} · Time Combinator`) wrong.push([got, title]); } await p.context().close(); }));
  say(`each of the ${count} levels opens at its address`, !wrong.length, wrong);

  const p = await fresh();
  await open(p, ""); await is(p, "title", " title");
  await p.click("#t-levels"); await is(p, "level list", "levels levels"); say("its tab title", await p.title() === "Levels · Time Combinator", await p.title());
  await p.click('.tc-lv[data-id="borrow"]'); await is(p, "a level", "borrow play borrow");
  await p.click("#edit-level"); await is(p, "its editor", "editor#borrow edit borrow");
  await p.reload(); await ready(p); await is(p, "refresh in the editor", "editor#borrow edit borrow");
  await p.click("#play-it"); await is(p, "back to playing", "borrow play borrow");
  await p.reload(); await ready(p); await is(p, "refresh in a level", "borrow play borrow");
  await move(p, "back"); await is(p, "back", "editor#borrow edit borrow");
  await move(p, "back"); await is(p, "back", "borrow play borrow");
  await move(p, "back"); await is(p, "back", "levels levels");
  await move(p, "back"); await is(p, "back", " title");
  await move(p, "forward"); await move(p, "forward"); await is(p, "forward twice", "borrow play borrow");
  await p.keyboard.press("Escape"); await is(p, "Escape", "levels levels"); await p.keyboard.press("Escape"); await is(p, "Escape", " title");

  // solving goes on to the next level's address; a beaten level opens on its solve
  await open(p, "head-start"); const n0 = await p.evaluate(() => history.length);
  await p.evaluate(() => { const l = __tc.LEVELS[0]; for (const a of l.solution.flat()) __tc.act(a); }); await p.waitForTimeout(900); await p.keyboard.press("Enter");
  await is(p, "next level", "closing-time play closing-time"); say("one step in the history", await p.evaluate(() => history.length) === n0 + 1);
  await move(p, "back"); await is(p, "back to the beaten one", "head-start play head-start"); say("on its solve", await p.evaluate(() => __tc.S.mode) === "solved");

  // your own level
  await open(p, ""); await p.click("#t-editor"); await is(p, "your own level", "editor#z edit custom");
  const paint = () => p.evaluate(() => { document.querySelector('[data-size="w+"]').click(); }), wide = () => p.evaluate(() => __tc.S.L.w), len = await p.evaluate(() => history.length);
  const w = await wide(); await paint(); await paint(); await is(p, "after edits", "editor#z edit custom"); say("edits add nothing to the history", await p.evaluate(() => history.length) === len);
  await p.reload(); await ready(p); await is(p, "refresh keeps it", "editor#z edit custom"); say("with the edits", await wide() === w + 2);
  await p.click("#play-it"); await is(p, "playing it", "#z play custom"); await p.reload(); await ready(p); await is(p, "refresh while playing it", "#z play custom");
  await p.click("#edit-level"); await paint(); await p.waitForTimeout(150); await move(p, "back"); await move(p, "back"); await is(p, "back to the editor", "editor#z edit custom"); say("never an older version of it", await wide() === w + 3, await wide());
  const mine = await p.evaluate(() => localStorage.getItem("tc:custom")), link = await p.evaluate(async () => { document.getElementById("share").click(); await new Promise((r) => setTimeout(r, 200)); return location.href; });

  // somebody else's
  const q = await fresh(); await q.addInitScript(() => location.protocol !== "about:" && (localStorage.getItem("tc:custom") ?? localStorage.setItem("tc:custom", "#####\n#S.G#\n#####")));
  const shared = url + "#" + link.split("#")[1] + "&turns=7", own = () => q.evaluate(() => localStorage.getItem("tc:custom"));
  await q.goto(shared); await ready(q); await is(q, "a shared level", "#z&turns=7 play custom"); say("with its loop to beat, by its own name", await q.evaluate(() => __tc.S.par === 7 && __tc.S.name === "Shared level")); say("yours is untouched", (await own()).length === 17);
  await q.click("#edit-level"); await is(q, "looking at it in the editor", "editor#z&turns=7 edit custom"); await q.reload(); await ready(q); say("still untouched after a refresh", (await own()).length === 17 && await q.evaluate(() => __tc.S.editing && __tc.S.name === "Shared level"));
  await move(q, "back"); await is(q, "and back", "#z&turns=7 play custom"); say("it's theirs again", await q.evaluate((m) => __tc.levelForChat().includes(m), mine));
  await q.goto("about:blank"); await q.goto(link); await ready(q); say("a link to somebody's editor leaves yours alone", (await own()).length === 17);
  await open(q, "borrow?dev"); await is(q, "?dev stays", "borrow?dev play borrow"); await q.keyboard.press("ArrowRight"); await q.click("#copy-moves"); await q.waitForTimeout(200);
  const moves = (await q.evaluate(() => navigator.clipboard.readText())).match(/https?:\S+/)?.[0] ?? "";
  say("a moves link starts at the game", moves.startsWith(url + "#z="), moves); await q.goto("about:blank"); await q.goto(moves); await ready(q); say("and plays them", await q.evaluate(() => __tc.S.name === "Borrow" && __tc.S.game.tapes.flat().length === 1));
  await open(q, "levels?all"); await is(q, "?all stays", "levels?all levels"); await open(q, "?go=long-gone"); await is(q, "a level that's gone", "levels levels");
  await open(q, "double-vision"); await is(q, "a shelved level without ?doubles", "levels levels");
  await b.close(); console.log(bad ? `${bad} BAD` : "all good"); process.exit(bad ? 1 : 0);
})();
