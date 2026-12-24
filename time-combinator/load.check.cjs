// A file that doesn't arrive (GitHub Pages sometimes answers 503 for one of them) mustn't leave an empty page: it tries again
// by itself, and says so if that doesn't help.
// node load.check.cjs <url>
const { chromium } = require("playwright");
(async () => {
  const url = process.argv[2] || "http://localhost:8765/time-combinator/", b = await chromium.launch(); let bad = 0;
  const ok = (what, yes) => { if (!yes) bad++; console.log(yes ? "ok  " : "BAD ", what); };
  for (const file of ["main.js", "cables.js", "style.css"]) for (const times of [1, 3, 99]) {
    const p = await (await b.newContext()).newPage(); let left = times, loads = 0;
    await p.route(new RegExp(file.replace(".", "\\.") + "\\?"), (r) => (loads++, left-- > 0 ? r.fulfill({ status: 503, body: "" }) : r.continue()));
    await p.goto(url + "closing-time/?teach");
    if (times < 99) { await p.waitForFunction((n) => window.__tc?.S.levelId === "closing-time" && sessionStorage.getItem("tc:loads") === "0" && getComputedStyle(document.querySelector("#board-wrap")).position, times, { timeout: 15000 }).then(() => p.waitForTimeout(300)).then(() => ok(`${file} missing ${times}x: the level opens, address kept`, true), () => ok(`${file} missing ${times}x`, false)); ok("no more loads than it takes", loads === times + 1); }
    else { await p.getByText("Try again").waitFor({ timeout: 15000 }).then(() => ok(`${file} never comes: it says so`, true), () => ok(`${file} never comes`, false)); ok("and stops trying", loads === 4); }
    await p.close();
  }
  await b.close(); console.log(bad ? bad + " failed" : "all good"); process.exit(bad ? 1 : 0);
})();
