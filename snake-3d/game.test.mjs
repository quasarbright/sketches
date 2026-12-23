import test from "node:test";
import assert from "node:assert/strict";
import * as G from "./game.mjs";

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const fly = (g, dist) => { for (let d = 0; d < dist && !g.dead; d += 0.1) G.advance(g, 0.1, 1); };
/** A game with a long straight tail along x at z = 0, and you in front of it. */
function acrossTail(offsetY) {
  const g = G.newGame(seeded(1));
  g.raw = []; g.base = 0;
  for (let i = 0; i <= 100; i++) g.raw.push({ p: [-8 + i * G.STEP, 0, 0], up: [0, 1, 0] });
  g.length = 13; g.s = 100 * G.STEP; g.egg = [8, 8, 8];
  g.pos = [0, offsetY, 3];
  return g;
}

test("flying straight ends at the wall", () => {
  const g = G.newGame(); g.egg = [8, 8, 8];
  fly(g, 50);
  assert.equal(g.dead, "wall");
  assert.ok(Math.abs(g.pos[2] + G.HALF) < 0.3 && Math.abs(g.pos[0] + G.HALF) < 0.3);
});

test("the crosshair on the tail is a hit, and just off it passes through", () => {
  for (const [y, hit] of [[0, true], [G.RADIUS - 0.05, true], [G.RADIUS + 0.03, false], [-G.RADIUS - 0.03, false]]) {
    const g = acrossTail(y);
    assert.equal(G.insideTail(g, [0, y, 0]), hit, `y=${y}`);
    assert.equal(G.tailAhead(g, 6) < 6, hit, `crosshair at y=${y}`);
  }
});

test("no turn away from straight back can hit your own neck, however sharp", () => {
  for (let deg = 0; deg <= 125; deg += 5) {
    const g = G.newGame(); g.egg = [8, 8, 8]; g.pos = [...g.pos];
    G.turn(g, deg * Math.PI / 180, 0);
    fly(g, 4);
    assert.notEqual(g.dead, "tail", `${deg} degrees`);
  }
});

test("turning straight back runs into the tail", () => {
  const g = G.newGame(); g.egg = [8, 8, 8];
  G.turn(g, Math.PI, 0);
  fly(g, 4);
  assert.equal(g.dead, "tail");
});

test("an egg makes the tail longer by GROW while its end keeps moving", () => {
  const g = G.newGame(seeded(3)); g.egg = [0.5, 0, 0.5];
  let end = G.endOf(g), ate = false;
  for (let i = 0; i < 180 && !g.dead; i++) {
    if (ate) G.turn(g, 0.04, 0.004); // around in a circle, with room to grow
    if (G.advance(g, 0.1, 1) === "egg") { ate = true; g.egg = [8, 8, 8]; }
    assert.ok(G.endOf(g) > end + 0.03 && G.endOf(g) - end < 0.11);
    end = G.endOf(g);
  }
  assert.ok(ate && !g.dead);
  assert.ok(Math.abs(g.length - G.START_LENGTH - G.GROW) < 0.01);
});

test("frame rate doesn't change the path", () => {
  const a = G.newGame(), b = G.newGame();
  a.egg = b.egg = [8, 8, 8];
  G.advance(a, 1); for (let i = 0; i < 240; i++) G.advance(b, 1 / 240);
  assert.ok(Math.abs(a.pos[2] - b.pos[2]) < 1e-6);
  assert.equal(a.raw.length, b.raw.length);
});

test("eggs land clear of walls, the tail and you; the autopilot plays real games", () => {
  const scores = [];
  for (let s = 1; s <= 6; s++) {
    const g = G.newGame(seeded(s));
    for (let i = 0; i < 60 * 240 && !g.dead; i++) {
      G.autopilot(g, 1 / 60);
      if (G.advance(g, 1 / 60) === "egg") {
        assert.ok(g.egg.every((c) => Math.abs(c) <= G.HALF - 1.5));
        assert.ok(Math.hypot(...G.vec.sub(g.egg, g.pos)) >= 4);
        assert.ok(!G.insideTail(g, g.egg, 0.5));
      }
      assert.ok(Math.abs(G.vec.dot(g.fwd, g.up)) < 1e-9);
    }
    scores.push(g.score + (g.dead ? ":" + g.dead : ""));
  }
  console.log("autopilot scores", scores.join(" "));
  assert.ok(scores.every((x) => parseInt(x) >= 4));
});

