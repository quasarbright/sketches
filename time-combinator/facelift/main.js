// made by build.py from ../main.js; don't edit by hand
import { parseLevel, levelToText, checkLevel, simulate, newGame, liveSim, press, POWER, FOREVER, DIRS } from "./engine.js";
import { sfx, isMuted, setMuted } from "./sound.js";
import { LEVELS } from "./levels.js";

import { K, LOOK_ID, tile, self, badge, tag, through, world, doorTop, tagged, wallClock, clockOf, extentOf, CHEST_T, STAND, headlight, fate, NEW } from "./skins.js";
import { cables } from "./wires.js";
// ---------- look ----------
// it's one life, so your color drifts a little with every step you take: a past self is just an
// earlier hue of you. step = presses before this stretch of your life + presses into it
const HUE0 = 195, HUE_STEP = 5;
const lifeOffset = (k) => { let n = 0; for (let j = 0; j < k; j++) n += S.game?.tapes[j]?.length ?? 0; return n; };
// the hue swings between sky blue and violet and back, so you never drift into the reds and
// oranges that mean danger and keys
const HUE_SPAN = 105;
// clothes run from blue through purple and pink toward orange, fastest at first, and never come back round
const hueOf = (step) => NEW ? 200 + step * 3.6 : 200 + 200 * (1 - Math.exp(-step / 20));
const hueColor = (step, a = 1) => { const h = hueOf(step); return `hsla(${h}, ${K.light ? "75%, 50%" : "85%, 74%"}, ${a})`; };
const colorAt = (k, local = 0) => hueColor(lifeOffset(k) + local);
const colorOf = (k) => colorAt(k, 0);
const aged = (c) => {
  const b = S.anim?.before?.copies[c.k], now = c.local ?? 0; if (!b?.here || b.local == null) return lifeOffset(c.k) + now;
  return lifeOffset(c.k) + now + (b.local - now) * (1 - Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur));
};
const C = {
  bg: "#0c0d18", floor: "#171a31", floorAlt: "#151829", grid: "#1e2240",
  wall: "#2a2f55", wallTop: "#3b4277", wallEdge: "#20244a",
  portal: "#a78bfa", key: "#ffd166", goal: "#5fd08a", plate: "#4a5185", door: "#8d93c4",
  danger: "#e0556b", nudge: "#ffd166", text: "#e6e8ef", muted: "#8a8fa3",
  // everything that opens doors, and the doors, share one teal so you can see what opens what
  batt: "#8be36b", battDark: "#2e6b2a",
  teal: "#4fd1c5", tealMid: "#2f7d82", tealDark: "#1d4a52", tealShadow: "#0f2a30", tealPale: "#d8f5f1",
  gold: "#ffd166", goldDark: "#a8781a", goldHi: "#fff1c2",
  crate: "#a07a55", crateDark: "#5a3c24", crateHi: "#c39a70",
  gate: "#c9cbe0", belt: "#8a90c8", gateDark: "#4a4e78",
};
Object.assign(C, { ...(K.light ? { key: "#6b4300" } : {}), portal: K.cp, goal: K.goal, danger: K.danger, text: K.ink, muted: K.muted });
// the two colors of things that open doors: a plate, lock or socket opens only doors of its own color
// `hi` is the shine on a plate: about 1.45 times as bright as `mid` in every color.
// `lit` is the body of a lock or socket that is on, where `main` is too close to `mid` to show it
const PAL = K ? K.sets : [
  { main: C.teal, mid: C.tealMid, dark: C.tealDark, shadow: C.tealShadow, pale: C.tealPale, hi: "#3f9a9c", paleHi: "#eafffb" },
  { main: "#6f8dff", mid: "#5670dc", dark: "#1f2c72", shadow: "#0e1538", pale: "#dfe6ff", hi: "#768ef2", lit: "#9db4ff", paleHi: "#f1f4ff" },
  // battery doors and the battery cells in the walls that run them
  { main: C.batt, mid: "#4c9a3c", dark: C.battDark, shadow: "#14310f", pale: "#e2f8d8", hi: "#6cc153", paleHi: "#f2fff0" },
];

// ---------- state ----------
const $ = (id) => document.getElementById(id);
const board = $("board"), bctx = board.getContext("2d");
let view3 = null, up3 = null; // up3: what stands up this frame, while the 3D view is on
if (["tilt", "iso"].includes(new URLSearchParams(location.search).get("view"))) import("./view3d.js").then((m) => { view3 = m.make(board); window.__view3 = view3; });
const tl = $("timeline"), tctx = tl.getContext("2d");
const S = {
  levelId: null, name: "", hintText: "", L: null, playable: false,
  game: null, hist: [],
  mode: "play", // play | paradox | fail | solved
  settle: null, redo: [], tried: null,
  viewTurn: null, replay: null,
  editing: false, tool: "move", lockN: 1,
  anim: null, flashes: [], lastShown: null,
  solved: new Set(JSON.parse(localStorage.getItem("tcf:solved") || "[]")),
};
let cache = { game: null };

function derived() {
  if (cache.game === S.game && cache.L === S.L) return cache;
  const L = S.L, g = S.game;
  const live = liveSim(L, g);
  // where the ghosts went last time the timeline settled, to show when you've knocked one off course
  const expected = g.live > 0 ? simulate(L, g.tapes.slice(0, g.live), g.arrivals.slice(0, g.live - 1)) : null;
  // where the ghosts will go if you stand still from here
  const tapes = g.tapes.map((t, k) => (k === g.live ? t.concat(Array(80).fill("wait")) : t));
  const forecast = simulate(L, tapes.slice(0, g.live + 1), g.arrivals, { live: g.live });
  cache = { game: g, L, live, expected, forecast };
  return cache;
}

// ---------- levels ----------
// where a level sits: its chapter (from 1) and its place in the chapter (from 1), for "2-3"
const CHAPTERS = [...new Set(LEVELS.map((l) => l.chapter))];
function levelNumber(id) {
  const lv = LEVELS.find((l) => l.id === id);
  if (!lv) return "";
  const c = CHAPTERS.indexOf(lv.chapter);
  return `${c + 1}-${LEVELS.filter((l) => l.chapter === lv.chapter).indexOf(lv) + 1}`;
}
// every level is open to everyone for now (Mike 12-21). To go back to unlocking one at a time, set
// this to false; ?all still opens everything then
const ALL_OPEN = true;
const UNLOCK_ALL = ALL_OPEN || new URLSearchParams(location.search).has("all");
// a level opens once the one before it is solved
const isOpen = (i) => UNLOCK_ALL || i === 0 || S.solved.has(LEVELS[i - 1].id) || S.solved.has(LEVELS[i].id);
const firstUnsolved = () => LEVELS.find((l) => !S.solved.has(l.id)) || LEVELS[LEVELS.length - 1];

// Built-in levels can be edited. Your version is kept in this browser (level id -> its text) and is
// what you play from then on; levels.js still has the original.
const EDITS = JSON.parse(localStorage.getItem("tcf:edits") || "{}");
const builtIn = (id = S.levelId) => LEVELS.find((l) => l.id === id);
const original = (lv) => levelToText(parseLevel(lv.map));
const isEdited = (id = S.levelId) => { const lv = builtIn(id); return !!lv && EDITS[id] != null && EDITS[id] !== original(lv); };
const mapOf = (lv) => (isEdited(lv.id) ? EDITS[lv.id] : lv.map);
function storeEdit(id, text) {
  if (text === original(builtIn(id))) { delete EDITS[id]; delete EDIT_BASE[id]; } else { EDITS[id] = text; EDIT_BASE[id] = original(builtIn(id)); }
  saveEdits();
}
function saveEdits() {
  localStorage.setItem("tcf:edits", JSON.stringify(EDITS));
  localStorage.setItem("tcf:edit-base", JSON.stringify(EDIT_BASE));
}
// When the game's own version of a level changes, a version you made from the old one mustn't hide it:
// it's set aside in tc:edits-old. EDIT_BASE is what each edit was made from. Edits older than that
// record have none; Paperweight and Stand-in are the levels that had changed by then.
const EDIT_BASE = JSON.parse(localStorage.getItem("tcf:edit-base") || "{}");
function setAsideOldEdits() {
  const old = JSON.parse(localStorage.getItem("tcf:edits-old") || "{}");
  for (const id of Object.keys(EDITS)) {
    const lv = builtIn(id);
    if (!lv) continue;
    if (EDIT_BASE[id] ? EDIT_BASE[id] !== original(lv) : ["paperweight", "stand-in"].includes(id)) {
      old[id] = EDITS[id]; delete EDITS[id]; delete EDIT_BASE[id];
    } else EDIT_BASE[id] = original(lv);
  }
  localStorage.setItem("tcf:edits-old", JSON.stringify(old));
  saveEdits();
}
if (Object.keys(EDITS).length) setAsideOldEdits();

function loadLevel(id, text, name) {
  S.levelId = id; S.name = name; S.hintText = "";
  S.L = parseLevel(text);
  S.playable = checkLevel(S.L).length === 0;
  restart();
  $("level-num").textContent = levelNumber(id);
  $("level-name").textContent = name;
  document.title = `${name} · Time Combinator`;
  $("v-size").textContent = `${S.L.w} × ${S.L.h}`;
  S.sel = null; showEditButtons();
  Object.assign(watch, { shown: 0, from: 0, to: 0 }); // a new level starts at t=0: nothing to rewind
}
function playLevel(lv) {
  if (S.editing) setEditing(false, true);
  hashSeq++; // drop a link that's still being packed
  history.replaceState(null, "", location.pathname + location.search);
  loadLevel(lv.id, mapOf(lv), lv.name);
  showScreen(null);
}

// ---------- menus ----------
function showScreen(name) {
  if (name && S.editing) setEditing(false, true);
  S.screen = name;
  $("title-screen").hidden = name !== "title";
  $("levels-screen").hidden = name !== "levels";
  if (name === "levels") renderLevelSelect();
  if (name === "title") $("t-play").textContent = S.solved.size ? "continue" : "play";
  document.body.classList.toggle("on-title", name === "title"); document.body.classList.toggle("on-levels", name === "levels");
  if (name) startDemo();
}
// behind the menus, the board plays a solved level's loop
function startDemo() {
  if (S.replay && S.mode === "solved") return;
  // the last level you solved, as long as it goes through a portal: just walking to the flag isn't a loop
  const mine = S.solved.has(S.levelId) && LEVELS.find((l) => l.id === S.levelId && l.solution?.length > 1);
  const lv = mine || LEVELS.find((l) => l.id === "two-plates");
  if (!lv.solution) return;
  loadLevel(lv.id, lv.map, lv.name);
  let g = S.game, last = null;
  for (const tape of lv.solution) for (const a of tape) { const r = press(S.L, g, a); g = r.game; if (r.event) last = r.event; }
  if (!g.solved) return;
  S.game = g; S.mode = "solved"; S.settle = g.solved; S.replay = { t0: performance.now(), laps: 0 };
}
function renderLevelSelect() {
  const box = $("chapters");
  box.replaceChildren();
  const next = firstUnsolved();
  CHAPTERS.forEach((ch, c) => {
    const sec = document.createElement("section");
    sec.className = "tc-chapter";
    sec.innerHTML = `<h3><b>${c + 1}</b>${ch}</h3><div class="tc-grid"></div>`;
    const grid = sec.querySelector(".tc-grid");
    LEVELS.forEach((lv, i) => {
      if (lv.chapter !== ch) return;
      const b = document.createElement("button");
      const open = isOpen(i), solved = S.solved.has(lv.id);
      b.className = "tc-lv" + (lv.id === next.id && !solved ? " is-next" : "");
      b.disabled = !open;
      b.innerHTML = `<canvas></canvas><span class="tc-lv-name"><span class="tc-num">${levelNumber(lv.id)}</span>${open ? lv.name : "?"}${solved ? '<span class="tick">✓</span>' : open ? "" : '<span class="lock">🔒&#xFE0E;</span>'}</span>${isEdited(lv.id) ? '<span class="tc-edited">edited</span>' : ""}`;
      b.onclick = () => playLevel(lv);
      grid.appendChild(b);
      requestAnimationFrame(() => drawThumb(b.querySelector("canvas"), parseLevel(mapOf(lv))));
    });
    box.appendChild(sec);
  });
  $("progress").textContent = `${LEVELS.filter((l) => S.solved.has(l.id)).length} / ${LEVELS.length}`;
}
// a level's map, small, for its card
function drawThumb(cv, L) {
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (!r.width) return;
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const ctx = cv.getContext("2d");
  const s = Math.min(r.width / L.w, r.height / L.h);
  ctx.setTransform(dpr, 0, 0, dpr, (r.width - s * L.w) / 2 * dpr, (r.height - s * L.h) / 2 * dpr);
  if (LOOK_ID === "lab") { const k = L.h / (L.h + .7); ctx.translate(L.w * s * (1 - k) / 2, 0); ctx.scale(k, k); } // room for the wall under the last row
  else { ctx.beginPath(); ctx.roundRect(0, 0, L.w * s, L.h * s, 6); ctx.clip(); }
  world(ctx, L, s, 0, 0, LOOK_ID === "lab" ? { x0: -1, y0: 0, x1: L.w + 1, y1: L.h + 1 } : { x0: 0, y0: 0, x1: L.w, y1: L.h });
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const i = y * L.w + x, t = L.tiles[i];
    drawTile(ctx, t, x * s, y * s, s, { col: L.color?.[i], n: 1, tlabel: "", left: 99, dir: L.belt?.[i], icon: true, power: Math.max(0, L.gateT?.[i] ?? 0), max: L.gateT?.[i] });
    if (L.keys[i]) drawTile(ctx, "key", x * s, y * s, s);
    if (L.batts[i]) drawTile(ctx, "battery", x * s, y * s, s, { power: L.batts[i] });
    if (i === L.start) drawCopy(ctx, { k: 0, local: 0, face: "down", keys: 0, batts: 0 }, x * s, y * s, s, { alpha: 1, noAge: true });
  }
  for (const i of L.crates || []) drawTile(ctx, "crate", (i % L.w) * s, Math.floor(i / L.w) * s, s);
}

