// node human.check.cjs [url]: nothing about him may pop as he ages. Draws every quarter turn in one color and compares neighbors:
// a change of more than half a percent of the picture must not stand out from the changes around it
const { chromium } = require("playwright");
(async () => {
  const url = process.argv[2] || "http://localhost:8123/time-combinator/human/", b = await chromium.launch(), p = await b.newPage(); let bad = 0;
  await p.goto(url + "sheet.html"); await p.waitForFunction("window.ready");
  for (const who of ["beard", "hair", "robot"]) {
    const d = await p.evaluate((who) => {
      const { DESIGN } = A, S = 160, cv = new OffscreenCanvas(S, S), c = cv.getContext("2d", { willReadFrequently: true }), out = []; DESIGN.now = who; let last;
      for (let a = 0; a <= 99; a += .25) { c.clearRect(0, 0, S, S); c.fillStyle = "#1f2734"; c.fillRect(0, 0, S, S); A.draw(c, S, a); const d = c.getImageData(0, 0, S, S).data; if (last) { let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - last[i]) + Math.abs(d[i + 1] - last[i + 1]) + Math.abs(d[i + 2] - last[i + 2]) > 90) n++; out.push([a, n]); } last = d; }
      return out;
    }, who);
    const pops = d.filter(([, n], i) => { const near = d.slice(Math.max(0, i - 6), i + 7).map((v) => v[1]).sort((x, y) => x - y), mid = near[near.length >> 1]; return n > 130 && n > 2.5 * mid; });
    console.log(who, "biggest change", Math.max(...d.map((v) => v[1])), "px of 25600;", pops.length ? "POPS at " + pops.map((v) => v.join(":")).join(" ") : "ok"); bad += pops.length;
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
