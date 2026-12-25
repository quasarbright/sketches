// One small test per rule. If one fails, the rules changed: only edit it if that was decided.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeLevel, newGame, step, lightsOut, path, canUse, R, yawTo, loudness, lasts } from './rules.mjs';
import { GUARDS } from './level.mjs';
import { readFileSync } from 'node:fs';
import { stamp } from './tools/stamp.mjs';

const room = (rows, guards = [], extra = {}) => { const g = newGame({ level: makeLevel(rows), guards, ...extra }); lightsOut(g); return g; };
const run = (g, s, keys = {}) => { const all = []; for (let t = 0; t < s && !g.over; t += 1 / 60) all.push(...step(g, 1 / 60, typeof keys === 'function' ? keys(g) : keys)); return all; };
const LONG = ['S.................', '..................', '..................'];
const E = -Math.PI / 2, W = Math.PI / 2;
const at = (x, z, yaw = W, light = false) => ({ light, yaw, route: [[x, z, Infinity]] });

test('a guard hears a tap, says huh and comes to where it was made', () => {
  const g = room(LONG, [at(10, 2)]); run(g, 1 / 60, { tap: true }); const ev = run(g, .8);
  assert.ok(ev.some(e => e.type === 'huh')); assert.equal(g.guards[0].mode, 'check'); assert.deepEqual(g.guards[0].target, { x: .5, z: .5 });
});
test('a guard past the reach of a tap does nothing', () => { const g = room(LONG, [at(14, 2)]); run(g, .1, { tap: true }); run(g, 1.2); assert.equal(g.guards[0].mode, 'patrol'); });
test('the newest noise wins', () => {
  const g = room(LONG, [at(10, 2)]); run(g, .1, { tap: true }); g.player.x = 4; g.player.tapIn = 0; run(g, 1 / 60, { tap: true }); run(g, .8); assert.equal(g.guards[0].target.x, 4);
});
test('walking is heard nearby and creeping is not', () => {
  for (const creep of [false, true]) { const g = room(LONG, [at(5, 2.5, E)]); g.player.yaw = E; run(g, 1.3, { forward: 1, creep }); assert.equal(g.guards[0].mode, creep ? 'patrol' : 'check'); }
});
test('you hear a guard walking nearby, even behind a wall, and not one far away', () => {
  const g = room(['S..#..............', '...#..............', '...#..............'], [{ route: [[5, 1.5, 0], [7, 1.5, 0]] }, { route: [[14, 1.5, 0], [17, 1.5, 0]] }]);
  const heard = run(g, 5).filter(e => e.type === 'sound').map(e => e.by); assert.ok(heard.includes(0)); assert.ok(!heard.includes(1));
});
test('a guard standing still makes no sound, except breath you can hear from very near', () => {
  assert.equal(run(room(LONG, [at(4, 2)]), 5).length, 0); const g = room(LONG, [at(2.6, .5, E)]); assert.ok(run(g, 5).some(e => e.kind === 'breath')); assert.ok(!g.over);
});
test('a tap draws a silent guard, and the picture stays put when they move', () => {
  const g = room(LONG, [at(11, 2)]); g.figures = []; run(g, 1 / 60, { tap: true }); run(g, .8); const f = g.figures[0];
  g.figures = [f]; assert.equal(f.x, 11); step(g, 1 / 60); assert.equal(g.figures[0].x, 11);
});
test('a new sound erases old pictures it reaches, and only those', () => {
  const g = room(LONG); g.figures = [{ x: 6, z: 2, t: 0, loud: 1, last: 9 }, { x: 17, z: 2, t: 0, loud: 1, last: 9 }]; run(g, 1 / 60, { tap: true }); run(g, 1); assert.deepEqual(g.figures.map(f => f.x), [17]);
});
test('sound does not draw through walls, though guards behind them hear it', () => {
  const g = room(['S..#....', '...#....'], [at(6.5, 1.5)]); g.figures = []; run(g, 1 / 60, { tap: true }); const ev = run(g, .6);
  assert.equal(ev.filter(e => e.type === 'huh').length, 1); assert.equal(g.guards[0].mode, 'check');
});
test('a guard who sees you in a flashlight shouts and chases', () => { const g = room(LONG, [at(8, .5, W, true)]); assert.ok(run(g, 1).some(e => e.type === 'shout')); assert.equal(g.guards[0].mode, 'chase'); });
test('stepping out of the light in time goes unnoticed', () => {
  const g = room(LONG, [at(8, .5, W, true)]); run(g, .25); g.guards[0].home = E; g.guards[0].yaw = E; assert.ok(!run(g, 2).some(e => e.type === 'shout'));
});
test('in the dark a guard cannot see you, even close up', () => { const g = room(LONG, [at(2.5, .5)]); run(g, 5); assert.equal(g.over, null); assert.equal(g.guards[0].mode, 'patrol'); });
test('a guard within reach catches you from any side', () => { for (const yaw of [E, W]) { const g = room(LONG, [at(1.4, .5, yaw)]); run(g, .1); assert.equal(g.over?.won, false); } });
test('a shout calls the other guards nearby', () => { const g = room(LONG, [at(8, .5, W, true), at(15, 2.5, E)]); run(g, 1); assert.equal(g.guards[1].mode, 'check'); });
test('a waist-high crate hides you from a flashlight only when you creep', () => {
  for (const creep of [true, false]) { const g = room(['S.o.....'], [at(7, .5, W, true)]); g.player.eye = creep ? .95 : 1.62; assert.equal(run(g, 1, { creep }).some(e => e.type === 'shout'), !creep); }
});
test('the shot is heard by everyone and draws the whole room', () => {
  const g = room(LONG, [at(17, 1.5, E), at(17, 2.5, E)]); g.figures = []; g.player.yaw = 0; run(g, 1 / 60, { shoot: true }); run(g, 1.3);
  assert.ok(g.guards.every(q => q.mode === 'check')); assert.equal(g.figures.length, 2); assert.equal(g.player.bullets, R.bullets - 1);
});
test('a bullet drops the guard it hits, and a wall stops it', () => {
  for (const [row, down] of [['S........', true], ['S...#....', false]]) { const g = room([row], [at(7.5, .5, E)]); g.player.yaw = E; g.player.pitch = 0; g.guards[0].notice = .5; run(g, 1 / 60, { shoot: true }); assert.equal(g.guards[0].down, down); if (down) assert.equal(g.guards[0].notice, 0); }
});
test('with no bullet left the gun does nothing', () => { const g = room(LONG, [at(9, .5, E)], { bullets: 0 }); g.player.yaw = E; g.player.pitch = 0; run(g, 1 / 60, { shoot: true }); assert.ok(!g.guards[0].down); });
test('the exit only counts once you have the case', () => {
  for (const has of [false, true]) { const g = room(['S...X']); g.hasCase = has; g.player.yaw = E; run(g, 3, { forward: 1 }); assert.equal(!!g.over?.won, has); }
});
test('guards wait at their posts until the power goes', () => { const g = newGame(), x = g.guards.map(q => q.x); run(g, 5); assert.deepEqual(g.guards.map(q => q.x), x); });

