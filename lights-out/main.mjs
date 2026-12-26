import { LINES, UP, clear, makeLevel, newGame, step, lightsOut, canUse, braced, stunnable, stabbable, yawTo, turnTo, R } from './rules.mjs';
import { View } from './view.mjs';
import { Marks } from './marks.mjs';
import * as audio from './audio.mjs';

const $ = id => document.getElementById(id), level = makeLevel(), canvas = $('c'), view = new View(canvas, level), marks = new Marks(view, $('marks'), $('arcs'), $('smudges'));
const LOOK = .0022, held = new Set(); let g, mode = 'title', press = {}, last = 0, acc = 0, freeze = false, drag = null;

function begin() { g = newGame({ level }); view.reset(g); audio.humOn(true); press = {}; acc = 0; marks.reset(); beat = lost = 0; $('health').hidden = true; $('gone').style.width = '100%'; for (const id of ['note', 'hit', 'red', 'health']) $(id).classList.remove('on'); }
function show(next) {
  mode = next; document.body.dataset.mode = next; held.clear();
  for (const id of ['title', 'pause', 'end']) $(id).hidden = id !== next;
}
// Browsers refuse for a second after Escape, and some embeds always do. Then you drag to look, and a click without
// dragging tries to capture the mouse again. If that's refused too, the click shoots.
let dragging = false, dragged = false, clicked = false;
function free(on) { dragging = on; if (on && clicked && mode === 'play') press.shoot = true; clicked = false; }
function capture() { try { canvas.requestPointerLock()?.catch?.(() => free(true)); } catch { free(true); } }
document.addEventListener('pointerlockerror', () => free(true));
function start() { audio.startAudio(); audio.humOn(!g.dark); show('play'); capture(); }
function again() { audio.startAudio(); begin(); show('play'); capture(); }

$('play').onclick = start; $('resume').onclick = start; $('retry').onclick = again; $('restart').onclick = again;
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) free(false); else if (mode === 'play') show('pause'); });
const turn = (dx, dy) => { const p = g.player; p.yaw -= dx; p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch - dy)); };
document.addEventListener('mousemove', e => { if (mode === 'play' && document.pointerLockElement) turn(e.movementX * LOOK, e.movementY * LOOK); });
canvas.addEventListener('pointerdown', e => {
  if (mode !== 'play') return;
  if (e.button === 2 || e.button === 0 && e.ctrlKey) { press.stab = true; return; } if (e.button) return;
  if (document.pointerLockElement) press.shoot = true; else { drag = { x: e.clientX, y: e.clientY, far: 0 }; canvas.setPointerCapture(e.pointerId); }
});
addEventListener('contextmenu', e => { if (mode === 'play') e.preventDefault(); });
canvas.addEventListener('pointermove', e => { if (!drag || document.pointerLockElement) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY, far: drag.far + Math.abs(dx) + Math.abs(dy) }; turn(dx * .004, dy * .004); });
canvas.addEventListener('pointerup', () => { if (drag && drag.far < 4 && mode === 'play' && !freeze) { clicked = true; capture(); } else if (drag?.far > 40) dragged = true; drag = null; });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && mode === 'play') e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyM') { sound = !sound; audio.setMuted(!sound); $('mute').textContent = sound ? 'Sound On' : 'Sound Off'; }
  if (e.code === 'KeyR' && mode !== 'title') return again();
  if (e.code === 'Escape' && mode === 'play') { show('pause'); document.exitPointerLock?.(); return; }
  if (mode !== 'play') return;
  held.add(e.code);
  if (e.code === 'Space') press.tap = true; if (e.code === 'KeyE') press.use = true; if (e.code === 'KeyQ') press.throw = true;
});
addEventListener('keyup', e => held.delete(e.code)); addEventListener('blur', () => { held.clear(); if (mode === 'play' && !freeze) show('pause'); });
let sound = true; $('mute').onclick = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }));
addEventListener('resize', () => view.resize());

