// node ages.check.cjs [url]: nothing about him may pop as he ages. Draws every quarter turn in one color and compares neighbors:
// no quarter of a turn may hold most of the change around it
const { chromium } = require("playwright");
(async () => {
  const url = process.argv[2] || "http://localhost:8765/time-combinator/", b = await chromium.launch(), p = await b.newPage(); let bad = 0;
  await p.goto(url); await p.waitForFunction(() => window.__tc);
  {
    const d = await p.evaluate(async () => {
      const { person } = await import(performance.getEntriesByType("resource").find((e) => /\/person\.js/.test(e.name)).name);
      const S = 160, cv = new OffscreenCanvas(S, S), c = cv.getContext("2d", { willReadFrequently: true }), out = []; let last;
      for (let a = 0; a <= 99; a += .25) { c.clearRect(0, 0, S, S); c.fillStyle = "#1f2734"; c.fillRect(0, 0, S, S); c.save(); c.scale(S, S); person(c, { hue: 200, show: 50 }, a, [0, 0]); c.restore(); const d = c.getImageData(0, 0, S, S).data; if (last) { let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - last[i]) + Math.abs(d[i + 1] - last[i + 1]) + Math.abs(d[i + 2] - last[i + 2]) > 90) n++; out.push([a, n]); } last = d; }
      return out;
    });
    const pops = d.filter(([, n], i) => n > 130 && n > .6 * d.slice(Math.max(0, i - 3), i + 4).reduce((q, v) => q + v[1], 0));
    console.log("biggest change", Math.max(...d.map((v) => v[1])), "px of 25600;", pops.length ? "POPS at " + pops.map((v) => v.join(":")).join(" ") : "ok"); bad += pops.length;
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