const follow = (creep, to, near = .3) => { let way = null, i = 0; return g => { const p = g.player; way ??= path(g.level, p, to); while (i < way.length - 1 && Math.hypot(p.x - way[i].x, p.z - way[i].z) < near) i++; p.yaw = yawTo(p, way[i]); return { forward: Math.hypot(p.x - way[i].x, p.z - way[i].z) > .1 ? 1 : 0, creep }; }; };
test('you can walk down the stairs and back up, and not off the side', () => {
  const g = newGame({ guards: [] }); lightsOut(g); run(g, 20, follow(false, { x: 5.5, z: 8.5 })); assert.ok(g.player.y === 0 && g.player.z > 8);
  g.hasCase = true; run(g, 20, follow(false, { x: .5, z: .5 })); assert.equal(g.over?.won, true);
  const h = newGame({ guards: [] }); lightsOut(h); h.player.yaw = Math.PI; run(h, 4, { forward: 1 }); assert.ok(h.player.y > 3, 'the rail holds');
});
test('guards walk their routes without passing through anything, and the control room is safe', () => {
  const g = newGame(); lightsOut(g); const stops = g.guards.map(() => new Set());
  run(g, 120, g => { g.guards.forEach((q, i) => { stops[i].add(q.stop); assert.equal(g.level.solid(Math.floor(q.x), Math.floor(q.z)), 0); }); });
  assert.equal(g.over, null); stops.forEach((s, i) => assert.equal(s.size, GUARDS[i].route.length));
});
test('creeping without ever making a noise cannot get past the sentry', () => {
  for (let wait = 0; wait < 60; wait += 4) { const g = newGame(); lightsOut(g); run(g, wait); run(g, 90, follow(true, { x: 9.5, z: 24.5 })); assert.ok(g.over && !g.over.won, 'wait ' + wait); }
});

test('a far step is quieter, and its picture goes sooner', () => {
  const near = loudness(room(LONG), 'step', { x: 2, z: .5 }, 0), far = loudness(room(LONG), 'step', { x: 7, z: .5 }, 0); assert.ok(near > far && far > 0); assert.ok(lasts(near) > lasts(far));
  assert.ok(loudness(room(['S.#...']), 'step', { x: 4.5, z: .5 }, 0) < loudness(room(['S.....']), 'step', { x: 4.5, z: .5 }, 0));
});
test('each shot after the first brings one guard in through the exit, and never on top of you', () => {
  const rows = ['X.................', 'X................S', '..................'], g = room(rows, []); g.player.pitch = 1;
  run(g, 1 / 60, { shoot: true }); run(g, 3); assert.equal(g.guards.length, 0);
  run(g, 1 / 60, { shoot: true }); run(g, 2); assert.equal(g.guards.length, 1); assert.ok(g.guards[0].light && g.guards[0].x < 6);
  const h = room(rows, []); h.player.x = 2; h.player.pitch = 1; run(h, 1 / 60, { shoot: true }); run(h, 1 / 60, { shoot: true }); run(h, 4); assert.equal(h.guards.length, 0); h.player.x = 9; run(h, 1); assert.equal(h.guards.length, 1);
});