const on = (...k) => k.some(c => held.has(c)) ? 1 : 0;
function tick(dt) {
  const p = g.player; turn((on('ArrowRight') - on('ArrowLeft')) * dt * 2.2, (on('ArrowDown') - on('ArrowUp')) * dt * 1.4);
  const ev = step(g, dt, { forward: on('KeyW') - on('KeyS'), side: on('KeyD') - on('KeyA'), creep: on('ShiftLeft', 'ShiftRight'), ...press }); press = {};
  view.events(g, ev); ev.forEach(audio.play);
  for (const e of ev) {
    if (e.type === 'lightsOut') say('Power Cut');
    if (e.type === 'empty') { say('Gun Not Ready'); $('gun').classList.add('no'); setTimeout(() => $('gun').classList.remove('no'), 350); }
    if (e.type === 'ready') pop($('gun'));
    if (e.type === 'noCoins') { say('No Coins Left'); pop($('coins')); }
    if (e.type === 'backup') say('Another Guard at the Exit');
    if (e.type === 'sound') marks.hear(g, e);
    if (e.type === 'cutoff') marks.cutoff(g, e.id);
    if (e.type === 'hurt') { marks.hurt(g, e); pop($('red')); beat = .5; lost = 1; }
    if (e.type === 'healed') pop($('health'));
    if (e.type === 'stab') { say('Guard Down'); pop($('hit')); }
    if (e.type === 'stun') { say(e.still ? 'Already Stunned' : e.again ? 'Blocked' : 'Guard Stunned'); pop($('hit')); }
    if (e.type === 'case') say('Got the Case');
    if (e.type === 'shot' && e.hit != null) { say('Guard Down'); pop($('hit')); }
  }
  if (g.over) finish();
}
const pop = el => { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); };
const say = text => { $('note').textContent = text; pop($('note')); };
function finish() {
  const o = g.over; show('end'); document.exitPointerLock?.();
  $('word').textContent = o.won ? 'Got Away' : 'Killed'; $('end').dataset.won = !!o.won;
  $('why').textContent = o.won ? '' : 'A guard shot you.';
  const s = Math.round(g.t); $('stats').textContent = o.won ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · ${g.taps} ${g.taps === 1 ? 'knock' : 'knocks'} · ${R.coins - g.player.coins} ${R.coins - g.player.coins === 1 ? 'coin' : 'coins'} · ${g.shots} ${g.shots === 1 ? 'shot' : 'shots'}` : '';
  $('again').textContent = o.won ? 'Play Again' : 'Try Again';
}

const label = (el, x, y, z) => { const s = !g.dark && mode !== 'end' && view.project(x, y, z); el.hidden = !s; if (s) el.style.transform = `translate(-50%,-100%) translate(${s.x}px,${s.y}px)`; };
// Once you have the case, a marker for the way out. It goes away while you can see the exit sign.
function way() {
  const el = $('way'), at = { x: .5, z: 1 }, off = turnTo(g.player.yaw, yawTo(g.player, at)); el.hidden = !g.hasCase; if (el.hidden) return;
  const s = Math.abs(off) < 1.3 && view.project(at.x, UP + 2.6, at.z), seen = s && s.x > 70 && s.x < innerWidth - 70 && s.y > 90, x = seen ? s.x : off > 0 ? 60 : innerWidth - 60, y = seen ? s.y : s ? Math.max(100, Math.min(innerHeight * .6, s.y)) : innerHeight * .42;
  // the sign or the door itself is in view and not far off, or you're at the door
  const eye = { x: g.player.x, y: g.player.y + g.player.eye, z: g.player.z }, wide = Math.atan(Math.tan(view.camera.fov * Math.PI / 360) * view.camera.aspect) * .9;
  if (Math.hypot(eye.x, eye.z - 1) < 2.5 || Math.hypot(eye.x, eye.z - 1) < 15 && Math.abs(off) < wide && [UP + 2.1, UP + 1.2].some(y => clear(level, eye, { x: .3, y, z: 1 }))) { el.hidden = true; return; }
  el.lastElementChild.textContent = `Exit ${Math.round(Math.hypot(g.player.x - at.x, g.player.z - at.z) * 3.281)} ft`;
  el.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px)`; el.style.flexDirection = off > 0 ? 'row' : 'row-reverse';
  el.firstElementChild.style.transform = `rotate(${seen ? 90 : off > 0 ? 180 : 0}deg)`; 
}
let beat = 0, lost = 0;
function health(dt) {
  const p = g.player, h = p.health / R.health, el = $('health'), low = p.health <= R.hit;
  if (h >= 1 && !el.classList.contains('on')) { el.hidden = true; return; } if (h < 1) { el.hidden = false; el.classList.remove('on'); }
  $('left').style.width = h * 100 + '%'; el.classList.toggle('low', low); $('plus').hidden = !p.healing;
  // what the hit took shows red for half a second, then drops away
  lost -= dt; if (lost < .5) $('gone').style.width = h * 100 + '%';
  if (low && !g.over && mode === 'play' && !freeze && (beat -= dt) <= 0) { beat = 1.1; audio.play({ type: 'heart' }); }
}
function hud(dt) {
  const p = g.player, use = canUse(g); let prey = stabbable(g); if (prey && braced(prey) && !stunnable(g, prey)) prey = null; health(dt);
  $('stab').hidden = !prey; if (prey) { $('stabWhat').textContent = braced(prey) ? 'Stun' : 'Kill Quietly'; const s = view.project(prey.x, g.level.floorAt(prey.x, prey.z) + 1.2, prey.z); $('stab').style.left = (s ? Math.max(90, Math.min(innerWidth - 90, s.x)) : innerWidth / 2) + 'px'; $('stab').style.top = (s ? Math.max(120, Math.min(innerHeight - 160, s.y)) : innerHeight / 2) + 'px'; }
  $('grab').hidden = !dragging || dragged || !!document.pointerLockElement || freeze;
  $('goal').textContent = !g.dark ? 'Look the room over. The guards won’t move until the power is off.' : !g.hasCase ? 'Take the case' : 'Get back to the exit';
  $('use').hidden = !use; if (use) $('usewhat').textContent = use === 'power' ? 'Cut the Power' : 'Take the Case';
  { const k = 1 - p.shotIn / R.shotWait; [...$('gun').children].forEach((b, i) => { b.firstChild.style.width = Math.max(0, Math.min(1, k * 5 - i)) * 100 + '%'; }); $('shoot').classList.toggle('wait', k < 1); } $('melee').classList.toggle('wait', p.stabIn > 0); $('hasCase').toggleAttribute('hidden', !g.hasCase);
  [...$('coins').children].forEach((c, i) => c.classList.toggle('gone', i >= p.coins)); $('throw').classList.toggle('wait', !p.coins);
  $('warn').hidden = !g.shots || p.shotIn > 0 || g.guards.filter(q => !q.down).length >= R.crowd; $('knock').classList.toggle('wait', g.dark && p.tapIn > 0);
  way();
  $('glare').style.opacity = p.inLight && !g.over ? .7 : 0;
  if (use) { const s = use === 'power' ? view.project(view.switch.position.x, view.switch.position.y + .45, view.switch.position.z) : view.project(level.stand.x, 1.65, level.stand.z), el = $('use'); const ok = s && s.x > 60 && s.x < innerWidth - 60 && s.y > 60 && s.y < innerHeight - 90; el.style.left = ok ? s.x + 'px' : '50%'; el.style.top = ok ? s.y + 'px' : '62%'; }
  label($('caseLabel'), level.stand.x, 1.6, level.stand.z);
  // the lights come back and you turn to see who got you, or what you got away from
  if (g.over) { const q = g.over.won ? { x: level.w * .45, z: level.d * .6 } : g.guards[g.over.by]; p.yaw += turnTo(p.yaw, yawTo(p, q)) * Math.min(1, dt * 8); p.pitch += ((g.over.won ? -.22 : -.05) - p.pitch) * Math.min(1, dt * 8); p.eye += (1.62 - p.eye) * Math.min(1, dt * 6); }
}
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
  if (!window.manual) advance(dt);
  requestAnimationFrame(frame);
}
function advance(dt, draw = true) {
  if (mode === 'play' && !freeze) { acc += dt; while (acc >= 1 / 60 && mode === 'play') { acc -= 1 / 60; tick(1 / 60); } }
  audio.charge(mode === 'play' && !freeze && g.player.shotIn > 0 && g.player.shotIn < R.shotWait - .6 ? 1 - g.player.shotIn / R.shotWait : null); audio.listen(g.player); view.look(g.player); hud(dt); if (draw) { view.draw(g, mode === 'pause' || freeze ? 0 : dt); marks.draw(g); }
}

