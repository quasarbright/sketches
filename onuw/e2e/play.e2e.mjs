// Browser tests: real pages talking over BroadcastChannel (?net=local), short night steps (?fast).
// Run with `npm run e2e` from onuw/. Needs Playwright with Chromium installed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");   // sketches/, for ../shared
const TYPES = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

let server, base, browser;

before(async () => {
  server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}/onuw/index.html`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

// ---- helpers

// The tests open several players as tabs of one browser, so turn on "Each tab is a different player".
const tabsArePlayers = (ctx) => ctx.addInitScript(() => {
  if (!localStorage.getItem("onuw:settings")) localStorage.setItem("onuw:settings", JSON.stringify({ tabsArePlayers: true }));
});

async function newTable(names, { watchers = [] } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await tabsArePlayers(ctx);
  const errors = [];
  const open = async () => {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    return p;
  };
  const host = await open();
  await createAs(host, names[0]);
  const code = await host.evaluate(() => window.__onuw.view.code);
  const pages = [host];
  const join = async (name, as = "player") => {
    const p = await open();
    await p.goto(`${base}?room=${code}&net=local&fast`);
    await p.fill("#name-input", name);
    await p.click(`button[data-as=${as}]`);
    await p.waitForFunction(() => window.__onuw.view?.phase);
    return p;
  };
  for (const n of names.slice(1)) pages.push(await join(n));
  const specs = [];
  for (const n of watchers) specs.push(await join(n, "spectator"));
  return { ctx, host, pages, specs, code, errors, join };
}

// Create a room from the home page, then type your name in the lobby, the way a host does.
async function createAs(p, name) {
  await p.goto(`${base}?net=local&fast`);
  await p.click("button[type=submit]");
  await p.waitForFunction(() => window.__onuw.view?.code);
  await p.fill("[data-form=firstname] #name-input", name);
  await p.click("[data-form=firstname] button[type=submit]");
  await p.waitForFunction((n) => window.__onuw.view.players[0]?.name === n, name);
}

const view = (p) => p.evaluate(() => window.__onuw.view);

async function flipToLook(p) {
  await p.click("[data-flip=deal] .ms-turner");
  await p.waitForFunction(() => !document.querySelector("[data-act=ready]")?.disabled);
}

async function dealAndReady(pages) {
  for (const p of pages) { await flipToLook(p); await p.click("[data-act=ready]"); }
  await pages[0].waitForFunction(() => window.__onuw.view.phase === "night");
}

// Plays the night: every actor confirms its first legal choice, or skips.
async function playNight(host, pages) {
  for (let t = 0; t < 300; t++) {
    if ((await view(host)).phase !== "night") return;
    for (const p of pages) {
      const pr = await p.evaluate(() => { const g = window.__onuw.view?.game; return g?.prompt && !g.prompt.done ? g.prompt : null; });
      if (!pr) continue;
      // a result still open (the Doppelganger's copy, before its second turn) hides the next prompt
      if (await p.locator("[data-act=result-ok]").count()) { await p.click("[data-act=result-ok]").catch(() => {}); continue; }
      if (pr.kind === "center1") await p.click('[data-center="0"]');
      if (pr.kind === "player" || pr.kind === "spare") await p.locator("[data-target]").first().click();
      if (pr.kind === "two") { await p.locator("[data-target]").nth(0).click(); await p.locator("[data-target]").nth(1).click(); }
      if (pr.kind === "seer") { await p.click('[data-center="0"]'); await p.click('[data-center="1"]'); }
      await p.click("[data-act=confirm]", { timeout: 3000 }).catch(() => p.click("[data-act=skip]", { timeout: 1000 }).catch(() => {}));
    }
    await host.waitForTimeout(100);
  }
  throw new Error("night never ended");
}

async function toResults(host, pages) {
  for (const p of pages) await p.click("[data-act=dayready]");
  await host.waitForFunction(() => window.__onuw.view.phase === "vote");
  const ids = (await view(host)).game.seats;
  for (let i = 0; i < pages.length; i++) {
    const me = (await view(pages[i])).you;
    await pages[i].click(`[data-vote="${ids.find((id) => id !== me)}"]`);
    await pages[i].click("[data-act=submit-vote]");
  }
  await host.waitForFunction(() => window.__onuw.view.phase === "results");
}

// ---- tests

test("a full game from lobby to results, with no console errors", async () => {
  const t = await newTable(["Mike", "Ana", "Ben", "Cleo"]);
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  await playNight(t.host, t.pages);
  assert.equal((await view(t.host)).phase, "day");
  await toResults(t.host, t.pages);
  assert.match(await t.host.locator("main").innerText(), /\bwins?\b/i);
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
});

test("your card is face down until you tap it, and stays face up until you tap it again", async () => {
  const t = await newTable(["Mike", "Ana", "Ben"]);
  await t.host.click("[data-act=start]");
  const p = t.pages[1];
  const faceUp = () => p.locator("[data-flip=deal] .ms-turner .is-front").isVisible();
  const notes = () => p.locator(".ms-after-peek").isVisible();
  assert.equal(await faceUp(), false);
  assert.equal(await notes(), false);
  assert.equal(await p.locator("[data-act=ready]").isDisabled(), true);
  await flipToLook(p);
  await p.waitForTimeout(300);
  assert.equal(await faceUp(), true);
  assert.equal(await notes(), true);
  // left alone, it stays face up
  await p.waitForTimeout(5000);
  assert.equal(await faceUp(), true);
  // a tap turns it back over
  await p.click("[data-flip=deal] .ms-turner");
  await p.waitForTimeout(600);
  assert.equal(await faceUp(), false);
  assert.equal(await notes(), false);   // the role's text goes face down with the card
  assert.equal(await p.locator("[data-act=ready]").isDisabled(), false);   // having looked once is enough
  await t.ctx.close();
});

test("a spectator who joins in the lobby watches: not dealt in, sees every card and the night log", async () => {
  const t = await newTable(["Mike", "Ana", "Ben"], { watchers: ["Wes"] });
  const w = t.specs[0];
  assert.match(await t.host.locator("main").innerText(), /Watching/);
  await t.host.click("[data-act=start]");
  await w.waitForSelector(".ms-spec-banner");
  assert.match(await w.locator(".ms-spec-banner").innerText(), /spectator/i);
  const wv = await view(w);
  assert.equal(wv.game.seats.length, 3);
  assert.ok(!wv.game.seats.includes(wv.you));
  assert.equal(await w.locator(".ms-spec-seat").count(), 3);
  await dealAndReady(t.pages);
  await playNight(t.host, t.pages);
  const omni = (await view(w)).game.omni;
  assert.ok(omni.log.length > 0);
  assert.equal(await w.locator(".ms-log .ms-ep-one").count(), omni.log.length, "one line and picture per log entry");
  // players never get the spectator's view
  for (const p of t.pages) {
    const v = await view(p);
    assert.equal(v.game.omni, undefined);
    assert.equal(await p.locator(".ms-spec-banner").count(), 0);
  }
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
});

test("someone who joins mid-game watches, then is dealt in next round", async () => {
  const t = await newTable(["Mike", "Ana", "Ben"]);
  await t.host.click("[data-act=start]");
  const late = await t.join("Lou");
  await late.waitForSelector(".ms-spec-banner");
  assert.equal((await view(late)).spectator, true);
  await t.host.click("[data-act=host]");
  await t.host.click('.ms-host-item[data-what="h-reset"]');
  await t.host.click('.ms-host-item.is-confirming [data-act="h-reset"]');
  await late.waitForFunction(() => window.__onuw.view.phase === "lobby");
  assert.equal((await view(late)).spectator, false);
  await t.ctx.close();
});

test("players can switch to watching in the lobby, and rename only there", async () => {
  const t = await newTable(["Mike", "Ana", "Ben", "Cleo"]);
  const c = t.pages[3];
  await c.click("[data-act=spec-on]");
  await t.host.waitForFunction(() => window.__onuw.view.players.find((p) => p.name === "Cleo")?.spectator);
  await c.click("[data-act=spec-off]");
  await t.host.waitForFunction(() => !window.__onuw.view.players.find((p) => p.name === "Cleo")?.spectator);
  await c.click("[data-act=edit-name]");
  await c.fill("#rename-input", "Cleo B");
  await c.click(".ms-rename-inline button[type=submit]");
  await t.host.waitForFunction(() => window.__onuw.view.players.some((p) => p.name === "Cleo B"));
  await t.host.click("[data-act=start]");
  assert.equal(await c.locator("[data-act=edit-name]").count(), 0);
  await c.click("[data-act=players]");
  assert.equal(await c.locator("#rename-input").count(), 0);
  await t.ctx.close();
});

test("when the host leaves mid-game, another player becomes host and the game goes on", async () => {
  const t = await newTable(["Mike", "Ana", "Ben", "Cleo"]);
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  await playNight(t.host, t.pages);
  await t.host.click("[data-act=host]");
  await t.host.click('.ms-host-item[data-what="leave"]');
  await t.host.click('.ms-host-item.is-confirming [data-act="leave"]');
  const rest = t.pages.slice(1);
  await rest[0].waitForFunction(() => window.__onuw.view?.hostId && window.__onuw.view.phase === "day", null, { timeout: 15000 });
  await rest[0].waitForTimeout(2500);
  const modes = await Promise.all(rest.map((p) => p.evaluate(() => window.__onuw.mode)));
  assert.equal(modes.filter((m) => m === "host").length, 1, modes.join(","));
  const nh = rest[modes.indexOf("host")];
  assert.equal((await view(nh)).phase, "day");
  assert.equal(await nh.locator("[data-act=host]").count(), 1);
  await t.ctx.close();
});

test("the host can end the vote when a player has dropped", async () => {
  const t = await newTable(["Mike", "Ana", "Ben", "Cleo"]);
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  await playNight(t.host, t.pages);
  await t.host.click("[data-act=host]");
  await t.host.click('.ms-host-item[data-what="h-skipday"]');
  await t.host.waitForFunction(() => window.__onuw.view.phase === "vote");
  const ids = (await view(t.host)).game.seats;
  for (const p of t.pages.slice(0, 3)) {
    const me = (await view(p)).you;
    await p.click(`[data-vote="${ids.find((id) => id !== me)}"]`);
    await p.click("[data-act=submit-vote]");
  }
  await t.pages[3].close();
  await t.host.click("[data-act=host]");
  await t.host.click('.ms-host-item[data-what="h-endvote"]');
  await t.host.waitForFunction(() => window.__onuw.view.phase === "results");
  await t.ctx.close();
});

// Every face-up card on the page shows its team letter, and its name fits the band left of the letter.
// Mike has asked for the letter on every card more than once: a hidden or missing letter fails here.
const cardProblems = (p, w) => p.evaluate((w) => [...document.querySelectorAll(".ms-card:not(.ms-back)")].flatMap((c) => {
  const k = c.getBoundingClientRect();
  if (!k.width) return [];  // not on screen (a hidden flip face or a closed panel)
  const name = c.querySelector(".ms-card-name"), mark = c.querySelector(".ms-team-mark");
  const where = `${name?.textContent.trim() || "?"} in ${c.closest("[class*=ms-ep],[class*=ms-spec],[class*=ms-day],[class*=ms-res],section,main")?.className.split(" ")[0] || "?"} @${w}`;
  if (!mark || !mark.textContent.trim()) return [`${where}: no team letter`];
  const ms = getComputedStyle(mark), m = mark.getBoundingClientRect();
  if (ms.display === "none" || ms.visibility === "hidden" || +ms.opacity === 0 || !m.width) return [`${where}: team letter hidden`];
  if (c.classList.contains("ms-xs")) return [];
  const r = document.createRange(); r.selectNodeContents(name);
  const t = r.getBoundingClientRect();
  const glyph = document.createRange(); glyph.selectNodeContents(mark); const g = glyph.getBoundingClientRect();
  const out = [];
  if (name.scrollWidth > name.clientWidth + 1) out.push("overflows");
  // names are left-justified, a small inset from the card's left edge (Mike: "shouldn't we just do left justified")
  if (t.left - k.left > Math.max(.045 * k.width, 3) + 4) out.push(`name starts ${Math.round(t.left - k.left)}px in, not left-justified`);
  // event pictures (Your Night, the night log): names stay readable, 7px or more (Pam)
  // and on the day's table
  // and the spectator's player tiles, whose cards are 72px like the day table (Pam, 2026-11-28)
  if (c.closest(".ms-spec-seats") && k.width < 71.5) out.push(`card ${Math.round(k.width)}px wide, under 72`);
  if ((c.closest(".ms-eps") || c.closest(".ms-daytable") || c.closest(".ms-spec-seats")) && parseFloat(getComputedStyle(name).fontSize) < 7) out.push(`name ${getComputedStyle(name).fontSize} tall, under 7px`);
  if (t.right > g.left - 2) out.push(`text ${Math.round(g.left - t.right)}px from letter`);
  if (k.right - g.right < 2) out.push(`letter ${Math.round(k.right - g.right)}px from edge`);
  return out.length ? [`${where}: ${out.join(", ")}`] : [];
}), w);

test("card names fit their band, clear of the team letter and the card edge, at phone and desktop sizes", async () => {
  for (const viewport of [{ width: 320, height: 700 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const ctx = await browser.newContext({ viewport });
    await tabsArePlayers(ctx);
    const p = await ctx.newPage();
    await createAs(p, "Mike");
    await p.waitForSelector(".ms-grid .ms-card-name");
    assert.deepEqual(await cardProblems(p, viewport.width), []);
    await ctx.close();
  }
});

// Every eye badge sits inside its card (Mike: "make the eye circle not spill out of the card"), and
// every highlighted card has its gold ring on all four sides.
const badgeProblems = (p, w) => p.evaluate((w) => {
  const out = [];
  for (const b of document.querySelectorAll(".ms-ep-badge")) {
    const r = b.getBoundingClientRect(); if (!r.width) continue;
    const k = b.parentElement.querySelector(":scope > .ms-card").getBoundingClientRect();
    if (r.left < k.left || r.right > k.right || r.top < k.top || r.bottom > k.bottom) out.push(`eye badge spills ${Math.round(Math.max(k.left - r.left, r.right - k.right, k.top - r.top, r.bottom - k.bottom))}px out of its card @${w}`);
  }
  for (const c of document.querySelectorAll(".ms-ep-card.is-hot > .ms-card")) {
    if (!c.getBoundingClientRect().width) continue;
    const a = getComputedStyle(c, "::after");
    if (a.content === "none" || ["Top", "Right", "Bottom", "Left"].some((s) => a[`border${s}Width`] !== "3px")) out.push(`ring not on all four sides @${w}`);
  }
  return out;
}, w);

test("every face-up card shows its team letter in every view: lobby, day, the table, notes, event pictures, end screen, spectator", async () => {
  for (const width of [320, 390, 1440]) {
    const t = await newTable(["Mike", "Ana", "Ben", "Cleo", "Dev"], { watchers: ["Wes"] });
    for (const p of [...t.pages, ...t.specs]) await p.setViewportSize({ width, height: 900 });
    const all = [...t.pages, ...t.specs];
    const bad = [];
    const check = async (stage) => { for (const p of all) bad.push(...[...(await cardProblems(p, width)), ...(await badgeProblems(p, width))].map((x) => `${stage}: ${x}`)); };
    await check("lobby");
    await t.host.click("[data-act=start]");
    await dealAndReady(t.pages);
    await playNight(t.host, t.pages);
    // a face-up card on the day's table
    await t.host.evaluate(() => { const g = window.__onuw.state.g; const id = g.seats[1]; g.revealed = [{ pid: id, role: "meddler", by: ["unveiler"] }, { pid: g.seats[2], role: "lookalike", by: ["lookalike"] }]; window.__onuw.publish(); });  // the longest names
    await t.host.waitForTimeout(600);
    await check("day");
    for (const p of t.pages) await p.click("[data-act=mynight]");
    await t.host.waitForTimeout(600);
    await check("your night");
    for (const p of t.pages) await p.keyboard.press("Escape");
    await toResults(t.host, t.pages);
    await t.host.waitForTimeout(600);
    await check("results");
    assert.deepEqual(bad, []);
    await t.ctx.close();
  }
});

test("your card and night are behind the ? button, only in the day and the vote", async () => {
  const t = await newTable(["Mike", "Ana", "Ben", "Cleo"], { watchers: ["Wes"] });
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  // not at night, and nothing about your card in the main area
  await t.host.waitForSelector(".ms-night");
  for (const p of t.pages) assert.equal(await p.locator("[data-act=mynight]").count(), 0);
  await playNight(t.host, t.pages);
  for (const p of t.pages) {
    await p.waitForSelector(".ms-day");
    assert.equal(await p.locator("main").getByText("Started", { exact: false }).count(), 0);
    assert.equal(await p.locator("main .ms-notes").count(), 0);
    await p.click("[data-act=mynight]");
    const modal = p.locator(".ms-modal-mynight");
    await modal.waitFor();
    const name = (await modal.locator(".ms-ep").first().locator(".ms-card-name").textContent()).trim();
    assert.match(await modal.innerText(), new RegExp(`You started as the ${name}`));
    assert.ok(await modal.locator(".ms-notes li").count() >= 1);
    await p.keyboard.press("Escape");
  }
  // the spectator has no card, so no button
  for (const p of t.specs) assert.equal(await p.locator("[data-act=mynight]").count(), 0);
  // still there at the vote; gone at the results, and an open one closes
  for (const p of t.pages) await p.click("[data-act=dayready]");
  for (const p of t.pages) await p.waitForSelector(".ms-vote-list");
  await t.pages[1].click("[data-act=mynight]");
  await t.pages[1].locator(".ms-modal-mynight").waitFor();
  await t.host.click("[data-act=host]"); await t.host.click("[data-what=h-endvote]");
  await t.host.waitForFunction(() => window.__onuw.view.phase === "results");
  await t.pages[1].waitForTimeout(600);
  assert.equal(await t.pages[1].locator(".ms-modal-mynight").count(), 0);
  for (const p of t.pages) assert.equal(await p.locator("[data-act=mynight]").count(), 0);
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
});

test("the top bar's buttons say what they are on desktop and are icons alone on phones, all one height, never overflowing", async () => {
  const t = await newTable(["Mike", "Ana", "Ben", "Cleo"]);
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  await playNight(t.host, t.pages);
  const bar = (p) => p.evaluate(() => {
    const top = document.querySelector(".ms-top"), btns = [...top.querySelectorAll(".ms-top-actions button")];
    return { wrapped: [...top.querySelectorAll(".ms-top-label")].filter((l) => l.getClientRects().length > 1 || l.getBoundingClientRect().height > 28).map((l) => l.textContent),
      labels: btns.map((b) => b.innerText.replace(/\s+/g, " ").trim()), heights: [...new Set(btns.map((b) => Math.round(b.getBoundingClientRect().height)))],
      overflow: top.scrollWidth > top.clientWidth || btns.some((b) => b.getBoundingClientRect().right > innerWidth) };
  });
  for (const [width, want] of [[768, ["Your Night", "Rules", "Players 4", "Host"]], [1440, ["Your Night", "Rules", "Players 4", "Host"]], [720, ["Your Night", "Rules", "Players 4", "Host"]], [719, ["", "", "4", "Host"]], [320, ["", "", "4", "Host"]]]) {
    await t.host.setViewportSize({ width, height: 800 });
    await t.host.waitForTimeout(200);
    const b = await bar(t.host);
    assert.deepEqual(b.labels, want, `labels at ${width}`);
    assert.equal(b.heights.length, 1, `one height at ${width}`);
    assert.equal(b.overflow, false, `no overflow at ${width}`);
    assert.deepEqual(b.wrapped, [], `labels on one line at ${width}`);
  }
  await t.ctx.close();
});

// Every card in an event picture is one size, the tops and labels share a line, and a verb sits
// centered on the cards (Mike: "Different card sizes and bad alignment").
async function picProblems(p, root) {
  return p.evaluate((root) => {
    const bad = [];
    const box = (e) => e.getBoundingClientRect();
    for (const list of document.querySelectorAll(`${root} .ms-eps`)) {
      const sizes = new Set();
      for (const seg of list.querySelectorAll(".ms-ep-seg")) {
        const cards = [...seg.querySelectorAll(".ms-ep-card > .ms-card")];
        if (!cards.length) continue;
        const text = seg.closest(".ms-ep-one, .ms-ep")?.querySelector("p")?.textContent.slice(0, 40);
        for (const c of cards) sizes.add(`${Math.round(box(c).width)}x${Math.round(box(c).height)}`);
        for (const c of cards) if (box(c).width < 41.5) bad.push(`${text}: card ${Math.round(box(c).width)}px wide, under 42px`);
        for (const c of cards) if (box(c).right > list.getBoundingClientRect().right + 9 || box(c).left < list.getBoundingClientRect().left - 1) bad.push(`${text}: card outside its list`);
        for (const c of seg.querySelectorAll(".is-hot > .ms-card")) { const a = getComputedStyle(c, "::after"); if (a.content === "none" || a.borderTopWidth !== "3px" || +a.zIndex < 4) bad.push(`${text}: ring not drawn on all four sides above the band`); }
        // rows: cards whose tops are within half a card of each other
        const rows = [];
        for (const c of cards) { const r = rows.find((r) => Math.abs(box(r[0]).top - box(c).top) < box(c).height / 2); r ? r.push(c) : rows.push([c]); }
        for (const r of rows) {
          const bots = r.map((c) => box(c).bottom);
          if (Math.max(...bots) - Math.min(...bots) > 1) bad.push(`${text}: card bottoms ${bots.map(Math.round)}`);
          const tops = r.map((c) => box(c).top), labels = r.map((c) => box(c.parentElement.querySelector(".ms-card-label")).top);
          if (Math.max(...tops) - Math.min(...tops) > 1) bad.push(`${text}: card tops ${tops.map(Math.round)}`);
          if (Math.max(...labels) - Math.min(...labels) > 1) bad.push(`${text}: label tops ${labels.map(Math.round)}`);
          const mid = box(r[0]).top + box(r[0]).height / 2;
          for (const op of seg.querySelectorAll(".ms-ep-op")) {
            const o = box(op); if (Math.abs(o.top - box(r[0]).top) > box(r[0]).height / 2) continue;
            if (Math.abs(o.top + o.height / 2 - mid) > 2) bad.push(`${text}: verb ${Math.round(o.top + o.height / 2)} vs card middle ${Math.round(mid)}`);
          }
        }
      }
      if (sizes.size > 1) bad.push(`card sizes ${[...sizes]}`);
    }
    return bad;
  }, root);
}

test("event pictures: one card size, tops, labels and verbs lined up, in Your Night and the night log", async () => {
  for (const width of [320, 375, 1440]) {
    const t = await newTable(["Mike", "Ana", "Ben", "Cleo", "Dev"]);
    for (const p of t.pages) await p.setViewportSize({ width, height: 900 });
    await t.host.evaluate(() => window.__onuw.send({ t: "setRoles", roles: { lookalike: 1, unveiler: 1, seer: 1, thief: 1, meddler: 1, werewolf: 2, villager: 1 } }));
    await t.host.waitForTimeout(300);
    await t.host.click("[data-act=start]");
    await dealAndReady(t.pages);
    await playNight(t.host, t.pages);
    const bad = [];
    for (const p of t.pages) {
      await p.waitForSelector(".ms-day");
      await p.click("[data-act=mynight]");
      await p.locator(".ms-modal-mynight").waitFor();
      await p.waitForTimeout(300);
      bad.push(...(await picProblems(p, ".ms-modal-mynight")).map((x) => `${width} your night: ${x}`));
      bad.push(...[...(await cardProblems(p, width)), ...(await badgeProblems(p, width))].map((x) => `your night: ${x}`));
      await p.keyboard.press("Escape");
    }
    await toResults(t.host, t.pages);
    await t.host.waitForTimeout(600);
    bad.push(...(await picProblems(t.host, ".ms-results")).map((x) => `${width} night log: ${x}`));
    bad.push(...[...(await cardProblems(t.host, width)), ...(await badgeProblems(t.host, width))].map((x) => `night log: ${x}`));
    assert.deepEqual(bad, []);
    await t.ctx.close();
  }
});

test("the day table: 5 across where cards fit at full size, rows of 3 with the last row short on phones", async () => {
  const names = ["Mike", "Ana", "Ben", "Cleo", "Dev", "Eve", "Fay", "Gus", "Hal", "Ivy"];
  const t = await newTable(names);
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  await playNight(t.host, t.pages);
  await t.host.evaluate(() => { const g = window.__onuw.state.g; g.revealed = [{ pid: g.seats[2], role: "meddler", by: ["unveiler"] }]; window.__onuw.publish(); });
  const p = t.pages[1];
  await p.waitForSelector(".ms-daytable");
  for (const [width, want] of [[320, [3, 3, 3, 1]], [375, [3, 3, 3, 1]], [768, [5, 5]], [1440, [5, 5]]]) {
    await p.setViewportSize({ width, height: 900 });
    await p.waitForTimeout(300);
    const got = await p.evaluate(() => { const rows = {}; for (const c of document.querySelectorAll(".ms-daytable-in > .ms-ep-card")) { const r = c.getBoundingClientRect(); (rows[Math.round(r.top)] ||= []).push(Math.round(r.width)); } return Object.values(rows); });
    assert.deepEqual(got.map((r) => r.length), want, `rows at ${width}`);
    assert.ok(got.flat().every((w) => w >= 70), `cards at ${width}: ${got.flat()}`);
  }
  await t.ctx.close();
});

test("when the discussion starts, a hint under the Your Night button shows for about 5 seconds, then goes", async () => {
  const t = await newTable(["Mike", "Ana", "Ben", "Cleo"], { watchers: ["Wes"] });
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  for (const p of t.pages) assert.equal(await p.locator(".ms-nighthint").count(), 0, "no hint at night");
  await playNight(t.host, t.pages);
  for (const p of t.pages) {
    await p.waitForSelector(".ms-nighthint", { timeout: 3000 });
    assert.match(await p.locator(".ms-nighthint").innerText(), /^Your card and your night actions are here$/);
    // it sits under the button, inside the window
    const [b, h] = await Promise.all([p.locator("[data-act=mynight]").boundingBox(), p.locator(".ms-nighthint").boundingBox()]);
    assert.ok(h.y >= b.y + b.height && h.x + h.width <= (await p.evaluate(() => innerWidth)), `under the button, on screen: ${JSON.stringify([b, h])}`);
  }
  assert.equal(await t.specs[0].locator(".ms-nighthint").count(), 0, "spectators have no button and no hint");
  await t.pages[0].waitForTimeout(5600);
  for (const p of t.pages) assert.equal(await p.locator(".ms-nighthint").count(), 0, "gone after 5 seconds");
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
});

test("whack-a-wolf: waiting players can play, cards come halfway up, bonks score, villagers cost, and it closes when your turn comes", async () => {
  const t = await newTable(["Mike", "Ana", "Ben", "Cleo"]);
  // 4 cards that never wake among 7, so at least one player can play undisturbed
  await t.host.evaluate(() => window.__onuw.send({ t: "setRoles", roles: { werewolf: 2, seer: 1, villager: 3, hunter: 1 } }));
  await t.host.waitForTimeout(200);
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  let w = null;
  for (const p of t.pages) if (["villager", "hunter"].includes((await view(p)).game.myCard)) { w = p; break; }
  await w.waitForSelector("[data-act=wack]");
  assert.ok(w, "a waiting player sees the whack-a-wolf button");
  await w.click("[data-act=wack]");
  await w.waitForSelector(".wk");
  await w.evaluate(() => { const W = window.__onuw.wack; W.setAuto(false); });
  await w.waitForTimeout(700);   // the card art loads, then the round starts
  const free = await w.evaluate(() => [...document.querySelectorAll(".wk-hole")].findIndex((h) => !h.classList.contains("is-up")));
  await w.evaluate((i) => window.__onuw.wack.spawn(i, "wolf", 5000), free);
  await w.waitForTimeout(400);
  // only the top half of the card comes up out of the hole
  const shown = await w.evaluate((i) => {
    const c = document.querySelector(`[data-hole="${i}"] .ms-card`).getBoundingClientRect();
    const pit = document.querySelector(`[data-hole="${i}"] .wk-pit`).getBoundingClientRect();
    return (pit.bottom - c.top) / c.height;
  }, free);
  assert.ok(shown > 0.3 && shown < 0.6, `${Math.round(shown * 100)}% of the card shows`);
  const vis = await w.evaluate((i) => {
    const c = document.querySelector(`[data-hole="${i}"] .ms-card`).getBoundingClientRect();
    const pit = document.querySelector(`[data-hole="${i}"] .wk-pit`).getBoundingClientRect();
    return { left: c.left, right: c.right, top: c.top, bottom: Math.min(c.bottom, pit.bottom) };
  }, free);
  await w.locator(`[data-hole="${free}"] .ms-card-name`).click();
  assert.equal(await w.evaluate(() => window.__onuw.wack.score()), 1);
  // the stars burst from the middle of the part of the card that shows
  const ring = await w.evaluate((i) => { const r = document.querySelector(`[data-hole="${i}"] .wk-ring`).getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; }, free);
  assert.ok(Math.abs(ring.x - (vis.left + vis.right) / 2) < 3, `ring x ${ring.x} vs card ${vis.left}-${vis.right}`);
  assert.ok(Math.abs(ring.y - (vis.top + vis.bottom) / 2) < 3, `ring y ${ring.y} vs card ${vis.top}-${vis.bottom}`);
  assert.ok(await w.locator(`[data-hole="${free}"].is-bonked`).count());
  assert.ok(await w.locator(".wk-star").count() > 0);
  await w.waitForTimeout(900);
  await w.evaluate((i) => window.__onuw.wack.spawn(i, "villager", 5000), free);
  await w.waitForTimeout(400);
  // the figures are the game's own cards
  assert.match(await w.locator(`[data-hole="${free}"] .ms-card-name`).innerText(), /\S/);
  await w.locator(`[data-hole="${free}"] .ms-card-name`).click();
  assert.equal(await w.evaluate(() => window.__onuw.wack.score()), -1);
  assert.match(await w.locator(".wk-pop.is-bad").innerText(), /2/);
  await w.click("[data-wk=close]");
  assert.equal(await w.locator(".wk").count(), 0);
  // everyone who's waiting plays; whenever someone's turn comes, their game has closed
  for (let k = 0; k < 300 && (await view(t.host)).phase === "night"; k++) {
    for (const p of t.pages) {
      const pr = await p.evaluate(() => { const g = window.__onuw.view?.game; return g?.prompt && !g.prompt.done ? g.prompt : null; });
      if (!pr) { if (await p.locator("[data-act=wack]").count() && !(await p.locator(".wk").count())) await p.click("[data-act=wack]"); continue; }
      assert.equal(await p.locator(".wk").count(), 0, "the game closes when your turn comes");
      if (pr.kind === "center1") await p.click('[data-center="0"]');
      if (pr.kind === "player" || pr.kind === "spare") await p.locator("[data-target]").first().click();
      if (pr.kind === "two") { await p.locator("[data-target]").nth(0).click(); await p.locator("[data-target]").nth(1).click(); }
      if (pr.kind === "seer") { await p.click('[data-center="0"]'); await p.click('[data-center="1"]'); }
      await p.click("[data-act=confirm]").catch(() => {});
    }
    await t.host.waitForTimeout(100);
  }
  for (const p of t.pages) assert.equal(await p.locator(".wk").count(), 0, "the game closes when the night ends");
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
});

test("at night, nothing on a player's screen shows which card is awake or how far the night has gone, and the moon never moves", async () => {
  const t = await newTable(["Mike", "Ana", "Ben", "Cleo"]);
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  const leaks = new Set(), moons = new Set();
  const labels = (await t.host.evaluate(() => window.__onuw.state.g.steps));
  for (let k = 0; k < 300 && (await view(t.host)).phase === "night"; k++) {
    for (const p of t.pages) {
      const v = await view(p);
      if (v.phase !== "night") continue;
      const acting = v.game.prompt && !v.game.prompt.done;
      // the moon never moves for a player, not even on their own turn, so a neighbor's screen gives nothing away
      moons.add(await p.locator(".ms-arc-moon").evaluate((m) => m.style.transform).catch(() => "none"));
      if (await p.locator(".ms-arc > circle").count()) leaks.add("moon arc has turn marks");
      if (acting && (v.game.steps || v.game.stepIdx != null)) leaks.add("acting player's view has the night's progress");
      if (!acting) {
        if (v.game.stepId || v.game.steps || v.game.stepIdx != null || v.game.stepEndsAt) leaks.add("view has step info");
        const text = await p.locator("main").innerText();
        if (/turn \d+ of|awake|left\b/i.test(text)) leaks.add(`screen says: ${text.match(/turn \d+ of|awake|left\b/i)[0]}`);
        if (await p.locator(".ms-arc circle.now").count()) leaks.add("moon arc shows progress");
      } else {
        const pr = v.game.prompt;
        if (pr.kind === "center1") await p.click('[data-center="0"]');
        if (pr.kind === "player" || pr.kind === "spare") await p.locator("[data-target]").first().click();
        if (pr.kind === "two") { await p.locator("[data-target]").nth(0).click(); await p.locator("[data-target]").nth(1).click(); }
        if (pr.kind === "seer") { await p.click('[data-center="0"]'); await p.click('[data-center="1"]'); }
        await p.click("[data-act=confirm]").catch(() => {});
      }
    }
    await t.host.waitForTimeout(100);
  }
  assert.ok(labels.length > 0);
  assert.deepEqual([...leaks], []);
  assert.equal(moons.size, 1, `the moon moved: ${[...moons].join(" / ")}`);
  await t.ctx.close();
});

test("new roles: the Witch looks, then swaps the card onto a player; a Prince with the most votes lives", async () => {
  const t = await newTable(["Mike", "Ana", "Ben", "Cleo"]);
  await t.host.evaluate(() => window.__onuw.send({ t: "setRoles", roles: { werewolf: 2, witch: 1, bodyguard: 1, prince: 1, cursed: 1, villager: 1 } }));
  await t.host.waitForTimeout(200);
  await t.host.click("[data-act=start]");
  // put the Witch with Ana and the Prince with Ben
  const anaId = (await view(t.pages[1])).you, benId = (await view(t.pages[2])).you;
  await t.host.evaluate(([ana, ben]) => {
    const g = window.__onuw.state.g;
    const give = (pid, role) => {
      const from = g.seats.find((x) => g.dealt[x] === role);
      if (from) { [g.dealt[from], g.dealt[pid]] = [g.dealt[pid], g.dealt[from]]; }
      else { const i = g.center.indexOf(role); [g.center[i], g.dealt[pid]] = [g.dealt[pid], g.center[i]]; }
      g.cards = { ...g.dealt };
    };
    give(ana, "witch"); give(ben, "prince");
    window.__onuw.publish();
  }, [anaId, benId]);
  const [, ana] = t.pages;
  await dealAndReady(t.pages);
  // everyone else plays their turns; Ana plays the Witch by hand
  const others = t.pages.filter((p) => p !== ana);
  for (let i = 0; i < 300; i++) {
    const pr = await ana.evaluate(() => { const g = window.__onuw.view.game; return g?.prompt && !g.prompt.done ? g.prompt : null; });
    if (pr?.step === "witch") break;
    for (const p of others) {
      const q = await p.evaluate(() => { const g = window.__onuw.view?.game; return g?.prompt && !g.prompt.done ? g.prompt : null; });
      if (q) await p.click((await p.locator("[data-act=skip]").count()) ? "[data-act=skip]" : "[data-act=confirm]");
    }
    await ana.waitForTimeout(100);
  }
  await ana.click('[data-center="1"]');
  assert.match(await ana.locator("[data-act=confirm]").innerText(), /Look at center 2/);
  await ana.click("[data-act=confirm]");
  await ana.waitForFunction(() => window.__onuw.view.game.prompt.stage === 2);
  assert.equal(await ana.locator(".ms-prompt .ms-result-cards .ms-card:not(.ms-back)").count(), 1, "she sees the card she looked at");
  assert.equal(await ana.locator(".ms-prompt .ms-result-cards .ms-card").count(), 3, "among the 3 center cards");
  assert.equal(await ana.locator("[data-act=skip]").count(), 0, "she can't back out after looking");
  assert.equal(await ana.locator("[data-target]").count(), 4, "any player, herself included");
  const me = (await view(ana)).you;
  await ana.click(`[data-target="${me}"]`);
  assert.match(await ana.locator("[data-act=confirm]").innerText(), /Swap it with your card/);
  const seen = await t.host.evaluate(() => window.__onuw.state.g.center[1]);
  await ana.click("[data-act=confirm]");
  await t.host.waitForFunction((id) => window.__onuw.state.g.cards[id] !== "witch", me);
  assert.equal(await t.host.evaluate((id) => window.__onuw.state.g.cards[id], me), seen);
  await playNight(t.host, t.pages);
  // the vote: three votes on the Prince, so nobody else reaches two and nobody dies
  for (const p of t.pages) await p.click("[data-act=dayready]");
  await t.host.waitForFunction(() => window.__onuw.view.phase === "vote");
  const prince = await t.host.evaluate(() => { const g = window.__onuw.state.g; return g.seats.find((x) => g.cards[x] === "prince"); });
  const ids = (await view(t.host)).game.seats;
  for (const p of t.pages) {
    const you = (await view(p)).you;
    await p.click(`[data-vote="${you === prince ? ids.find((x) => x !== you) : prince}"]`);
    await p.click("[data-act=submit-vote]");
  }
  await t.host.waitForFunction(() => window.__onuw.view.phase === "results");
  const lede = await t.host.locator(".ms-results .ms-ev-why").innerText();
  assert.match(lede, /most votes but was the Prince/);
  assert.match(lede, /Nobody else got more than one vote/);
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
});

test("lobby: the host names themselves after making the room; card counts change in place; unpicked cards are dimmed; every card has an info button", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await tabsArePlayers(ctx);
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`${base}?net=local&fast`);
  assert.equal(await p.locator("#name-input").count(), 0, "no name field before the room exists");
  await p.click("button[type=submit]");
  await p.waitForFunction(() => window.__onuw.view?.code);
  assert.equal(await p.locator("[data-form=firstname] label").innerText(), "Enter your name");
  assert.equal(await p.locator("#name-input").getAttribute("placeholder"), "Enter your name");
  await p.fill("#name-input", "Mike");
  await p.click("[data-form=firstname] button[type=submit]");
  await p.waitForFunction(() => window.__onuw.view.players[0].name === "Mike" && !document.querySelector("[data-form=firstname]"));
  // the count reads against at least 3 players, since the deck is never smaller
  assert.match(await p.locator(".ms-h2 .ms-sub").last().innerText(), /^6 of 6$/);
  // adding a second Werewolf, then removing it, moves nothing on the page
  const boxes = () => p.evaluate(() => [...document.querySelectorAll(".ms-grid .ms-cardwrap")].map((w) => { const r = w.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y + scrollY), Math.round(r.width), Math.round(r.height)].join(","); }).join(" "));
  await p.evaluate(() => window.__onuw.send({ t: "setRoles", roles: { werewolf: 1, seer: 1, thief: 1, meddler: 1, villager: 2 } }));
  await p.waitForFunction(() => window.__onuw.view.roles.werewolf === 1);
  const before = await boxes();
  await p.click('[data-step="werewolf"][data-d="1"]');
  await p.waitForFunction(() => window.__onuw.view.roles.werewolf === 2);
  assert.equal(await boxes(), before, "a count change shifted the grid");
  await p.click('[data-toggle="lackey"]');
  await p.waitForFunction(() => window.__onuw.view.roles.lackey === 1);
  assert.equal(await boxes(), before, "picking a card shifted the grid");
  // every card with copies gets the same count pill; the Masons' pair is fixed, so both buttons are disabled
  await p.click('[data-toggle="mason"]');
  await p.waitForFunction(() => window.__onuw.view.roles.mason === 2);
  const pills = await p.evaluate(() => [...document.querySelectorAll(".ms-grid .ms-card")].filter((c) => c.querySelector(".ms-count")).map((c) => ({
    role: c.dataset.toggle, n: c.querySelector(".ms-count span").textContent, buttons: c.querySelectorAll(".ms-count button").length,
    disabled: [...c.querySelectorAll(".ms-count button")].map((b) => b.disabled) })));
  assert.deepEqual(pills.find((x) => x.role === "mason"), { role: "mason", n: "×2", buttons: 2, disabled: [true, true] });
  assert.deepEqual(pills.find((x) => x.role === "werewolf"), { role: "werewolf", n: "×2", buttons: 2, disabled: [false, false] });
  assert.equal(await p.locator(".ms-grid .ms-badge").count(), 0, "no second way of showing a count");
  // unpicked cards keep their own colors, dimmed
  const off = await p.locator('[data-toggle="hunter"]').evaluate((c) => ({ f: getComputedStyle(c).filter, band: getComputedStyle(c.querySelector(".ms-card-name")).backgroundColor }));
  assert.match(off.f, /brightness/);
  assert.notEqual(off.band, "rgba(0, 0, 0, 0)");
  // the same info button on every card
  assert.equal(await p.locator('.ms-grid [data-toggle] .ms-info').count(), await p.locator(".ms-grid [data-toggle]").count());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the Doppelganger who copies the Seer looks right away, on the Doppelganger's turn", async () => {
  const t = await newTable(["Mike", "Ana", "Ben"]);
  await t.host.evaluate(() => window.__onuw.send({ t: "setRoles", roles: { werewolf: 2, lookalike: 1, seer: 1, villager: 2 } }));
  await t.host.waitForTimeout(200);
  await t.host.click("[data-act=start]");
  const anaId = (await view(t.pages[1])).you, benId = (await view(t.pages[2])).you;
  await t.host.evaluate(([ana, ben]) => {
    const g = window.__onuw.state.g;
    const give = (pid, role) => {
      const from = g.seats.find((x) => g.dealt[x] === role);
      if (from) { [g.dealt[from], g.dealt[pid]] = [g.dealt[pid], g.dealt[from]]; }
      else { const i = g.center.indexOf(role); [g.center[i], g.dealt[pid]] = [g.dealt[pid], g.center[i]]; }
      g.cards = { ...g.dealt };
    };
    give(ana, "lookalike"); give(ben, "seer");
    window.__onuw.publish();
  }, [anaId, benId]);
  const ana = t.pages[1];
  await dealAndReady(t.pages);
  await ana.waitForFunction(() => window.__onuw.view.game?.prompt?.step === "lookalike" && !window.__onuw.view.game.prompt.done);
  await ana.click(`[data-target="${benId}"]`);
  await ana.click("[data-act=confirm]");
  await ana.waitForFunction(() => window.__onuw.view.game.prompt.as === "seer");
  assert.match(await ana.locator(".ms-prompt-text").innerText(), /you're now the Seer\. You may look at another player's card/);
  assert.equal(await ana.locator(".ms-centers").count(), 1, "the Seer's choice of center cards is offered");
  await ana.click(`[data-target="${t.hostId ?? (await view(t.host)).you}"]`);
  assert.match(await ana.locator("[data-act=confirm]").innerText(), /Look at Mike's card/);
  await ana.click("[data-act=confirm]");
  await ana.waitForFunction(() => window.__onuw.view.game.prompt.done);
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
});

test("every tab is the same player until the setting is turned on", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const a = await ctx.newPage();
  await a.goto(`${base}?net=local&fast`);
  const b = await ctx.newPage();
  await b.goto(`${base}?net=local&fast`);
  const id = (p) => p.evaluate(() => window.__onuw.myId);
  assert.equal(await id(a), await id(b));
  // turn it on from the home screen's Settings
  await a.click("button[data-act=settings]");
  const sw = a.locator("button[data-act=tabs-toggle]");
  assert.equal(await sw.getAttribute("aria-checked"), "false");
  await Promise.all([a.waitForEvent("load"), sw.click()]);
  await b.reload();
  await a.waitForFunction(() => window.__onuw?.myId);
  await b.waitForFunction(() => window.__onuw?.myId);
  const [ia, ib] = [await id(a), await id(b)];
  assert.notEqual(ia, ib);
  // the main tab keeps its id, and a refresh keeps each tab's own
  await b.reload();
  await b.waitForFunction(() => window.__onuw?.myId);
  assert.equal(await id(b), ib);
  await ctx.close();
});

test("with the setting off, a second tab joining your own room is told why and pointed at Settings", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const a = await ctx.newPage();
  await createAs(a, "Mike");
  const code = await a.evaluate(() => window.__onuw.view.code);
  const b = await ctx.newPage();
  await b.goto(`${base}?room=${code}&net=local&fast`);
  await b.click("button[data-as=player]");
  await b.getByText("You're already in this room").waitFor();
  await b.click("main button[data-act=settings]");
  await Promise.all([b.waitForEvent("load"), b.click("button[data-act=tabs-toggle]")]);
  await b.fill("#name-input", "Ana");
  await b.click("button[data-as=player]");
  await b.waitForFunction(() => window.__onuw.view?.players?.length === 2);
  await a.waitForFunction(() => window.__onuw.view.players.length === 2);
  await ctx.close();
});

test("guests see the host's full card list with live counts, and no − or + buttons", async () => {
  const t = await newTable(["Mike", "Ana", "Ben"]);
  const guest = t.pages[1];
  const total = await t.host.locator(".ms-grid .ms-cardwrap").count();
  assert.equal(await guest.locator(".ms-grid .ms-cardwrap").count(), total, "the same list as the host");
  assert.ok(await guest.locator(".ms-grid .ms-off").count() > 0, "unpicked cards show too, dimmed");
  assert.equal(await guest.locator(".ms-grid .ms-count button").count(), 0);
  const hint = (p) => p.locator(".ms-grid").locator("xpath=preceding-sibling::p[contains(@class,'ms-hint')][1]").innerText();
  assert.match(await hint(t.host), /One card for each player.*Cards are listed in wake-up order\. Click a card to add or remove it\./);
  assert.match(await hint(guest), /One card for each player.*Cards are listed in wake-up order\.$/);
  assert.ok(await guest.locator(".ms-grid .ms-count.is-view").count() > 0);
  // a change by the host shows up for the guest
  const before = await guest.locator(".ms-grid .ms-cardwrap.is-on").count();
  await t.host.click(".ms-grid .ms-cardwrap.is-off .ms-pickable >> nth=0");
  await guest.waitForFunction((n) => document.querySelectorAll(".ms-grid .ms-cardwrap.is-on").length === n + 1, before);
  // the guest's pill is the same height as the host's
  const h = (p) => p.evaluate(() => Math.round(document.querySelector(".ms-grid .ms-count").getBoundingClientRect().height));
  assert.equal(await h(guest), await h(t.host));
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
});

test("the lobby has a Share button that opens the system share sheet with the invite link, where there is one", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await tabsArePlayers(ctx);
  await ctx.addInitScript(() => { navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; });
  const p = await ctx.newPage();
  await createAs(p, "Mike");
  await p.click("button[data-act=share]");
  const d = await p.evaluate(() => window.__shared);
  assert.match(d.url, /room=[A-Z]{4}/);
  // without the share API there's no Share button, only Copy Invite Link
  const q = await (await browser.newContext()).newPage();
  await q.addInitScript(() => { delete Navigator.prototype.share; });
  await createAs(q, "Ana");
  assert.equal(await q.locator("button[data-act=share]").count(), 0);
  assert.equal(await q.locator("button[data-act=invite]").count(), 1);
  await ctx.close(); await q.context().close();
});

test("hints say click with a mouse and tap on a touch screen", async () => {
  for (const [opts, verb] of [[{}, "Click"], [{ hasTouch: true, isMobile: true }, "Tap"]]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opts });
    await tabsArePlayers(ctx);
    const p = await ctx.newPage();
    await createAs(p, "Mike");
    const hint = await p.locator(".ms-grid").locator("xpath=preceding-sibling::p[1]").innerText();
    assert.match(hint, new RegExp(`${verb} a card to add or remove it`));
    assert.doesNotMatch(await p.locator("main").innerText(), new RegExp(verb === "Click" ? "\\bTap\\b" : "\\bClick\\b"));
    await ctx.close();
  }
});

// Plays a night with the given cards. Every action's result must show where the player acted, as
// "You ..." with the cards, and stay until they press OK.
async function checkResults(names, roles) {
  const t = await newTable(names);
  await t.host.evaluate((r) => window.__onuw.send({ t: "setRoles", roles: r }), roles);
  await t.host.waitForFunction(() => !window.__onuw.view.startProblem);
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  const shown = [];
  for (let k = 0; k < 400 && (await view(t.host)).phase === "night"; k++) {
    for (const p of t.pages) {
      const pr = await p.evaluate(() => { const g = window.__onuw.view?.game; return g?.prompt && !g.prompt.done ? g.prompt : null; });
      if (!pr) continue;
      if (await p.locator(".ms-result").count()) continue;   // still showing an earlier result
      if (pr.kind === "ack") { await p.click("[data-act=confirm]"); continue; }
      if (pr.kind === "center1") await p.click('[data-center="0"]');
      if (pr.kind === "player" || pr.kind === "spare") await p.locator("[data-target]").first().click();
      if (pr.kind === "two") { await p.locator("[data-target]").nth(0).click(); await p.locator("[data-target]").nth(1).click(); }
      if (pr.kind === "seer") { await p.click('[data-center="0"]'); await p.click('[data-center="1"]'); }
      await p.click("[data-act=confirm]");
      await p.waitForFunction(([s0, st0]) => { const q = window.__onuw.view.game.prompt; return document.querySelector(".ms-result") || (q && !q.done && q.step === st0 && (q.stage || 1) !== s0); }, [pr.stage || 1, pr.step], { timeout: 8000 })
        .catch(async () => { throw new Error(`stuck after ${pr.step}/${pr.kind}: ${JSON.stringify(await p.evaluate(() => window.__onuw.view.game.prompt))}`); });
      if (!(await p.locator(".ms-result").count())) continue;   // a second part of the same turn
      const res = p.locator(".ms-result");
      assert.equal(await res.count(), 1, `no result shown after the ${pr.step} action`);
      const text = await res.innerText();
      assert.match(text, /^You /, `the ${pr.step} result isn't worded as what you did: ${text}`);
      await p.waitForTimeout(1500);
      // a result stays until you press OK, but never carries into the day (the last turn's would single you out)
      if ((await view(p)).phase !== "night") { assert.equal(await p.locator(".ms-result").count(), 0, `the ${pr.step} result carried into the day`); shown.push(pr.step); continue; }
      assert.equal(await res.count(), 1, `the ${pr.step} result went away by itself`);
      shown.push(pr.step);
      await p.click("[data-act=result-ok]");
      assert.equal(await p.locator(".ms-result").count(), 0);
    }
    await t.host.waitForTimeout(100);
  }
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
  return shown;
}

