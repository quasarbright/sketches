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
  await page.click('[data-example="yours"]');
  if ((await parts()).length) { await press("Control+a"); await press("Delete"); await page.click('[data-example="yours"]'); }
  await page.evaluate(() => { window.marble.freeze(true); });
  await page.waitForTimeout(700);
  // from higher up than it starts, so the cells these tests click on are clear of the panels
  await page.evaluate(() => { window.marble.rig.pitch = 0.72; });
  await press("f"); await page.waitForTimeout(450);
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
  await press("0");
  await click(await mid(0, 0, 0));
  await move(await mid(0, 1, 0));
  assert.deepEqual(await page.evaluate(() => { const s = window.marble.showing(), p = s.design.parts.get(s.ids[0]); return [p.x, p.y, p.z]; }), [0, 1, 0]);
  await page.mouse.down(); await page.mouse.up(); await settle();
  assert.deepEqual(await cells(), ["wall 0,0,0", "wall 0,1,0"]);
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
    await press("0"); await click(await at(x + dx, 0.5, dz));
    assert.equal((await parts()).length, ++n);
    assert.ok((await cells()).includes(`wall ${x},1,0`));
  }
});

test("nudging a part through others leaves them alone, and dragging the turn arrow turns", async () => {
  await press("0"); await click(await mid(0, 0, 0)); await press("1"); await click(await mid(2, 0, 0));
  await press("v"); await click(await mid(0, 0.9, 0));
  const right = async () => press("ArrowRight");
  await right(); await right();
  assert.equal((await parts()).length, 1);
  await right();
  assert.deepEqual(await cells(), ["track 2,0,0", "wall 3,0,0"]);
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

async function wall() {   // two walls high, three wide
  await press("0");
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
  await press("0"); await dragTo(await mid(-3, 0, 0), await mid(1, 0, 0));   // a row on the floor
  await click(await mid(-3, 1, 0)); await click(await mid(5, 0, 0));        // one on top of it, one off to the side
  assert.equal((await parts()).length, 7);
  for (const level of [null, 1]) {
    if (level) { for (let i = 0; i < 9 && (await page.evaluate(() => window.marble.level)) !== level; i++) await press("]"); }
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
  const head = (i) => page.evaluate((i) => window.marble.gizmo().find((h) => h.type === "spin").pts.at(i), i);
  await click(await head(-1));
  assert.deepEqual((await parts()).map((p) => p.dir), [1, 1, 1, 1, 1]);
  await click(await head(0));
  assert.deepEqual((await parts()).map((p) => p.dir), [0, 0, 0, 0, 0]);
  await click(await head(-1));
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

test("an older machine with cords opens, runs and says so, and its cords can be cut, but there's no way to add more", async () => {
  const link = await page.evaluate(() => { const d = new window.marble.design.constructor(), a = d.add("switch", -2, 0, 0), b = d.add("lamp", 2, 0, 0); d.toggleCord(a.id, b.id); return "#m=" + btoa(JSON.stringify(d)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); });
  await reload(URL + link);
  assert.match(await page.locator("#toast").innerText(), /older parts/);
  const cords = () => page.evaluate(() => window.marble.design.cords.length);
  assert.equal(await cords(), 1);
  const sw = await mid(-2, 0.2, 0); await click(sw);
  assert.ok(await page.evaluate(() => { const M = window.marble; M.sim.step(); M.sim.step(); return M.sim.lit([...M.design.parts.values()][1]); }));
  for (const k of ["switch", "lamp", "plate", "pad", "trigger", "tally"]) assert.equal(await page.locator(`.tool-rail [data-kind="${k}"]`).count(), 0);
  await press("x");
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
  await press("["); await press("[");
  assert.equal(await page.evaluate(() => window.marble.level), 0);
  await press("x"); await dragTo(await mid(-1, 1.5, 0), await mid(1, 1.5, 0));
  assert.equal((await parts()).filter((p) => p.y === 1).length, 3, "faded parts can't be touched");
  await press("Control+z");
  for (let i = 0; i < 5; i++) await press("]");
  await press("1"); await dragTo(await mid(-2, 5, 3), await mid(1, 5, 3));
  assert.equal((await parts()).filter((p) => p.y === 5 && p.kind === "track").length, 4);
  await press("\\");
});

test("a machine survives a reload", async () => {
  await wall();
  const before = await cells();
  await page.reload(); await page.waitForFunction("window.marble", null, { timeout: 60000 });
  assert.deepEqual(await cells(), before);
});

test("the floor's grid and shadows are easy to see", async () => {
  const lum = async (clip) => {   // the darkest and the usual brightness in a patch of the screen
    const png = (await page.screenshot({ clip })).toString("base64");
    return page.evaluate(async (b) => {
      const i = await createImageBitmap(await (await fetch("data:image/png;base64," + b)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext("2d");
      c.drawImage(i, 0, 0);
      const d = c.getImageData(0, 0, i.width, i.height).data, f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), l = [];
      for (let k = 0; k < d.length; k += 4) l.push(0.2126 * f(d[k]) + 0.7152 * f(d[k + 1]) + 0.0722 * f(d[k + 2]));
      l.sort((a, b) => a - b);
      return { dark: l[Math.floor(l.length * 0.01)], mid: l[l.length >> 1], light: l[Math.floor(l.length * 0.985)] };
    }, png);
  };
  for (const room of ["museum", "playroom", "workshop"]) {   // dark lines on a light top or light ones on a dark top
    await page.locator('[data-act="rooms"]').click(); await page.locator(`[data-room="${room}"]`).click(); await page.waitForTimeout(900);
    await page.evaluate(() => { window.marble.rig.pitch = 0.72; }); await press("f"); await page.waitForTimeout(600);
    const g = await lum({ x: 450, y: 250, width: 400, height: 300 }), ratio = Math.max((g.mid + 0.05) / (g.dark + 0.05), (g.light + 0.05) / (g.mid + 0.05));
    console.log(room, "grid contrast", ratio.toFixed(2));
    assert.ok(ratio > 1.3, `${room} grid ${ratio}`);
  }
  // a part five levels up still darkens the ground under it
  for (let i = 0; i < 5; i++) await press("]");
  await press("0"); await dragTo(await mid(-1, 5, 0), await mid(1, 5, 0));
  await press("v"); await press("Escape"); await press("\\"); await page.mouse.move(640, 790);
  await settle(); await page.waitForTimeout(300);
  const box = await page.evaluate(() => { const p = [-1, 0, 1].map((x) => window.marble.screen(x + 0.5, 0, 0.5)); return p; });
  const s = await lum({ x: Math.min(...box.map((p) => p.x)) - 150, y: Math.min(...box.map((p) => p.y)) - 60, width: 300, height: 160 });
  assert.ok((s.mid + 0.05) / (s.dark + 0.05) > 1.35, `shadow ${(s.mid + 0.05) / (s.dark + 0.05)}`);
});

const reload = async (url = URL) => { await page.goto("about:blank"); await page.goto(url); await page.waitForFunction("window.marble", null, { timeout: 60000 }); };
const tab = async (id) => { await page.click(`[data-example="${id}"]`); await page.waitForTimeout(500); };

test("opening an example leaves your own machine alone, even after a reload", async () => {
  await wall();
  const mine = await cells();
  await tab("marble-adder"); await reload();
  assert.ok(await page.locator('[data-example="marble-adder"].is-active').count());
  await tab("yours");
  assert.deepEqual(await cells(), mine);
});

test("changes to an example stay with it until you reset it, and undo brings them back", async () => {
  await tab("marble-adder");
  const whole = await cells(), reset = page.locator('[data-act="reset"]');
  assert.ok(!(await reset.isVisible()));
  await press("Control+a"); await press("Delete"); await reload();
  assert.equal((await parts()).length, 0);
  await reset.click(); await settle();
  assert.deepEqual(await cells(), whole);
  assert.ok(!(await reset.isVisible()));
  await press("Control+z"); assert.equal((await parts()).length, 0);
  await press("Control+Shift+z"); assert.deepEqual(await cells(), whole);
});

test("a link opens beside your own machine", async () => {
  await wall();
  const mine = await cells();
  const link = await page.evaluate(() => { const d = { p: [[1, "t", 0, 0, 0, 0]], c: [] }; d.p[0][1] = window.marble.design.toJSON().p[0][1]; return "#m=" + btoa(JSON.stringify(d)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); });
  await reload(URL + link);
  assert.ok(await page.locator('[data-example="shared"].is-active').count());
  assert.equal((await parts()).length, 1);
  await tab("yours");
  assert.deepEqual(await cells(), mine);
});

test("undoing a delete or a cut selects what came back", async () => {
  await wall(); await press("Control+a");
  const n = await selected();
  for (const k of ["Delete", "Control+x"]) {
    await press(k); assert.equal(await selected(), 0);
    await press("Control+z"); assert.equal(await selected(), n);
  }
});

test("a copy that lands off screen is brought into view", async () => {
  await tab("marble-adder"); await press("Control+a"); await press("Control+d"); await page.waitForTimeout(700);
  const xs = await page.evaluate(() => window.marble.selected.map((id) => { const p = window.marble.design.parts.get(id); return window.marble.screen(p.x + 0.5, p.y + 0.5, p.z + 0.5); }));
  assert.ok(xs.every((p) => p.x > 180 && p.x < 1090 && p.y > 60 && p.y < 740));
  await press("Control+z");
});

test("Fit on one part leaves some room around it", async () => {
  await press("0"); await click(await mid(0, 0, 0)); await press("v"); await click(await mid(0, 0.5, 0)); await press("f"); await page.waitForTimeout(700);
  const a = await at(0, 0, 0), b = await at(1, 0, 0);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 130);
});

test("handles stay out from under the panels", async () => {
  await page.setViewportSize({ width: 1100, height: 700 });
  for (const id of ["marble-counter", "marble-adder", "gates", "gym"]) {
    await tab(id); await press("Control+a");
    const under = await page.evaluate(() => window.marble.gizmo().flatMap((g) => (g.type === "arrow" ? [g.a, g.b] : g.pts ?? [g.at])).filter((p) => document.elementFromPoint(p.x, p.y)?.id !== "view").length);
    assert.equal(under, 0, id);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
});

test("the camera never goes under the grass", async () => {
  await press("0"); await click(await mid(0, 0, 0)); await press("v");
  await page.mouse.move(700, 300); await page.mouse.down({ button: "right" }); await page.mouse.move(700, 20, { steps: 5 }); await page.mouse.up({ button: "right" }); await settle();
  assert.ok((await page.evaluate(() => window.marble.camera.y)) >= 0.6);
});

test("a sideways swipe turns the camera and doesn't zoom", async () => {
  const see = () => page.evaluate(() => { const c = window.marble.camera; return [c.x, c.y, c.z]; });
  const a = await see();
  await page.evaluate(() => { for (let i = 0; i < 20; i++) document.querySelector("#view").dispatchEvent(new WheelEvent("wheel", { deltaX: 12, deltaY: 0, bubbles: true, cancelable: true, clientX: 640, clientY: 400 })); });
  await settle();
  const b = await see(), size = (v) => Math.hypot(...v);
  assert.ok(Math.abs(a[1] - b[1]) < 0.01, "same height"); assert.ok(size(a.map((v, i) => v - b[i])) > 1, "it turned"); assert.ok(Math.abs(size(a) - size(b)) < 6);
});

const swipe = (p, n, o) => page.evaluate(([p, n, o]) => { for (let i = 0; i < n; i++) document.querySelector("#view").dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, ...o })); }, [p, n, o]).then(settle);
const pause = () => page.waitForTimeout(260);   // long enough to be a new gesture
const eye = () => page.evaluate(() => window.marble.rig.camera.position.toArray());

test("turning, panning and zooming hold on to the spot under the pointer", async () => {
  await tab("gym"); await page.waitForTimeout(600);
  const gate = await page.evaluate(() => { const p = [...window.marble.design.parts.values()].find((q) => q.kind === "gate"); return [p.x + 0.5, p.y + 0.3, p.z + 0.5]; });
  await swipe(await at(...gate), 1, { deltaX: 0.01, deltaY: 0.011 }); const spot = await page.evaluate(() => window.marble.grabbed.at.toArray());   // where it really touches the gate
  const off = async (p) => { const q = await at(...spot); return Math.hypot(q.x - p.x, q.y - p.y); };
  for (const [name, n, o] of [["turn", 20, { deltaX: 9, deltaY: 4 }], ["tilt", 14, { deltaX: 0.5, deltaY: -9.5 }], ["zoom in", 12, { deltaY: -9.5, ctrlKey: true }], ["zoom out", 20, { deltaY: 9.5, ctrlKey: true }]]) {
    await pause();
    const p = await at(...spot), a = await eye();
    await swipe(p, n, o);
    assert.ok((await off(p)) < 14, `${name}: ${await off(p)}`);
    assert.ok(Math.hypot(...(await eye()).map((v, i) => v - a[i])) > 1, name + " moved");
  }
  await pause();
  const p = await at(...spot);
  await swipe(p, 10, { deltaX: -9, deltaY: -5, shiftKey: true });
  assert.ok((await off({ x: p.x + 90, y: p.y + 50 })) < 14, "it moves with the fingers");
});

test("picking a new spot to turn around never makes the view jump", async () => {
  await tab("gym"); await page.waitForTimeout(600);
  for (const p of [{ x: 400, y: 500 }, { x: 900, y: 300 }, { x: 640, y: 200 }, { x: 700, y: 640 }]) {
    await pause();
    const a = await at(0, 1, 0);
    await swipe(p, 1, { deltaX: 0.01, deltaY: 0.011 });
    const b = await at(0, 1, 0);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.5);
    await swipe(p, 8, { deltaX: 7, deltaY: 3 });
  }
});

test("one double-click or one pinch gets from one end of a big machine to a part at the other", async () => {
  await tab("gym"); await page.waitForTimeout(600);
  const goal = await page.evaluate(() => { const p = [...window.marble.design.parts.values()].filter((q) => q.kind === "track").sort((a, b) => a.x - b.x)[0]; return [p.x + 0.5, p.y + 0.4, p.z + 0.5]; });
  const far = async () => { const e = await eye(); return Math.hypot(...goal.map((v, i) => v - e[i])); };
  const p = await at(...goal);
  await pause(); await swipe(p, 29, { deltaY: -9.5, ctrlKey: true });
  assert.ok((await far()) < 9, "pinched in: " + (await far()));
  await press("f"); await page.waitForTimeout(600);
  const q = await at(...goal);
  await page.mouse.dblclick(q.x, q.y); await page.waitForTimeout(700); await settle();
  const c = await at(...goal);
  assert.ok(Math.hypot(c.x - 640, c.y - 400) < 25);
});

test("WASD fly the way the camera faces, and Q and E go down and up", async () => {
  await tab("marble-adder"); await page.waitForTimeout(600);
  const go = async (k) => { const a = await eye(); await page.keyboard.down(k); await page.waitForTimeout(900); await page.keyboard.up(k); await settle(); const b = await eye(); await page.waitForTimeout(100); const c = await eye(); assert.deepEqual(b, c, "it stops"); return b.map((v, i) => v - a[i]); };
  const w = await go("w"), s = await go("s"), d = await go("d"), e = await go("e");
  assert.ok(w[2] < -1 && Math.abs(w[1]) < 1e-6); assert.ok(s[2] > 1); assert.ok(d[0] > 1); assert.ok(e[1] > 1);
});

test("with the mouse on the floor, turning and zooming keep that spot of the floor under it", async () => {
  await tab("marble-adder"); await page.waitForTimeout(600);
  const under = (p) => page.evaluate(([x, y]) => { const M = window.marble, h = M.floor({ x, y }); return h && [h.at.x, h.at.y, h.at.z]; }, [p.x, p.y]);
  let far = 0, low = 0;
  for (const p of [{ x: 330, y: 330 }, { x: 1000, y: 640 }, { x: 760, y: 760 }]) for (const how of [{ deltaX: 9, deltaY: 2 }, { deltaY: -6, ctrlKey: true }]) {
    await pause(); await press("f"); await page.waitForTimeout(500);
    const spot = await under(p); assert.ok(spot, `nothing at ${p.x},${p.y}`);
    if (Math.hypot(spot[0], spot[2]) > 8) far++; if (spot[1] < -1) low++;
    await swipe(p, 8, how); const q = await at(...spot);
    assert.ok(Math.hypot(q.x - p.x, q.y - p.y) < 6, `${JSON.stringify(p)} ${JSON.stringify(how)} went to ${q.x},${q.y}`);
  }
  assert.ok(far > 0);
});

test("turning holds on to the exact spot under the pointer until it moves, through pauses and with things swinging in front", async () => {
  await tab("marble-adder"); await page.waitForTimeout(600);
  const spot = () => page.evaluate(() => window.marble.grabbed?.at.toArray()), over = (p) => page.evaluate(([x, y]) => window.marble.over({ x, y }), [p.x, p.y]);
  const goal = await page.evaluate(() => { const p = [...window.marble.design.parts.values()].find((q) => q.kind === "drain"); return [p.x + 0.5, p.y + 0.1, p.z + 0.5]; });
  const p = await at(...goal); p.x = Math.round(p.x); p.y = Math.round(p.y); await move(p);
  const held = async (what) => { const g = await spot(); assert.deepEqual(g, first, what); const q = await at(...g); assert.ok(Math.hypot(q.x - p.x, q.y - p.y) < 0.5, `${what}: ${q.x - p.x},${q.y - p.y}`); };
  await swipe(p, 1, { deltaX: 3, deltaY: 0 });
  const first = await spot(), seen = new Set(), took = await page.evaluate(([x, y]) => { const a = performance.now(); for (let i = 0; i < 20; i++) window.marble.over({ x, y }); return (performance.now() - a) / 20; }, [p.x, p.y]);
  assert.ok(took < 30, `${took} ms`);
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(i % 3 ? 260 : 900); await swipe(p, 8, { deltaX: 14, deltaY: i % 2 ? 2 : -2 }); await held("swipe " + i); seen.add(await over(p)); }
  assert.ok(seen.size > 2, `other things came in front: ${[...seen]}`);
  await pause(); await swipe(p, 4, { deltaY: 5, ctrlKey: true }); await held("zoom");
  // the same with a right-drag, let go and started again
  for (let i = 0; i < 2; i++) await page.evaluate(([x, y]) => { const v = document.querySelector("#view"), go = (t, dx, o) => v.dispatchEvent(new PointerEvent(t, { bubbles: true, button: 2, clientX: x + dx, clientY: y, pointerId: 1, ...o })); v.setPointerCapture = () => {}; go("pointerdown", 0); for (let k = 1; k < 9; k++) go("pointermove", k * 12); go("pointermove", 0); go("pointerup", 0); }, [p.x, p.y]).then(settle);
  await held("drag");
  // somewhere else is a new spot
  await swipe({ x: p.x + 90, y: p.y - 60 }, 1, { deltaX: 3, deltaY: 0 }); assert.notDeepEqual(await spot(), first);
});

