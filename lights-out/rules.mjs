// The rules of the game, with no drawing in them. Distances are meters, times are seconds.
import { MAP, GUARDS } from './level.mjs';

export const R = {
  walkSpeed: 3, creepSpeed: 1.8, steps: 1.2,       // steps a second, for everyone at any speed
  pulse: 14,                                // how fast a sound's pulse travels, m/s. Things show as it reaches them.
  // How far off each noise fades to nothing in your ears. Through a wall or a tall crate it's half as loud.
  ears: { step: 8, breath: 3.5, huh: 18, where: 18, calm: 18, talk: 18, found: 24, shout: 32, thud: 24, impact: 32, coin: 24, cock: 20, door: 50 },
  // One radius per sound: how far it draws, and how far away a guard notices it.
  stepShows: 1.1,                          // a step you hear always draws its guard, for at least this long
  creepNoise: 1.5, stepNoise: 5, tapNoise: 12, caseNoise: 14, shotNoise: 60, impactNoise: 7, thudNoise: 4,
  guardStep: 3, hearSteps: 8, guardVoice: 5, loudVoice: 8, shoutCalls: 14,
  // Guards who talk take turns. If the other is gone this long they call out once and go look.
  lineGap: 4, chatEvery: 3, chatLate: 8, visitLate: 45,
  bodySeen: 8, bodyLook: .5, bodyStep: .6, scaredNotice: 1.5, scaredAim: .7, lookBack: 1.4, lookBackEvery: 8,
  tapWait: 1, shotWait: 8, humFar: [2, 6], grab: 1.7,
  beamRange: 13, beamHalf: 0.38, sight: 10, sightHalf: 1.2, touch: 1,
  // Seconds in a guard's view before they spot you, down to closeUp of that very near. Halfway they come to look.
  noticeTime: 1.4, noticeFrom: 6, closeUp: .8, suspicious: .5,
  // After losing you they look around where you were, then behind things nearby.
  searchTime: 8, searchLook: 2, searchRange: 6, searchSpots: 2, gaveUp: 1.5,
  // A coin leaves your hand a little upward. Walls take most of its speed, and floors all of it.
  coins: 3, coinWait: .5, coinSpeed: 12, coinLift: 2.2, coinBounce: .15, coinNoise: [10, 5], coinBack: 3, flickNoise: .8,
  guardWalk: 1.5, guardCheck: 2, guardChase: 2.8, guardTurn: 3.2, huhTime: 0.5, lookAround: 4,
  // A guard's bullet takes hit off your health. It comes back slowly, and not at once.
  health: 100, hit: 60, healWait: 8, heal: 3,
  // Guards aim before they fire, at where you were lag seconds ago: less with each shot until their aim drains.
  aimTime: 1, refire: 1.2, lags: [.4, .3, .1], bodyWide: .35,
  // This near, a guard who is hunting you can make you out in the dark, and you can always make them out. From feelFrom they start to show.
  feel: 1.5, feelFrom: 2,
  stab: 1.3, stabNoise: 3, stabWait: .9, stabLands: .36,        // the gun swings first, and the butt lands this long after you press
  // A guard who is hunting you is stunned by the hit instead: they can't move, shoot, see, hear or talk. It can't be done to
  // them again until stunAgain seconds after the hit, and no hit with the gun's butt kills them until they've given up looking.
  stun: 4, stunAgain: 7, stunBack: .5,
  flash: 0.14,
  breathEvery: 2.2, backupWait: 1.6, backupRoom: 3, crowd: 5, lights: 3,           // each shot after the first brings a guard through the exit door, up to a crowd of them, and so many flashlights
};
export const TOP = 6, UP = 3.6;             // the outer walls, and the control room's floor
// What guards say: how it sounds, then the words, which take turns. Every change of mind comes with a line,
// and a line is a sound like any other.
export const LINES = {
  huh: ['huh', 'Huh?', 'What was that?', 'Who’s there?'], shout: ['shout', 'There!', 'Over there!'], where: ['where', 'Where’d you go?'],
  calm: ['calm', 'Must be nothing.', 'Just the pipes.'], lost: ['calm', 'Lost them.', 'They’re gone.'],
  quiet: ['talk', 'All quiet here.', 'Nothing back here.'], post: ['talk', 'Back to it.'], scared: ['talk', 'I don’t like this.', 'Stay calm.', 'Someone’s in here.'],
  body: ['found', 'Man down!', 'Oh no.'], stepped: ['found', 'What the hell?'], there: ['talk', 'Hey, you there?'], again: ['talk', 'Where were we?'],
  chat: ['talk', 'Power’s out again.', 'Third time this month.', 'They call the electrician?', 'He quit.', 'Figures.'],
};
const SOLID = { '#': 2.2, T: 1.9, o: 1.15, b: 1.15, K: 1 };
const TAU = Math.PI * 2;
export const turnTo = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// yaw 0 looks toward -z, like a three.js camera
export const dirOf = yaw => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
export const yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));

export function makeLevel(map = MAP) {
  const w = map[0].length, d = map.length, solid = new Float32Array(w * d), floor = new Float32Array(w * d);
  let start = null, stand = null, door = null;
  const stairs = map.flatMap((r, z) => r.includes('/') ? [z] : []), z0 = stairs[0], z1 = stairs.at(-1) + 1;
  map.forEach((row, z) => [...row].forEach((c, x) => {
    const i = z * w + x; solid[i] = SOLID[c] || 0;
    if (c === 'C' || (map[z].includes('C') && 'SX'.includes(c))) floor[i] = UP;
    if (c === '/') floor[i] = UP * (z1 - z - .5) / (z1 - z0);
    if (c === 'S') start = { x: x + .5, z: z + .5 };
    if (c === 'X') door ??= { x: x + .6, z: z + 1 };
    if (c === 'K') stand = { x: x + .5, z: z + .5 };
  }));
  const inside = (x, z) => x >= 0 && z >= 0 && x < w && z < d;
  const char = (x, z) => map[z]?.[x];
  return {
    map, w, d, start, stand, door, char, stairs: stairs.length ? { z0, z1 } : null,
    at: (x, z) => inside(x, z) ? solid[z * w + x] || floor[z * w + x] : TOP,         // top of whatever fills a square
    solid: (x, z) => inside(x, z) ? solid[z * w + x] : TOP,
    cellFloor: (x, z) => inside(x, z) ? floor[z * w + x] : TOP,
    floorAt: (x, z) => char(Math.floor(x), Math.floor(z)) === '/' ? UP * Math.min(1, Math.max(0, (z1 - z) / (z1 - z0))) : inside(Math.floor(x), Math.floor(z)) ? floor[Math.floor(z) * w + Math.floor(x)] : 0,
    isExit: (x, z) => char(x, z) === 'X',
  };
}