test("every night action's result stays where you acted, as what you did, until you press OK or the day starts", async () => {
  const a = await checkResults(["Mike", "Ana", "Ben", "Cleo", "Dan"],
    { werewolf: 1, seer: 1, thief: 1, meddler: 1, sleepwalker: 1, nightowl: 1, witch: 1, noviceseer: 1 });
  const b = await checkResults(["Mike", "Ana", "Ben", "Cleo", "Dan"],
    { prowler: 1, investigator: 1, imp: 1, unveiler: 1, copycat: 1, lookalike: 1, villager: 2 });
  const seen = new Set([...a, ...b]);
  // the actions dealt to players (the rest landed in the center this time)
  assert.ok(seen.size >= 5, `only saw results for ${[...seen].join(", ")}`);
});

// ---- voting and the end screen

// Gets everyone to the vote, then each page votes for the player named in `votes` (by index).
async function toVote(t) {
  await t.host.click("[data-act=start]");
  await dealAndReady(t.pages);
  await playNight(t.host, t.pages);
  for (const p of t.pages) await p.click("[data-act=dayready]");
  await t.host.waitForFunction(() => window.__onuw.view.phase === "vote");
}
async function castVotes(t, targets) {
  const ids = (await view(t.host)).players.map((p) => p.id);
  for (let i = 0; i < t.pages.length; i++) {
    await t.pages[i].click(`[data-vote="${ids[targets[i]]}"]`);
    await t.pages[i].click("[data-act=submit-vote]");
  }
  await t.host.waitForFunction(() => window.__onuw.view.phase === "results");
}