test("a double right-click only moves over, it never zooms", async () => {
  await tab("marble-counter"); await page.evaluate(() => window.marble.freeze(true)); await page.waitForTimeout(1500);
  const goal = await page.evaluate(() => { const p = [...window.marble.design.parts.values()].find((q) => q.kind === "source"); return [p.x + 0.5, p.y + 0.4, p.z + 0.5]; });
  const deep = () => page.evaluate((g) => { const c = window.marble.rig, b = c.axes()[2]; return window.marble.camera.clone().sub(c.target.clone().set(...g)).dot(b); }, goal);
  const was = await deep(), p = await at(...goal);
  for (let i = 0; i < 2; i++) { await page.mouse.move(p.x, p.y); await page.mouse.down({ button: "right" }); await page.mouse.up({ button: "right" }); }
  await page.waitForTimeout(1500); await settle();
  const q = await at(...goal);
  assert.ok(Math.hypot(q.x - 640, q.y - 400) < 25, `${q.x},${q.y}`); assert.ok(Math.abs((await deep()) - was) < 0.05);
});

test("dragging with a lift builds it upward, and the eraser's key again goes back to it", async () => {
  await page.locator('[data-kind="lift"]').click();
  const a = await mid(0, 0, 0), b = await at(0.5, 3.6, 0.5);
  await dragTo(a, { x: b.x + 60, y: b.y });
  assert.deepEqual(await cells(), ["lift 0,0,0", "lift 0,1,0", "lift 0,2,0", "lift 0,3,0"]);
  await press("Control+z"); assert.equal((await parts()).length, 0);
  await press("x"); assert.equal(await page.evaluate(() => window.marble.tool), "erase");
  await press("x"); assert.equal(await page.evaluate(() => window.marble.tool), "place");
  assert.ok(await page.locator('[data-kind="lift"].is-active').count());
  await press("v"); await press("x"); await press("x"); assert.equal(await page.evaluate(() => window.marble.tool), "select");
});

