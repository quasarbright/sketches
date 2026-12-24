// The gym (Mike: "a gallery of everything"): every device and effect in the game, playing. The scenes are in scenes.js and each
// one plays in the real game (player.js). A tool for Mike, linked from the level list behind ?dev: to remove it, delete this folder,
// gym.check.cjs and the link in dev.js.
import { GROUPS, SCENES } from "./scenes.js?v=1798095098";
import { SOUNDS } from "./sounds.js?v=1798095098";
import { Player } from "./player.js?v=1798095098";
const $ = (id) => document.getElementById(id), root = document.documentElement;
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch {} }, kept = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
let look = root.dataset.look, muted = kept("tc:muted") === "1", open = null;

// ---------- the wall ----------
// a card's scene only runs while you can see it, and one that's far off is taken down again, so a phone copes
const cards = new Map(); // element -> { scene, player, near }
for (const g of GROUPS) {
  const id = "g-" + g.name.toLowerCase().replace(/\W+/g, "-"), sec = document.createElement("section"); sec.className = "group"; sec.id = id;
  sec.innerHTML = `<h2>${g.name}</h2><div class="cards"></div>`; $("groups").append(sec);
  const a = document.createElement("a"); a.href = "#" + id; a.textContent = g.name; a.onclick = (e) => { e.preventDefault(); sec.scrollIntoView({ behavior: "smooth" }); }; $("jump").append(a);
  for (const s of g.scenes) {
    const b = document.createElement("button"); b.className = "card"; b.dataset.id = s.id;
    b.innerHTML = `<span class="pic"></span><span class="name"></span>`; b.lastChild.textContent = s.name;
    b.onclick = () => show(s.id); sec.lastChild.append(b);
    cards.set(b, { scene: s, group: g.name, pic: b.firstChild, player: null });
  }
}
let loading = 0;
function fill() {
  for (const c of cards.values()) {
    if (loading >= 3) return;
    if (!c.seen || c.player || c.failed || open) continue;
    const p = (c.player = new Player(c.pic, { bare: true, muted: true, look })); p.play(c.scene); loading++;
    p.open(c.scene.next).catch((e) => { if (p.gone) return; console.error(c.scene.id, e); p.close(); c.failed = true; c.pic.classList.add("failed"); }).finally(() => { loading--; fill(); });
  }
}
const hold = () => { for (const c of cards.values()) c.player?.setHeld(!c.seen || !!open); };
const seen = new IntersectionObserver((list) => { for (const e of list) cards.get(e.target).seen = e.isIntersecting; hold(); fill(); }, { rootMargin: "60px" });
const near = new IntersectionObserver((list) => { for (const e of list) { const c = cards.get(e.target); if (!e.isIntersecting && c.player) { c.player.close(); c.player = null; } } }, { rootMargin: "900px" });
for (const b of cards.keys()) { seen.observe(b); near.observe(b); }
new ResizeObserver(() => root.style.setProperty("--jump-h", $("jump").offsetHeight + "px")).observe($("jump"));

$("find").oninput = () => {
  const words = $("find").value.trim().toLowerCase().split(/\s+/); let n = 0;
  for (const [b, c] of cards) { const text = `${c.group} ${c.scene.name} ${c.scene.note ?? ""}`.toLowerCase(); b.hidden = !words.every((w) => text.includes(w)); if (!b.hidden) n++; }
  document.querySelectorAll(".group").forEach((s, i) => { s.hidden = !s.querySelector(".card:not([hidden])"); $("jump").children[i].hidden = s.hidden; });
  $("none").hidden = n > 0;
};

