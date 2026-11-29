// UI test: every road at every lane count, on phone and desktop sizes, keeps the text it draws on
// the canvas (the waiting count, the ring's hint) inside the safe margins. All roads draw that text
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

const SIZES = [["chrome folded", 386, 534, true], ["phone", 375, 812, true], ["duo landscape", 871, 553, true], ["desktop", 1440, 900, false]];
const ROADS = ["ring", "open", "merge", "zipper"];

test("every road keeps its canvas text inside the margins, at every lane count and size", { timeout: 300000 }, async () => {
  const server = await serve();
  const url = `http://localhost:${server.address().port}/traffic/index.html`;
  const browser = await chromium.launch();
  const problems = [];
  const labelLeft = {};   // the waiting label's left edge, by size and lanes, for each road with an entrance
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
        const { boxes, screen } = got;
        const want = road === "ring" ? [] : ["waiting"];
        // (keyed by the lanes actually on the road: a merge never has fewer than two)
        if (road !== "ring") labelLeft[`${name} ${got.lanes} lanes`] = { ...(labelLeft[`${name} ${got.lanes} lanes`] || {}), [road]: boxes.find((b) => b.id === "waiting")?.left };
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
  // and the straight roads run across the screen at the same height, whatever the header says
  for (const [k, v] of Object.entries(roadY)) {
    const ys = Object.values(v);
    if (Math.max(...ys) - Math.min(...ys) > 1) problems.push(`${k}: road at different heights: ${JSON.stringify(v)}`);
  }
  assert.deepEqual(problems, []);
});