test("a quarter circle with the turn arrow is a quarter turn, however big the selection", async () => {
  await tab("marble-counter"); await press("Control+a"); await page.waitForTimeout(600);
  const before = await parts(), [from, mids] = await page.evaluate(() => { const g = window.marble.gizmo().find((h) => h.type === "spin"), p = [...window.marble.design.parts.values()], c = ["x", "z"].map((k) => (Math.min(...p.map((q) => q[k])) + Math.max(...p.map((q) => q[k])) + 1) / 2); return [g.at, c]; });
  const spot = await page.evaluate(([f, m]) => { const M = window.marble, c = M.rig.camera, v = M.rig.target.clone().set((f.x / innerWidth) * 2 - 1, 1 - (f.y / innerHeight) * 2, 0.5).unproject(c).sub(c.position); const t = -c.position.y / v.y; return [c.position.x + v.x * t - m[0], c.position.z + v.z * t - m[1]]; }, [from, mids]);
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  for (let i = 1; i <= 9; i++) { const a = (i * Math.PI) / 18, p = await at(mids[0] + (spot[0] * Math.cos(a) - spot[1] * Math.sin(a)) * 0.6, 0, mids[1] + (spot[0] * Math.sin(a) + spot[1] * Math.cos(a)) * 0.6); await page.mouse.move(p.x, p.y); }
  await page.mouse.up(); await settle();
  assert.deepEqual((await parts()).filter((p) => p.kind === "ramp").map((p) => p.dir), before.filter((p) => p.kind === "ramp").map((p) => (p.dir + 1) % 4));
});

