// One small test per rule. If one fails, the rules changed: only edit it if that was decided.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeLevel, newGame, step, lightsOut, path, canUse, stateOf, R, yawTo, loudness, lasts } from './rules.mjs';
import { GUARDS } from './level.mjs';
import { readFileSync } from 'node:fs';
import { stamp } from './tools/stamp.mjs';

const room = (rows, guards = [], extra = {}) => { const g = newGame({ level: makeLevel(rows), guards, ...extra }); lightsOut(g); return g; };
const run = (g, s, keys = {}) => { const all = []; for (let t = 0; t < s && !g.over; t += 1 / 60) all.push(...step(g, 1 / 60, typeof keys === 'function' ? keys(g) : keys)); return all; };
const LONG = ['S.................', '..................', '..................'];
const hall = Array.from({ length: 21 }, (_, z) => z === 10 ? 'S...................' : '.'.repeat(20));
const E = -Math.PI / 2, W = Math.PI / 2;
const at = (x, z, yaw = W, light = false) => ({ light, yaw, route: [[x, z, Infinity]] });

test('a guard hears a tap, says huh and comes to where it was made', () => {
  const g = room(LONG, [at(10, 2)]); run(g, 1 / 60, { tap: true }); const ev = run(g, .8);
  assert.ok(ev.some(e => e.kind === 'huh')); assert.equal(g.guards[0].mode, 'check'); assert.deepEqual(g.guards[0].target, { x: .5, z: .5 });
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
  const heard = run(g, 5).filter(e => e.kind === 'step').map(e => e.by); assert.ok(heard.includes(0)); assert.ok(!heard.includes(1));
});
test('a guard standing still makes no sound, except breath you can hear from very near', () => {
  assert.equal(run(room(LONG, [at(4, 2)]), 5).length, 0); const g = room(LONG, [at(2.6, .5, E)]); assert.ok(run(g, 5).some(e => e.kind === 'breath')); assert.ok(!g.over);
});
test('a tap draws a silent guard, and the picture stays put when they move', () => {
  const g = room(LONG, [at(11, 2)]); g.figures = []; run(g, 1 / 60, { tap: true }); run(g, .8); const f = g.figures[0];
  g.figures = [f]; assert.equal(f.x, 11); step(g, 1 / 60); assert.equal(g.figures[0].x, 11);
});
test('a new sound erases old pictures it reaches, and only those', () => {
  const g = room(LONG); g.figures = [{ x: 6, z: 2, t: -5, loud: 1, last: 9 }, { x: 17, z: 2, t: 0, loud: 1, last: 9 }]; run(g, 1 / 60, { tap: true }); run(g, 1); assert.deepEqual(g.figures.map(f => f.x), [17]);
});
test('sound does not draw through walls, though guards behind them hear it', () => {
  const g = room(['S..#....', '...#....'], [at(6.5, 1.5)]); g.figures = []; run(g, 1 / 60, { tap: true }); const ev = run(g, .6);
  assert.equal(ev.filter(e => e.kind === 'huh').length, 1); assert.equal(g.guards[0].mode, 'check');
});
test('a guard who sees you in a flashlight shouts and chases', () => { const g = room(LONG, [at(8, .5, W, true)]); assert.ok(run(g, 2).some(e => e.kind === 'shout')); assert.equal(g.guards[0].mode, 'chase'); });
test('stepping out of the light in time goes unnoticed', () => {
  const g = room(LONG, [at(8, .5, W, true)]); run(g, .25); g.guards[0].home = E; g.guards[0].yaw = E; assert.ok(!run(g, 2).some(e => e.kind === 'shout'));
});
test('in the dark a guard cannot see you, even close up', () => { const g = room(LONG, [at(2.5, .5)]); run(g, 5); assert.equal(g.over, null); assert.equal(g.guards[0].mode, 'patrol'); });
test('bumping into a guard from any side makes them hunt you, and never ends the try by itself', () => { for (const yaw of [E, W]) { const g = room(LONG, [at(1.4, .5, yaw)]); const ev = run(g, .1); assert.equal(g.over, null); assert.equal(g.guards[0].mode, 'chase'); assert.ok(ev.some(e => e.kind === 'shout')); } });
const duel = (x = 8) => { const g = room(hall, [at(x, 10.5, W, true)]); Object.assign(g.guards[0], { mode: 'chase', notice: 1, target: { x: .5, z: 10.5 } }); return g; };
const facing = g => { const q = g.guards[0]; q.yaw = yawTo(q, g.player); return g; };
test('a guard aims for a second before the first shot, and the second hit kills', () => {
  const g = duel(12), cocked = [], shots = [], left = []; for (let i = 0; i < 360 && !g.over; i++) for (const e of step(g, 1 / 60)) { if (e.kind === 'cock') cocked.push(g.t); if (e.type === 'gunfire') shots.push(g.t); if (e.type === 'hurt') left.push(g.player.health); }
  assert.equal(cocked.length, 1); assert.ok(shots[0] - cocked[0] > .95); assert.deepEqual(left, [40, 0]); assert.equal(g.over?.won, false);
});
test('stepping sideways dodges the first two shots and not the rest', () => {
  const g = duel(8); g.player.z = 5; facing(g); g.player.yaw = E; const on = []; for (let i = 0; i < 480 && !g.over; i++) for (const e of step(g, 1 / 60, { side: g.player.z > 18 ? 0 : 1 })) if (e.type === 'gunfire') on.push(e.on); assert.deepEqual(on.slice(0, 2), [false, false]); assert.ok(on.slice(2).includes(true));
});
test('a guard who loses sight of you lowers the gun, and the next aim starts over', () => { const g = duel(8); run(g, .8); const q = g.guards[0]; assert.ok(q.aim > .5); q.light = false; run(g, 1); assert.ok(!q.aim && !q.fired && g.player.health === 100); });
test('health comes back slowly, and only 8 seconds after a hit', () => { const g = room(LONG); g.player.health = 40; g.player.hurtAt = g.t; run(g, 7.9); assert.equal(g.player.health, 40); run(g, 7.3); assert.ok(g.player.health > 60 && g.player.health < 64); const ev = run(g, 14); assert.equal(g.player.health, 100); assert.ok(ev.some(e => e.type === 'healed')); });
test('a gunshot from a guard brings the others', () => { const g = room(hall, [at(8, 10.5, W, true), at(19, 2, E)]); Object.assign(g.guards[0], { mode: 'chase', notice: 1, target: { x: .5, z: 10.5 } }); run(g, 1.3); assert.equal(g.guards[1].mode, 'check'); });
test('a hit with the gun butt works up close from any side, and is heard within 3 meters', () => {
  for (const [yaw, x, dead] of [[E, 1.6, true], [W, 1.6, true], [E, 2.2, false]]) { const g = room(LONG, [at(x, .5, yaw), at(1.5, 2.9, E), at(9, .5, E)]); g.player.x = .4; g.player.yaw = E; run(g, R.stabLands - .02, { stab: true }); assert.ok(!g.guards[0].down); run(g, .05); assert.equal(g.guards[0].down, dead, `${yaw} ${x}`); if (!dead) continue; run(g, .5); assert.equal(g.guards[1].mode, 'check'); assert.equal(g.guards[2].mode, 'patrol'); assert.equal(g.player.shotIn, 0); assert.equal(g.backup.length, 0); }
});
test('a guard who is hunting you is stunned: for 4 seconds they do nothing, a second hit does not kill, and it can be done again after 7', () => {
  const g = room(LONG, [at(2, .5, W, true)]); g.player.x = 1; g.player.yaw = E; const q = g.guards[0]; Object.assign(q, { mode: 'chase', notice: 1, target: { x: 1, z: .5 }, aim: .5 }); const stab = () => { g.player.stabIn = 0; return run(g, R.stabLands + .02, { stab: true }).find(e => e.type === 'stun'); };
  assert.ok(!stab().again); run(g, .25); assert.ok(!q.down && !q.aim && q.x > 2.3 && stateOf(g, q) === 'stunned'); const { x, yaw } = q, again = (q.x = 2, stab()); assert.ok(again.again && again.still && !q.down); q.x = x;
  const ev = run(g, 3.2, { tap: true }), did = ev.find(e => e.by === q.id && e.kind !== 'breath'); assert.ok(!did, JSON.stringify(did)); assert.ok(q.x === x && q.yaw === yaw && !q.aim && g.player.health === 100);
  run(g, .8); assert.ok(q.aim > 0); g.player.health = 1e4; q.x = 2; const early = stab(); assert.ok(early.again && !early.still); run(g, 2.6); q.x = 2; assert.ok(!stab().again);
});
test('hitting a stunned guard as they come to only stuns them again, until they give up looking', () => {
  const g = room(LONG, [at(2, .5, W)]); g.player.x = 1; g.player.yaw = E; const q = g.guards[0]; q.mode = 'chase'; const hit = () => { g.player.stabIn = 0; q.x = 2; q.z = .5; return run(g, R.stabLands + .02, { stab: true }); };
  hit(); g.t += 8; q.mode = 'search'; assert.ok(hit().some(e => e.type === 'stun' && !e.again) && !q.down); g.t += 8; q.mode = 'check'; hit(); assert.ok(!q.down);
  g.player.x = 17; g.player.z = .5; g.player.yaw = E; for (let i = 0; i < 90 && q.mode !== 'patrol'; i++) run(g, 1); assert.equal(q.mode, 'patrol'); g.player.x = 1; hit(); assert.ok(q.down);
});
test('a stunned guard can still be shot', () => { const g = room(LONG, [at(2, .5, W)]); g.player.yaw = E; Object.assign(g.guards[0], { mode: 'chase', stunnedAt: g.t }); run(g, 1 / 60, { shoot: true }); assert.ok(g.guards[0].down); });
test('extra guards stop coming once five are alive', () => { const g = room(['X.................', 'X................S', '..................'], [at(9, .5, E), at(9, 2.5, E), at(12, 2.5, E)]); g.player.pitch = 1; g.guards.forEach(q => { q.mode = 'patrol'; }); for (let i = 0; i < 6; i++) { g.player.health = 100; g.over = null; g.player.shotIn = 0; run(g, 1 / 60, { shoot: true }); for (let k = 0; k < 130; k++) { g.player.health = 100; step(g, 1 / 60); } } assert.equal(g.guards.length, 5); assert.ok(g.guards.filter(q => q.light).length <= 3); });
test('a guard very close shows in the dark, and one farther off does not', () => { for (const [x, near] of [[1.9, 1], [2.3, .4], [3, 0]]) { const g = room(LONG, [at(x, .5, E)]); g.player.yaw = E; run(g, 1 / 60); assert.ok(Math.abs(g.guards[0].near - near) < .01, `${g.guards[0].near}`); assert.equal(g.guards[0].seen, !!near); } });
test('a shout calls the other guards nearby', () => { const g = room(LONG, [at(8, .5, W, true), at(15, 2.5, E)]); run(g, 1.5); assert.equal(g.guards[1].mode, 'check'); });
test('a waist-high crate hides you from a flashlight only when you creep', () => {
  for (const creep of [true, false]) { const g = room(['S.o.....'], [at(7, .5, W, true)]); g.player.eye = creep ? .95 : 1.62; assert.equal(run(g, 2, { creep }).some(e => e.kind === 'shout'), !creep); }
});
test('the shot is heard by everyone and draws the whole room', () => {
  const g = room(LONG, [at(17, 1.5, E), at(17, 2.5, E)]); g.figures = []; g.player.yaw = 0; run(g, 1 / 60, { shoot: true }); run(g, 1.3);
  assert.ok(g.guards.every(q => q.mode === 'check')); assert.equal(g.figures.length, 2); assert.ok(g.player.shotIn > 0);
});
test('a bullet drops the guard it hits, and a wall stops it', () => {
  for (const [row, down] of [['S........', true], ['S...#....', false]]) { const g = room([row], [at(7.5, .5, E)]); g.player.yaw = E; g.player.pitch = 0; g.guards[0].notice = .5; run(g, 1 / 60, { shoot: true }); assert.equal(g.guards[0].down, down); if (down) assert.equal(g.guards[0].notice, 0); }
});
test('the gun fires once, then not again until it has charged', () => {
  const g = room(LONG, [at(9, .5, E), at(12, .5, E)]); g.player.yaw = E; g.player.pitch = 0; run(g, 1 / 60, { shoot: true }); assert.ok(g.guards[0].down); const ev = run(g, 1 / 60, { shoot: true }); assert.ok(!g.guards[1].down && ev.some(e => e.type === 'empty')); assert.ok(run(g, R.shotWait).some(e => e.type === 'ready'));
  const q = g.guards[1]; Object.assign(q, { x: 12, z: .5, down: false }); g.player.yaw = E; run(g, 1 / 60, { shoot: true }); assert.equal(g.shots, 2); assert.ok(q.down);
});
test('the charging gun hums, and only a guard close by comes to look', () => { const g = room(LONG, [at(3.4, .5, E), at(9, .5, E)]); g.player.shotIn = R.shotWait; g.player.heardHum = []; run(g, 1.2); assert.equal(g.guards[0].mode, 'patrol'); run(g, 3); assert.deepEqual(g.player.heardHum, [0]); assert.notEqual(g.guards[0].mode, 'patrol'); });
test('a step you hear always draws its guard, however faint, until close to the next one', () => { const g = room(LONG, [{ route: [[4, 2.5, 0], [8, 2.5, 0]] }]); let last = -9, gap = 0; for (let i = 0; i < 240; i++) { for (const e of step(g, 1 / 60)) if (e.kind === 'step' && e.by === 0) { last = g.t; assert.ok(g.figures.some(f => f.id === 0)); } if (last > 0 && g.t - last < .8 && !g.figures.some(f => f.id === 0)) gap++; } assert.ok(last > 0); assert.equal(gap, 0); });
test('your own quiet step does not wipe out a guard you just heard', () => { const g = room(LONG, [at(4.5, .5, E)]); g.figures = [{ id: 0, x: 4.5, z: .5, t: 0, loud: .8, last: 4, step: true }]; g.player.yaw = E; run(g, 1 / 60); g.pulses.push({ x: .5, z: .5, r: 5, t: g.t, loud: .3, by: null, kind: 'creep', hit: [], heard: [] }); run(g, .3); assert.ok(g.figures.some(f => f.loud > .5)); });
test('whoever holds a flashlight has a shape, and so does a guard in front of light', () => {
  const g = room(LONG, [at(8, 2.5, W, true)]); g.player.yaw = -Math.PI / 2; run(g, 1 / 60); assert.ok(g.guards[0].shape || g.guards[0].seen);
  // the second guard stands between you and a wall the flashlight shines on
  const wall = room(['........', 'S......#', '........', '........'], [at(4, 1.5, W), at(5.5, 3.5, Math.atan2(-.6, 1.6), true)]); wall.player.yaw = -Math.PI / 2; run(wall, 1 / 60); assert.ok(wall.guards[0].seen);
  const dark = room(['........', 'S......#', '........'], [at(4, 1.5, W)]); dark.player.yaw = -Math.PI / 2; run(dark, 1 / 60); assert.ok(!dark.guards[0].seen);
});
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
  g.player.shotIn = 0; run(g, 1 / 60, { shoot: true }); run(g, 2); assert.equal(g.guards.length, 1); assert.ok(g.guards[0].light && g.guards[0].x < 6);
  const h = room(rows, []); h.player.x = 2; h.player.pitch = 1; run(h, 1 / 60, { shoot: true }); h.player.shotIn = 0; run(h, 1 / 60, { shoot: true }); run(h, 4); assert.equal(h.guards.length, 0); h.player.x = 9; run(h, 1); assert.equal(h.guards.length, 1);
});