// Walk the squares a line crosses. visit(cx, cz, t0, t1) returns true to stop. Gives t where it stopped, or 1.
function walk(x0, z0, x1, z1, visit) {
  const dx = x1 - x0, dz = z1 - z0; let cx = Math.floor(x0), cz = Math.floor(z0);
  const sx = Math.sign(dx), sz = Math.sign(dz), ix = dx ? Math.abs(1 / dx) : Infinity, iz = dz ? Math.abs(1 / dz) : Infinity;
  let tx = dx ? (sx > 0 ? cx + 1 - x0 : x0 - cx) * ix : Infinity, tz = dz ? (sz > 0 ? cz + 1 - z0 : z0 - cz) * iz : Infinity, t = 0;
  for (let i = 0; i < 400; i++) {
    const next = Math.min(tx, tz, 1);
    if (visit(cx, cz, t, next)) return t;
    if (next >= 1) return 1;
    t = next;
    if (tx < tz) { tx += ix; cx += sx; } else { tz += iz; cz += sz; }
  }
  return 1;
}
// How far along a straight 3D line you get before hitting something, 0 to 1.
export function reach(level, a, b) {
  const dy = b.y - a.y;
  return walk(a.x, a.z, b.x, b.z, (x, z, t0, t1) => {
    const y0 = a.y + dy * t0, y1 = a.y + dy * t1;
    return Math.min(y0, y1) < level.at(x, z) - 1e-6 && level.at(x, z) > 0;
  });
}
export const clear = (level, a, b) => reach(level, a, b) >= 1;
// Sound goes over waist-high crates and stops at walls and tall ones.
export const EAR = 1.5;
const up = (level, o, y) => ({ x: o.x, y: level.floorAt(o.x, o.z) + y, z: o.z });
// A sound made on top of something starts above it.
export const earOf = (level, o) => Math.max(level.floorAt(o.x, o.z) + EAR, level.solid(Math.floor(o.x), Math.floor(o.z)) + .1);
const ear = (level, o) => ({ x: o.x, y: earOf(level, o), z: o.z });
export const soundReaches = (level, a, b) => clear(level, ear(level, a), ear(level, b));
// Distance to the first wall in n directions around a point. The view uses it to shade sound and light.
export function around(level, x, z, y, max, out, offset = 0, n = 256, stride = 1) {
  for (let i = 0; i < n; i++) {
    const a = (i + .5) / n * TAU - Math.PI;
    out[offset + i * stride] = max * reach(level, { x, y, z }, { x: x + Math.cos(a) * max, y, z: z + Math.sin(a) * max });
  }
}

const open = (level, x, z, from) => !level.solid(x, z) && Math.abs(level.cellFloor(x, z) - from) < .75;
export function path(level, from, to) {
  const { w, d } = level, sx = Math.floor(from.x), sz = Math.floor(from.z);
  let tx = Math.floor(to.x), tz = Math.floor(to.z);
  const prev = new Int32Array(w * d).fill(-1), start = sz * w + sx, q = [start]; prev[start] = start;
  let best = start, bestD = Infinity;
  for (let i = 0; i < q.length; i++) {
    const c = q[i], x = c % w, z = (c / w) | 0, dd = Math.hypot(x - tx, z - tz);
    if (dd < bestD) { bestD = dd; best = c; if (!dd) break; }
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + ax, nz = z + az, n = nz * w + nx, h = level.cellFloor(x, z);
      if (!open(level, nx, nz, h) || prev[n] >= 0 || (ax && az && !(open(level, nx, z, h) && open(level, x, nz, h)))) continue;
      prev[n] = c; q.push(n);
    }
  }
  const out = []; for (let c = best; c !== start; c = prev[c]) out.unshift({ x: c % w + .5, z: ((c / w) | 0) + .5 });
  if (!bestD && out.length) out[out.length - 1] = { x: to.x, z: to.z };
  return out;
}

function slide(level, p, dx, dz, r, others = []) {
  let hit = (x, z) => { const here = level.floorAt(x, z); for (let cz = Math.floor(z - r); cz <= Math.floor(z + r); cz++) for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++) {
    const nx = Math.max(cx, Math.min(x, cx + 1)), nz = Math.max(cz, Math.min(z, cz + 1));
    // a stair square's height depends on where along it you'd touch it
    const high = level.char(cx, cz) === '/' ? level.floorAt(cx + .5, Math.min(cz + .999, nz)) : level.cellFloor(cx, cz);
    if (!level.solid(cx, cz) && Math.abs(high - here) < .5) continue;
    if ((nx - x) ** 2 + (nz - z) ** 2 < r * r - 1e-9) return true; } return false; };
  // you can't walk through a guard, only away from one
  const wall = hit, near = (x, z) => others.some(q => Math.hypot(q.x - x, q.z - z) < .55 && Math.hypot(q.x - x, q.z - z) < Math.hypot(q.x - p.x, q.z - p.z)); hit = (x, z) => wall(x, z) || near(x, z);
  const x0 = p.x, z0 = p.z;
  if (!hit(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; }
  else { if (!hit(p.x + dx, p.z)) p.x += dx; if (!hit(p.x, p.z + dz)) p.z += dz; }
  return Math.hypot(p.x - x0, p.z - z0);
}


export function newGame({ level = makeLevel(), guards = GUARDS, start = level.start } = {}) {
  const g = {
    level, t: 0, dark: false, over: null, trail: [], events: [], figures: [], flash: null, taps: 0, shots: 0, backup: [], pulses: [], coins: [], chat: { on: false, broken: false, n: 0 }, hasCase: false,
    player: { x: start.x, z: start.z, yaw: Math.PI, pitch: -.38, creep: false, eye: 1.62, y: level.floorAt(start.x, start.z), shotIn: 0, health: R.health, hurtAt: -99, coins: R.coins, throwIn: 0, walked: 0, steps: 0, tapIn: 0, stabIn: 0, swing: null, inLight: false },
    guards: guards.map(newGuard),
  };
  for (const q of g.guards) q.from = q.yaw = q.home ?? (q.route[1] ? yawTo(q, { x: q.route[1][0], z: q.route[1][1] }) : 0);
  return g;
}
const newGuard = (s, id) => ({
      id, name: s.name, light: s.light, route: s.route, stop: 0, x: s.route[0][0], z: s.route[0][1], yaw: 0, home: s.yaw, down: false, walked: 0, steps: 0, gait: 0, shapeTill: -99, stunnedAt: -99, struckAt: -99, blow: 0, braced: false, shape: false,
      mode: 'patrol', wait: Math.max(.01, Math.min(1, s.route[0][2])), notice: 0, look: 0, sweep: 0, seen: false, aim: 0, fired: 0, near: 0, scared: false, known: [], spied: {}, said: {}, lineAt: -99, talkTill: -99, absent: 0, back: 0,
});