test("every light bulb in the adder is in reach, a click changes the sum, and it survives undo and a reload", async () => {
  await tab("marble-adder"); await press("f"); await page.waitForTimeout(700);
  const jars = async () => (await parts()).filter((p) => p.kind === "source"), was = await jars();
  const spot = (id) => page.evaluate((id) => { const M = window.marble, p = M.design.parts.get(id), [x, y, z] = M.bulbAt(p.y === 0); return M.screen(p.x + 0.5 + x, p.y + y, p.z + 0.5 + z); }, id);
  for (const p of was) { await click(await spot(p.id)); assert.equal(!!(await jars()).find((q) => q.id === p.id).off, !p.off, `bulb ${p.id} is in reach`); assert.equal(await selected(), 0); }
  const sum = () => page.evaluate(() => { const M = window.marble; for (let i = 0; i < 60; i++) M.sim.step(); return [...M.design.parts.values()].filter((p) => p.kind === "stopper").reduce((n, p) => n + (M.sim.marbles.some((m) => m.x === p.x && m.y === p.y && m.z === p.z) << (-p.x / 2)), 0); });
  assert.equal(await sum(), 2 + 4);   // 5 + 3 with every bit turned over
  await reload(); assert.deepEqual((await jars()).map((p) => !!p.off), was.map((p) => !p.off));
  await page.locator('[data-act="reset"]').click(); await settle();
});