// ---------- one scene, big ----------
// one game for the live scenes, kept for good, and one for each version that isn't live yet, made when it's needed
const stages = new Map();
let stage = null, rate = 1, paused = false;
function stageFor(next = "") {
  if (!stages.has(next)) {
    const box = document.createElement("div"); $("view").append(box);
    const p = new Player(box, { muted, look, onSound: (n) => stage === p && heard(n) }); p.box = box; p.setHeld(true); stages.set(next, p);
    p.open(next).catch((e) => { console.error(e); p.close(); stages.delete(next); box.className = "failed"; });
  }
  return stages.get(next);
}
const shownScenes = () => { const l = [...cards].filter(([b]) => !b.hidden).map(([, c]) => c.scene); return l.some((s) => s.id === open) ? l : SCENES; };
function show(id, went) { // went: the address is already there
  const s = SCENES.find((q) => q.id === id); if (!s) return;
  const first = !open; open = id; hold();
  if (first) { document.body.classList.add("open"); $("big").inert = false; $("wall").inert = true; $("b-close").focus({ preventScroll: true }); }
  $("b-group").textContent = s.group; $("b-name").textContent = s.name; $("b-note").textContent = s.next ? ["Not in the game yet.", s.note].filter(Boolean).join(" ") : s.note ?? "";
  $("b-sounds").replaceChildren(...(SOUNDS[id] ?? "").split(" ").filter(Boolean).map(chip));
  stage = stageFor(s.next);
  for (const p of stages.values()) { p.box.hidden = p !== stage; p.setHeld(p !== stage); }
  setPaused(false); stage.setRate(rate); stage.setLook(look); stage.setMuted(muted); stage.wakeSound(); stage.play(s);
  // from the wall it's a step in the browser's history, so Back returns to the wall; from scene to scene it isn't
  if (!went) first ? history.pushState({ fromWall: true }, "", "#" + id) : history.replaceState(history.state, "", "#" + id);
}
function hide(went) {
  const was = open; if (!was) return; open = null;
  for (const p of stages.values()) p.setHeld(true);
  document.body.classList.remove("open"); $("big").inert = true; $("wall").inert = false;
  if (!went) history.state?.fromWall ? history.back() : history.replaceState(null, "", location.pathname + location.search);
  const b = [...cards.keys()].find((q) => q.dataset.id === was); b.scrollIntoView({ block: "nearest" }); b.focus({ preventScroll: true });
  hold(); fill();
}
const move = (d) => { const l = shownScenes(), i = l.findIndex((s) => s.id === open); show(l[(i + d + l.length) % l.length].id); };
const NAMES = { step: "step", bump: "bump", push: "push", key: "pick up", lock: "lock", battery: "battery in", plateDown: "plate down", plateUp: "plate up", open: "door open", close: "door shut", gate: "gate", portal: "into a portal", back: "out of a portal", goal: "exit", solved: "solved", crush: "crushed", boom: "explode", crumble: "floor breaks", fall: "falling", paradox: "paradox" };
// every sound of the scene (sounds.js); one lights up whenever it plays, and plays by itself when you press it
function chip(n) {
  const b = document.createElement("button"); b.className = "btn"; b.dataset.n = n; b.textContent = NAMES[n] ?? n; b.setAttribute("aria-label", `Play the sound: ${b.textContent}`); b.onclick = () => { if (muted) setMuted(false); stage.sfx?.[n](); light(b); };
  return b;
}
function heard(n) {
  let b = $("b-sounds").querySelector(`[data-n="${n}"]`);
  if (!b) $("b-sounds").append(b = chip(n)); // a new scene that isn't in sounds.js yet
  light(b);
}
const light = (b) => { b.classList.add("now"); clearTimeout(b.off); b.off = setTimeout(() => b.classList.remove("now"), 180); };
function setPaused(p) {
  paused = p; stage?.setPaused(p);
  $("b-pause").innerHTML = p ? `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6 4l14 8-14 8z"/></svg>play` : `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M5 4h5v16H5zM14 4h5v16h-5z"/></svg>pause`;
  $("b-pause").dataset.tooltip = p ? "Play (Space)" : "Pause (Space)";
}
const frame = () => { setPaused(true); if (stage?.ready) stage.w.gym.tick(1000 / 60); };
const SPEEDS = [[1, "1×"], [.5, "½"], [.25, "¼"], [.1, "⅒"]];
for (const [r, label] of SPEEDS) { const b = document.createElement("button"); b.className = "btn"; b.textContent = label; b.setAttribute("aria-label", `${r} times the speed`); b.onclick = () => setRate(r); b.dataset.r = r; $("b-speeds").append(b); }
function setRate(r) { rate = r; stage?.setRate(r); for (const b of $("b-speeds").children) b.setAttribute("aria-pressed", String(+b.dataset.r === r)); }
$("b-close").onclick = () => hide(); $("b-prev").onclick = () => move(-1); $("b-next").onclick = () => move(1); $("b-step").onclick = frame;
const again = () => { setPaused(false); stage.play(stage.scene); }, toggle = () => setPaused(!paused);
$("b-again").onclick = again; $("b-pause").onclick = toggle;