function restart(keepHistory = false) {
  if (keepHistory && S.game && (S.game.live > 0 || S.game.tapes[0].length)) S.hist.push(S.game);
  else if (!keepHistory) { S.hist = []; S.redo = []; }
  S.game = newGame(S.L); S.mode = "play"; S.settle = null;
  S.viewTurn = null; S.replay = null; S.anim = null; S.lastShown = null; S.flashes = [];
  hideCard(); updateHint();
}
// A level in a link: the map text deflated and written in base64url, behind "#z=". Old "#map="
// links (the plain text) still open.
async function packLevel(text) {
  const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  let bin = ""; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function unpackLevel(code) {
  const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
}
let hashSeq = 0;
function setLevelHash(text) {
  const n = ++hashSeq;
  packLevel(text).then((z) => { if (n === hashSeq) history.replaceState(null, "", "#z=" + z); }).catch(() => {});
}
async function levelFromHash() {
  const z = location.hash.match(/z=([A-Za-z0-9_-]+)/);
  if (z) { try { return await unpackLevel(z[1]); } catch { return null; } }
  const m = location.hash.match(/map=([^&]+)/);
  if (!m) return null;
  return decodeURIComponent(m[1]).replace(/\//g, "\n");
}
// ---------- playing ----------
const PLAY_KEYS = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right", " ": "wait", ".": "wait",
  z: "undo", Backspace: "undo", r: "restart",
};

function act(a) {
  if (a === "undo") return undo();
  if (a === "redo") return redo();
  if (!redoing) S.redo = [];
  if (a === "restart") return restart(true);
  if (a === "next") { const n = nextLevel(); if (n && S.mode === "solved") playLevel(n); return; }
  if (!S.playable || S.editing) return;
  // rewound on the timeline: a move undoes back to that turn, then moves from there (Mike)
  if (S.viewTurn != null && !S.replay && !rewindTo(S.viewTurn)) return comeBack();
  if (S.mode !== "play") return; // a result card is up: undo first
  hideCard();
  S.viewTurn = null; S.replay = null;
  const before = shownFrame();
  const r = press(S.L, S.game, a);
  S.tried = a;
  if (!r.event) {
    S.hist.push(S.game); S.game = r.game;
    showStep(before, shownFrame(), shownSim());
  } else if (r.event.type === "dead") {
    // a door closed on you: the run is over, undo to try again
    S.mode = "fail"; S.settle = { reason: "crushed", sim: r.event.sim, rounds: [[]] };
    showStep(before, shownFrame(), r.event.sim);
    const me = r.event.sim.frames.at(-1)?.copies[S.game.live], what = me && S.L.tiles[me.pos] === "gate" ? "gate" : "door";
    card("bad", `<h2>Crushed</h2><p>The ${what} closed while you were standing in it.</p>`,
      DEAD_END);
  } else if (r.event.type === "loop") {
    const s = r.event.settle;
    if (s.ok) {
      S.hist.push(S.game); S.game = r.game;
      showStep(before, shownFrame(), s.sim);
      if (s.rounds.length > 1) showShift(s);
    } else showFailure(s, r.game, before);
  } else if (r.event.type === "goal") {
    const s = r.event.settle;
    if (s.ok) {
      S.hist.push(S.game); S.game = r.game; S.mode = "solved"; S.settle = s;
      // an edited level might be easier, so solving it doesn't tick the real one
      if (S.levelId !== "custom" && !isEdited()) { S.solved.add(S.levelId); localStorage.setItem("tcf:solved", JSON.stringify([...S.solved])); }
      showStep(before, shownFrame(), s.sim);
      showSolved(s);
    } else showFailure(s, r.game, before);
  }
  updateHint();
}

// what you can do about being crushed or a paradox (Mike: undo and restart, not just undo)
const DEAD_END = [{ label: "undo", primary: true, run: () => undo() }, { label: "restart", run: () => restart(true) }, { label: "look", run: () => hideCard() }];
const liveTurn = () => derived().live.frames.length - 1;
// back to turn t of this stretch of you, dropping what came after. False if there's nothing to drop
// in a level you've finished
function rewindTo(t) {
  if (S.mode !== "play" && t >= liveTurn() && S.mode === "solved") return false;
  if (S.mode !== "play") { S.mode = "play"; S.settle = null; hideCard(); }
  const live = S.game.live;
  while (liveTurn() > t && S.hist.length && S.hist.at(-1).live === live) S.game = S.hist.pop();
  S.viewTurn = null; S.anim = null;
  return true;
}
let redoing = false;
function redo() {
  if (!S.redo.length) return;
  redoing = true;
  try { S.viewTurn = null; act(S.redo.pop()); } finally { redoing = false; }
}
function undo() {
  S.replay = null; S.viewTurn = null;
  if (S.mode === "paradox" || S.mode === "fail") {
    S.redo.push(S.tried); S.mode = "play"; S.settle = null; hideCard(); updateHint(); return; }
  if (!S.hist.length) return;
  if (S.mode === "solved") { S.mode = "play"; S.settle = null; hideCard(); }
  const before = shownFrame();
  const prev = S.hist.pop(), now = S.game;
  // the press that got from there to here: an earlier restart, or the last one on that stretch's tape
  S.redo.push(now.live === 0 && !now.tapes[0].length ? "restart" : now.tapes[prev.live].at(-1));
  const sameLife = prev.live === S.game.live && prev.tapes[prev.live].length === S.game.tapes[S.game.live].length - 1;
  S.game = prev;
  if (sameLife) showStep(before, shownFrame(), null); else S.anim = null;
  hideCard(); updateHint();
}

// ---------- what's on screen ----------
function shownSim() {
  if (S.mode === "paradox") return S.settle.sims[(S.replay?.laps ?? 0) % S.settle.sims.length];
  if ((S.mode === "fail" || S.mode === "solved") && S.settle) return S.settle.sim;
  if (S.viewTurn != null && S.mode === "play") return derived().forecast;
  return derived().live;
}
function shownTurn(sim) {
  if (S.viewTurn != null) return Math.min(S.viewTurn, sim.frames.length - 1);
  if (S.mode === "play") return sim.frames.length - 1;
  return liveEndTurn(sim);
}
// in a settled timeline, the turn you'd reached when it was checked
function liveEndTurn(sim) {
  const me = sim.copies[S.game.live];
  if (me && me.goal >= 0) return Math.min(me.goal, sim.frames.length - 1);
  if (me && me.dead >= 0) return Math.min(me.dead, sim.frames.length - 1);
  return Math.min(derived().live.frames.length - 1, sim.frames.length - 1);
}
function shownFrame() {
  if (!S.L) return null;
  const sim = shownSim();
  return sim.frames[shownTurn(sim)] || null;
}
// ONE way to go from the frame on screen to the next, used by live play and the replay alike
// (Mike: "we should just be using the same code"). It sets up the slide from `before` to `after`
// and the effects that the change between them calls for. `sim` is the timeline `after` belongs
// to. When `after` is an earlier turn (a jump back to t=0), whoever stepped into a portal on that
// last step slides onto it as the copy that comes back out of it, and everyone else cuts.
const STEP_MS = 150; let lastAct = 0;
S.beat = { on: 0, fill: 60, open: 80 };
// how far a blocked move nudges in: two selves (or a self and a crate) heading for the same empty
// square go until they touch, about .62 of a tile from opposite sides and .3 from the side
// (bodies are .72 wide); against a wall or a door it's a small .18 knock
function bumpReach(c, b, before, after) {
  if (!c.clash || !DIRS[c.act]) return .18;
  const [dx, dy] = DIRS[c.act];
  for (const o of after.copies) {
    if (o === c || !o.clash || !DIRS[o.act]) continue;
    const [ox, oy] = DIRS[o.act], ob = before.copies[o.k];
    if (!ob?.here) continue;
    const L = S.L, tx = b.pos % L.w + dx, ty = Math.floor(b.pos / L.w) + dy;
    if (ob.pos % L.w + ox !== tx || Math.floor(ob.pos / L.w) + oy !== ty) continue;
    return ox === -dx && oy === -dy ? .62 : .3;
  }
  return .3;
}
function showStep(before, after, sim) {
  if (!before || !after) { S.anim = null; return; }
  const now = performance.now(), L = S.L;
  // a jump back to t=0 (the replay wrapping, or you stepping into a portal); undo passes no sim
  const wrap = !!sim && after.t < before.t;
  const moves = [];
  const handedOff = new Set();
  if (wrap) sim.copies.forEach((c) => {
    // whoever stepped into a portal on that last step: if the copy that comes back out of it is on
    // the board at t=0, the slide carries straight into it; otherwise they slide in and vanish
    const b = before.copies[c.k];
    if (c.gone !== before.t + 1 || !b?.here) return;
    const next = after.copies[c.k + 1];
    if (next?.here) handedOff.add(c.k + 1), moves.push({ c: next, from: b.pos, to: next.pos });
    else moves.push({ c: b, from: b.pos, to: L.pins[c.via] ?? b.pos, leaving: true });
  });
  after.copies.forEach((c) => {
    if (handedOff.has(c.k)) return;
    const b = before.copies[c.k];
    if (c.here) {
      // same timeline: slide from where it was; a jump back cuts; someone new fades in
      if (wrap) moves.push({ c, from: c.pos, to: c.pos });
      // a move that's blocked (a wall, a shut door, a crate with no room, someone in the way)
      // nudges toward what stopped it and springs back; two heading for the same square go far enough
      // in to meet in the middle. Walking against a belt gets a bit further, then it carries you back
      else if (b?.here) moves.push({ c, from: b.pos, to: c.pos, bump: (c.failed || c.strain) && b.pos === c.pos && DIRS[c.act] ? DIRS[c.act] : null, reach: c.strain ? .34 : bumpReach(c, b, before, after) });
      else moves.push({ c, from: c.pos, to: c.pos, fadeIn: true });
    } else if (!wrap && b?.here && (c.gone || c.done || c.dead)) {
      // leaving the board, into a portal, onto the goal or under a door: slide there, then gone
      moves.push({ c, from: b.pos, to: c.pos, leaving: true });
    }
  });
  // crates slide too; a jump back puts them straight back where they start
  const colorAtTile = (i) => Math.max(0, L.color[i] ?? 0);
  if (!wrap) for (const m of moves) if (m.from !== m.to && L.tiles[m.to] === "door" && after.open?.[colorAtTile(m.to)] && !before.open?.[colorAtTile(m.to)]) m.late = true;
  const crates = (after.crates || []).map((to, i) => ({ from: wrap ? to : before.crates?.[i] ?? to, to }));
  const rolling = !!S.replay || now - lastAct < HOLD_MS * 1.3, dur = S.replay ? REPLAY_TURN : rolling ? HOLD_MS : 210;
  if (!S.replay) lastAct = now;
  S.anim = { moves, crates, t0: now, dur, rolling, before: wrap ? null : before };
  // the light starts as the wheel touches the edge of the plate, and the door is up before the next step
  const c0 = wrap ? 0 : rolling ? .58 : .38; S.beat = { on: now + dur * c0, fill: dur * (rolling ? .16 : .2), open: dur * (rolling ? .2 : .3) };
  if (sim) stepSounds(before, after, wrap);
  // effects land when the slide does: the pulse as you come out, not while you're still stepping in
  const at = now + dur;
  after.copies.forEach((c, i) => {
    const b = before.copies[i];
    // coming out of a portal: a pulse on it
    if (c.here && c.exit >= 0 && !(b && b.here && !wrap)) S.flashes.push({ at, pos: c.exit });
    // reaching the goal: a green flash as your timeline ends
    if (c.done && !b?.done) S.flashes.push({ at, pos: c.pos, color: C.goal });
    // a door closing on someone: a red flash and a squash
    if (c.dead && !b?.dead) S.flashes.push({ at, pos: c.pos, color: C.danger, squash: colorAt(c.k, c.local) });
  });
  // a portal used up: a ring closing in on it as it seals, so you see it works once
  if (!wrap) (after.sealed || []).forEach((on, p) => { if (on && !before.sealed?.[p]) S.flashes.push({ at, pos: S.L.pins[p], seal: true }); });
}

// what you hear for a step: the same for live play and the replay, like everything else in showStep
function stepSounds(before, after, wrap) {
  if (S.screen) return; // the loop behind the title and level select plays silently (Mike)
  // a lap of the replay: heard only if someone really comes out of a portal at t=0
  if (wrap) { if (after.copies.some((c, i) => i > 0 && c.here)) sfx.back(); return; }
  const L = S.L, land = (f) => setTimeout(() => { if (!S.screen) f(); }, STEP_MS * .8);
  const live = after.copies[S.game.live];
  if (after.copies.some((c, i) => c.here && before.copies[i]?.here && (c.pos !== before.copies[i].pos || c.strain))) sfx.step();
  // a bump: your own press that did nothing, or two of you (or a crate) heading for the same square
  if ((live?.failed && S.replay == null) || after.copies.some((c) => c.clash)) sfx.bump();
  if (after.copies.some((c) => c.nudged) || (after.crates || []).some((p, i) => p !== before.crates?.[i])) sfx.push();
  // plates: something landing on one clicks it down, the last thing leaving lets it up
  const onPlate = (f) => { const on = new Set(); for (const c of f.copies) if (c.here && L.tiles[c.pos] === "plate") on.add(c.pos); for (const p of f.crates || []) if (L.tiles[p] === "plate") on.add(p); return on; };
  const was = onPlate(before), now = onPlate(after);
  if ([...now].some((p) => !was.has(p))) land(sfx.plateDown);
  else if ([...was].some((p) => !now.has(p))) land(sfx.plateUp);
  if (after.copies.some((c, i) => before.copies[i] && c.keys > before.copies[i].keys) || after.copies.some((c, i) => before.copies[i] && c.batts > before.copies[i].batts)) land(sfx.key);
  if (after.keys.some((k, i) => L.tiles[i] === "lock" && k !== before.keys[i])) land(sfx.lock);
  if (after.power.some((p, i) => p > (before.power[i] || 0) + 1)) land(sfx.battery);
  if (after.open.some((o, c) => o && !before.open[c])) land(sfx.open);
  else if (after.open.some((o, c) => !o && before.open[c])) land(sfx.close);
  if (L.gateT?.some((n) => n === after.t)) land(sfx.gate);
  if (after.copies.some((c, i) => c.gone && !before.copies[i]?.gone)) land(sfx.portal);
  if (after.copies.some((c, i) => c.done && !before.copies[i]?.done)) land(sfx.goal);
  if (after.copies.some((c, i) => c.dead && !before.copies[i]?.dead)) land(sfx.crush);
}

// ---------- cards ----------
let cardFade = 0;
function hideCard() { clearTimeout(cardFade); $("card").classList.remove("fading"); $("card").hidden = true; }
// fade the card out, leaving whatever is behind it (the replay) playing
function fadeCard() { const el = $("card"); el.classList.add("fading"); clearTimeout(cardFade); cardFade = setTimeout(hideCard, 250); }
function card(cls, html, buttons) {
  const el = $("card");
  clearTimeout(cardFade);
  el.className = "tc-card " + cls;
  el.innerHTML = html + `<div class="btn-row">${buttons.map((b, i) => `<button class="btn ${b.primary ? "btn-primary" : ""}" data-i="${i}">${b.label}</button>`).join("")}</div>`;
  el.querySelectorAll("button").forEach((btn) => (btn.onclick = () => buttons[+btn.dataset.i].run()));
  el.hidden = false;
}
// it's all one life: earlier stretches of it are "your past self", numbered only when there are several
const pastCount = () => Math.max(S.game.live, S.settle?.sim?.copies?.length ? S.settle.sim.copies.length - 1 : 0);
const lifeName = (k) => (k >= S.game.live && S.mode !== "solved" ? "you" : pastCount() <= 1 ? "your past self" : `your past self #${k + 1}`);
const LifeName = (k) => { const n = lifeName(k); return n[0].toUpperCase() + n.slice(1); };
function showShift(s) {
  card("", `<h2>The timeline shifted</h2><p>What you played wasn't consistent, so it settled into a version that is. You're playing in that one.</p>`,
    [{ label: "ok", primary: true, run: hideCard }]);
}
// You finished (or went into a portal) in a timeline that can't hold. Nothing interrupts you before
// that (Mike). The loop plays again in red, stops for a moment where the timeline breaks, and carries
// on from there. S.settle.breaks says where: { turn, copy, ref }, `ref` being the timeline that copy was
// supposed to follow
function showFailure(s, attempted, before) {
  setTimeout(sfx.paradox, STEP_MS);
  const L = S.L, a = liveSim(L, attempted), d = derived();
  let k = s.copy ?? 0, sims = [s.sim], refs, line;
  if (s.reason === "cycle") {
    // it flips between versions forever, so each lap plays the next one
    k = s.cycle[0].findIndex((c, i) => JSON.stringify(c) !== JSON.stringify(s.cycle[1 % s.cycle.length][i]));
    if (k < 0) k = 0;
    // start with a version where you did come back, and got in the way
    const first = Math.max(0, s.cycle.findIndex((c) => c[k]));
    sims = s.cycle.map((_, i) => simulate(L, attempted.tapes, s.cycle[(first + i) % s.cycle.length]));
    refs = sims.map((_, i) => sims[(i + 1) % sims.length]);
    line = s.cycle.some((c) => !c[k]) ? `${LifeName(k)} misses the portal, so you could never have come back.`
      : `${LifeName(k)} does something different every time round, so the loop never settles.`;
  } else {
    // where it was meant to go: what it did last time the loop held, or for you, what you just played
    refs = [k < S.game.live && d.expected ? d.expected : a];
    line = s.reason === "vanish" ? (s.sim?.copies[k]?.dead >= 0 ? `A door closes on ${lifeName(k)}, so you could never have come back.` : `${LifeName(k)} never ${k >= S.game.live ? "reach" : "reaches"} the portal, so you could never have come back.`)
      : s.reason === "nogoal" ? "Next time round the loop, you don't make it to the flag."
      : s.reason === "stuck" ? "Someone never leaves the portal, so you could never have come out of it."
      : "The loop comes out different every time round, so it never settles.";
  }
  const breaks = sims.map((sim, i) => ({ turn: firstDifference(sim, refs[i], k), copy: k, ref: refs[i] }));
  S.mode = "paradox"; S.settle = { ...s, sims, sim: sims[0], breaks };
  if (before) showStep(before, a.frames.at(-1), a);
  const run = S.settle;
  setTimeout(() => { if (S.settle === run && !S.replay && S.viewTurn == null) { S.viewTurn = 0; S.anim = null; S.replay = { t0: performance.now(), laps: 0 }; updateHint(); } }, STEP_MS + 350);
  card("bad paradox", `<h2>Paradox</h2><p>${line}</p>`, DEAD_END);
}
// the first turn where copy k isn't where it was in `ref`, or isn't carrying the same thing
function firstDifference(sim, ref, k) {
  const at = (f) => { const c = f?.copies[k]; return c ? [c.here, c.here && c.pos, c.gone, c.keys, c.batts].join() : ""; };
  const n = Math.min(sim.frames.length, ref.frames.length);
  for (let t = 0; t < n; t++) if (at(sim.frames[t]) !== at(ref.frames[t])) return t;
  return Math.max(0, n - 1);
}
// the level after this one, if there is one (none for your own levels)
function nextLevel() { const i = LEVELS.findIndex((l) => l.id === S.levelId); return i >= 0 ? LEVELS[i + 1] : null; }
function showSolved(s) {
  setTimeout(sfx.solved, STEP_MS);
  const i = LEVELS.findIndex((l) => l.id === S.levelId);
  const next = i >= 0 ? LEVELS[i + 1] : null;
  const allDone = LEVELS.every((l) => S.solved.has(l.id));
  // the replay carries on behind the card from the turn you finished on; "hide" just gets the
  // card out of the way. With turns still to come it follows straight on from your last step; if you
  // finished on the last one, the goal flash lands before it jumps back to t=0
  const g0 = S.game;
  const more = liveEndTurn(S.settle.sim) < loopEnd(S.settle.sim);
  setTimeout(() => { if (S.game === g0 && S.mode === "solved" && !S.replay && S.viewTurn == null) startReplay(); }, STEP_MS + (more ? 0 : 500));
  const watch = { label: "hide", run: () => { fadeCard(); if (!S.replay) startReplay(); } };
  const levels = { label: "levels", run: () => showScreen("levels") };
  if (S.levelId === "custom") return card("good", `<h2>Solved</h2>`, [{ ...watch, primary: true }, { label: "edit", run: () => setEditing(true) }]);
  if (isEdited()) {
    const edit = { label: "edit", run: () => setEditing(true) };
    return card("good", `<h2>Solved</h2>`, next ? [{ label: "next level", primary: true, run: () => playLevel(next) }, watch, edit] : [{ ...watch, primary: true }, edit, levels]);
  }
  if (!next && allDone) {
    return card("good", `<h2>That's every level</h2><p>Thanks for playing. The level editor on the title screen has every piece in the game, if you want to make your own.</p>`,
      [{ ...watch, primary: true }, levels]);
  }
  if (!next) return card("good", `<h2>Solved</h2>`, [{ ...levels, primary: true }, watch]);
  card("good", `<h2>Solved</h2>`, [{ label: "next level", primary: true, run: () => playLevel(next) }, watch, levels]);
}

// ---------- hint line ----------
// The hint's text changes as you play. So the board doesn't jump when it wraps onto more or fewer
// lines, the line keeps the height of the tallest text it can show in this level at this width.
let hintRoom = { key: null, h: 0 };
function hintHeight(html) {
  const h = $("hint");
  let probe = $("hint-probe");
  if (!probe) {
    probe = h.cloneNode(false); probe.id = "hint-probe"; probe.setAttribute("aria-hidden", "true");
    Object.assign(probe.style, { position: "absolute", visibility: "hidden", left: "0", top: "0", minHeight: "0" });
    h.parentNode.appendChild(probe);
  }
  probe.style.width = h.clientWidth + "px";
  probe.innerHTML = html;
  return probe.offsetHeight; // not its rect: that's in screen pixels, and big screens zoom the header
}
function updateHint() {
  setHintText();
  const h = $("hint");
  if (!S.L) return;
  const key = `${S.levelId}|${S.editing}|${h.clientWidth}`;
  if (hintRoom.key !== key) {
    const texts = [startHint(), BACK_HINT, "<b>The timeline breaks at t=99.</b>", SOLVED_HINT, watchHint()];
    hintRoom = { key, h: Math.max(...texts.map(hintHeight)) };
  }
  hintRoom.h = Math.max(hintRoom.h, hintHeight(h.innerHTML));
  h.style.minHeight = hintRoom.h + "px";
}
// state, not instructions: the levels teach the rules
const BACK_HINT = `<b>Back to t=0.</b>`;
const SOLVED_HINT = `<b>Solved.</b>`;
const touch = () => document.body.classList.contains("touch");
// the first level says what you're trying to do; after that, the flag speaks for itself
const startHint = () => S.levelId === LEVELS[0].id ? "<b>Get to the exit</b> before the door shuts." : "&nbsp;";
const watchHint = () => `<b>Watching the loop.</b>`;
function setHintText() {
  const h = $("hint");
  if (!S.L) return;
  if (S.editing) {
    const missing = checkLevel(S.L);
    const how = document.body.classList.contains("touch") ? "Paint with a tool. Use the arrow to select, move, or set a battery's charge." : "Click a tool and paint. Right click erases, Shift-drag fills a box, Alt-click picks a piece. Scroll over a battery to set its charge.";
    h.innerHTML = S.note ? `<b class="tc-warn">${S.note}</b>`
      : missing.length ? `<b class="tc-warn">This level has no ${missing.map((m) => m.slice(2)).join(" or ")}.</b> Add ${missing.join(" and ")} so it can be played.` : `${how} Press <b>play</b> to try it.`;
    return;
  }
  if (!S.playable) { { const m = checkLevel(S.L); h.innerHTML = `This level still needs ${m.join(", ")}. Press the pencil to add ${m.length > 1 ? "them" : "it"}.`; } return; }
  const g = S.game;
  if (S.mode === "paradox") {
    const b = theBreak(), t = S.viewTurn ?? 0;
    h.innerHTML = S.viewTurn != null && t >= b.turn ? `<b style="color:${C.danger}">The timeline breaks at t=${b.turn}.</b>` : `<b style="color:${C.danger}">Paradox.</b>`;
    return;
  }
  if (S.replay) { h.innerHTML = watchHint(); return; }
  if (S.mode === "solved") { h.innerHTML = SOLVED_HINT; return; }
  if (S.mode !== "play") { h.innerHTML = `<b>${S.settle?.reason === "crushed" ? "Crushed." : "That can't happen."}</b>${touch() ? "" : " Press <kbd>Z</kbd> to undo."}`; return; }
  if (S.viewTurn != null) {
    const now = derived().live.frames.length - 1;
    h.innerHTML = S.mode === "play" && S.viewTurn > now ? `Looking ahead to turn ${S.viewTurn}, if you wait until then. Any key brings you back.` : `Looking at turn ${S.viewTurn}. Move to carry on from here.`;
    return;
  }
  const turn = derived().live.frames.length - 1;
  if (g.live === 0 && g.tapes[0].length === 0) { h.innerHTML = startHint(); return; }
  if (g.live > 0 && g.tapes[g.live].length === 0) { h.innerHTML = BACK_HINT; return; }
  h.innerHTML = "&nbsp;";
}

// ---------- drawing ----------
// a narrow touch screen in portrait (a folded Duo): the d-pad sits beside the timeline under the
// board instead of over it, so the board gets the full width (style.css has the same query)
const STACKED = matchMedia("(max-width: 560px) and (orientation: portrait)");
let geo = { s: 32, ox: 0, oy: 0 };
let fitCache = { key: "", s: 0 };
function fitUnderButtons(wrap, r, L, s0) {
  const btns = [...document.querySelectorAll("#bar .btn, #clock")].map((b) => b.getBoundingClientRect()).filter((b) => b.width > 0);
  const key = [r.width, r.height, r.left, r.top, s0, L.w, L.h, L.tiles.join(""), btns.map((b) => b.left + "," + b.top).join(";")].join("|");
  if (fitCache.key === key) return fitCache.s;
  let best = 12;
  for (let s = s0; s >= 12; s--) {
    const E = extentOf(L), ox = r.left + (r.width - s * (E.x0 + E.x1)) / 2, oy = r.top + (r.height - s * (E.y0 + E.y1)) / 2;
    const clash = L.tiles.some((t, i) => {
      if (t === "wall") return false;
      const x = ox + (i % L.w) * s, y = oy + Math.floor(i / L.w) * s;
      return btns.some((b) => x < b.right && x + s > b.left && y < b.bottom && y + s > b.top);
    });
    if (!clash) { best = s; break; }
  }
  fitCache = { key, s: best };
  return best;
}
function sizeBoard() {
  const wrap = $("board-wrap"), r = wrap.getBoundingClientRect();
  const L = S.L, dpr = window.devicePixelRatio || 1;
  const E = extentOf(L);
  let s = Math.max(12, Math.floor(S.editing ? Math.min(r.width / L.w, r.height / L.h) : Math.min(r.width / (E.x1 - E.x0), r.height / (E.y1 - E.y0), Math.max(120, innerHeight * .19))));
  // with the see-through buttons over the board, shrink it until no open tile sits under a button
  if (document.body.classList.contains("touch") && !STACKED.matches) s = fitUnderButtons(wrap, r, L, s);
  const w = s * L.w, h = s * L.h;
  if (board.width !== Math.round(w * dpr) || board.height !== Math.round(h * dpr)) {
    board.width = Math.round(w * dpr); board.height = Math.round(h * dpr);
    board.style.width = w + "px"; board.style.height = h + "px";
  }
  board.style.bottom = (r.height - h) / 2 - (S.editing ? 0 : (L.h - E.y0 - E.y1) / 2 * s) + "px"; board.style.marginLeft = (S.editing ? 0 : (L.w - E.x0 - E.x1) / 2 * s) + "px";
  geo = { s, dpr };
  bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

// ---------- wires ----------
// Like the dotted lines on the floor in Portal: each color's plates, locks, sockets and battery cells
// are wired to the doors and powered belts they run. The wiring is worked out from the map: a tree
// that joins every piece of one color, grown by always adding the nearest piece not yet joined.
// It runs along the floor where it can, and under walls where it has to.
const wireCache = new WeakMap();
function wiresOf(L) {
  if (wireCache.has(L)) return wireCache.get(L);
  const out = [], usedBy = new Map(); // tile → the color whose wire runs over it
  const isSource = (i) => ["plate", "lock", "socket", "cell"].includes(L.tiles[i]);
  const isSink = (i) => L.tiles[i] === "door" || (L.tiles[i] === "belt" && L.color[i] >= 0);
  for (const col of [0, 1, 2]) {
    const nodes = L.tiles.map((_, i) => i).filter((i) => (isSource(i) || isSink(i)) && Math.max(0, L.color[i]) === col && (L.tiles[i] !== "belt" || L.color[i] === col));
    if (nodes.length < 2 || !nodes.some(isSource) || !nodes.some(isSink)) continue;
    // over walls and bare floor; around other pieces, so a wire never hides what it's wired to
    // shortest path first; the small extra on floor only breaks ties toward the walls
    const big = (i) => !["wall", "floor", "cell", "plate"].includes(L.tiles[i]);
    const clockAt = new Set(clockOf(L)?.tiles ?? []);
    const cost = (i) => (clockAt.has(i) ? 9 : nodes.includes(i) ? 1 : L.tiles[i] === "wall" ? 1 : L.tiles[i] === "floor" ? 1.05 : 6);
    const inTree = new Set([nodes[0]]), left = new Set(nodes.slice(1));
    while (left.size) {
      // Dijkstra from the whole tree to the nearest piece not yet joined
      const dist = new Map(), prev = new Map(), q = [...inTree].map((i) => [0, i]);
      for (const i of inTree) dist.set(i, 0);
      let hit = -1;
      while (q.length) {
        q.sort((a, b) => a[0] - b[0]);
        const [d, i] = q.shift();
        if (d > dist.get(i)) continue;
        if (left.has(i)) { hit = i; break; }
        const x = i % L.w, y = Math.floor(i / L.w);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= L.w || Y >= L.h) continue;
          // two full-tile pieces side by side leave no room for a wire you can see, so it goes
          // round over the walls; a small piece (a wall battery, a plate) wires straight to its neighbor
          // never over another color's wire, unless there's no other way
          const j = Y * L.w + X, other = usedBy.has(j) && usedBy.get(j) !== col && !nodes.includes(j);
          const nd = d + cost(j) + (big(i) && big(j) ? 3 : 0) + (other ? 60 : 0);
          if (nd < (dist.get(j) ?? Infinity)) { dist.set(j, nd); prev.set(j, i); q.push([nd, j]); }
        }
      }
      if (hit < 0) break;
      for (let j = hit; !inTree.has(j); j = prev.get(j)) { out.push([col, prev.get(j), j]); inTree.add(j); }
      for (const j of inTree) if (!usedBy.has(j)) usedBy.set(j, col);
      left.delete(hit);
      for (const j of inTree) left.delete(j);
    }
  }
  wireCache.set(L, out);
  return out;
}
function drawWires(ctx, L, s, f) {
  const segs = wiresOf(L);
  if (!segs.length) return;
  const held = new Set(f ? [...f.copies.filter((c) => c.here).map((c) => c.pos), ...f.crates] : []);
  const isOn = (i) => { const t = L.tiles[i]; return !!f && (t === "plate" ? held.has(i) : t === "lock" ? f.keys[i] > 0 : f.power?.[i] > 0); };
  cables(ctx, L, s, segs, PAL, isOn, (col) => !!f?.open?.[col], S.beat.fill);
}

