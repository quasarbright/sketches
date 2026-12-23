// Watch the AI play: it thinks in a worker (../ai/worker.mjs) and this shows the flight, from outside
// the room or through the snake's eyes, at any speed.
import * as G from "../game.mjs";
import { createView, CORNER } from "../view.mjs";
import { Playback } from "../ai/playback.mjs";
import { appHeight } from "../../shared/cohesion.js";

const $ = (id) => document.getElementById(id);
const touch = matchMedia("(pointer: coarse)").matches, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const canvas = $("scene");
const say = (text) => { $("note").textContent = text; $("note").hidden = !text; };
let view;
try { view = createView(canvas); } catch { say("This needs WebGL. Try turning on hardware acceleration in your browser's settings."); throw new Error("no WebGL"); }

// ---------- the game ----------
let film = null, told = 0, since = 0, seed = +new URLSearchParams(location.search).get("seed") || 0;
const worker = new Worker(new URL("../ai/worker.mjs", import.meta.url), { type: "module" });
worker.onmessage = ({ data }) => { if (data.begin) film = new Playback(data.begin); else film?.add(data); };
worker.onerror = () => say("The AI couldn't start in this browser.");
function begin() {
  film = null; shown = {}; told = 0; since = 0; out = first ? 0 : 1;
  $("over").hidden = true; document.body.classList.remove("is-crashed"); setPaused(false);
  worker.postMessage({ seed: seed || 1 + Math.floor(Math.random() * 1e9) });
  seed = 0;
}

// ---------- controls ----------
let first = false, out = 1, paused = false, orbit = { ...CORNER }, idle = 9, pull = 1, manual = false;
const MOST = 10, MOST_INSIDE = 3; // any faster in first person is a blur
const pace = { first: 1, third: 1 }; // each view keeps its own speed, so speeding one up doesn't change the other
const PLACE = (x) => (100 * Math.log(x / 0.25)) / Math.log(MOST / 0.25); // slider position for a speed
const speed = () => pace[first ? "first" : "third"];
function show(toFirst) {
  first = toFirst;
  $("first").setAttribute("aria-pressed", first); $("third").setAttribute("aria-pressed", !first);
  document.body.classList.toggle("is-first", first);
  $("speed").max = PLACE(first ? MOST_INSIDE : MOST);
  $("speed").value = PLACE(speed()); renderSpeed();
  drag = null; fingers.clear();
}
function renderSpeed() { $("times").textContent = `${speed()}×`; }
$("speed").addEventListener("input", () => {
  const x = 0.25 * (MOST / 0.25) ** ($("speed").value / 100);
  pace[first ? "first" : "third"] = Math.abs(x - 1) < 0.09 ? 1 : x < 1.95 ? Math.round(x * 20) / 20 : x < 5 ? Math.round(x * 2) / 2 : Math.round(x); // it sticks at 1
  renderSpeed();
});
function setPaused(p) {
  paused = p;
  $("pauseIco").innerHTML = p ? '<path d="M8 5l11 7-11 7z"/>' : '<path d="M8 5v14M16 5v14"/>';
  $("pauseBtn").title = p ? "play (Space)" : "pause (Space)"; $("pauseBtn").setAttribute("aria-label", p ? "play" : "pause");
}
$("third").addEventListener("click", () => show(false));
$("first").addEventListener("click", () => show(true));
$("pauseBtn").addEventListener("click", () => setPaused(!paused));
$("againBtn").addEventListener("click", begin);
$("newBtn").addEventListener("click", begin);
for (const id of ["backBtn", "overMenuBtn"]) $(id).addEventListener("click", () => { location.href = "../"; });
// a button you clicked doesn't keep the Space key to itself
for (const b of document.querySelectorAll("button")) b.addEventListener("click", (e) => { if (e.detail) b.blur(); });
$("speed").addEventListener("pointerup", () => $("speed").blur());
addEventListener("keydown", (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector(".cohesion-modal-backdrop")) return;
  if (e.code === "KeyV") show(!first);
  else if (["Space", "KeyP", "Escape"].includes(e.code) && !(e.code === "Space" && e.target.matches?.("button"))) {
    e.preventDefault();
    if (!$("over").hidden) { if (e.code === "Space") begin(); } else if (!film?.g.dead) setPaused(!paused);
  }
});

// drag to turn the room, pinch or scroll to zoom
let drag = null; const fingers = new Map();
const zoomBy = (k) => { orbit.zoom = Math.min(3, Math.max(0.6, orbit.zoom * k)); document.body.classList.toggle("is-close", orbit.zoom > 1.15); };
const spread = () => { const [a, b] = fingers.values(); return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
canvas.addEventListener("pointerdown", (e) => {
  if (first) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});
canvas.addEventListener("pointermove", (e) => {
  if (!fingers.has(e.pointerId)) return;
  const at = { x: e.clientX, y: e.clientY };
  if (fingers.size === 2) { const was = spread(); fingers.set(e.pointerId, at); zoomBy(spread() / was); return; }
  fingers.set(e.pointerId, at);
  if (drag?.id !== e.pointerId) return;
  orbit.yaw -= (at.x - drag.x) * 0.007;
  orbit.pitch = Math.min(1.45, Math.max(-1.45, orbit.pitch + (at.y - drag.y) * 0.007));
  Object.assign(drag, at); idle = 0;
});
for (const t of ["pointerup", "pointercancel"]) canvas.addEventListener(t, (e) => {
  fingers.delete(e.pointerId);
  const [rest] = fingers; drag = rest ? { id: rest[0], ...rest[1] } : null;
});
canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (!first) zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0012))); }, { passive: false });

