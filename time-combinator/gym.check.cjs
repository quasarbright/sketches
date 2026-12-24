// The gym has everything: each scene plays through in the real game and ends the way it says, and every device a map can
// hold (found by trying every character on the engine), every sound the game can make (sound.js) and everything that can
// happen to a robot or the room (read off the engine's frames) is in at least one of them. So a new device, sound or
// effect fails this until it has a scene in gym/scenes.js. Then the gym's own controls, in both looks and at every size.
// node gym.check.cjs <url> [folder for pictures] [--write: list each scene's sounds in gym/sounds.js]
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), args = process.argv.slice(2).filter((a) => a !== "--write"), write = process.argv.includes("--write");
(async () => {
  const url = (args[0] || "http://localhost:8765/time-combinator/") + "gym/", pics = args[1], b = await chromium.launch(); let bad = 0;
  const say = (name, ok, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "BAD ", name, ok ? "" : typeof more === "string" ? more : JSON.stringify(more)); };
  const c = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await c.newPage();
  p.on("pageerror", (e) => { bad++; console.log("BAD ", e.stack); }); p.on("console", (m) => { if (m.type() === "error") { bad++; console.log("BAD  console:", m.text(), m.location().url); } });
  await p.goto(url); await p.waitForFunction(() => window.__gym?.stage?.ready);
  const before = await p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));

  const got = await p.evaluate(async () => {
    const { SCENES, Player } = __gym, { LEFT_OUT } = await import("./scenes.js"), { parseLevel } = await import("../engine.js"), out = [], games = {}, seen = { devices: new Set(), sounds: new Set(), happens: new Set() }, all = { sounds: new Set(), happens: new Set() };
    const box = document.createElement("div"); box.style.cssText = "position:fixed;left:0;top:0;width:400px;height:300px"; document.body.append(box);
    for (const s of SCENES) {
      const P = (games[s.next ?? ""] ??= await (async () => { const q = new Player(box, { muted: true, look: "dark" }); q.setHeld(true); await q.open(s.next); return q; })()), tc = P.w.__tc, live = !s.next;
      P.log = { sounds: new Set() }; P.play(s); let word = "", stuck = 0, n = 0;
      while (P.laps < 1 && n++ < 6000) {
        P.w.gym.tick(16); const S = tc.S, f = tc.frame(); if (P.laps) break;
        word = S.mode === "solved" ? "solved" : S.mode === "play" ? "" : P.w.document.querySelector(".tc-says").textContent;
        if (P.at === P.moves.length && S.mode === "play") stuck = S.game.live - (s.moves.split("-").length - s.moves.split("+").length);
        if (live) for (const [part, list] of [[f, seen.happens]]) {
          for (const c of part.copies) for (const [k, v] of Object.entries(c)) { if (typeof v === "boolean") { all.happens.add(k); if (v) list.add(k); } else if (k === "keys" || k === "batts") { all.happens.add(k); if (v) list.add(k); } }
          for (const [k, v] of Object.entries(part)) if (Array.isArray(v) && typeof v[0] === "boolean") { all.happens.add(k); if (v.some(Boolean)) list.add(k); }
        }
      }
      if (live) { for (const x of P.log.sounds) seen.sounds.add(x); for (const x of s.map.split("\n").filter((r) => !r.startsWith("@")).join("")) seen.devices.add(x); for (const x of Object.keys(P.sfx)) all.sounds.add(x); }
      out.push({ id: s.id, sounds: [...P.log.sounds].join(" "), ends: s.ends ?? "", word, stuck, over: P.laps >= 1, size: s.map.split("\n")[0].length });
    }
    for (const g of Object.values(games)) g.close(); box.remove();
    // every character the engine takes for something other than wall or bare floor
    const print = (ch) => { const L = parseLevel(`#${ch}#`); return JSON.stringify([L.tiles[1], L.color[1], L.belt[1], L.batts[1], L.keys[1], L.crates.length, L.start, L.goal, L.gateT[1]]); }, plain = [print("."), print("#")], devices = [];
    for (const [a, z] of [[33, 126], [0x2190, 0x21ff]]) for (let i = a; i <= z; i++) { const ch = String.fromCharCode(i); if (ch !== "@" && !plain.includes(print(ch))) devices.push(ch); }
    const missing = (list, have, skip) => [...list].filter((x) => !have.has(x) && !(x in skip)), stale = (have, skip) => Object.keys(skip).filter((x) => have.has(x));
    return { out, devices: devices.length, sounds: all.sounds.size, happens: all.happens.size, miss: { devices: missing(devices, seen.devices, LEFT_OUT.devices), sounds: missing(all.sounds, seen.sounds, LEFT_OUT.sounds), happens: missing(all.happens, seen.happens, LEFT_OUT.happens) }, stale: Object.keys(LEFT_OUT).flatMap((k) => stale(seen[k], LEFT_OUT[k])) };
  });
  const wrong = got.out.filter((o) => !o.over || o.stuck || (o.ends === "solved" || !o.ends ? o.word !== o.ends : !o.word.startsWith(o.ends)));
  say(`all ${got.out.length} scenes play through and end as they say`, !wrong.length, wrong);
  say("no two scenes share an id", new Set(got.out.map((o) => o.id)).size === got.out.length);
  say(`every one of the engine's ${got.devices} devices has a scene`, !got.miss.devices.length, got.miss.devices);
  say(`every one of the ${got.sounds} sounds is heard in one`, !got.miss.sounds.length, got.miss.sounds);
  say(`all ${got.happens} things that can happen happen in one`, !got.miss.happens.length, got.miss.happens);
  say("nothing that's left out is there after all", !got.stale.length, got.stale);
  say("your solves and settings are untouched", before === await p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())));

  const file = path.join(__dirname, "gym/sounds.js"), list = "// The sounds of each scene, in the order they're first heard. Made by gym.check.cjs --write\nexport const SOUNDS = " + JSON.stringify(Object.fromEntries(got.out.map((o) => [o.id, o.sounds])), null, 2) + ";\n";
  if (write) fs.writeFileSync(file, list);
  say("sounds.js lists every scene's sounds (if not, run this with --write)", fs.readFileSync(file, "utf8") === list);

  // the wall and the big view
  const now = () => p.evaluate(() => { const g = __gym.stage.w.gym; return { t: g.now(), rate: g.rate, held: g.held, paused: g.paused, id: __gym.stage.scene?.id, muted: __gym.stage.w.localStorage.getItem("tc:muted"), look: __gym.stage.w.document.documentElement.dataset.look }; });
  const running = () => p.$$eval("#groups .card", (l) => l.filter((x) => { const q = __gym.cards.get(x).player; return q?.ready && !q.w.gym.held; }).map((x) => x.dataset.id));
  await p.waitForFunction(() => [...__gym.cards.values()].filter((c) => c.seen).every((c) => c.player?.ready), null, { timeout: 30000 });
  const run = await running(); say("the cards you can see are playing, and only those", run.length > 5 && run.length < 25, run);
  await p.click('.card[data-id="portal"]'); let s = await now(); say("a card opens big, with its scene", s.id === "portal" && !s.held && p.url().endsWith("#portal"), s);
  say("and the wall stands still meanwhile", !(await running()).length);
  say("it says which group it's in, and lists its sounds from the start", await p.evaluate(() => document.getElementById("b-group").textContent === "Portal" && ["step", "portal", "back"].every((n) => document.querySelector(`#b-sounds [data-n="${n}"]`))));
  say("the click let it make sound", await p.evaluate(() => __gym.stage.w.__tcSound().context) === "running");
  await p.keyboard.press(" "); const a = await now(); await p.waitForTimeout(200); s = await now(); say("Space pauses", s.paused && s.t === a.t);
  await p.keyboard.press("."); const one = (await now()).t - s.t; say("the period goes one frame on", Math.abs(one - 1000 / 60) < .01, one);
  await p.keyboard.press(" "); await p.click('[data-r="0.25"]'); const t0 = await p.evaluate(() => [__gym.stage.w.gym.now(), Date.now()]); await p.waitForTimeout(1200); const t1 = await p.evaluate(() => [__gym.stage.w.gym.now(), Date.now()]);
  const pace = (t1[0] - t0[0]) / (t1[1] - t0[1]); say("a quarter speed is slower", pace > .1 && pace < .3, pace);
  await p.keyboard.press("ArrowRight"); s = await now(); say("the arrow goes to the next one, at the same speed", s.id === "portal-battery" && s.rate === .25, s);
  await p.keyboard.press("l"); s = await now(); say("L turns the lights on everywhere", s.look === "bright" && await p.evaluate(() => document.documentElement.dataset.look) === "bright"); await p.keyboard.press("l");
  await p.keyboard.press("m"); say("M turns the sound off", (await now()).muted === "1"); await p.keyboard.press("m");
  await p.keyboard.press("Escape"); say("Escape goes back to the wall", !(await p.evaluate(() => document.body.classList.contains("open"))) && !p.url().includes("#")); say("which plays on", await p.waitForFunction(() => { const l = [...__gym.cards.values()].filter((c) => c.seen); return l.length > 2 && l.every((c) => c.player?.ready && !c.player.w.gym.held); }, null, { timeout: 20000 }).then(() => true, () => false));
  const isOpen = () => p.evaluate(() => document.body.classList.contains("open")), far = await p.evaluate(() => { document.querySelector('.card[data-id="exit"]').scrollIntoView(); return scrollY; });
  await p.click('.card[data-id="exit"]'); await p.click("#b-next"); await p.goBack(); await p.waitForTimeout(300); say("the browser's Back goes to the wall, where you were", !(await isOpen()) && p.url() === url && Math.abs(await p.evaluate(() => scrollY) - far) < 5, p.url());
  await p.goForward(); await p.waitForTimeout(300); say("and Forward opens the scene again", (await isOpen()) && p.url().endsWith("#exit-battery"), p.url()); await p.keyboard.press("Escape"); await p.waitForTimeout(300); say("Escape after that too", !(await isOpen()) && p.url() === url, p.url());
  await p.fill("#find", "undo"); say("a search for undo finds it", await p.isVisible('.card[data-id="undo"]')); await p.fill("#find", "locker"); say("search", (await p.$$eval(".card", (l) => l.filter((x) => x.offsetParent).map((x) => x.dataset.id))).every((i) => i.startsWith("locker"))); await p.fill("#find", "zzz"); say("nothing found says so", await p.isVisible("#none")); await p.fill("#find", "");
  await p.goto(url + "#goo"); await p.reload(); await p.waitForFunction(() => __gym.stage?.ready && __gym.stage.scene?.id === "goo"); say("a link opens a scene", true); await p.click("#b-close"); say("and its way back is the wall, not another page", !(await isOpen()) && p.url() === url, p.url());

  // three pages at a time
  const sizes = [[386, 534], [375, 667], [669, 755], [871, 553], [1280, 800], [2560, 1300]], fits = async (p, w, h, look) => {
    await p.setViewportSize({ width: w, height: h }); await p.goto(url); await p.evaluate((l) => localStorage.setItem("tc:look", l), look); await p.reload();
    await p.waitForFunction(() => __gym?.stage?.ready && [...__gym.cards.values()].filter((c) => c.seen).every((c) => c.player?.ready), null, { timeout: 30000 }); await p.waitForTimeout(1200);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth); if (pics) await p.screenshot({ path: `${pics}/wall-${w}-${look}.png` });
    await p.click('.card[data-id="shove"]'); await p.waitForTimeout(3200);
    const r = await p.evaluate(() => { const e = [...document.querySelectorAll("#big button, #big h2, #view")].map((x) => [x.id || x.textContent, x.getBoundingClientRect()]).filter(([, q]) => q.width); const bar = [...document.querySelectorAll(".controls > .btn, .speeds .btn")].map((x) => x.getBoundingClientRect().height); return { out: e.filter(([, q]) => q.left < -1 || q.right > innerWidth + 1 || q.top < -1 || q.bottom > innerHeight + 1).map(([n]) => n), heights: new Set(bar).size, view: document.getElementById("view").offsetHeight / innerHeight }; });
    // every scene, for its own words and sounds
    if (look === "dark") { const over = await p.evaluate(() => { const bad = []; for (const s of __gym.SCENES) { __gym.show(s.id); const out = [...document.querySelectorAll("#big, #big button, #big h2, #b-note, #view")].filter((x) => { const q = x.getBoundingClientRect(); return q.width && (q.left < -.5 || q.right > innerWidth + .5 || q.bottom > innerHeight + .5); }), v = document.getElementById("view").offsetHeight / innerHeight; if (out.length || v < .4) bad.push([s.id, out.map((x) => x.id || x.textContent), +v.toFixed(2)]); } return bad; }); say(`and so does each of the scenes at ${w}×${h}`, !over.length, over); await p.evaluate(() => __gym.show("shove")); }
    say(`fits at ${w}×${h}, ${look}`, !wide && !r.out.length && r.heights === 1 && r.view > .4, { wide, ...r }); if (pics) await p.screenshot({ path: `${pics}/big-${w}-${look}.png` });
  };
  await p.close();
  await Promise.all([0, 1, 2].map(async (n) => { const q = await (await b.newContext()).newPage(); q.on("pageerror", (e) => { bad++; console.log("BAD ", e.stack); }); for (const [w, h] of sizes.filter((_, i) => i % 3 === n)) for (const look of ["dark", "bright"]) await fits(q, w, h, look); }));
  await b.close(); console.log(bad ? `${bad} BAD` : "all good"); process.exit(bad ? 1 : 0);
})();