// The power goes out, and nothing you saw stays: from here on there's only light and sound.
export function lightsOut(g) {
  if (g.dark) return;
  g.dark = true; g.t = 0;
  g.figures = [];
  g.events.push({ type: 'lightsOut' });
}
// What a guard is up to, as the mark over them shows it.
export const stateOf = (g, q) => q.down ? '' : stunned(g, q) ? 'stunned' : { chase: 'hunting', search: 'searching', check: 'suspicious' }[q.mode] ?? (g.t < q.gaveUp ? 'calm' : q.notice > 0 ? 'noticing' : '');
const figure = (g, q, loud = 1, last = lasts(loud)) => ({ id: q.id, state: stateOf(g, q), notice: q.notice, scared: q.scared, talk: g.t < q.talkTill ? 1 : 0, stun: stunned(g, q), struck: g.t - q.struckAt, blow: q.blow, loud, last, x: q.x, z: q.z, yaw: q.yaw, walked: q.walked, steps: q.steps, gait: q.gait, aim: q.aim, fired: q.fired, down: q.down, light: q.light, t: g.t });

// The light comes from the front of the flashlight in the guard's right hand, or closer in if a wall is in the way.
export const lampOf = (g, q) => {
  const f = dirOf(q.yaw), y = g.level.floorAt(q.x, q.z);
  if (q.down) return { x: q.x + f.x * .5, y: y + .15, z: q.z + f.z * .5, room: 1 };
  const from = { x: q.x, y: y + 1.15, z: q.z }, to = { x: q.x + f.x * .82 - f.z * .4, y: y + 1.15, z: q.z + f.z * .82 + f.x * .4 }, t = reach(g.level, from, to), room = t < 1 ? t * .85 : 1;
  return { x: from.x + (to.x - from.x) * room, y: from.y, z: from.z + (to.z - from.z) * room, room };
};
const inBeam = (g, q, p) => {
  if (!q.light || q.gone || q.down) return false;
  const l = lampOf(g, q), d = dist(l, p);
  return d < R.beamRange && Math.hypot(turnTo(q.yaw, yawTo(l, p)), Math.atan2(p.y - l.y, d)) < R.beamHalf && clear(g.level, l, p);
};
// The control room's glass hides you while you're up there.
const behindGlass = g => g.player.y > UP - .1;
const body = p => [{ x: p.x, y: p.y + p.eye - .05, z: p.z }, { x: p.x, y: p.y + p.eye * .6, z: p.z }];
const flashed = (g, p) => g.flash && dist(g.flash, p) < 14 && clear(g.level, g.flash, p);
export const lit = (g, points) => !g.dark || points.some(p => flashed(g, p) || g.guards.some(q => inBeam(g, q, p)));

// sounds you cause somewhere else
const AWAY = ['thud', 'impact', 'coin'];
// How loud a sound is where you stand, 0 to 1. Quiet ones draw small, dim and blurry pictures that don't last.
export function loudness(g, kind, src, by = null) {
  if (by == null && !AWAY.includes(kind)) return { creep: .3, flick: .3, step: .6 }[kind] ?? 1;
  if (kind === 'shot') return 1;
  const p = g.player; return Math.max(0, 1 - dist(p, src) / R.ears[kind]) * (soundReaches(g.level, src, p) ? 1 : .5);
}
// How clear a pulse still is this far from where it started, 1 to 0. The pulse and whatever it draws both go by this.
export const clarity = (d, r) => Math.max(0, 1 - (d / r) ** 2);
// How long a picture stays, in seconds. d is how far off the thing is from the sound, and r how far the sound reaches.
// The pulse shows near things first, so they go dark first too, and the dark spreads outward after it.
export const lasts = (loud, d = 1, r = 1) => (.6 + 5.4 * loud * loud) * (.3 + .7 * Math.min(1, d / r));
// how clear a picture still is
const now = (g, f) => f.loud * Math.max(0, 1 - (g.t - f.t) / f.last);
// Every sound sends out a pulse. It draws what it reaches for you, and guards it reaches come to look.
function sound(g, kind, x, z, r, by = null, more = {}) {
  const p = g.player, src = { x, z }, loud = loudness(g, kind, src, by) * (more.soft ?? 1);
  if (by == null || !['step', 'breath'].includes(kind) || dist(p, src) < R.ears[kind]) {
    const far = by == null ? r : r * (.3 + .7 * loud), pulse = { x, z, r: far, t: g.t, loud, by, kind, hit: [], heard: [].concat(more.deaf ?? []) };
    const maker = g.guards.find(q => q.id === by);
    if (maker) {
      // one picture for each guard, at the newest place you heard them. A faint sound doesn't undo a clear picture all at once.
      const old = g.figures.find(f => f.id === by && !f.down), clear = old ? .8 * now(g, old) : 0, k = Math.max(loud, clear);
      g.figures = g.figures.filter(f => f.id !== by); g.figures.push({ ...figure(g, maker, k), last: Math.max(kind === 'step' ? R.stepShows : 0, lasts(k)), step: kind === 'step' }); pulse.hit.push(by);
    }
    g.pulses.push(pulse);
    g.events.push({ type: 'sound', kind, x, z, r: far, by, loud, ...more });
  }
}
// Pulses spread out from where a sound was made. They redraw what they reach, and wipe older pictures there.
function spread(g) {
  for (const s of [...g.pulses]) if (s.by == null) for (const q of g.guards) if (!s.heard.includes(q.id) && dist(q, s) <= Math.min((g.t - s.t) * R.pulse, s.r)) { s.heard.push(q.id); if (s.t >= (q.news ?? 0)) hears(g, q, s, s.kind, s.t); }
  g.pulses = g.pulses.filter(s => {
    const front = (g.t - s.t) * R.pulse, passed = o => dist(o, s) <= Math.min(front, s.r) && soundReaches(g.level, s, o);
    // a faint pulse never wipes a picture that's clearer than what it would draw
    const here = o => s.loud * clarity(dist(o, s), s.r);
    g.figures = g.figures.filter(f => f.t >= s.t || !passed(f) || now(g, f) > here(f));
    for (const q of g.guards) if (!s.hit.includes(q.id) && passed(q)) {
      s.hit.push(q.id); if (q.gone) continue;
      const loud = s.loud * clarity(dist(q, s), s.r), old = g.figures.filter(f => f.id === q.id); if (old.some(f => dist(f, q) < .5 && (now(g, f) > loud || f.step && g.t - f.t < f.last * .7))) continue;
      g.figures = g.figures.filter(f => !old.includes(f)); g.figures.push(figure(g, q, loud, lasts(s.loud, dist(q, s), s.r)));
    }
    return front < s.r;
  });
}
// news is when the latest thing they heard was made, so an older noise that arrives late doesn't win
function hears(g, q, src, kind, made = g.t) {
  if (q.down || stunned(g, q)) return; q.news = made;
  if (q.mode === 'chase') { q.target = { x: src.x, z: src.z }; return; }
  const news = q.mode !== 'check';
  Object.assign(q, { mode: 'check', target: { x: src.x, z: src.z }, look: 0, body: null });
  // someone called over answers after the shout, not on top of it
  if (news) { q.pause = R.huhTime; if (kind === 'called') q.answer = g.t + .6; else speak(g, q, 'huh'); }
}
function speak(g, q, line, n = q.said[line] ?? 0) {
  const [kind, ...words] = LINES[line], text = words[n % words.length]; q.said[line] = n + 1; q.answer = null; q.lineAt = g.t; q.talkTill = g.t + Math.min(1.5, .4 + text.length * .06);
  sound(g, kind, q.x, q.z, kind === 'shout' || kind === 'found' ? R.loudVoice : R.guardVoice, q.id, { text, state: stateOf(g, q), scared: q.scared });
}
// Something said out of habit, never right after another line.
const mutter = (g, q, line) => { if (g.t - q.lineAt >= R.lineGap) speak(g, q, line); };
function shout(g, q) {
  const target = { x: g.player.x, z: g.player.z };
  Object.assign(q, { mode: 'chase', target, look: 0, pause: 0, body: null });
  speak(g, q, 'shout');
  for (const o of g.guards) if (o !== q && !o.down && o.mode !== 'chase' && dist(o, q) <= R.shoutCalls) hears(g, o, target, 'called');
}
// They lost you: look around here, then behind the nearest things you could be hiding behind.
function search(g, q, line = 'where') {
  Object.assign(q, { mode: 'search', look: 0, searched: 0, from: q.yaw, body: null, spots: hidingPlaces(g.level, q) }); if (line) speak(g, q, line);
}
function giveUp(g, q) {
  const line = q.mode === 'search' ? 'lost' : 'calm';
  // back to the stop they were on their way to, in the same order as before
  Object.assign(q, { mode: 'patrol', braced: false, wait: 0, look: 0, path: null, gaveUp: g.t + R.gaveUp }); speak(g, q, line);
}
export function hidingPlaces(level, from) {
  const all = [], x0 = Math.floor(from.x), z0 = Math.floor(from.z), n = R.searchRange;
  for (let z = z0 - n; z <= z0 + n; z++) for (let x = x0 - n; x <= x0 + n; x++) {
    const o = { x: x + .5, z: z + .5 }, d = dist(o, from);
    if (d > n || !open(level, x, z, level.floorAt(from.x, from.z)) || ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => 'oTb'.includes(level.char(x + a, z + b) ?? ' '))) continue;
    if (!clear(level, up(level, from, 1.6), up(level, o, .8))) all.push({ ...o, d });
  }
  const out = []; for (const o of all.sort((a, b) => a.d - b.d)) { if (out.length === R.searchSpots) break; if (out.some(p => dist(p, o) < 2.5)) continue; const end = path(level, from, o).at(-1); if (end && dist(end, o) < .1) out.push({ x: o.x, z: o.z }); }
  return out;
}

