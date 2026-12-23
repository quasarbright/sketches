// The controls sit straight on the scene, so nothing else keeps them apart: at every size, with
// every lens, no two of them overlap, nothing runs off the window, and no label is cut off.
// Needs Playwright; skipped without it.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { PLACES } from "./places.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", png: "image/png", webp: "image/webp" };
let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch {}

// [width, height, touch]: desktops, a small laptop window, then phones (the last six are Mike's
// iPhone Duo in Chrome, folded and unfolded both ways, and ordinary phones)
const SIZES = [[1400, 860], [1920, 1080], [2560, 1440], [1180, 760], [1000, 640], [960, 600], [800, 450],
  [386, 534, true], [669, 755, true], [871, 553, true], [360, 640, true], [390, 844, true], [1180, 820, true]];

async function open(browser, [width, height, touch], place) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch });
  // only the layout matters here: frames never run, so nothing waits on software rendering
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await page.route("http://pv.test/**", (r) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (!existsSync(f)) return r.fulfill({ status: 404 });
    r.fulfill({ status: 200, contentType: TYPES[f.split(".").pop()] || "application/octet-stream", body: readFileSync(f) });
  });
  await page.goto(`http://pv.test/perspectivent/index.html?place=${place}`);
  await page.waitForFunction(() => window.pv, null, { polling: 100, timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

// runs in the page: every lens, folded and open, plus a long typed function; returns what's wrong
function look() {
  const bad = [], seen = (e) => e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const parts = { title: ".title", hint: "#hint", "place button": "#placeBtn", "button bar": ".pv-bar", "side view": "#diagram",
    function: "#fRow", angles: "#angle", caption: "#caption", sliders: ".rows", "more button": "#more", lenses: "#chips",
    footer: "mike-footer", stick: "#stick", jump: "#jump", down: "#down" };
  const check = (what) => {
    const boxes = Object.entries(parts).map(([name, sel]) => [name, document.querySelector(sel)]).filter(([, e]) => seen(e) && e.textContent !== "" || e?.matches?.("canvas, #stick") && seen(e))
      .map(([name, e]) => {
        let r = e.getBoundingClientRect();
        if (name === "hint" || name === "caption") { const g = document.createRange(); g.selectNodeContents(e); r = g.getBoundingClientRect(); }
        return [name, r];
      }).filter(([, r]) => r.width && r.height);
    for (const [name, r] of boxes) if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(`${what}: ${name} runs off the window`);
    boxes.forEach(([a, p], i) => boxes.slice(i + 1).forEach(([b, q]) => {
      const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (x > 0.5 && y > 0.5) bad.push(`${what}: ${a} and ${b} overlap by ${Math.round(x)}×${Math.round(y)}`);
    }));
    for (const h of document.querySelectorAll(".control-head")) if (seen(h) && h.scrollWidth > h.clientWidth + 1) bad.push(`${what}: "${h.textContent.trim()}" doesn't fit`);
    if (seen(document.querySelector("#fyRow"))) for (const i of [fx, fy]) if (i.clientWidth < 30) bad.push(`${what}: no room to type a function`);
  };
  // the longest hint, the one while you're looking around with the mouse
  if (!matchMedia("(pointer: coarse)").matches) document.querySelector("#hint").innerHTML = "<kbd>WASD</kbd> fly · <kbd>Space</kbd>/<kbd>Ctrl</kbd> up and down · <kbd>Shift</kbd> fast · <kbd>F</kbd> walk · <kbd>P</kbd> <kbd>N</kbd> previous, next lens";
  const small = seen(document.querySelector("#more"));
  for (const open of small ? [false, true] : [false]) {
    if (open) document.querySelector("#more").click();
    for (const b of document.querySelectorAll("#chips .pv-chip")) {
      b.click(); check(`${b.dataset.id}${open ? ", open" : ""}`);
      if (b.dataset.id === "perspective") { pv.setSensorSpread(1.4, -0.4, "A"); pv.syncPanel(); check(`crossing rays${open ? ", open" : ""}`); }
      if (b.dataset.id === "mixed") {
        fy.value = "z + log(1 + z) * sin(z) / 2 + sqrt(z)"; fy.dispatchEvent(new Event("input")); check(`two lenses, long function${open ? ", open" : ""}`);
      }
    }
    if (open) document.querySelector("#more").click();
  }
  document.querySelector("#mode").click(); check("flying"); document.querySelector("#mode").click();
  // the places' pictures: all there, inside the window, one row, the same height
  document.querySelector("#placeBtn").click();
  const tiles = [...document.querySelectorAll(".pv-place")].map((e) => e.getBoundingClientRect());
  if (tiles.some((r) => r.left < 0 || r.right > innerWidth || r.bottom > innerHeight)) bad.push("the places run off the window");
  if (new Set(tiles.map((r) => `${Math.round(r.top)},${Math.round(r.height)}`)).size !== 1) bad.push("the places aren't one even row");
  for (const e of document.querySelectorAll(".pv-place span")) if (e.scrollWidth > e.clientWidth + 1) bad.push(`"${e.textContent}" is cut off`);
  if (document.querySelectorAll(".pv-place.is-on").length !== 1) bad.push("exactly one place should be marked");
  document.querySelector("#placeBtn").click();
  return bad;
}

test("controls never overlap or run off the window, any size, any lens", { skip: !chromium && "playwright not installed", timeout: 300000 }, async () => {
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const bad = [], jobs = SIZES.map((s, i) => [s, PLACES[i % PLACES.length].id]);
    await Promise.all([0, 1, 2].map(async () => {
      for (let j; (j = jobs.shift());) {
        const page = await open(browser, ...j);
        bad.push(...(await page.evaluate(look)).map((b) => `${j[0].slice(0, 2).join("×")} ${b}`));
        await page.close();
      }
    }));
    assert.deepEqual(bad, [], "\n" + bad.join("\n"));
  } finally {
    await browser.close();
  }
});