test('creeping up on a guard who stands still, you always hear a breath at least a second before you bump into them', () => {
  for (let i = 0; i < 40; i++) { const g = room(LONG, [at(9, .5, E)]); g.player.yaw = E; run(g, i * .11); let heard = null; for (let t = 0; t < 12 && g.guards[0].mode !== 'chase'; t += 1 / 60) if (step(g, 1 / 60, { forward: 1, creep: true }).some(e => e.kind === 'breath')) heard ??= g.t; assert.ok(g.guards[0].mode === 'chase' && heard != null && g.t - heard >= 1, `start ${i}`); }
});

test('when the power goes out nothing is left to see', () => { const g = newGame({}); lightsOut(g); assert.equal(g.figures.length, 0); });
test('a pulse draws a guard when it gets to them and not before, and less clearly the farther it went', () => {
  const g = room(LONG, [at(4, .5, E), at(10, .5, E)]); run(g, 1 / 60, { tap: true }); g.figures = []; g.guards.forEach(q => { q.mode = 'patrol'; }); g.pulses = g.pulses.filter(s => s.by == null); g.pulses.forEach(s => { s.hit = []; });
  run(g, .35); assert.equal(g.figures.length, 1); const near = g.figures[0].loud; run(g, .5); assert.equal(g.figures.length, 2); assert.ok(near > g.figures[1].loud);
});
test('no picture outlives its time, whatever happens around it, and a body stays on the floor', () => {
  const g = newGame({}); lightsOut(g); Object.assign(g.player, { x: 9.5, z: 15, y: 0, yaw: Math.PI, pitch: -.05 }); step(g, 1 / 60, { shoot: true }); const q = g.guards[2]; assert.ok(q.down); const died = g.t;
  for (let i = 0; i < 60 * 40; i++) { g.over = null; Object.assign(g.player, { x: 9.5 + Math.sin(i / 40), z: 16 }); step(g, 1 / 60, { forward: i % 200 < 100, tap: i % 150 === 0 }); for (const f of g.figures) { assert.ok(g.t - f.t < f.last + .02 && f.last <= 6);} }
  assert.ok(q.down && !q.gone && g.t - died > 30);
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
  const g = room(LONG, [at(9, .5, E)]); g.player.x = 1; run(g, 1 / 60, { tap: true }); const early = run(g, .4), then = run(g, .3); assert.ok(!early.some(e => e.kind === 'huh') && then.some(e => e.kind === 'huh'));
});