// Links that jump to a moment, for looking it over: #dark #steps #tap #beam #chase #noticing #suspicious #hunting #searching #calm #arc #arc2 #voice #coin #coin2 #struck #aiming #laser #closing #stunned #clubbed #charging #silhouette #hurt #wounded #healing #mended #near #stab #mutter #talking #cutoff #hidden #overheard #bodylit #bodyheard #bodynear #found #stepped #scared #scaredsearch #shot #backup #down #close #middle #far #case #caught #won. The game holds still.
const jumps = {
  lights() {}, dark() { settle(3); }, forgot() { settle(.1); put(5, 7.5, Math.PI + .5, -.1); away(0, 1); wait(16); held.add('KeyW'); wait(1.2); },
  steps() { settle(.1); put(9, 11, Math.PI * .75, .0); g.guards[0].x = 4; until(() => Math.hypot(g.guards[1].x - 9, g.guards[1].z - 11) < 3.5); },
  tap() { settle(8); put(5, 10.3, -Math.PI * .8, -.05); wait(.1); press.tap = true; wait(.8); },
  beam() { settle(.1); put(12, 8, 0, 0); g.guards[0].x = 5; wait(1.6); g.player.yaw = yawTo(g.player, g.guards[0]); g.guards[0].notice = 0; until(() => g.guards[0].notice > .5); g.player.yaw = yawTo(g.player, g.guards[0]); wait(.02); },
  noticing() { lone(.27); }, suspicious() { lone(.75); }, hunting() { jumps.chase(); },
  searching() { lone(.27); chased(); until(() => g.guards[0].mode === 'search'); wait(.5); shine(); }, calm() { jumps.searching(); until(() => g.guards[0].mode === 'patrol'); wait(.3); shine(); },
  arc() { behind(.3); }, arc2() { behind(.65); },
  voice() { settle(.1); away(0, 1); put(9.5, 12, 0, 0); wait(.1); press.tap = true; wait(.9); },
  coin() { settle(8); away(0, 1); put(6, 12.5, W, -.02); wait(.1); press.throw = true; until(() => g.coins[0]?.hits === 1); wait(.12); }, coin2() { settle(8); away(0, 1); put(6, 12.5, W, -.02); wait(.1); press.throw = true; until(() => g.coins[0]?.hits === 2); wait(.12); },
  struck() { settle(1); away(0, 1); put(9.5, 16.2, Math.PI, -.05); wait(.1); press.throw = true; until(() => g.coins[0]?.hits === 1); wait(.12); },
  chase() { jumps.beam(); until(() => g.guards[0].mode === 'chase'); wait(.6); face(g.guards[0]); },
  shot() { aim(); press.shoot = true; wait(.02); },
  down() { aim(); press.shoot = true; wait(1.2); face(g.guards[0], -.3); },
  backup() { settle(.1); put(8, 9, 0, .1); g.player.yaw = yawTo(g.player, { x: 0, z: 1 }); for (const q of g.guards) { q.x = 18; q.z = 26; } press.shoot = true; wait(1.1); g.player.shotIn = 0; press.shoot = true; until(() => g.guards.length > 3); wait(.15); },
  close() { heardAt(2.2); }, middle() { heardAt(4); }, far() { heardAt(6.3); },
  crate() { settle(16); away(0, 1); put(16.3, 22.8, 1.1, -.1); press.tap = true; wait(.7); },
  case() { settle(.1); put(10.5, 25.2, 0, -.05); wait(.1); press.use = true; wait(1.6); face(g.guards[2]); },
  hurt() { shotAt(1); wait(.12); }, wounded() { shotAt(1); away(0, 1, 2); past(3); }, healing() { shotAt(1); away(0, 1, 2); past(10); }, mended() { shotAt(1); away(0, 1, 2); past(15.4); },
  aiming() { duel(); until(() => g.guards[0].aim > .7); }, laser() { duel(); held.add('KeyD'); until(() => g.guards[0].aim > .8); g.player.yaw -= .05; advance(0); }, closing() { duel(); g.player.yaw += Math.PI * .75; until(() => g.guards[0].aim > .6); },
  near() { settle(.1); away(0); put(9.5, 13, W, 0); Object.assign(g.guards[2], { x: 8.2, z: 13.4, yaw: W, home: W }); wait(.1); g.pulses = []; g.figures = [{ ...g.guards[2], state: '', loud: .9, last: 5, id: 1, x: 6.8, z: 12.2, yaw: 0, near: 0, t: g.t }]; look({ x: 8, z: 12.9 }); },
  stab() { settle(.1); away(0, 1); g.guards[2].yaw = g.guards[2].home = Math.PI; put(9.5, 18.3, Math.PI, -.1); wait(.1); },
  mutter() { settle(.1); away(1, 2); const q = g.guards[0], [x, z] = q.route[0]; put(x + 2, z + 3.4, 0, 0); Object.assign(q, { x: x + 1, z, stop: 0, wait: 0 }); until(() => said('quiet')); look(q); wait(.2); },
  talking() { chatting(6.8, 14.5, 2); }, cutoff() { chatting(6.8, 14.5, 2); wait(.25); press.tap = true; wait(.3); look({ x: 9.5, z: 18.5 }); }, overheard() { chatting(4.5, 21, 1, false); g.player.yaw = yawTo(g.player, { x: 9.5, z: 18.5 }) + 1.9; until(() => g.chat.n === 2); wait(.4); },
  hidden() { settle(.1); away(0, 1); const q = g.guards[2]; put(5, 12.5, 0, 0); Object.assign(q, { x: 9, z: 12.5, home: 0, yaw: 0, route: [[9, 12.5, 1e9]], wait: 1e9 }); look(q); g.figures = []; q.said.there = 0; g.events = []; marks.hear(g, { by: 2, x: q.x, z: q.z, loud: .5, text: 'Nothing back here.', state: '' }); advance(0); },
  bodylit() { corpse(6, 7); put(10, 9, 0, 0); look(g.guards[1], -.15); const q = g.guards[0]; Object.assign(q, { x: 11.5, z: 7, known: [1] }); q.yaw = q.home = yawTo(q, g.guards[1]); Object.assign(q, { route: [[11.5, 7, 1e9]], wait: 1e9 }); wait(.05); },
  bodyheard() { corpse(6, 7); away(0); settle(9); put(8.5, 9, 0, 0); look(g.guards[1], -.2); press.tap = true; wait(.5); },
  bodynear() { corpse(6, 7); away(0); settle(9); put(6.9, 7.8, 0, 0); look(g.guards[1], -.75); wait(.4); },
  found() { finding(); wait(.35); look(g.guards[0], -.05); },
  stepped() { corpse(6, 12.5); away(0); g.guards[1].id = 1; put(9.5, 11, 0, 0); const q = g.guards[2]; Object.assign(q, { x: 3.5, z: 12.5, home: null, route: [[3, 12.5, 1], [17, 12.5, 1]], stop: 1, wait: 0 }); until(() => q.scared); wait(.35); look(q, -.05); },
  scared() { finding(); const q = g.guards[0]; until(() => q.mode === 'patrol' && said('scared')); shine(); wait(.1); }, scaredsearch() { finding(); until(() => g.guards[0].mode === 'search' && g.t - g.guards[0].lineAt > 1.7); shine(); },
  stunned() { duel(); const q = g.guards[0]; put(q.x + 1.1, q.z, W, 0); look(q); press.stab = true; wait(1); look(q); }, clubbed() { settle(.1); away(0, 1); const q = g.guards[2]; q.yaw = q.home = 0; put(9.5, 18.3, Math.PI, -.1); wait(.1); press.stab = true; wait(.32); }, charging() { settle(.1); away(0, 1); put(8, 9, 0, -.3); press.shoot = true; wait(5.5); },
  silhouette() { settle(.1); away(2); const q = g.guards[1], l = g.guards[0]; Object.assign(q, { x: 8, z: 7.6, yaw: -1, home: -1, route: [[8, 7.6, 1e9]], wait: 1e9 }); Object.assign(l, { x: 6.4, z: 8.6, yaw: 1.2, home: 1.2, route: [[6.4, 8.6, 1e9]], wait: 1e9 }); put(12, 8.4, 0, 0); look(q); g.figures = []; advance(0); },
  caught() { shotAt(2); wait(1); },
  won() { settle(.1); g.hasCase = true; put(1.4, 1, Math.PI / 2, 0); held.add('KeyW'); until(() => g.over); wait(1); },
};
const face = (q, pitch = 0) => { marks.edge.replaceChildren(); g.player.yaw = yawTo(g.player, q); g.player.pitch = pitch; wait(.02); };
const aim = () => { settle(.1); put(11, 7.2, 0, 0); g.guards[0].x = 5; wait(1.4); face(g.guards[0], -.06); };
// the flashlight guard, hunting you from a few meters off
const duel = () => { settle(.1); away(1); put(12, 8, 0, 0); const q = g.guards[0]; Object.assign(q, { x: 6.5, z: 8, notice: 1, mode: 'chase', target: { x: 12, z: 8 }, wait: 0 }); q.yaw = yawTo(q, g.player); look(q, 0); };
const shotAt = n => { duel(); let hits = 0; until(() => { hits += g.events.filter(e => e.type === 'hurt').length; return hits >= n; }); if (!g.over) look(g.guards[0], 0); };
const said = line => g.guards.some(q => !q.gone && LINES[line].includes(marks.said.get(q.id)?.text) && g.t < marks.said.get(q.id).until);
// one guard dead on the floor here, the third out of the way
const corpse = (x, z) => { settle(.1); away(2); Object.assign(g.guards[1], { down: true, downAt: g.t - 5, x, z, yaw: 1.2 }); if (x === 6 && z === 12.5) Object.assign(g.guards[2], { down: false, gone: false }); };
const finding = () => { corpse(10, 7); const q = g.guards[0]; put(6.5, 10, 0, 0); Object.assign(q, { x: 3.4, z: 7, stop: 1, wait: 0 }); until(() => q.scared); };
// the pair at the doorway, on their nth line
const chatting = (x, z, n, face = true) => { settle(.1); away(0); put(x, z, 0, 0); const q = g.guards[1]; Object.assign(q, { x: 9.5, z: 17.4, stop: 2, wait: 0 }); until(() => g.chat.n === n); wait(.3); if (face) look({ x: 9.5, z: 18 }); };
const past = s => { wait(s); $('red').classList.remove('on'); };
// one step heard from this far off, a moment ago
const heardAt = d => { settle(.1); g.guards.splice(2); const q = g.guards[1]; put(6, 12.5 + d, 0, -.1); g.guards[0].x = 18; g.figures = []; q.x = 4; q.wait = 0; q.stop = 1; until(() => g.figures.some(f => f.x > 5.4 && f.x < 9)); wait(.12); face(q, -.1); };
const W = Math.PI / 2, look = (at, pitch = 0) => { g.player.yaw = yawTo(g.player, at); g.player.pitch = pitch; marks.edge.replaceChildren(); wait(.02); };
// the flashlight guard alone, noticing you this much
const lone = n => { settle(.1); away(1); put(12, 8, 0, 0); g.guards[0].x = 5; wait(1.2); g.guards[0].notice = 0; until(() => g.guards[0].notice > n); look(g.guards[0], .05); };
const behind = n => { lone(n); g.player.yaw += Math.PI * .8; marks.edge.replaceChildren(); wait(.02); };
const chased = () => { const q = g.guards[0]; Object.assign(q, { mode: 'chase', target: { x: q.x + 1, z: q.z } }); put(12, 10.5, 0, 0); };
const shine = () => { const q = g.guards[0]; for (let a = 0; a < 6.3; a += .4) { const o = { x: q.x + 4 * Math.cos(q.yaw + a), z: q.z - 4 * Math.sin(q.yaw + a) }; if (level.at(Math.floor(o.x), Math.floor(o.z)) || !clear(level, { ...o, y: 1 }, { x: q.x, y: 1, z: q.z })) continue; put(o.x, o.z, 0, 0); look(q, .05); if (q.lamp) return; } };
// takes guards out of the picture
const away = (...ids) => ids.forEach(i => Object.assign(g.guards[i], { down: true, gone: true, downAt: -99, x: 19.5, z: .5, yaw: 0 }));
const put = (x, z, yaw, pitch) => { Object.assign(g.player, { x, z, yaw, pitch, y: level.floorAt(x, z) }); };
const wait = s => { for (let t = 0; t < s; t += 1 / 60) { advance(1 / 60 + 1e-6, false); view.age(1 / 60); } advance(0); };
const until = f => { for (let i = 0; i < 1800 && !f(); i++) { advance(1 / 60 + 1e-6, false); view.age(1 / 60); } advance(0); };
const settle = s => { lightsOut(g); view.events(g, g.events); view.power = 0; g.events = []; wait(s); };
function jump() {
  const name = location.hash.slice(1); if (!jumps[name]) return false;
  freeze = false; begin(); show('play'); jumps[name](); if (g.over) { view.power = 1; for (let i = 0; i < 90; i++) hud(1 / 60); } advance(0); freeze = true; held.clear(); return true;
}
addEventListener('hashchange', jump);
begin(); show('title'); jump(); requestAnimationFrame(frame);
window.lightsOutGame = { marks, moments: Object.keys(jumps), get g() { return g; }, advance, held, press: k => { press[k] = true; }, put, start, view, go() { freeze = false; }, get mode() { return mode; } };