// Close enough to make each other out without light, with nothing in between.
const touching = (g, q, r) => { const p = g.player; return dist(q, p) < r && Math.abs(g.level.floorAt(q.x, q.z) - p.y) < 1 && clear(g.level, up(g.level, q, 1.4), { x: p.x, y: p.y + p.eye * .8, z: p.z }); };
export function sees(g, q) {
  const p = g.player, d = dist(q, p);
  // the glass hides you from the floor below, not from a guard who came up the stairs
  if (!g.dark || behindGlass(g) && g.level.floorAt(q.x, q.z) < UP - 1) return false;
  if (q.mode === 'chase' && touching(g, q, R.feel)) return true;
  if (d > R.sight || Math.abs(turnTo(q.yaw, yawTo(q, p))) > R.sightHalf) return false;
  const eye = up(g.level, q, 1.6), pts = body(p).filter(b => clear(g.level, eye, b));
  return pts.length > 0 && lit(g, pts);
}

function go(g, q, to, speed, dt) {
  if (!q.path || q.pathTo?.x !== to.x || q.pathTo?.z !== to.z) { q.path = path(g.level, q, to); q.pathTo = { ...to }; }
  while (q.path.length && dist(q, q.path[0]) < .08) q.path.shift();
  // skip ahead to the furthest point there's a straight, open way to
  while (q.path.length > 1 && straight(g.level, q, q.path[1])) q.path.shift();
  if (!q.path.length) return true;
  const n = q.path[0], yaw = yawTo(q, n);
  face(q, yaw, dt, speed > 1.6 ? 6 : R.guardTurn);
  if (Math.abs(turnTo(q.yaw, yaw)) > .7) return false;
  const m = Math.min(speed * dt, dist(q, n)), k = m / dist(q, n), before = Math.floor(q.steps);
  q.x += (n.x - q.x) * k; q.z += (n.z - q.z) * k; q.walked += m; q.steps += dt * R.steps;
  if (Math.floor(q.steps) > before) sound(g, 'step', q.x, q.z, R.guardStep, q.id);
  return false;
}
function straight(level, a, b) {
  if (level.floorAt(a.x, a.z) || level.floorAt(b.x, b.z)) return false;
  const l = dist(a, b) || 1, nx = -(b.z - a.z) / l * .35, nz = (b.x - a.x) / l * .35;
  return [-1, 1].every(s => clear(level, { x: a.x + nx * s, y: .2, z: a.z + nz * s }, { x: b.x + nx * s, y: .2, z: b.z + nz * s }));
}
function face(q, yaw, dt, rate = R.guardTurn) { const o = turnTo(q.yaw, yaw), s = rate * dt; q.yaw += Math.max(-s, Math.min(s, o)); }

