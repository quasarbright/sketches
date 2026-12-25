import { UP, clear, makeLevel, newGame, step, lightsOut, canUse, yawTo, turnTo, R } from './rules.mjs';
import { View } from './view.mjs';
import * as audio from './audio.mjs';

const $ = id => document.getElementById(id), level = makeLevel(), canvas = $('c'), view = new View(canvas, level);
const LOOK = .0022, held = new Set(); let g, mode = 'title', press = {}, last = 0, acc = 0, freeze = false, drag = null;

function begin() { g = newGame({ level }); view.reset(g); audio.humOn(true); press = {}; acc = 0; alarm = ''; saying = 0; onto.clear(); $('smudges').replaceChildren(); for (const id of ['note', 'hit']) $(id).classList.remove('on'); }
function show(next) {
  mode = next; document.body.dataset.mode = next; held.clear();
  for (const id of ['title', 'pause', 'end']) $(id).hidden = id !== next;
}
// Browsers refuse for a second after Escape, and some embeds always do. Then you drag to look and shoot with F.
// A click still tries to capture the mouse again, and never fires.
let dragging = false, dragged = false;
function free(on) { dragging = on; document.querySelectorAll('.shootKey').forEach(k => { k.textContent = on ? 'F' : 'Click'; }); }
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
  if (document.pointerLockElement) { if (e.button === 0) press.shoot = true; } else { drag = { x: e.clientX, y: e.clientY, far: 0 }; canvas.setPointerCapture(e.pointerId); }
});
canvas.addEventListener('pointermove', e => { if (!drag || document.pointerLockElement) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY, far: drag.far + Math.abs(dx) + Math.abs(dy) }; turn(dx * .004, dy * .004); });
canvas.addEventListener('pointerup', () => { if (drag && drag.far < 4 && mode === 'play' && !freeze) capture(); else if (drag?.far > 40) dragged = true; drag = null; });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && mode === 'play') e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyM') { sound = !sound; audio.setMuted(!sound); $('mute').textContent = sound ? 'Sound On' : 'Sound Off'; }
  if (e.code === 'KeyR' && mode !== 'title') return again();
  if (e.code === 'Escape' && mode === 'play') { show('pause'); document.exitPointerLock?.(); return; }
  if (mode !== 'play') return;
  held.add(e.code);
  if (e.code === 'Space') press.tap = true; if (e.code === 'KeyE') press.use = true; if (e.code === 'KeyF') press.shoot = true;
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
    if (e.type === 'empty') { say('No Bullets Left'); pop($('have')); }
    if (e.type === 'backup') say('Another Guard at the Exit');
    // you only learn a guard is onto you if you hear it or see it
    if (e.type === 'sound' && e.by != null && !['step', 'breath'].includes(e.kind) && e.loud > .04) onto.add(e.by);
    if (e.type === 'sound' && e.by != null && e.loud > .02) smudge(e);
    if (e.type === 'case') say('Got the Case');
    if (e.type === 'shot' && e.hit != null) { say('Guard Down'); pop($('hit')); }
  }
  if (g.over) finish();
}
const pop = el => { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); };
// What just happened wins over guards searching, which the small line under the goal says anyway.
let saying = 0;
const say = (text, soft) => { if (soft && saying > 0) return; saying = soft ? 0 : 2; $('note').textContent = text; pop($('note')); };
function finish() {
  const o = g.over; show('end'); document.exitPointerLock?.();
  $('word').textContent = o.won ? 'Got Away' : 'Caught'; $('end').dataset.won = !!o.won;
  $('why').textContent = o.won ? '' : o.seen ? 'A guard spotted you and ran you down.' : 'You came within arm’s reach of a guard.';
  const s = Math.round(g.t); $('stats').textContent = o.won ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · ${g.taps} ${g.taps === 1 ? 'knock' : 'knocks'} · ${R.bullets - g.player.bullets} ${R.bullets - g.player.bullets === 1 ? 'shot' : 'shots'}` : '';
  $('again').textContent = o.won ? 'Play Again' : 'Try Again';
}

const label = (el, x, y, z) => { const s = !g.dark && mode !== 'end' && view.project(x, y, z); el.hidden = !s; if (s) el.style.transform = `translate(-50%,-100%) translate(${s.x}px,${s.y}px)`; };
// A sound from out of view shows as a white arc along that edge of the screen, shorter and thinner the fainter it is.
function smudge(e) {
  const off = turnTo(g.player.yaw, yawTo(g.player, e)); if (Math.abs(off) < .85) return;
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), a = .07 + .16 * e.loud, w = innerWidth / 2 - 10, h = innerHeight / 2 - 10, at = t => `${(w * Math.sin(t)).toFixed(1)} ${(-h * Math.cos(t)).toFixed(1)}`;
  s.setAttribute('viewBox', `${-innerWidth / 2} ${-innerHeight / 2} ${innerWidth} ${innerHeight}`);
  s.innerHTML = `<path d="M${at(-off - a)} A${w} ${h} 0 0 1 ${at(-off + a)}" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="${3 + 6 * e.loud}" stroke-opacity="${.3 + .6 * e.loud}"/>`;
  s.onanimationend = () => s.remove(); $('smudges').append(s);
}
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
let alarm = '', calmFor = 0; const onto = new Set();
function hud(dt) {
  const p = g.player, use = canUse(g);
  $('grab').hidden = !dragging || dragged || !!document.pointerLockElement || freeze;
  $('goal').textContent = !g.dark ? 'Look the room over. The guards won’t move until the power is off.' : !g.hasCase ? 'Take the case' : 'Get back to the exit';
  $('use').hidden = !use; if (use) $('usewhat').textContent = use === 'power' ? 'Cut the Power' : 'Take the Case';
  [...$('bullets').children].forEach((b, i) => b.classList.toggle('gone', i >= p.bullets)); $('hasCase').toggleAttribute('hidden', !g.hasCase);
  // are they after you, only looking, or done looking?
  for (const q of g.guards) { if (q.down || q.mode === 'patrol') onto.delete(q.id); else if (q.seen) onto.add(q.id); }
  saying -= dt;
  const modes = [...onto].map(i => g.guards[i].mode), now = g.over ? '' : modes.includes('chase') ? 'chase' : modes.length ? 'check' : '', words = { chase: 'Spotted', check: 'Guards Searching', calm: 'Guards Lost You' }, before = alarm;
  if (now) alarm = now; else if (alarm && alarm !== 'calm') { alarm = 'calm'; calmFor = 2.5; } else if ((calmFor -= dt) <= 0) alarm = '';
  if (alarm !== before && alarm && !(before === 'chase' && alarm === 'check')) say(words[alarm], alarm !== 'chase');
  $('alarm').hidden = !alarm; $('alarm').dataset.mode = alarm; $('alarm').textContent = words[alarm] ?? '';
  $('warn').hidden = !g.shots || !p.bullets; $('knock').classList.toggle('wait', g.dark && p.tapIn > 0);
  way();
  const most = g.guards.reduce((a, q) => q.notice > a.notice ? q : a, { notice: 0 });
  $('glare').style.opacity = p.inLight && !g.over ? .35 + most.notice * .65 : 0;
  $('from').style.opacity = most.notice; if (most.notice) $('from').style.transform = `rotate(${-turnTo(p.yaw, yawTo(p, most))}rad)`;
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
  audio.listen(g.player); hud(dt); if (draw) view.draw(g, mode === 'pause' || freeze ? 0 : dt);
}

// Links that jump to a moment, for looking it over: #dark #steps #tap #beam #chase #shot #backup #down #close #middle #far #case #caught #won. The game holds still.
const jumps = {
  lights() {}, dark() { settle(3); }, forgot() { settle(.1); put(5, 7.5, Math.PI + .5, -.1); away(0, 1); wait(16); held.add('KeyW'); wait(1.2); },
  steps() { settle(.1); put(9, 11, Math.PI * .75, .0); g.guards[0].x = 4; until(() => Math.hypot(g.guards[1].x - 9, g.guards[1].z - 11) < 3.5); },
  tap() { settle(8); put(5, 10.3, -Math.PI * .8, -.05); wait(.1); press.tap = true; wait(.8); },
  beam() { settle(.1); put(12, 8, 0, 0); g.guards[0].x = 5; wait(1.6); g.player.yaw = yawTo(g.player, g.guards[0]); g.guards[0].notice = 0; until(() => g.guards[0].notice > .5); g.player.yaw = yawTo(g.player, g.guards[0]); wait(.02); },
  chase() { jumps.beam(); until(() => g.guards[0].mode === 'chase'); wait(.6); face(g.guards[0]); },
  shot() { aim(); press.shoot = true; wait(.02); },
  down() { aim(); press.shoot = true; wait(1.2); face(g.guards[0], -.3); },
  backup() { settle(.1); put(8, 9, 0, .1); g.player.yaw = yawTo(g.player, { x: 0, z: 1 }); for (const q of g.guards) { q.x = 18; q.z = 26; } press.shoot = true; wait(1.1); press.shoot = true; until(() => g.guards.length > 3); wait(.15); },
  close() { heardAt(1.8); }, middle() { heardAt(4); }, far() { heardAt(6.3); },
  crate() { settle(16); away(0, 1); put(16.3, 22.8, 1.1, -.1); press.tap = true; wait(.7); },
  case() { settle(.1); put(10.5, 25.2, 0, -.05); wait(.1); press.use = true; wait(1.6); face(g.guards[2]); },
  caught() { settle(.1); put(9.5, 17.5, Math.PI, 0); held.add('KeyW'); until(() => g.over); wait(1); },
  won() { settle(.1); g.hasCase = true; put(1.4, 1, Math.PI / 2, 0); held.add('KeyW'); until(() => g.over); wait(1); },
};
const face = (q, pitch = 0) => { g.player.yaw = yawTo(g.player, q); g.player.pitch = pitch; wait(.02); };
const aim = () => { settle(.1); put(11, 7.2, 0, 0); g.guards[0].x = 5; wait(1.4); face(g.guards[0], -.06); };
// one step heard from this far off, a moment ago
const heardAt = d => { settle(.1); g.guards.splice(2); const q = g.guards[1]; put(6, 12.5 + d, 0, -.1); g.guards[0].x = 18; g.figures = []; q.x = 4; q.wait = 0; q.stop = 1; until(() => g.figures.some(f => f.x > 5.4 && f.x < 9)); wait(.12); face(q, -.1); };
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
window.lightsOutGame = { moments: Object.keys(jumps), get g() { return g; }, advance, held, press: k => { press[k] = true; }, put, start, view, go() { freeze = false; }, get mode() { return mode; } };
