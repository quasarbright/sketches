// Drives the editor in a real browser with a real mouse.
//   python3 -m http.server 8941   (from the sketches folder)
//   node --test marble-computer/ui.test.mjs
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const URL = process.env.MARBLE_URL ?? "http://localhost:8941/marble-computer/";
let browser, page;
const errors = [];
before(async () => {
  browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"] });
  page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (e) => errors.push(e.stack));
  await page.goto(URL);
  await page.waitForFunction("window.marble", null, { timeout: 60000 });
});
after(async () => { await browser.close(); assert.deepEqual(errors, []); });

const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const at = (x, y, z) => page.evaluate((c) => window.marble.screen(...c), [x, y, z]);
const mid = (x, y, z) => at(x + 0.5, y, z + 0.5);   // the middle of a cell's floor
const move = async (p, steps = 6) => { await page.mouse.move(p.x, p.y, { steps }); await settle(); };
const click = async (p) => { await move(p); await page.mouse.down(); await page.mouse.up(); await settle(); };
const dragTo = async (from, ...to) => { await move(from); await page.mouse.down(); for (const p of to) await move(p, 8); await page.mouse.up(); await settle(); };
const parts = () => page.evaluate(() => [...window.marble.design.parts.values()]);
const cells = async () => (await parts()).map((p) => `${p.kind} ${p.x},${p.y},${p.z}`).sort();
const selected = () => page.evaluate(() => window.marble.selected.length);
const handle = (type, axis) => page.evaluate(([t, a]) => { const g = window.marble.gizmo().find((h) => h.type === t && (a === undefined || h.axis === a || h.id === a)); return g && (g.type === "arrow" ? { x: (g.a.x + g.b.x) / 2, y: (g.a.y + g.b.y) / 2 } : g.at); }, [type, axis]);
const press = async (k) => { await page.keyboard.press(k); await settle(); };

beforeEach(async () => {
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.click('[data-example="blank"]');
  await page.evaluate(() => { window.marble.freeze(true); });
  await page.waitForTimeout(700);
});

test("dragging with track lays a joined path, in one undo step", async () => {
  await press("1");
  await dragTo(await mid(-3, 0.25, 0), await mid(1, 0.25, 0), await mid(1, 0.25, 2));
  const p = await parts();
  assert.equal(p.length, 7);
  assert.deepEqual(p.map((q) => q.dir), [0, 0, 0, 0, 1, 1, 1]);
  await press("Control+z"); assert.equal((await parts()).length, 0);
  await press("Control+Shift+z"); assert.equal((await parts()).length, 7);
});

test("clicking a part's face builds against it, and the hover shows it first", async () => {
  await press("8");
  await click(await mid(0, 0, 0));
  await move(await mid(0, 1, 0));
  assert.deepEqual(await page.evaluate(() => { const s = window.marble.showing(), p = s.design.parts.get(s.ids[0]); return [p.x, p.y, p.z]; }), [0, 1, 0]);
  await page.mouse.down(); await page.mouse.up(); await settle();
  assert.deepEqual(await cells(), ["tally 0,0,0", "tally 0,1,0"]);
});

test("R turns what's about to be placed", async () => {
  await press("1"); await move(await mid(0, 0, 0)); await press("r");
  await click(await mid(0, 0, 0));
  assert.equal((await parts())[0].dir, 1);
});

test("Ctrl replaces the part you point at, Alt click picks up its kind", async () => {
  await press("1"); await dragTo(await mid(-2, 0.25, 0), await mid(2, 0.25, 0));
  await press("4"); await page.keyboard.down("Control"); await click(await mid(0, 0.5, 0)); await page.keyboard.up("Control");
  assert.ok((await cells()).includes("lever 0,0,0")); assert.equal((await parts()).length, 5);
  await page.keyboard.down("Alt"); await click(await mid(1, 0.2, 0)); await page.keyboard.up("Alt");
  assert.ok(await page.locator('[data-kind="track"].is-active').count());
});

test("one click places one part, wherever on the face you click", async () => {
  await press("1");
  await dragTo(await mid(-2, 0, 0), await mid(2, 0, 0));
  let n = 5;
  for (const [x, dx, dz] of [[-2, 0.1, 0.1], [0, 0.9, 0.15], [2, 0.5, 0.9]]) {
    await press("8"); await click(await at(x + dx, 0.5, dz));
    assert.equal((await parts()).length, ++n);
    assert.ok((await cells()).includes(`tally ${x},1,0`));
  }
});