// The gun is in both hands, or in the left one if the right holds a flashlight. It points at where you were a moment ago, and so does its laser.
export const gunOf = (g, q) => { const f = dirOf(q.yaw), y = g.level.floorAt(q.x, q.z) + 1.4, side = q.light ? .24 : 0, from = { x: q.x, y, z: q.z }, to = { x: q.x + f.x * .8 + f.z * side, y, z: q.z + f.z * .8 - f.x * side }, t = reach(g.level, from, to) * (dist(q, g.player) < 1.2 ? .5 : 1); return { x: from.x + (to.x - from.x) * t, y, z: from.z + (to.z - from.z) * t }; };
export function laserOf(g, q) {
  const lag = R.lags[Math.min(q.fired, R.lags.length - 1)], want = g.t - lag; let at = g.player, k = g.trail.length - 1; while (k > 0 && g.trail[k].t > want) k--; at = g.trail[k] ?? { ...at, h: at.y + at.eye * .8 };
  const from = gunOf(g, q), l = Math.hypot(at.x - from.x, at.h - from.y, at.z - from.z) || 1, v = { x: (at.x - from.x) / l, y: (at.h - from.y) / l, z: (at.z - from.z) / l };
  let far = 40; if (v.y < 0) far = Math.min(far, -from.y / v.y); if (v.y > 0) far = Math.min(far, (TOP - from.y) / v.y);
  far *= reach(g.level, from, { x: from.x + v.x * far, y: from.y + v.y * far, z: from.z + v.z * far });
  // does it cross you as you stand now?
  const p = g.player, flat = v.x * v.x + v.z * v.z || 1e-6, along = Math.max(0, ((p.x - from.x) * v.x + (p.z - from.z) * v.z) / flat), y = from.y + v.y * along, on = along < far && Math.hypot(from.x + v.x * along - p.x, from.z + v.z * along - p.z) < R.bodyWide && y > p.y && y < p.y + p.eye + .15;
  if (on) far = Math.max(.05, along - .3);
  return { from, to: { x: from.x + v.x * far, y: from.y + v.y * far, z: from.z + v.z * far }, on, k: Math.min(1, q.aim / aimFor(q)) };
}
export const aimFor = q => q.fired ? R.refire : q.scared ? R.scaredAim : R.aimTime;
function takeAim(g, q, s, dt) {
  const p = g.player;
  if (q.mode !== 'chase' || !s) { q.aim = Math.max(0, q.aim - dt); if (!q.aim) q.fired = 0; return; }
  if (!q.aim) sound(g, 'cock', q.x, q.z, 2, q.id);
  q.aim += dt; face(q, yawTo(q, p), dt, 6);
  if (q.aim < aimFor(q)) return;
  const { from, to, on } = laserOf(g, q); q.fired++; q.aim = 1e-3;
  g.flash = { left: R.flash, x: from.x, y: from.y, z: from.z };
  g.events.push({ type: 'gunfire', id: q.id, x: from.x, y: from.y, z: from.z, tx: to.x, ty: to.y, tz: to.z, on });
  sound(g, 'shot', q.x, q.z, R.shotNoise, q.id);
  for (const o of g.guards) if (o !== q && !o.down && o.mode !== 'chase') hears(g, o, p, 'called');
  if (!on) { sound(g, 'impact', to.x, to.z, R.impactNoise, null, { deaf: g.guards.map(o => o.id) }); return; }
  p.health = Math.max(0, p.health - R.hit); p.hurtAt = g.t; p.healing = false; g.events.push({ type: 'hurt', id: q.id, x: q.x, z: q.z });
  if (!p.health) g.over = { won: false, by: q.id };
}
function heal(g, dt) {
  const p = g.player; if (p.health >= R.health || g.t - p.hurtAt < R.healWait) return;
  if (!p.healing) { p.healing = true; g.events.push({ type: 'healing' }); }
  if ((p.health += R.heal * dt) >= R.health) { p.health = R.health; p.healing = false; g.events.push({ type: 'healed' }); }
}
// Who you could hit with the gun's butt right now: close and in front of you, whichever way they face.
export function stabbable(g) {
  const p = g.player; if (!g.dark || g.over) return null;
  return g.guards.filter(q => !q.down && touching(g, q, R.stab) && Math.abs(turnTo(p.yaw, yawTo(p, q))) < .8).sort((a, b) => dist(a, p) - dist(b, p))[0] ?? null;
}
function drop(g, q) { Object.assign(q, { down: true, downAt: g.t, notice: 0, aim: 0, fired: 0 }); }
function stab(g) {
  const p = g.player; if (p.stabIn > 0) return; p.stabIn = R.stabWait;
  // whoever is in front of you now gets what the sign says, whatever they do while the gun swings
  const q = stabbable(g); p.swing = { lands: g.t + R.stabLands, q, stuns: q && braced(q) }; g.events.push({ type: 'swing' });
}
function strike(g) {
  const p = g.player, s = p.swing; if (!s || g.t < s.lands) return; p.swing = null;
  const near = s.q && !s.q.down && touching(g, s.q, R.stab + .5) && Math.abs(turnTo(p.yaw, yawTo(p, s.q))) < 1.2, q = near ? s.q : stabbable(g); if (!q) return;
  if (near ? s.stuns : braced(q)) {
    const again = !stunnable(g, q);
    if (!again) { Object.assign(q, { struckAt: g.t, blow: p.yaw, mode: 'chase', braced: true, body: null, aim: 0, fired: 0, stunnedAt: g.t, answer: null, look: 0, pause: 0, target: { x: p.x, z: p.z } }); hush(g, q); const l = dist(p, q) || 1; q.push = [(q.x - p.x) / l, (q.z - p.z) / l]; }
    g.events.push({ type: 'stun', id: q.id, again, still: again && stunned(g, q) > 0 }); sound(g, 'stab', p.x, p.z, R.stabNoise, null, { stun: true }); return;
  }
  drop(g, q); q.struckAt = g.t; q.blow = p.yaw; g.stabs = (g.stabs ?? 0) + 1; g.events.push({ type: 'stab', id: q.id }); sound(g, 'stab', g.player.x, g.player.z, R.stabNoise); }

// 1 as the hit lands, down to 0 when they come to.
export const stunned = (g, q) => q.down ? 0 : Math.max(0, 1 - (g.t - q.stunnedAt) / R.stun);
// Hit these and they're stunned. Anyone else is killed.
export const braced = q => q.mode === 'chase' || q.braced;
export const stunnable = (g, q) => g.t - q.stunnedAt >= R.stunAgain;

function guard(g, q, dt) {
  // knocked back: fast at first, stopped a fifth of a second later
  const u = (g.t - q.stunnedAt) / .2; if (!q.down && u < 1) { const go = R.stunBack * ((1 - Math.max(0, u - dt / .2)) ** 2 - (1 - u) ** 2); slide(g.level, q, q.push[0] * go, q.push[1] * go, .3); }
  if (q.down || stunned(g, q) > 0) return;
  const p = g.player;
  // walk into each other and they know exactly where you are
  if (touching(g, q, R.touch)) { q.notice = 1; if (q.mode !== 'chase') shout(g, q); }
  const s = sees(g, q);
  q.notice = Math.max(0, Math.min(1, q.notice + (s ? dt / (R.noticeTime * Math.max(R.closeUp, Math.min(1, dist(q, p) / R.noticeFrom))) * (q.scared ? R.scaredNotice : 1) : -dt / R.noticeTime)));
  if (s && q.mode === 'chase') q.target = { x: p.x, z: p.z };
  if (s && q.notice >= 1 && q.mode !== 'chase') shout(g, q);
  takeAim(g, q, s, dt); if (g.over) return;
  // a glimpse brings only this guard over to look, and only once until it wears off
  if (q.notice < R.suspicious / 2) q.glimpsed = false;
  else if (s && q.notice >= R.suspicious && !q.glimpsed) { q.glimpsed = true; if (q.mode !== 'chase') hears(g, q, p, 'glimpse'); }
  if (q.answer && g.t >= q.answer) { if (q.mode === 'check') speak(g, q, 'huh'); q.answer = null; }

  if (q.mode !== 'chase' && findBodies(g, q, dt)) return;

  if (q.mode === 'search') {
    if (q.pause > 0) { q.pause -= dt; return; }
    if ((q.searched += dt) > R.searchTime) return giveUp(g, q);
    if (q.look >= R.searchLook && q.spots.length) { if (!go(g, q, q.spots[0], R.guardCheck, dt)) return; q.spots.shift(); q.look = 0; q.from = q.yaw; }
    q.look += dt; q.yaw = q.from + Math.sin(q.look / R.searchLook * TAU) * 1.5; return;
  }

  if (q.mode === 'chase' || q.mode === 'check') {
    if (q.pause > 0) { q.pause -= dt; face(q, yawTo(q, q.target), dt, 6); return; }
    if (!q.look) {
      if (q.mode === 'chase' && s && dist(q, p) < R.feel) { face(q, yawTo(q, p), dt, 6); return; }
      if (!go(g, q, q.target, q.mode === 'chase' ? R.guardChase : R.guardCheck, dt)) return;
      if (q.mode === 'chase' && s) return;
      if (q.mode === 'chase') return search(g, q);
      if (q.body != null) { const b = q.body; if (!q.known.includes(b)) { q.known.push(b); q.scared = true; return search(g, q, 'body'); } return search(g, q, null); }
      q.from = q.yaw;
    }
    q.look += dt; q.yaw = q.from + Math.sin(q.look / R.lookAround * TAU) * 1.9;
    if (q.look > R.lookAround) giveUp(g, q);
    return;
  }
  const [x, z, w, mate] = q.route[q.stop];
  if (q.wait > 0) {
    if (q.back > 0) { q.back -= dt; face(q, q.from + Math.PI, dt, 5); return; }
    if (mate) return visit(g, q, dt, g.guards.find(o => o.name === mate));
    if (q.home != null) return keepPost(g, q, dt);
    q.sweep += dt; face(q, q.from + Math.sin(q.sweep * 1.6) * .4, dt, 5);
    if ((q.wait -= dt) <= 0) nextStop(q);
  } else if (go(g, q, { x, z }, R.guardWalk, dt)) {
    Object.assign(q, { wait: Math.max(w, .01), sweep: 0, from: q.home ?? q.yaw, absent: 0, next: .4, back: q.scared ? R.lookBack : 0 });
    if (q.scared) mutter(g, q, 'scared'); else if (q.home != null) mutter(g, q, 'post'); else if (!q.stop) mutter(g, q, 'quiet');
  }
}
const nextStop = q => { q.stop = (q.stop + 1) % q.route.length; q.wait = 0; };