// one tile's art; also used for the editor's tool icons
function drawTile(ctx, type, x, y, s, o = {}) {
  if (up3 && ctx === bctx) {
    if (["door", "doortop", "crate", "goal", "plate"].includes(type)) return;
    if (type === "battery" || type === "key") { up3.loose.push({ x: x / s, y: y / s, type, n: o.power, max: battCap(S.L) }); return; }
    if (type === "portal" && o.who) { up3.robots.push({ k: "in" + o.who.k, x: x / s, y: y / s, face: "down", show: chest(o.who), hue: hueOf(aged(o.who)), dim: true }); o = { ...o, who: null }; }
  }
  if (type === "floor" || type === "wall" || type === "doortop") return;
  if (type === "start" && o.icon) { drawCopy(ctx, { k: 0, local: 0, face: "down", keys: 0, batts: 0 }, x, y, s, { alpha: 1, noAge: true }); return; }
  if (type === "portal" && o.who && through) { through(ctx, x, y, s, { hue: hueOf(aged(o.who)), face: "down", show: chest(o.who) }); return; }
  if (type !== "gate") { tile(ctx, type, x, y, s, o); if (o.tlabel && tagged) tag(ctx, x, y, s, o.tlabel); return; }
  const now = performance.now() / 1000;
  if (type === "wall") {
    ctx.fillStyle = C.wallEdge; rr(ctx, x + s * .04, y + s * .08, s * .92, s * .9, s * .14); ctx.fill();
    ctx.fillStyle = C.wall; rr(ctx, x + s * .04, y + s * .04, s * .92, s * .86, s * .14); ctx.fill();
    ctx.fillStyle = C.wallTop; rr(ctx, x + s * .1, y + s * .08, s * .8, s * .14, s * .07); ctx.fill();
    return;
  }
  if (type === "floor") return;
  const cx = x + s / 2, cy = y + s / 2;
  if (type === "cell") {
    // a battery set into the wall, showing the turns it has left, like a phone's battery
    drawTile(ctx, "wall", x, y, s);
    ctx.fillStyle = "#0b0d1a"; rr(ctx, x + s * .14, y + s * .26, s * .72, s * .5, s * .1); ctx.fill();
    battMeter(ctx, cx, y + s * .51, s, o.power ?? 0, o.max || 1);
    return;
  }
  if (type === "portal") {
    // a dark hole with only "t=0" in it, and a rim of purple energy that looks the same used or not
    // (Mike). Used, whoever went in stands inside, dimmed. Sealed with nobody in it (you stepped back
    // into it too early), it's crossed out
    ctx.save(); ctx.translate(cx, cy);
    ctx.fillStyle = "#0d0820"; ctx.beginPath(); ctx.arc(0, 0, s * .41, 0, 7); ctx.fill();
    if (o.who) {
      ctx.save(); ctx.clip(); ctx.scale(.86, .86);
      drawCopy(ctx, { ...o.who, keys: 0, batts: 0 }, -s * .5, -s * .5, s, { alpha: .55 });
      ctx.restore();
    } else if (o.sealed) {
      ctx.strokeStyle = C.portal; ctx.globalAlpha = .7; ctx.lineWidth = Math.max(1.5, s * .05); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-s * .14, -s * .14); ctx.lineTo(s * .14, s * .14); ctx.moveTo(s * .14, -s * .14); ctx.lineTo(-s * .14, s * .14); ctx.stroke(); ctx.globalAlpha = 1;
    } else if (o.tlabel) {
      ctx.font = `700 ${Math.max(11, Math.round(s * .25))}px "JetBrains Mono", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#d9ccff"; ctx.fillText(o.tlabel, 0, s * .015); ctx.textBaseline = "alphabetic";
    }
    // the rim: a ragged ring licking outward and turning, over a soft glow
    const ring = (r0, wob, turn) => {
      ctx.beginPath();
      for (let k = 0; k <= 60; k++) {
        const a = (k / 60) * Math.PI * 2, b = a + turn;
        const r = s * (r0 + wob * (Math.sin(b * 5) * .5 + Math.sin(b * 8 - now * 3.1) * .35 + Math.sin(b * 13 + now * 4.3) * .25));
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
    };
    ctx.lineJoin = "round";
    ctx.strokeStyle = C.portal;
    ctx.globalAlpha = .16; ctx.lineWidth = s * .17; ring(.42, .02, now * .7); ctx.stroke();
    ctx.globalAlpha = .4; ctx.lineWidth = s * .1; ring(.425, .035, now * .9); ctx.stroke();
    ctx.globalAlpha = 1; ctx.strokeStyle = "#8b5cf6"; ctx.lineWidth = Math.max(2, s * .065); ring(.415, .022, -now * .8); ctx.stroke();
    ctx.strokeStyle = "#e6dbff"; ctx.lineWidth = Math.max(1, s * .025); ring(.405, .016, -now * .8); ctx.stroke();
    ctx.restore();
    return;
  }
  const P = PAL[Math.max(0, o.col ?? 0)];
  if (type === "plate") {
    // raised teal pad; stood on, it sinks flat and its rim lights up
    ctx.fillStyle = P.shadow; ctx.beginPath(); ctx.ellipse(cx, y + s * .55, s * .36, s * .32, 0, 0, 7); ctx.fill();
    if (o.on) {
      ctx.fillStyle = P.dark; ctx.beginPath(); ctx.ellipse(cx, y + s * .55, s * .36, s * .32, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = P.main; ctx.lineWidth = Math.max(2, s * .07); ctx.stroke();
    } else {
      ctx.fillStyle = P.mid; ctx.beginPath(); ctx.ellipse(cx, y + s * .48, s * .36, s * .32, 0, 0, 7); ctx.fill();
      ctx.fillStyle = P.hi; ctx.beginPath(); ctx.ellipse(cx, y + s * .44, s * .22, s * .15, 0, 0, 7); ctx.fill();
    }
    return;
  }
  if (type === "lock") {
    // a teal block with a padlock and one slot per key it needs; latched, the padlock opens
    const on = o.on, n = o.n ?? 2;
    ctx.fillStyle = P.shadow; rr(ctx, x + s * .06, y + s * .1, s * .88, s * .86, s * .2); ctx.fill();
    ctx.fillStyle = on ? P.lit ?? P.main : P.mid; rr(ctx, x + s * .06, y + s * .06, s * .88, s * .84, s * .2); ctx.fill();
    const by = y + s * .42, pale = on ? P.paleHi : P.pale;
    ctx.strokeStyle = pale; ctx.lineWidth = s * .09; ctx.lineCap = "round";
    ctx.beginPath();
    if (on) ctx.arc(cx - s * .16, by - s * .12, s * .14, Math.PI, Math.PI * 1.95); else ctx.arc(cx, by - s * .08, s * .14, Math.PI, Math.PI * 2);
    ctx.stroke(); ctx.lineCap = "butt";
    ctx.fillStyle = pale; rr(ctx, cx - s * .23, by - s * .09, s * .46, s * .3, s * .07); ctx.fill();
    ctx.fillStyle = P.dark; ctx.beginPath(); ctx.arc(cx, by + s * .03, s * .045, 0, 7); ctx.fill(); ctx.fillRect(cx - s * .02, by + s * .03, s * .04, s * .09);
    // the keys dropped in it fill its keyholes (it stays open for good once full, even if one's taken back)
    lockSlots(ctx, cx, y + s * .76, s, n, Math.min(n, o.inside ?? 0));
    return;
  }
  if (type === "door") {
    // a shutter that slides up into its housing (Mike: doors open upward). `lift` is how far up it is.
    // The lamp on the housing is lit while whatever is wired to it is on
    const up = o.lift ?? (o.open ? 1 : 0), l = x + s * .04, w = s * .92, top = y + s * .04, full = s * .92;
    const h = full * (1 - up) + s * .3 * up;
    if (up > 0) {
      // the doorway it leaves: rails down both sides and a glowing sill
      ctx.save(); ctx.globalAlpha = up;
      ctx.fillStyle = P.main; ctx.globalAlpha = .13 * up; ctx.fillRect(l, top, w, full); ctx.globalAlpha = up;
      ctx.fillStyle = P.dark; ctx.fillRect(l, top + s * .1, s * .07, full - s * .1); ctx.fillRect(l + w - s * .07, top + s * .1, s * .07, full - s * .1);
      ctx.fillStyle = P.main; ctx.fillRect(l, top + full - s * .05, w, s * .05);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip();
    ctx.fillStyle = P.shadow; rr(ctx, l, top + s * .05, w, h, s * .1); ctx.fill();
    ctx.fillStyle = P.mid; rr(ctx, l, top, w, h, s * .1); ctx.fill();
    // slats, moving up with it and disappearing behind the housing
    ctx.beginPath(); ctx.rect(l, top + s * .2, w, Math.max(0, h - s * .2)); ctx.clip();
    ctx.fillStyle = P.dark;
    for (let k = 1; k < 5; k++) { const yy = top + h - s * .185 * k + s * .02; ctx.fillRect(l + s * .07, yy, w - s * .14, s * .055); }
    ctx.restore();
    drawTile(ctx, "doortop", x, y, s, o);
    return;
  }
  if (type === "doortop") {
    // the housing, drawn again over whoever is in the doorway
    ctx.fillStyle = P.dark; rr(ctx, x + s * .01, y + s * .01, s * .98, s * .24, s * .08); ctx.fill();
    ctx.strokeStyle = P.mid; ctx.lineWidth = Math.max(1, s * .025); ctx.stroke();
    if (o.open) { ctx.save(); ctx.shadowColor = P.main; ctx.shadowBlur = s * .3; }
    ctx.fillStyle = o.open ? P.paleHi : "#090c18"; rr(ctx, cx - s * .2, y + s * .085, s * .4, s * .09, s * .045); ctx.fill();
    if (o.open) ctx.restore();
    return;
  }
  if (type === "goal") {
    ctx.strokeStyle = C.goal; ctx.lineWidth = Math.max(1.5, s * .05);
    ctx.globalAlpha = .35 + .2 * Math.sin(now * 3);
    rr(ctx, x + s * .1, y + s * .1, s * .8, s * .8, s * .14); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = C.goal; ctx.fillRect(cx - s * .14, cy - s * .24, s * .05, s * .48);
    ctx.beginPath(); ctx.moveTo(cx - s * .09, cy - s * .24); ctx.lineTo(cx + s * .22, cy - s * .13); ctx.lineTo(cx - s * .09, cy - s * .02); ctx.fill();
    return;
  }
  if (type === "start" && o.icon) { drawCopy(ctx, { k: 0, local: 0, face: "down", keys: 0, batts: 0 }, x, y, s, { alpha: 1, noAge: true }); return; }
  if (type === "start") {
    ctx.strokeStyle = colorOf(0); ctx.globalAlpha = .4; ctx.lineWidth = Math.max(1, s * .04);
    ctx.setLineDash([s * .06, s * .06]); ctx.beginPath(); ctx.arc(cx, cy, s * .3, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    return;
  }
  if (type === "battery") {
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(cx, y + s * .8, s * .34, s * .07, 0, 0, 7); ctx.fill();
    if (o.power > 0) battMeter(ctx, cx, y + s * .52, s * 1.25, o.power, o.max || o.power);
    else battGlyph(ctx, cx, y + s * .52, s * 1.2);
    return;
  }
  if (type === "socket") {
    const P = PAL[Math.max(0, o.col ?? 0)];
    // a flat pad let into the floor (Mike: it has to look like you can walk on it): four corner marks
    // around a battery-shaped slot. Powered, it glows and the slot holds the battery counting down
    const p = o.power || 0, a = s * .1, b = s * .9, c = s * .2;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = P.main; ctx.globalAlpha = p ? .3 : .1; rr(ctx, a, a, b - a, b - a, s * .1); ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = p ? P.pale : P.main; ctx.lineWidth = Math.max(1.5, s * .05); ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    for (const [X, Y, u, v] of [[a, a, 1, 1], [b, a, -1, 1], [b, b, -1, -1], [a, b, 1, -1]]) { ctx.moveTo(X + u * c, Y); ctx.lineTo(X, Y); ctx.lineTo(X, Y + v * c); }
    ctx.stroke(); ctx.restore();
    // the slot: empty, or a battery showing the turns it has left
    if (p) battMeter(ctx, cx, cy, s, p, o.max || POWER);
    else {
      ctx.fillStyle = "#05070d"; ctx.strokeStyle = P.main; ctx.lineWidth = Math.max(1, s * .03);
      rr(ctx, cx - s * .27, cy - s * .15, s * .5, s * .3, s * .06); ctx.fill(); ctx.stroke();
      ctx.fillStyle = P.main; rr(ctx, cx + s * .25, cy - s * .06, s * .05, s * .12, s * .02); ctx.fill();
    }
    return;
  }
  if (type === "belt") {
    // a conveyor: a dark track with chevrons sliding the way it carries you
    const dir = o.dir || "right", ang = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir];
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    const powered = o.col >= 0, running = !powered || o.open;
    ctx.fillStyle = !powered ? "#151830" : running ? PAL[o.col].dark : "#0b0d18"; rr(ctx, -s * .46, -s * .4, s * .92, s * .8, s * .1); ctx.fill();
    // a powered belt that's on has a lit track and bright rails; off, it's dark with hollow arrows
    ctx.strokeStyle = powered ? (running ? PAL[o.col].main : PAL[o.col].mid) : "#2b3058"; ctx.lineWidth = Math.max(1, s * (powered && running ? .06 : .03));
    ctx.beginPath(); ctx.moveTo(-s * .46, -s * .32); ctx.lineTo(s * .46, -s * .32); ctx.moveTo(-s * .46, s * .32); ctx.lineTo(s * .46, s * .32); ctx.stroke();
    ctx.beginPath(); ctx.rect(-s * .46, -s * .3, s * .92, s * .6); ctx.clip();
    const phase = o.icon || !running ? 0 : ((now * 1.2) % 1) * s * .33;
    ctx.strokeStyle = !powered ? C.belt : running ? PAL[o.col].paleHi : PAL[o.col].mid;
    ctx.lineWidth = running ? Math.max(2, s * .08) : Math.max(1, s * .035); ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (let k = -2; k <= 2; k++) {
      const bx = k * s * .33 + phase;
      ctx.beginPath(); ctx.moveTo(bx - s * .08, -s * .16); ctx.lineTo(bx + s * .06, 0); ctx.lineTo(bx - s * .08, s * .16); ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (type === "gate") {
    // a portcullis between two posts: raised into the lintel while open, bars across the tile once
    // it shuts. It starts dropping in the last few turns, and the turn it shuts is on a plate on the lintel
    const left = o.left ?? 99, shutNow = left <= 0;
    const drop = shutNow ? 1 : left > 3 ? 0 : (4 - left) / 5;
    const post = s * .12, inner = x + post, iw = s - post * 2;
    ctx.fillStyle = C.gateDark;
    rr(ctx, x + s * .02, y + s * .04, post, s * .92, s * .04); ctx.fill();
    rr(ctx, x + s - post - s * .02, y + s * .04, post, s * .92, s * .04); ctx.fill();
    const top = y + s * .2, h = (s * .76) * drop;
    if (h > 0) {
      ctx.fillStyle = shutNow ? C.gate : "rgba(201,203,224,.75)";
      for (let i = 0; i < 4; i++) { const bx = inner + iw * (.08 + i * .25); rr(ctx, bx, top, iw * .12, h, s * .02); ctx.fill(); }
      ctx.fillRect(inner, top + h * .45, iw, s * .05);
      // spikes on the bottom edge
      ctx.beginPath();
      for (let i = 0; i < 4; i++) { const bx = inner + iw * (.08 + i * .25) + iw * .06; ctx.moveTo(bx - iw * .06, top + h); ctx.lineTo(bx, top + h + s * .06); ctx.lineTo(bx + iw * .06, top + h); }
      ctx.fill();
    }
    // the lintel, with the shut turn on it
    ctx.fillStyle = shutNow ? C.gateDark : left <= 3 ? C.danger : "#3a3e66";
    rr(ctx, x + s * .02, y + s * .02, s * .96, s * .22, s * .05); ctx.fill();
    if (o.tlabel) {
      ctx.save(); ctx.fillStyle = shutNow ? "#7e82a8" : "#fff"; ctx.font = `700 ${Math.round(s * .17)}px "JetBrains Mono", monospace`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(o.tlabel, cx, y + s * .135); ctx.restore();
    }
    return;
  }
  if (type === "crate") {
    ctx.fillStyle = "rgba(0,0,0,.35)"; rr(ctx, x + s * .1, y + s * .16, s * .82, s * .8, s * .1); ctx.fill();
    ctx.fillStyle = C.crateDark; rr(ctx, x + s * .08, y + s * .08, s * .84, s * .84, s * .1); ctx.fill();
    ctx.fillStyle = C.crate; rr(ctx, x + s * .14, y + s * .14, s * .72, s * .72, s * .06); ctx.fill();
    ctx.strokeStyle = C.crateDark; ctx.lineWidth = Math.max(1.5, s * .07); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x + s * .22, y + s * .22); ctx.lineTo(x + s * .78, y + s * .78); ctx.stroke(); ctx.lineCap = "butt";
    ctx.fillStyle = C.crateHi; ctx.fillRect(x + s * .14, y + s * .14, s * .72, s * .05);
    return;
  }
  if (type === "key") {
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(cx, y + s * .86, s * .22, s * .066, 0, 0, 7); ctx.fill();
    keyGlyph(ctx, cx, y + s * .46, s * .86, .55);
    return;
  }
}
// one keyhole per key a lock needs, centered on (cx, cy); the first `filled` are gold
function lockSlots(ctx, cx, cy, s, n, filled) {
  if (n > 4) {
    ctx.fillStyle = C.gold; ctx.font = `700 ${Math.round(s * .22)}px "JetBrains Mono", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(`${Math.min(filled, n) ? filled + "/" : "×"}${n}`, cx, cy); ctx.textBaseline = "alphabetic";
    return;
  }
  const u = s * (n > 3 ? .13 : n > 2 ? .16 : .19), gap = u * 1.3;
  for (let i = 0; i < n; i++) {
    const px = cx + (i - (n - 1) / 2) * gap;
    ctx.beginPath();
    ctx.arc(px, cy - u * .2, u * .32, 0, Math.PI * 2);
    ctx.moveTo(px - u * .16, cy - u * .05); ctx.lineTo(px + u * .16, cy - u * .05); ctx.lineTo(px + u * .26, cy + u * .55); ctx.lineTo(px - u * .26, cy + u * .55); ctx.closePath();
    ctx.fillStyle = i < filled ? C.gold : "#0a1a1e"; ctx.fill();
    ctx.strokeStyle = i < filled ? C.goldDark : C.tealPale; ctx.lineWidth = Math.max(1, s * .025); ctx.lineJoin = "round"; ctx.stroke();
  }
}
// a fat battery lying on its side: green cell, nub on the right, a bolt
function battGlyph(ctx, cx, cy, u) {
  const w = u * .62, h = u * .36;
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = C.battDark; rr(ctx, -w / 2 - u * .03, -h / 2 - u * .03, w + u * .06, h + u * .06, u * .09); ctx.fill();
  ctx.fillRect(w / 2, -h * .25, u * .09, h * .5);
  ctx.fillStyle = C.batt; rr(ctx, -w / 2, -h / 2, w, h, u * .07); ctx.fill();
  ctx.fillStyle = C.battDark; ctx.beginPath();
  ctx.moveTo(u * .04, -h * .38); ctx.lineTo(-u * .1, h * .06); ctx.lineTo(-u * .01, h * .06);
  ctx.lineTo(-u * .05, h * .4); ctx.lineTo(u * .1, -h * .08); ctx.lineTo(u * .01, -h * .08); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// a phone-style battery: an outline that empties as it runs down, with the turns left written in it
// a battery's full charge, to show how empty it is. Levels have one battery, so it's the biggest
// starting charge on the map (sockets and carried batteries use it too)
const battCap = (L) => Math.max(1, ...(L?.batts || []).filter((b) => b > 0 && b < FOREVER)) || POWER;
function battMeter(ctx, cx, cy, u, n, max, big = .62) {
  // the cell (body without the nub) is centered on cx, and the number on the cell
  const w = u * .56, h = u * .3, tip = u * .05, x0 = cx - w / 2, y0 = cy - h / 2, rim = u * .035, pad = u * .04;
  const pale = n > 0 ? "#cfe9c6" : "#6b7088";
  ctx.save();
  // a dark inside, so the pale number reads on any tile (a lit socket included)
  ctx.fillStyle = "#000"; rr(ctx, x0, y0, w, h, u * .07); ctx.fill();
  ctx.strokeStyle = pale; ctx.lineWidth = rim; rr(ctx, x0, y0, w, h, u * .07); ctx.stroke();
  ctx.fillStyle = pale; rr(ctx, x0 + w + rim / 2, cy - h * .2, tip, h * .4, u * .02); ctx.fill();
  const f = Math.max(0, Math.min(1, n / max)), fw = (w - pad * 2) * f;
  if (f > 0) { ctx.fillStyle = C.batt; rr(ctx, x0 + pad, y0 + pad, fw, h - pad * 2, u * .04); ctx.fill(); }
  // the number twice, like a phone: pale over the empty part, dark over the green
  ctx.font = `700 ${Math.round(h * big)}px Inter, system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const ty = cy + h * .04;
  if (n >= FOREVER) { // never runs out: full, with an infinity sign big enough to read
    ctx.fillStyle = C.battDark; ctx.strokeStyle = "#0d2309"; ctx.lineWidth = Math.max(1.5, u * .045); ctx.beginPath();
    for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, q = 1 + Math.sin(a) ** 2; ctx.lineTo(cx + (u * .17 * Math.cos(a)) / q, cy + (u * .2 * Math.sin(a) * Math.cos(a)) / q); }
    ctx.closePath(); ctx.stroke(); ctx.restore(); return;
  }
  ctx.fillStyle = pale; ctx.fillText(String(n), cx, ty);
  if (f > 0) {
    ctx.beginPath(); ctx.rect(x0 + pad, y0, fw, h); ctx.clip();
    ctx.fillStyle = "#0d1a0b"; ctx.fillText(String(n), cx, ty);
  }
  ctx.restore();
}
// a chunky upright key: ring bow on top, shaft down, two teeth to the right
function keyGlyph(ctx, cx, cy, u, angle = 0) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  const path = () => {
    ctx.beginPath();
    ctx.arc(0, -u * .22, u * .2, 0, Math.PI * 2);
    ctx.moveTo(-u * .06, -u * .04); ctx.lineTo(u * .06, -u * .04); ctx.lineTo(u * .06, u * .1);
    ctx.lineTo(u * .17, u * .1); ctx.lineTo(u * .17, u * .18); ctx.lineTo(u * .06, u * .18);
    ctx.lineTo(u * .06, u * .24); ctx.lineTo(u * .14, u * .24); ctx.lineTo(u * .14, u * .32);
    ctx.lineTo(u * .06, u * .32); ctx.lineTo(u * .06, u * .4); ctx.lineTo(-u * .06, u * .4); ctx.closePath();
  };
  path(); ctx.lineWidth = Math.max(1.5, u * .07); ctx.strokeStyle = C.goldDark; ctx.lineJoin = "round"; ctx.stroke();
  path(); ctx.fillStyle = C.gold; ctx.fill();
  ctx.beginPath(); ctx.arc(0, -u * .22, u * .085, 0, Math.PI * 2); ctx.fillStyle = C.goldDark; ctx.fill();
  ctx.strokeStyle = C.goldHi; ctx.globalAlpha = .7; ctx.lineWidth = Math.max(1, u * .035);
  ctx.beginPath(); ctx.arc(0, -u * .22, u * .15, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
  ctx.restore();
}

// what the screens on its chest and back say: how many turns it has lived, or with ?chest=t the level's turn
const chest = (c) => (CHEST_T ? Math.round(watch.shown) : lifeOffset(c.k) + (c.local ?? 0));
function drawCopy(ctx, c, px, py, s, o) {
  if (up3 && ctx === bctx) { up3.robots.push({ k: c.k + (o.leaving ? "out" : ""), x: px / s, y: py / s, face: c.face, show: chest(c), hue: hueOf(aged(c)), live: o.live, alpha: o.alpha, keys: c.keys, batts: c.batts, max: Math.max(battCap(S.L), c.batts || 0) }); return; }
  const Z = STAND.size; // the wheel touches the ground at STAND.at, and the rest of it rises from there
  self(ctx, px + s * (1 - Z) / 2, py + s * (STAND.at - STAND.foot * Z), s * Z, { show: o.noAge ? 0 : chest(c), roll: (px + py) / s, who: o.leaving ? undefined : c.k, hue: hueOf(aged(c)), face: c.face, live: o.live, rec: o.rec, alpha: o.alpha, age: o.noAge ? null : lifeOffset(c.k) + c.local, keys: c.keys, batts: c.batts, max: Math.max(battCap(S.L), c.batts || 0) });
  return;
  const pad = s * .14, w = s - pad * 2;
  ctx.save();
  ctx.globalAlpha = o.alpha;
  ctx.fillStyle = colorAt(c.k, c.local ?? 0);
  rr(ctx, px + pad, py + pad, w, w, s * .2); ctx.fill();
  if (o.live) { ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(1.5, s * .06); ctx.stroke(); }
  // eyes look where it last tried to go
  const [fx, fy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[c.face] || [0, 1];
  ctx.fillStyle = "#0c0d18";
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(px + s / 2 + sx * s * .13 + fx * s * .07, py + s * .44 + fy * s * .07, s * .06, s * .08, 0, 0, 7);
    ctx.fill();
  }
  // age: how many steps this stretch of you has lived, counting from the very start
  if (!o.noAge) {
    ctx.fillStyle = "rgba(12,13,24,.7)";
    ctx.font = `700 ${Math.round(s * .2)}px "JetBrains Mono", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillText(String(lifeOffset(c.k) + c.local), px + s / 2, py + s - pad - s * .07);
  }
  ctx.restore();
  // the battery it's carrying sits on its head, big enough to read the charge
  if (c.batts > 0) {
    ctx.save(); ctx.globalAlpha = Math.max(o.alpha, .85);
    // (u = 1.5 tiles keeps the digit 10px+ tall on a folded phone)
    const u = s * 1.5, cx = px + s / 2 - u * .025, cy = py + s * .06;
    battMeter(ctx, cx, cy, u, c.batts, Math.max(battCap(S.L), c.batts), .85);
    ctx.restore();
  }
  // keys it's carrying: one key at its side, with a count badge from 2 up
  if (c.keys > 0) {
    ctx.save(); ctx.globalAlpha = Math.max(o.alpha, .85);
    keyGlyph(ctx, px + s * .78, py + s * .56, s * .42, .3);
    if (c.keys > 1) {
      const bx = px + s * .86, by = py + s * .84, r = s * .12;
      ctx.fillStyle = "#0c0d18"; ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill();
      ctx.strokeStyle = C.gold; ctx.lineWidth = Math.max(1.5, s * .03); ctx.stroke();
      ctx.fillStyle = C.gold; ctx.font = `700 ${Math.round(s * .18)}px "JetBrains Mono", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(c.keys), bx, by + s * .005); ctx.textBaseline = "alphabetic";
    }
    ctx.restore();
  }
}

// where the paradox on screen breaks
const theBreak = () => S.settle?.breaks?.[(S.replay?.laps ?? 0) % S.settle.breaks.length];
// The paradox's red: faint until the timeline breaks, stronger after. The one who goes wrong gets a
// ring and a crack where it happens, and from then on a dashed ghost shows where it should have been
function drawBreak(ctx, L, s, f, turn) {
  const b = theBreak(), W = L.w * s, H = L.h * s, broken = turn >= b.turn;
  ctx.save();
  ctx.fillStyle = `rgba(224,60,85,${broken ? .2 : .08})`; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = C.danger; ctx.lineWidth = Math.max(3, s * .08); ctx.globalAlpha = broken ? 1 : .5; ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, W - ctx.lineWidth, H - ctx.lineWidth);
  if (broken) {
    const mid = (p) => [(p % L.w + .5) * s, (Math.floor(p / L.w) + .5) * s];
    const was = b.ref.frames[Math.min(turn, b.ref.frames.length - 1)]?.copies[b.copy], c = f.copies[b.copy];
    if (was?.here && !(c?.here && c.pos === was.pos)) {
      const [x, y] = mid(was.pos);
      ctx.strokeStyle = "#fff"; ctx.globalAlpha = .75; ctx.lineWidth = Math.max(1.5, s * .045); ctx.setLineDash([s * .09, s * .07]);
      rr(ctx, x - s * .36, y - s * .36, s * .72, s * .72, s * .2); ctx.stroke(); ctx.setLineDash([]);
    }
    if (turn === b.turn && c && c.pos >= 0) {
      const [x, y] = mid(c.pos), p = (performance.now() / 550) % 1;
      ctx.strokeStyle = C.danger; ctx.lineWidth = s * .09; ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(x, y, s * .56, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.arc(x, y, s * (.56 + p * .7), 0, 7); ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(x + s * .42, y - s * .42, s * .2, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = `800 ${Math.round(s * .3)}px Inter, system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("!", x + s * .42, y - s * .41);
    }
  }
  ctx.restore();
}
// whoever has gone into portal p by this frame (not while they're still sliding into it)
const inPortal = (f, p) => f?.copies.find((c) => c.gone && c.via === p && !S.anim?.moves.some((m) => m.leaving && m.c.k === c.k)) ?? null;
const REPLAY_TURN = 300;
// The replay's last turn. When the last thing that happens is someone stepping into a portal, the
// frame after that step (portal sealed, nobody there) is the same moment as t=0 coming round again:
// skip it so the loop is seamless
function loopEnd(sim) {
  const end = sim.frames.length - 1;
  return end > 0 && sim.copies.some((c) => c.gone === end) ? end - 1 : end;
}
// the replay picks up from the turn on screen (Mike), then goes round from t=0
function startReplay() {
  // from the skipped frame (someone just went into a portal) the next moment is t=0
  const sim = shownSim(), turn = shownTurn(sim), from = turn > loopEnd(sim) ? 0 : turn;
  if (from) S.viewTurn = from;
  S.replay = { t0: performance.now() - from * REPLAY_TURN, laps: 0 };
  updateHint();
}