// ---------- lights and sound, the same setting as in the game ----------
const eachPlayer = (f) => { for (const c of cards.values()) if (c.player) f(c.player); for (const p of stages.values()) f(p); };
function lookLabel() {
  const bright = look === "bright";
  for (const id of ["g-look", "b-look"]) { $(id).innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">${bright ? `<path d="M16.5 12.4A7 7 0 0 1 7.6 3.5a7 7 0 1 0 8.9 8.9z" fill="currentColor"/>` : `<circle cx="10" cy="10" r="3.6" fill="currentColor"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 1.8v2M10 16.2v2M1.8 10h2M16.2 10h2M4.2 4.2l1.4 1.4M14.4 14.4l1.4 1.4M4.2 15.8l1.4-1.4M14.4 5.6l1.4-1.4"/></g>`}</svg>`; $(id).dataset.tooltip = bright ? "Lights off (L)" : "Lights on (L)"; $(id).setAttribute("aria-label", bright ? "Lights off" : "Lights on"); }
}
function flip() { look = root.dataset.look = look === "bright" ? "dark" : "bright"; keep("tc:look", look); eachPlayer((p) => p.setLook(look)); lookLabel(); }
$("g-look").onclick = $("b-look").onclick = flip;
function setMuted(m) {
  muted = m; keep("tc:muted", m ? "1" : "0"); for (const p of stages.values()) p.setMuted(m);
  $("b-mute").innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3 7h3l4-4v14l-4-4H3z" fill="currentColor"/>${m ? `<path d="M13 7l5 6M18 7l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>` : `<path d="M13 7a4 4 0 0 1 0 6M15.5 4.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>`}</svg>`;
  $("b-mute").dataset.tooltip = m ? "Sound off (M)" : "Sound on (M)"; $("b-mute").setAttribute("aria-label", m ? "Sound off" : "Sound on");
}
$("b-mute").onclick = () => setMuted(!muted);
// any press may be the one that lets the page make sound
for (const ev of ["click", "keydown"]) addEventListener(ev, () => stage?.wakeSound(), true);

addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("input")) return;
  const k = e.key.toLowerCase();
  if (k === "l") return flip();
  if (!open) return;
  if (k === "." && e.repeat) return frame();
  const run = { escape: () => hide(), arrowleft: () => move(-1), arrowright: () => move(1), " ": toggle, ".": frame, r: again, m: () => setMuted(!muted), 1: () => setRate(1), 2: () => setRate(.5), 3: () => setRate(.25), 4: () => setRate(.1) }[k];
  if (!run || e.repeat) return;
  if (k === " ") document.activeElement?.blur(); // or the button it's on would be pressed too
  e.preventDefault(); run();
});
// a clicked button lets go of the keyboard
$("big").addEventListener("click", (e) => { if (e.detail > 0) e.target.closest("button")?.blur(); });
addEventListener("popstate", () => { const id = location.hash.slice(1); SCENES.some((s) => s.id === id) ? id !== open && show(id, true) : hide(true); });

lookLabel(); setMuted(muted); setRate(1);
stage = stageFor(); // so it's ready before the first click
if (location.hash) show(location.hash.slice(1), true);
window.__gym = { SCENES, cards, stages, show, hide, get stage() { return stage; }, Player };