// Two guards talk while both are there and calm, one line at a time.
const busy = o => !o.down && o.mode !== 'patrol', there = o => !o.down && o.mode === 'patrol' && o.wait > 0;
function visit(g, q, dt, o) {
  const c = g.chat, [px, pz] = o.route[0]; face(q, yawTo(q, { x: px, z: pz }), dt);
  if (there(o) && !o.notice && !q.notice) {
    if (!c.on) { Object.assign(c, { on: true, pair: [q, o] }); q.next = .4; } q.absent = o.absent = 0; q.missed = o.missed = false;
    if ((q.next -= dt) <= 0 && q.wait > 1.5) { q.next = R.chatEvery; const who = !c.broken && c.n % 2 ? o : q; if (c.broken) { c.broken = false; speak(g, q, 'again'); } else speak(g, who, 'chat', c.n++); c.last = who; c.at = g.t; }
    if ((q.wait -= dt) <= 0) { Object.assign(c, { on: false, broken: false, n: 0 }); nextStop(q); }
  } else if (there(o) || busy(o)) return;
  else if (q.missed) { if ((q.wait = Math.min(q.wait, 1) - dt) <= 0) nextStop(q); }
  else if ((q.absent += dt) > R.chatLate) callOut(g, q, { x: px, z: pz });
}
function keepPost(g, q, dt) {
  // a scared one keeps checking behind them
  if (q.scared) { q.sweep += dt; if (q.sweep > R.lookBackEvery) { q.sweep = 0; q.back = R.lookBack; q.from = q.home; mutter(g, q, 'scared'); } }
  face(q, q.home, dt);
  const v = g.guards.find(o => o.route.some(r => r[3] === q.name)), c = g.chat; if (!v || c.on || q.missed || busy(v)) return;
  // someone alive and on the way back gets twice as long. They look at the stop before this one, so the post is left open
  if ((q.absent += v.down ? dt : dt / 2) > (c.broken ? R.chatLate : R.visitLate)) { const i = v.route.findIndex(r => r[3] === q.name), [x, z] = v.route.at(i - 1); callOut(g, q, { x, z }); }
}
function callOut(g, q, at) { Object.assign(q, { missed: true, absent: 0, mode: 'check', target: at, look: 0, pause: 1.4, body: null }); speak(g, q, 'there'); }
function hush(g, q) { if (g.t < q.talkTill) { q.talkTill = -99; g.events.push({ type: 'cutoff', id: q.id }); } }
// If either is disturbed, the line stops where it is.
function watchChat(g) {
  const c = g.chat; if (!c.on || c.pair.every(q => there(q) && !q.notice)) return;
  Object.assign(c, { on: false, broken: true }); c.pair.forEach(q => { q.absent = 0; });
  if (c.last?.lineAt === c.at) hush(g, c.last);
}

// Bodies: seen by flashlight, or stepped on in the dark. Each guard finds each body once, and is scared from then on.
function findBodies(g, q, dt) {
  for (const b of g.guards) if (b.down && !b.gone && !q.known.includes(b.id) && Math.abs(g.level.floorAt(b.x, b.z) - g.level.floorAt(q.x, q.z)) < 1) {
    const d = dist(q, b), on = up(g.level, b, .35), seen = d < R.bodySeen && Math.abs(turnTo(q.yaw, yawTo(q, b))) < R.sightHalf && g.guards.some(o => inBeam(g, o, on)) && clear(g.level, up(g.level, q, 1.6), on);
    q.spied[b.id] = seen ? (q.spied[b.id] ?? 0) + dt : 0;
    if (d >= R.bodyStep && q.spied[b.id] < R.bodyLook) continue;
    q.known.push(b.id); q.scared = true; g.events.push({ type: 'found', id: q.id, body: b.id });
    if (d < R.bodyStep) { search(g, q, 'stepped'); q.pause = .9; }
    else { const k = Math.max(0, d - .9) / d; Object.assign(q, { mode: 'check', target: { x: q.x + (b.x - q.x) * k, z: q.z + (b.z - q.z) * k }, look: 0, pause: .8, body: b.id }); speak(g, q, 'body'); }
    for (const o of g.guards) if (o !== q && !o.down && o.mode !== 'chase' && dist(o, q) <= R.loudVoice) { hears(g, o, b, 'called'); o.body = b.id; }
    return true;
  }
  return false;
}

// A guard standing still can only be heard breathing, from very near: at once when you come close, and then every so often.
function breathe(g, q, still) {
  const near = dist(q, g.player) < R.ears.breath; q.breath = still ? (near && !q.near ? 0 : (q.breath ?? 0) - still) : R.breathEvery / 2; q.near = near && still > 0;
  if (near && still && q.breath <= 0) { q.breath = R.breathEvery; sound(g, 'breath', q.x, q.z, 1.5, q.id); }
}