test('a sound\u2019s picture goes dark from its source outward', () => {
  const gone = d => d / R.pulse + lasts(1, d, R.tapNoise); for (let d = 1; d <= 12; d++) assert.ok(gone(d) > gone(d - 1) + .2);
  const g = room(LONG, [at(4, .5, E), at(10, .5, E)]); g.guards.forEach(q => Object.assign(q, { mode: 'chase', pause: 9, target: { x: 17, z: .5 } })); run(g, 1 / 60, { tap: true }); run(g, .7); g.pulses = []; g.guards.forEach(q => Object.assign(q, { down: true, downAt: 0, gone: true })); assert.equal(g.figures.length, 2); let left = []; for (let i = 0; i < 900 && g.figures.length; i++) { left = g.figures.map(f => f.x); step(g, 1 / 60); } assert.deepEqual(left, [10]);
});

test('halfway to noticing you a guard comes to look alone, and only a full meter brings others', () => {
  const g = room(LONG, [at(8, .5, W, true), at(15, 2.5, E)]), ev = run(g, .9); assert.equal(g.guards[0].mode, 'check'); assert.equal(g.guards[1].mode, 'patrol'); assert.ok(ev.some(e => e.text === 'Huh?')); assert.ok(run(g, 1.2).some(e => e.kind === 'shout')); assert.notEqual(g.guards[1].mode, 'patrol');
});
test('a guard notices you faster up close', () => { const n = d => { const g = room(LONG, [at(.5 + d, .5, W, true)]); run(g, .3); return g.guards[0].notice; }; assert.ok(n(2.4) > 1.2 * n(7)); assert.ok(Math.abs(n(7) - n(9)) < .01); });
test('a guard who loses you searches nearby hiding places, gives up out loud, and is back on the same route', () => {
  const g = newGame(); lightsOut(g); const q = g.guards[0]; g.guards.splice(1); q.x = 9; q.z = 12; q.stop = 2; Object.assign(q, { mode: 'chase', target: { x: 10, z: 14 } }); const seen = new Set(); let spots = null, ev = [];
  for (let i = 0; i < 60 * 14 && q.mode !== 'patrol'; i++) { ev.push(...step(g, 1 / 60)); seen.add(q.mode); if (q.mode === 'search') spots ??= [...q.spots]; }
  assert.deepEqual([...seen], ['chase', 'search', 'patrol']); assert.equal(spots.length, 2); assert.ok(spots.every(o => Math.hypot(o.x - 10, o.z - 14) <= 6.1)); assert.equal(ev.filter(e => e.text).map(e => e.text).join(), 'Where’d you go?,Lost them.');
  assert.equal(q.stop, 2); const stops = []; run(g, 40, () => { if (stops.at(-1) !== q.stop) stops.push(q.stop); return {}; }); assert.deepEqual(stops.slice(0, 3), [2, 3, 0]);
});
test('a posted guard goes back to the post and faces the same way', () => { const g = room(LONG, [at(10, 2.5, E)]); run(g, 1 / 60, { tap: true }); g.player.x = 17.5; run(g, 30); assert.equal(g.over, null); const q = g.guards[0]; assert.ok(Math.hypot(q.x - 10, q.z - 2.5) < .1 && Math.cos(q.yaw - E) > .999 && q.mode === 'patrol'); });
test('a coin thrown level goes 8 to 12 meters, stays where it lands, and you have three', () => {
  const g = room(hall); g.player.yaw = E; g.player.pitch = 0; const ev = run(g, 3, { throw: true }); assert.equal(g.coins.length, 3); assert.ok(ev.some(e => e.type === 'noCoins'));
  for (const c of g.coins) { assert.ok(c.still && c.x > 8.5 && c.x < 12.5, `${c.x}`); } assert.equal(ev.filter(e => e.kind === 'coin').length, 3);
});
test('a coin drops within about a meter of the wall it hits, and the second pulse is smaller', () => {
  for (const pitch of [-.1, 0, .2, .5]) for (const x of [2, 5, 8]) for (const yaw of [E, E + .5]) { const g = room(['S.........#...', '..........#...', '..........#...', '..........#...', '..........#...', '..........#...', '..........#...']); Object.assign(g.player, { x, z: 6, yaw, pitch }); const ev = run(g, 1 / 60, { throw: true }).concat(run(g, 3)).filter(e => e.kind === 'coin'), c = g.coins[0];
    assert.ok(c.still); const first = ev[0]; if (ev.length < 2) continue; assert.ok(!first.again && ev.at(-1).again && ev.at(-1).r < first.r); if (Math.abs(first.x - 10) < .1) assert.ok(first.x - c.x < 1.4, `${first.x - c.x} at ${pitch} ${x}`); }
});
test('a coin brings guards to where it fell, and one that hits a guard sends them the way it came from', () => {
  const g = room(hall, [at(12, 14, E)]); g.player.yaw = E; g.player.pitch = 0; run(g, 1 / 60, { throw: true }); run(g, 2); const c = g.coins[0]; assert.deepEqual(g.guards[0].target, { x: c.x, z: c.z });
  const h = room(hall, [at(6.5, 10.5, E)]); h.player.yaw = E; h.player.pitch = -.05; run(h, 1 / 60, { throw: true }); run(h, 1.5); assert.equal(h.coins[0].hits, 2); assert.ok(Math.abs(h.guards[0].target.x - 3.5) < .1);
});
test('the picture of a guard remembers what they were up to when heard', () => { const g = room(LONG, [at(6, .5)]); run(g, 1 / 60, { tap: true }); run(g, .5); assert.ok(g.figures.some(f => f.id === 0 && f.state === 'suspicious')); });

