// Holding a button down must not move the board. On touch screens the room is fitted between the buttons, and a button
// sinks when it's pressed (Mike: "when I go up on Both Ways, the whole level jitters").
// node press.check.cjs <url> [level ids]
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), url = process.argv[2] || "http://localhost:8765/time-combinator/", only = process.argv.slice(3); let bad = 0, looked = 0;
  await Promise.all([[669, 755], [669, 749], [871, 553], [844, 390]].map(async ([width, height]) => {
    const p = await b.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true }); await p.goto(url); await p.waitForFunction(() => window.__tc);
    const at = () => p.evaluate(() => { const r = document.querySelector("#board").getBoundingClientRect(); return [r.left, r.top, r.width].map((v) => v.toFixed(1)).join(); });
    for (const id of only.length ? only : await p.evaluate(() => __tc.LEVELS.map((l) => l.id))) {
      await p.evaluate((id) => __tc.playLevel(__tc.LEVELS.find((l) => l.id === id), true), id); for (let q, w; (w = await at()) !== q; q = w) await p.waitForTimeout(80); // a busy machine takes a while to lay a level out
      for (const a of ["up", "right"]) {
        const was = await at(), r = await p.locator(`.tc-pad [data-act=${a}]`).boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(45);
        const now = await at(); await p.mouse.up(); await p.waitForTimeout(30); looked++; if (was !== now) { bad++; console.log(`BAD ${id} ${width}x${height}, ${a} held: board at ${was}, then ${now}`); }
      }
    }
  }));
  console.log(bad ? `FAIL: ${bad}` : `OK: ${looked} presses, the board never moved`); await b.close(); process.exit(bad ? 1 : 0);
})();