test("voting: everyone sees the same list in lobby order, can't pick themselves, and must press Submit Vote", async () => {
  const names = ["Mike", "Ana", "Ben", "Cleo"];
  const t = await newTable(names);
  await toVote(t);
  for (const [i, p] of t.pages.entries()) {
    const rows = (await p.locator(".ms-vote-list .ms-target").allInnerTexts()).map((s) => s.replace(/\s*\(you\)|\s*your vote/g, "").trim().replace(/^\S\s*/, ""));
    assert.deepEqual(rows, names, `${names[i]} sees the lobby order`);
    const mine = p.locator(".ms-vote-list .ms-target[disabled]");
    assert.equal(await mine.count(), 1, "only your own row is disabled");
    assert.match(await mine.innerText(), new RegExp(`${names[i]} \\(you\\)`));
    assert.ok(await p.locator("[data-act=submit-vote]").isDisabled(), "Submit Vote waits for a pick");
  }
  const ids = (await view(t.host)).players.map((p) => p.id);
  await t.pages[1].click(`[data-vote="${ids[2]}"]`);
  assert.equal((await view(t.host)).players[1].voted, false, "selecting alone doesn't vote");
  await t.pages[1].click("[data-act=submit-vote]");
  await t.host.waitForFunction(() => window.__onuw.view.players[1].voted);
  assert.match(await t.pages[1].locator("[data-act=submit-vote]").innerText(), /Vote Submitted/);
  assert.match(await t.pages[0].locator("main").innerText(), /ties? for the most votes/i);
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
});