test("every light bulb on the logic gates is in reach from the opening view", async () => {
  await tab("gates"); await page.waitForTimeout(700);
  for (const p of (await parts()).filter((q) => q.kind === "source")) {
    const s = await page.evaluate((id) => { const M = window.marble, p = M.design.parts.get(id), [x, y, z] = M.bulbAt(p.y === 0); return M.screen(p.x + 0.5 + x, p.y + y, p.z + 0.5 + z); }, p.id);
    await click(s); assert.equal(!!(await parts()).find((q) => q.id === p.id).off, !p.off, `bulb at ${p.x},${p.z}`);
  }
  await page.locator('[data-act="reset"]').click(); await settle();
});

test("C picks the color before and after placing, and it stays through turning, copying and undo", async () => {
  await press("4"); await move(await mid(0, 0, 0)); await press("c"); await click(await mid(0, 0, 0)); await press("c"); await click(await mid(2, 0, 0)); await press("v");
  const on = async () => (await parts()).sort((a, b) => a.x - b.x).map((p) => !!p.on);
  const [a, b] = await on(); assert.notEqual(a, b);
  await press("Control+a"); await press("r"); await press("r"); assert.deepEqual((await on()).sort(), [a, b].sort());
  await press("Control+z"); await press("Control+z"); assert.deepEqual(await on(), [a, b]);
  await press("c"); assert.deepEqual(await on(), [b, a]);
  await press("Control+z"); await press("Control+a"); await press("Control+c"); await press("Control+v"); await click(await mid(0, 0, 3)); await press("Escape"); assert.equal((await on()).filter(Boolean).length, 2);
});