const night = f => { const g = newGame(); lightsOut(g); g.player.x = 19.5; g.player.z = 1; f?.(g); return g; };
const lines = (g, s, keys) => { const out = []; for (let i = 0; i < s * 60 && !g.over; i++) for (const e of step(g, 1 / 60, keys?.(g) ?? {})) if (e.text) out.push([e.by, e.text]); return out; };
const words = a => a.map(l => l[1]);
test('the dark guard stops at the doorway each lap and the two take turns talking', () => { const g = night(g => g.guards.splice(0, 1)), a = lines(g, 33); assert.deepEqual(a.map(l => l[0]), [1, 2, 1, 2, 1]); assert.equal(a[0][1], 'Power’s out again.'); assert.ok(words(lines(g, 42)).includes('Power’s out again.')); });
test('a noise cuts a conversation off, and it picks up again once both are calm and back', () => {
  const g = night(g => g.guards.splice(0, 1)); lines(g, 21.7); assert.ok(g.chat.on); Object.assign(g.player, { x: 5, z: 14, y: 0 }); const ev = [...step(g, 1 / 60, { tap: true }), ...run(g, 1)]; assert.ok(!g.chat.on && ev.some(e => e.type === 'cutoff')); Object.assign(g.player, { x: 19.5, z: 1, y: 3.6 });
  const a = lines(g, 30); assert.ok(words(a).includes('Where were we?')); assert.ok(!words(a).includes('Hey, you there?')); assert.ok(words(a).includes('They call the electrician?'));
});
test('kill one of the pair and the other calls once, goes to look, and never talks to nobody', () => {
  for (const dead of [1, 2]) for (const when of [5, 40]) { const g = night(); lines(g, when); Object.assign(g.guards[dead], { down: true, downAt: g.t }); if (dead === 1) Object.assign(g.guards[1], { x: 1.5, z: 26 }); const a = lines(g, 140).filter(l => l[0] === 3 - dead); assert.equal(words(a).filter(w => w === 'Hey, you there?').length, 1, `${dead} ${when} ${words(a)}`); assert.ok(!words(a).some(w => /Power|month|electrician|quit|Figures|were we/.test(w)), words(a).join()); }
});
test('a sentry who gets no answer walks well away from the doorway to look', () => { const g = night(); lines(g, 5); Object.assign(g.guards[1], { down: true, downAt: g.t, x: 1.5, z: 26 }); let far = 0; for (let i = 0; i < 90 * 60; i++) { step(g, 1 / 60); far = Math.max(far, Math.hypot(g.guards[2].x - 9.5, g.guards[2].z - 19.5)); } assert.ok(far > 7, `${far}`); });
test('a guard who steps on a body reacts once and is scared from then on', () => {
  const g = room(LONG, [{ route: [[2, 2.5, 0], [16, 2.5, 0]] }, at(9, 2.5, E)]); g.player.z = .5; g.guards[0].x = 2; Object.assign(g.guards[1], { down: true, downAt: 0 }); const a = words(lines(g, 60)); assert.equal(a.filter(w => w === 'What the hell?').length, 1); assert.ok(g.guards[0].scared); assert.ok(a.includes('Stay calm.'));
  // a second body sets them off again
  g.guards.push({ ...g.guards[1], id: 2, x: 12 }); assert.equal(words(lines(g, 60)).filter(w => w === 'What the hell?').length, 1);
});
test('a flashlight on a body brings the guard over, and guards who hear about it come and are scared too', () => {
  const g = room(LONG, [{ light: true, route: [[2, 2.5, 0], [16, 2.5, 0]] }, at(11, 2.5, E), at(5, 1.5, E)]); g.player.x = 17.5; g.guards[0].yaw = E; Object.assign(g.guards[1], { down: true, downAt: 0 }); const a = lines(g, 14); assert.equal(a[0][1], 'Man down!'); assert.ok(g.guards[0].scared && g.guards[2].scared); assert.ok(words(a).includes('Oh no.') || a.filter(l => l[1] === 'Man down!').length === 2);
});
test('a body in the dark goes unnoticed by a guard who passes beside it', () => { const g = room(LONG, [{ route: [[2, .5, 0], [16, .5, 0]] }, at(9, 2.5, E)]); g.player.x = 17.5; g.player.z = 2.5; Object.assign(g.guards[1], { down: true, downAt: 0 }); lines(g, 15); assert.ok(!g.guards[0].scared); });
test('scared guards notice you sooner and aim for less time', () => { const n = scared => { const g = room(LONG, [at(8, .5, W, true)]); g.guards[0].scared = scared; run(g, .4); return g.guards[0].notice; }; assert.ok(Math.abs(n(true) / n(false) - 1.5) < .01); });
test('guards never say calm lines while suspicious, hunting or searching, and leave a gap between them', () => {
  const calm = /quiet here|back here|Back to it|Power|month|electrician|quit|Figures|were we|like this|Stay calm|in here/; for (let k = 0; k < 6; k++) { const g = newGame(); lightsOut(g); Object.assign(g.player, { x: 5 + k * 2, z: 12, y: 0 }); for (let i = 0; i < 60 * 90; i++) { g.over = null; g.player.health = 100; for (const e of step(g, 1 / 60, { tap: i % (400 + k * 90) === 0 })) if (e.text && calm.test(e.text)) assert.equal(g.guards.find(q => q.id === e.by).mode, 'patrol'); } }
});

test('the page asks for the newest scripts', () => { const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8'); assert.equal(html, stamp(html), 'run node tools/stamp.mjs'); });
test('the hit lands when the swing does', async () => { const { SWING } = await import('./models/hands.mjs').catch(() => ({})); if (SWING) assert.ok(Math.abs(SWING.hit - R.stabLands) < .01); else assert.match((await import('node:fs')).readFileSync(new URL('./models/hands.mjs', import.meta.url), 'utf8'), new RegExp(`hit: ${String(R.stabLands).replace('0.', '0?\\.')}`)); });