// ---------- drawing ----------
function resize() {
  const w = document.documentElement.clientWidth, h = appHeight();
  canvas.style.width = w + "px"; canvas.style.height = h + "px";
  view.resize(w, h);
}
addEventListener("resize", resize);
/** The part of the screen between the score and the controls, or above the result after a crash, as fractions. */
function freeSpace() {
  const h = appHeight(), over = $("over"), was = over.hidden, crashed = document.body.classList.contains("is-crashed");
  if (crashed) over.hidden = false; // measure where the result will be before it shows
  const low = crashed ? over.querySelector(".k-card") : $("bar"), bottom = low.getBoundingClientRect().top || h;
  over.hidden = was;
  const top = crashed ? 0 : document.querySelector(".k-pill").getBoundingClientRect().bottom;
  return { x0: 0.03, x1: 0.97, y0: (top + 10) / h, y1: (bottom - (crashed ? 8 : 44)) / h };
}

function tick(dt) {
  const to = first && !film?.g.dead ? 0 : 1, step = dt / (calm ? 0.01 : 1.3);
  out = to > out ? Math.min(to, out + step) : Math.max(to, out - step);
  idle += dt;
  if (!drag && !calm && !paused) orbit.yaw += 0.12 * dt * Math.min(1, Math.max(0, idle - 1));
  if (!film) return;
  const { g } = film;
  if (g.dead) {
    since += dt; document.body.classList.add("is-crashed");
    if (since > 2.2 && $("over").hidden) {
      $("why").textContent = g.dead === "tail" ? "It ran into its tail" : "It ran into a wall";
      $("overScore").textContent = g.score; $("overLength").textContent = Math.round(g.length);
      $("over").hidden = false;
    }
    return;
  }
  if (paused) return;
  // through the snake's eyes it slows down in sharp turns, so you can follow them
  const want = out < 0.5 && film.points.length > 60 ? film.ease() : 1;
  pull += (want - pull) * (1 - Math.exp(-dt * speed() * (want < pull ? 14 : 5)));
  for (const e of film.move(speed() * G.SPEED * dt * pull)) { view.eat(e.at); view.burst(e.at, g.fwd); }
  if (Math.abs(g.s - told) > 30) worker.postMessage({ at: (told = g.s) });
  $("score").textContent = g.score;
  $("length").textContent = Math.round(g.length);
}

function draw(dt) {
  if (!film || film.points.length < 60) return;
  const { g } = film;
  let seen = g;
  if (!g.dead) {
    const z = film.look(), k = Math.max(0, 1 - out * 2); // the eyes settle as the view goes in
    if (k > 0) seen = Object.assign(shown, g, eyes(z, g, k));
    else seen = Object.assign(shown, g);
  } else seen = Object.assign(shown, g);
  view.render(seen, { out, dt: paused ? 0 : dt, since: g.dead ? since : Infinity, orbit, free: freeSpace(), warn: 0 });
}
let shown = {}; // the view keeps what it has drawn for as long as it gets the same object
/** Between where the snake points (0) and where the first-person view looks (1). */
function eyes(z, g, k) {
  if (k >= 1) return { fwd: z.fwd, up: z.up };
  const { unit, dot, sub } = G.vec, fwd = unit(g.fwd.map((c, i) => c * (1 - k) + z.fwd[i] * k + 1e-6)), up = g.up.map((c, i) => c * (1 - k) + z.up[i] * k);
  return { fwd, up: unit(sub(up, fwd.map((c) => c * dot(up, fwd)))) };
}

let slow = 0; // if the device can't keep up, draw fewer pixels
function watchSpeed(dt) {
  slow = dt > 1 / 40 ? slow + 1 : Math.max(0, slow - 0.5);
  if (slow > 40 && view.quality > 0.45) { view.setQuality(view.quality * 0.8); slow = 0; }
}
let last = 0;
function frame(now) {
  if (manual) return;
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
  if (raw < 0.25) watchSpeed(raw);
  tick(dt); draw(dt);
  requestAnimationFrame(frame);
}
{ const size = touch ? "1024x2048" : "2048x4096"; view.setSkin(`../skin/rings-${size}.webp`, `../skin/scale-height-${size}.webp`); }
show(false); setPaused(false); renderSpeed(); resize(); begin();
requestAnimationFrame((t) => { last = t; frame(t); });

window.watchAI = { // for tests: step by hand
  get film() { return film; }, view, get out() { return out; }, set out(v) { out = v; }, orbit,
  manual() { manual = true; }, live() { manual = false; last = performance.now(); requestAnimationFrame(frame); },
  step(dt, n = 1) { for (let i = 0; i < n; i++) tick(dt); }, draw: (dt = 0.016) => draw(dt),
};