test("a number never shows on a flipper or in its panel", async () => {
  await tab("yours"); await press("Control+a"); await press("Delete");
  await press("4"); await click(await mid(0, 0, 0)); await press("v"); await click(await mid(0, 0.3, 0));
  assert.doesNotMatch(await page.locator("#inspect").innerText(), /[01]/);
  const dir = () => page.evaluate(() => [...window.marble.design.parts.values()][0].dir), was = await dir();
  await page.locator('[data-act="flip"]').click(); await settle();
  assert.equal(await dir(), (was + 2) % 4);
});

test("a double right-click centers what's under it with any tool, and a single one does nothing", async () => {
  // sent from inside the page, because a real pair takes too long at the test browser's frame rate
  const right = (p, n = 1) => page.evaluate(([p, n]) => { const v = document.querySelector("#view"); v.setPointerCapture = () => {}; for (let i = 0; i < n; i++) for (const t of ["pointerdown", "pointerup"]) v.dispatchEvent(new PointerEvent(t, { bubbles: true, button: 2, clientX: p.x, clientY: p.y, pointerId: 1 })); }, [p, n]);
  for (const k of ["v", "1", "c"]) {
    await tab("marble-counter"); await page.waitForTimeout(600); await press(k);
    const n = (await parts()).length, l = await page.evaluate(() => { const p = [...window.marble.design.parts.values()].filter((q) => q.kind === "source").at(-1); return [p.x + 0.5, p.y + 0.4, p.z + 0.5]; });
    const p = await at(...l), a = await eye();
    await right(p); await page.waitForTimeout(700); assert.ok((await eye()).every((v, i) => Math.abs(v - a[i]) < 1e-6), "one click");
    await right(p, 2); await page.waitForTimeout(700); await settle();
    const q = await at(...l); assert.ok(Math.hypot(q.x - 640, q.y - 400) < 90, `${k}: ${q.x},${q.y}`);
    assert.equal((await parts()).length, n);
  }
});

