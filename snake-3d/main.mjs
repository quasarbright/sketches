import * as G from "./game.mjs";
import { createView, CORNER } from "./view.mjs";
import { Playback } from "./ai/playback.mjs";
import * as audio from "./sounds.mjs";
import { appHeight } from "../shared/cohesion.js";

const $ = (id) => document.getElementById(id);
const touch = matchMedia("(pointer: coarse)").matches;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const store = {
  get(k) { try { return localStorage.getItem("quasarbright:snake-3d-" + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem("quasarbright:snake-3d-" + k, v); } catch {} },
};

const canvas = $("scene");
let view;
try { view = createView(canvas); } catch {
  $("hint").textContent = "This needs WebGL. Try turning on hardware acceleration in your browser's settings.";
  $("playBtn").hidden = true;
  throw new Error("no WebGL");
}

// ---------- state ----------
// menu: the AI plays while you see the whole room. play, paused, over: what they say.
let mode = "menu", game = G.newGame(), best = +store.get("best") || 0;
let out = 1;              // 0 is through the snake's eyes, 1 is the whole room
let diedAt = 0, over = 0; // seconds since the crash
let orbit = { ...CORNER }, idle = 0; // the view of the room after a crash
let drag = null;
const fingers = new Map(); // where each finger is, for pinching
let easeIn = 1, wait = 0;
let startBest = 0;
let manual = false;
const HOLD = 0.7, PULL = calm ? 0.01 : 1.5; // after a crash: stay a moment, then back out of the room

function setMode(m) {
  mode = m;
  canvas.style.opacity = 1;
  const playing = m === "play";
  drag = null; fingers.clear();
  document.body.classList.toggle("is-playing", playing);
  document.body.classList.toggle("is-over", m === "over");
  $("hud").hidden = m === "menu" || m === "over";
  $("newBtn").hidden = $("menuBtn").hidden = m !== "paused";
  $("menu").hidden = m !== "menu" && m !== "paused";
  $("menu").classList.toggle("is-paused", m === "paused");
  $("over").hidden = true;
  $("title").textContent = m === "paused" ? "Paused" : "3D Snake";
  $("playBtn").textContent = m === "paused" ? "Resume" : "Play";
  renderHud();
}
function renderHud() {
  $("score").textContent = game.score;
  $("best").textContent = best;
}

// ---------- starting, pausing, crashing ----------
let changing = false;
function start() {
  if (changing) return;
  stopHome();
  audio.unlockAudio();
  capture();
  fadeTo(() => {
    game = G.newGame();
    startBest = best;
    out = 0; held.clear(); getSet();
    setMode("play");
  });
}
/** The start screen. The paused or finished game stays up until the AI has something to show there. */
function toMenu() {
  if (changing || home.then) return;
  const show = () => {
    home.then = null; clearTimeout(late);
    fadeTo(() => { out = 1; over = 0; setMode("menu"); if (home.simple) game = G.newGame(); playHome(0); });
  };
  const late = setTimeout(() => home.then?.(), 3000); // a very slow device goes without waiting
  home.then = show; home.simple = false;
  openHome();
}
/** Fade out, change what's on screen, and fade back in: the view jumps between the room and the snake's eyes. */
function fadeTo(change, then) {
  changing = true;
  $("fade").classList.add("is-on");
  setTimeout(() => { change(); $("fade").classList.remove("is-on"); changing = false; then?.(); }, manual ? 0 : 170);
}
function resume() { if (changing) return; stopHome(); audio.unlockAudio(); capture(); held.clear(); getSet(); setMode("play"); }
/** Hold still until the mouse is captured (the browser can take a second), then pick up speed. */
function getSet() { easeIn = 0.2; wait = touch || manual ? 0 : 1.6; }
function pause() {
  if (mode !== "play") return;
  audio.play("pause");
  setMode("paused");
  release();
}
function crash() {
  audio.play(game.dead);
  $("hit").classList.remove("is-on"); void $("hit").offsetWidth; $("hit").classList.add("is-on");
  if (navigator.vibrate) navigator.vibrate(60);
  diedAt = 0; idle = 0;
  orbit = { ...CORNER };
  setMode("over");
  release();
}
function showResult() {
  $("why").textContent = game.dead === "tail" ? "You ran into your tail" : "You ran into a wall";
  $("overScore").textContent = game.score;
  $("overBest").textContent = best;
  $("overBestLabel").textContent = game.score > startBest ? "New Best!" : "Best";
  $("overBestLabel").parentNode.classList.toggle("is-new", game.score > startBest);
  $("over").hidden = false;
  if (game.score > startBest) audio.play("best");
}

// ---------- steering ----------
// The pointer is captured while you play. If the browser won't capture it (or on a touch screen),
// dragging steers instead.
const captured = () => document.pointerLockElement === canvas;
let retry = 0;
function capture() {
  clearTimeout(retry);
  if (touch || !canvas.requestPointerLock) { syncPointer(); return; }
  try {
    // Chrome refuses for about a second after Escape, so keep asking for a moment
    canvas.requestPointerLock()?.catch?.(() => { retry = setTimeout(() => { if (mode === "play" && !captured()) capture(); }, 300); });
  } catch {}
  syncPointer();
}
function release() { clearTimeout(retry); if (captured()) document.exitPointerLock(); }
function syncPointer() { document.body.classList.toggle("is-free", !captured()); }
document.addEventListener("pointerlockchange", () => {
  syncPointer();
  if (captured()) wait = 0;
  if (!captured()) pause();          // Escape
  else if (mode !== "play" && !changing) release();
});

const steer = (dx, dy, rate) => { if (mode === "play") G.turn(game, dx * rate, -dy * rate); };
document.addEventListener("mousemove", (e) => {
  if (!captured() || Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return; // browsers sometimes report a wild jump
  steer(e.movementX, e.movementY, 0.0022);
});
canvas.addEventListener("pointerdown", (e) => {
  if (mode === "over" && out < 1) return go();
  if (mode === "over") { grab(e); return; }
  if (mode !== "play" || captured()) return;
  if (!touch) capture();
  wait = 0;
  grab(e);
});
const zoomBy = (k) => { orbit.zoom = Math.min(3, Math.max(0.6, orbit.zoom * k)); };
const spread = () => { const [a, b] = fingers.values(); return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
function grab(e) {
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { canvas.setPointerCapture(e.pointerId); } catch {}
}
canvas.addEventListener("pointermove", (e) => {
  if (mode === "over" && fingers.size === 2 && fingers.has(e.pointerId)) { // two fingers zoom, one turns
    const was = spread();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    zoomBy(spread() / was);
    idle = -1;
    return;
  }
  if (!drag || drag.id !== e.pointerId || captured()) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (mode === "over") {
    orbit.yaw -= dx * 0.007;
    orbit.pitch = Math.min(1.45, Math.max(-1.45, orbit.pitch + dy * 0.007));
    idle = -1;
  } else steer(dx, dy, 0.0075);
  drag.x = e.clientX; drag.y = e.clientY;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
for (const t of ["pointerup", "pointercancel"]) canvas.addEventListener(t, (e) => {
  if (!fingers.delete(e.pointerId)) return;
  const [rest] = fingers; // after a pinch, the finger still down goes back to turning
  if (mode === "over" && rest) drag = { id: rest[0], ...rest[1] };
  else if (drag?.id === e.pointerId) drag = null;
});

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (mode === "over") zoomBy(Math.exp(-e.deltaY * 0.0012));
}, { passive: false });

// ---------- keys ----------
const held = new Set();
const KEYS = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", KeyQ: "ccw", KeyE: "cw" };
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === "KeyM" && !e.repeat) return toggleSound();
  if (mode === "play") {
    if (KEYS[e.code]) { held.add(KEYS[e.code]); wait = 0; e.preventDefault(); }
    else if (["Escape", "KeyP", "Space"].includes(e.code) && !e.repeat) { e.preventDefault(); pause(); }
    return;
  }
  if (e.code === "KeyP" && mode === "paused" && !e.repeat) return resume();
  if (e.repeat || (e.code !== "Space" && e.code !== "Enter")) return;
  if (e.target.matches?.("button") && !["playBtn", "againBtn", "pauseBtn"].includes(e.target.id)) return; // that button's own press
  e.preventDefault();
  go();
});
addEventListener("keyup", (e) => held.delete(KEYS[e.code]));
addEventListener("blur", () => { held.clear(); pause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

function go() {
  if (mode === "menu") start();
  else if (mode === "paused") resume();
  else if (mode === "over") {
    if (!$("over").hidden) start();
    else if (diedAt > 0.25) diedAt = HOLD + PULL; // skip to the result
  }
}
// anywhere works, not just the button
$("menu").addEventListener("click", (e) => { if (!e.target.closest(".k-row, #newBtn, #menuBtn, #watchBtn")) go(); });
$("newBtn").addEventListener("click", start);
for (const id of ["menuBtn", "overMenuBtn"]) $(id).addEventListener("click", toMenu);
$("watchBtn").addEventListener("click", () => { location.href = "watch-ai/"; });
$("againBtn").addEventListener("click", start);
$("pauseBtn").addEventListener("click", pause);

// ---------- sound ----------
function toggleSound() { audio.setMuted(!audio.isMuted()); store.set("muted", audio.isMuted() ? 1 : ""); renderSound(); }
function renderSound() {
  $("soundIco").innerHTML = '<path d="M11 5 6 9H2v6h4l5 4z"/>' + (audio.isMuted() ? '<path d="m22 9-6 6M16 9l6 6"/>' : '<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>');
  $("soundBtn").title = audio.isMuted() ? "turn sound on (M)" : "turn sound off (M)";
}
audio.setMuted(!!store.get("muted"));
renderSound();
$("soundBtn").addEventListener("click", toggleSound);
$("hint").innerHTML = touch ? "Drag to steer. Eat eggs. Avoid the walls and your tail."
  : "Steer with the mouse or WASD.<br>Eat eggs. Avoid the walls and your tail. &nbsp;<kbd>Q</kbd> <kbd>E</kbd> roll &nbsp; <kbd>Esc</kbd> pause";

// ---------- drawing ----------
function resize() {
  const w = document.documentElement.clientWidth, h = appHeight();
  canvas.style.width = w + "px"; canvas.style.height = h + "px";
  view.resize(w, h); findRoomEnd();
  if (manual) draw(0);
}
addEventListener("resize", resize);

// The start screen looks in from close by, so the snake fills the screen above the title. It drifts
// around the room to stay on the side the head is on, and tilts and pans to keep the head in the space above the title.
const V = view.THREE.Vector3, seat = { yaw: null, turning: 0, tilt: 0, pan: 0, from: new V(13, 6, 13), at: new V() };
const EYE = 6, HALF_VIEW = Math.tan((20 * Math.PI) / 180); // its height, and half of what it sees up and down
let titleTop = 0.5; // as a fraction of the screen
function findTitle() { titleTop = $("title").getBoundingClientRect().top / appHeight(); }
function follow(dt) {
  const [x, y, z] = game.pos, tall = innerWidth < appHeight(), far = tall ? 19 : 18;
  const fresh = seat.yaw === null;
  if (fresh) { seat.yaw = Math.atan2(x, z); seat.turning = 0; findTitle(); }
  const off = Math.atan2(x, z) - seat.yaw, side = Math.atan2(Math.sin(off), Math.cos(off));
  const want = calm ? 0 : Math.max(-0.4, Math.min(0.4, side / 2)) * Math.min(1, Math.hypot(x, z) / 4); // near the middle it has no side
  seat.turning += (want - seat.turning) * (1 - Math.exp(-dt / 0.8));
  seat.yaw += seat.turning * dt;
  const sin = Math.sin(seat.yaw), cos = Math.cos(seat.yaw);
  // how far down it looks: as usual, unless that puts the head off the top or behind the title
  const head = Math.atan2(y - EYE, far - x * sin - z * cos), up = (at) => Math.atan((1 - 2 * at) * HALF_VIEW); // `at` is down the screen
  const tilt = Math.min(head - up(titleTop - (tall ? 0.13 : 0.1)), Math.max(head - up(tall ? 0.21 : 0.08), Math.atan2((tall ? -5 : -3.4) - EYE, far)));
  const across = Math.atan2(x * cos - z * sin, far - x * sin - z * cos), edge = Math.atan(0.6 * HALF_VIEW * (innerWidth / appHeight()));
  const pan = across - Math.max(-edge, Math.min(edge, across)), ease = fresh ? 1 : calm ? 0 : 1 - Math.exp(-dt / 0.7);
  seat.tilt += (tilt - seat.tilt) * ease;
  seat.pan += (pan - seat.pan) * ease;
  seat.from.set(sin * far, EYE, cos * far);
  seat.at.set(cos * Math.tan(seat.pan) * far, EYE + Math.tan(seat.tilt) * far, -sin * Math.tan(seat.pan) * far);
}
/** How far down the room can go after a crash before it meets the result, as a fraction of the screen. */
let roomEnd = 1;
function findRoomEnd() {
  const was = $("over").hidden; $("over").hidden = false;
  if (mode === "menu") findTitle();
  roomEnd = ($("overCard").getBoundingClientRect().top - 8) / appHeight(); $("over").hidden = was;
}

function draw(dt) {
  view.render(game, {
    out, dt, since: mode === "over" ? diedAt : over, orbit: mode === "over" ? orbit : CORNER, shake: mode === "over" && !calm ? Math.max(0, 1 - diedAt / 0.4) : 0,
    seat: mode === "menu" ? seat : null, free: { x0: 0.02, x1: 0.98, y0: 0.03, y1: roomEnd },
  });
  if (mode !== "play") return;
  $("cross").classList.toggle("is-tail", G.tailAhead(game, 5) < Infinity);
}

function tick(dt) {
  if (mode === "play") {
    if (wait > 0) { wait -= dt; return; }
    const k = 2.2 * dt, on = (a) => (held.has(a) ? k : 0);
    if (held.size) G.turn(game, on("right") - on("left"), on("up") - on("down"), on("cw") - on("ccw"));
    easeIn = Math.min(1, easeIn + dt / 2); // a new game picks up speed over the first moment
    const before = game.egg, what = G.advance(game, dt, G.SPEED * easeIn);
    if (game.egg !== before) {
      view.eat(before);
      view.burst(before, game.fwd);
      audio.play("eat");
      if (game.score > best) { best = game.score; store.set("best", best); }
      renderHud();
    }
    if (what === "wall" || what === "tail") crash();
  } else if (mode === "menu") {
    playHome(dt);
    if (game.dead) over += dt;
    canvas.style.opacity = home.ready && over <= 3 ? 1 : 0;
    if (over > 3.5) { over = 0; openHome(); }
  } else if (mode === "over") {
    diedAt += dt;
    out = Math.min(1, Math.max(0, (diedAt - HOLD) / PULL));
    if (out >= 1) {
      if ($("over").hidden) showResult();
      idle += dt; // the room turns by itself, and picks up again a moment after you let go of it
      if (!drag && !calm) orbit.yaw += 0.22 * dt * Math.min(1, Math.max(0, idle / 1.5));
    }
  }
}

// ---------- the start screen's snake ----------
// The AI plays in a worker, carrying on from a saved game (ai/save.mjs) where the snake is already long
// and tangled, and this plays back its flight. Without workers, the simple autopilot plays instead.
const home = { then: null, worker: null, film: null, ready: false, told: 0, saved: null };
async function openHome() {
  home.film = null; home.ready = false; seat.yaw = null;
  try {
    home.saved ??= await (await fetch("ai/home.json")).json();
    if ((mode !== "menu" && !home.then) || changing) return;
    if (!home.worker) {
      home.worker = new Worker(new URL("./ai/worker.mjs", import.meta.url), { type: "module" });
      home.worker.onmessage = ({ data }) => { if (data.begin) { home.film = new Playback(data.begin); home.told = data.begin.s; } else home.film?.add(data); if (home.film?.points.length > 60) home.then?.(); };
      home.worker.onerror = simpleHome;
    }
    home.worker.postMessage({ seed: 1 + Math.floor(Math.random() * 1e9), from: home.saved });
  } catch { simpleHome(); }
}
function simpleHome() {
  if (mode !== "menu" && !home.then) return;
  home.worker?.terminate(); home.worker = home.film = null; home.simple = home.ready = true;
  if (home.then) home.then(); else game = G.newGame();
}
function stopHome() { home.worker?.terminate(); home.worker = home.then = null; }
function playHome(dt) {
  const { film } = home;
  if (home.simple) {
    const before = game.egg;
    G.autopilot(game, dt); G.advance(game, dt);
    if (game.egg !== before) view.eat(before);
  } else if (film?.points.length > 60) {
    for (const e of film.move(G.SPEED * dt)) view.eat(e.at);
    if (film.g.s - home.told > 30) home.worker.postMessage({ at: (home.told = film.g.s) });
    game = film.g; home.ready = true;
  }
  if (home.ready) follow(dt);
}

// if the device can't keep up, draw fewer pixels
let slow = 0;
function watchSpeed(dt) {
  slow = dt > 1 / 40 ? slow + 1 : Math.max(0, slow - 0.5);
  if (slow > 40 && view.quality > 0.45) { view.setQuality(view.quality * 0.8); slow = 0; }
}

view.head.onTongue = (is) => { if (mode === "play") audio.play(is === "poke" ? "poke" : "wag"); };

let last = 0;
function frame(now) {
  if (manual) return;
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw);
  last = now;
  if (raw < 0.25) watchSpeed(raw);
  tick(dt);
  draw(dt);
  requestAnimationFrame(frame);
}

{
  const size = touch ? "1024x2048" : "2048x4096";
  view.setSkin(`skin/rings-${size}.webp`, `skin/scale-height-${size}.webp`);
}
setMode("menu");
openHome();
resize();
requestAnimationFrame((t) => { last = t; frame(t); });

// for tests: step by hand
window.snake3d = {
  G, view, start, get game() { return game; }, set game(g) { game = g; }, get mode() { return mode; }, get out() { return out; },
  manual() { manual = true; }, live() { manual = false; last = performance.now(); requestAnimationFrame(frame); }, step(dt, n = 1) { for (let i = 0; i < n; i++) tick(dt); }, draw: (dt = 0.016) => draw(dt),
};
