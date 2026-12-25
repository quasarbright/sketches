// Looks for ways to win by trying random moves from the most promising places reached so far.
// It knows where every guard is, so it proves a win exists and says nothing about how hard one is.
// node tools/explore.mjs [seconds] [noshot] [notap]
import { newGame, lightsOut, step, path, yawTo, makeLevel, R } from '../rules.mjs';
const secs = +process.argv[2] || 60, ban = process.argv.slice(3), level = makeLevel(), S = 1 / 30;
let seed = 1; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const copy = g => { const c = structuredClone({ ...g, level: null, events: [] }); c.level = level; return c; };
const spots = []; for (let z = 0; z < level.d; z++) for (let x = 0; x < level.w; x++) if (!level.solid(x, z)) spots.push({ x: x + .5, z: z + .5 });
const g0 = newGame({ level }); lightsOut(g0); g0.player.x = 4.5; g0.player.z = 9.5; g0.player.y = 0;      // from the foot of the stairs
const best = new Map(), key = g => `${g.hasCase ? 1 : 0}|${g.player.x / 2 | 0}|${g.player.z / 2 | 0}|${g.guards.map(q => q.down ? 'x' : (q.x / 4 | 0) + ',' + (q.z / 4 | 0) + q.mode[0]).join(';')}`;
let list = [{ g: g0, log: [] }]; const wins = [], end = Date.now() + secs * 1000;
const score = n => (n.g.hasCase ? 40 + (28 - n.g.player.z) : n.g.player.z) - n.g.t * .02;
while (Date.now() < end && wins.length < 12) {
  let n = list[rnd() * list.length | 0]; for (let i = 0; i < 6; i++) { const m = list[rnd() * list.length | 0]; if (score(m) > score(n)) n = m; }
  const g = copy(n.g), log = [...n.log], r = rnd(); let keys = {}, to = null, time = .4 + rnd() * 2.5;
  if (r < .15) log.push('wait'); else if (r < .3 && !ban.includes('notap')) { keys.tap = true; log.push(`tap@${g.player.x | 0},${g.player.z | 0}`); time = .1; }
  else if (r < .34 && !ban.includes('noshot') && g.player.bullets) { const q = g.guards.filter(q => !q.down)[rnd() * 3 | 0]; if (!q) continue; g.player.yaw = yawTo(g.player, q); g.player.pitch = Math.atan2(1.2 - g.player.y - g.player.eye, Math.hypot(q.x - g.player.x, q.z - g.player.z)); keys.shoot = true; time = .05; log.push('shoot ' + q.name); }
  else { to = rnd() < .35 ? (g.hasCase ? { x: .5, z: .5 } : { x: 10.5, z: 25.4 }) : spots[rnd() * spots.length | 0]; keys = { forward: 1, creep: rnd() < .35 }; log.push((keys.creep ? 'creep' : 'walk') + `>${to.x | 0},${to.z | 0}`); }
  const way = to && path(level, g.player, to);
  for (let t = 0; t < time && !g.over; t += S) {
    if (to) { while (way.length && Math.hypot(g.player.x - way[0].x, g.player.z - way[0].z) < .15) way.shift(); if (!way.length) keys.forward = 0; else g.player.yaw = yawTo(g.player, way[0]); }
    step(g, S, { ...keys, use: !g.hasCase && Math.hypot(g.player.x - level.stand.x, g.player.z - level.stand.z) < R.grab }); keys.tap = keys.shoot = false;
  }
  if (g.over) { if (g.over.won) wins.push({ t: g.t, taps: g.taps, down: g.guards.filter(q => q.down).map(q => q.name), log }); continue; }
  const k = key(g); if (g.t < (best.get(k) ?? 1e9) && g.t < 200) { best.set(k, g.t); list.push({ g, log }); }
}
console.log(wins.length, 'wins', ban.join(' '), '· got the case:', list.some(n => n.g.hasCase));
for (const w of wins.sort((a, b) => a.t - b.t).slice(0, 3)) console.log(`${w.t.toFixed(0)}s, ${w.taps} taps, shot ${w.down.join() || 'nobody'}: ${w.log.join(' ')}`);