test("depth is precise enough at every zoom to tell the grid and the arrows from what's under them", async () => {
  // how far apart two things have to be, in cells, for 24 bits of depth to tell them apart
  const worst = await page.evaluate(() => {
    const { rig } = window.marble, was = { pitch: rig.pitch, dist: rig.dist }, out = [];
    for (const pitch of [0.72, 1.45, 1.5, 1.55, 1.5707]) for (const dist of [6, 20, 57, 120]) { Object.assign(rig, { pitch, dist }); rig.place(); out.push(rig.far ** 2 * (1 / rig.camera.near - 1 / rig.camera.far) / 2 ** 24); }
    Object.assign(rig, was); return Math.max(...out);
  });
  assert.ok(worst < 0.002, `${worst}`);
});

test("picking a key on a note's little piano sets its pitch, and the next note placed has the same one", async () => {
  await tab("yours"); await press("Control+a"); await press("Delete");
  await page.locator('[data-kind="note"]').click(); await click(await mid(0, 0, 0)); await press("v"); await click(await mid(0, 0.1, 0));
  assert.equal(await page.locator(".mc-piano button").count(), 12);
  await page.locator('.mc-piano [data-pitch="6"]').click(); await settle();
  await page.locator('[data-kind="note"]').click(); await click(await mid(2, 0, 0));
  assert.deepEqual(await page.evaluate(() => [...window.marble.design.parts.values()].map((p) => p.pitch)), [6, 6]);
});

test("the button left of play goes back a beat at a time, to the very start", async () => {
  await tab("marble-counter"); await page.evaluate(() => window.marble.freeze(true));
  const at = () => page.evaluate(() => [window.marble.sim.beat, window.marble.t]), rest = () => page.waitForFunction(() => window.marble.t === 1 || window.marble.t === 0);
  await press("n"); await page.evaluate(() => window.marble.freeze(true));
  for (let i = 0; i < 4; i++) { await press("."); await rest(); }
  const [beat] = await at();
  await page.locator('[data-act="back"]').click(); await page.waitForFunction((b) => window.marble.sim.beat === b - 1, beat);
  assert.deepEqual(await at(), [beat - 1, 1]);
  await press("."); await page.waitForFunction((b) => window.marble.sim.beat === b && window.marble.t === 1, beat);
  for (let i = 0; i < 9; i++) await press(",");
  await page.waitForFunction(() => window.marble.t === 0);
  assert.equal(await page.locator('[data-act="back"]').isDisabled(), true);
});
test("shifting the octave moves every selected note, and stops at the lowest and highest", async () => {
  await tab("yours"); await press("Control+a"); await press("Delete");
  await page.locator('[data-kind="note"]').click(); await click(await mid(0, 0, 0)); await click(await mid(2, 0, 0)); await press("v"); await click(await mid(2, 0.1, 0));
  await page.locator('.mc-piano button').nth(4).click(); await settle(); await press("Control+a");
  const has = () => page.evaluate(() => [...window.marble.design.parts.values()].map((p) => p.pitch)), was = await has();
  await page.locator('[data-act="octup"]').click(); assert.deepEqual(await has(), was.map((p) => p + 12));
  for (let i = 0; i < 9; i++) await page.locator('[data-act="octdown"]').click();
  assert.ok(Math.min(...await has()) >= -36 && Math.max(...await has()) - Math.min(...await has()) === Math.max(...was) - Math.min(...was));
});

