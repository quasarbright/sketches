// The level filters behind ?dev: off for players, remembered once on, every filter shows exactly the levels that have it,
// filters add up, search, Escape, and the whole bar fits at every size in both looks. node dev.check.cjs <url>
const { chromium } = require("playwright");
(async () => {
  const url = process.argv[2] || "http://localhost:8765/time-combinator/", b = await chromium.launch(); let bad = 0;
  const say = (name, ok, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "BAD ", name, ok ? "" : more); };
  const c = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await c.newPage(), got = [];
  p.on("pageerror", (e) => { bad++; console.log(e.stack); }); p.on("request", (q) => got.push(q.url()));
  const open = async (q) => { await p.goto(url + q); await p.waitForFunction(() => window.__tc); await p.click("#t-levels"); await p.waitForTimeout(200); };
  const names = () => p.$$eval("#chapters .tc-lv", (l) => l.filter((x) => x.offsetParent).map((x) => x.dataset.id)), clear = () => p.click("text=Clear all");
  await open(""); const all = await names();
  say("players see no filters, and the spoilers aren't loaded", !(await p.$(".dev-bar")) && !got.some((u) => u.includes("concepts")));
  await open("?dev"); say("?dev shows them, with every level", !!(await p.$(".dev-bar")) && (await names()).length === all.length);
  await open(""); say("and it's remembered", !!(await p.$(".dev-bar")));
  const want = await p.evaluate(async () => { const g = await import("./concepts.mjs"); return Object.keys(g.CONCEPTS).map((k) => [k, g.isDevice(k) ? "device" : "concept", __tc.LEVELS.filter((l) => g.conceptsOf(l).includes(k)).map((l) => l.id)]).filter(([, , ids]) => ids.length); }); // (shelved levels leave some with none)
  const wrong = [];
  for (const [k, kind, ids] of want) { await p.selectOption(`[data-kind=${kind}]`, k); if ((await names()).join() !== ids.join()) wrong.push(k); await clear(); }
  say(`each of the ${want.length} filters shows exactly its levels`, !wrong.length, wrong);
  await p.selectOption("[data-kind=device]", "belt"); await p.selectOption("[data-kind=concept]", "three selves");
  const both = want.find((w) => w[0] === "belt")[2].filter((i) => want.find((w) => w[0] === "three selves")[2].includes(i));
  say("two filters show what has both", (await names()).join() === both.join()); await p.click('[aria-label="Remove belt"]');
  say("taking one off widens it again", (await names()).length === want.find((w) => w[0] === "three selves")[2].length); await clear();
  for (const [q, id] of [["blink", "blink"], ["3-2", "blink"], ["RELAY", "relay"], ["currents crate", "parcel"], ["locker", "borrow"]]) { await p.fill(".dev-bar input", q); say(`search "${q}"`, (await names()).includes(id) && (await names()).length < 20, await names()); }
  await p.fill(".dev-bar input", "zzz"); say("nothing found says so", (await p.textContent(".dev-on")).includes("No levels match"));
  await p.press(".dev-bar input", "Escape"); say("Escape empties the search and stays", (await names()).length === all.length && await p.evaluate(() => __tc.S.screen) === "levels");
  await p.fill(".dev-bar input", "locker"); await p.click('.tc-lv[data-id="borrow"]'); say("a found level opens", await p.evaluate(() => __tc.S.levelId) === "borrow");
  await p.keyboard.press("Escape"); await p.waitForTimeout(200); say("the search is still there on the way back", (await names()).length < 20); await clear();
  say("the small maps are drawn", await p.$$eval("#chapters canvas", (l) => l.every((x) => x.width > 100 && x.getContext("2d").getImageData(x.width / 2 - 20, x.height / 2 - 20, 40, 40).data.some((v) => v))));
  for (const [w, h] of [[386, 534], [375, 667], [669, 755], [871, 553], [1280, 800], [2560, 1300]]) for (const look of ["dark", "bright"]) {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate((l) => localStorage.setItem("tc:look", l), look); await open("");
    await p.selectOption("[data-kind=concept]", "a middle self helps the first one, who helps you");
    const r = await p.evaluate(() => { const box = document.querySelector(".tc-levels-card").getBoundingClientRect(), e = [...document.querySelectorAll(".dev-bar *:not(option)")].map((x) => x.getBoundingClientRect()), hs = new Set([...document.querySelectorAll(".dev-row > *")].map((x) => x.getBoundingClientRect().height)); return { in: e.every((x) => x.left >= box.left - 1 && x.right <= box.right + 1), hs: hs.size, cut: [...document.querySelectorAll(".dev-on *")].some((x) => x.scrollHeight > x.clientHeight + 1 && x.clientHeight), over: document.querySelector("#levels-screen").scrollWidth > innerWidth }; });
    say(`fits at ${w}×${h}, ${look}`, r.in && r.hs === 1 && !r.over && !r.cut, r); if (process.argv[3]) await p.screenshot({ path: `${process.argv[3]}/${w}-${look}.png` });
  }
  await open("?dev=0"); await open(""); say("?dev=0 turns it off for good", !(await p.$(".dev-bar")));
  await b.close(); console.log(bad ? `${bad} BAD` : "all good"); process.exit(bad ? 1 : 0);
})();
