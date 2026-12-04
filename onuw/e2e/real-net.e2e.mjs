// The real transport (Trystero over public Nostr relays), between separate browsers, so nothing
// can sneak through a BroadcastChannel. Needs the internet, so it only runs when asked:
//   ONUW_REAL_NET=1 npm run e2e
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ON = !!process.env.ONUW_REAL_NET;
const { chromium } = createRequire(import.meta.url)("playwright");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TYPES = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

let server, base, browsers = [];

before(async () => {
  if (!ON) return;
  server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}/onuw/index.html`;
});
after(async () => { for (const b of browsers) await b.close(); server?.close(); });

// one browser per player, like separate phones
async function player() {
  const b = await chromium.launch();
  browsers.push(b);
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  p.on("console", (m) => { if (m.text().startsWith("DBG")) console.log("# " + (p.who || "?") + " " + m.text()); });
  return p;
}

test("players in separate browsers find each other through the relays, and a lost host is replaced", { skip: !ON, timeout: 120000 }, async () => {
  const host = await player();
  await host.goto(`${base}?fast`);
  await host.click("button[type=submit]");
  await host.waitForFunction(() => window.__onuw.view?.code, null, { timeout: 30000 });
  await host.fill("[data-form=firstname] #name-input", "Mike");
  await host.click("[data-form=firstname] button[type=submit]");
  const code = await host.evaluate(() => window.__onuw.view.code);

  const guests = [];
  for (const name of ["Ana", "Ben"]) {
    const g = await player(); g.who = name;
    const t0 = Date.now();
    await g.goto(`${base}?room=${code}&fast`);
    await g.fill("#name-input", name);
    await g.click("button[data-as=player]");
    await g.waitForFunction(() => window.__onuw.view?.phase, null, { timeout: 30000 });
    console.log(`# ${name} joined in ${Date.now() - t0} ms`);
    guests.push(g);
  }
  await host.waitForFunction(() => window.__onuw.view.players.length === 3, null, { timeout: 15000 });
  await guests[0].waitForFunction(() => window.__onuw.view.players.length === 3, null, { timeout: 15000 });

  // a guest refreshes and comes back as the same player
  await guests[1].reload();
  await guests[1].waitForFunction(() => window.__onuw.view?.players?.length === 3, null, { timeout: 30000 });

  // the host's browser goes away: another player takes the room over
  const oldHost = await guests[0].evaluate(() => window.__onuw.view.hostId);
  await host.context().browser().close();
  const t1 = Date.now();
  for (const g of guests) await g.waitForFunction((old) => window.__onuw.view?.hostId && window.__onuw.view.hostId !== old && window.__onuw.view.players.length >= 2, oldHost, { timeout: 60000 });
  console.log(`# new host after ${Date.now() - t1} ms`);
  for (const g of guests) assert.deepEqual(g.errors, []);
});

test("a room nobody hosts says so", { skip: !ON, timeout: 60000 }, async () => {
  const g = await player();
  await g.goto(`${base}?room=QQZZ&fast`);
  await g.fill("#name-input", "Ana");
  const t0 = Date.now();
  await g.click("button[data-as=player]");
  await g.getByText("Room not found").waitFor({ timeout: 40000 });
  console.log(`# not found after ${Date.now() - t0} ms`);
});