test("nudging a part through others leaves them alone, and dragging the turn arrow turns", async () => {
  await press("8"); await click(await mid(0, 0, 0)); await press("1"); await click(await mid(2, 0, 0));
  await press("v"); await click(await mid(0, 0.9, 0));
  const right = async () => press("ArrowRight");
  await right(); await right();
  assert.equal((await parts()).length, 1);
  await right();
  assert.deepEqual(await cells(), ["tally 3,0,0", "track 2,0,0"]);
  await press("Escape"); await click(await mid(2, 0.3, 0));
  const g = await handle("spin");
  const to = await page.evaluate(() => { const s = window.marble.gizmo().find((h) => h.type === "spin").pts, a = s[0], b = s.at(-1), n = Math.hypot(b.x - a.x, b.y - a.y); return { x: ((b.x - a.x) / n) * 90, y: ((b.y - a.y) / n) * 90 }; });
  await dragTo(g, { x: g.x + to.x, y: g.y + to.y });
  assert.equal((await parts()).find((p) => p.kind === "track").dir, 1);
});

test("double-click changes a bit, and takes a finished machine back to the start", async () => {
  await press("4"); await click(await mid(0, 0, 0)); await press("v");
  const p = await mid(0, 0.3, 0), dir = (await parts())[0].dir;
  await move(p); await page.mouse.dblclick(p.x, p.y); await settle();
  assert.equal((await parts())[0].dir, (dir + 2) % 4);
  assert.equal(await page.evaluate(() => window.marble.sim.beat), 0);
});

async function wall() {   // two tallies high, three wide
  await press("8");
  for (const y of [0, 1]) for (const x of [-1, 0, 1]) await click(await mid(x, y, 0));
  await press("v");
}

test("a dragged box takes what stands in it, and its dots resize it in 3D", async () => {
  await wall();
  await dragTo(await mid(-3, 0, 2), await mid(0, 0, 0));
  assert.equal(await selected(), 4);
  const g = await handle("grip", "grip11"), top = await at(0, 2, 0), one = await at(0, 1, 0);
  await dragTo(g, { x: g.x + one.x - top.x, y: g.y + one.y - top.y });
  assert.equal(await selected(), 2);
  await press("Escape"); assert.equal(await selected(), 0);
});

test("a box started above the floor takes the floor parts that look inside it", async () => {
  await press("8"); await dragTo(await mid(-3, 0, 0), await mid(1, 0, 0));   // a row on the floor
  await click(await mid(-3, 1, 0)); await click(await mid(5, 0, 0));        // one on top of it, one off to the side
  assert.equal((await parts()).length, 7);
  for (const level of [null, 1]) {
    if (level) { for (let i = 0; i < 9 && (await page.evaluate(() => window.marble.level)) !== level; i++) await press("e"); }
    assert.equal(await page.evaluate(() => window.marble.level), level);
    await press("v"); await press("Escape");
    await dragTo(await mid(-3, 2, 0), await mid(1, 1, 0));   // from the top one to the end of the row
    assert.equal(await selected(), 6);
    assert.deepEqual(await page.evaluate(() => [window.marble.region.min, window.marble.region.max]), [[-3, 0, 0], [1, 1, 0]]);
    // the bottom dot takes the floor back out
    const g = await handle("grip", "grip1-1"), lo = await at(0, 0, 0), up = await at(0, 1, 0);
    await dragTo(g, { x: g.x + up.x - lo.x, y: g.y + up.y - lo.y });
    assert.equal(await selected(), 1);
    // and a floor part can be clicked through the raised grid
    await press("Escape"); await click(await mid(5, 0.4, 0));
    assert.equal(await selected(), 1);
    await press("Escape");
  }
});

test("the arrows move a selection along one axis, up and down too", async () => {
  await wall(); await press("Control+a");
  let g = await handle("arrow", 1), a = await at(0, 0, 0), b = await at(0, 3, 0);
  await dragTo(g, { x: g.x + b.x - a.x, y: g.y + b.y - a.y });
  assert.deepEqual([...new Set((await parts()).map((p) => p.y))].sort(), [3, 4]);
  g = await handle("arrow", 0); a = await at(0, 3, 0); b = await at(2, 3, 0);
  await dragTo(g, { x: g.x + b.x - a.x, y: g.y + b.y - a.y });
  assert.deepEqual([...new Set((await parts()).map((p) => p.x))].sort(), [1, 2, 3]);
});

test("dragging a selected part slides the selection, and Alt leaves a copy", async () => {
  await wall();
  await dragTo(await mid(-3, 0, 2), await mid(3, 0, 0));
  const from = await mid(1, 2, 0), to = await mid(1, 2, 3);
  await dragTo(from, to);
  assert.ok((await parts()).every((p) => p.z === 3));
  await page.keyboard.down("Alt"); await dragTo(await mid(1, 2, 3), await mid(1, 2, 0)); await page.keyboard.up("Alt");
  assert.equal((await parts()).length, 12);
});

