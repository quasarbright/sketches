// UI test: every road at every lane count, on phone and desktop sizes, keeps the text it draws on
// the canvas (the waiting count, the ring's hint, a dozing driver's zzz) inside the safe margins
// and off each other, puts the road and its label at the same place on every road, and shows a
// stopped count that matches the cars under 2 mph on screen. All roads draw that text
// through one function, so this guards against one road getting its own placement again.
//
// Run from anywhere: node traffic/ui.test.mjs  (needs Playwright's Chromium)
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };

function serve() {
  const server = http.createServer((req, res) => {
    const p = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise((ok) => server.listen(0, () => ok(server)));
}

// Every button that shows an icon has to draw it: a broken stylesheet once left the four buttons
// around the speed readout as blank boxes.
test("every icon button draws its icon", { timeout: 120000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    for (const [name, w, h, touch] of [["phone", 375, 812, true], ["desktop", 1440, 900, false]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      await page.goto(`http://localhost:${server.address().port}/traffic/index.html`);
      await page.waitForFunction(() => window.traffic?.state?.road);
      await page.waitForTimeout(300);
      const buttons = await page.$$("button.tj-icon");
      assert.ok(buttons.length >= 4, `${name}: only ${buttons.length} icon buttons found`);
      for (const b of buttons) {
        const label = await b.evaluate((e) => e.getAttribute("aria-label") || e.id);
        const png = (await b.screenshot()).toString("base64");
        // count the pixels that clearly differ from the button's own background
        const ink = await page.evaluate(async (src) => {
          const img = new Image(); img.src = "data:image/png;base64," + src; await img.decode();
          const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
          const g = c.getContext("2d"); g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data;
          const at = (x, y) => (y * c.width + x) * 4, m = at(3, c.height >> 1), bg = [d[m], d[m + 1], d[m + 2]];
          let n = 0;
          for (let y = 4; y < c.height - 4; y++) for (let x = 4; x < c.width - 4; x++) {
            const i = at(x, y);
            if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 120) n++;
          }
          return n;
        }, png);
        assert.ok(ink > 15, `${name}: the "${label}" button draws no icon (${ink} dark pixels)`);
      }
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
});

test("the crossing, under every control and at every size, keeps its waiting counts on screen and apart", { timeout: 200000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  const problems = [];
  try {
    for (const [name, w, h, touch] of [["chrome folded", 386, 534, true], ["duo portrait", 669, 755, true], ["duo landscape", 871, 553, true], ["laptop", 1200, 800, false], ["desktop", 1440, 900, false]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(`http://localhost:${server.address().port}/traffic/index.html`);
      await page.waitForFunction(() => window.traffic?.state?.road);
      for (const kind of ["crossing", "grid"]) for (const control of ["light", "stop", "yield", "roundabout"]) {
        const got = await page.evaluate(async ([kind, control]) => {
          const t = window.traffic, panel = document.querySelector("control-panel");
          panel.removeAttribute("collapsed");
          document.querySelector(`#roads .btn[data-road="${kind}"]`).click();
          document.querySelector(`#control .btn[data-control="${control}"]`).click();
          panel.setAttribute("collapsed", "");
          t.layout();
          t.state.road.waiting = t.state.road.waiting.map(() => 37); t.state.road.inflow = 0;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          // the streets stay out of the header, the bar and the footer: look at the canvas right
          // where the north-south street would run under each of them
          const cv = document.getElementById("view"), g = cv.getContext("2d"), k = cv.width / innerWidth;
          const under = [...document.querySelectorAll(".tj-head > *, #bar, mike-footer")].map((el) => el.getBoundingClientRect()).filter((r) => r.height);
          let onText = 0;
          for (const r of under) for (let y = r.top + 2; y < r.bottom - 2; y += 3) {
            const d = g.getImageData(Math.round(t.L.center.x * k), Math.round(y * k), 1, 1).data;
            if (d[0] + d[1] + d[2] < 400) onText++;   // asphalt is dark; the land is light
          }
          // the streets as screen rectangles (one lane each way: half a street is a lane wide)
          const hw = 3.7 * t.L.ppm, c = t.L.center;
          await new Promise((r) => setTimeout(r, 400));
          const waitShown = document.getElementById("s-wait-wrap").hidden ? null : +document.getElementById("s-wait").textContent.replace(/,/g, "");
          const waitTotal = t.state.road.waiting.reduce((a, b) => a + b, 0);
          return { waitShown, waitTotal, signs: t.signs(), boxes: t.overlays(), safe: t.L.safe, active: document.querySelector("#control .is-active")?.dataset.control, onText, hw, xs: t.state.road.J.map((J) => c.x + J.o[0] * t.L.ppm), ys: t.state.road.J.map((J) => c.y + J.o[1] * t.L.ppm) };
        }, [kind, control]);
        const name0 = name; { const name = `${name0} ${kind}`;
        for (const b of got.boxes.filter((b) => b.id.startsWith("waiting"))) {
          const onNS = got.xs.some((x) => b.left < x + got.hw && b.right > x - got.hw), onEW = got.ys.some((y) => b.top < y + got.hw && b.bottom > y - got.hw);
          if (onNS || onEW) problems.push(`${name} ${control}: ${b.id} sits on the street`);
          for (const o of got.signs) if (b.left < o.right && o.left < b.right && b.top < o.bottom && o.top < b.bottom) problems.push(`${name} ${control}: ${b.id} sits on ${o.id}`);
        }
        if (got.onText) problems.push(`${name} ${control}: the street is drawn under the header, bar or footer text`);
        if (got.active !== control) problems.push(`${name}: the ${control} button isn't shown as picked`);
        const waits = got.boxes.filter((b) => b.id.startsWith("waiting"));
        if (kind === "grid" && !(Math.abs(got.waitShown - got.waitTotal) <= 30))   // (cars keep driving in while it reads)
          problems.push(`${name} ${control}: the readout shows ${got.waitShown} waiting, not ${got.waitTotal}`);
        if (waits.length !== (kind === "grid" ? 0 : 4)) problems.push(`${name} ${control}: ${waits.length} of 4 waiting counts drawn`);
        for (const b of got.boxes) {
          if (b.left < got.safe.left - 0.5 || b.right > got.safe.right + 0.5 || b.top < got.safe.top - 0.5 || b.bottom > got.safe.bottom + 0.5) problems.push(`${name} ${control}: ${b.id} outside the margins`);
          for (const o of got.boxes) if (o !== b && b.left < o.right && o.left < b.right && b.top < o.bottom && o.top < b.bottom) problems.push(`${name} ${control}: ${b.id} overlaps ${o.id}`);
        }
        }
      }
      if (errors.length) problems.push(`${name}: ${errors.join("; ")}`);
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
  assert.deepEqual([...new Set(problems)], []);
});

// Every slider on every road changes the sim without stopping it: moving the arrivals slider
// on the crossing once froze it for good.
test("every slider on every road keeps the sim running", { timeout: 200000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`http://localhost:${server.address().port}/traffic/index.html`);
    await page.waitForFunction(() => window.traffic?.state?.road);
    const roads = await page.evaluate(() => [...document.querySelectorAll("#roads .btn")].map((b) => b.dataset.road));
    for (const road of roads) {
      const got = await page.evaluate(async (road) => {
        const frames = (n) => new Promise((ok) => { const f = () => (--n ? requestAnimationFrame(f) : ok()); requestAnimationFrame(f); });
        const panel = document.querySelector("control-panel");
        panel.removeAttribute("collapsed");
        document.querySelector(`#roads .btn[data-road="${road}"]`).click();
        await frames(3);
        const out = [];
        for (const el of document.querySelectorAll("control-panel input[type=range]")) {
          if (el.closest("[hidden]")) continue;
          for (const v of [el.max, el.min, (+el.min + +el.max) / 2]) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }
          // (long enough for a few cars to arrive, then check it's still going)
          await frames(90);
          const t0 = window.traffic.state.road.time;
          await frames(10);
          if (!(window.traffic.state.road.time > t0)) out.push(`${road}: the sim stopped after moving #${el.id}`);
        }
        return out;
      }, road);
      problems.push(...got);
    }
    if (errors.length) problems.push(errors.join("; "));
  } finally { await browser.close(); server.close(); }
  assert.deepEqual([...new Set(problems)], []);
});

const SIZES = [["chrome folded", 386, 534, true], ["phone", 375, 812, true], ["duo landscape", 871, 553, true], ["desktop", 1440, 900, false]];
const ROADS = ["ring", "open", "merge", "zipper"];

test("every road keeps its canvas text inside the margins, at every lane count and size", { timeout: 300000 }, async () => {
  const server = await serve();
  const url = `http://localhost:${server.address().port}/traffic/index.html`;
  const browser = await chromium.launch();
  const problems = [];
  const labelLeft = {};   // the waiting label's left edge, by size and lanes, for each road with an entrance
  const labelTop = {};    // and its top edge
  const roadY = {};       // where a straight road runs across the screen, by size and lanes
  try {
    for (const [name, w, h, touch] of SIZES) {
      const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(url);
      await page.waitForFunction(() => window.traffic?.state?.road);
      for (const road of ROADS) for (const lanes of [1, 2, 3]) {
        const got = await page.evaluate(async ([road, lanes]) => {
          const t = window.traffic, panel = document.querySelector("control-panel");
          panel.removeAttribute("collapsed");
          document.querySelector(`#roads .btn[data-road="${road}"]`).click();
          const b = document.querySelector(`#lanes .btn[data-lanes="${lanes}"]`);
          if (!b.disabled) b.click();
          panel.setAttribute("collapsed", "");
          t.layout();
          // make every overlay show: a queue at the entrance, and the ring's hint still up
          t.state.road.waiting = 37; t.state.road.inflow = 0; t.state.tappedAt = 0;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const mid = t.roadAt(t.state.road.length / 2);
          return { boxes: t.overlays(), safe: t.L.safe, screen: t.screen(), lanes: t.state.road.lanes, horizontal: Math.abs(Math.cos(mid.a)) > 0.99, roadY: t.L.path.at(0).y };
        }, [road, lanes]);
        // a deer in view stops some cars; then a driver in view dozes off, and we pause and read
        const spot = await page.evaluate(() => { const t = window.traffic, v = t.view(), q = t.roadAt(t.state.road.ring ? t.state.road.length * 0.3 : v.lo + (v.hi - v.lo) * 0.7); t.state.paused = false; return { x: q.x, y: q.y }; });
        if (touch) await page.touchscreen.tap(spot.x, spot.y); else await page.mouse.click(spot.x, spot.y);
        await page.waitForTimeout(2500);
        const later = await page.evaluate(async () => {
          const t = window.traffic, v = t.view(), road = t.state.road;
          const seen = road.cars.filter((c) => c.x > v.lo + 10 && c.x < v.hi - 10);
          if (seen.length) seen[Math.floor(seen.length / 2)].asleep = 1;
          t.state.paused = true;
          await new Promise((r) => setTimeout(r, 400));
          const stoppedNow = road.cars.filter((c) => !c.gone && c.x >= v.lo && c.x <= v.hi + 4.5 && c.v < 2 * 0.44704).length;
          return { boxes: t.overlays(), shown: document.getElementById("s-stopped").textContent, stoppedNow, any: road.cars.length };
        });
        if (later.any && String(later.stoppedNow) !== later.shown) problems.push(`${name} ${road} ${lanes} lanes: stats say ${later.shown} stopped, ${later.stoppedNow} cars in view are under 2 mph`);
        if (!later.boxes.some((b) => b.id === "zzz")) problems.push(`${name} ${road} ${lanes} lanes: no zzz drawn for a dozing driver`);
        const all = [...got.boxes, ...later.boxes.filter((b) => b.id === "zzz")];
        for (const a of later.boxes) for (const b of later.boxes) if (a !== b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
          problems.push(`${name} ${road} ${lanes} lanes: "${a.id}" overlaps "${b.id}"`);
        await page.evaluate(() => { window.traffic.state.paused = false; });
        const { screen } = got, boxes = all;
        const want = road === "ring" ? [] : ["waiting"];
        // (keyed by the lanes actually on the road: a merge never has fewer than two)
        if (road !== "ring") labelLeft[`${name} ${got.lanes} lanes`] = { ...(labelLeft[`${name} ${got.lanes} lanes`] || {}), [road]: got.boxes.find((b) => b.id === "waiting")?.left };
        if (road !== "ring") labelTop[`${name} ${got.lanes} lanes`] = { ...(labelTop[`${name} ${got.lanes} lanes`] || {}), [road]: got.boxes.find((b) => b.id === "waiting")?.top };
        if (road !== "ring" && got.horizontal) roadY[`${name} ${got.lanes} lanes`] = { ...(roadY[`${name} ${got.lanes} lanes`] || {}), [road]: got.roadY };
        for (const id of want) if (!boxes.some((b) => b.id === id)) problems.push(`${name} ${road} ${lanes} lanes: no "${id}" label drawn`);
        for (const b of boxes) {
          const m = screen.EDGE - 0.5;
          if (b.left < m || b.top < m || b.right > screen.W - m || b.bottom > screen.H - m)
            problems.push(`${name} ${road} ${lanes} lanes: "${b.id}" at ${Math.round(b.left)},${Math.round(b.top)}–${Math.round(b.right)},${Math.round(b.bottom)} is within ${screen.EDGE}px of the edge`);
        }
      }
      if (errors.length) problems.push(`${name}: page errors ${errors.join(" | ")}`);
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  // and it sits in the same place on every road with an entrance, not just inside the margin
  for (const [k, v] of Object.entries(labelLeft)) {
    const xs = Object.values(v).filter((x) => x != null);
    if (Math.max(...xs) - Math.min(...xs) > 2) problems.push(`${k}: waiting label at different places: ${JSON.stringify(v)}`);
  }
  for (const [k, v] of Object.entries(labelTop)) {
    const ys = Object.values(v).filter((y) => y != null);
    if (Math.max(...ys) - Math.min(...ys) > 1) problems.push(`${k}: waiting label at different heights: ${JSON.stringify(v)}`);
  }
  // and the straight roads run across the screen at the same height, whatever the header says
  for (const [k, v] of Object.entries(roadY)) {
    const ys = Object.values(v);
    if (Math.max(...ys) - Math.min(...ys) > 1) problems.push(`${k}: road at different heights: ${JSON.stringify(v)}`);
  }
  assert.deepEqual(problems, []);
});

// Zoom and pan: the wheel zooms around the cursor, a drag pans, a click still sends a deer, two
// fingers pinch, a new road opens fitted and a new grid size keeps the zoom.
test("zoom and pan on every road, without losing tap-for-deer", { timeout: 200000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  const url = `http://localhost:${server.address().port}/traffic/index.html`;
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.goto(url);
    await page.waitForFunction(() => window.traffic?.state?.road);
    await page.waitForTimeout(300);
    const T = (f, a) => page.evaluate(f, a);
    for (const kind of ["ring", "open", "merge", "zipper", "crossing", "grid"]) {
      await T((k) => document.querySelector(`#roads .btn[data-road="${k}"]`).click(), kind);
      await page.waitForTimeout(200);
      assert.equal((await T(() => window.traffic.zoom())).z, 1, `${kind} opens fitted`);
      // wheel in at a point: that point stays under the cursor
      const at = await T(() => { const s = window.traffic.L.safe; return { x: Math.round((s.left + s.right) / 2 + 60), y: Math.round((s.top + s.bottom) / 2 + 40) }; });
      await page.mouse.move(at.x, at.y);
      const before = await T(() => window.traffic.zoom());
      for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -200);
      await page.waitForTimeout(100);
      const v = await T(() => window.traffic.zoom());
      assert.ok(v.z > 2, `${kind}: wheel zoomed to ${v.z}`);
      const wx = (at.x - before.x) / before.z, wy = (at.y - before.y) / before.z;
      assert.ok(Math.abs(wx * v.z + v.x - at.x) < 1.5 && Math.abs(wy * v.z + v.y - at.y) < 1.5, `${kind}: zoom kept the cursor's point`);
      // drag pans
      await page.mouse.down(); await page.mouse.move(at.x - 80, at.y - 50, { steps: 5 }); await page.mouse.up();
      const p = await T(() => window.traffic.zoom());
      assert.ok(Math.abs(p.x - v.x + 80) < 2 && Math.abs(p.y - v.y + 50) < 2, `${kind}: drag panned`);
      // labels stay inside the safe area while zoomed
      await page.waitForTimeout(400);
      const { boxes, safe } = await T(() => ({ boxes: window.traffic.overlays(), safe: window.traffic.L.safe }));
      for (const b of boxes) assert.ok(b.left >= safe.left - 0.5 && b.right <= safe.right + 0.5 && b.top >= safe.top - 0.5 && b.bottom <= safe.bottom + 0.5, `${kind}: ${b.id} off the safe area while zoomed`);
      await page.keyboard.press("0");
      assert.equal((await T(() => window.traffic.zoom())).z, 1, `${kind}: 0 resets`);
    }
    // a click on the ring's road, zoomed in, still sends a deer exactly where it was clicked
    await T(() => document.querySelector('#roads .btn[data-road="ring"]').click());
    await page.waitForTimeout(200);
    const spot = await T(() => window.traffic.toScreen(window.traffic.roadAt(window.traffic.state.road.length * 0.6).x, window.traffic.roadAt(window.traffic.state.road.length * 0.6).y));
    await page.mouse.move(spot.x, spot.y);
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -200);
    await page.waitForTimeout(100);
    const n0 = await T(() => window.traffic.state.road.deer.length);
    await page.mouse.click(spot.x, spot.y);
    const d = await T(() => { const r = window.traffic.state.road; return { n: r.deer.length, x: r.deer.at(-1)?.x, want: r.length * 0.6 }; });
    assert.equal(d.n, n0 + 1, "a click while zoomed sends a deer");
    assert.ok(Math.abs(d.x - d.want) < 8, `deer at ${d.x}, clicked at ${d.want}`);
    // a drag is not a tap
    await page.mouse.move(spot.x, spot.y); await page.mouse.down(); await page.mouse.move(spot.x + 40, spot.y, { steps: 4 }); await page.mouse.up();
    assert.equal(await T(() => window.traffic.state.road.deer.length), n0 + 1, "a drag sent no deer");
    // the grid keeps its zoom when its size changes
    await T(() => document.querySelector('#roads .btn[data-road="grid"]').click());
    await page.waitForTimeout(200);
    await page.mouse.move(600, 400);
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -200);
    const z = (await T(() => window.traffic.zoom())).z;
    await T(() => { const r = document.getElementById("rows"); r.value = 5; r.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.waitForTimeout(200);
    assert.equal((await T(() => window.traffic.zoom())).z, z, "rows change keeps the zoom");
    // zooming back out never leaves the streets blank for a moment: every crossing's middle is
    // asphalt on the very next frame
    await page.keyboard.press("0");
    await page.mouse.move(300, 300);
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -300);
    await page.waitForTimeout(400);   // (the sharp picture at that zoom is drawn by now)
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 300);
    const blank = await T(() => new Promise((ok) => requestAnimationFrame(() => {
      const t = window.traffic, L = t.L, cv = document.getElementById("view"), g = cv.getContext("2d"), dpr = cv.width / cv.clientWidth;
      const bad = [];
      for (const J of t.state.road.J) {
        const s = t.toScreen(L.center.x + J.o[0] * L.ppm, L.center.y + J.o[1] * L.ppm);
        if (s.x < 0 || s.y < L.band.top + 40 || s.x > cv.clientWidth || s.y > L.band.bottom - 40) continue;
        const d = g.getImageData(Math.round(s.x * dpr), Math.round(s.y * dpr), 1, 1).data;
        if (Math.abs(d[0] - 236) + Math.abs(d[1] - 230) + Math.abs(d[2] - 216) < 30) bad.push(J.id);   // bare land showing
      }
      ok({ bad, z: t.zoom().z, since: performance.now() });
    })));
    assert.ok(blank.z < 2, `zoomed back out to ${blank.z}`);
    assert.deepEqual(blank.bad, [], "crossings drawn blank right after zooming out");

    await page.close();

    // a phone: two fingers pinch apart to zoom in
    const ctx = await browser.newContext({ viewport: { width: 386, height: 534 }, hasTouch: true, isMobile: true });
    const ph = await ctx.newPage();
    await ph.goto(url);
    await ph.waitForFunction(() => window.traffic?.state?.road);
    await ph.waitForTimeout(300);
    const cdp = await ctx.newCDPSession(ph);
    const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await touch("touchStart", [[160, 280], [220, 280]]);
    for (let i = 1; i <= 6; i++) await touch("touchMove", [[160 - i * 15, 280], [220 + i * 15, 280]]);
    await touch("touchEnd", []);
    await ph.waitForTimeout(100);
    const pz = (await ph.evaluate(() => window.traffic.zoom())).z;
    assert.ok(pz > 2, `pinch zoomed to ${pz}`);
    await ctx.close();
  } finally {
    await browser.close(); server.close();
  }
});

// The stats line fits on one line at the folded iPhone Duo's width, with the grid's biggest numbers.
test("the grid's stats line fits on one line on a phone, even with the biggest counts", { timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 386, height: 534 }, isMobile: true, hasTouch: true });
    await page.goto(`http://localhost:${server.address().port}/traffic/index.html`);
    await page.waitForFunction(() => window.traffic?.state?.road);
    await page.evaluate(() => document.querySelector('#roads .btn[data-road="grid"]').click());
    await page.waitForTimeout(1500);
    await page.evaluate(() => { window.traffic.state.paused = true; });
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => {
      const $ = (id) => document.getElementById(id);
      $("stats").classList.remove("tj-none"); $("s-wait-wrap").hidden = false;
      $("s-speed").textContent = "29 mph"; $("s-flow").textContent = "12k"; $("s-stopped").textContent = "9.9k"; $("s-wait").textContent = "9.9k";
      const s = $("stats").getBoundingClientRect(), line = parseFloat(getComputedStyle($("stats")).fontSize) * 1.6;
      return { right: Math.max(...[...document.querySelectorAll("#s-all > span")].map((e) => e.getBoundingClientRect().right)), h: s.height, line, W: innerWidth };
    });
    assert.ok(r.right <= r.W - 8, `stats run to ${r.right} of ${r.W}`);
    assert.ok(r.h < r.line, `stats wrap onto a second line (${r.h}px tall)`);
  } finally { await browser.close(); server.close(); }
});