test("a bent neck stays joined to the body and puts the head where it's told", async () => {
  const { bendNeck } = await import("./neck.mjs");
  const g = G.newGame(() => 0.5);
  g.egg = [6, 6, 6];
  for (let i = 0; i < 60; i++) { G.turn(g, 0.05, 0); G.advance(g, 1 / 60); }
  const tip = G.vec.add(g.pos, g.fwd, -0.8), bent = bendNeck(g, G.endOf(g), tip, g.fwd, g.up);
  const line = [G.tailPoint(g, bent.from - 1).p, ...bent.points.map((q) => q.p), bent.tip.p];
  for (let i = 1; i < line.length; i++) {
    const gap = Math.hypot(...G.vec.sub(line[i], line[i - 1]));
    assert.ok(gap < G.STEP * 1.6, `joint ${i} is ${gap} from the one before`);
  }
  assert.deepEqual(bent.tip.p, tip);
});

test("a neck pulled back or turned aside bends smoothly, with no folds", async () => {
  const { bendNeck } = await import("./neck.mjs");
  const g = G.newGame(() => 0.5);
  g.egg = [6, 6, 6];
  for (let i = 0; i < 60; i++) { G.turn(g, 0.03, 0); G.advance(g, 1 / 60); }
  const side = G.vec.cross(g.fwd, g.up);
  for (const turn of [-1, 0, 1]) {
    const fwd = G.vec.unit(G.vec.add(g.fwd, side, turn)), bent = bendNeck(g, G.endOf(g), G.vec.add(g.pos, g.fwd, -0.9), fwd, g.up);
    const line = [...bent.points.map((q) => q.p), bent.tip.p];
    for (let i = 2; i < line.length; i++) {
      const bend = G.vec.dot(G.vec.unit(G.vec.sub(line[i], line[i - 1])), G.vec.unit(G.vec.sub(line[i - 1], line[i - 2])));
      assert.ok(bend > 0.8, `turned ${turn}, joint ${i} folds: ${bend}`);
    }
  }
});

test("the camera's way out of the room keeps clear of the snake", async () => {
  const { planWatch, along } = await import("./watch.mjs");
  const body = Array.from({ length: 60 }, (_, i) => [0, 0, i * G.STEP - 4.8]); // a straight tail, bitten from +x
  const far = [-20, 8, 3], plan = planWatch({ body, tail: body, head: [1.2, 0, 0], at: [0, 0, 0], dir: [-1, 0, 0], over: [0, 1, 0], side: [0, 0, 1], far });
  for (let i = 0; i <= 40; i++) assert.ok(plan.room(along(plan.seat, plan.via, far, i / 40)) > 0.1);
});

test("passing the far-back tail is a near miss, and your own neck never is", () => {
  const g = G.newGame(() => 0.5);
  g.egg = [6, 6, 6]; g.length = 20; g.raw = []; g.base = 0; g.fwd = [1, 0, 0]; g.up = [0, 1, 0];
  const n = Math.round(20 / G.STEP);
  for (let i = 0; i <= n; i++) g.raw.push({ p: [(i - n) * G.STEP, 0, 0], up: [0, 1, 0] });
  g.s = n * G.STEP;
  g.pos = [0, 0, 0];
  assert.ok(G.besideTail(g).far > 3, "flying straight, nothing is near");
  g.pos = [-3, 0, 1];
  assert.ok(G.besideTail(g).far > 3, "beside the neck doesn't count");
  g.pos = [-14, 0, -1]; // alongside the far end of it, which is on the right
  const { far, side } = G.besideTail(g);
  assert.ok(Math.abs(far - (1 - G.RADIUS)) < 0.2, `one unit over: ${far}`);
  assert.ok(side > 0.8, `on the right: ${side}`);
});