test('creeping up on a guard who stands still, you always hear a breath at least a second before they catch you', () => {
  for (let i = 0; i < 40; i++) { const g = room(LONG, [at(9, .5, E)]); g.player.yaw = E; run(g, i * .11); let heard = null; for (let t = 0; t < 12 && !g.over; t += 1 / 60) if (step(g, 1 / 60, { forward: 1, creep: true }).some(e => e.kind === 'breath')) heard ??= g.t; assert.ok(g.over && heard != null && g.t - heard >= 1, `start ${i}`); }
});

test('when the power goes out nothing is left to see', () => { const g = newGame({}); lightsOut(g); assert.equal(g.figures.length, 0); });
test('a pulse draws a guard when it gets to them and not before, and less clearly the farther it went', () => {
  const g = room(LONG, [at(4, .5, E), at(10, .5, E)]); run(g, 1 / 60, { tap: true }); g.figures = []; g.guards.forEach(q => { q.mode = 'patrol'; }); g.pulses = g.pulses.filter(s => s.by == null); g.pulses.forEach(s => { s.hit = []; });
  run(g, .35); assert.equal(g.figures.length, 1); const near = g.figures[0].loud; run(g, .5); assert.equal(g.figures.length, 2); assert.ok(near > g.figures[1].loud);
});
test('no picture outlives its time, whatever happens around it, and a guard you shot is gone', () => {
  const g = newGame({}); lightsOut(g); Object.assign(g.player, { x: 9.5, z: 15, y: 0, yaw: Math.PI, pitch: -.05 }); step(g, 1 / 60, { shoot: true }); const q = g.guards[2]; assert.ok(q.down); const died = g.t;
  for (let i = 0; i < 60 * 40; i++) { g.over = null; Object.assign(g.player, { x: 9.5 + Math.sin(i / 40), z: 16 }); step(g, 1 / 60, { forward: i % 200 < 100, tap: i % 150 === 0 }); for (const f of g.figures) { assert.ok(g.t - f.t < f.last + .02 && f.last <= 6); if (f.down) assert.ok(g.t - died < 7); } }
  assert.ok(q.gone);
});
test('creeping only as a step lands does not hide a walked one', () => { const g = room(LONG); g.player.yaw = E; const ev = run(g, 2, g => ({ forward: 1, creep: g.player.steps % 1 > .8 })); assert.ok(ev.some(e => e.kind === 'step') && !ev.some(e => e.kind === 'creep')); });
test('everyone steps at the same rate', () => {
  const g = room(LONG, [{ route: [[2, 2.5, 0], [17, 2.5, 0]] }]); g.guards[0].yaw = E; g.player.yaw = E; g.player.pitch = 0; const count = (ev, by) => ev.filter(e => e.type === 'sound' && e.kind.match(/step|creep/) && e.by === by).length, ev = run(g, 4, { forward: 1, creep: true }); assert.ok(Math.abs(count(ev, null) - count(ev, 0)) <= 1, `${count(ev, null)} ${count(ev, 0)}`);
});

test('a shot guard with a flashlight leaves a body you can see', () => {
  const g = room(LONG, [{ ...at(8, .5, W), light: true }]); g.player.yaw = E; g.player.pitch = 0; run(g, 1 / 60, { shoot: true }); assert.ok(g.guards[0].down);
  run(g, 1.5); assert.ok(g.figures.some(f => f.down));
});

test('a guard reacts when the pulse gets to them, not before', () => {
  const g = room(LONG, [at(9, .5, E)]); g.player.x = 1; run(g, 1 / 60, { tap: true }); const early = run(g, .4), then = run(g, .3); assert.ok(!early.some(e => e.type === 'huh') && then.some(e => e.type === 'huh'));
});

test('a sound\u2019s picture goes dark from its source outward', () => {
  const gone = d => d / R.pulse + lasts(1, d, R.tapNoise); for (let d = 1; d <= 12; d++) assert.ok(gone(d) > gone(d - 1) + .2);
  const g = room(LONG, [at(4, .5, E), at(10, .5, E)]); g.guards.forEach(q => Object.assign(q, { mode: 'chase', pause: 9, target: { x: 17, z: .5 } })); run(g, 1 / 60, { tap: true }); run(g, .7); g.pulses = []; g.guards.forEach(q => Object.assign(q, { down: true, downAt: 0, gone: true })); assert.equal(g.figures.length, 2); let left = []; for (let i = 0; i < 900 && g.figures.length; i++) { left = g.figures.map(f => f.x); step(g, 1 / 60); } assert.deepEqual(left, [10]);
});

test('the page asks for the newest scripts', () => { const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8'); assert.equal(html, stamp(html), 'run node tools/stamp.mjs'); });