// The graph: it fills as the sim runs, a setting change draws a line in it, and tapping a number
// graphs that one instead.
test("the graph records each stat, marks a setting change, and switches stat on a tap", { timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.clock.install();
    await page.goto(`http://localhost:${server.address().port}/traffic/index.html`);
    await page.clock.runFor(500);
    await page.evaluate(() => document.querySelector('#roads .btn[data-road="grid"]').click());
    await page.clock.runFor(8000);
    let g = await page.evaluate(() => window.traffic.graph());
    assert.ok(g.pts > 3, `only ${g.pts} points after 8 s`);
    assert.equal(g.marks, 0, "switching road starts a fresh graph");
    await page.evaluate(() => { const el = document.getElementById("arrivals"); el.value = 100; el.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.clock.runFor(2000);
    g = await page.evaluate(() => window.traffic.graph());
    assert.equal(g.marks, 1, "a setting change marks the graph once");
    await page.click('[data-metric="stopped"]');
    g = await page.evaluate(() => window.traffic.graph());
    assert.equal(g.metric, "stopped");
    assert.ok(await page.evaluate(() => document.querySelector('[data-metric="stopped"]').classList.contains("is-graphed")));
  } finally { await browser.close(); server.close(); }
});

// Closing streets: a tap on a block closes it, another opens it, and a crossing's last way out
// can't be closed.
test("a tap on the grid closes a street and another opens it", { timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.goto(`http://localhost:${server.address().port}/traffic/index.html`);
    await page.waitForFunction(() => window.traffic?.state?.road);
    await page.evaluate(() => document.querySelector('#roads .btn[data-road="grid"]').click());
    await page.waitForTimeout(300);
    const pick = async () => (await page.evaluate(() => window.traffic.blocks())).find((b) => b.mid.x > 200 && b.mid.x < 1000 && b.mid.y > 250 && b.mid.y < 700);
    const b = await pick();
    await page.mouse.click(b.mid.x, b.mid.y);
    let now = (await page.evaluate(() => window.traffic.blocks())).find((x) => x.id === b.id);
    assert.ok(now.closed, "a tap closed it");
    assert.equal((await page.evaluate(() => window.traffic.graph())).marks, 1, "closing marks the graph");
    await page.mouse.click(b.mid.x, b.mid.y);
    now = (await page.evaluate(() => window.traffic.blocks())).find((x) => x.id === b.id);
    assert.ok(!now.closed, "another tap opened it");
    // close every street: at least one way out of each crossing stays open
    const all = await page.evaluate(() => window.traffic.blocks());
    for (const x of all) if (x.mid.y > 120 && x.mid.y < 760) await page.mouse.click(x.mid.x, x.mid.y);
    const left = await page.evaluate(() => window.traffic.state.road.J.filter((J) => J.outb.every((o) => !o || o.closed)).length);
    assert.equal(left, 0, "a crossing was left with no way out");
  } finally { await browser.close(); server.close(); }
});
