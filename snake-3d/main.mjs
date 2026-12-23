import * as G from "./game.mjs";
import { createView, CORNER } from "./view.mjs";
import { Playback } from "./ai/playback.mjs";
import * as audio from "./sounds.mjs";
import { openModal, appHeight } from "../shared/cohesion.js";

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
  $("newBtn").hidden = m !== "paused";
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
  home.worker?.terminate();
  audio.unlockAudio();
  capture();
  changing = true;
  $("fade").classList.add("is-on"); // the view jumps from outside to the snake's eyes, so fade through it
  setTimeout(() => {
    game = G.newGame();
    startBest = best;
    out = 0; held.clear(); getSet();
    setMode("play");
    $("fade").classList.remove("is-on");
    changing = false;
  }, manual ? 0 : 170);
}
function resume() { audio.unlockAudio(); capture(); held.clear(); getSet(); setMode("play"); }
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

const sens = $("sens");
sens.value = store.get("turn") ?? 50;
const turnScale = () => 2 ** ((sens.value - 50) / 25);   // the middle is 1, the ends are 1/4 and 4
sens.addEventListener("input", () => store.set("turn", sens.value));

const steer = (dx, dy, rate) => { if (mode === "play") G.turn(game, dx * rate * turnScale(), -dy * rate * turnScale()); };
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
  if (document.querySelector(".cohesion-modal-backdrop") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === "KeyM" && !e.repeat) return toggleSound();
  if (mode === "play") {
    if (KEYS[e.code]) { held.add(KEYS[e.code]); wait = 0; e.preventDefault(); }
    else if (["Escape", "KeyP", "Space"].includes(e.code) && !e.repeat) { e.preventDefault(); pause(); }
    return;
  }
  if (e.target.matches?.("input")) return;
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
$("menu").addEventListener("click", (e) => { if (!e.target.closest(".k-row, #newBtn, #watchBtn")) go(); });
$("newBtn").addEventListener("click", start);
$("watchBtn").addEventListener("click", () => { location.href = "watch-ai/"; });
$("againBtn").addEventListener("click", start);
$("pauseBtn").addEventListener("click", pause);

// ---------- sound, about ----------
function toggleSound() { audio.setMuted(!audio.isMuted()); store.set("muted", audio.isMuted() ? 1 : ""); renderSound(); }
function renderSound() {
  $("soundIco").innerHTML = '<path d="M11 5 6 9H2v6h4l5 4z"/>' + (audio.isMuted() ? '<path d="m22 9-6 6M16 9l6 6"/>' : '<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>');
  $("soundBtn").title = audio.isMuted() ? "turn sound on (M)" : "turn sound off (M)";
}
audio.setMuted(!!store.get("muted"));
renderSound();
$("soundBtn").addEventListener("click", toggleSound);
$("aboutBtn").addEventListener("click", () => {
  const { el } = openModal($("aboutTpl").innerHTML, { className: "cohesion-about" });
  drawRule(el.querySelector("#dia"));
});
$("hint").innerHTML = touch ? "Drag to steer. Eat eggs. Avoid the walls and your tail."
  : "Steer with the mouse or WASD. Eat eggs. Avoid the walls and your tail.<br><kbd>Q</kbd> <kbd>E</kbd> roll &nbsp; <kbd>Esc</kbd> pause";

// the about picture: the real collision check, on a straight piece of tail seen from its end
function drawRule(cv) {
  const c = cv.getContext("2d"), g = G.newGame(), S = 150;
  g.raw = Array.from({ length: 120 }, (_, i) => ({ p: [0, 0, 8 - i * G.STEP], up: [0, 1, 0] }));
  g.s = 119 * G.STEP; g.length = 14;
  c.fillStyle = "#0f141c"; c.fillRect(0, 0, cv.width, cv.height);
  c.textAlign = "center";
  [[-0.62, "passes"], [-0.2, "hits"], [0.55, "passes"]].forEach(([off], k) => {
    const x = 187 + k * 373, y = 175, dead = G.insideTail(g, [off, 0.12, 0]);
    c.fillStyle = "#2f9d57"; c.beginPath(); c.arc(x, y, G.RADIUS * S, 0, 7); c.fill();
    const px = x + off * S, py = y - 0.12 * S;
    c.strokeStyle = "rgba(236,243,238,.75)"; c.lineWidth = 3; c.strokeRect(px - 84, py - 56, 168, 112);
    c.fillStyle = dead ? "#ff5a6e" : "#fff"; c.strokeStyle = "#0f141c"; c.lineWidth = 5;
    c.beginPath(); c.arc(px, py, 9, 0, 7); c.stroke(); c.fill();
    c.font = "700 30px Outfit, sans-serif"; c.fillText(dead ? "hits the tail" : "flies past", x, 350);
  });
}