test("the curved arrow turns the selection, by click and by drag", async () => {
  await press("1"); await dragTo(await mid(-2, 0.25, 0), await mid(2, 0.25, 0));
  await press("Control+a");
  await click(await handle("spin"));
  assert.deepEqual((await parts()).map((p) => p.dir), [1, 1, 1, 1, 1]);
  assert.equal(new Set((await parts()).map((p) => p.x)).size, 1);
  for (let i = 0; i < 3; i++) await press("r");
  assert.deepEqual((await cells()), [-1, -2, 0, 1, 2].map((x) => `track ${x},0,0`).sort());
});

test("copy, paste more than once, cut, delete", async () => {
  await wall(); await press("Control+a"); await press("Control+c"); await press("Control+v");
  await click(await mid(0, 0, 4)); await click(await mid(0, 0, -4)); await press("Escape");
  assert.equal((await parts()).length, 18);
  await press("Control+a"); await press("Control+x"); assert.equal((await parts()).length, 0);
  await press("Control+z"); assert.equal((await parts()).length, 18);
});

test("mirroring and duplicating never touch the neighbors, and letting go of an overlap says so", async () => {
  await press("1"); await dragTo(await mid(-2, 0.25, 0), await mid(-2, 0.25, 3));
  await press("5"); await click(await mid(0, 0, 0)); await press("v");
  await dragTo(await mid(-3, 0, 4), await mid(-2, 0, 0));
  await press("m"); await press("m"); await press("Control+d");
  assert.equal((await parts()).length, 9); assert.equal(await selected(), 4);
  assert.ok((await cells()).includes("gate 0,0,0"));
  await press("Escape"); await click(await mid(0, 0.4, 0)); await press("ArrowLeft"); await press("ArrowLeft");
  assert.equal((await parts()).length, 8);
  await press("Escape");
  assert.match(await page.textContent("#toast"), /Replaced 1 part/);
});

test("Escape puts a drag back", async () => {
  await wall(); await press("Control+a");
  const before = await cells(), g = await handle("arrow", 0);
  await move(g); await page.mouse.down(); await move({ x: g.x + 150, y: g.y }); await press("Escape"); await page.mouse.up(); await settle();
  assert.deepEqual(await cells(), before);
});

test("a screen frame selects what's inside it", async () => {
  await wall(); await press("g");
  const a = await at(-1.2, 2.3, 0), b = await at(0.1, 0, 1.2);
  await dragTo(a, b);
  assert.equal(await selected(), 2);
});

test("cords tie and untie, and the eraser cuts them", async () => {
  await press("4"); await click(await mid(-2, 0, 0)); await press("6"); await click(await mid(2, 0, 0));
  await press("c");
  const cords = () => page.evaluate(() => window.marble.design.cords.length);
  const tie = async () => dragTo(await mid(-2, 0.4, 0), await mid(2, 0.3, 0));
  await tie(); assert.equal(await cords(), 1);
  await tie(); assert.equal(await cords(), 0);
  await tie(); await press("x");
  const m = await page.evaluate(() => { const c = [...window.marble.world.cords.values()][0].points[14]; return window.marble.screen(c.x, c.y, c.z); });
  await click(m); assert.equal(await cords(), 0); assert.equal((await parts()).length, 2);
});

test("erasing in one drag doesn't dig into what's behind", async () => {
  await wall(); await press("x");
  await dragTo(await mid(-1, 1.5, 0.45), await mid(1, 1.5, 0.45));
  assert.deepEqual((await cells()).filter((c) => c.includes(",0,")).length, 3);
});

test("levels hide what's above and give a grid to build on in midair", async () => {
  await wall();
  await press("q"); await press("q");
  assert.equal(await page.evaluate(() => window.marble.level), 0);
  await press("x"); await dragTo(await mid(-1, 1.5, 0), await mid(1, 1.5, 0));
  assert.equal((await parts()).filter((p) => p.y === 1).length, 3, "faded parts can't be touched");
  await press("Control+z");
  for (let i = 0; i < 5; i++) await press("e");
  await press("1"); await dragTo(await mid(-2, 5, 3), await mid(1, 5, 3));
  assert.equal((await parts()).filter((p) => p.y === 5 && p.kind === "track").length, 4);
  await press("a");
});

test("a jump pad's ring aims it", async () => {
  await press("7"); await click(await mid(0, 0, 0));
  assert.equal(await selected(), 1);
  const g = await handle("aim"), a = await mid(0, 4, 0), b = await mid(-2, 4, 1);
  await dragTo(g, { x: g.x + b.x - a.x, y: g.y + b.y - a.y });
  const p = (await parts())[0];
  assert.deepEqual([p.tx, p.ty, p.tz], [-2, 4, 1]);
});

test("a machine survives a reload", async () => {
  await wall();
  const before = await cells();
  await page.reload(); await page.waitForFunction("window.marble", null, { timeout: 60000 });
  assert.deepEqual(await cells(), before);
});