test("a tie for the most votes kills all of them, and one vote each kills nobody", async () => {
  let t = await newTable(["Mike", "Ana", "Ben", "Cleo"]);
  await toVote(t);
  await castVotes(t, [1, 0, 0, 1]);   // Mike and Ana get 2 each
  let r = (await view(t.host)).game.result;
  const ids = (await view(t.host)).players.map((p) => p.id);
  assert.deepEqual([...r.dead].sort(), [ids[0], ids[1]].sort());
  assert.match(await t.host.locator(".ms-ev-why").innerText(), /tied with the most votes/);
  await t.ctx.close();

  t = await newTable(["Mike", "Ana", "Ben", "Cleo"]);
  await toVote(t);
  await castVotes(t, [1, 2, 3, 0]);   // everyone votes for the player after them
  r = (await view(t.host)).game.result;
  assert.deepEqual(r.dead, []);
  assert.match(await t.host.locator(".ms-ev-why").innerText(), /Nobody got more than one vote, so nobody died/);
  await t.ctx.close();
});

test("the end screen is an event log: the deal, the night, the cards at the end, the votes, who died; guests wait for the host", async () => {
  const names = ["Mike", "Ana", "Ben", "Cleo"];
  const t = await newTable(names);
  await toVote(t);
  await castVotes(t, [1, 0, 0, 1]);
  const v = await view(t.host);
  const r = v.game.result;
  const ids = v.players.map((p) => p.id);
  const steps = await t.host.locator(".ms-events > .ms-ev > .ms-h2").allInnerTexts();
  assert.deepEqual(steps.map((s) => s.replace(/^\d+\s*/, "")), ["The Deal", "The Night", "When the Night Ended", "The Votes", "Who Died"]);
  const deal = t.host.locator(".ms-events > .ms-ev").nth(0);
  assert.deepEqual(await deal.locator(".ms-table-grid:not(.ms-table-center) .ms-card-label").allInnerTexts(), ["Mike (you)", "Ana", "Ben", "Cleo"]);
  const { ROLES } = await import("../roles.mjs");
  assert.deepEqual(await deal.locator(".ms-table-grid:not(.ms-table-center) .ms-card-name").allInnerTexts(), ids.map((id) => ROLES[r.dealt[id]].name), "each player's dealt card");
  assert.equal(await deal.locator(".ms-table-center .ms-card").count(), 3, "the three center cards as dealt");
  const night = await t.host.locator(".ms-events > .ms-ev").nth(1).innerText();
  for (const l of r.log) assert.ok(night.includes(l.text), `night log has: ${l.text}`);
  const changed = ids.filter((id) => r.dealt[id] !== r.cards[id]).length + r.center.filter((c, i) => c !== r.dealtCenter[i]).length;
  assert.equal(await t.host.locator(".ms-events > .ms-ev").nth(2).locator(".ms-changed").count(), changed, "cards that moved are marked changed");
  const votes = await t.host.locator(".ms-events > .ms-ev").nth(3).locator(".ms-ev-vote").allInnerTexts();
  assert.equal(votes.length, 4, "every player is listed, most votes first");
  assert.match(votes[0], /Mike[\s\S]*2 votes, from Ana and Ben/);
  assert.match(votes[1], /Ana[\s\S]*2 votes, from Mike and Cleo/);
  assert.match(votes[2], /Ben[\s\S]*No votes/);
  assert.match(votes[3], /Cleo[\s\S]*No votes/);
  for (const [i, pid] of ids.entries()) {
    const row = t.host.locator(".ms-events > .ms-ev").nth(3).locator(".ms-ev-vote").filter({ has: t.host.locator(".ms-pname", { hasText: new RegExp(`^${names[i]}\\b`) }) });
    const chips = await row.locator(".ms-card-name").allInnerTexts();
    assert.deepEqual(chips, r.dealt[pid] === r.cards[pid] ? [ROLES[r.dealt[pid]].name] : [ROLES[r.dealt[pid]].name, ROLES[r.cards[pid]].name], `${names[i]}: start and end card, once if unchanged`);
  }
  assert.deepEqual(await t.host.locator(".ms-ev-top .ms-ev-vote").allInnerTexts(), votes, "the votes are also at the top");
  assert.equal(await t.host.locator(".ms-events > .ms-ev").nth(4).locator(".ms-ev-vote").count(), 2);
  assert.doesNotMatch(await t.host.locator("main").innerText(), /· voted for|didn't vote/i, "no old per-player vote lines");
  assert.match(await t.pages[1].locator(".ms-bar-wait").innerText(), /^Waiting for Mike to start another game$/);
  await t.host.click("[data-act=again]");
  await t.pages[1].waitForFunction(() => window.__onuw.view.phase === "lobby");
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
});