// The gun hums louder while it charges, and a guard near enough comes to see what it is, once per charge.
// How far off the hum is heard right now, or 0.
export const humOf = p => p.shotIn > 0 && p.shotIn <= R.shotWait - 1 ? R.humFar[0] + (R.humFar[1] - R.humFar[0]) * (1 - p.shotIn / (R.shotWait - 1)) : 0;
function hum(g) {
  const p = g.player, far = humOf(p); if (!far) return;
  for (const q of g.guards) if (!q.down && !p.heardHum.includes(q.id) && dist(q, p) < far && Math.abs(g.level.floorAt(q.x, q.z) - p.y) < 1 && soundReaches(g.level, p, q)) { p.heardHum.push(q.id); hears(g, q, p, 'hum'); }
}
function shoot(g) {
  const p = g.player;
  if (p.shotIn > 0) { g.events.push({ type: 'empty' }); return; }
  p.shotIn = R.shotWait; p.heardHum = []; if (++g.shots > 1 && g.level.door) g.backup.push({ at: g.t + R.backupWait, x: p.x, z: p.z });
  const c = Math.cos(p.pitch), f = dirOf(p.yaw), v = { x: f.x * c, y: Math.sin(p.pitch), z: f.z * c }, from = { x: p.x, y: p.y + p.eye, z: p.z };
  let far = 60; if (v.y < 0) far = Math.min(far, from.y / -v.y); if (v.y > 0) far = Math.min(far, (TOP - from.y) / v.y);
  far *= reach(g.level, from, { x: from.x + v.x * far, y: from.y + v.y * far, z: from.z + v.z * far });
  let hit = null;
  for (const q of g.guards) if (!q.down) {
    const along = ((q.x - p.x) * v.x + (q.z - p.z) * v.z) / (v.x * v.x + v.z * v.z || 1e-6), y = from.y + v.y * along - g.level.floorAt(q.x, q.z);
    if (along > 0 && along < far && y > 0 && y < 1.95 && Math.hypot(p.x + v.x * along - q.x, p.z + v.z * along - q.z) < .42) { far = along; hit = q; }
  }
  const x = p.x + v.x * far, z = p.z + v.z * far;
  g.flash = { mine: true, left: R.flash, x: p.x, y: from.y, z: p.z };
  if (hit) drop(g, hit);
  g.events.push({ type: 'shot', x: p.x, z: p.z, tx: x, ty: from.y + v.y * far, tz: z, hit: hit?.id ?? null });
  // whoever has a clear look at the flash knows it was you, and shouts
  if (!behindGlass(g)) for (const q of g.guards) if (!q.down && sees(g, q)) q.notice = Math.max(q.notice, .7);
  sound(g, 'shot', p.x, p.z, R.shotNoise);
  if (hit) sound(g, 'thud', hit.x, hit.z, R.thudNoise); else sound(g, 'impact', x - v.x * .1, z - v.z * .1, R.impactNoise);
}

function toss(g) {
  const p = g.player; if (!p.coins) { g.events.push({ type: 'noCoins' }); return; } if (p.throwIn > 0) return;
  p.coins--; p.throwIn = R.coinWait; const f = dirOf(p.yaw), c = Math.cos(p.pitch) * R.coinSpeed;
  g.coins.push({ x: p.x, y: p.y + p.eye - .1, z: p.z, vx: f.x * c, vy: Math.sin(p.pitch) * R.coinSpeed + R.coinLift, vz: f.z * c, hits: 0, still: false });
  g.events.push({ type: 'throw' }); sound(g, 'flick', p.x, p.z, R.flickNoise);
}
const topOf = (level, x, z) => { const cx = Math.floor(x), cz = Math.floor(z); return level.solid(cx, cz) || level.floorAt(x, z) || level.at(cx, cz); };
function fly(g, c, dt) {
  const l = g.level, n = 6, s = dt / n;
  for (let i = 0; i < n && !c.still; i++) {
    c.vy -= 9.8 * s; const x = c.x + c.vx * s, y = c.y + c.vy * s, z = c.z + c.vz * s, blocked = (x, z) => topOf(l, x, z) > y && topOf(l, x, z) > c.y - .3 && Math.floor(x) + ',' + Math.floor(z) !== Math.floor(c.x) + ',' + Math.floor(c.z);
    const k = R.coinBounce, soften = () => { c.vx *= k; c.vy *= k; c.vz *= k; };
    const q = g.guards.find(q => !q.down && c.struck !== q.id && Math.hypot(q.x - x, q.z - z) < .32 && y > l.floorAt(q.x, q.z) && y < l.floorAt(q.x, q.z) + 1.9);
    if (q) {
      // They look for who threw it: a few meters back the way it came. Its fall afterward doesn't change their mind.
      const v = Math.hypot(c.vx, c.vz) || 1, back = { x: x - c.vx / v, y, z: z - c.vz / v }, from = { x: q.x - c.vx / v * R.coinBack, z: q.z - c.vz / v * R.coinBack }, t = reach(l, { x: q.x, y: 1, z: q.z }, { ...from, y: 1 }), m = t < 1 ? Math.max(0, t - .1) : 1;
      c.struck = q.id; c.vx *= -1; c.vz *= -1; soften(); land(g, c, q); hears(g, q, { x: q.x + (from.x - q.x) * m, z: q.z + (from.z - q.z) * m }, 'coin');
    } else if (blocked(x, z)) {
      const bx = blocked(x, c.z), bz = blocked(c.x, z); if (bx || !bz) c.vx *= -1; if (bz || !bx) c.vz *= -1; soften(); land(g, c);
    } else if (y > TOP - .15) { c.vy *= -1; soften(); land(g, c); }
    else {
      Object.assign(c, { x, y, z }); const floor = topOf(l, x, z);
      if (y <= floor + .02) { c.y = floor + .02; c.still = true; land(g, c); }
    }
  }
}
const land = (g, c, q = null) => { const again = c.hits++ > 0; sound(g, 'coin', c.x, c.z, R.coinNoise[again ? 1 : 0], null, { y: c.y, again, soft: again ? .6 : 1, deaf: q?.id ?? c.struck }); };

// They come in where you'll have to leave, but never on top of you.
function backup(g) {
  const next = g.backup[0], d = g.level.door, alive = g.guards.filter(q => !q.down); if (!next || g.t < next.at || dist(g.player, d) < R.backupRoom) return;
  g.backup.shift(); if (alive.length >= R.crowd) return; const q = newGuard({ name: 'backup', light: alive.filter(q => q.light).length < R.lights, route: g.guards.find(o => o.light)?.route ?? [[d.x, d.z, 1]] }, g.guards.length);
  Object.assign(q, { x: d.x, z: d.z, yaw: -Math.PI / 2, mode: 'check', target: { x: next.x, z: next.z } }); g.guards.push(q);
  g.events.push({ type: 'backup', id: q.id }); sound(g, 'door', d.x, d.z, R.guardVoice, q.id);
}

export const canUse = g => {
  const p = g.player, l = g.level;
  if (!g.dark) return 'power';
  if (!g.hasCase && l.stand && dist(p, l.stand) < R.grab) return 'case';
  return null;
};