// The pocketwatch at the bottom middle: one tick per turn, twelve to a lap, with the turn written
// beside it. Going back through a portal spins the hand all the way back to t=0 (Mike)
const watch = { shown: 0, from: 0, to: 0, t0: 0, dur: 1, text: "" };
function showClock(turn) {
  const now = performance.now(), el = $("clock");
  if (turn !== watch.to) {
    const back = turn < watch.to, far = watch.to - turn;
    Object.assign(watch, { from: watch.shown, to: turn, t0: now, dur: S.viewTurn != null && !S.replay ? 1 : back && far > 1 ? S.replay ? 240 : Math.min(900, 350 + far * 30) : 130 });
    el.classList.toggle("back", back && far > 1);
  }
  const k = Math.min(1, (now - watch.t0) / watch.dur), ease = k < .5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
  watch.shown = NEW ? watch.to : watch.from + (watch.to - watch.from) * ease;
  if (k >= 1) el.classList.remove("back");
  const text = String(Math.round(watch.shown));
  if (text !== watch.text) el.querySelector("b").textContent = watch.text = text;
  $("watch-hand").setAttribute("transform", `rotate(${(watch.shown * 30).toFixed(1)} 32 38)`);
}
// how far up each door is, sliding toward open or shut (the same in play and in the replay)
let lifts = { L: null, v: [] };
function doorLift(i, open) {
  const now = performance.now(), b = S.beat, want = open ? 1 : 0;
  if (lifts.L !== S.L) lifts = { L: S.L, v: [] };
  const d = lifts.v[i] ??= { k: want, at: now }, from = b.on + (want ? b.fill : 0), step = Math.max(0, now - Math.max(d.at, from)) / (want ? b.open : 260);
  d.at = now; d.k = d.k < want ? Math.min(want, d.k + step) : Math.max(want, d.k - step);
  return d.k;
}
function render() {
  requestAnimationFrame(render);
  if (!S.L) return;
  // a replay of the solved timeline plays the turns one by one
  // the replay always goes round forever (Mike): after the last turn it jumps back to turn 0
  if (S.replay && S.settle) {
    const sim = shownSim(), end = loopEnd(sim), brk = S.mode === "paradox" ? theBreak() : null;
    // a paradox holds still where it breaks, and again at the end, where the loop can't close
    const holds = brk ? [[brk.turn, 1100], [end, 700]] : [];
    let ms = performance.now() - S.replay.t0, t = 0;
    for (; t <= end; t++) { ms -= REPLAY_TURN + holds.reduce((n, [at, hold]) => n + (at === t ? hold : 0), 0); if (ms < 0) break; }
    const before = shownFrame();
    if (t > end) { S.replay.t0 = performance.now(); S.replay.laps++; t = 0; }
    if (S.viewTurn !== t) {
      S.viewTurn = t;
      const now = shownSim();
      if (brk && t === 0) S.anim = null; // it doesn't carry on into itself, so it cuts
      else showStep(before, now.frames[t], now);
      if (brk && t === brk.turn) sfx.bump();
      updateHint();
    }
  }
  // the level is over: no moving, so the move buttons go away (undo is on the card and Z)
  document.body.classList.toggle("ended", S.mode === "solved");
  document.body.classList.toggle("has-next", S.mode === "solved" && !S.editing && !!nextLevel());
  document.body.classList.toggle("halted", S.mode === "paradox" || S.mode === "fail");
  sizeBoard();
  const L = S.L, s = geo.s, ctx = bctx;
  const sim = shownSim(), turn = shownTurn(sim), f = sim.frames[turn];
  showClock(turn);
  ctx.clearRect(0, 0, L.w * s, L.h * s);
  // floor
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const i = y * L.w + x;
    if (L.tiles[i] === "wall") continue;
  }
  up3 = view3 && !S.editing ? { loose: [], robots: [], tags: [], crates: [] } : null; view3?.show(!!up3);
  if (up3) { if (worldKey !== "3d") { worldKey = "3d"; const w = $("world"); w.width = w.height = 1; document.body.style.background = K.page; } } else drawWorld(L, s);
  const light = (types) => {
    const moves = S.anim ? S.anim.moves : f?.copies.filter((c) => c.here).map((c) => ({ c, from: c.pos, to: c.pos }));
    const m = S.mode !== "paradox" && S.mode !== "solved" && !S.editing && moves?.find((m) => m.c.k === S.game.live && !m.leaving);
    if (!m) return;
    const at = (i, j) => (i < 0 || j < 0 || i >= L.w || j >= L.h ? "wall" : L.tiles[j * L.w + i]), solid = (i, j) => ["wall", "cell"].includes(at(i, j));
    const shut = (i, j) => solid(i, j) || (at(i, j) === "door" && !f.open?.[Math.max(0, L.color[j * L.w + i] ?? 0)]);
    const k = S.anim ? Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur) : 1, e = m.late ? Math.pow(k, S.anim?.rolling ? 3 : 2.2) : S.anim?.rolling ? k : 1 - (1 - k) * (1 - k);
    const tx = m.to % L.w, ty = Math.floor(m.to / L.w), x = m.from % L.w + (tx - m.from % L.w) * e, y = Math.floor(m.from / L.w) + (ty - Math.floor(m.from / L.w)) * e;
    const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1] }[m.c.face] ?? [0, 1], open = [];
    let n = 0; while (n < 3 && !shut(tx + dx * (n + 1), ty + dy * (n + 1)) && !f.crates?.includes((ty + dy * (n + 1)) * L.w + tx + dx * (n + 1))) n++;
    for (let j = ty - 3; j <= ty + 3; j++) for (let i = tx - 3; i <= tx + 3; i++) if (!shut(i, j) && (!types || types.includes(at(i, j)))) open.push([i, j]);
    if (open.length) headlight(ctx, s, x + .5, y + STAND.at, m.c.face, Math.min(2.1, n + (dy < 0 ? 1.1 : .75)), open, types ? null : solid);
  };
  if (!up3) light();
  // until the step lands, plates, sockets and hands are as they were
  const g = S.anim?.before && performance.now() < S.beat.on ? S.anim.before : f;
  const onTile = new Set(g ? g.copies.filter((c) => c.here).map((c) => c.pos) : []);
  const crateOn = new Set(g ? g.crates : L.crates || []);
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const i = y * L.w + x, t = L.tiles[i];
    drawTile(ctx, t, x * s, y * s, s, { lift: t === "door" ? doorLift(i, f?.open?.[Math.max(0, L.color[i])]) : 0, on: t === "plate" ? onTile.has(i) || crateOn.has(i) : t === "lock" ? g?.latched[i] : false, n: L.lockN[i], col: L.color?.[i], open: f?.open?.[Math.max(0, L.color?.[i] ?? 0)], dir: L.belt?.[i],
      left: t === "gate" ? L.gateT[i] - turn : 0,
      tlabel: t === "portal" ? onTile.has(i) ? "" : `t=${L.portalT?.[L.pairOf[i]] ?? 0}` : t === "gate" ? `t=${L.gateT[i]}` : t === "portal" ? `t=${L.portalT?.[L.pairOf[i]] ?? 0}` : "", sealed: t === "portal" && f?.sealed?.[L.pairOf[i]], who: t === "portal" ? inPortal(f, L.pairOf[i]) : null, across: t === "door" && ["wall", "cell"].includes(L.tiles[i - L.w]) && ["wall", "cell"].includes(L.tiles[i + L.w]), stood: onTile.has(i) || crateOn.has(i), power: g?.power?.[i] ?? (t === "cell" ? L.gateT[i] : 0), max: t === "cell" ? L.gateT[i] : Math.max(battCap(L), g?.power?.[i] ?? 0), inside: t === "lock" ? (g ? g.keys[i] : L.keys[i]) : 0 });
    if (i === L.start && t === "floor") drawTile(ctx, "start", x * s, y * s, s);
    const bt = g ? g.batts?.[i] : L.batts?.[i];
    if (bt > 0 && LOOK_ID !== "lab") drawTile(ctx, "battery", x * s, y * s, s, { power: bt });
    const k = t === "lock" ? 0 : g ? g.keys[i] : L.keys[i];
    if (k > 0 && LOOK_ID !== "lab") {
      drawTile(ctx, "key", x * s, y * s, s);
      if (k > 1) { ctx.fillStyle = C.key; ctx.font = `700 ${Math.round(s * .22)}px "JetBrains Mono"`; ctx.textAlign = "right"; ctx.fillText(k, x * s + s * .92, y * s + s * .3); }
    }
  }
  const ahead = S.mode === "play" && !S.editing;
  const tlArgs = ahead ? [derived().forecast, turn, derived().live.frames.length - 1] : [sim, turn, null];
  if (!f) return drawTimeline(...tlArgs);
  const d = S.mode === "play" && S.viewTurn == null && !S.editing ? derived() : null;
  // where the ghosts are headed if you wait
  const lines = [];
  // the middle of a robot this moment, in squares, and whether it's on its way somewhere
  const whereNow = (c) => {
    const at = (i) => [i % L.w + .5, Math.floor(i / L.w) + .52], mv = S.anim?.moves.find((m) => m.c.k === c.k && !m.leaving);
    if (!mv || mv.from === mv.to || mv.fadeIn) return [...at(c.pos), false];
    const q = Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur), e = mv.late ? Math.pow(q, S.anim.rolling ? 3 : 2.2) : S.anim.rolling ? q : 1 - (1 - q) * (1 - q), [a, b] = [at(mv.from), at(mv.to)];
    return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, true];
  };
  if (d) {
    for (const c of f.copies) {
      if (c.k === S.game.live || !c.here) continue;
      const pts = [], from = NEW && whereNow(c);
      if (from?.[2]) pts.push([from[0] * s, from[1] * s, aged(c)]);
      for (let t = turn; t < d.forecast.frames.length; t++) {
        const fc = d.forecast.frames[t].copies[c.k];
        if (!fc || !(fc.here || fc.gone || fc.done)) break;
        let X = (fc.pos % L.w + .5) * s, Y = (Math.floor(fc.pos / L.w) + (NEW ? .52 : STAND.track)) * s; const q = pts[pts.length - 1];
        if (!fc.here && q) { X = q[0] + (X - q[0]) * .45; Y = q[1] + (Y - q[1]) * .45; } // up to the edge of the portal
        if (!q || q[0] !== X || q[1] !== Y) pts.push([X, Y, lifeOffset(c.k) + (fc.local ?? 0)]);
        if (!fc.here) break;
      }
      if (pts.length > 1) lines.push(() => fate(ctx, s, pts.map(([x, y, a]) => [x / s, y / s, a]), hueColor(aged(c)), L.tiles.map((t, i) => [i % L.w, Math.floor(i / L.w), t]).filter((q) => ["lock", "socket", "plate"].includes(q[2]) && q[1] * L.w + q[0] !== c.pos), hueColor, f.copies.filter((q) => q !== c && q.here).map(whereNow)));
      ctx.globalAlpha = 1;
    }
    // knocked off course: a dashed outline where it was last time
    if (d.expected) for (const c of f.copies) {
      if (c.k >= S.game.live) continue;
      const ef = d.expected.frames[Math.min(turn, d.expected.frames.length - 1)]?.copies[c.k];
      if (!ef || !ef.here || (c.here && ef.pos === c.pos)) continue;
      const x = ef.pos % L.w, y = Math.floor(ef.pos / L.w);
      ctx.strokeStyle = colorAt(c.k, c.local); ctx.globalAlpha = .55; ctx.lineWidth = Math.max(1, s * .04);
      ctx.setLineDash([s * .08, s * .06]); rr(ctx, x * s + s * .14, y * s + s * .14, s * .72, s * .72, s * .2); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
  }
  // plates and locks someone is standing on: the player hides the tile, so light a ring round it,
  // and show the lock's keyholes filling with the keys the one on it holds
  for (const c of f.copies) {
    if (!c.here) continue;
    const t = L.tiles[c.pos];
    if (t !== "plate" && t !== "lock" && t !== "socket") continue;
    const x = c.pos % L.w, y = Math.floor(c.pos / L.w), on = t === "plate" || (t === "lock" ? f.latched[c.pos] : f.power[c.pos] > 0);
    ctx.strokeStyle = PAL[Math.max(0, L.color?.[c.pos] ?? 0)].main; ctx.lineWidth = Math.max(2, s * .06); ctx.globalAlpha = on ? .95 : .5;
    if (LOOK_ID === "lab") ctx.globalAlpha = 0; else if (!on) ctx.setLineDash([s * .07, s * .06]);
    rr(ctx, x * s + s * .04, y * s + s * .04, s * .92, s * .92, s * .26); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  // the first level points at its flag until you move
  if (!NEW && S.levelId === LEVELS[0].id && S.mode === "play" && !S.editing && turn === 0 && L.goal >= 0) {
    const gx = (L.goal % L.w + .5) * s, gy = (Math.floor(L.goal / L.w) + .5) * s;
    for (const o of [0, .5]) {
      const p = (performance.now() / 1600 + o) % 1;
      ctx.strokeStyle = C.goal; ctx.lineWidth = s * .05; ctx.globalAlpha = .8 * (1 - p);
      ctx.beginPath(); ctx.arc(gx, gy, s * (.45 + p * .7), 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (!up3) light(["belt", "door", "portal"]);
  if (LOOK_ID === "lab" && !up3) wallClock(ctx, L, s, Math.round(watch.shown), $("clock").classList.contains("back"));
  // wires go on top of the tiles (and over walls) so they're always visible, under the copies
  drawWires(ctx, L, s, g);
  for (const line of lines) line();
  if (LOOK_ID === "lab") L.tiles.forEach((t, i) => {
    const x = (i % L.w) * s, y = Math.floor(i / L.w) * s, n = (g ?? L).batts?.[i], k = t === "lock" ? 0 : (g ?? L).keys[i];
    if (n > 0) drawTile(ctx, "battery", x, y, s, { power: n });
    if (k > 0) drawTile(ctx, "key", x, y, s);
    if (k > 1) { ctx.fillStyle = C.key; ctx.font = `700 ${Math.round(s * .22)}px "JetBrains Mono"`; ctx.textAlign = "right"; ctx.fillText(k, x + s * .92, y + s * .3); }
  });
  // copies, tweened from the last frame shown
  const k = S.anim ? Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur) : 1;
  const ease = S.anim?.rolling ? k : 1 - (1 - k) * (1 - k);
  if (k >= 1) S.anim = null;
  // crates, sliding with the same step as the copies
  const crateK = S.anim?.crates ? ease : 1;
  const stands = [];
  (f.crates || []).forEach((pos, ci) => {
    const from = S.anim?.crates?.[ci]?.from ?? pos, to = S.anim?.crates?.[ci]?.to ?? pos;
    const x = from % L.w + (to % L.w - from % L.w) * crateK, y = Math.floor(from / L.w) + (Math.floor(to / L.w) - Math.floor(from / L.w)) * crateK;
    if (up3) up3.crates.push([x, y]); else stands.push([y + .95, () => drawTile(ctx, "crate", x * s, y * s, s)]);
  });
  if (doorTop && !up3) L.tiles.forEach((t, i) => { if (t === "door" && f.open?.[Math.max(0, L.color?.[i] ?? 0)]) { const x = i % L.w, y = Math.floor(i / L.w); stands.push([y + .15, () => doorTop(ctx, x * s, y * s, s, { col: L.color?.[i], open: true })]); } });
  stands.sort((a, b) => a[0] - b[0]);
  const upTo = (y) => { while (stands.length && stands[0][0] <= y) stands.shift()[1](); };
  S.drawn = []; // what was drawn this frame (where each copy is), so a test can compare live play and replay
  // mid-step, draw the step's moves; at rest, draw the frame. The same for live play and the replay
  const shown = S.anim ? S.anim.moves : f.copies.filter((c) => c.here).map((c) => ({ c, from: c.pos, to: c.pos }));
  const rowOf = (m) => Math.floor(m.from / L.w) + (Math.floor(m.to / L.w) - Math.floor(m.from / L.w)) * ease;
  const playing = S.mode !== "paradox" && S.mode !== "solved";
  for (const m of [...shown].sort((a, b) => rowOf(a) - rowOf(b))) {
    const was = g !== f && !m.fadeIn ? g.copies[m.c.k] : null, c = was?.here ? { ...m.c, batts: was.batts, keys: was.keys } : m.c, fx = m.from % L.w, fy = Math.floor(m.from / L.w), tx = m.to % L.w, ty = Math.floor(m.to / L.w);
    // stepping through a door that is opening right now: wait a beat, then roll in under it
    const e = m.late ? Math.pow(k, S.anim?.rolling ? 3 : 2.2) : ease;
    let x = fx + (tx - fx) * e, y = fy + (ty - fy) * e;
    const alpha = m.fadeIn ? ease : 1;
    if (m.bump) { const p = Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur), k = m.reach * Math.sin(Math.PI * p); x += m.bump[0] * k; y += m.bump[1] * k; }
    S.drawn.push({ k: c.k, x, y, age: lifeOffset(c.k) + c.local, leaving: !!m.leaving });
    upTo(y + STAND.at);
    drawCopy(ctx, c, x * s, y * s, s, { alpha, live: !m.leaving && c.k === S.game.live && playing, rec: c.k !== S.game.live && playing });
    if (m.leaving) continue;
    if (c.nudged) { ctx.strokeStyle = C.nudge; ctx.lineWidth = Math.max(1.5, s * .05); ctx.globalAlpha = .9; rr(ctx, x * s + s * .06, y * s + s * .06, s * .88, s * .88, s * .24); ctx.stroke(); ctx.globalAlpha = 1; }
  }
  upTo(Infinity);
  for (const c of f.copies) if ((c.here || c.dead) && L.tiles[c.pos] === "door" && !c.batts) drawTile(ctx, "doortop", (c.pos % L.w) * s, Math.floor(c.pos / L.w) * s, s, { col: L.color[c.pos], open: f.open[Math.max(0, L.color[c.pos])] });
  for (const c of f.copies) if (c.here && (g.power[c.pos] > 0 || (L.tiles[c.pos] === "lock" && g.keys[c.pos] > 0))) if (up3) up3.tags.push({ x: c.pos % L.w, y: Math.floor(c.pos / L.w), col: Math.max(0, L.color[c.pos]), n: g.power[c.pos] || null }); else badge(ctx, (c.pos % L.w) * s, Math.floor(c.pos / L.w) * s, s, PAL[Math.max(0, L.color[c.pos])], g.power[c.pos] || null);
  if (NEW) L.tiles.forEach((t, i) => { if (t === 'goal') drawTile(ctx, 'goalsign', (i % L.w) * s, Math.floor(i / L.w) * s, s); });
  // whoever a door crushed stays there, flattened, so you can see what happened
  if (!S.anim) for (const c of f.copies) if (c.dead) {
    ctx.save(); ctx.translate((c.pos % L.w - .12) * s, (Math.floor(c.pos / L.w) + .62) * s); ctx.scale(1.24, .36);
    self(ctx, 0, 0, s, { hue: hueOf(lifeOffset(c.k) + c.local), face: "down", age: null, keys: 0, batts: 0, crushed: true }); ctx.restore();
  }
  if (tagged) for (const c of f.copies) if (c.here && L.tiles[c.pos] === "portal" && !S.anim) tag(ctx, (c.pos % L.w) * s, Math.floor(c.pos / L.w) * s, s, `t=${L.portalT?.[L.pairOf[c.pos]] ?? 0}`);
  // copies still waiting inside the portal for the exit to clear
  for (const exit of L.pouts) {
    const waiting = f.copies.filter((c) => c.waiting && c.exit === exit).length;
    if (!waiting) continue;
    const x = exit % L.w, y = Math.floor(exit / L.w);
    ctx.fillStyle = C.portal; ctx.font = `700 ${Math.round(s * .22)}px "JetBrains Mono"`; ctx.textAlign = "left";
    ctx.fillText(`+${waiting}`, x * s + s * .06, y * s + s * .26);
  }
  // a flash on the portal when you come back out of it
  S.flashes = S.flashes.filter((fl) => performance.now() - fl.at < 900);
  for (const fl of S.flashes) {
    const t = (performance.now() - fl.at) / 900;
    if (t < 0) continue; // not yet: it lands when its step's slide does
    {
      const x = (fl.pos % L.w + .5) * s, y = (Math.floor(fl.pos / L.w) + .5) * s;
      if (fl.squash) {
        // flattened against the floor by the door, fading out
        const h = s * .7 * Math.max(.12, 1 - t * 2.5), w = s * .7 * (1 + Math.min(1, t * 2.5) * .35);
        ctx.fillStyle = fl.squash; ctx.globalAlpha = 1 - t;
        rr(ctx, x - w / 2, y + s * .35 - h, w, h, Math.min(h / 2, s * .12)); ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = fl.color || C.portal; ctx.globalAlpha = 1 - t; ctx.lineWidth = s * .08;
      // a seal closes inward onto the portal; every other flash rings outward
      ctx.beginPath(); ctx.arc(x, y, s * (fl.seal ? 1.1 - t * .75 : .3 + t * .9), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  if (S.mode === "paradox") drawBreak(ctx, L, s, f, turn);
  if (up3) view3.draw({ L, wires: wiresOf(L), ...up3, pressed: (i) => onTile.has(i) || crateOn.has(i), lift: (i) => lifts.v[i]?.k ?? 0, clock: Math.round(watch.shown), back: $("clock").classList.contains("back") });
  // the editor: a see-through ghost of the tool under the pointer (erasing shows a dashed outline)
  if (S.editing && S.hover >= 0 && S.hover < L.w * L.h) {
    const x = (S.hover % L.w) * s, y = Math.floor(S.hover / L.w) * s, id = S.dragTool || (S.tool === "move" ? "" : S.tool), idle = !id && (S.sel || S.marq);
    ctx.save(); ctx.globalAlpha = .5;
    if (id === "floor") { ctx.strokeStyle = C.muted; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); rr(ctx, x + 3, y + 3, s - 6, s - 6, s * .16); ctx.stroke(); }
    else if (idle) { /* the selection box says enough */ }
    else if (!id) { ctx.strokeStyle = C.text; ctx.lineWidth = 2; rr(ctx, x + 3, y + 3, s - 6, s - 6, s * .16); ctx.stroke(); }
    else if (id === "key" || id === "crate") drawTile(ctx, id, x, y, s);
    else if (id === "battery") drawTile(ctx, id, x, y, s, { power: POWER });
    else if (id === "start") drawCopy(ctx, { k: 0, local: 0, face: "down", keys: 0, batts: 0 }, x, y, s, { alpha: 1, noAge: true });
    else {
      const base = id.replace(/[BC]$/, ""), col = id.endsWith("B") ? 1 : id.endsWith("C") || id === "cell" ? 2 : base === "belt" ? -1 : 0;
      if (base !== "wall" && base !== "cell") { ctx.fillStyle = C.floor; ctx.fillRect(x, y, s, s); }
      drawTile(ctx, base, x, y, s, { n: 1, open: false, col, power: 6, max: 6, dir: "right", tlabel: base === "portal" ? "t=0" : "" });
    }
    ctx.restore();
  }
  const box = S.editing && (S.marq || S.sel);
  if (box) {
    ctx.save(); ctx.lineWidth = 2;
    rr(ctx, box.x * s + 1, box.y * s + 1, box.w * s - 2, box.h * s - 2, s * .16);
    ctx.fillStyle = "rgba(230,232,239,.1)"; ctx.fill();
    ctx.strokeStyle = C.bg; ctx.stroke(); ctx.strokeStyle = C.text; ctx.setLineDash([6, 5]); ctx.stroke();
    ctx.restore();
  }
  drawTimeline(...tlArgs);
}

// the whole window is the world: the level's walls carry on to the edges
let worldKey = null;
function drawWorld(L, s) {
  const cv = $("world"), r = board.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  const key = [r.left, r.top, s, W, H, dpr, L.tiles.join(""), S.screen, $("timeline-wrap").offsetHeight].join();
  if (key === worldKey) return; worldKey = key;
  cv.width = W * dpr; cv.height = H * dpr; const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  // the parts of the window with words or buttons on them, in tiles
  const pad = 6, keep = [".tc-head > *", "#timeline-wrap", ".tc-acts .btn", ".tc-pad .btn", ".tc-logo", ".tc-menu-list .btn", "mike-footer"].flatMap((q) => [...document.querySelectorAll(q)]).map((e) => e.getBoundingClientRect()).filter((e) => e.width)
    .map((e) => ({ x0: (e.left - pad - r.left) / s, x1: (e.right + pad - r.left) / s, y0: (e.top - pad - r.top) / s, y1: (e.bottom + pad - r.top) / s }));
  world(c, L, s, r.left, r.top, { keep, x0: Math.floor(-r.left / s) - 1, y0: Math.floor(-r.top / s) - 1, x1: Math.ceil((W - r.left) / s) + 1, y1: Math.ceil((H - r.top) / s) + 1 });
}

// ---------- timeline: a row for you and one for each past self ----------
let tgeo = null;
// nowT: in play, the turn you've reached; the rest of the rows is what happens if you wait, dimmed
// the timeline: a lane per stretch of you, labeled by a little square of that self, and a playhead
function drawTimeline(sim, turn, nowT) {
  // big screens zoom the controls (style.css): draw in the canvas's own pixels, at the sharpness on screen
  const wrap = $("timeline-wrap"), box = wrap.getBoundingClientRect(), zoom = box.width / wrap.offsetWidth || 1;
  const dpr = (window.devicePixelRatio || 1) * zoom;
  // room for every stretch of you the level allows (one per portal, plus the first), so the board
  // doesn't shrink when you go back in time and a lane is added
  const rows = Math.max(1, sim.copies.length, (S.L?.pins.length ?? 0) + 1);
  const tight = rows > 5, rowH = tight ? 15 : 22, top = 4, bottom = 4;
  const W = wrap.offsetWidth, H = top + rows * rowH + bottom;
  if (tl.width !== Math.round(W * dpr) || tl.height !== Math.round(H * dpr)) { tl.width = Math.round(W * dpr); tl.height = Math.round(H * dpr); tl.style.height = H + "px"; }
  const ctx = tctx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  let end = sim.frames.length - 1;
  if (nowT != null) {
    let busy = nowT;
    for (const c of sim.copies) if (c.k !== S.game.live) busy = Math.max(busy, c.gone >= 0 ? c.gone : c.emerged + (S.game.tapes[c.k]?.length || 0));
    end = Math.min(end, busy + 1);
  }
  const chip = tight ? 13 : 20, th = tight ? 6 : 9, lab = chip + 10 + th / 2, rightPad = th / 2 + 2, last = Math.max(end, 10);
  const X = (t) => lab + (t / last) * (W - lab - rightPad);
  tgeo = { X, lab, last, W, end, rightPad };
  const laneTop = top, laneBot = top + rows * rowH, px = X(turn);
  const fr = sim.frames[Math.min(turn, sim.frames.length - 1)];
  for (const c of sim.copies) {
    const y = laneTop + c.k * rowH + rowH / 2, isLive = c.k === S.game.live;
    // the self's color on the board right now (before it's out, the color it comes out with)
    let here = fr?.copies[c.k];
    for (let t = Math.min(turn, sim.frames.length - 1); !here && t >= 0; t--) here = sim.frames[t]?.copies[c.k]; // gone: its last color
    const col = here ? hueColor(aged(here)) : colorAt(c.k, 0);
    self(ctx, 0, y - rowH * .54, rowH * 1.02, { hue: hueOf(here ? aged(here) : lifeOffset(c.k)), face: "down", live: isLive && S.mode !== "solved", rec: !isLive && S.mode !== "solved", age: null, keys: 0, batts: 0, noShadow: true, icon: true });
    const stop = c.gone >= 0 ? c.gone : c.goal >= 0 ? c.goal : c.dead >= 0 ? c.dead : -1;
    const from = Math.max(0, c.emerged), to = stop >= 0 ? Math.min(stop, end) : end;
    // waiting inside the portal before it came out
    if (c.emerged > 0) { ctx.strokeStyle = C.portal; ctx.globalAlpha = .7; ctx.setLineDash([2, 4]); ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(X(0), y); ctx.lineTo(X(c.emerged), y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    if (c.emerged >= 0 && to > from) {
      // full color up to now, dim after it: the playhead is the boundary
      const x0 = X(from), x1 = X(to), xm = Math.max(x0, Math.min(x1, px));
      ctx.save(); rr(ctx, x0 - th / 2, y - th / 2, x1 - x0 + th, th, th / 2); ctx.clip();
      if (NEW) { const g = ctx.createLinearGradient(x0, 0, x1, 0), n = Math.max(1, Math.min(60, to - from)); for (let i = 0; i <= n; i++) g.addColorStop(i / n, hueColor(lifeOffset(c.k) + (to - from) * i / n)); ctx.fillStyle = g; } else ctx.fillStyle = col;
      ctx.fillRect(x0 - th, y - th, xm - x0 + th, th * 2);
      ctx.globalAlpha = K.light ? .28 : NEW ? .42 : .6; ctx.fillRect(xm, y - th, x1 - xm + th, th * 2);
      ctx.restore();
    }
    // crushed by a door
    if (c.dead >= 0 && c.dead <= end) { const dx = X(c.dead); ctx.strokeStyle = C.danger; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(dx - 4, y - 4); ctx.lineTo(dx + 4, y + 4); ctx.moveTo(dx + 4, y - 4); ctx.lineTo(dx - 4, y + 4); ctx.stroke(); }
  }
  // dragging back over a timeline you haven't finished: the turns after now are only a forecast
  if (nowT != null && end > nowT) { ctx.fillStyle = K.page + (K.light ? "8c" : "4d"); ctx.fillRect(X(nowT) + 1, laneTop, X(end) - X(nowT) + rightPad, rows * rowH); }
  if (S.mode === "paradox") { const x = Math.round(X(theBreak().turn)); ctx.fillStyle = "rgba(224,60,85,.25)"; ctx.fillRect(x, laneTop, X(end) - x, rows * rowH); ctx.fillStyle = C.danger; ctx.fillRect(x - 1, laneTop, 3, rows * rowH); }
  // the playhead: a round handle on your lane, like a video player's, with a thin line through the
  // rest of the lanes. The pocketwatch says which turn it is
  const hy = laneTop + Math.min(S.game.live, sim.copies.length - 1) * rowH + rowH / 2, hr = tight ? 6 : 8;
  if (sim.copies.length > 1) { ctx.fillStyle = K.ink; ctx.fillRect(px - .75, laneTop, 1.5, sim.copies.length * rowH); }
  ctx.fillStyle = K.ink; ctx.strokeStyle = K.page; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, hy, hr, 0, 7); ctx.fill(); ctx.stroke();
}

function turnAt(ev) {
  if (!tgeo) return 0;
  const r = tl.getBoundingClientRect(), x = (ev.clientX - r.left) * tgeo.W / r.width;
  const t = Math.round(((x - tgeo.lab) / (tgeo.W - tgeo.lab - tgeo.rightPad)) * tgeo.last);
  return Math.max(0, Math.min(tgeo.end, t));
}
tl.addEventListener("pointerdown", (e) => {
  if (S.editing) return;
  tl.setPointerCapture(e.pointerId);
  // the tooltip would cover the board you're dragging to see: put it away until you let go
  const w = $("timeline-wrap"), tip = w.dataset.tooltip;
  if (tip) { delete w.dataset.tooltip; tl.addEventListener("lostpointercapture", () => { w.dataset.tooltip = tip; }, { once: true }); }
  S.replay = null; S.viewTurn = turnAt(e); S.anim = null; updateHint();
});
tl.addEventListener("pointermove", (e) => {
  if (!tl.hasPointerCapture(e.pointerId)) return;
  const t = turnAt(e);
  if (t !== S.viewTurn) { S.viewTurn = t; updateHint(); }
});

// ---------- editor ----------
const TOOLS = [
  ["move", "Select and move (V): drag a piece to move it, or drag across empty tiles to select an area"],
  ["wall", "Wall (W)"], ["floor", "Erase (E)"], ["start", "Start"], ["goal", "Goal"],
  ["portal", "Portal: takes you back to t=0 on the same tile, once. Add more for more trips back"],
  ["key", "Key"], ["battery", "Battery: walk onto it to pick it up. Its number is its charge in turns: scroll over it to change it (past 20 it never runs out)"], ["crate", "Crate: walk into it to push it. Holds plates down"],
  ["cell", "Battery cell: a battery built into a wall. Battery doors stay open while it has charge, one turn per number. Scroll over it to change its charge"],
  ["doorC", "Battery door: open while a battery cell has charge"],
  ["belt", "Conveyor: carries whoever or whatever crate is on it one tile each turn, before anyone steps. Click it again to turn it; after a full turn it becomes a teal-powered belt, then a blue one, which only run while their color is on"],
  ["plate", "Plate: doors of its color open while every plate of that color is held down"], ["plateB", "Plate, blue"],
  ["door", "Door"], ["doorB", "Door, blue"],
  ["lock", "Lock: walk onto it holding a key to put the key in. Once every lock of a color has a key, its doors open for good"], ["lockB", "Lock, blue"],
  ["socket", "Socket: step on it holding a battery to put it in; doors of its color stay open while it has charge. Step on it with empty hands to take the battery back out"], ["socketB", "Socket, blue"],
];
function buildTools() {
  const box = $("tools");
  for (const [id, label] of TOOLS) {
    const b = document.createElement("button");
    b.className = "tool" + (id === S.tool ? " is-active" : "");
    b.dataset.tooltip = label; b.dataset.tool = id;
    const cv = document.createElement("canvas");
    cv.width = cv.height = 48;
    const c = cv.getContext("2d");
    if (id !== "wall") { c.fillStyle = C.floor; rr(c, 2, 2, 44, 44, 8); c.fill(); }
    if (id === "floor") { c.strokeStyle = C.muted; c.lineWidth = 2; c.setLineDash([5, 4]); rr(c, 3, 3, 42, 42, 8); c.stroke(); }
    const base = id.replace(/[BC]$/, "");
    if (id === "move") {
      // four arrows out from the middle
      c.fillStyle = C.text; c.strokeStyle = C.text; c.lineWidth = 3; c.lineJoin = "round";
      c.beginPath(); c.moveTo(15, 9); c.lineTo(15, 35); c.lineTo(21.5, 29); c.lineTo(26, 39); c.lineTo(31, 36.7); c.lineTo(26.5, 27); c.lineTo(35, 26.5); c.closePath(); c.fill(); c.stroke();
    } else drawTile(c, base === "floor" ? "floor" : base, 0, 0, 48, { n: 1, open: false, icon: true, col: id.endsWith("B") ? 1 : id.endsWith("C") || id === "cell" ? 2 : 0, power: id === "battery" ? POWER : 6, max: 6 });
    b.appendChild(cv);
    const pick = () => pickTool(id);
    // a click picks it as the brush; dragging it onto the board places one and keeps the brush you had
    b.addEventListener("pointerdown", (e) => {
      if (id === "move" || e.button !== 0) { pick(); return; }
      e.preventDefault();
      const x0 = e.clientX, y0 = e.clientY;
      let dragging = false;
      const mv = (ev) => {
        if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) dragging = true;
        if (dragging) { S.dragTool = id; S.hover = cellAt(ev); }
      };
      const up = (ev) => {
        removeEventListener("pointermove", mv); removeEventListener("pointerup", up);
        if (dragging) { const i = cellAt(ev); if (S.editing && i >= 0) { step(); paint(i, false, id); } S.dragTool = null; S.hover = -1; }
        else pick();
      };
      addEventListener("pointermove", mv); addEventListener("pointerup", up);
    });
    box.appendChild(b);
  }
}
function pickTool(id) {
  S.tool = id;
  if (id !== "move") S.sel = null;
  $("tools").querySelectorAll(".tool").forEach((t) => t.classList.toggle("is-active", t.dataset.tool === id));
  showEditBar();
}
function setEditing(on, leaving = false) {
  S.editing = on; S.sel = S.marq = null;
  document.body.classList.toggle("editing", on);
  $("rail").hidden = !on;
  if (on) pickTool("move"); // the editor always opens on select and move (Mike)
  // painting shows the panel; playing shows the header's pencil, which comes back here
  $("editor-panel").hidden = !on;
  // a refresh in the editor comes back to it (your own level is in the link already)
  if (on && builtIn()) sessionStorage.setItem("tcf:editing", S.levelId); else sessionStorage.removeItem("tcf:editing");
  showEditButtons();
  if (!on) S.playable = checkLevel(S.L).length === 0;
  if (!leaving) restart();
}
// the level's link, packed ahead of time: iPhones only allow copying right inside the tap
let levelLink = "";
function packLink() {
  const L = S.L;
  packLevel(levelToText(L)).then((z) => { if (S.L === L) levelLink = `${location.origin}${location.pathname}#z=${z}`; }).catch(() => {});
}
// the header's pencil (while playing) and the editor's reset (built-in levels)
function showEditButtons() {
  packLink();
  $("edit-level").hidden = S.editing;
  $("reset").hidden = !builtIn(); $("reset").disabled = !isEdited();
  showEditBar();
}
const BLANK = `##########
#S.......#
#........#
#........#
#........#
#P.......#
#####G####`;
function openEditor(text) {
  showScreen(null);
  const t = text || localStorage.getItem("tcf:custom") || BLANK;
  localStorage.setItem("tcf:custom", t);
  setLevelHash(t);
  loadLevel("custom", t, "Your level");
  setEditing(true);
}
// the editor paints by editing the level's text, one char per tile (engine.js parseLevel)
const TOOL_CHAR = { wall: "#", floor: ".", key: "k", battery: "b", crate: "c", start: "S", portal: "P", goal: "G", cell: "u", doorC: "F", belt: ">",
  plate: "p", plateB: "q", door: "D", doorB: "E", lock: "1", lockB: "2", socket: "s", socketB: "t" };
// The level's text split into a grid and its "@" numbers (gate turns, battery cell and battery
// charges, in reading order), so a tile can be changed and its number kept in step
const NUMBERED = { g: 6, u: 6, b: 4, A: FOREVER, B: FOREVER }; // and the number a new one starts with
function splitText(text) {
  const rows = text.split("\n");
  const nums = rows[rows.length - 1].startsWith("@") ? rows.pop().slice(1).trim().split(/\s+/).map((n) => (n === "∞" ? FOREVER : Number(n))) : [];
  const grid = rows.map((r) => [...r]);
  // fill in numbers a level left out (its batteries default to full)
  let n = 0; for (const r of grid) for (const c of r) if (NUMBERED[c] != null) { if (!(nums[n] > 0)) nums[n] = c === "b" ? POWER : 8; n++; }
  return { grid, nums: nums.slice(0, n) };
}
const joinText = ({ grid, nums }) => grid.map((r) => r.join("")).join("\n") + (nums.length ? "\n@ " + nums.map((n) => (n === FOREVER ? "∞" : n)).join(" ") : "");
const numIndex = (grid, i, w) => grid.flat().slice(0, i).filter((c) => NUMBERED[c] != null).length;
// put ch at tile i (num: the number it carries, if it's a numbered thing)
function setChar(T, i, ch, w, num) {
  const x = i % w, y = Math.floor(i / w), old = T.grid[y][x];
  if (old === ch && num == null) return;
  if (NUMBERED[old] != null) T.nums.splice(numIndex(T.grid, i, w), 1);
  if (ch === "S" || ch === "G") for (const r of T.grid) for (let j = 0; j < r.length; j++) if (r[j] === ch) r[j] = ".";
  T.grid[y][x] = ch;
  if (NUMBERED[ch] != null) T.nums.splice(numIndex(T.grid, i, w), 0, num ?? NUMBERED[ch]);
}
function paint(i, erase = false, toolId = null) {
  const L = S.L, tool = erase ? "floor" : toolId || S.tool;
  const prevText = levelToText(L), T = splitText(prevText);
  const x = i % L.w, y = Math.floor(i / L.w), cur = T.grid[y][x];
  // clicking a belt again turns it a quarter turn clockwise; after a full turn it switches to a
  // teal-powered belt, then a blue-powered one, then back to a plain one
  const TURN = { ">": "v", v: "<", "<": "^", "^": "→", "→": "↓", "↓": "←", "←": "↑", "↑": "⇒", "⇒": "⇓", "⇓": "⇐", "⇐": "⇑", "⇑": ">" };
  setChar(T, i, tool === "belt" && TURN[cur] ? TURN[cur] : TOOL_CHAR[tool], L.w);
  const text = joinText(T);
  if (text !== prevText) saveLevel(text);
}
// scroll over a battery cell, battery or gate: its number goes up or down
function nudgeNumber(i, d) {
  if (i < 0) return false;
  const L = S.L, prevText = levelToText(L), T = splitText(prevText);
  const x = i % L.w, y = Math.floor(i / L.w);
  if (NUMBERED[T.grid[y][x]] == null) return false;
  const k = numIndex(T.grid, i, L.w);
  // past 20 it never runs out
  T.nums[k] = T.nums[k] === FOREVER ? (d < 0 ? 20 : FOREVER) : T.nums[k] + d > 20 ? FOREVER : Math.max(1, T.nums[k] + d);
  const text = joinText(T);
  if (text !== prevText) { if (S.sel) S.sel = { x: S.sel.x, y: S.sel.y, w: S.sel.w, h: S.sel.h }; saveLevel(text, true); };
  return true;
}
// ---------- selecting ----------
// A level as rows of { c, n }: each tile's char, and its number if it carries one
function cellsOf(text) {
  const T = splitText(text); let k = 0;
  return T.grid.map((r) => r.map((c) => ({ c, n: NUMBERED[c] != null ? T.nums[k++] : null })));
}
const textOf = (cells) => joinText({ grid: cells.map((r) => r.map((t) => t.c)), nums: cells.flat().filter((t) => NUMBERED[t.c] != null).map((t) => t.n ?? NUMBERED[t.c]) });
const copyCells = (cells) => cells.map((r) => r.slice());
// what's left where a piece was: floor, or wall on the level's edge and where a battery cell was
const leftBehind = (cells, x, y) => ({ c: x === 0 || y === 0 || y === cells.length - 1 || x === cells[0].length - 1 || cells[y][x].c === "u" ? "#" : ".", n: null });
const boxOf = (a, b, w) => { const ax = a % w, ay = Math.floor(a / w), bx = b % w, by = Math.floor(b / w); return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(ax - bx) + 1, h: Math.abs(ay - by) + 1 }; };
const regionOf = (cells, b) => cells.slice(b.y, b.y + b.h).map((r) => r.slice(b.x, b.x + b.w));
// A selection that has been moved or pasted floats: it keeps the level under it, so dragging it
// around doesn't wipe out what it passes over
function lift(sel) {
  if (sel.content) return;
  const cells = cellsOf(levelToText(S.L));
  sel.content = regionOf(cells, sel);
  sel.under = copyCells(cells);
  for (let y = sel.y; y < sel.y + sel.h; y++) for (let x = sel.x; x < sel.x + sel.w; x++) sel.under[y][x] = leftBehind(cells, x, y);
}
function setCell(cells, x, y, t) {
  // one start and one goal: putting one down takes the other away
  if (t.c === "S" || t.c === "G") for (const r of cells) for (let j = 0; j < r.length; j++) if (r[j].c === t.c) r[j] = { c: ".", n: null };
  cells[y][x] = t;
}
function placeSel() {
  const { x, y, content, under } = S.sel, out = copyCells(under);
  content.forEach((r, j) => r.forEach((t, i) => { if (t && out[y + j]?.[x + i]) setCell(out, x + i, y + j, t); }));
  saveLevel(textOf(out), true);
  showEditBar();
}
function moveSelTo(x, y) {
  const sel = S.sel; if (!sel) return;
  x = Math.max(0, Math.min(S.L.w - sel.w, x)); y = Math.max(0, Math.min(S.L.h - sel.h, y));
  if (x === sel.x && y === sel.y) return;
  lift(sel); sel.x = x; sel.y = y; placeSel();
}
let clip = null;
function pasteCells(content, x, y) {
  const cells = cellsOf(levelToText(S.L)), has = (c) => cells.flat().some((t) => t.c === c);
  const w = Math.min(content[0].length, S.L.w), h = Math.min(content.length, S.L.h);
  // a copy doesn't steal the level's start or goal: that tile is left as it was
  content = content.slice(0, h).map((r) => r.slice(0, w).map((t) => ((t.c === "S" || t.c === "G") && has(t.c) ? null : t)));
  step(); pickTool("move");
  S.sel = { x: Math.max(0, Math.min(S.L.w - w, x)), y: Math.max(0, Math.min(S.L.h - h, y)), w, h, content, under: cells };
  placeSel();
}
// the selected battery or battery cell, if that's what is selected
const selCharge = () => { const b = S.sel; return b && b.w === 1 && b.h === 1 && NUMBERED[splitText(levelToText(S.L)).grid[b.y]?.[b.x]] != null ? b.y * S.L.w + b.x : -1; };
const ED = {
  undo: () => timeTravel("undo", "redo"),
  redo: () => timeTravel("redo", "undo"),
  copy: () => { if (S.sel) { clip = { cells: regionOf(cellsOf(levelToText(S.L)), S.sel), x: S.sel.x, y: S.sel.y }; showEditBar(); } },
  cut: () => { if (S.sel) { ED.copy(); ED.delete(); } },
  delete: () => { if (!S.sel) return; step(); lift(S.sel); saveLevel(textOf(S.sel.under)); S.sel = null; showEditBar(); },
  // under the pointer if it's on the board, else one tile over from where it was copied
  paste: () => {
    if (!clip) return;
    const w = clip.cells[0].length, h = clip.cells.length;
    if (S.hover >= 0) pasteCells(clip.cells, S.hover % S.L.w - (w - 1 >> 1), Math.floor(S.hover / S.L.w) - (h - 1 >> 1));
    else pasteCells(clip.cells, (S.sel?.x ?? clip.x) + 1, (S.sel?.y ?? clip.y) + 1);
  },
  duplicate: () => { if (S.sel) pasteCells(regionOf(cellsOf(levelToText(S.L)), S.sel), S.sel.x + 1, S.sel.y + 1); },
  less: () => { step(); nudgeNumber(selCharge(), -1); },
  more: () => { step(); nudgeNumber(selCharge(), 1); },
  all: () => { pickTool("move"); S.sel = { x: 0, y: 0, w: S.L.w, h: S.L.h }; showEditBar(); },
};
// the bar under the board while editing: grey out what can't be done right now
function showEditBar() {
  if (!S.L || !S.editing) return;
  const h = levelHistory(), sel = !!S.sel, num = selCharge() >= 0;
  const can = { undo: h.undo.length, redo: h.redo.length, cut: sel, copy: sel, duplicate: sel, delete: sel, paste: clip, less: num, more: num };
  document.querySelectorAll("[data-ed]").forEach((b) => (b.disabled = !can[b.dataset.ed]));
}
// an empty room the same size: the outer walls, the start and the goal stay
function clearLevel() {
  const cells = cellsOf(levelToText(S.L));
  saveLevel(textOf(cells.map((r, y) => r.map((t, x) => ("SG".includes(t.c) ? t : { c: x === 0 || y === 0 || y === cells.length - 1 || x === r.length - 1 ? "#" : ".", n: null })))));
}
// the tool that paints a tile's char (for picking a tile off the board)
function toolFor(ch) {
  const hit = Object.entries(TOOL_CHAR).find(([, c]) => c === ch);
  return hit ? hit[0] : ch === "C" ? "plate" : ch === "L" ? "lock" : ch === "M" ? "lockB" : "><^v←→↑↓⇐⇒⇑⇓".includes(ch) ? "belt" : null;
}
const pickTile = (i) => { const t = i >= 0 && toolFor(splitText(levelToText(S.L)).grid[Math.floor(i / S.L.w)][i % S.L.w]); if (t) pickTool(t); };

// ---------- undo ----------
// Every change to a level goes through saveLevel, which remembers the text it replaced. Changes made
// under the same step() (one brush stroke, one drag, one run of scrolling) undo together. Each level
// keeps its own history until the page is closed, so playing it or leaving and coming back is fine.
const HISTORY = {};
let stepId = 0;
const step = () => { stepId++; };
function levelHistory() {
  const now = levelToText(S.L);
  let h = HISTORY[S.levelId];
  if (!h || h.now !== now) h = HISTORY[S.levelId] = { now, undo: [], redo: [], step: -1 };
  return h;
}
function saveLevel(text, keepSel = false) {
  const h = levelHistory();
  if (text === h.now) return;
  if (h.step !== stepId) { h.undo.push(h.now); if (h.undo.length > 500) h.undo.shift(); }
  h.step = stepId; h.redo = []; h.now = text;
  if (!keepSel) S.sel = null;
  S.note = "";
  putLevel(text);
}
function timeTravel(from, to) {
  const h = levelHistory();
  let text;
  do text = h[from].pop(); while (text === h.now); // a drag that ended where it began
  if (text == null) return showEditBar();
  h[to].push(h.now); h.now = text; h.step = -1; S.sel = null;
  putLevel(text);
}
function putLevel(text) {
  if (builtIn()) storeEdit(S.levelId, text);
  else { localStorage.setItem("tcf:custom", text); setLevelHash(text); }
  if (!builtIn() && S.name !== "Your level") { S.name = "Your level"; $("level-name").textContent = S.name; document.title = `${S.name} · Time Combinator`; }
  S.L = parseLevel(text);
  S.playable = checkLevel(S.L).length === 0;
  restart();
  $("v-size").textContent = `${S.L.w} × ${S.L.h}`;
  showEditButtons();
}
function cellAt(e) {
  const r = board.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / geo.s), y = Math.floor((e.clientY - r.top) / geo.s);
  if (x < 0 || y < 0 || x >= S.L.w || y >= S.L.h) return -1;
  return y * S.L.w + x;
}
// you dragged the timeline to look at another turn, then clicked the board or pressed a move key: back
// to playing. In a solved level that means the replay carries on from there; one already running is
// never stopped by a stray click or key (Mike)
function comeBack() {
  if (S.mode === "solved" || S.mode === "paradox") { if (!S.replay && S.viewTurn != null) startReplay(); return; }
  if (S.viewTurn != null) { S.viewTurn = null; S.anim = null; updateHint(); }
}
let painting = -2;
board.addEventListener("pointerdown", (e) => {
  if (!S.editing) return comeBack();
  board.setPointerCapture(e.pointerId);
  step();
  const i = cellAt(e);
  if (e.altKey && e.button === 0) { pickTile(i); return; }
  // right click (or right drag) erases
  erasing = e.button === 2;
  if (S.tool === "move" && !erasing) { grab(i, e.shiftKey); return; }
  if (i < 0) return;
  S.sel = null; painting = i;
  // shift and drag fills a rectangle
  if (e.shiftKey && (erasing || !SINGLE.includes(S.tool))) { rect = { from: i, base: cellsOf(levelToText(S.L)) }; fillRect(i); }
  else paint(i, erasing);
});
const SINGLE = ["start", "portal", "goal"]; // placed one at a time, never painted in a stroke
let rect = null, drag = null;
function fillRect(to) {
  const w = S.L.w, b = boxOf(rect.from, to, w), cells = copyCells(rect.base), ch = erasing ? "." : TOOL_CHAR[S.tool];
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (cells[y][x].c !== ch) setCell(cells, x, y, { c: ch, n: NUMBERED[ch] ?? null });
  saveLevel(textOf(cells));
}
// the select tool goes down on tile i: drag the selection or a piece, or start a new box
function grab(i, box) {
  if (i < 0) { S.sel = null; return showEditBar(); }
  const w = S.L.w, x = i % w, y = Math.floor(i / w), b = S.sel;
  const inside = b && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
  if (!box && !inside) S.sel = "#.".includes(splitText(levelToText(S.L)).grid[y][x]) ? null : { x, y, w: 1, h: 1 };
  if (!box && S.sel) drag = { dx: x - S.sel.x, dy: y - S.sel.y };
  else { S.sel = null; S.marq = { x, y, w: 1, h: 1, from: i }; }
  showEditBar();
}
function letGo() {
  if (S.marq) { const { x, y, w, h } = S.marq; S.sel = w * h > 1 ? { x, y, w, h } : null; S.marq = null; showEditBar(); }
  drag = rect = null; painting = -2; erasing = false;
}
board.addEventListener("pointerup", letGo);
board.addEventListener("pointercancel", letGo);
// scrolling over a battery cell or battery changes its charge
let wheelOn = { i: -1, t: 0 };
board.addEventListener("wheel", (e) => {
  if (!S.editing) return;
  const i = cellAt(e), now = performance.now();
  // one run of scrolling on a tile is one undo
  if (i !== wheelOn.i || now - wheelOn.t > 800) step();
  wheelOn = { i, t: now };
  if (i >= 0 && nudgeNumber(i, e.deltaY < 0 ? 1 : -1)) e.preventDefault();
}, { passive: false });
board.addEventListener("pointermove", (e) => {
  if (S.editing && e.pointerType === "mouse") S.hover = cellAt(e);
  if (!S.editing || !board.hasPointerCapture(e.pointerId)) return;
  // off the board's edge counts as the nearest tile, for boxes and drags
  const i = cellAt(e), w = S.L.w, r = board.getBoundingClientRect();
  const x = Math.max(0, Math.min(w - 1, Math.floor((e.clientX - r.left) / geo.s))), y = Math.max(0, Math.min(S.L.h - 1, Math.floor((e.clientY - r.top) / geo.s)));
  if (S.marq) { S.marq = { ...boxOf(S.marq.from, y * w + x, w), from: S.marq.from }; return; }
  if (drag) return moveSelTo(x - drag.dx, y - drag.dy);
  if (rect) return fillRect(y * w + x);
  if (painting < 0 || i < 0 || i === painting || (!erasing && SINGLE.includes(S.tool))) return;
  // paint every tile the pointer crossed, so a fast stroke has no gaps
  const px = painting % w, py = Math.floor(painting / w), n = Math.max(Math.abs(x - px), Math.abs(y - py));
  for (let k = 1; k <= n; k++) paint(Math.round(py + (y - py) * k / n) * w + Math.round(px + (x - px) * k / n), erasing);
  painting = i;
});
let erasing = false;
board.addEventListener("pointerleave", () => { S.hover = -1; });
board.addEventListener("contextmenu", (e) => { if (S.editing) e.preventDefault(); });
// Take one column or row out without losing anything in it (Mike's goal vanished this way once):
// the last one inside the wall if it's only floor and wall, else the nearest one that's the same as
// its neighbor. If every one holds something or shapes the room, nothing goes, and the hint says so.
function shrink(T, w, h, cols) {
  const last = (cols ? w : h) - 2, line = (k) => (cols ? T.grid.map((r) => r[k]) : T.grid[k]).join("");
  const plain = (k) => /^[#.]+$/.test(line(k));
  let k = plain(last) ? last : -1;
  for (let j = last; k < 0 && j > 1; j--) if (plain(j) && plain(j - 1) && line(j) === line(j - 1)) k = j;
  if (k < 0) { note(`There's no spare ${cols ? "column" : "row"} to take out. Move or delete something first.`); return false; }
  if (cols) T.grid.forEach((r) => r.splice(k, 1)); else T.grid.splice(k, 1);
  return true;
}
// a message in the hint line for a few seconds
let noteTimer = 0;
function note(text) {
  S.note = text; updateHint(); clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { S.note = ""; updateHint(); }, 3500);
}
function resize(which) {
  // the grid without the "@" numbers
  const T = splitText(levelToText(S.L)), g = T.grid, w = S.L.w, h = S.L.h;
  if (which === "w+" && w < 24) g.forEach((r, y) => r.splice(w - 1, 0, y === 0 || y === h - 1 ? "#" : "."));
  if (which === "w-" && w > 4 && !shrink(T, w, h, true)) return;
  if (which === "h+" && h < 18) g.splice(h - 1, 0, [..."#" + ".".repeat(w - 2) + "#"]);
  if (which === "h-" && h > 4 && !shrink(T, w, h, false)) return;
  saveLevel(joinText(T));
}

// the editor's keys, ahead of the game's own
document.addEventListener("keydown", (e) => {
  if (!S.editing || S.screen || e.target.closest("input, textarea, select")) return;
  const k = e.key.toLowerCase(), mod = e.metaKey || e.ctrlKey;
  const ARROW = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[k];
  let run = null;
  if (mod && !e.altKey) run = k === "z" ? (e.shiftKey ? ED.redo : ED.undo) : { y: ED.redo, c: ED.copy, x: ED.cut, v: ED.paste, d: ED.duplicate, a: ED.all }[k];
  else if (!mod && !e.altKey) {
    if (ARROW && S.sel) run = () => { step(); moveSelTo(S.sel.x + ARROW[0], S.sel.y + ARROW[1]); };
    else if (k === "escape" && S.sel) run = () => { S.sel = null; showEditBar(); };
    else if (k === "enter" && !e.target.closest("button")) run = () => setEditing(false);
    else run = { delete: ED.delete, backspace: ED.delete, z: ED.undo, v: () => pickTool("move"), e: () => pickTool("floor"), w: () => pickTool("wall"), i: () => pickTile(S.hover) }[k];
  }
  if (!run) return;
  e.preventDefault(); e.stopImmediatePropagation(); run();
}, true);

// a clicked button lets go of the keyboard, so Enter and Space go back to the editor
for (const id of ["editor-panel", "edbar"]) $(id).addEventListener("click", (e) => { if (e.detail > 0) e.target.closest("button")?.blur(); });

// ---------- wiring ----------
const HOLD_MS = 240; let lastKeyAct = 0;
document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) { const k = e.key.toLowerCase(); if (e.altKey || (k !== "z" && !(k === "y" && e.ctrlKey))) return; e.preventDefault(); if (!S.screen) act(k === "y" || e.shiftKey ? "redo" : "undo"); return; }
  if (e.target.closest("input, textarea, select")) return;
  const a = PLAY_KEYS[e.key] || PLAY_KEYS[e.key.toLowerCase()];
  if (!a && e.key === "Enter" && !S.screen && S.mode === "solved" && nextLevel() && !e.target.closest("button")) { e.preventDefault(); return act("next"); }
  if (!a) return;
  e.preventDefault();
  if (S.screen) return;
  // holding a key repeats at a walking pace, not the keyboard's own rate (Mike: "moves you too fast")
  const now = performance.now();
  if (e.repeat && now - lastKeyAct < HOLD_MS) return;
  lastKeyAct = now;
  if (document.activeElement?.closest?.("#bar")) document.activeElement.blur();
  act(a);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || document.querySelector("about-modal[open], dialog[open]")) return;
  if (S.screen === "levels") showScreen("title");
  else if (!S.screen) showScreen("levels");
});
// touch screens get the see-through d-pad over the board (style.css, body.touch)
if (matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints > 0 && innerWidth <= 900) || new URLSearchParams(location.search).has("touch")) document.body.classList.add("touch");
// the move and wait buttons step once on press and, held, keep stepping at the same pace as a held key
const HOLD_DELAY = 350, PAD = ["up", "down", "left", "right", "wait"];
document.querySelectorAll("#bar [data-act]").forEach((b) => {
  const a = b.dataset.act;
  if (!PAD.includes(a)) return b.addEventListener("click", () => { act(a); b.blur(); });
  let timer = null;
  const stop = () => { clearTimeout(timer); timer = null; };
  b.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); stop(); act(a);
    const again = () => { act(a); timer = setTimeout(again, HOLD_MS); };
    timer = setTimeout(again, HOLD_DELAY);
  });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, stop);
  // a keyboard press on the focused button (Enter or Space) still works once
  b.addEventListener("click", (e) => { if (e.detail === 0) act(a); b.blur(); });
});
// no hover on touch screens, so no tooltips on the play buttons there
if (document.body.classList.contains("touch")) document.querySelectorAll("#bar [data-tooltip], #timeline-wrap[data-tooltip]").forEach((b) => b.removeAttribute("data-tooltip"));
$("play-it").onclick = () => setEditing(false);
$("edit-level").onclick = () => setEditing(true);
$("reset").onclick = () => { step(); saveLevel(original(builtIn())); };
$("clear").onclick = () => { step(); clearLevel(); };
document.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = () => ED[b.dataset.ed]()));
$("to-levels").onclick = () => showScreen("levels");
const SPEAKER = `<path d="M3 7h3l4-4v14l-4-4H3z" fill="currentColor"/>`;
const muteLabel = () => { $("mute").innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">${SPEAKER}${isMuted() ? `<path d="M13 7l5 6M18 7l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>` : `<path d="M13 7a4 4 0 0 1 0 6M15.5 4.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>`}</svg>`; $("mute").dataset.tooltip = isMuted() ? "Sound off (M)" : "Sound on (M)"; };
$("mute").onclick = () => { setMuted(!isMuted()); muteLabel(); };
muteLabel();
document.addEventListener("keydown", (e) => { if (e.key === "m" && !e.metaKey && !e.ctrlKey && !e.target.closest("input, textarea")) $("mute").click(); });
$("l-back").onclick = () => showScreen("title");
$("t-play").onclick = () => playLevel(firstUnsolved());
$("t-levels").onclick = () => showScreen("levels");
$("t-editor").onclick = () => openEditor();
document.querySelectorAll("[data-size]").forEach((b) => (b.onclick = () => { step(); resize(b.dataset.size); }));

const flash = (id, msg, label) => { $(id).textContent = msg; setTimeout(() => ($(id).textContent = label), 1500); };
$("share").onclick = async () => {
  if (checkLevel(S.L).length) return flash("share", "finish it first", "copy link");
  try { await navigator.clipboard.writeText(levelLink); flash("share", "copied", "copy link"); } catch { flash("share", "copy failed", "copy link"); }
};
// the level as text, to paste in a chat: which level it is, then its map in a code block
const levelForChat = () => `Time Combinator level ${builtIn() ? `${levelNumber(S.levelId)} ${S.name} (id: ${S.levelId})` : "(a new one)"}\n\`\`\`\n${levelToText(S.L)}\n\`\`\`${checkLevel(S.L).map((m) => `\n(missing ${m})`).join("")}`;
$("copy-text").onclick = async () => {
  try { await navigator.clipboard.writeText(levelForChat()); const missing = checkLevel(S.L); flash("copy-text", "copied", "copy as text"); if (missing.length) note(`Copied, but this level has no ${missing.map((m) => m.slice(2)).join(" or ")}.`); } catch { flash("copy-text", "copy failed", "copy as text"); }
};
addEventListener("resize", () => { cache.game = null; updateHint(); });

document.body.classList.add("look-" + LOOK_ID, K.light ? "light" : "dark");
for (const [k, v] of Object.entries({ "--bg": K.page, "--text": K.ink, "--muted": K.muted, "--accent": K.accent, "--accent-hi": K.accent, "--on-accent": K.page, "--success": K.goal, "--danger": K.danger, "--font-display": `"${K.font}", system-ui, sans-serif`, "--scrim": K.scrim, "--panel": K.page, "--panel-2": K.page, "--border": K.muted })) document.documentElement.style.setProperty(k, v);
buildTools();
const fromHash = await levelFromHash();
// your own level's link goes back to editing it; someone else's opens ready to play, and doesn't
// replace yours unless you edit it; a refresh while editing a built-in level goes back to that
const wasEditing = builtIn(sessionStorage.getItem("tcf:editing"));
if (fromHash && fromHash === localStorage.getItem("tcf:custom")) openEditor(fromHash);
else if (fromHash) loadLevel("custom", fromHash, "Their level");
else if (wasEditing) { playLevel(wasEditing); setEditing(true); }
else showScreen("title");
$("t-play").textContent = S.solved.size ? "continue" : "play";
render();
window.__tc = { levelForChat, S, act, LEVELS, loadLevel, playLevel, showScreen };

{ const lv = LEVELS.find((l) => l.id === new URLSearchParams(location.search).get("level")); if (lv) playLevel(lv); }