// ---------- drawing ----------
function resize() {
  const w = document.documentElement.clientWidth, h = appHeight();
  canvas.style.width = w + "px"; canvas.style.height = h + "px";
  view.resize(w, h);
  if (manual) draw(0);
}
addEventListener("resize", resize);

const bigCard = matchMedia("(min-width: 1900px) and (min-height: 1000px)"); // the same sizes style.css enlarges the card at
/** The part of the screen the menu or the result card leaves for the room, as fractions. */
function freeSpace() {
  const w = innerWidth, h = appHeight(), pad = 0.03;
  if (mode !== "menu") return { x0: pad, x1: 1 - pad, y0: pad, y1: 1 - (w <= 600 ? 225 : bigCard.matches ? 245 : 175) / h };
  const top = $("title").getBoundingClientRect(), low = $("controls").getBoundingClientRect();
  if (getComputedStyle($("menu")).justifyItems === "start") return { x0: (low.right + 24) / w, x1: 1 - pad, y0: 0.06, y1: 0.94 };
  return { x0: pad, x1: 1 - pad, y0: (top.bottom + 14) / h, y1: (low.top - 14) / h };
}

function draw(dt) {
  view.render(game, { out, dt, since: mode === "over" ? diedAt : over, orbit: mode === "over" ? orbit : CORNER, shake: mode === "over" && !calm ? Math.max(0, 1 - diedAt / 0.4) : 0, free: out > 0 || mode === "over" ? freeSpace() : undefined });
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
const home = { worker: null, film: null, ready: false, told: 0, saved: null };
async function openHome() {
  home.film = null; home.ready = false;
  try {
    home.saved ??= await (await fetch("ai/home.json")).json();
    if (mode !== "menu" || changing) return;
    if (!home.worker) {
      home.worker = new Worker(new URL("./ai/worker.mjs", import.meta.url), { type: "module" });
      home.worker.onmessage = ({ data }) => { if (data.begin) { home.film = new Playback(data.begin); home.told = data.begin.s; } else home.film?.add(data); };
      home.worker.onerror = simpleHome;
    }
    home.worker.postMessage({ seed: 1 + Math.floor(Math.random() * 1e9), from: home.saved });
  } catch { simpleHome(); }
}
function simpleHome() {
  if (mode !== "menu") return;
  home.worker?.terminate(); home.worker = home.film = null; home.simple = home.ready = true;
  game = G.newGame();
}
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
}

// if the device can't keep up, draw fewer pixels
let slow = 0;
function watchSpeed(dt) {
  slow = dt > 1 / 40 ? slow + 1 : Math.max(0, slow - 0.5);
  if (slow > 40 && view.quality > 0.45) { view.setQuality(view.quality * 0.8); slow = 0; }
}

/** You hear the scales slide past when you nearly hit your tail. */
function rustle(dt) {
  const { far, side } = mode === "play" && wait <= 0 ? G.besideTail(game) : { far: Infinity, side: 0 };
  audio.slither(Math.max(0, 1 - far / 1.8), side, dt);
}
view.head.onTongue = (is) => { if (mode === "play") audio.play(is === "poke" ? "poke" : "wag"); };

let last = 0;
function frame(now) {
  if (manual) return;
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw);
  last = now;
  if (raw < 0.25) watchSpeed(raw);
  tick(dt);
  rustle(dt);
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