test("what the machine stands on grows to stay under it and shrinks back, in every room", async () => {
  await tab("yours"); await press("Control+a"); await press("Delete");
  const edges = async () => { await page.waitForFunction(() => !window.marble.world.from); return page.evaluate(() => window.marble.world.edges); };
  for (const room of ["playroom", "museum", "workshop"]) {
    await page.locator('[data-act="rooms"]').click(); await page.locator(`[data-room="${room}"]`).click();
    assert.equal(await page.locator("#rooms").isHidden(), true); await page.waitForTimeout(500); await settle();
    const was = await edges();
    await page.locator('[data-kind="wall"]').click();
    await page.evaluate(() => { window.marble.rig.dist *= 1.8; }); await settle();
    const out = Math.round(was[2]) + 1; await click(await mid(out, 0, 0)); await press("v");
    const now = await edges();
    assert.ok(now[2] > out + 1 && now[0] === was[0], `${room}: ${was} to ${now}`);
    await press("Control+z"); assert.deepEqual(await edges(), was);
  }
  assert.equal(await page.evaluate(() => localStorage.getItem("marble-computer:room")), "workshop");
});

test("a glow stays around what's lit: nothing far from it gets brighter, in any room", async () => {
  for (const room of ["playroom", "museum", "workshop"]) {
    await page.locator('[data-act="rooms"]').click(); await page.locator(`[data-room="${room}"]`).click(); await page.waitForTimeout(700);
    const [far, lit] = await page.evaluate(async () => {
      const M = window.marble, d = M.design; let id;
      if (!d.parts.size) { id = d.add("switch", 0, 0, 0); for (const x of [2, 4]) { d.toggleCord(id.id, d.add("note", x, 0, 0).id); d.toggleCord(id.id, d.add("lamp", x, 0, 2).id); } }
      M.world.setDesign(d); M.rig.dist = 30; M.rig.target.set(2, 0, 0);
      const px = async (u) => { const i = await createImageBitmap(await (await fetch(u)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height); };
      while (M.world.lit || M.sim.rings.length) M.film(1);
      const a = await px(M.film(0)); M.sim.press([...d.parts.values()][0].id); M.film(1);
      let far = 0, lit = false;
      for (const k of [0.6, 0.7]) {   // the cords, then the notes and the lamps
        const b = await px(M.film(k)), spots = [...d.parts.values()].map((p) => M.screen(p.x + 0.5, 0.3, p.z + 0.5)), cell = b.height / (2 * M.rig.dist * Math.tan((M.rig.fov * Math.PI) / 360)); lit ||= M.world.lit;
        for (let y = 0; y < b.height; y += 5) for (let x = 0; x < b.width; x += 5) if (spots.every((s) => Math.hypot(s.x * b.width / innerWidth - x, s.y * b.height / innerHeight - y) > 4 * cell)) { const i = (y * b.width + x) * 4; far = Math.max(far, Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1])); }
      }
      return [far, lit];
    });
    assert.ok(lit); assert.ok(far < 8, `${room}: ${far}`);
  }
});

test("the adder opens adding two numbers, and Restart adds them again", async () => {
  await tab("marble-adder");
  const dropped = () => page.evaluate(() => marble.sim.nextId - 1);
  await page.locator('[data-act="restart"]').click(); await page.waitForTimeout(1500);
  assert.equal(await dropped(), 4);
  await page.locator('[data-act="restart"]').click(); await page.waitForTimeout(1500);
  assert.equal(await dropped(), 4);
});

test("Restart runs every example again from the start: while it plays, paused, and after it finished", async () => {
  for (const id of ["marble-counter", "marble-adder", "gates", "gym"]) {
    await tab(id);
    const out = await page.evaluate(async () => {
      const M = window.marble, look = () => { const s = M.sim; return JSON.stringify([s.beat, [...s.owed], s.marbles.map((m) => [m.x, m.y, m.z]), [...s.flipped], [...s.counts]]); }, out = [];
      const run = (n) => { for (let i = 0; i < n; i++) M.sim.step(); };
      const again = () => { document.querySelector('[data-act="restart"]').click(); M.freeze(true); const a = look(); run(25); return a + look(); };
      M.freeze(true);
      const first = again();
      for (const n of [0, 3, 40, 150]) { run(n); out.push(again() === first); }
      document.querySelector('[data-act="play"]').click(); run(9); out.push(again() === first);
      return [out, first, M.sim.nextId];
    });
    assert.ok(out[0].every(Boolean), `${id}: ${out[0]}`); assert.ok(out[2] > 1, `${id}: marbles drop`);
  }
});