// keys: forward and side from -1 to 1, creep, and the one-press keys tap, use, throw, stab and shoot
export function step(g, dt, keys = {}) {
  g.events = [];
  if (g.over) return g.events;
  const p = g.player; g.t += dt; p.tapIn -= dt; p.throwIn -= dt; p.stabIn -= dt; if (p.shotIn > 0 && (p.shotIn -= dt) <= 0) { p.shotIn = 0; g.events.push({ type: 'ready' }); }
  if (g.flash && (g.flash.left -= dt) <= 0) g.flash = null;
  p.creep = !!keys.creep; p.eye += ((p.creep ? .95 : 1.62) - p.eye) * Math.min(1, dt * 11);
  let f = keys.forward || 0, s = keys.side || 0; const l = Math.hypot(f, s);
  if (l > 1) { f /= l; s /= l; }
  if (l > .05) {
    const v = (p.creep ? R.creepSpeed : R.walkSpeed) * dt, a = dirOf(p.yaw), before = Math.floor(p.steps);
    const m = slide(g.level, p, (a.x * f - a.z * s) * v, (a.z * f + a.x * s) * v, .3, g.guards.filter(q => !q.down && !q.gone && Math.abs(g.level.floorAt(q.x, q.z) - p.y) < 1)); p.walked += m; if (m > v * .1) p.steps += dt * R.steps;
    p.y = g.level.floorAt(p.x, p.z); p.heavy ||= !p.creep;
    // walking any of the way since your last step makes this one loud
    if (g.dark && Math.floor(p.steps) > before) { sound(g, p.heavy ? 'step' : 'creep', p.x, p.z, p.heavy ? R.stepNoise : R.creepNoise); p.heavy = false; }
  }
  if (!g.dark) { if (p.y < UP - .1 && g.level.stairs) lightsOut(g); if (keys.use) lightsOut(g); return g.events; }
  if (keys.tap && p.tapIn <= 0) { p.tapIn = R.tapWait; g.taps++; sound(g, 'tap', p.x, p.z, R.tapNoise); }
  if (keys.use && canUse(g) === 'case') { g.hasCase = true; g.events.push({ type: 'case' }); sound(g, 'case', p.x, p.z, R.caseNoise); }
  if (keys.shoot) shoot(g);
  if (keys.stab) stab(g); strike(g);
  if (keys.throw) toss(g);
  for (const c of g.coins) if (!c.still) fly(g, c, dt);
  g.trail.push({ x: p.x, z: p.z, h: p.y + p.eye * .8, t: g.t }); if (g.trail.length > 60) g.trail.shift(); heal(g, dt);
  hum(g); backup(g);
  for (const q of g.guards) { const w = q.walked; guard(g, q, dt); if (g.dark && !q.down) breathe(g, q, q.walked > w ? 0 : dt); q.gait = Math.max(0, Math.min(1, q.gait + (q.walked > w ? 5 : -5) * dt)); if (g.over) break; }
  watchChat(g);
  p.inLight = !behindGlass(g) && lit(g, body(p));
  spread(g); look(g);
  if (!g.over && g.hasCase && g.level.isExit(Math.floor(p.x), Math.floor(p.z))) g.over = { won: true };
  if (g.over) g.events.push({ type: 'over', ...g.over });
  return g.events;
}

export const partsOf = (g, q) => (q.down ? [.35] : [1.4, .5]).map(y => up(g.level, q, y));
// The exit sign runs on its own battery, so it's a light too.
export const signOf = level => level.door && { x: .8, y: UP + 1.95, z: level.door.z, r: 4.5 };
const signed = (g, p) => { const s = signOf(g.level); return !!s && Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) < s.r && clear(g.level, s, p); };
// A guard blocks the light behind them, so you see their shape against anything lit: looks past them, left, right and middle.
const SIDES = [-.22, 0, .22], TALL = [.5, 1.1, 1.7];
export function against(g, q) {
  const p = g.player, eye = { x: p.x, y: p.y + p.eye, z: p.z }, yaw = yawTo(p, q), side = { x: Math.cos(yaw), z: -Math.sin(yaw) }, floor = g.level.floorAt(q.x, q.z);
  for (const s of SIDES) for (const h of TALL) {
    const at = { x: q.x + side.x * s, y: floor + h, z: q.z + side.z * s }, dx = at.x - eye.x, dy = at.y - eye.y, dz = at.z - eye.z, l = Math.hypot(dx, dy, dz) || 1; if (!clear(g.level, eye, at)) continue;
    let far = 24 / l; if (dy < 0) far = Math.min(far, (g.level.floorAt(at.x, at.z) - eye.y) / dy); if (dy > 0) far = Math.min(far, (TOP - eye.y) / dy);
    const end = { x: eye.x + dx * far, y: eye.y + dy * far, z: eye.z + dz * far }, t = Math.max(0, far * reach(g.level, eye, end) - .12 / l); if (t < 1) continue;
    const spot = { x: eye.x + dx * t, y: eye.y + dy * t, z: eye.z + dz * t };
    if (signed(g, spot) || flashed(g, spot) || g.guards.some(o => inBeam(g, o, spot))) return true;
  }
  return false;
}
// Light is live. It wipes old pictures it shines on, and whoever steps out of it leaves one behind.
function look(g) {
  const p = g.player, eye = { x: p.x, y: p.y + p.eye, z: p.z };
  const inView = o => Math.abs(turnTo(p.yaw, yawTo(p, o))) < 1 && clear(g.level, eye, up(g.level, o, o.down ? .4 : 1.5));
  const bright = o => lit(g, partsOf(g, o));
  g.figures = g.figures.filter(f => g.t - f.t < f.last && !(inView(f) && bright(f)));
  for (const q of g.guards) {
    q.near = q.gone ? 0 : touching(g, q, R.feelFrom) ? Math.min(1, (R.feelFrom - dist(q, p)) / (R.feelFrom - R.feel)) : 0;
    const view = !q.gone && inView(q), lamp = q.light && !q.down && view, live = view && (bright(q) || q.near > 0);
    // whoever holds a flashlight shows in its glow, and anyone with light on them or behind them has a shape
    if (view && !live && (lamp || partsOf(g, q).some(o => signed(g, o)) || against(g, q))) q.shapeTill = g.t + .15;
    const shape = view && !live && g.t < q.shapeTill; q.lamp = lamp; q.shape = shape;
    if (live) g.figures = g.figures.filter(f => dist(f, q) > .8);
    // what you hear of someone you can half see is drawn on them, not where they were
    else if (shape) { g.figures = g.figures.filter(f => f.id !== q.id || g.t - f.t < 1.5 || dist(f, q) > 3); for (const f of g.figures) if (f.id === q.id && dist(f, q) < 3) Object.assign(f, { x: q.x, z: q.z, yaw: q.yaw, steps: q.steps, gait: q.gait, aim: q.aim, fired: q.fired }); }
    else if (q.seen && !q.down) { const loud = q.wasLive ? 1 : .5; g.figures = g.figures.filter(f => dist(f, q) > .8); g.figures.push(figure(g, q, loud)); }
    if (live || shape) q.wasLive = live; q.seen = live || shape;
  }
}
