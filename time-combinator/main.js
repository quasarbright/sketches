import { parseLevel, levelToText, checkLevel, simulate, newGame, liveSim, press, settle, POWER, FOREVER, DIRS, sidesOf, lifeOf, shapeOf } from "./engine.js?v=1798733427";
import { sfx, isMuted, setMuted } from "./sound.js?v=1798733427";
import { LEVELS as OURS_NOW } from "./levels.js?v=1798733427";
import { reordered } from "./order.js?v=1798733427";
import { SCREENS, slugOf } from "./pages.js?v=1798733427";
import { DOUBLES } from "./doubles.js?v=1798733427";
import { SHAPES } from "./shapes.js?v=1798733427";
import { graph, wantedLike } from "./shape.js?v=1798733427";
import { K, STAND, CHEST, setLook } from "./look.js?v=1798733427";
import { room, tile, late, robot, ghost, future, mark, markWidth, LOCKER, wallClock, rewindSign, clockOf, extentOf, closedPortal, burntPortal, burntSparks, intoPortal, battery } from "./art.js?v=1798733427";
import { sinking, sunkCrate } from "./crumble.js?v=1798733427";
import { boomFloor, boomAir, quake, BOOM_MS } from "./boom.js?v=1798733427";
import { cables, plug } from "./cables.js?v=1798733427";
import { netsOf, route } from "./nets.js?v=1798733427";
import { hueOf } from "./turns.js?v=1798733427";
import { exitDoors, exitFront, pairLights, SHUT_MS } from "./exit.js?v=1798733427";
import { DEV, levelFilters } from "./dev.js?v=1798733427";
import { drawSplit, forget, SPLIT_MS, APART } from "./split.js?v=1798733427";
import { linesHeight, drawLines, pointed, showPointed } from "./lines.js?v=1798733427";
import { sign, caption, shakeCaption, bigWord, hushWord, wordUp, WORD_MS, WORD_FADE } from "./say.js?v=1798733427";

// ---------- look ----------
// it's one life, and it's the same robot all along; only its paint changes, a little with every step you
// take, going round the rainbow (hueOf in turns.js). Its age is the presses before this stretch of your life, plus
// the ones into it
// (with two rooms side by side, each stretch of your life is two robots: which stretch robot k is in, and the you of now on its side)
const life = (k) => lifeOf(S.L, k), sides = () => sidesOf(S.L), youBy = (k) => S.game.live * sides() + (k % sides()), isYou = (k) => life(k) === S.game.live;
const lifeOffset = (k) => { let n = 0; const way = trueWay()?.trip; if (way?.includes(life(k))) return way.slice(0, way.indexOf(life(k))).reduce((n, j) => n + S.game.tapes[j].length, 0); for (let j = 0; j < life(k); j++) n += S.game?.tapes[j]?.length ?? 0; return n; };
const colorAt = (k, local = 0) => `hsl(${hueOf(lifeOffset(k) + local)}, ${K.selfInk})`;
// the page's colors, from style.css, for the few things drawn in them on a canvas
const C = {};
function readColors() {
  const css = getComputedStyle(document.documentElement);
  for (const n of ["bg", "text", "muted", "danger", "goal", "portal", "key", "nudge"]) C[n] = css.getPropertyValue("--" + n).trim();
}
readColors();

// ---------- state ----------
const $ = (id) => document.getElementById(id);
const board = $("board"), bctx = board.getContext("2d");
const tl = $("timeline"), tctx = tl.getContext("2d");
const S = {
  levelId: null, name: "", hintText: "", L: null, playable: false,
  game: null, hist: [],
  mode: "play", // play | paradox | fail | solved
  settle: null, redo: [], tried: null,
  viewTurn: null, replay: null,
  editing: false, tool: "move", lockN: 1,
  anim: null, flashes: [], lastShown: null,
  solved: new Set(JSON.parse(localStorage.getItem("tc:solved") || "[]")),
};
let cache = { game: null };

function derived() {
  if (cache.game === S.game && cache.L === S.L) return cache;
  const L = S.L, g = S.game;
  const live = liveSim(L, g);
  // where the ghosts went last time the timeline settled, to show when you've knocked one off course
  const expected = g.live > 0 ? simulate(L, g.tapes.slice(0, g.live), g.arrivals.slice(0, (g.live - 1) * sidesOf(L))) : null;
  // where the ghosts will go if you stand still from here
  const tapes = g.tapes.map((t, k) => (k === g.live ? t.concat(Array(80).fill("wait")) : t));
  const forecast = simulate(L, tapes.slice(0, g.live + 1), g.arrivals, { live: g.live });
  cache = { game: g, L, live, expected, forecast, rows: rowsOf(live, forecast, expected, g.live) };
  return cache;
}

// the first turn, from `turn` on, when younger self k won't be doing what it did before, if you stand still from here. Just out of
// a portal you're standing in its way in, which is nothing you did
function knockedAt(k, turn) {
  const d = derived(), A = d.expected?.frames, B = d.forecast.frames, w = (d.off ??= {});
  if (!A || !S.game.tapes[S.game.live].length) return Infinity;
  const me = B[turn]?.copies[youBy(k)], passing = me?.act !== "wait" && !me?.failed; // walking along its way isn't standing in it
  return (w[k + "," + turn] ??= (() => {
    for (let t = turn; t < Math.min(A.length, B.length); t++) { const a = A[t].copies[k], b = B[t].copies[k]; if (["pos", "here", "gone", "done", "dead", "batts", "keys"].some((n) => a?.[n] !== b?.[n])) return t > turn + 1 && passing && B[t - 1].copies[youBy(k)]?.pos === a?.pos ? Infinity : t; if (a?.gone || a?.done) return Infinity; }
    // you went into the portal it was on its way to, so its run ends where yours does
    const end = B.length - 1, you = B[end]?.copies[youBy(k)], on = A.at(-1).copies[k];
    return end > turn && you?.gone && on?.gone && you.via === on.via && !(passing && end > turn + 1) ? end : Infinity;
  })());
}
// What the timeline shows before a run is settled: each younger self's whole recorded life, up to its portal, whatever
// you're doing to it now, and your own row from `mine`. Someone is crushed only once it has happened in `real` (Mike)
function rowsOf(real, mine, expected, me) {
  const past = (k) => expected && life(k) < me, n = Math.max(mine.frames.length, expected?.frames.length ?? 0), at = (sim, t) => sim.frames[Math.min(t, sim.frames.length - 1)];
  const rows = {
    copies: mine.copies.map((c, k) => ({ ...(past(k) ? expected.copies[k] : c), dead: real.copies[k]?.dead ?? -1 })),
    frames: Array.from({ length: n }, (_, t) => ({ ...at(mine, t), copies: mine.copies.map((_, k) => at(past(k) ? expected : mine, t).copies[k]), stood: at(mine, t).copies })),
  };
  deeds.set(rows, mine.copies.map((_, k) => deedsOf(past(k) ? expected : mine)[k]));
  return rows;
}

// ---------- levels ----------
// (the shelved two-room levels only come along with ?doubles in the address)
const OURS = new URLSearchParams(location.search).get("order") === "new" ? reordered(OURS_NOW) : OURS_NOW;
const SHELF = { doubles: DOUBLES, shapes: SHAPES };
// the levels that ask for a shape come along with ?shapes, which the address of one of them adds by itself
if (SHAPES.some((l) => [l.id, slugOf(l)].includes(new URLSearchParams(location.search).get("go"))) && !new URLSearchParams(location.search).has("shapes")) history.replaceState(history.state, "", location.pathname + location.search + "&shapes" + location.hash);
const LEVELS = [...OURS, ...Object.entries(SHELF).flatMap(([q, levels]) => (new URLSearchParams(location.search).has(q) ? levels : []))];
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
const UNLOCK_ALL = ALL_OPEN || DEV || new URLSearchParams(location.search).has("all");
// a level opens once the one before it is solved
const isOpen = (i) => UNLOCK_ALL || i === 0 || S.solved.has(LEVELS[i - 1].id) || S.solved.has(LEVELS[i].id);
const firstUnsolved = () => LEVELS.find((l) => !S.solved.has(l.id)) || LEVELS[LEVELS.length - 1];

// Built-in levels can be edited. Your version is kept in this browser (level id -> its text) and is
// what you play from then on; levels.js still has the original.
const EDITS = JSON.parse(localStorage.getItem("tc:edits") || "{}");
const builtIn = (id = S.levelId) => LEVELS.find((l) => l.id === id);
const original = (lv) => levelToText(parseLevel(lv.map));
const isEdited = (id = S.levelId) => { const lv = builtIn(id); return !!lv && EDITS[id] != null && EDITS[id] !== original(lv); };
const mapOf = (lv) => (isEdited(lv.id) ? EDITS[lv.id] : lv.map);
function storeEdit(id, text) {
  if (text === original(builtIn(id))) { delete EDITS[id]; delete EDIT_BASE[id]; } else { EDITS[id] = text; EDIT_BASE[id] = original(builtIn(id)); }
  saveEdits();
}
function saveEdits() {
  localStorage.setItem("tc:edits", JSON.stringify(EDITS));
  localStorage.setItem("tc:edit-base", JSON.stringify(EDIT_BASE));
}
// When the game's own version of a level changes, a version you made from the old one mustn't hide it:
// it's set aside in tc:edits-old. EDIT_BASE is what each edit was made from. Edits older than that
// record have none; Paperweight and Stand-in are the levels that had changed by then.
const EDIT_BASE = JSON.parse(localStorage.getItem("tc:edit-base") || "{}");
function setAsideOldEdits() {
  const old = JSON.parse(localStorage.getItem("tc:edits-old") || "{}");
  for (const id of Object.keys(EDITS)) {
    const lv = builtIn(id);
    if (!lv) continue;
    if (EDIT_BASE[id] ? EDIT_BASE[id] !== original(lv) : ["paperweight", "stand-in"].includes(id)) {
      old[id] = EDITS[id]; delete EDITS[id]; delete EDIT_BASE[id];
    } else EDIT_BASE[id] = original(lv);
  }
  localStorage.setItem("tc:edits-old", JSON.stringify(old));
  saveEdits();
}
if (Object.keys(EDITS).length) setAsideOldEdits();

function loadLevel(id, text, name) {
  S.split = null;
  S.levelId = id; S.name = name; S.par = null; S.hintText = ""; S.scene = false;
  S.L = parseLevel(text);
  S.playable = checkLevel(S.L).length === 0;
  restart(); packNow();
  $("level-num").textContent = levelNumber(id);
  $("level-name").textContent = name; document.querySelector(".tc-title").classList.toggle("long", name.length > 18);
  document.title = `${name} · Time Combinator`;
  $("v-size").textContent = `${S.L.w} × ${S.L.h}`;
  S.sel = null; showEditButtons();
  updateHint(); // again, now the buttons beside it are in place and its width is known
}
// A level you've beaten opens on your shortest solve, as if you'd just finished it; restart plays it again (Mike).
// `fresh` skips that
function playLevel(lv, fresh = false) {
  if (S.editing) setEditing(false, true);
  loadLevel(lv.id, mapOf(lv), lv.name);
  showScreen(null); showPlace(); updateHint();
  const past = fresh || TEACH ? null : playBack(S.L, bestOf()?.tapes);
  if (!past) { if (lv.splits && S.L.sides > 1) S.split = { t0: performance.now() }; return; }
  S.game = past.game; S.hist = past.hist; S.lastShown = null; S.anim = null; S.rewind = null;
  enterSolved();
  S.replay = { t0: performance.now(), laps: 0 }; S.viewTurn = 0;
  updateHint();
}

// ---------- your shortest solve of each level ----------
// Kept with its presses, and played again when it's needed, since the level or the rules may have changed: one that
// doesn't work any more is as good as gone. An edited level has its own, apart from the real one's
const BEST = JSON.parse(localStorage.getItem("tc:best") || "{}");
const bestKey = (id = S.levelId) => (isEdited(id) ? id + ":edited" : id);
const loopTurns = (sim) => sim.frames.length - 1; // the turn the timeline runs to, the one its handle reaches
// (a level without a portal has no loop, only turns)
const loops = (L) => L.pins.length > 0, loopOf = (n, L = S.L) => (loops(L) ? `${n}-turn loop` : `${n} turns`), aLoop = (n) => (loops(S.L) ? `${/^(8|1[18]$)/.test(n) ? "an" : "a"} ` : "") + loopOf(n);
// play a solve's presses: the game it ends in and every one before it (for undo), or null if it doesn't get there.
// Without `hist`, only the last press of each stretch is checked, which is all it takes to know if it works
function playBack(L, tapes, withHist = true) {
  try {
    let g = newGame(L); const hist = [];
    for (const [k, tape] of tapes.entries()) {
      if (g.solved || g.live !== k) return null;
      if (!withHist) { g = press(L, { ...g, tapes: g.tapes.slice(0, k).concat([tape.slice(0, -1)]) }, tape.at(-1)).game; continue; }
      for (const a of tape) { hist.push(g); g = press(L, g, a).game; }
    }
    return g.solved ? { game: g, hist } : null;
  } catch { return null; }
}
// { n: how long the loop is, tapes }, if it still works in the level as it is now
const checked = new Map();
function bestOf(id = S.levelId, L = S.L) {
  const b = BEST[bestKey(id)]; if (!b) return null;
  const text = levelToText(L), was = checked.get(b); if (was?.text === text) return was.best;
  const p = playBack(L, b.tapes, false), best = p ? { n: loopTurns(p.game.solved.sim), tapes: b.tapes } : null;
  checked.set(b, { text, best });
  return best;
}
// you just solved it: the length of this loop, and of your best before it
function keepSolve() {
  const n = loopTurns(S.game.solved.sim), before = bestOf()?.n ?? null;
  if (before == null || n <= before) { BEST[bestKey()] = { tapes: S.game.tapes }; try { localStorage.setItem("tc:best", JSON.stringify(BEST)); } catch {} }
  return before;
}
// the last solve from before there was one per level
try { const last = JSON.parse(localStorage.getItem("tc:last-solve")); if (last && builtIn(last.id) && !BEST[bestKey(last.id)]) BEST[bestKey(last.id)] = { tapes: last.tapes }; } catch {}

// ---------- addresses ----------
// Each level and screen has its own address (pages.js), and the browser's back and forward go between them. What's kept
// with each one is where you were: { screen }, { level, edit }, or a level that isn't the game's: { text, name, par, edit }
const BASE = new URL(".", import.meta.url).pathname, MINE = "Your level";
const query = () => { const q = location.search.slice(1).split("&").filter((x) => x && !x.startsWith("go=")).join("&"); return q && "?" + q; };
let arriving = true; // on the way to an address, not away from one: while the page loads, and on back and forward
const samePlace = (a, b) => !!a && a.screen === b.screen && a.level === b.level && !a.edit === !b.edit && (a.text == null) === (b.text == null);
function showPlace() {
  const lv = builtIn(), edit = S.editing || undefined;
  const [path, state] = S.screen ? [S.screen === "title" ? "" : S.screen, { screen: S.screen }]
    : lv ? [edit ? "editor" : slugOf(lv), { level: lv.id, edit }]
    : [edit ? "editor" : "", { text: levelToText(S.L), name: S.name, par: S.par, edit }];
  hashSeq++; // drop a link that's still being packed
  history[arriving || samePlace(history.state, state) ? "replaceState" : "pushState"](state, "", BASE + path + query() + (lv && edit && !S.screen ? "#" + slugOf(lv) : ""));
  if (state.text != null) setLevelHash(state.text);
}
function openPlace(at) {
  const lv = builtIn(at.level);
  if (at.text != null) openText(at);
  else if (lv) at.edit ? editLevel(lv) : playLevel(lv);
  else showScreen(at.screen ?? "levels");
}
addEventListener("popstate", (e) => {
  if (!e.state) return location.reload(); // a link pasted over this one's address
  arriving = true; try { openPlace(e.state); } finally { arriving = false; }
});

// ---------- menus ----------
function showScreen(name) {
  if (name && S.editing) setEditing(false, true);
  S.screen = name;
  $("title-screen").hidden = name !== "title";
  $("levels-screen").hidden = name !== "levels";
  if (name === "levels") renderLevelSelect();
  if (name === "title") $("t-play").textContent = S.solved.size ? "continue" : "play";
  document.body.classList.toggle("on-title", name === "title"); document.body.classList.toggle("on-levels", name === "levels");
  if (name) { startDemo(); document.title = SCREENS[name] ? `${SCREENS[name]} · Time Combinator` : "Time Combinator"; showPlace(); }
}
// Behind the menus, your latest solve plays, just as you did it (Mike). It's kept with the level it was in, and
// played again here to be sure it still works: the level or the rules may have changed since. If you haven't solved
// one, or it doesn't work any more, there's a robot that just came out of a portal, which gives nothing away
const LAST = "tc:last-solve";
function saveSolve() {
  try { localStorage.setItem(LAST, JSON.stringify({ id: S.levelId, name: S.name, map: levelToText(S.L), tapes: S.game.tapes })); } catch {}
}
function startDemo() {
  if (S.replay && S.mode === "solved") return;
  try {
    const last = JSON.parse(localStorage.getItem(LAST)), lv = builtIn(last.id), map = lv ? mapOf(lv) : last.map;
    if (!lv && Object.values(SHELF).flat().some((l) => l.id === last.id)) throw 0; // a shelved level: as if there were none
    let g = newGame(parseLevel(map));
    loadLevel(last.id, map, lv?.name ?? last.name);
    for (const a of last.tapes.flat()) g = press(S.L, g, a).game;
    if (g.solved) { S.game = g; S.mode = "solved"; S.settle = g.solved; S.replay = { t0: performance.now(), laps: 0 }; return; }
  } catch {}
  loadLevel("scene", SCENE, ""); S.scene = true; document.title = "Time Combinator";
}
// a robot standing on the portal it came out of, just as at the start of a stretch in a level, and quite still
const SCENE = "#####\n#...#\n#.P.#\n#S..#\n#####", SCENE_AGE = 8;
function drawScene(L, s, ctx) {
  const big = 2.3, x = (2.5 - big / 2) * s, y = (2.6 - big / 2) * s;
  tile(ctx, "portal", x, y, big * s); robot(ctx, x, y, big * s, { show: SCENE_AGE, hue: hueOf(SCENE_AGE), face: "down" });
}
function renderLevelSelect() {
  const box = $("chapters");
  box.replaceChildren();
  const next = firstUnsolved();
  CHAPTERS.forEach((ch, c) => {
    const sec = document.createElement("section");
    sec.className = "tc-chapter";
    const about = LEVELS.find((l) => l.chapter === ch).about;
    sec.innerHTML = `<h3><b>${c + 1}</b>${ch}${about ? `<small class="tc-about">${about}</small>` : ""}</h3><div class="tc-grid"></div>`;
    const grid = sec.querySelector(".tc-grid");
    LEVELS.forEach((lv, i) => {
      if (lv.chapter !== ch) return;
      const b = document.createElement("button");
      const open = isOpen(i), solved = S.solved.has(lv.id);
      const L = parseLevel(mapOf(lv)), best = solved || isEdited(lv.id) ? bestOf(lv.id, L) : null;
      b.className = "tc-lv" + (lv.id === next.id && !solved ? " is-next" : "");
      b.disabled = !open; b.dataset.id = lv.id;
      b.innerHTML = `<canvas></canvas><span class="tc-lv-name"><span class="tc-num">${levelNumber(lv.id)}</span>${open ? lv.name : "?"}${solved ? '<span class="tick">✓</span>' : open ? "" : '<span class="lock">🔒&#xFE0E;</span>'}</span>${isEdited(lv.id) ? '<span class="tc-edited">edited</span>' : ""}<span class="tc-lv-best">${best ? loopOf(best.n, L) : ""}</span>${lv.was ? `<span class="tc-was${lv.was === levelNumber(lv.id) ? "" : " moved"}">${lv.was === levelNumber(lv.id) ? "same" : `was ${lv.was}`}</span>` : ""}`;
      b.onclick = () => playLevel(lv);
      grid.appendChild(b);
      requestAnimationFrame(() => drawThumb(b.querySelector("canvas"), parseLevel(mapOf(lv))));
    });
    box.appendChild(sec);
  });
  if (DEV) levelFilters(LEVELS.map((l) => ({ ...l, map: mapOf(l), number: levelNumber(l.id) })));
  $("progress").textContent = `${LEVELS.filter((l) => S.solved.has(l.id)).length} / ${LEVELS.length}`;
}
// a level's map, small, for its card
function drawThumb(cv, L) {
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (!r.width) return;
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const ctx = cv.getContext("2d");
  const E = extentOf(L), s = Math.min(r.width / (E.x1 - E.x0), r.height / (E.y1 - E.y0));
  ctx.setTransform(dpr, 0, 0, dpr, (r.width - s * (E.x0 + E.x1)) / 2 * dpr, (r.height - s * (E.y0 + E.y1)) / 2 * dpr);
  room(ctx, L, s, 0, 0);
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const i = y * L.w + x, t = L.tiles[i];
    if (t !== "wall") drawTile(ctx, t, x * s, y * s, s, { col: L.color?.[i], n: 1, tlabel: "", left: 99, dir: L.belt?.[i], icon: true, power: Math.max(0, L.gateT?.[i] ?? 0), max: L.gateT?.[i], inside: t === "lock" ? L.keys[i] : 0 });
    if (L.keys[i] && t !== "lock") drawTile(ctx, "key", x * s, y * s, s);
    if (L.batts[i]) drawTile(ctx, "battery", x * s, y * s, s, { power: L.batts[i] });
    if (L.starts.includes(i)) drawCopy(ctx, { k: 0, local: 0, face: "down", keys: 0, batts: 0 }, x * s, y * s, s, { alpha: 1, fresh: true, small: true });
  }
  for (const i of L.crates || []) drawTile(ctx, "crate", (i % L.w) * s, Math.floor(i / L.w) * s, s);
}

function restart(keepHistory = false) {
  const before = keepHistory && !S.editing ? shownFrame() : null;
  if (keepHistory && S.game && (S.game.live > 0 || S.game.tapes[0].length)) S.hist.push(S.game);
  else if (!keepHistory) { S.hist = []; S.redo = []; }
  S.game = newGame(S.L); S.mode = "play"; S.settle = null; S.freeze = null; hushWord();
  S.viewTurn = null; S.replay = null; S.anim = null; S.rewind = null; S.lastShown = null; S.flashes = []; jams.clear();
  cutTo(before);
  updateHint();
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
const COPY = DEV; // the copy button, a dev tool: goes when dev.js does
const packed = { text: null, z: null }; // ready before it's asked for: a phone only lets you copy in the tap itself
function packNow() {
  const text = levelToText(S.L); if (packed.text === text) return;
  packed.text = text; packed.z = null; packLevel(text).then((z) => { if (packed.text === text) packed.z = z; }).catch(() => {});
}
let hashSeq = 0;
function setLevelHash(text) {
  const n = ++hashSeq;
  packLevel(text).then((z) => { if (n === hashSeq) history.replaceState({ ...history.state, text, name: S.name, par: S.par }, "", `#z=${z}${S.par ? `&turns=${S.par}` : ""}`); }).catch(() => {});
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
  if (S.freeze) return; // your younger self has just shown up for the first time: read that, then go on
  endRewind(); // a press doesn't wait for it
  if (a === "next" && mustWatch()) return shakeCaption();
  grip = null; // a press takes over from the timeline
  S.split = null; // and from the rooms coming apart
  if (a === "undo") return undo();
  if (a === "redo") return redo();
  if (!redoing) S.redo = [];
  if (a === "restart") return restart(true);
  if (a === "next") { if (S.mode === "solved" || pastIt()) onward().run(); return; }
  if (!S.playable || S.editing) return;
  // rewound on the timeline: a move undoes back to that turn, then moves from there (Mike)
  if (S.viewTurn != null && !S.replay && !rewindTo(S.viewTurn)) return comeBack();
  if (S.mode !== "play") return; // it has ended: undo first
  S.viewTurn = null; S.replay = null;
  const before = shownFrame();
  if (a !== "wait" && heldFor()) return cantLeave(a, before);
  if (!S.game.tapes[S.game.live].length && (backInTime()?.key === "start" ? a === "wait" : ["round", "top"].includes(letItBy()?.key) && (a === "wait" || S.L.tiles[S.L.tiles.indexOf("portal") + DIRS[a][0] + DIRS[a][1] * S.L.w] === "wall"))) { idle = { game: S.game, n: idle?.game === S.game ? idle.n + 1 : 1 }; return; } // still pressing Space to continue, or walking into the wall next to the portal: it costs no turn
  const r = press(S.L, S.game, a);
  S.tried = a;
  if (!r.event) {
    S.hist.push(S.game); S.game = r.game;
    showStep(before, shownFrame(), shownSim()); tooLate();
  } else if (r.event.type === "dead") {
    // a door closed on you, you fell or you turned 100: the run is over, undo to try again
    S.mode = "fail"; S.settle = { reason: "crushed", sim: r.event.sim, rounds: [[]] };
    showStep(before, shownFrame(), r.event.sim);
    const me = r.event.sim.frames.at(-1)?.copies.find((c) => isYou(c.k) && c.dead), what = ["gate", "portal"].find((t) => t === S.L.tiles[me?.pos]) ?? "door";
    S.settle.why = me?.boom ? "you turned 100" : me?.fell ? "the floor was gone" : `the ${what} closed on you`; S.settle.word = me?.boom ? "Died of old age" : me?.fell ? "Fell" : "Crushed"; S.settle.at = me?.pos;
    { const wait = STEP_MS + (S.settle.word === "Died of old age" ? 550 : 0); S.saysAt = performance.now() + wait + WORD_MS; endWord(S.settle.word.replace("of ", "of\n"), "bad", wait); }
  } else if (r.event.type === "loop") {
    const s = r.event.settle;
    if (s.ok) {
      const ran = liveSim(S.L, { ...S.game, tapes: S.game.tapes.map((t, k) => (k === S.game.live ? [...t, a] : t)) });
      S.hist.push(S.game); S.game = r.game;
      const ms = startRewind(before, ran);
      S.shifted = s.rounds.length > 1 ? S.game : null; meetYourself(ms);
    } else if (s.reason === "stuck") {
      // your younger self got out and you closed the loop behind them. It holds, but you never get out (only an exit for your younger self, Y, counts that as a win)
      S.mode = "fail"; S.settle = { ...s, word: "Stuck", why: "your younger self got out, but you can't leave this loop", at: S.L.pins[s.sim.copies[S.game.live].via] };
      showStep(before, shownFrame(), s.sim); S.saysAt = performance.now() + STEP_MS + WORD_MS; endWord("Stuck", "bad", STEP_MS);
    } else showFailure(s, r.game, before);
  } else if (r.event.type === "goal" && r.event.settle.reason === "shape") {
    // it holds, but this level asks for another one (shapes.js)
    const s = r.event.settle, me = s.sim.copies[S.game.live];
    S.mode = "fail"; S.settle = { ...s, word: "Wrong shape", why: "this timeline is consistent, but it isn't the one you need", at: me.goal >= 0 ? S.L.goal : S.L.pins[me.via] };
    showStep(before, shownFrame(), s.sim); S.saysAt = performance.now() + STEP_MS + WORD_MS; endWord("Wrong shape", "bad", STEP_MS);
  } else if (r.event.type === "goal") {
    const s = r.event.settle;
    if (s.ok) {
      S.hist.push(S.game); S.game = r.game;
      // an edited level might be easier, so solving it doesn't tick the real one
      const first = S.levelId === "closing-time" && !beat(S.levelId) && builtIn();
      if (S.levelId !== "custom" && !isEdited()) tick();
      saveSolve();
      const was = keepSolve();
      enterSolved(was); showStep(before, shownFrame(), s.sim); S.watch = first ? { game: S.game, laps: 0 } : null;
      celebrate();
    } else {
      showFailure(s, r.game, before);
      if (forced() && !isEdited()) { S.settle.through = true; S.wonAt = performance.now(); $("next-label").textContent = onward().label; tick(); } // that's what this level is for
    }
  }
  updateHint();
}

const tick = () => { S.solved.add(S.levelId); localStorage.setItem("tc:solved", JSON.stringify([...S.solved])); };
// the level that can't be done without a paradox (Mike): getting to the exit anyway is how you finish it, and once the letters are
// gone and you're watching why it's a paradox, you can continue
const forced = () => !!LEVELS.find((l) => l.id === S.levelId)?.paradox;
const pastIt = () => S.mode === "paradox" && !!S.settle?.through && !!S.replay && !wordUp();
const liveTurn = () => derived().live.frames.length - 1;
// back to turn t of this stretch of you, dropping what came after. False if there's nothing to drop
// in a level you've finished
function rewindTo(t) {
  if (S.mode !== "play" && t >= liveTurn() && S.mode === "solved") return false;
  if (S.mode !== "play") { S.mode = "play"; S.settle = null; }
  const live = S.game.live;
  while (liveTurn() > t && S.hist.length && S.hist.at(-1).live === live) S.game = S.hist.pop();
  S.viewTurn = null; S.anim = null;
  return true;
}
let redoing = false;
function redo() {
  if (!S.redo.length) return;
  const a = S.redo.pop();
  redoing = true;
  try {
    S.viewTurn = null;
    act(a);
  } finally { redoing = false; }
}
function undo() {
  hushWord();
  S.replay = null; S.viewTurn = null;
  if (S.mode === "paradox" || S.mode === "fail") {
    const was = shownFrame(), crushed = S.mode === "fail";
    S.redo.push(S.tried); S.mode = "play"; S.settle = null; S.flashes = []; if (crushed) showStep(was, shownFrame(), null); else cutTo(was); updateHint(); return; }
  if (!S.hist.length) return;
  const before = shownFrame();
  if (S.mode === "solved") { S.mode = "play"; S.settle = null; }
  const prev = S.hist.pop(), now = S.game;
  // the press that got from there to here: an earlier restart, or the last one on that stretch's tape
  S.redo.push(now.live === 0 && !now.tapes[0].length ? "restart" : now.tapes[prev.live].at(-1));
  const sameLife = prev.live === S.game.live && prev.tapes[prev.live].length === S.game.tapes[S.game.live].length - 1;
  S.game = prev;
  // back past a restart to the solve before it: its replay again
  if (S.game.solved) { enterSolved(); S.viewTurn = 0; S.replay = { t0: performance.now(), laps: 0 }; cutTo(before); updateHint(); return; }
  const backOut = now.live === prev.live + 1 && !now.tapes[now.live].length; // you had just come through a portal
  if (sameLife || backOut) showStep(before, shownFrame(), null); else cutTo(before);
  updateHint();
}

// ---------- what's on screen ----------
// a paradox, before its replay starts: your last step plays out, and then it stays there for the moment that's left
const justBroke = () => S.mode === "paradox" && !S.replay && S.viewTurn == null && !!S.settle?.tried;
function shownSim() {
  if (S.rewind) return S.rewind.sim;
  if (justBroke()) return S.settle.tried;
  if ((S.mode === "fail" || S.mode === "solved" || (S.mode === "paradox" && (S.replay || S.viewTurn != null))) && S.settle) return S.settle.sim;
  if (S.viewTurn != null && S.mode === "play") return derived().forecast;
  return derived().live;
}
function crushedRows(sim) { return (S.settle.rows ??= rowsOf(sim, sim, derived().expected, S.game.live)); }
function shownTurn(sim) {
  if (S.rewind) return S.rewind.turn;
  if (S.viewTurn != null) return Math.min(S.viewTurn, sim.frames.length - 1);
  if (S.mode === "play" || justBroke()) return sim.frames.length - 1;
  return liveEndTurn(sim);
}
// in a settled timeline, the turn you'd reached when it was checked
function liveEndTurn(sim) {
  const both = sim.copies.filter((c) => isYou(c.k)), me = both.find((c) => c.dead >= 0) ?? both[0];
  if (me && me.goal >= 0) return Math.min(me.goal, sim.frames.length - 1);
  if (me && me.dead >= 0) return Math.min(me.dead, sim.frames.length - 1);
  return Math.min(derived().live.frames.length - 1, sim.frames.length - 1);
}
function shownFrame() {
  if (!S.L) return null;
  const sim = shownSim();
  return sim.frames[shownTurn(sim)] || null;
}
// where crate i is, also once it lies in a pit
const crateAt = (f, i) => (f?.crates?.[i] >= 0 ? f.crates[i] : f?.sunk?.[i]);
// at a jump, whether it lies in a pit before and after
const pitted = (before, after, i) => [before, after].map((f) => f?.crates?.[i] < 0);
// a jump to another moment. Robots cut, they never fade (Mike); only the room's own things may
function cutTo(before) {
  const after = shownFrame(); S.anim = null; if (!before || !after) return;
  dropHeld(); jams.clear();
  S.drawn = after.copies.filter((c) => c.here).map((c) => ({ k: c.k, x: c.pos % S.L.w, y: Math.floor(c.pos / S.L.w) })); // so a portal's label is right from the first picture
  const moves = [];
  after.copies.forEach((c) => { const b = before.copies[c.k]; if (c.here) moves.push({ c, from: c.pos, to: c.pos, appear: !(b?.here && b.pos === c.pos) }); });
  S.anim = { moves, crates: (after.crates || []).map((to, i) => ({ from: crateAt(before, i) ?? crateAt(after, i), to: crateAt(after, i), swap: true, pit: pitted(before, after, i) })), t0: performance.now(), dur: 180, before: null };
}
// Through a portal (Mike: "a quick rewind effect"): you roll into it, and then everything but you runs backwards to t=0, turn by
// turn, with your younger self coming back out of you and going back the way you came. You stay in the portal, which is where you
// come out. In full the first time ever, and after that so quick that it's no longer than the trip was without it. The clock cuts
// from turn to turn as ever, and nobody fades. It's only a picture: the game is already at t=0, and any press ends it
const ROLL_IN = 170, REWIND_MS = 240;
function startRewind(before, sim) {
  const T = sim.frames.length - 1, after = shownFrame(), full = !S.quiet && !TAUGHT.rewind; if (full) learned("rewind");
  const len = full ? Math.max(1000, Math.min(1900, 120 * T)) : REWIND_MS;
  S.rewind = { sim, T, turn: T, full, len, t0: performance.now(), you: after.copies.filter((c) => c.here && isYou(c.k)) };
  showStep(before, sim.frames[T], sim); if (S.anim) S.anim.dur = ROLL_IN;
  return ROLL_IN + len;
}
// back at t=0 at once: doors are where they were, and nobody's red (Pam)
function atZero(f) {
  lifts.v.forEach((d, i) => { if (d) { const k = f.open?.[Math.max(0, S.L.color[i])] ? 1 : 0; Object.assign(d, { k, want: k, k0: k, t0: 0, len: 1 }); } }); irises.v = [];
  for (const id of [...glides.keys()]) if (String(id).startsWith("wrong")) glides.delete(id);
}
function endRewind() {
  const R = S.rewind; if (!R) return; const mine = R.you.map((c) => [c.k, poses.get(c.k) ?? (R.turn === R.T ? poses.get(c.k - sides()) : null)]); S.rewind = null;
  atZero(shownFrame());
  poses.clear(); for (const [k, p] of mine) if (p) poses.set(k, p); // you go on from where you are, everyone else cuts to t=0
  S.anim = null; cutTo(shownFrame()); cameOut(shownFrame());
}
// called before every picture
function rewind() {
  const R = S.rewind; if (!R) return; const now = performance.now(), q = (now - R.t0 - ROLL_IN) / R.len; if (q < 0) return; if (q >= 1) return endRewind();
  const left = R.T * (R.full ? 1 - q * q * (3 - 2 * q) : 1 - q), n = Math.min(R.T - 1, Math.floor(left));
  if (n !== R.turn || !S.anim) {
    for (const k of [...poses.keys()]) if (!R.you.some((c) => c.k === k)) poses.delete(k); // several turns can go by in one frame: they stay on their path, corners too
    const was = lastAct; S.anim = null; showStep(R.sim.frames[n + 1], R.sim.frames[n], null); lastAct = was; R.turn = n;
    if (S.anim) S.anim.moves.push(...R.you.map((c) => ({ c, from: c.pos, to: c.pos }))), Object.assign(S.anim, { rolling: true, midOn: now }), (S.beat = { on: now, fill: 1, open: 60, end: now + 60 });
  }
  if (S.anim) S.anim.dur = 1e4, S.anim.t0 = now - Math.min(.999, 1 - (left - n)) * 1e4;
}
// what makes it look like a tape: lines across the room, no further than its walls, and ◀◀ by the clock, which is what's running
// back (Pam), while there's time to see it
function drawRewind(ctx, L, s) {
  const R = S.rewind; if (!R || performance.now() < R.t0 + ROLL_IN) return;
  const E = extentOf(L), x = E.x0 * s, w = (E.x1 - E.x0) * s, y = E.y0 * s, h = (E.y1 - E.y0) * s, t = (performance.now() - R.t0) / 260;
  ctx.save(); ctx.fillStyle = C.text; ctx.globalAlpha = .12; ctx.beginPath(); L.tiles.forEach((q, i) => { if (q !== "wall") ctx.rect(i % L.w * s, Math.floor(i / L.w) * s, s, s); }); ctx.clip();
  for (const [at, thick] of [[0, .16], [.37, .07], [.61, .22]]) ctx.fillRect(x, y + h * (1 - (t + at) % 1), w, thick * s);
  ctx.restore();
  if (R.full) rewindSign(ctx, L, s);
}
// where each robot was last drawn: { x, y, rest (the squares it still has to cross), age }
const poses = new Map();
// ONE way to go from the frame on screen to the next, used by live play and the replay alike
// (Mike: "we should just be using the same code"). It sets up the slide from `before` to `after`
// and the effects that the change between them calls for. `sim` is the timeline `after` belongs
// to. When `after` is an earlier turn (a jump back to t=0), whoever stepped into a portal on that
// last step slides onto it as the copy that comes back out of it, and everyone else cuts.
const TRIP_MS = 440; // through a portal and back out of it at t=0
const STEP_MS = 150; let lastAct = 0;
S.beat = { on: 0, fill: 60, open: 80 };
// how far a blocked move nudges in: two selves (or a self and a crate) heading for the same empty
// square go until they touch, about .62 of a tile from opposite sides and .3 from the side
// (bodies are .72 wide); against a wall or a door it's a small .18 knock
// Two people pushing one crate (Mike: "it should flash red. and maybe a little bit of a wobble"): it's reddest as they run into it, and
// rocks until it settles. crate number -> each time they hit it, since a second push can come before the first has settled
const jams = new Map(), JAM_MS = 520, still = matchMedia("(prefers-reduced-motion: reduce)");
function jamOf(ci) {
  const now = performance.now(), hits = (jams.get(ci) ?? []).filter((at) => now - at < JAM_MS); let red = 0, tilt = 0;
  if (hits.length) jams.set(ci, hits); else jams.delete(ci);
  for (const at of hits) {
    const ms = now - at, t = Math.max(0, ms / JAM_MS);
    red = Math.max(red, ms < 0 ? 1 + ms / 50 : t < .3 ? 1 : 1 - (t - .3) / .7); tilt += Math.sin(t * Math.PI * 5) * .085 * (1 - t) ** 1.5;
  }
  return { red, tilt: still.matches ? 0 : Math.max(-.1, Math.min(.1, tilt)) };
}
// it rocks on its bottom edge
function drawCrate(ctx, ci, x, y, s) {
  const { red, tilt } = jamOf(ci); if (!red) return drawTile(ctx, "crate", x, y, s);
  ctx.save(); ctx.translate(x + s * .5, y + s * .92); ctx.rotate(tilt); drawTile(ctx, "crate", -s * .5, -s * .92, s, { red }); ctx.restore();
}
function bumpReach(c, b, before, after) {
  if (!c.clash || !DIRS[c.act]) return .18;
  const [dx, dy] = DIRS[c.act];
  if (after.jammed?.some((j, i) => j && before.crates[i] === b.pos + dy * S.L.w + dx)) return .22; // two pushing one crate: up against it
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
// A turn with a belt in it has two parts, like in the engine: the belt's super quick push, then everyone's own step (Mike).
// Whoever isn't on a belt just steps, over the whole turn, so walking past one stays as smooth as anywhere.
const PUSH = .36, pushMs = (dur) => Math.max(48, Math.min(90, dur * PUSH));
// where something is, part `k` of the way through its turn: { x, y, rest (the squares it still has to cross), q (how far
// along it is with the part of the turn it moves in) }
function travel(m, k) {
  const w = S.L.w, xy = (i) => [i % w, Math.floor(i / w)], rolling = S.anim?.rolling, soft = (q) => (rolling ? q : 1 - (1 - q) * (1 - q));
  const first = m.p != null && k < m.p, q = m.p == null ? k : first ? k / m.p : (k - m.p) / (1 - m.p);
  // stepping through a door that is opening right now: wait a beat, then roll in under it
  const e = m.late && !first ? Math.pow(q, rolling ? 3 : 2.2) : soft(q);
  let [x, y, rest] = along(m.p == null ? m.path ?? [xy(m.from), xy(m.to)] : first ? m.path : [xy(m.mid), xy(m.to)], e);
  if (first) rest = [...rest, xy(m.to)];
  const knock = first ? m.knock : m.bump, reach = (first ? m.jolt : m.reach) * Math.sin(Math.PI * q);
  if (knock) x += knock[0] * reach, y += knock[1] * reach;
  return { x, y, rest, q: m.arrive && m.p != null ? Math.min(1, k / m.p) : first ? 0 : q };
}
function showStep(before, after, sim) {
  if (!before || !after) { S.anim = null; return; }
  const now = performance.now(), L = S.L;
  // a jump back to t=0 (the replay wrapping, or you stepping into a portal); undo passes no sim
  const lap = !!sim && after.t < before.t, rise = !sim && after.t > before.t, wrap = lap || rise; if (wrap) dropHeld();
  // undoing a trip through a portal: you walk back out of it the way you went in, and everyone else cuts
  // what the belts' push alone did, and to whom. Undone, it runs backwards: your step first, then the push
  const back = !sim && !wrap && after.t < before.t; let mid = wrap ? null : (back ? before.mid : after.t === before.t + 1 && after.mid) || null;
  // (nobody it pushed took a step of their own: there's only the push to take back, right away)
  if (back && mid && mid.pushes.every((r) => !r.ok || (r.box == null ? mid.copies[r.k].pos === before.copies[r.k].pos : crateAt(mid, r.box) === crateAt(before, r.box)))) mid = null;
  const pushOf = (k, box) => mid?.pushes.find((r) => (box == null ? r.k === k : r.box === box)) ?? null, pushed = !!mid?.pushes.some((r) => r.ok);
  const moves = [];
  const handedOff = new Set();
  if (lap) sim.copies.forEach((c) => {
    // whoever stepped into a portal on that last step: if the copy that comes back out of it is on
    // the board at t=0, it's one trip: down into the portal, then up out of it; otherwise they just go in
    const b = before.copies[c.k];
    if (c.gone !== before.t + 1 || !b?.here) return;
    const next = after.copies[c.k + sides()];
    if (next?.here) handedOff.add(c.k + sides()), moves.push({ c: next, from: b.pos, to: next.pos, trip: b, via: (derived().expected ?? sim).frames[before.t + 1]?.mid?.copies[c.k]?.pos });
    else moves.push({ c: b, from: b.pos, to: L.pins[c.via] ?? b.pos, leaving: true, into: true });
  });
  after.copies.forEach((c) => {
    if (handedOff.has(c.k)) return;
    const b = before.copies[c.k];
    if (rise && isYou(c.k) && before.copies[c.k + sides()]?.here) return moves.push({ c, from: before.copies[c.k + sides()].pos, to: c.pos, out: true });
    if (c.here) {
      // same timeline: slide from where it was; a jump back cuts; someone new is just there
      if (wrap) { const b0 = before.copies[c.k]; moves.push({ c, from: c.pos, to: c.pos, appear: !(b0?.here && b0.pos === c.pos) }); }
      // a move that's blocked (a wall, a shut door, a crate with no room, someone in the way)
      // nudges toward what stopped it and springs back; two heading for the same square go far enough
      // in to meet in the middle. Walking against a belt gets a bit further, then it carries you back
      else if (b?.here) {
        const on = !back && pushOf(c.k)?.ok ? mid : before, o = on.copies[c.k]; // its own step starts where the belt put it
        const stuck = !(back && pushOf(c.k)?.ok) && (c.failed || (c.strain && on === before)) && o.pos === c.pos && DIRS[c.act];
        moves.push({ c, from: b.pos, to: c.pos, bump: stuck ? DIRS[c.act] : null, reach: c.strain ? .34 : bumpReach(c, o, on, after) });
      }
      // undone: back out of the portal, the exit or the door that got them
      else if (!sim && (b?.gone || b?.done || b?.dead) && b.pos >= 0) moves.push({ c, from: b.pos, to: c.pos, out: !!b.gone });
      else moves.push({ c, from: c.pos, to: c.pos, fadeIn: true });
    } else if (!wrap && b?.here && (c.gone || c.done || c.dead)) {
      // leaving the board, into a portal, onto the goal or under a door: slide there, then gone
      moves.push({ c, from: b.pos, to: c.pos, leaving: true, into: !!c.gone });
    } else if (!wrap && c.done) moves.push({ c, from: c.pos, to: c.pos, leaving: true }); // out already: stays standing on the exit
  });
  // crates slide too; a jump back puts them straight back where they start
  const colorAtTile = (i) => Math.max(0, L.color[i] ?? 0);
  if (!wrap) for (const m of moves) if (m.from !== m.to && (L.tiles[m.to] === "door" || (L.tiles[m.to] === "portal" && L.color[m.to] >= 0)) && !(mid && mid.copies[m.c.k]?.pos === m.to) && after.open?.[colorAtTile(m.to)] && !before.open?.[colorAtTile(m.to)]) m.late = true;
  const crates = (after.crates || []).map((to, i) => ({ from: crateAt(before, i) ?? crateAt(after, i), to: crateAt(after, i), swap: wrap, pit: pitted(before, after, i) }));
  const trip = moves.some((m) => m.trip);
  // pressing faster than a step takes: each step is as long as the gap between presses, so it keeps up
  const gap = now - lastAct, rolling = !!S.replay || gap < HOLD_MS * 1.3, dur = trip ? TRIP_MS : S.replay ? REPLAY_TURN : rolling ? Math.max(90, Math.min(HOLD_MS, gap * 1.15)) : 210;
  // the two parts, for whoever the belt had hold of, and for whatever they go on to push or run into
  const P = pushMs(dur) / dur, xy = (i) => [i % L.w, Math.floor(i / L.w)], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const parts = (m, r, midPos, waits) => {
    if (!mid || !(r || waits) || (back && r?.ok && midPos === m.from)) return;
    m.p = back ? 1 - P : P; m.mid = r?.ok ? midPos : back ? m.to : m.from;
    if (r && !r.ok && !back) m.knock = DIRS[r.dir], m.jolt = r.clash ? .3 : .1; // it pushes, and they don't budge
    m.path = [xy(m.from), xy(m.mid)];
  };
  const behind = new Set(moves.filter((m) => pushOf(m.c.k)).map((m) => m.to)), jam = moves.some((m) => m.c.clash && m.c.failed && pushOf(m.c.k));
  for (const m of moves) if (!m.trip) {
    const c = m.c, r = pushOf(c.k), at = mid?.copies[c.k]; parts(m, r, at?.pos, (c.nudged && behind.has(m.from)) || (jam && c.clash));
    m.arrive = !!r?.ok && !back && m.leaving && !at.here && at.pos === m.to; // the push alone took them off the board
  } else if (m.via != null && m.via !== m.from && m.via !== m.to) m.path = [xy(m.from), xy(m.via), xy(m.to)];
  crates.forEach((m, i) => { const r = pushOf(null, i); parts(m, r, mid && crateAt(mid, i), behind.has(m.from)); m.arrive = !!r?.ok && !back && mid.crates[i] < 0; });
  // everyone carries on from where they are on screen, along the squares they still have to cross
  for (const m of [...moves, ...crates]) {
    const p = m.c ? poses.get(m.trip?.k ?? m.c.k) : poses.get("crate" + crates.indexOf(m)); if (!p || p.L !== L || m.fadeIn || (wrap && !m.trip && !m.leaving) || m.out) continue;
    m.age0 = p.age;
    if (!S.anim || now >= S.anim.t0 + S.anim.dur) continue;
    const legs = m.path ?? [xy(m.from), xy(m.to)], [A, B] = legs, at = [p.x, p.y];
    const between = Math.abs(far(at, A) + far(at, B) - far(A, B)) < .02; // already between the two: straight there
    m.path = (between && !(m.p != null && far(A, B) < .02) ? [at, ...legs.slice(1)] : [at, ...p.rest, ...legs]).filter((q, i, l) => !i || far(q, l[i - 1]) > .001);
    // pressing very fast there's more to catch up on than fits in the push, so the two share the turn by how far each goes
    const long = (l) => l.reduce((n, q, i) => (i ? n + far(q, l[i - 1]) : 0), 0);
    if (m.p != null) { const one = long(m.path), two = far(xy(m.mid), xy(m.to)); if (one / (m.p * dur) > .028) m.p = Math.min(.85, one / (one + two)); if (m.path.length < 2) m.path = [at, xy(m.mid)]; }
  }
  if (!S.replay) lastAct = now;
  S.anim = { moves, crates, t0: now, dur, rolling, trip, lap, before: wrap ? null : before, mid: pushed ? mid : null, midOn: now + dur * (back ? 1 - P : P) * .75, p: P };
  // the arrows of every belt that runs this turn lurch along with the push
  if (!wrap || trip) S.lurch = { t0: now + (back && mid ? dur * (1 - P) : 0), len: dur * P * 1.3, way: back ? -1 : 1, open: (back ? after : before).open };
  // the light starts as the wheel touches the edge of the plate, and the door is up before the next step
  const c0 = wrap ? 0 : rolling ? .5 : .38; S.beat = { on: now + dur * c0, fill: dur * (rolling ? .14 : .2), open: dur * (rolling ? .2 : .3), end: now + dur * .88 };
  if (pushed) { S.beat.on = now + dur * (back ? 1 - P * .7 : P + (1 - P) * c0); S.beat.fill *= 1 - P; S.beat.open *= 1 - P; }
  if (!sim || after.t < before.t) jams.clear(); else if (after.t > before.t) after.jammed?.forEach((j, i) => { if (j) jams.set(i, [...(jams.get(i) ?? []), now + dur * (pushed ? P + (1 - P) * .5 : .5)]); }); // as their nudge gets there
  if (sim) stepSounds(before, after, lap, pushed ? mid : null, dur * P);
  // the crush lands when the slide does. Portals and the exit don't flash (Mike)
  const at = now + dur;
  after.copies.forEach((c, i) => {
    const b = before.copies[i];
    // a door closing on someone: a red ring, and it's flattened
    if (c.dead && !c.fell && !b?.dead) S.flashes.push({ at, pos: c.pos, boom: c.boom ? c.k : null });
  });
}

// at t=0, a portal's sound if someone comes out of one
const cameOut = (f) => { if (!S.screen && f?.copies.some((c, i) => i >= sides() && c.here)) sfx.back(); };
// what you hear for a step: the same for live play and the replay, like everything else in showStep
function stepSounds(before, after, wrap, mid, push) {
  if (S.screen) return; // the loop behind the title and level select plays silently (Mike)
  // a lap of the replay: heard only if someone really comes out of a portal at t=0
  if (wrap) return cameOut(after);
  // a belt's push is heard as it happens, with whatever it does, and then everyone's own step
  if (mid) { hear(before, mid, after, 0, push * .8); hear(mid, after, after, push, push + STEP_MS * .8 * (1 - PUSH)); } else hear(before, after, after, 0, STEP_MS * .8);
}
// what's heard between two moments, `end` being how the turn ends: moving after `start` ms, and what that sets off after `landed` ms
function hear(before, after, end, start, landed) {
  const L = S.L, belt = after !== end, late = (f, ms) => (ms ? setTimeout(() => { if (!S.screen) f(); }, ms) : f()), land = (f) => late(f, landed);
  const live = after.copies.find((c) => isYou(c.k) && c.failed);
  const walkers = after.copies.filter((c) => c.pos !== before.copies[c.k]?.pos && before.copies[c.k]?.here).map((c) => life(c.k)).filter((k, i, all) => all.indexOf(k) === i); // two rooms: both of you step as one
  if (belt) { if (after.pushes.some((r) => r.clash)) sfx.bump(); if (after.pushes.some((r) => r.ok)) sfx.push(); }
  else if (walkers.length) late(() => sfx.step(walkers.sort((a, b) => (b === S.game.live) - (a === S.game.live) || a - b)), start); // everyone's is heard, yours first (Mike)
  // a bump: your own press that did nothing, or two of you (or a crate) heading for the same square
  // In a paradox's replay everyone's bumps are heard: it sounds like what the robots drawn at full strength do, never like the
  // dim one that shows where someone should have gone (Mike)
  const paradox = S.mode === "paradox" && S.replay != null;
  if (!belt && ((live?.failed && S.replay == null) || after.copies.some((c) => (c.clash && (c.failed || !before.pushes)) || (paradox && c.failed)))) late(sfx.bump, start);
  if ((paradox || S.replay == null) && after.copies.some((c) => c.refused && !(before.pushes && before.copies[c.k].refused))) land(sfx.bump); // too late for a locker
  if (!belt && (after.copies.some((c) => c.nudged) || (after.crates || []).some((p, i) => p !== before.crates?.[i]))) late(sfx.push, start);
  // plates: something landing on one clicks it down, the last thing leaving lets it up
  const onPlate = (f) => { const on = new Set(); for (const c of f.copies) if (c.here && L.tiles[c.pos] === "plate") on.add(c.pos); for (const p of f.crates || []) if (L.tiles[p] === "plate") on.add(p); return on; };
  const was = onPlate(before), now = onPlate(after);
  if ([...now].some((p) => !was.has(p))) land(sfx.plateDown);
  else if ([...was].some((p) => !now.has(p))) land(sfx.plateUp);
  if (after.copies.some((c, i) => before.copies[i] && c.keys > before.copies[i].keys) || after.copies.some((c, i) => before.copies[i] && c.batts > before.copies[i].batts)) land(sfx.key);
  if (after.keys.some((k, i) => L.tiles[i] === "lock" && k !== before.keys[i])) land(sfx.lock);
  if (after.power.some((p, i) => p > (before.power[i] || 0))) land(sfx.battery);
  // a locker: the pickup sound with a portal's over it, coming out as you take the battery and going in as you put it back (Mike)
  if (L.tiles.includes("locker")) {
    if (after.copies.some((c, i) => L.tiles[c.pos] === "locker" && c.batts > (before.copies[i]?.batts ?? 0))) land(sfx.back);
    if (after.locker.some((b, i) => b && !before.locker[i])) { land(sfx.key); land(sfx.portal); }
  }
  if (after.open.some((o, c) => o && !before.open[c])) land(sfx.open);
  else if (after.open.some((o, c) => !o && before.open[c])) land(sfx.close);
  if (!belt && L.gateT?.some((n, i) => n === after.t && L.tiles[i] !== "socket")) land(sfx.gate); // (a socket's number is the charge it starts with, not a turn)
  if (after.copies.some((c, i) => c.gone && end.copies[i].gone && !before.copies[i]?.gone)) land(sfx.portal);
  if (after.copies.some((c, i) => c.done && !before.copies[i]?.done)) land(sfx.goal);
  if (after.copies.some((c, i) => c.dead && !c.fell && !c.boom && !before.copies[i]?.dead)) land(sfx.crush);
  if (after.copies.some((c, i) => c.boom && !before.copies[i]?.boom)) land(sfx.boom);
  if (after.broken?.some((b, i) => b && !before.broken?.[i])) land(sfx.crumble);
  if (after.copies.some((c, i) => c.fell && !before.copies[i]?.fell) || after.sunk?.some((p, i) => p >= 0 && !(before.sunk?.[i] >= 0))) land(sfx.fall);
}

// ---------- how it ends ----------
// No popups (Mike): solved, a paradox and being crushed are all a colored word under the level's name, with a few
// words after it, and the replay goes on in full view (hintText)
// it's all one life: earlier stretches of it are "your younger self", numbered only when there are several
const pastCount = () => Math.max(S.game.live, S.settle?.sim?.copies?.length ? S.settle.sim.copies.length / sides() - 1 : 0);
const lifeName = (k) => (life(k) >= S.game.live && S.mode !== "solved" ? "you" : pastCount() <= 1 ? "your younger self" : `your younger self #${life(k) + 1}`);
// two younger selves in one sentence: the second is just "#2" (Pam)
const numbered = (k) => lifeName(k).includes("#"), shortName = (k) => (numbered(k) ? `#${life(k) + 1}` : lifeName(k));
const usedPortal = (by, of) => (numbered(of) ? `${numbered(by) ? shortName(by) : lifeName(by)} already used the portal ${lifeName(of)} needed` : `${lifeName(by)} already used ${lifeName(of) === "you" ? "your" : lifeName(of) + "'s"} portal`);
// You finished (or went into a portal) in a timeline that can't hold. Nothing interrupts you before that (Mike).
// Then ONE timeline plays in red, the same one every lap (Mike: two in a row was confusing): the one where you
// came back. At `turn` your younger self (`copy`) goes the wrong way, with a faint ghost of where it had to go
// (`ref`), up to `end`, where the ghost gets there. S.settle.break holds these
function showFailure(s, attempted, before) {
  setTimeout(sfx.paradox, STEP_MS);
  const L = S.L, a = liveSim(L, attempted), d = derived();
  let k = s.copy ?? 0, sims = [s.sim];
  if (s.reason === "cycle") {
    k = Math.max(0, s.cycle[0].findIndex((c, i) => JSON.stringify(c) !== JSON.stringify(s.cycle[1 % s.cycle.length][i])));
    // the versions it flips between, first the one where you did come back, and got in the way
    const first = Math.max(0, s.cycle.findIndex((c) => c[k]));
    sims = s.cycle.map((_, i) => simulate(L, attempted.tapes, s.cycle[(first + i) % s.cycle.length]));
  }
  // where it had to go: what it did last time the loop held, or for you, what you just played
  const known = life(k) < S.game.live && d.expected ? d.expected : a;
  let sim = sims[0], ref = known, turn = firstDifference(sim, ref, k);
  // a version where it does go wrong; if none does, compare the versions with each other
  if (turn == null) { sim = sims.find((x) => firstDifference(x, known, k) != null) ?? sims[0]; turn = firstDifference(sim, ref, k); }
  if (turn == null && sims[1]) { ref = sims[1]; turn = firstDifference(sim, ref, k); }
  const last = sim.frames.length - 1, there = ref.frames.findIndex((f) => f.copies[k]?.gone || f.copies[k]?.done);
  turn = Math.min(turn ?? last, last);
  let end = Math.min(last, Math.max(turn + 1, there < 0 ? 0 : there));
  // they got to the exit instead: that's what the replay has to show, up to the doors closing on them
  const out = life(k) < S.game.live ? sim.copies[k]?.goal ?? -1 : -1; if (out >= turn) end = Math.min(last, Math.max(end, out));
  // an empty locker is the picture: it stops as soon as whoever wanted something steps off it
  if (s.owed) { turn = Math.min(last, s.owed.t); const off = sim.frames.findIndex((f, t) => t > turn && f.copies[k]?.pos !== s.owed.i); end = off < 0 ? last : off; }
  // on course right up to the portal, but someone already used it
  const blocker = turn === there && !sim.frames[turn].copies[k]?.gone ? sim.frames[turn].copies.findIndex((c, i) => i !== k && c?.gone && c.via === ref.frames[there].copies[k].via) : -1;
  // What you did, then what now never happens, "which is a paradox" (Mike's pattern), about what the picture shows
  const me = sim.frames[end].copies[k], who = lifeName(k), many = life(k) >= S.game.live, was = ref.frames[Math.min(end, ref.frames.length - 1)].copies[k];
  const own = (i) => (life(i) >= S.game.live ? "your" : lifeName(i) + "'s"), Now = (what) => `Now ${what}, which is a paradox.`;
  const inway = s.owed ? null : inTheWay(L, sim, turn, k), other = me?.gone && was && (me.keys !== was.keys || me.batts !== was.batts);
  const offThen = !me?.gone && L.color[ref.frames[there]?.copies[k]?.pos] >= 0 && L.tiles[ref.frames[there].copies[k].pos] === "portal" && !sim.frames[Math.min(there, last)].open[L.color[ref.frames[there].copies[k].pos]];
  const pusher = inway?.crate ? whoPushed(sim, turn, inway.at) : -1;
  // Each says what happened to them this time, in words you can see in the replay, never just that something was different (Mike)
  const [mine, theirs] = [sim, ref].map((x) => x.frames[turn].copies[k]), was0 = sim.frames[turn - 1]?.copies[k], bumped = theirs?.failed && !mine?.failed ? inTheWay(L, ref, turn, k) : null;
  const more = (mine?.batts ?? 0) - (theirs?.batts ?? 0), taker = more < 0 ? sim.frames[turn].copies.findIndex((c, i) => i !== k && c && sim.frames.slice(0, turn + 1).some((f) => f.copies[i]?.batts > 0)) : -1;
  const late = (t) => `nobody returned the battery before t=${t}`; // the table it was on says "return before t=7"
  const why = s.reason === "empty" ? late(s.owed.t)
    : me?.fell ? `${who} fell through the floor`
    : me?.boom ? `${who} died of old age`
    : me?.dead ? `${who} got crushed by a ${L.tiles[me.pos] === "portal" ? "portal" : "door"}`
    : me?.done && out >= 0 ? `${who} left through the exit`
    : blocker >= 0 ? usedPortal(blocker, k)
    : inway?.pushed ? `${lifeName(inway.who)} pushed ${numbered(inway.who) ? shortName(k) : lifeName(k)} off course`
    : inway?.who != null ? `${lifeName(inway.who)} got in ${life(inway.who) === life(k) ? "your own" : numbered(inway.who) && numbered(k) ? shortName(k) + "'s" : own(k)} way`
    : pusher >= 0 && life(pusher) > life(k) ? numbered(pusher) ? `${who} ${many ? "were" : "was"} blocked by a crate that ${numbered(k) ? shortName(pusher) : lifeName(pusher)} pushed` : `${own(pusher)} crate blocked ${who}`
    : inway?.crate ? `a crate was in ${own(k)} way`
    : inway?.door ? `the door was closed when ${who} got there`
    : offThen ? `the portal was off when ${who} got there`
    : other ? `${who} went into the portal ${me.keys || me.batts ? "carrying something different" : "empty-handed"}`
    : more < 0 ? L.tiles[theirs.pos] === "locker" ? late(turn) : taker >= 0 ? `${lifeName(taker)} took the battery ${numbered(taker) ? shortName(k) : who} needed` : `there was no battery for ${who} to pick up`
    : more > 0 ? `${who} picked up a battery that wasn't there before`
    : bumped?.door ? `the door wasn't closed to stop ${who}`
    : bumped?.crate ? `the crate wasn't there to stop ${who}`
    : bumped?.who != null ? `${lifeName(bumped.who)} ${life(bumped.who) >= S.game.live ? "weren't" : "wasn't"} there to stop ${numbered(bumped.who) ? shortName(k) : who}`
    : was0 && L.tiles[was0.pos] === "belt" ? mine?.pos === was0.pos || L.tiles[mine?.pos] === "belt" ? `the conveyor belt stopped with ${who} on it` : `the conveyor belt carried ${who} away`
    : `${who} went a different way`;
  const because = why.startsWith("nobody returned") ? Now(`${who} never ${many ? "find" : "finds"} it there`)
    : s.reason === "nogoal" ? Now("you never make it to the exit")
    : other ? Now(`you never come out with ${was.batts ? "the battery you were carrying" : "what you were carrying"}`)
    : me?.gone ? Now(me.via !== was?.via ? `${who} ${many ? "go" : "goes"} through the wrong portal` : `${who} never ${many ? "do" : "does"} what you did`)
    : forced() && blocker < 0 ? "Now your younger self never goes through the portal, so you never came back to push the crate.<span class='roomy'> That's a paradox.</span>"
    : Now(`${who} never ${many ? "go" : "goes"} through ${blocker >= 0 ? "it" : "the portal"}`);
  S.mode = "paradox"; S.settle = { ...s, sim, why, because, tried: a, break: { turn, end, copy: k, ref, locker: s.owed?.i, blocker: blocker >= 0 ? blocker : null } };
  if (before) showStep(before, a.frames.at(-1), a);
  const run = S.settle; endWord("Paradox", "bad", STEP_MS);
  setTimeout(() => { if (S.settle === run && !S.replay && S.viewTurn == null) { const was = shownFrame(); S.viewTurn = 0; S.replay = { t0: performance.now(), laps: 0 }; S.flashes = []; cutTo(was); cameOut(shownFrame()); updateHint(); } }, STEP_MS + WORD_MS + Math.max(0, WORD_FADE - turn * REPLAY_TURN)); // as the letters go, and never at the break before they're gone
}
// what stopped copy k on turn t: { who } (another self, `pushed` if they shoved it), { crate }, { door }, or null when nothing did
function inTheWay(L, sim, t, k) {
  const c = sim.frames[t]?.copies[k], from = sim.frames[t - 1];
  if (c?.nudged) { const by = sim.frames[t].copies.findIndex((o, i) => i !== k && o?.here && o.pos === from?.copies[k]?.pos); if (by >= 0) return { who: by, pushed: true }; }
  if (!c?.failed || !DIRS[c.act]) return null;
  const to = c.pos + DIRS[c.act][0] + DIRS[c.act][1] * L.w, who = [from, sim.frames[t]].map((f) => f.copies.findIndex((o, i) => i !== k && o?.here && o.pos === to)).find((i) => i >= 0);
  if (who != null) return { who };
  // two heading for the same square stop each other
  const rival = sim.frames[t].copies.findIndex((o, i) => i !== k && o?.here && o.failed && DIRS[o.act] && (o.clash || o.pos + DIRS[o.act][0] + DIRS[o.act][1] * L.w === to)); if (c.clash && rival >= 0) return { who: rival };
  return from.crates.includes(to) ? { crate: true, at: to } : ["door", "gate"].includes(L.tiles[to]) ? { door: true } : null;
}
// who last pushed the crate that's on square `at` on turn t, or -1
function whoPushed(sim, t, at) {
  const i = sim.frames[t].crates.indexOf(at); if (i < 0) return -1;
  while (t > 0 && sim.frames[t - 1].crates[i] === at) t--;
  return t > 0 ? sim.frames[t].copies.findIndex((c) => c?.here && c.pos === sim.frames[t - 1].crates[i]) : -1;
}
// the first turn where copy k isn't where it was in `ref`, or isn't carrying the same thing
function firstDifference(sim, ref, k) {
  const at = (f) => { const c = f?.copies[k]; return c ? [c.here, c.here && c.pos, c.gone, c.keys, c.batts].join() : ""; };
  const n = Math.min(sim.frames.length, ref.frames.length);
  for (let t = 0; t < n; t++) if (at(sim.frames[t]) !== at(ref.frames[t])) return t;
  return null;
}
// the level after this one, if there is one (none for your own levels)
function nextLevel() { const i = LEVELS.findIndex((l) => l.id === S.levelId); return i >= 0 ? LEVELS[i + 1] : null; }
// solved: S.game is the one that got there. `was` is your best before this, if you just did it now
function enterSolved(was = null) {
  S.mode = "solved"; S.settle = S.game.solved; S.replay = null; S.viewTurn = null;
  S.wonAt = performance.now();
  const n = loopTurns(S.settle.sim), best = bestOf()?.n ?? n;
  const builtin = LEVELS.some((l) => l.id === S.levelId);
  const rest = S.par && !builtin ? (n < S.par ? `, ${S.par - n} turn${S.par - n > 1 ? "s" : ""} shorter than the creator's` : n === S.par ? ", tied with the creator" : `, the creator's best is ${S.par}`)
    : best < n ? `, your best is ${best}` : was != null && n < was ? ", your new best" : "";
  S.settle.said = `<b class="tc-end tc-good">Solved</b> <span class="tc-why">${loops(S.L) ? "with" : "in"} ${aLoop(n)}${rest}${builtin && !nextLevel() && LEVELS.every((l) => S.solved.has(l.id)) ? ". You solved every level!" : ""}</span>`;
  $("next-label").textContent = onward().label;
}
// where you go from a solved level: the button beside undo, and Space
function onward() {
  const n = nextLevel();
  return n ? { label: "next level", run: () => playLevel(n) } : builtIn() ? { label: "levels", run: () => showScreen("levels") } : { label: "edit level", run: () => setEditing(true) };
}
// the replay carries on from the turn you finished on. If that's the last one, it holds there while the exit shuts (render)
function celebrate() { S.wonAt = performance.now(); endWord("Solved", "good", STEP_MS); afterWin(); }
// The first time you solve the first portal level you watch it loop twice before you can continue (Mike: "you should make them
// watch the loop on the first portal level at least twice"). The replay starts at the end of the turn you finished on, so that's
// two whole rounds after the first jump back
const mustWatch = () => S.watch?.game === S.game && S.mode === "solved" && S.watch.laps < 3;
function afterWin() {
  setTimeout(sfx.solved, STEP_MS);
  const g0 = S.game;
  setTimeout(() => { if (S.game === g0 && S.mode === "solved" && !S.replay && S.viewTurn == null) startReplay(); }, STEP_MS);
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
    const texts = [BACK_HINT, SHIFT_HINT, `<b class="tc-end tc-good">Solved</b> <span class="tc-why">with a 99-turn loop, your best is 99</span>`];
    hintRoom = { key, h: Math.max(...texts.map(hintHeight)) };
  }
  hintRoom.h = Math.max(hintRoom.h, hintHeight(h.innerHTML));
  h.style.minHeight = hintRoom.h + "px";
}
// state, not instructions: the levels teach the rules
const BACK_HINT = `<b>Back to t=0.</b>`;
const SHIFT_HINT = `<b>The timeline changed</b>, but it's still consistent.`;
const touch = () => document.body.classList.contains("touch");
// at the start of a level you've beaten before, or someone's level with a time to beat
const goalHint = () => { const b = bestOf(); return S.par && !builtIn() ? `Can you beat ${aLoop(S.par)}?` : b ? `Your best is ${aLoop(b.n)}` : "&nbsp;"; };
function setHintText() {
  if (!S.L) return;
  const h = $("hint"), text = hintText();
  if (h.now !== text) { h.now = text; h.innerHTML = text; } // written once, so the word pops in once
}
// A younger self you knocked into the portal another of your past selves still has to use. There's no way back from that, so
// it's said right then, and you can play on, undo or restart (Mike)
function stolenPortal() {
  const d = derived(), f = d.live.frames.at(-1); if (!d.expected || S.L.wants) return null; // (a level that asks for a shape: they may well leave another way)
  for (const c of f.copies) if (c.gone && !isYou(c.k)) {
    const of = d.expected.copies.findIndex((e) => e.gone >= 0 && e.via === c.via);
    if (of >= 0 && of !== c.k && !f.copies[of]?.gone) return { why: usedPortal(c.k, of), pos: c.pos };
  }
  return null;
}
function hintText() {
  if (S.editing) {
    const missing = checkLevel(S.L);
    const how = document.body.classList.contains("touch") ? "Pick a tool, then tap or drag to draw. Use the arrow to select, move, or change a battery's charge." : "Pick a tool, then click or drag to draw. Right-click to erase, Shift-drag to fill a box, Alt-click a piece to pick its tool. Scroll over a battery to change its charge.";
    return S.note ? `<b class="tc-warn">${S.note}</b>`
      : missing.length ? `<b class="tc-warn">This level has no ${missing.map((m) => m.replace(/^an? /, "")).join(" or ")}.</b> Add ${missing.join(" and ")} to play it.` : `${how} Press <b>play</b> to try it.`;
  }
  if (!S.playable) { const m = checkLevel(S.L); return `This level still needs ${m.join(", ")}. ${touch() ? "Tap" : "Click"} the pencil to add ${m.length > 1 ? "them" : "it"}.`; }
  if (S.mode === "solved") return S.freeze ? "&nbsp;" : S.settle.said ?? "&nbsp;"; // (first why your younger self goes in too)
  if (S.mode === "paradox" || S.mode === "fail") return "&nbsp;"; // said on the level (words)
  const g = S.game;
  if (S.shifted === g) return SHIFT_HINT;
  if (g.live === 0 && g.tapes[0].length === 0) return goalHint();
  if (g.live > 0 && g.tapes[g.live].length === 0) return S.freeze ? "&nbsp;" : BACK_HINT;
  return "&nbsp;";
}

// ---------- words on the level ----------
// What a new player has to be told is on the level, by the thing it's about (say.js), and so is why a run failed. Each of the
// basics is said once, when it matters: the goal, waiting, what the portal did, and what a paradox is (Mike). `TAUGHT` is
// what you've been told or have done, and beating a level counts as knowing what it teaches. ?teach shows it all again
const TEACH = new URLSearchParams(location.search).has("teach");
const TAUGHT = TEACH ? {} : JSON.parse(localStorage.getItem("tc:taught") || "{}");
function learned(what) { TAUGHT[what] = (TAUGHT[what] ?? 0) + 1; if (!TEACH) try { localStorage.setItem("tc:taught", JSON.stringify(TAUGHT)); } catch {} }
const beat = (id) => !TEACH && (S.quiet || S.solved.has(id)); // (quiet: a check is playing, and knows it all)
const readFor = (on, what) => { if (on.told) return; on.seen ??= performance.now(); if (performance.now() - on.seen > 4000) { on.told = true; learned(what); } };
const endWord = (word, kind, delay) => bigWord(word, kind, roomRect, delay);
// your first trip back: everything stops once you're out of the portal, until you've read what happened (Mike)
function meetYourself(ms) {
  if (TAUGHT.trip || beat("closing-time") || !builtIn() || sides() > 1) return;
  S.freeze = { kind: "trip", from: performance.now() + ms + 250 };
}
// The first portal level, the first time (Mike): there's no portal until the door has shut on you. Then everything stops and says
// that you were too late, and the portal opens. Only what's shown: once it's there it stays, through undo, restart and coming back,
// and whoever has been through a portal before never sees any of this
const portalToCome = () => S.levelId === "closing-time" && !S.editing && !S.game.live && !TAUGHT.portal && !TAUGHT.trip && !beat("closing-time");
function tooLate() { if (portalToCome() && S.game.tapes[0].length >= Math.max(...S.L.gateT)) S.freeze = { kind: "shut", from: performance.now() + STEP_MS + 450 }; }
// What the two levels about paradoxes say. Detour is Roadblock with a way around the spot where the crate ends up, and says how to stay out of a paradox (Mike)
function letItBy() {
  if (!["roadblock", "let-it-by"].includes(S.levelId) || beat(S.levelId)) return null;
  const L = S.L, forced = S.levelId === "roadblock", hole = L.tiles.indexOf("portal");
  // Roadblock is there to be a paradox, not to be worked out, so it says how to get out
  const back = { key: "in2", pos: hole, html: "The door closed. Go into the portal to go back to when it was open." }, shut = S.game.tapes[0].length >= Math.max(...L.gateT);
  // down on the left, past the crate's row, it's the portal's turn; not if you came down on the right, where the crate will go (Pam)
  const ran = S.game.live ? [] : derived().live.frames.map((q) => q.copies[0].pos), spot = L.crates[0] - 1, here = ran.at(-1), left = !ran.includes(spot) && here % L.w >= spot % L.w - 1 && Math.floor(here / L.w) >= Math.floor(spot / L.w);
  if (!S.game.live) return forced ? shut ? back : { key: "in", pos: hole, html: "The crate is in the way. Go into the portal." }
    : shut && left ? back
    : { key: "hall", pos: L.crates[0] - 1, near: .1, ...(geo.s * 4.1 >= 10 * Math.max(touch() ? 15.5 : 18, geo.s * .27) ? { home: { x: 2.15, y: 2.75, w: 3.7 } } : {}), html: "Last time your crate blocked your younger self here. This time, come down on the left." };
  const f = derived().live.frames.at(-1), crate = L.crates[0]; if (f.crates[0] !== crate) return null;
  if (f.t >= Math.max(...L.gateT)) return { key: "late", pos: L.tiles.indexOf("door"), html: `Too late! The door closed before you got there.<p>${touch() ? "Tap <b>undo</b>" : "Press <kbd>Z</kbd> to undo"} until you have time to get out.</p>` };
  if (!forced && derived().expected.frames.some((q) => q.copies[0].here && q.copies[0].pos === crate - 1)) return { key: "top", pos: crate, shake: idle?.game === S.game && idle.n, html: "Your younger self is coming down where the crate will go. Restart and come down on the left." };
  return { key: "round", pos: crate, shake: idle?.game === S.game && idle.n, html: "Go up, through the open door, and push the crate." };
}
const APPEAR_MS = 420; let appear = null;
function appeared() { // how far open the portal is
  if (portalToCome()) return 0;
  const q = appear?.L === S.L ? Math.min(1, (performance.now() - appear.t0) / APPEAR_MS) : 1; return q >= 1 ? 1 : Math.max(.01, 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2); // a little too big, then back
}
const openDoor = () => { const f = shownFrame(); return S.L.tiles.findIndex((t, i) => (t === "gate" || t === "door") && f.open?.[Math.max(0, S.L.color[i])]); };
// not while keys are still being hammered: it takes a press after half a second without any
function goOn() {
  if (!S.freeze) return; const now = performance.now(), F = S.freeze, since = Math.max(F.from, F.press ?? 0); F.press = now; if (now < since + 500) return;
  if (F.kind !== "shut" && !F.seen || F.kind === "trip" && (F.seen === true || F.seen === "two" && openDoor() >= 0)) { F.seen = !F.seen ? true : F.seen === true ? "two" : "here"; F.from = now - 200; F.press = null; return; } // two things to read, one after the other
  S.freeze = null; learned({ shut: "portal", trip: "trip", loop: "loop" }[F.kind]); if (F.kind === "loop" && S.replay) S.replay.t0 = now;
  if (F.kind === "shut") { appear = { L: S.L, t0: now }; sfx.back(); }
}
function words() {
  if (S.editing || S.screen || !S.playable) return null;
  const f = shownFrame(), on = (pos) => ({ x: pos % S.L.w + .5, y: Math.floor(pos / S.L.w) + .5 });
  if (S.freeze) {
    if (performance.now() < S.freeze.from) return null;
    const next = `<p class="go">${touch() ? "Tap" : "<kbd>Space</kbd>"} to continue</p>`;
    if (S.freeze.kind === "shut") return { key: "shut", html: `Too late! The door closed before you got there.${next}`, ...on(S.L.tiles.indexOf("door")), point: ((d) => ({ x: d.x - .5, y: d.y }))(on(S.L.tiles.indexOf("door"))), near: .1, go: goOn };
    const me = f.copies.find((c) => S.freeze.kind === "loop" ? life(c.k) === S.game.live : isYou(c.k)), past = f.copies.find((c) => c.k !== me?.k && c.here), clock = clockOf(S.L); if (!past || !me) { S.freeze = null; return null; }
    if (S.freeze.kind === "loop") return { key: "loop" + !!S.freeze.seen, html: `${S.freeze.seen ? "In this consistent timeline, you were here at the beginning of time all along." : "This is the beginning of time again. You and your younger self are both here."}${next}`, ...on(me.pos), go: goOn, tags: [{ ...on(me.pos), text: "you" }, { ...on(past.pos), text: "your younger self" }] };
    // Mike's words, one after the other
    if (!S.freeze.seen) return { key: "trip", html: `You just went back to the beginning of time.${next}`, ...(clock ? { x: clock.x, y: clock.y, near: .75 } : on(me.pos)), go: goOn };
    const door = openDoor(); // say it's open only if it is
    if (S.freeze.seen === "here") return { key: "here", html: `Your current self is here and the door is open.${next}`, ...on(me.pos), go: goOn, tags: [{ ...on(me.pos), text: "you" }, { ...on(door), y: on(door).y - .4, r: 1.15, text: "open" }] };
    // (Mike, after a player couldn't tell why their younger self was still there)
    if (S.freeze.seen === "two") return { key: "two", html: `Think of it like a <span class="tc-once">two-player</span> game. You play both players, one after the other.<p>Your younger self is about to do everything you just did.</p>${next}`, ...on(past.pos), go: goOn, tags: [{ ...on(me.pos), text: "you" }, { ...on(past.pos), text: "your younger self" }] };
    return { key: "past", html: `${door >= 0 ? "The door is open like it was before. " : ""}You also see your younger self.${next}`, ...on(past.pos), go: goOn, tags: [{ ...on(me.pos), text: "you" }, { ...on(past.pos), text: "your younger self" }, ...(door >= 0 ? [{ ...on(door), y: on(door).y - .4, r: 1.15, text: "open" }] : [])] };
  }
  if (S.mode === "fail") return performance.now() < S.saysAt || wordUp() ? null : { key: "fail", red: true, html: `<b>${S.settle.word}:</b> ${S.settle.why}`, ...on(S.settle.at), ...(S.settle.word === "Died of old age" && { near: .1 }) };
  if (S.mode === "paradox") {
    if (justBroke() || wordUp()) return null; // the letters first
    const b = theBreak(), law = S.settle.law ??= (!TAUGHT.paradox || TEACH) && innerWidth >= 480 || forced(), F = S.settle.sim.frames;
    // it counts as told once it's been there long enough to read
    if (law) readFor(S.settle, "paradox");
    // beside where it goes wrong at the end, with a line to the red ring while that's there (drawBreak). For a portal that's used up, to the portal
    const c = [b.end, b.turn].map((t) => F[t].copies[b.copy]).find((c) => c?.pos >= 0), fixed = b.locker ?? (b.blocker != null ? b.ref.frames[Math.min(b.end, b.ref.frames.length - 1)].copies[b.copy].pos : null);
    const pos = fixed ?? c?.pos ?? S.L.starts[0], ring = [b.turn, b.end].includes(f.t) ? fixed ?? f.copies[b.copy]?.pos ?? -1 : -1;
    return { key: "paradox" + b.turn + S.settle.why, red: true, html: `<b>Paradox:</b> ${S.settle.why}${law ? `<p>${S.settle.because}</p>` : ""}`, ...on(pos), point: ring >= 0 ? on(ring) : null, near: .66 };
  }
  // the first level's replay, once, for as long as you watch it (Mike)
  if (S.mode === "solved" && S.replay && S.levelId === LEVELS[0].id && (TEACH || !S.quiet && S.solved.size < 2)) {
    if (wordUp() || !(S.settle.replays ??= !TAUGHT.replay || TEACH)) return null; readFor(S.settle, "replay");
    return { key: "replay", html: "This is a replay of your solution. You'll see one after every level.<p>They'll get more interesting soon.</p>", x: S.L.starts[0] % S.L.w + .5, y: S.L.h + .4, point: null };
  }
  if (S.mode !== "play" || S.rewind) return null;
  const theft = stolenPortal();
  if (theft) return { key: "theft", red: true, html: `<b>Paradox:</b> ${theft.why}`, ...on(theft.pos) };
  const shove = shoved();
  if (shove) return { key: "shove" + shove.t, html: `You got in your younger self's way.<p>They still have to get to the portal.</p>`, ...on(shove.pos), point: on(f.copies[shove.k]?.here ? f.copies[shove.k].pos : shove.pos) };
  if (S.levelId === LEVELS[0].id && !beat(S.levelId)) return { key: "goal", html: "Get to the exit", ...on(S.L.tiles.indexOf("goal")) };
  // a level whose exit is for your younger self says so whenever it's about to start, and until you've beaten it
  if (S.L.torch && builtIn() && (S.game.live === 0 || !S.game.tapes[S.game.live].length) && (!beat(S.levelId) || !S.game.tapes[0].length)) return { key: "torch", html: "Get your younger self out", ...on(S.L.tiles.indexOf("goal")) };
  // and the first time they're out, what's left to do: a playtester stood on the plate for 30 turns
  if (S.L.torch && builtIn() && !beat("old-man-jinnkins") && f.copies.some((c) => !isYou(c.k) && c.done)) return { key: "torch-back", html: "Your younger self is out!<p>But you came from this portal, so somebody still has to go in.</p>", ...on(S.L.pouts[S.game.arrivals[S.game.live - 1].via]) };
  if (S.levelId === "closing-time" && !S.game.live && !portalToCome() && !beat("closing-time")) return performance.now() - (appear?.t0 ?? 0) < APPEAR_MS ? null : { key: "portal", html: "This portal takes you back to the beginning of time (t=0), when the door was still open.<p>Go into the portal.</p>", ...on(S.L.tiles.indexOf("portal")) };
  const dash = backInTime();
  if (dash) return { key: "dash-" + dash.key + (dash.shake || ""), html: dash.html, shake: !!dash.shake, ...on(dash.me), ...(dash.line === false ? { point: null, stay: true } : {}), names: whosWho(f, on) };
  const by = letItBy(); if (by) return { key: "by-" + by.key + (by.shake || ""), shake: !!by.shake, html: by.html, ...on(by.pos), ...(by.near ? { near: by.near } : {}), ...(by.home ? { home: by.home } : {}), point: ["in", "in2", "hall"].includes(by.key) ? on(by.pos) : null, names: S.game.live ? whosWho(f, on) : [] };
  if (["roadblock", "let-it-by"].includes(S.levelId) && S.game.live && !beat(S.levelId)) return { key: "who", names: whosWho(f, on) }; // new players weren't sure which one they were
  const step = onePlate();
  if (step) return { key: "plate-" + step.key, html: step.html, shake: step.shake, ...on(step.pos), point: on(step.pos), home: { x: S.L.tiles.indexOf("door") % S.L.w + 1.18, y: 1.1, w: S.L.w - S.L.tiles.indexOf("door") % S.L.w - 2.3 } }; // always in the empty half of the room
  return null;
}
const whosWho = (f, on) => f.copies.filter((c) => c.here).sort((a, b) => isYou(b.k) - isYou(a.k)).map((c) => ({ ...on(c.pos), text: isYou(c.k) ? "you" : "your younger self", up: !isYou(c.k) }));
// (you first, so your tag stays yours when your younger self goes into the portal)
// Back in time on the first portal level, new players look for themselves at the start of the room, where the younger self is, or
// sit and watch. So the two keep their names, and the sign points at you
let idle = null; // the game as it was when you pressed wait there, and how often
function backInTime(checking) {
  if (S.levelId !== "closing-time" || S.mode !== "play" || S.editing || !S.game.live || !checking && beat("closing-time")) return null;
  const L = S.L, d = derived(), k = S.game.live, now = S.game.tapes[k].length, me = d.live.frames[now].copies[k].pos, door = L.tiles.indexOf("door"), far = (i) => Math.abs(i % L.w - door % L.w) + Math.abs(Math.floor(i / L.w) - Math.floor(door / L.w));
  if (me % L.w > door % L.w) return null;
  if (now + far(me) < Math.max(...L.gateT)) return now ? { key: "out", me, line: false, html: "Get out before the door closes." } : { key: "start", me, shake: idle?.game === S.game && idle.n, html: "This is you now. Walk to the exit before the door closes." };
  return { key: "late", me, html: `Too late again! The door will close before you get there.<p>${touch() ? "Tap <b>undo</b>" : "Press <kbd>Z</kbd> to undo"} until you're back at the portal, then go straight to the door.</p>` };
}
// One Plate is the first level where you do something now for a self who comes later, so it's told a step at a time, each when
// you get there, until you've solved it (Mike: "we need more handholding and explanation on one plate"). You still make every move
// Mike: "in one plate, force the player to wait long enough to get through the door with some room to spare". While it's
// being taught, the first self can't step off the plate until then: a press only budges it, no turn passes, and the sign says why
const SPARE = 3; // turns to spare
const stepsTo = (L, from, to) => Math.abs(from % L.w - to % L.w) + Math.abs(Math.floor(from / L.w) - Math.floor(to / L.w)); // One Plate is open floor
function heldFor() { // how many more turns
  if (S.levelId !== "one-plate" || S.mode !== "play" || S.editing || beat("one-plate") || S.game.live) return 0;
  const L = S.L, now = S.game.tapes[0].length; if (derived().live.frames[now].copies[0].pos !== L.tiles.indexOf("plate")) return 0;
  return Math.max(0, stepsTo(L, L.tiles.indexOf("portal"), L.tiles.indexOf("door")) + SPARE - now);
}
let refused = null; // the game as it was when you last tried to leave, and how often you've tried
function cantLeave(a, f) {
  refused = { game: S.game, n: refused?.game === S.game ? refused.n + 1 : 1 };
  showStep(f, { ...f, copies: f.copies.map((c) => (isYou(c.k) ? { ...c, act: a, failed: true } : c)) }, derived().live);
}
function onePlate(checking) {
  if (S.levelId !== "one-plate" || S.mode !== "play" || S.editing || !checking && beat("one-plate")) return null;
  const L = S.L, d = derived(), k = S.game.live, now = S.game.tapes[k].length, plate = L.tiles.indexOf("plate"), door = L.tiles.indexOf("door"), portal = L.tiles.indexOf("portal");
  const steps = (i) => stepsTo(L, i, door);
  const me = d.live.frames[now].copies[k].pos, held = (F, c) => F.flatMap((f, t) => (f.copies[c]?.here && f.copies[c].pos === plate ? [t] : [])), undo = touch() ? "Tap <b>undo</b>" : "Press <kbd>Z</kbd> to undo";
  if (!k) {
    const mine = held(d.live.frames, 0), last = mine.at(-1);
    if (last == null) return { key: "door", pos: plate, html: "The door only stays open while someone is standing on this plate." };
    const left = heldFor(), stuck = refused?.game === S.game, turns = `${left}${mine.length > 1 ? " more" : ""} turn${left > 1 ? "s" : ""}`;
    const press = (n) => (touch() ? `Tap <b>wait</b>${n ? ` ${n} more time${n > 1 ? "s" : ""}` : ""}.` : `Press <kbd>Space</kbd> to wait${n ? ` ${n} more turn${n > 1 ? "s" : ""}` : ""}.`);
    if (left) return { key: stuck ? "held" + refused.n : "hold", pos: plate, wait: true, shake: stuck, html: stuck ? `You can't leave yet.<p>${press(left)}</p>` : `Wait here for ${turns}.<p>${press()}</p><p>After you go back in time, your younger self will wait here for the same number of turns and hold the door open for you.</p>` };
    return { key: "back", pos: portal, html: "That's long enough.<p>Now go into the portal. Your younger self will hold the door open for you.</p>" };
  }
  const past = held(d.forecast.frames, 0), inTime = past.some((t) => t >= now + steps(me));
  if (Math.floor(me / L.w) > Math.floor(door / L.w)) return null;
  if (inTime) return { key: "go", pos: door, html: "Your younger self is going to hold the door open.<p>Go through while they're on the plate.</p>" };
  if (!past.length) return { key: "never", pos: plate, html: `Your younger self never stood on the plate.<p>${undo} and stand on it first.</p>` };
  return { key: "late", pos: door, html: `Too late! The door will close before you get there.<p>${undo} and get there faster.</p>` };
}
// The first time you really knock a younger self off course (not just stand where it's going to be), what that means: people
// keep bumping into themselves without knowing it matters. A fact, not a warning, since it can still turn out fine
let shoving = null;
function shoved() {
  const d = derived(); if (S.quiet && !TEACH || !builtIn() || !d.expected || sides() > 1 || S.L.torch || S.L.wants) return null; // (where your younger self is the one to get out, they needn't get to the portal)
  if (shoving?.game !== S.game) {
    const was = shoving?.L === S.L ? shoving.hit : null, A = d.expected.frames, B = d.live.frames; let hit = null;
    for (let t = 1; t < Math.min(A.length, B.length) && !hit; t++) { const k = B[t].copies.findIndex((c, k) => life(k) < S.game.live && c?.here && A[t].copies[k]?.here && A[t].copies[k].pos !== c.pos); if (k >= 0) hit = { t, k, pos: B[t].copies[k].pos }; }
    // once it's been said it stays for as long as it's off course, and isn't said again
    shoving = { L: S.L, game: S.game, hit: !hit ? null : was?.t === hit.t ? was : (TAUGHT.shove || TAUGHT.paradox) && !TEACH ? null : hit }; // (a paradox has told you the same)
  }
  if (shoving.hit) readFor(shoving.hit, "shove");
  return shoving.hit;
}
// in a paradox: every square somebody is on in the replay. A sign there would cover them, or they it (Pam)
const walked = () => [...new Set(S.settle.sim.frames.slice(0, theBreak().end + 1).flatMap((f) => f.copies.filter((c) => c?.here || c?.done || c?.gone).map((c) => c.pos)))].filter((i) => i >= 0);
// and what the message is about: the crate in the way, the locker or the portal that was used, the door they walked into
const named = () => { const b = theBreak(), F = S.settle.sim.frames, L = S.L, at = [b.turn, b.end].flatMap((t) => [F[t].copies[b.copy], b.ref.frames[Math.min(t, b.ref.frames.length - 1)].copies[b.copy]]).filter((c) => c?.pos >= 0); return [...new Set([...(/crate/.test(S.settle.why) ? F.slice(b.turn, b.end + 1).flatMap((f) => f.crates) : []), ...(b.locker != null ? [b.locker] : []), ...(/door|exit|portal/.test(S.settle.why) ? at.flatMap((c) => [c.pos, c.pos + 1, c.pos - 1, c.pos + L.w, c.pos - L.w]).filter((i) => ["door", "gate", "goal", "portal"].includes(L.tiles[i])) : [])])]; };
// the room's walls on screen, and what a sign had better not cover
const roomRect = () => { const r = board.getBoundingClientRect(), s = geo.s, E = extentOf(S.L); return new DOMRect(r.left + E.x0 * s, r.top + E.y0 * s, (E.x1 - E.x0) * s, (E.y1 - E.y0) * s); };
function whatsWhere() {
  const L = S.L, r = board.getBoundingClientRect(), s = geo.s, sq = (i, up = 0) => { const x = r.left + i % L.w * s, y = r.top + (Math.floor(i / L.w) - up) * s; return { left: x, top: y, right: x + s, bottom: y + s + up * s }; };
  // where anybody goes, in what's playing or has been played
  const walked = new Set([shownSim(), S.mode === "paradox" ? theBreak().ref : derived().forecast].flatMap((q) => q.frames.flatMap((f) => f.copies.filter((c) => c?.here).map((c) => c.pos))));
  const out = [[roomRect(), .25]];
  L.tiles.forEach((t, i) => { if (t !== "wall") out.push([sq(i), t !== "floor" || walked.has(i) ? 14 : S.mode !== "play" ? 1 : S.guide ? (i % L.w > L.tiles.indexOf("door") % L.w ? .3 : 14) : 4]); if (t === "cell") out.push([sq(i), 14]); });
  for (const i of clockOf(L)?.tiles ?? []) out.push([sq(i), 14]);
  for (const [, i, j] of wiresOf(L)) for (const q of [i, j]) if (L.tiles[q] === "floor") out.push([sq(q), 6]);
  for (const el of document.querySelectorAll(".tc-head .btn, .tc-title, #hint, #shape figure, #shape p, #timeline-wrap, #bar .btn, .tc-keys, mike-footer")) { const q = el.matches(".btn") ? atRest(el) : el.getBoundingClientRect(), dead = S.mode !== "play" && el.closest(".tc-pad, .tc-keys"); if (q.width && getComputedStyle(el).visibility !== "hidden") out.push([q, dead || el.id === "hint" && !el.textContent.trim() ? 1 : 40]); }
  return out;
}
// Which timeline is playing (Mike): on every paradox's replay, and after the first portal level and the one about paradoxes
function timelineTold() {
  if (S.editing || S.screen || !S.playable || wordUp() || !S.replay && S.viewTurn == null) return null;
  if (S.mode === "paradox" && !justBroke() && forced() && touch()) return `This <b class="bad">inconsistent timeline</b> can't be avoided here.`; // one line
  if (S.mode === "paradox" && !justBroke()) return S.settle.law ? `<span>This is a replay of the <b class="bad">inconsistent timeline</b>.</span>${forced() ? " <span>You can't avoid it in this level, so continue to the next one.</span>" : ""}` : `<b class="bad">Inconsistent timeline</b>`;
  if (S.mode !== "solved" || S.freeze || S.quiet && !TEACH || !builtIn()) return null;
  if (S.watch?.game === S.game && S.watch.laps >= 2) return `<span>You built this <b class="good">consistent timeline</b> with your moves.</span>`; // Mike: "you're building a consistent timeline with your actions"
  if (S.levelId === "let-it-by" && touch()) return `<b class="good">Consistent timeline</b>: your younger self came down on the left, so the crate wasn't in the way.`; // two lines on a folded phone
  const rest = { "closing-time": "You're watching it loop.", "let-it-by": "Your younger self came down on the left, so the crate wasn't in the way." }[S.levelId];
  return rest ? `<span>This is a <b class="good">consistent timeline</b>.</span> <span>${rest}</span>` : null;
}
// a level that asks for a shape: that one, and yours so far. A dotted arrow is what a younger self will do if you stand still
function showShape() {
  const n = Math.max(S.L.pins.length, S.L.wants?.reduce((a, b) => a + b) ?? 0), box = $("shape"), on = !!S.L.wants && S.playable && !S.screen && !S.scene; document.body.classList.toggle("shaped", on); box.hidden = !on; if (!on) return;
  const L = S.L, order = L.pins.map((_, p) => p).sort((a, b) => L.pins[a] % L.w - L.pins[b] % L.w || L.pins[a] - L.pins[b]), at = (p) => order.indexOf(p), d = S.mode === "play" ? derived() : null, sim = d ? d.live : S.settle?.sim ?? derived().live, then = d?.forecast.copies ?? [];
  const end = (c) => (c?.goal >= 0 ? "exit" : c?.gone >= 0 ? at(c.via) : null), from = (c) => (c.exit < 0 ? "start" : at(L.pouts.indexOf(c.exit)));
  const arrows = S.editing ? [] : sim.copies.flatMap((c) => { const now = end(c), to = now ?? (c.k < S.game.live ? end(then[c.k]) : null); return to == null ? [] : [{ from: from(c), to, later: now == null, color: jinn(c) ? `hsl(${hueOf(JINN_AGE)}, ${K.selfInk})` : colorAt(c.k) }]; });
  const you = S.mode === "play" && !S.editing && sim.copies[S.game.live] ? from(sim.copies[S.game.live]) : null, key = JSON.stringify([S.levelId, L.wants, L.pins.length, arrows, you, innerWidth, innerHeight, document.fonts?.status]);
  if (box.now === key) return; box.now = key;
  box.innerHTML = `<figure><figcaption>Make this timeline</figcaption>${graph(wantedLike(L.wants, n, arrows), n, { says: "The timeline to make" })}</figure><figure><figcaption>Yours</figcaption>${graph(arrows, n, { you, says: "Your timeline so far" })}</figure><p${S.levelId === SHAPES[0].id ? ' class="first"' : ""}>Arrows show where each of you appears and leaves.${S.L.wants[0] ? " <span>The two portals can be swapped.</span>" : ""}</p>`;
  document.body.style.setProperty("--shape", box.offsetHeight + "px");
}
function saySigns() {
  S.guide = onePlate();
  document.body.classList.toggle("teach-wait", !!S.guide?.wait && !S.screen);
  document.body.classList.toggle("teach-move", S.levelId === LEVELS[0].id && S.mode === "play" && !S.editing && !beat(S.levelId) && !S.game.tapes.flat().length);
  const w = words(), r = board.getBoundingClientRect(), s = geo.s, told = timelineTold();
  const at = [r.left, r.top, s, innerWidth, innerHeight, S.levelId].map((v) => (typeof v === "number" ? Math.round(v) : v)).join();
  const strip = caption(told, { key: at, s, room: roomRect, avoid: () => whatsWhere(), above: S.mode === "paradox" && innerWidth < 480 });
  if (w) for (const p of [w, ...(w.tags ?? []), ...(w.point ? [w.point] : []), ...(w.home ? [w.home] : []), ...(w.names ?? [])]) { p.x = r.left + p.x * s; p.y = r.top + p.y * s; if (p.w) p.w *= s; }
  // a robot that walks under a sign shows through a hole in it
  sign(w, { robots: S.mode === "play" && w ? shownFrame().copies.filter((c) => c.here).map((c) => ({ x: r.left + (c.pos % S.L.w + .5) * s, y: r.top + (Math.floor(c.pos / S.L.w) + .5) * s })) : [], key: at + (told ?? ""), s, avoid: () => [...whatsWhere(), ...(strip ? [[strip, 400]] : []), ...(w?.key === "torch-back" ? [[new DOMRect(r.left + S.L.tiles.indexOf("goal") % S.L.w * s, r.top + Math.floor(S.L.tiles.indexOf("goal") / S.L.w) * s, s, s), 60], ...clockOf(S.L).tiles.map((i) => [new DOMRect(r.left + i % S.L.w * s, r.top + Math.floor(i / S.L.w) * s, s, s), 60])] : []), ...(S.mode === "paradox" ? walked().map((i) => [new DOMRect(r.left + i % S.L.w * s, r.top + Math.floor(i / S.L.w) * s, s, s), 25]).concat(named().map((i) => [new DOMRect(r.left + i % S.L.w * s, r.top + Math.floor(i / S.L.w) * s, s, s), 60])) : []), ...(S.mode === "play" ? shownFrame().copies.filter((c) => c.here).map((c) => [new DOMRect(r.left + c.pos % S.L.w * s, r.top + Math.floor(c.pos / S.L.w) * s, s, s), 40]) : []), ...[...document.querySelectorAll(".tc-names b")].map((b) => [b.getBoundingClientRect(), 60])], room: roomRect });
}

// ---------- drawing ----------
// a narrow touch screen in portrait (a folded Duo): the d-pad sits beside the timeline under the
// board instead of over it, so the board gets the full width (style.css has the same query)
const STACKED = matchMedia("(max-width: 560px) and (orientation: portrait)");
let geo = { s: 32, ox: 0, oy: 0 };
let fitCache = { key: "", s: 0 };
// where a button is when nobody's pressing it: it sinks a little when pressed, and the room mustn't move for that
const atRest = (b) => { const r = b.getBoundingClientRect(), y = new DOMMatrix(getComputedStyle(b).transform).m42; return new DOMRect(r.left, r.top - y, r.width, r.height); };
function fitUnderButtons(wrap, r, L, s0) {
  const btns = [...document.querySelectorAll("#bar .btn:not(.tc-next)")].map(atRest).filter((b) => b.width > 0);
  const key = [r.width, r.height, r.left, r.top, s0, L.w, L.h, L.tiles.join(""), btns.map((b) => b.left + "," + b.top).join(";")].join("|");
  if (fitCache.key === key) return fitCache;
  // the room is its open tiles with walls round them; the biggest size, nearest the middle, where no button touches it
  const E = extentOf(L), W = E.x1 - E.x0, H = E.y1 - E.y0, gap = 6;
  const open = L.tiles.flatMap((t, i) => (t === "wall" ? [] : [[i % L.w, Math.floor(i / L.w)]]));
  const spots = [];
  for (let a = -10; a <= 10; a++) for (let b = -4; b <= 4; b++) spots.push([a / 10, b / 4]);
  spots.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
  let best = { s: 12, dx: 0, dy: 0 };
  search: for (let s = s0; s >= 12; s--) for (const [a, b] of spots) {
    const dx = a * (r.width - s * W) / 2, dy = b * (r.height - s * H) / 2;
    const ox = r.left + (r.width - s * (E.x0 + E.x1)) / 2 + dx, oy = r.top + (r.height - s * (E.y0 + E.y1)) / 2 + dy;
    const clash = open.some(([x, y]) => btns.some((q) => ox + (x - .4) * s < q.right + gap && ox + (x + 1.5) * s > q.left - gap && oy + (y - 1) * s < q.bottom + gap && oy + (y + 1.7) * s > q.top - gap));
    if (!clash) { best = { s, dx, dy }; break search; }
  }
  return (fitCache = { key, ...best });
}
function sizeBoard() {
  const wrap = $("board-wrap"), r = wrap.getBoundingClientRect();
  const L = S.L, dpr = window.devicePixelRatio || 1;
  const E = extentOf(L);
  let s = Math.max(12, Math.floor(S.editing ? Math.min(r.width / L.w, r.height / (L.h + .7)) : Math.min(r.width / (E.x1 - E.x0), (r.height - (L.wants ? 14 : 0)) / (E.y1 - E.y0), S.scene ? innerHeight * .24 : Math.max(120, innerHeight * .19))));
  // with the buttons over the board, shrink and shift it until they stand clear of the room
  let dx = 0, dy = 0;
  if (document.body.classList.contains("touch") && !STACKED.matches && S.screen !== "title") ({ s, dx, dy } = fitUnderButtons(wrap, r, L, s));
  // an explosion makes the room jump
  for (const fl of S.flashes) if (fl.boom != null) { const [x, y] = quake(performance.now() - fl.at); dx += Math.round(x * s); dy += Math.round(y * s); }
  const w = s * L.w, h = s * L.h;
  if (board.width !== Math.round(w * dpr) || board.height !== Math.round(h * dpr)) {
    board.width = Math.round(w * dpr); board.height = Math.round(h * dpr);
    board.style.width = w + "px"; board.style.height = h + "px";
  }
  board.style.bottom = (r.height - h) / 2 - (S.editing ? -.35 : (L.h - E.y0 - E.y1) / 2) * s - dy + "px"; board.style.marginLeft = (S.editing ? 0 : (L.w - E.x0 - E.x1) / 2 * s) + dx + "px";
  geo = { s, dpr };
  bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

// ---------- wires ----------
// Like the dotted lines on the floor in Portal: each color's plates, locks, sockets and battery cells
// are wired to the doors and powered belts they run. The wiring is worked out from the map: a tree
// that joins every piece of one color, grown by always adding the nearest piece not yet joined.
// It runs along the floor where it can, and under walls where it has to. When several pieces run one thing, nets.js says
// which cables join and which get a plug of their own. Gives back the pairs of tiles joined up, [color, a, b, net], with the nets.
const wireCache = new WeakMap();
function wiresOf(L) {
  if (wireCache.has(L)) return wireCache.get(L);
  const out = [], nets = (out.nets = []), usedBy = new Map(); // tile → the color whose wire runs over it
  const isSource = (i) => ["plate", "lock", "socket", "cell"].includes(L.tiles[i]);
  const isSink = (i) => L.tiles[i] === "door" || (["belt", "portal"].includes(L.tiles[i]) && L.color[i] >= 0);
  for (const col of [0, 1, 2, 3]) {
    const nodes = L.tiles.map((_, i) => i).filter((i) => (isSource(i) || isSink(i)) && Math.max(0, L.color[i]) === col && (!["belt", "portal"].includes(L.tiles[i]) || L.color[i] === col));
    if (nodes.length < 2 || !nodes.some(isSource) || !nodes.some(isSink)) continue;
    // over walls and bare floor; around other pieces, so a wire never hides what it's wired to
    // shortest path first; the small extra on floor only breaks ties toward the walls
    const big = (i) => !["wall", "floor", "cell", "plate"].includes(L.tiles[i]);
    const clockAt = new Set(clockOf(L)?.tiles ?? []);
    // where the way out of the start tile is up, past a wall beside it, a cable along that wall would run on across
    // the opening and look like a bar shutting you in, so it goes round
    const isWall = (i) => L.tiles[i] === "wall", barred = (i) => L.starts?.includes(i) && !isWall(i - L.w) && [i - 1, i + 1].some((j) => isWall(j) && !isWall(j - L.w));
    // a wall with nothing but wall round it isn't drawn: a cable there would hang in the empty space outside the room.
    // And a crate that starts on the way would hide the cable's end
    const outside = (i) => isWall(i) && ![-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => { const x = i % L.w + dx, y = Math.floor(i / L.w) + dy; return x >= 0 && y >= 0 && x < L.w && y < L.h && !isWall(y * L.w + x); }));
    const cost = (i) => (clockAt.has(i) ? 9 : barred(i) || outside(i) || (L.tiles[i] === "floor" && L.crates?.includes(i)) ? 4 : nodes.includes(i) ? 1 : L.tiles[i] === "wall" ? 1 : L.tiles[i] === "floor" ? 1.05 : 6);
    // a loose battery lying on a cable looks plugged into it (Pam)
    const covered = (i) => (L.tiles[i] === "floor" && (L.batts[i] > 0 || L.keys[i] > 0) ? 4 : 0);
    const sources = nodes.filter(isSource), sinks = nodes.filter(isSink);
    if (sources.length > 1 && col !== 3) {
      const step = (i, j) => (sources.includes(j) ? Infinity : cost(j) + covered(j) + (big(i) && big(j) ? 3 : 0) + (usedBy.has(j) && usedBy.get(j) !== col && !nodes.includes(j) ? 60 : 0));
      const found = route(L, netsOf(L, sources), sinks, step);
      if (found) {
        for (const n of found) { for (const [a, b] of n.edges) { out.push([col, a, b, nets.length]); for (const j of [a, b]) if (!usedBy.has(j)) usedBy.set(j, col); } nets.push({ col, ...n }); }
        continue;
      }
    }
    const net = nets.push({ col, sources }) - 1;
    // a battery that's always on only runs the portal nearest to it, so those don't join up
    const alone = col === 3, trees = alone ? nodes.filter(isSink).map((i) => [i, ...nodes.filter(isSource)]) : [nodes];
    for (const [first, ...rest] of trees) for (const inTree = new Set([first]), left = new Set(rest); left.size;) {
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
      for (let j = hit; !inTree.has(j); j = prev.get(j)) { out.push([col, prev.get(j), j, net]); inTree.add(j); }
      for (const j of inTree) if (!usedBy.has(j)) usedBy.set(j, col);
      left.delete(hit);
      for (const j of inTree) left.delete(j);
      if (alone) break;
    }
  }
  wireCache.set(L, out);
  return out;
}
// portals that have burnt out, and how long ago: their cable has snapped
const snapped = new Map();
function drawWires(ctx, L, s, f) {
  const segs = wiresOf(L);
  if (!segs.length) return [];
  const held = new Set(f ? [...f.copies.filter((c) => c.here).map((c) => c.pos), ...f.crates] : []);
  const isOn = (i) => { const t = L.tiles[i]; return !!f && (t === "plate" ? held.has(i) : t === "lock" ? f.keys[i] > 0 || f.latched?.[i] : f.power?.[i] > 0); };
  return cables(ctx, L, s, segs, K.sets, isOn, (col) => !!f?.open?.[col], S.beat.fill, (i) => (L.tiles[i] === "portal" ? snapped.get(i) ?? 0 : 0));
}

// what a locker shows (locker.js): the battery that isn't there yet, and once you've taken that and gone back, a plain table
// for you to put one on (Mike), with the turn your younger self comes for it. In a replay it's all happened, so it's only a table
const runs = new WeakMap(); // the run each frame is from: as you undo, the turn that's going away is still on screen for a moment
function lockerLook(i, f, sim) {
  if (S.rewind) { sim = derived().live; f = sim.frames[sim.frames.length - 1]; } // it's a table the moment you've gone, so what you took never shows up in it again
  if (f && sim?.frames[f.t] === f) runs.set(f, sim); else sim = runs.get(f) ?? sim;
  const replay = S.mode !== "play" && S.mode !== "fail" && !S.editing && !!(S.replay || S.viewTurn != null);
  const past = S.mode === "play" && !S.editing ? derived().expected : null, took = [past, sim].map((q) => q?.opens.find((o) => o.i === i && (o.owed || o.by > o.k))).find(Boolean);
  // the words are only there while they mean something: not on one that melted because the battery was put back in time
  // (Pam), nor on a locker that's still open after it, because your younger self was held up on the way
  const paid = f && sim?.opens.some((o) => o.i === i && !o.owed && o.t <= f.t), when = took && !replay && !(f?.closed[i] ? paid : f?.t >= took.t) ? took.t : null;
  const table = replay || !!f && !sim?.frames[0]?.offer[i], over = table && !!f?.closed[i] && S.game.live * sidesOf(S.L) >= S.L.pins.length;
  // where a replay shows them finding nothing, the empty table stays
  const closed = !!f && !(replay && !paid) && f.closed[i], was = !!closed && !!sim?.frames[f.t - 1]?.closed[i];
  // a younger self comes for a battery nobody has put back yet, with a portal still to go: the portal it came out of the first
  // time opens on the table, so it doesn't come from nothing (Mike). Two turns ahead, so it's open before they cover it
  const debt = !replay && table && past?.opens.find((o) => o.i === i && o.owed), due = !!debt && f.t >= debt.t - 2 && !f.locker[i] && !paid && S.game.live * sidesOf(S.L) < S.L.pins.length;
  const shut = melting(i, closed, table, was, !closed && (!f || f.offer[i] || f.locker[i] || due));
  const gate = S.mode === "fail" ? glides.get("gate" + i)?.v ?? 0 : glide("gate" + i, due ? 1 : 0, 180);
  return { gate: soften(gate), offer: !f || f.offer[i] || (gate > 0 && !f.closed[i] && !f.locker[i]) ? 1 : 0, full: f?.locker[i] ? 1 : 0, when: gate > 0 && !f?.closed[i] ? null : when, table, over, shut, lifted: knock(i, f, sim, when) || !!f?.closed[i] && !shut };
}
// it starts to melt as whoever takes the battery steps on it, not while they're still on their way. Undoing a trip lands
// after that (was: a turn ago it had already shut), so there it's goo at once
const MELT_MS = 520, tables = new Map();
function melting(i, closed, table, was, full) {
  const id = "shut" + i, go = !S.anim || glides.get(id)?.v > 0 || (performance.now() - S.anim.t0) / S.anim.dur > (S.anim.mid ? S.anim.p * .7 : .5);
  if (was && (tables.get(i) !== table || !(glides.get(id)?.v > 0))) glides.set(id, { v: 1, at: performance.now() });
  if (full) glides.delete(id); // and undoing a pickup puts the battery straight back: it never lies on goo
  tables.set(i, table);
  return glide(id, closed && go ? 1 : 0, MELT_MS);
}
const soften = (k) => k * k * (3 - 2 * k);
// someone brings a battery to a locker that's melted: the battery dips to the floor and springs back, and "too late"
// jumps up over them in red, for as long as they stand there with it
const knocks = new Map(), KNOCK = 420;
const knocked = (i) => (knocks.has(i) ? (performance.now() - knocks.get(i).at - STEP_MS * .75) / KNOCK : -1);
const dip = (c) => { const p = c.refused ? knocked(c.pos) : -1; return p > 0 && p < 1 ? Math.sin(Math.PI * p) : 0; };
let raised = [];
function knock(i, f, sim, when) {
  // the turn it was refused, for as long as they've stood there since
  const since = (c) => { for (let t = f.t; t >= 0; t--) { const q = sim?.frames[t]?.copies[c.k]; if (!q?.here || q.pos !== i) break; if (q.refused) return t; } return -1; };
  const hit = f?.copies.find((c) => c.here && c.pos === i && c.batts > 0 && since(c) >= 0), is = hit && `${hit.k},${since(hit)}`;
  if (!hit) knocks.delete(i); else if (knocks.get(i)?.is !== is) knocks.set(i, { is, at: performance.now() });
  const k = when == null ? 0 : glide("late" + i, hit && knocked(i) > -.1 ? 1 : 0, 130);
  // it goes below them if someone's in the square above
  if (k > 0) raised.push({ i, k, dy: f.copies.some((c) => c.here && c.pos === i - S.L.w) ? .68 : -.66 });
  return k > 0;
}
function drawRaised(ctx, L, s) {
  for (const { i, k, dy } of raised) { const p = knocked(i), shake = p > 0 && p < 1 ? .07 * (1 - p) * Math.sin(p * Math.PI * 6) : 0; late(ctx, (i % L.w + shake) * s, (Math.floor(i / L.w) + dy * (.5 + .5 * soften(k))) * s, s, k); }
  raised = [];
}
// one tile's art; also used for the editor's tool icons
function drawTile(ctx, type, x, y, s, o = {}) {
  if (type === "floor") return;
  if (type === "start" && o.icon) drawCopy(ctx, { k: 0, local: 0, face: "down", keys: 0, batts: 0 }, x, y, s, { alpha: 1, fresh: true });
  else if (type === "portal" && o.shut && o.col >= 0 && o.shut.ms > 0) burntPortal(ctx, x, y, s, o.shut.ms, o.shut.seed, o.col);
  else if (type === "portal" && o.shut) closedPortal(ctx, x, y, s, o.shut.k, o.shut.seed, o.shut.who && looks({ ...o.shut.who, slot: "in" + o.shut.who.k }, x, y, s), 1 - (o.under ?? 0));
  else tile(ctx, type, x, y, s, o);
}
// the most charge any battery in the level starts with, which is what a full meter means
const battCap = (L) => Math.max(1, ...(L?.batts || []).filter((b) => b > 0 && b < FOREVER)) || POWER;

// what the screens on its chest and back say
// Old Man Jinnkins: once your younger self is the one who got out, the older you was never young. So from the replay's first jump back on
// whoever only goes round has no age: their clock says ?? and their visor is tinted black (Mike). The ones on the way to the exit have lived
// what's on that way
const trueWay = () => { if (!(S.L?.torch || S.L?.wants) || S.mode !== "solved" || !(S.replay?.laps > 0)) return null; return (S.settle.way ??= shapeOf(S.L, S.settle.sim)); };
const jinn = (c) => !!trueWay()?.loops.some((l) => l.includes(c.k)), JINN_AGE = 96;
const chest = (c) => (jinn(c) ? "??" : CHEST === "turn" ? shownTurn(shownSim()) : lifeOffset(c.k) + (c.local ?? 0));
// a value that moves to where it should be instead of jumping there; one not drawn lately starts there
const glides = new Map();
function glide(id, want, ms = 110) {
  const now = performance.now(), g = glides.get(id);
  if (!g || now - g.at > 400) { glides.set(id, { v: want, at: now }); return want; }
  const d = (now - g.at) / ms; g.at = now; return (g.v = want > g.v ? Math.min(want, g.v + d) : Math.max(want, g.v - d));
}
// batteries and keys don't move that way: one is in a hand, in a socket, in a locker or on the floor, always whole and
// bright, and it goes from one to the other in a single frame, never fading or shrinking (Mike)
// at a jump, nobody is falling asleep or waking up
const dropHeld = () => { for (const id of glides.keys()) if (/^doze(in)?\d/.test(id)) glides.delete(id); };
// what a robot looks like; `age`, the turns it has lived, sets its color and can be part way between two
const ageOf = (c) => lifeOffset(c.k) + (c.local ?? 0);
const faceTo = (from, to, w) => (to === from + 1 ? "right" : to === from - 1 ? "left" : to < from ? "up" : "down");
// in a paradox, whoever goes the wrong way turns red as they do
const wrong = (k) => { const b = S.mode === "paradox" && S.viewTurn != null ? theBreak() : null; return k === "ghost" ? 0 : glide("wrong" + k, b && k === b.copy && S.viewTurn >= b.turn ? 1 : 0, 250); };
const hueNow = (c, age) => hueOf(age) + (((355 - hueOf(age) + 540) % 360) - 180) * wrong(c.k);
const looks = (c, px, py, s, age = ageOf(c)) => {
  // `slot`: the one frozen in a portal is also out walking, so the two can't share a number
  const own = c.trip, id = c.slot ?? c.k;
  // how close it is to the nearest portal: whatever it's holding comes in front of it on the way there
  const near = Math.min(9, ...S.L.pins.concat(S.L.pouts).map((i) => Math.hypot(px / s - i % S.L.w, py / s - Math.floor(i / S.L.w)))), q = Math.max(0, Math.min(1, (.95 - near) / .5));
  return { who: own ? "trip" : id, doze: own ? 0 : glide("doze" + id, c.act === "wait" && !c.slot ? 1 : 0, 120), nod: c.act === "wait" && S.anim ? Math.sin(Math.PI * Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur)) : 0, tuck: q * q * (3 - 2 * q), show: chest(c), age: jinn(c) ? JINN_AGE : age, tint: jinn(c), hue: hueNow(c, age), face: c.face, keys: c.keys || 0, batts: c.batts || 0, max: Math.max(battCap(S.L), c.batts || 0) };
};
function drawCopy(ctx, c, px, py, s, o) {
  robot(ctx, px, py, s, { ...(o.fresh ? { show: 0, hue: hueOf(0), face: "down" } : looks(c, px, py, s, o.age)), live: o.live, small: o.small, alpha: o.alpha, ...(o.tuck != null && { tuck: o.tuck }), ...(dip(c) && { tuck: dip(c) }) });
}

// where the paradox on screen breaks
const theBreak = () => S.settle?.break;
// where the one who goes wrong had to be, on its way there with the same steps as everyone else: { x, y, k, was },
// k from 0 to 1 through the step. When someone else is already in the portal it only gets halfway in, so you see
// who is in the way
function ghostAt(L, turn) {
  const b = S.mode === "paradox" && !justBroke() ? theBreak() : null;
  if (!b || turn < b.turn || b.locker != null) return null;
  const at = (t) => b.ref.frames[Math.max(0, Math.min(t, b.ref.frames.length - 1))]?.copies[b.copy], was = at(turn), from = at(turn - 1);
  if (!was || was.pos < 0) return null;
  const k = S.anim?.before ? Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur) : 1, p = from?.pos >= 0 ? from.pos : was.pos;
  const ref = S.anim?.before ? b.ref.frames[turn]?.mid : null, on = ref?.pushes.find((r) => r.k === b.copy && r.ok);
  if (on) { const at = travel({ from: p, mid: ref.copies[b.copy].pos, to: was.pos, p: S.anim.p, path: [p, ref.copies[b.copy].pos].map((i) => [i % L.w, Math.floor(i / L.w)]) }, k); return { x: at.x, y: at.y, k, was }; }
  const x = p % L.w, y = Math.floor(p / L.w);
  return { x: x + (was.pos % L.w - x) * k, y: y + (Math.floor(was.pos / L.w) - y) * k, k, was };
}
// The room turns red (style.css): faintly until the timeline breaks, strongly after. The one who goes wrong gets a
// ring where it happens and again at the end, and a dashed ghost shows where it should have been
function drawBreak(ctx, L, s, f, turn) {
  const b = theBreak(), g = ghostAt(L, turn), c = f.copies[b.copy];
  ctx.save();
  // someone who fell, or was crushed on the way in, lies right where it had to be, so there's no ghost over
  // them. Nor over someone standing on the goo of the portal they needed: they got there, only too late
  if (g && !(b.blocker != null && c?.here && c.pos === g.was.pos) && !(c?.dead && Math.hypot(g.x - c.pos % L.w, g.y - Math.floor(c.pos / L.w)) < .8)) {
    const age = ageOf({ k: b.copy, local: g.was.local });
    ghost(ctx, g.x * s, g.y * s, s, { ...looks({ ...g.was, k: "ghost", local: 0 }, g.x * s, g.y * s, s, age), show: age, alpha: 1 });
  }
  if ((turn === b.turn || turn === b.end) && c && c.pos >= 0) {
    // round the robot, wherever it is in its step
    const at = b.locker != null ? { x: b.locker % L.w, y: Math.floor(b.locker / L.w) } : S.drawn.find((d) => d.k === b.copy) ?? { x: c.pos % L.w, y: Math.floor(c.pos / L.w) };
    const x = (at.x + .5) * s, y = (at.y + .5) * s, a = g?.k ?? 1;
    ctx.strokeStyle = C.danger; ctx.lineWidth = s * .09; ctx.globalAlpha = a;
    ctx.beginPath(); ctx.arc(x, y, s * .56, 0, 7); ctx.stroke();
    ctx.globalAlpha = a; ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(x + s * .42, y - s * .42, s * .2, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = `800 ${Math.round(s * .3)}px Inter, system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("!", x + s * .42, y - s * .41);
  }
  ctx.restore();
}
// How far each used portal has melted, as { k, who, seed }, or null while it's open. It melts once whoever went in has slid all
// the way in, and only when time goes on after that: when the view jumps straight back to t=0 with them (your own trip, or
// one on a replay's last turn) it's the same open portal they come back out of, so they stay in sight until the jump (Mike)
const jumpsWith = (k, sim) => (sim === S.settle?.sim ? sim.copies[k].gone >= (S.mode === "paradox" ? theBreak().end : S.mode === "solved" ? loopEnd(sim) : Infinity) : isYou(k) || S.rewind && life(k) === S.game.live - 1);
const PORTAL_MELT_MS = 520; let shuts = { L: null, at: {} };
function portalShut(i, f, sim) {
  if (shuts.L !== S.L) shuts = { L: S.L, at: {} };
  const p = S.L.pairOf[i], now = performance.now(), sliding = !!S.anim?.moves.some((m) => m.into && m.to === i) && now - S.anim.t0 < S.anim.dur, at = shuts.at;
  if (!f?.sealed?.[p] || sliding) { at[i] = sliding ? "sliding" : null; return null; }
  const who = f.copies.find((c) => c.gone && c.via === p); if (jumpsWith(who.k, sim)) return { k: 0, ms: 0, who, seed: i };
  if (at[i] === "sliding") at[i] = now; // seen going in just now; otherwise it melted a while ago
  const k = at[i] == null ? 1 : Math.min(1, (now - at[i]) / PORTAL_MELT_MS);
  if (at[i] == null || now > at[i]) if (S.L.color[i] >= 0) snapped.set(i, at[i] == null ? Infinity : now - at[i]);
  return { k, ms: at[i] == null ? Infinity : Math.max(1, now - at[i]), seed: i };
}
// a point `e` of the way along a line of squares, and the squares still ahead of it
function along(path, e) {
  let left = path.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0), 0) * Math.min(1, e);
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], d = Math.hypot(bx - ax, by - ay);
    if (left < d) return [ax + (bx - ax) * left / d, ay + (by - ay) * left / d, path.slice(i)];
    left -= d;
  }
  return [...path.at(-1), []];
}
const REPLAY_TURN = 300;
// The replay's last turn. It's played out like any other, whoever goes in or out on it, and then it cuts to t=0 (Mike)
const loopEnd = (sim) => sim.frames.length - 1;
// the replay picks up from the turn on screen (Mike), then goes round from t=0
function startReplay() {
  // from the skipped frame (someone just went into a portal) the next moment is t=0
  const sim = shownSim(), turn = shownTurn(sim), from = turn > loopEnd(sim) ? 0 : turn;
  if (from) S.viewTurn = from;
  S.replay = { t0: performance.now() - from * REPLAY_TURN, laps: 0 };
  updateHint();
}

// how far up each door is, sliding toward open or shut (the same in play and in the replay). A move is timed
// how far open the aperture on each powered portal is. Opening takes its time, so you can follow the blades (Mike), whatever
// the turns do meanwhile. Someone on their way through it makes it hurry. Shutting is like a door: over within the turn that
// did it, so you see what it did to whoever was going in (Mike)
const IRIS_MS = 850; let irises = { L: null, v: [] };
function irisAt(i, open, hurry) {
  if (irises.L !== S.L) irises = { L: S.L, v: [] };
  const now = performance.now(), b = S.beat, want = open ? 1 : 0, d = (irises.v[i] ??= { q: want, at: now, want });
  if (d.want !== want) { d.want = want; d.q0 = d.q; d.t0 = Math.max(now, b.on); d.len = Math.max(60, (now < b.end ? b.end : now + 160) - d.t0); }
  // it waits until the light has come down the cable
  const wait = want && d.q === 0 && now < b.on + b.fill && !hurry, step = wait ? 0 : Math.min(60, now - d.at) / (hurry ? IRIS_MS / 3 : IRIS_MS); d.at = now;
  if (d.q <= want) d.q = Math.min(want, d.q + step); else d.q = d.q0 + (want - d.q0) * Math.max(0, Math.min(1, (now - d.t0) / d.len)) ** 2;
  return d.q * d.q * (3 - 2 * d.q);
}

// when it starts and always ends within the turn it started in, whatever the next turn does
let lifts = { L: null, v: [] };
function doorLift(i, open) {
  const now = performance.now(), b = S.beat, want = open ? 1 : 0;
  if (lifts.L !== S.L) lifts = { L: S.L, v: [] };
  const d = lifts.v[i] ??= { k: want, want, k0: want, t0: 0, len: 1 };
  if (d.want !== want) {
    d.want = want; d.k0 = d.k; d.t0 = Math.max(now, b.on + (want ? b.fill : 0));
    d.len = want ? b.open : Math.max(60, (now < b.end ? b.end : now + 160) - d.t0);
  }
  const k = Math.max(0, Math.min(1, (now - d.t0) / d.len));
  return (d.k = d.k0 + (want - d.k0) * k);
}
function render() {
  requestAnimationFrame(render);
  if (!S.L) return;
  rewind();
  // a replay of the solved timeline plays the turns one by one
  // the replay always goes round forever (Mike): after the last turn it jumps back to turn 0
  if (S.replay && S.freeze?.kind === "loop") S.replay.t0 = performance.now(); // the first time round it stops at t=0, to say who's there (Mike)
  if (S.replay && S.settle) {
    const sim = shownSim(), brk = S.mode === "paradox" ? theBreak() : null, end = brk ? brk.end : loopEnd(sim);
    // a paradox holds still for a moment where it breaks, then longer once the ghost is where it had to be
    // and if the last thing that happens is someone leaving, the elevator gets to shut on them
    const holds = !brk ? (sim.copies.some((c) => c.goal === end) ? [[end, SHUT_MS + 300]] : []) : brk.turn === end ? [[end, 2000]] : [[brk.turn, 1000], [end, 1500]];
    let ms = performance.now() - S.replay.t0, t = 0;
    for (; t <= end; t++) { ms -= REPLAY_TURN + holds.reduce((n, [at, hold]) => n + (at === t ? hold : 0), 0); if (ms < 0) break; }
    const before = shownFrame();
    if (t > end) { S.replay.t0 = performance.now(); S.replay.laps++; if (S.watch) { S.watch.laps++; if (S.watch.laps === 1 && S.mode === "solved" && !S.quiet && !TAUGHT.loop) S.freeze = { kind: "loop", from: performance.now() + 350 }; } t = 0; }
    if (S.viewTurn !== t) {
      S.viewTurn = t;
      const now = shownSim();
      if (t === 0) atZero(now.frames[0]);
      if (brk && t === 0) cutTo(before), cameOut(now.frames[0]); // it doesn't carry on into itself, so it cuts back to the start
      else showStep(before, now.frames[t], now);
      updateHint();
    }
  }
  // the level is over: no moving, so the move buttons go away (undo is on the card and Z)
  document.body.classList.toggle("ended", S.mode === "solved");
  document.body.classList.toggle("has-next", (S.mode === "solved" && !mustWatch() || pastIt()) && !S.editing);
  // nothing to take back, or to bring back: the button stays where it is, dimmed
  const able = (a, on) => { const b = document.querySelector(`#bar [data-act=${a}]`); if (b.disabled === on) b.disabled = !on; };
  able("undo", S.hist.length > 0 || S.mode === "paradox" || S.mode === "fail"); able("redo", S.redo.length > 0);
  document.body.classList.toggle("halted", S.mode === "paradox" || S.mode === "fail");
  sizeBoard();
  const L = S.L, s = geo.s, ctx = bctx;
  const sim = shownSim(), turn = shownTurn(sim), f = sim.frames[turn];
  ctx.clearRect(0, 0, L.w * s, L.h * s);
  drawWorld(L, s);
  if (S.scene) { showSplit(L, s); sign(null, { robots: [] }); return drawScene(L, s, ctx); }
  // the editor's grid: every square you can paint, inside the walls and out
  if (S.editing) {
    ctx.strokeStyle = C.text; ctx.globalAlpha = .16; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 1; x < L.w; x++) { ctx.moveTo(x * s, 0); ctx.lineTo(x * s, L.h * s); }
    for (let y = 1; y < L.h; y++) { ctx.moveTo(0, y * s); ctx.lineTo(L.w * s, y * s); }
    ctx.stroke(); ctx.globalAlpha = .4; ctx.strokeRect(.5, .5, L.w * s - 1, L.h * s - 1); ctx.globalAlpha = 1;
  }
  // until the step lands, plates, sockets and hands are as they were
  const g = S.anim?.before && performance.now() < S.beat.on ? (S.anim.mid && performance.now() >= S.anim.midOn ? S.anim.mid : S.anim.before) : f;
  // how far along the step is
  const k = S.anim ? Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur) : 1;
  const ease = S.anim?.rolling ? k : 1 - (1 - k) * (1 - k);
  // whoever the push alone took into a portal, the exit or a pit is there once it's over; the rest of the turn goes on without them
  if (S.anim) S.anim.moves = S.anim.moves.flatMap((m) => (!m.arrive || k < m.p ? [m] : m.c.done ? [{ c: m.c, from: m.to, to: m.to, leaving: true }] : []));
  // a portal's "t=0" makes way for whoever is over it, and for the ghost of a paradox (S.drawn: where everyone was a moment ago)
  const gh = ghostAt(L, turn), over = [...(S.drawn ?? []), ...(gh ? [gh] : [])], covered = (i) => over.some((q) => Math.hypot(q.x - i % L.w, q.y - Math.floor(i / L.w)) < .75);
  // the aperture opens for whoever is on their way through it
  const passing = (i) => !!S.anim?.moves.some((m) => ((m.into || m.trip) && m.to === i) || (m.out && m.from === i));
  const caught = (i) => !!f?.copies.some((c) => c.dead && c.pos === i); // crushed in it
  // a belt that's running creeps along, and lurches with every push
  const spin = (S.spin ??= { at: 0, r: [0, 0, 0, 0] }), dt = Math.min(50, performance.now() - spin.at); spin.at = performance.now(); spin.r[3] += dt / 1000 * .5;
  const runs = [0, 1, 2].map((col) => { const v = glide("belts" + col, f?.open?.[col] ? 1 : 0, 150); spin.r[col] += dt / 1000 * .5 * v; return v; });
  const lurch = S.lurch, lq = lurch ? Math.max(0, Math.min(1, (performance.now() - lurch.t0) / lurch.len)) : 1, jerk = lurch ? lurch.way * (1 - (1 - lq) ** 2) : 0;
  const rollOf = (col) => (col >= 0 ? spin.r[col] + (lurch?.open?.[col] ? jerk : 0) : spin.r[3] + jerk);
  // a socket is full or empty, nothing between; a lock lights up
  const swapTile = (i, t, x, y, o) => {
    o.stood = glide("stood" + i, onTile.has(i) ? 1 : 0, 170);
    if (t === "lock") {
      // whoever brings the key covers it, so it turns as they roll off
      const id = "turn" + i; if (!o.inside) glides.delete(id);
      o.lit = glide("lit" + i, o.inside || o.on ? 1 : 0, 260); o.turn = o.inside ? glide(id, onTile.has(i) && !(glides.get(id)?.v > 0) ? 0 : 1, 380) : 0;
      return drawTile(ctx, t, x, y, s, o);
    }
    if (!(o.power > 0)) glides.delete("level" + i); else o.level = glide("level" + i, o.power, 140);
    drawTile(ctx, t, x, y, s, o);
  };
  const onTile = new Set(g ? g.copies.filter((c) => c.here).map((c) => c.pos) : []);
  const crateOn = new Set(g ? g.crates : L.crates || []);
  snapped.clear();
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const i = y * L.w + x, t = L.tiles[i], up = t === "portal" ? appeared() : 1;
    if (up < 1) { if (up) { ctx.save(); ctx.translate((x + .5) * s, (y + .5) * s); ctx.scale(up, up); drawTile(ctx, t, -s / 2, -s / 2, s, { col: L.color?.[i], tlabel: "t=0" }); ctx.restore(); } continue; }
    if (t !== "wall") (t === "lock" || t === "socket" ? (o) => swapTile(i, t, x * s, y * s, o) : (o) => drawTile(ctx, t, x * s, y * s, s, o))({ ...(t === "portal" && { under: glide("under" + i, crateOn.has(i) ? 1 : 0, 130) }), ...(t === "crumble" && { load: glide("load" + i, onTile.has(i) || crateOn.has(i) ? 1 : 0, 130), gone: g?.broken?.[i] ? glide("gone" + i, 1, 340) : (glides.delete("gone" + i), glide("gone" + i, 0)) }), lift: t === "door" ? doorLift(i, f?.open?.[Math.max(0, L.color[i])]) : t === "portal" && L.color[i] >= 0 ? irisAt(i, (f?.open?.[L.color[i]] && !caught(i)) || passing(i), passing(i)) : 0, on: t === "plate" ? onTile.has(i) || crateOn.has(i) : t === "lock" ? g?.latched[i] : false, n: L.lockN[i], col: L.color?.[i], open: f?.open?.[Math.max(0, L.color?.[i] ?? 0)], dir: L.belt?.[i], run: runs[Math.max(0, L.color?.[i] ?? 0)], roll: t === "belt" ? rollOf(L.color?.[i] ?? -1) : undefined,
      left: t === "gate" ? L.gateT[i] - turn : 0,
      tlabel: t === "gate" ? `t=${L.gateT[i]}` : t === "portal" && !covered(i) && !caught(i) ? `t=${L.portalT?.[L.pairOf[i]] ?? 0}` : "", shut: t === "portal" && !caught(i) ? portalShut(i, f, sim) : null, power: g?.power?.[i] ?? (t === "cell" ? L.gateT[i] : 0), max: t === "cell" ? L.gateT[i] : Math.max(battCap(L), g?.power?.[i] ?? 0), inside: t === "lock" ? (g ? g.keys[i] : L.keys[i]) : 0, ...(t === "locker" && { ...lockerLook(i, g, sim) }) });
    if (L.starts.includes(i) && t === "floor") drawTile(ctx, "start", x * s, y * s, s);
  }
  const ahead = S.mode === "play" && !S.editing;
  const tlArgs = S.mode === "fail" && !S.editing ? [crushedRows(sim), turn, null] : ahead ? [derived().rows, turn, derived().live.frames.length - 1] : [sim, turn, null];
  if (!f) return drawTimeline(...tlArgs);
  const d = (S.mode === "play" || S.mode === "fail") && S.viewTurn == null && !S.editing ? derived() : null;
  // where your past selves went the first time, up to their portals, whatever you do to them now (Mike): from where
  // each robot is this moment, over the cables and under the robots
  const lines = [], middle = (x, y) => [x + .5, y + STAND.mid];
  const whereNow = (c) => { const p = S.anim && poses.get(c.k); return p?.L === L ? middle(p.x, p.y) : middle(c.pos % L.w, Math.floor(c.pos / L.w)); };
  if (d) {
    const set = L.tiles.map((t, i) => [i % L.w, Math.floor(i / L.w), t]).filter((q) => ["lock", "socket", "plate", "locker", ...(sides() > 1 ? ["portal"] : [])].includes(q[2])); // (with two rooms you can walk over a portal alone);
    for (const c of f.copies) {
      const F = d.expected?.frames, was = F?.[Math.min(turn, F.length - 1)]?.copies[c.k];
      if (life(c.k) >= S.game.live || !was?.here) continue;
      const bad = knockedAt(c.k, turn), off = (t) => (t >= bad ? 1 : 0), pts = [], p = c.here && c.pos === was.pos && S.anim && poses.get(c.k);
      if (p?.L === L) for (const [a, b] of [[p.x, p.y], ...p.rest]) pts.push([...middle(a, b), p.age, off(turn)]);
      for (let t = turn; t < F.length; t++) {
        const fc = F[t].copies[c.k];
        if (!fc || !(fc.here || fc.gone || fc.done)) break;
        const via = t > turn && F[t].mid?.pushes.some((r) => r.k === c.k && r.ok) ? F[t].mid.copies[c.k].pos : -1; // first where a belt puts it
        if (via >= 0 && via !== fc.pos && pts.length) pts.push([...middle(via % L.w, Math.floor(via / L.w)), ageOf({ ...fc, k: c.k }), off(t)]);
        let [X, Y] = middle(fc.pos % L.w, Math.floor(fc.pos / L.w)); const q = pts[pts.length - 1];
        if (!fc.here && q) { X = q[0] + (X - q[0]) * .45; Y = q[1] + (Y - q[1]) * .45; } // up to the edge of the portal
        if (!q || q[0] !== X || q[1] !== Y) pts.push([X, Y, ageOf({ ...fc, k: c.k }), off(t)]);
        if (!fc.here) break;
      }
      // it runs under what's set in the floor, except where its own robot is standing
      if (pts.length > 1) lines.push(() => future(ctx, s, pts, set.filter((q) => q[1] * L.w + q[0] !== c.pos), (age) => colorAt(0, age), f.copies.filter((q) => q !== c && q.here).map(whereNow), K.future.off));
    }
  }
  wallClock(ctx, L, s, turn); // it cuts straight to the turn, back to t=0 too (Mike)
  // wires go on top of the tiles (and over walls) so they're always visible, under the copies
  const plugs = drawWires(ctx, L, s, g);
  for (const [i, ms] of snapped) burntSparks(ctx, i % L.w * s, Math.floor(i / L.w) * s, s, ms, i);
  for (const line of lines) line();
  showPointed(ctx, L, s);
  // loose keys and batteries lie on top of the cables
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const i = y * L.w + x, t = L.tiles[i];
    const bt = g ? g.batts?.[i] : L.batts?.[i];
    if (t !== "wall" && bt > 0) drawTile(ctx, "battery", x * s, y * s, s, { power: bt });
    const k = t === "lock" ? 0 : g ? g.keys[i] : L.keys[i];
    if (t !== "wall" && k > 0) drawTile(ctx, "key", x * s, y * s, s);
    if (k > 0) {
      if (k > 1) { ctx.fillStyle = C.key; ctx.font = `700 ${Math.round(s * .22)}px "JetBrains Mono"`; ctx.textAlign = "right"; ctx.fillText(k, x * s + s * .92, y * s + s * .3); }
    }
  }
  // copies, tweened from the last frame shown
  if (k >= 1) S.anim = null;
  // crates, sliding with the same step as the copies
  // everything that stands up is drawn from the back of the room to the front: a door's box over whoever is
  // still behind it, a crate over whoever is behind the crate, a robot over whoever is behind the robot
  const stands = [];
  // whoever and whatever fell lies at the bottom of the pit, under everything else. They go down once they're over it
  const sink = (id, i, down, draw, how = sinking) => { const k = glide(id, down ? 1 : 0, 320); if (down) how(ctx, (i % L.w) * s, Math.floor(i / L.w) * s, s, k, () => draw(k)); };
  const sliding = (ci) => { const m = S.anim?.crates?.[ci]; return !!m && m.from !== m.to && !(m.arrive && k >= m.p); };
  const lying = (ci) => (c, x, y, z, k, draw) => sunkCrate(c, x, y, z, k, ci, draw);
  (f.crates || []).forEach((p, ci) => sink("sunk" + ci, crateAt(f, ci), p < 0 && !sliding(ci), () => drawTile(ctx, "crate", 0, 0, s), lying(ci)));
  for (const c of f.copies) sink("fell" + c.k, c.pos, c.fell && !S.anim?.moves.some((m) => m.leaving && m.c.k === c.k), (k) => robot(ctx, 0, 0, s, { hue: hueNow(c, ageOf(c)), age: ageOf(c), show: chest(c), face: c.face, batts: c.batts, keys: c.keys, max: Math.max(battCap(L), c.batts || 0), out: k >= 1 }));
  // whoever turned 100 lies about in pieces from the moment their last step lands
  const booms = f.copies.filter((c) => c.boom && !S.anim?.moves.some((m) => m.leaving && m.c.k === c.k)).map((c) => {
    const x = c.pos % L.w, y = Math.floor(c.pos / L.w), fl = S.flashes.find((q) => q.boom === c.k);
    return { x, y, ms: fl ? Math.max(0, performance.now() - fl.at) : Infinity, hue: hueNow(c, ageOf(c)), seed: c.pos, free: (dx, dy) => { const i = (y + dy) * L.w + x + dx; return x + dx >= 0 && x + dx < L.w && L.tiles[i] === "floor" && !L.batts[i] && !L.keys[i] && !L.goals.includes(i) && !f.crates?.includes(i); }, battery: c.batts > 0 && ((q) => battery(q, 0, 0, .36, c.batts, Math.max(battCap(L), c.batts))) };
  });
  const blast = (draw) => { for (const b of booms) { ctx.save(); ctx.translate(b.x * s, b.y * s); ctx.scale(s, s); draw(ctx, b); ctx.restore(); } };
  blast(boomFloor);
  (f.crates || []).forEach((p, ci) => {
    const pos = crateAt(f, ci); if (p < 0 && !sliding(ci)) return;
    const from = S.anim?.crates?.[ci]?.from ?? pos, to = S.anim?.crates?.[ci]?.to ?? pos;
    if (S.anim?.crates?.[ci]?.swap && from !== to) {
      const pit = S.anim.crates[ci].pit ?? [];
      for (const [i, a, down] of [[from, 1 - ease, pit[0]], [to, ease, pit[1]]]) {
        const x = (i % L.w) * s, y = Math.floor(i / L.w) * s, one = () => { ctx.save(); ctx.globalAlpha = a; if (down) sunkCrate(ctx, x, y, s, 1, ci, () => drawTile(ctx, "crate", 0, 0, s)); else drawTile(ctx, "crate", x, y, s); ctx.restore(); };
        if (down) { if (f.broken?.[i]) one(); } else stands.push([Math.floor(i / L.w) + .95, one]);
      }
      return;
    }
    const { x, y, rest } = S.anim?.crates?.[ci] ? travel(S.anim.crates[ci], k) : { x: pos % L.w, y: Math.floor(pos / L.w), rest: [] }; poses.set("crate" + ci, { L, x, y, rest });
    stands.push([y + .95, () => drawCrate(ctx, ci, x * s, y * s, s)]);
  });
  L.tiles.forEach((t, i) => {
    if (t !== "door" || !f.open?.[Math.max(0, L.color[i])]) return;
    const x = i % L.w, y = Math.floor(i / L.w); stands.push([y + .15, () => {
      drawTile(ctx, "doortop", x * s, y * s, s, { col: L.color[i], open: true, lift: lifts.v[i]?.k });
      for (const p of plugs) if (p.tile === i && p.q[1] < y + .2) { ctx.save(); ctx.scale(s, s); plug(ctx, p.q, p.S, p.on); ctx.restore(); }
    }]);
  });
  stands.sort((a, b) => a[0] - b[0]);
  const upTo = (y) => { while (stands.length && stands[0][0] <= y) stands.shift()[1](); };
  S.drawn = []; // what was drawn this frame (where each copy is), so a test can compare live play and replay
  // mid-step, draw the step's moves; at rest, draw the frame. The same for live play and the replay
  const shown = S.anim ? S.anim.moves : f.copies.filter((c) => c.here || c.done).map((c) => ({ c, from: c.pos, to: c.pos, leaving: c.done }));
  // the exit's doors shut once whoever is leaving has stopped in the middle, and open again when time goes back or
  // someone else comes; then whoever was in there has already gone up
  const intoExit = (m) => m.leaving && m.c.done && m.from !== m.to, coming = !!S.anim?.moves.some(intoExit);
  const shut = exitDoors(L, !coming && f.copies.some((c) => c.done)), lastOut = new Set(L.goals.map((i) => f.copies.filter((c) => c.done && c.pos === i).reduce((a, c) => (a && sim.copies[a.k].goal > sim.copies[c.k].goal ? a : c), null)?.k));
  // over whoever is in there, but behind someone rolling in while they open
  const exitDoorsOver = () => L.tiles.forEach((t, i) => { if (t === "goal") exitFront(ctx, (i % L.w) * s, Math.floor(i / L.w) * s, s, shut); });
  if (coming) exitDoorsOver();
  const rowOf = (m) => (m.trip ? Math.floor(m.from / L.w) + (Math.floor(m.to / L.w) - Math.floor(m.from / L.w)) * ease : travel(m, k).y);
  for (const m of [...shown].sort((a, b) => rowOf(a) - rowOf(b))) {
    if (m.leaving && m.c.done && m.from === m.to && (shut >= 1 || coming || !lastOut.has(m.c.k))) continue; // gone, behind the doors
    const was = g !== f && !m.fadeIn ? g.copies[m.c.k] : null, c = was?.here ? { ...m.c, batts: was.batts, keys: was.keys } : m.c, fx = m.from % L.w, fy = Math.floor(m.from / L.w), tx = m.to % L.w, ty = Math.floor(m.to / L.w);
    const age1 = ageOf(m.c), age0 = m.age0 ?? age1, age = age0 + (age1 - age0) * (m.trip ? k : ease);
    let { x, y, rest, q } = travel(m, k); const e = S.anim?.rolling ? q : 1 - (1 - q) * (1 - q);
    const live = ((!m.leaving || m.c.boom) && isYou(c.k) || S.rewind?.turn === S.rewind?.T && !!S.rewind && life(c.k) === S.game.live - 1) && S.mode !== "paradox" && S.mode !== "solved";
    // through a portal and back: the first half is who went in, the second who came out, standing on it
    if (m.trip) {
      const going = k < .5; if (going) [x, y, rest] = along(m.path ?? [[fx, fy], [tx, ty]], k * 2); else { x = tx; y = ty; rest = []; }
      poses.set(c.k, { L, x, y, rest, age });
      S.drawn.push({ k: c.k, x, y, age: lifeOffset(c.k) + c.local, leaving: false }); upTo(y + STAND.at);
      if (going) robot(ctx, x * s, y * s, s, { ...looks({ ...m.trip, trip: true, face: faceTo(m.from, m.to, L.w) }, x * s, y * s, s, age), live }); else drawCopy(ctx, c, x * s, y * s, s, { live, age });
      continue;
    }
    S.drawn.push({ k: c.k, x, y, age: lifeOffset(c.k) + c.local, leaving: !!m.leaving });
    if (!m.leaving || c.done) poses.set(c.k, { L, x, y, rest, age });
    upTo(y + STAND.at);
    if (m.into && !jumpsWith(c.k, sim)) intoPortal(ctx, tx * s, ty * s, s, x - tx, y - ty, q, { ...looks(c, x * s, y * s, s, age), live });
    else if (m.into || m.out) robot(ctx, x * s, y * s, s, { ...looks(c, x * s, y * s, s, age), live }); // over the whole portal, its rim too (Mike)
    else drawCopy(ctx, c, x * s, y * s, s, { live, age, ...(m.leaving && c.done && { tuck: intoExit(m) ? Math.max(0, e * 2 - 1) : 1 }) }); // what it holds is pulled in, so the doors can shut on all of it
    if (m.leaving) continue;
  }
  upTo(Infinity);
  if (!coming) exitDoorsOver();
  // whoever a door or a portal crushed stays there, in front of it, flattened, so you can see what happened
  for (const c of f.copies) if (c.dead && !c.fell && !c.boom && !S.anim?.moves.some((m) => m.leaving && m.c.k === c.k)) {
    robot(ctx, (c.pos % L.w) * s, Math.floor(c.pos / L.w) * s, s, { hue: hueOf(ageOf(c)), age: ageOf(c), show: chest(c), crushed: true });
  }
  // copies still waiting inside the portal for the exit to clear
  for (const exit of L.pouts) {
    const waiting = f.copies.filter((c) => c.waiting && c.exit === exit).length;
    if (!waiting) continue;
    const x = exit % L.w, y = Math.floor(exit / L.w);
    ctx.fillStyle = C.portal; ctx.font = `700 ${Math.round(s * .22)}px "JetBrains Mono"`; ctx.textAlign = "left";
    ctx.fillText(`+${waiting}`, x * s + s * .06, y * s + s * .26);
  }
  if (sides() > 1) {
    const free = (i) => !f.sealed?.[L.pairOf[i]], there = (kind) => [0, 1].map((n) => glide(kind + "light" + n, g.copies.some((c) => c.k % 2 === n && L.tiles[c.pos] === kind && (kind === "goal" ? c.here || c.done : c.here && free(c.pos))) ? 1 : 0));
    const goalOn = there("goal"), portalOn = there("portal");
    L.tiles.forEach((t, i) => { if (t === "goal" || (t === "portal" && free(i))) pairLights(ctx, (i % L.w) * s, Math.floor(i / L.w) * s, s, t, t === "goal" ? goalOn : portalOn); });
  }
  // a red ring round someone who was just crushed
  blast(boomAir);
  S.flashes = S.flashes.filter((fl) => performance.now() - fl.at < (fl.boom != null ? BOOM_MS : 900));
  for (const fl of S.flashes) if (fl.boom == null) {
    const t = (performance.now() - fl.at) / 900; if (t < 0) continue; // not yet: it lands when its step's slide does
    const x = (fl.pos % L.w + .5) * s, y = (Math.floor(fl.pos / L.w) + .5) * s; ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = C.danger; ctx.lineWidth = s * .08; ctx.beginPath(); ctx.arc(x, y, s * (.3 + t * .9), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
  }
  document.body.classList.toggle("paradox", S.mode === "paradox");
  document.body.classList.toggle("broken", S.mode === "paradox" && !justBroke() && turn >= theBreak().turn);
  drawRaised(ctx, L, s);
  if (S.mode === "paradox" && !justBroke()) drawBreak(ctx, L, s, f, turn);
  // the editor: a see-through ghost of the tool under the pointer (erasing shows a dashed outline)
  if (S.editing && S.hover >= 0 && S.hover < L.w * L.h) {
    const x = (S.hover % L.w) * s, y = Math.floor(S.hover / L.w) * s, id = S.dragTool || (S.tool === "move" ? "" : S.tool), idle = !id && (S.sel || S.marq);
    ctx.save(); ctx.globalAlpha = .5;
    if (id === "floor") { ctx.strokeStyle = C.muted; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); rr(ctx, x + 3, y + 3, s - 6, s - 6, s * .16); ctx.stroke(); }
    else if (idle) { /* the selection box says enough */ }
    else if (!id) { ctx.strokeStyle = C.text; ctx.lineWidth = 2; rr(ctx, x + 3, y + 3, s - 6, s - 6, s * .16); ctx.stroke(); }
    else if (id === "key" || id === "crate") drawTile(ctx, id, x, y, s);
    else if (id === "battery") drawTile(ctx, id, x, y, s, { power: POWER });
    else if (id === "start") drawCopy(ctx, { k: 0, local: 0, face: "down", keys: 0, batts: 0 }, x, y, s, { alpha: 1, fresh: true });
    else {
      const base = baseOf(id), col = colOf(id);
      if (base !== "wall" && base !== "cell") { ctx.fillStyle = K.room.floor; ctx.fillRect(x, y, s, s); }
      drawTile(ctx, base, x, y, s, { n: 1, open: base === "portal", col, power: 6, max: 6, dir: "right", tlabel: base === "portal" ? "t=0" : "" });
    }
    ctx.restore();
  }
  const box = S.editing && (S.marq || S.sel);
  if (box) {
    ctx.save(); ctx.lineWidth = 2;
    rr(ctx, box.x * s + 1, box.y * s + 1, box.w * s - 2, box.h * s - 2, s * .16);
    ctx.fillStyle = C.text + "1a"; ctx.fill();
    ctx.strokeStyle = C.bg; ctx.stroke(); ctx.strokeStyle = C.text; ctx.setLineDash([6, 5]); ctx.stroke();
    ctx.restore();
  }
  drawRewind(ctx, L, s);
  drawTimeline(...tlArgs);
  showSplit(L, s); showShape(); saySigns();
}
// the first level with two rooms: one becomes two (split.js)
function showSplit(L, s) {
  const cv = $("split"), ms = S.split ? performance.now() - S.split.t0 : Infinity;
  if (S.split && (ms >= SPLIT_MS || S.screen || S.editing)) S.split = null;
  if (cv.hidden === !!S.split) { cv.hidden = !S.split; board.style.visibility = S.split ? "hidden" : ""; if (!S.split) forget(); }
  if (!S.split) return;
  if (ms >= APART && !S.split.heard) { S.split.heard = true; sfx.portal(); }
  drawSplit(cv, L, s, board, board.getBoundingClientRect(), ms, K.room.outside);
}

// the room, on a canvas behind the board as big as the window, so its walls can run past the board
let worldKey = null;
function drawWorld(L, s) {
  const cv = $("world"), r = board.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  const key = [r.left, r.top, s, W, H, dpr, L.tiles.join(""), S.screen].join();
  if (key === worldKey) return; worldKey = key;
  cv.width = W * dpr; cv.height = H * dpr; const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  room(c, L, s, r.left, r.top, { x0: Math.floor(-r.left / s) - 1, y0: Math.floor(-r.top / s) - 1, x1: Math.ceil((W - r.left) / s) + 1, y1: Math.ceil((H - r.top) / s) + 1 });
}

// ---------- timeline: a row for you and one for each younger self ----------
let tgeo = null;
// nowT: in play, the turn you've reached; the rest of the rows is what happens if you wait, dimmed
// the timeline: a lane per stretch of you, labeled by a little square of that self, and a playhead
// a row runs through the colors its robot has, turn by turn (Mike: "general principle of rainbow")
function rainbow(ctx, sim, k, from, to, X) {
  const g = ctx.createLinearGradient(X(from), 0, X(to), 0), every = Math.max(1, Math.ceil((to - from) / 40)), stop = (t) => g.addColorStop(Math.min(1, (t - from) / (to - from)), colorAt(k, sim.frames[Math.min(t, sim.frames.length - 1)].copies[k]?.local ?? 0));
  for (let t = from; t < to; t += every) stop(t);
  stop(to);
  return g;
}
// the signs for what each of you did, bright once it has happened. They sit above the bar, whose
// colors say who it is and when. Waiting is the one thing in the line itself, since it fills the time between two turns. When there isn't room for them all,
// pushed crates go first, then things picked up
let signs = []; // where each one is, for hovering and tapping: { x0, x1, y0, y1, text }
function drawDeeds(ctx, sim, nowT, head, { X, laneTop, barAt, rowH, th, lab, W, rightPad, end, tight }) {
  const all = deedsOf(sim), z = tight ? 10 : 14, hi = W - Math.max(rightPad, z / 2);
  signs = [];
  rowsIn(sim).forEach((c) => {
    const n = life(c.k), upTo = nowT != null && isYou(c.k) ? nowT : end, y = barAt(n), up = laneTop + n * rowH + z / 2 + .5;
    // (two rooms: what either of you did, once if both did the same)
    const did = all.slice(n * sides(), (n + 1) * sides()).flat().sort((a, b) => a.t - b.t);
    let list = did.filter((d, i) => d.t <= upTo && did.findIndex((q) => q.t === d.t && q.kind === d.kind && q.col === d.col) === i), xs;
    for (const drop of [null, ["crate"], ["batt", "key"]]) {
      if (drop) list = list.filter((d) => !drop.includes(d.kind));
      xs = spread(list.map((d) => X(d.t)), list.map((d) => z * markWidth(d.kind)), lab, hi);
      if (list.every((d, i) => Math.abs(xs[i] - X(d.t)) <= z)) break;
    }
    const lit = (d) => (d.t <= head + .5 ? 1 : .5);
    list.forEach((d, i) => {
      const w = z * markWidth(d.kind), x = xs[i] - w / 2; ctx.globalAlpha = lit(d); mark(ctx, x, up - z / 2, z, d.kind, d.col);
      signs.push({ x0: x, x1: x + w, y0: laneTop + n * rowH, y1: laneTop + (n + 1) * rowH, text: deedText(d, upTo) });
    });
    // where you waited there's a Z in the line, in the middle of every turn, and nothing else (Mike). When turns are thin, they skip some
    const turnW = X(1) - X(0), zw = Math.max(3.5, Math.min(th - 4, turnW - 2.5)), skip = Math.max(1, Math.ceil((zw + 1) / turnW));
    for (const d of all[c.k].waits) {
      const to = Math.min(d.to, upTo); if (d.t > to) continue;
      for (let t = d.t; t <= to; t += skip) { const past = t - .5 <= head; ctx.globalAlpha = past ? 1 : .7; mark(ctx, X(t - .5) - zw / 2, y - zw / 2, zw, "wait"); }
      signs.push({ x0: X(d.t - 1), x1: X(to), y0: laneTop + n * rowH, y1: laneTop + (n + 1) * rowH, text: deedText(d, upTo) });
    }
  });
  ctx.globalAlpha = 1;
}
function deedText(d, upTo) {
  if (d.col === LOCKER) return `t=${d.t}: ${d.kind === "battIn" ? "put the battery back" : "picked up the battery"}`;
  const color = ["teal", "blue", "green"][d.col], to = Math.min(d.to, upTo);
  return `t=${d.t}${to > d.t ? ` to ${to}` : ""}: ` + { batt: "picked up a battery", battIn: `put the battery in the ${color} socket`, battOut: `took the battery out of the ${color} socket`,
    wait: "waited", key: "picked up a key", keyIn: `put the key in the ${color} lock`, keyOut: `took the key out of the ${color} lock`, crate: "pushed a crate", portal: "went into the portal" }[d.kind];
}
// a sign says what it is when you point at it, or tap it
const signTip = document.body.appendChild(Object.assign(document.createElement("div"), { className: "tc-sign", hidden: true }));
let signTimer = 0;
function pointAtSign(ev, tap) {
  const r = tl.getBoundingClientRect(), x = (ev.clientX - r.left) * tgeo.W / r.width, y = (ev.clientY - r.top) * tgeo.W / r.width, pad = tap ? 12 : 1, off = (s) => Math.max(s.x0 - x, x - s.x1, 0);
  const s = ev.type === "pointerleave" ? null : signs.filter((s) => off(s) <= pad && y >= s.y0 && y < s.y1).sort((a, b) => off(a) - off(b))[0], wrap = $("timeline-wrap");
  clearTimeout(signTimer); pointed.col = s?.col ?? null;
  if (!s) { signTip.hidden = true; if (wrap.dataset.tipOff && !grip) { wrap.dataset.tooltip = wrap.dataset.tipOff; delete wrap.dataset.tipOff; } return; }
  if (wrap.dataset.tooltip) { wrap.dataset.tipOff = wrap.dataset.tooltip; delete wrap.dataset.tooltip; }
  signTip.textContent = s.text; signTip.hidden = false;
  const w = signTip.offsetWidth, cx = r.left + (s.x0 + s.x1) / 2 * r.width / tgeo.W;
  signTip.style.left = Math.max(6, Math.min(innerWidth - w - 6, cx - w / 2)) + "px"; signTip.style.top = r.top + s.y0 * r.width / tgeo.W - signTip.offsetHeight - (tap ? 14 : 6) + "px";
  if (tap) signTimer = setTimeout(() => { signTip.hidden = true; pointed.col = null; }, 2500);
}
// how many turns a level's timeline starts with: 20, or a bit more than its usual solve takes
const roomFor = (id, L) => { const lv = LEVELS.find((l) => l.id === id); return Math.max(20, ...(lv?.solution ?? []).map((t) => Math.ceil(t.length * 1.25) + 1)); };
// one row for each stretch of you. With two rooms both of you share it, since you press the same things; if a door shut on one, that's whose it is
const rowsIn = (sim) => (sides() === 1 ? sim.copies : sim.copies.filter((c) => c.k % 2 === 0).map((c) => (sim.copies[c.k + 1]?.dead >= 0 ? sim.copies[c.k + 1] : c)));
function drawTimeline(sim, turn, nowT) {
  // big screens zoom the controls (style.css): draw in the canvas's own pixels, at the sharpness on screen
  const wrap = $("timeline-wrap"), box = wrap.getBoundingClientRect(), zoom = box.width / wrap.offsetWidth || 1;
  const dpr = (window.devicePixelRatio || 1) * zoom;
  // room for every stretch of you the level allows (one per portal, plus the first), so the board
  // doesn't shrink when you go back in time and a lane is added
  const rows = Math.max(1, rowsIn(sim).length, (S.L?.pins.length ?? 0) / sides() + 1);
  const tight = rows > 5, rowH = tight ? 18 : 26, top = 2 + linesHeight(S.L), bottom = 4;
  const W = wrap.offsetWidth, H = top + rows * rowH + bottom;
  if (tl.width !== Math.round(W * dpr) || tl.height !== Math.round(H * dpr)) { tl.width = Math.round(W * dpr); tl.height = Math.round(H * dpr); tl.style.height = H + "px"; }
  const ctx = tctx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  let end = sim.frames.length - 1;
  if (nowT != null) {
    let busy = nowT;
    for (const c of sim.copies) if (!isYou(c.k)) busy = Math.max(busy, c.gone >= 0 ? c.gone : c.emerged + (S.game.tapes[life(c.k)]?.length || 0));
    end = Math.min(end, busy + 1);
  }
  const chip = tight ? 13 : 20, th = tight ? 8 : 10, barAt = (k) => laneTop + (k + 1) * rowH - th / 2 - (tight ? 0 : 1), wide = !touch() && !tight, lab = chip + (wide ? 21 : 10) + th / 2, /* on a computer there's room for a bigger number beside the head */ rightPad = th / 2 + 2;
  // How many turns fit across. It starts with room to spare, so moves don't shift anything, and once now gets close to
  // the end it grows by half, in one glide (Mike). It never shrinks in a level, so undo and restart don't shift it either
  const scale = (S.tl ??= {}), clock = performance.now(); if (scale.L !== S.L) { const n = roomFor(S.levelId, S.L); Object.assign(scale, { L: S.L, last: n, want: n, at: clock, head: turn, from: turn }); }
  if (nowT != null && nowT > scale.want - 4) scale.want = Math.ceil(Math.max(scale.want, nowT) * 1.5);
  scale.want = Math.max(scale.want, end);
  scale.last += (scale.want - scale.last) * (1 - Math.exp(-(clock - scale.at) / 90)); scale.at = clock; if (Math.abs(scale.want - scale.last) < .02) scale.last = scale.want;
  const last = scale.last;
  if (S.anim && S.anim !== scale.anim) { scale.anim = S.anim; scale.from = scale.head; }
  const tk = S.anim ? Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur) : 1; scale.head = scale.from + (turn - scale.from) * (S.anim?.rolling ? tk : 1 - (1 - tk) * (1 - tk)); if (!S.anim) scale.head = turn;
  if (S.anim?.lap) scale.head = turn; // back at the start: a cut (Mike)
  const X = (t) => lab + (t / last) * (W - lab - rightPad);
  
  const laneTop = top, laneBot = top + rows * rowH, px = X(scale.head);
  tgeo = { lab, last, W, end, rightPad, px };
  const lineSigns = drawLines(ctx, S.L, sim, { X, end, px, top: 1 });
  const fr = sim.frames[Math.min(turn, sim.frames.length - 1)];
  for (const c of rowsIn(sim)) {
    const y = barAt(life(c.k)), mid = laneTop + (life(c.k) + .5) * rowH, isLive = isYou(c.k);
    // the self's color on the board right now (before it's out, the color it comes out with)
    let here = fr?.copies[c.k];
    for (let t = Math.min(turn, sim.frames.length - 1); !here && t >= 0; t--) here = sim.frames[t]?.copies[c.k]; // gone: its last color
    const age = here?.here && poses.get(c.k)?.L === S.L ? poses.get(c.k).age : lifeOffset(c.k) + (here?.local ?? 0);
    robot(ctx, 0, mid - (tight ? 9 : 12), tight ? 17 : 23, { hue: hueOf(age), age, face: "down", live: isLive && S.mode !== "solved", tint: jinn(c), small: true });
    if (numbered(c.k) && !tight) { ctx.save(); ctx.fillStyle = C.text; ctx.font = `700 ${wide ? 15 : 10}px Figtree, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(life(c.k) + 1, wide ? 32 : 26.5, mid + (wide ? 4 : 5)); ctx.restore(); } // which one is #2 (Pam); it fits between the head and the bar, so nothing moves
    const mine = isLive && nowT != null; // your own row: the turns ahead aren't played yet
    const stop = c.gone >= 0 ? c.gone : c.goal >= 0 ? c.goal : c.dead >= 0 ? c.dead : -1;
    const from = Math.max(0, c.emerged), to = mine ? nowT : stop >= 0 ? Math.min(stop, end) : end;
    // waiting inside the portal before it came out
    if (c.emerged > 0) { ctx.strokeStyle = C.portal; ctx.globalAlpha = .7; ctx.setLineDash([2, 4]); ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(X(0), y); ctx.lineTo(X(c.emerged), y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    if (c.emerged >= 0 && to > from) {
      // full color up to now, dim after it: the playhead is the boundary
      const x0 = X(from), x1 = X(to), xm = Math.max(x0, Math.min(x1, px));
      ctx.save(); rr(ctx, x0 - th / 2, y - th / 2, x1 - x0 + (mine ? th / 2 : th), th, mine ? [th / 2, 0, 0, th / 2] : th / 2); ctx.clip(); // your own ends square, at now
      ctx.fillStyle = rainbow(ctx, sim, c.k, from, to, X); ctx.fillRect(x0 - th, y - th, xm - x0 + th, th * 2);
      ctx.globalAlpha = K.later; ctx.fillRect(xm, y - th, x1 - xm + th, th * 2);
      ctx.restore();
    }
    // crushed by a door, fell or exploded
    if (c.dead >= 0 && c.dead <= end) { const dx = X(c.dead); ctx.strokeStyle = C.danger; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(dx - 4, y - 4); ctx.lineTo(dx + 4, y + 4); ctx.moveTo(dx + 4, y - 4); ctx.lineTo(dx - 4, y + 4); ctx.stroke(); }
  }
  // dragging back over a timeline you haven't finished: the turns after now are only a forecast
  if (nowT != null && end > nowT) { ctx.fillStyle = C.bg + K.forecast; const nx = turn === nowT ? px : X(nowT); ctx.fillRect(nx + 1, laneTop, X(end) - nx + rightPad, rows * rowH); }
  if (rowsIn(sim).length > 1 || nowT != null) { ctx.fillStyle = C.text; ctx.fillRect(px - .75, 1, 1.5, laneTop - 1 + rowsIn(sim).length * rowH); }
  drawDeeds(ctx, sim, nowT, scale.head, { X, laneTop, barAt, rowH, th, lab, W, rightPad, end, tight });
  signs.push(...lineSigns);
  if (S.mode === "paradox") { const x = Math.round(X(theBreak().turn)); ctx.fillStyle = "rgba(224,60,85,.25)"; ctx.fillRect(x, 1, X(end) - x, laneBot - 1); ctx.fillStyle = C.danger; ctx.fillRect(x - 1, 1, 3, laneBot - 1); }
  // where you are is the thin line through the lanes. When it can be dragged it has a round handle, like a video
  // player's. The screen on the wall says which turn it is
  if (nowT != null) return;
  const hy = barAt(Math.min(S.game.live, rowsIn(sim).length - 1)), hr = tight ? 5.5 : 7;
  ctx.fillStyle = C.text; ctx.strokeStyle = C.bg; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, hy, hr, 0, 7); ctx.fill(); ctx.stroke();
}

// What each of you did, for the signs on the timeline: a list for every copy of { t, kind, col, to }. `to` is the
// last turn of something that goes on for a while (pushing a crate). Plates are on the lines above (lines.js)
const deeds = new WeakMap();
function deedsOf(sim) {
  if (deeds.has(sim)) return deeds.get(sim);
  const L = S.L, F = sim.frames, out = sim.copies.map(() => Object.assign([], { waits: [] }));
  sim.copies.forEach((_, k) => {
    const add = (t, kind, col) => out[k].push({ t, to: t, kind, col });
    let push = null;
    for (let t = 0; t < F.length; t++) {
      const c = F[t].copies[k], b = F[t - 1]?.copies[k];
      if (!c) continue;
      if (b?.here && c.here && c.act === "wait") { if (out[k].wait?.to === t - 1) out[k].wait.to = t; else out[k].waits.push(out[k].wait = { t, to: t, kind: "wait" }); }
      const type = L.tiles[c.pos], col = type === "locker" ? LOCKER : Math.max(0, L.color[c.pos] ?? 0), live = c.here || c.gone || c.done;
      if (!b?.here || !live) continue;
      for (const [n, what, at] of [["batts", "batt", type === "locker" ? "locker" : "socket"], ["keys", "key", "lock"]]) if (!c.gone) {
        if (c[n] > 0 && !b[n]) add(t, type === at ? what + "Out" : what, col);
        if (!c[n] && b[n] > 0 && type === at) add(t, what + "In", col);
      }
      const shove = c.pos !== b.pos && F[t].crates.some((p, i) => F[t - 1].crates[i] === c.pos && p !== c.pos);
      if (shove) { if (push?.to === t - 1) push.to = t; else { add(t, "crate"); push = out[k].at(-1); } }
      if (c.gone && !b.gone) add(t, "portal");
    }
  });
  deeds.set(sim, out);
  return out;
}
// Signs that would overlap move apart, as little as they can, and stay between lo and hi: xs in order, and how wide
// each one is
function spread(xs, widths, lo, hi) {
  if (!xs.length) return [];
  let at = [0]; for (let i = 1; i < xs.length; i++) at.push(at[i - 1] + (widths[i - 1] + widths[i]) / 2 * .95);
  if (at.at(-1) > hi - lo) at = at.map((a) => a * (hi - lo) / at.at(-1));
  const groups = [];
  xs.forEach((x, i) => {
    groups.push({ n: 1, sum: x - at[i] });
    while (groups.length > 1 && groups.at(-2).sum / groups.at(-2).n > groups.at(-1).sum / groups.at(-1).n) { const l = groups.pop(); groups.at(-1).n += l.n; groups.at(-1).sum += l.sum; }
  });
  let i = 0; const top = hi - at.at(-1);
  return groups.flatMap((G) => Array.from({ length: G.n }, () => Math.max(lo, Math.min(top, G.sum / G.n)) + at[i++]));
}

// ---------- dragging the timeline ----------
// Only in a replay, or once a run has ended: it looks at any turn. While you play it's just a picture, and undo and
// redo are how you go back and forth (Mike: scrubbing as well was confusing)
let grip = null; // { off } while it's dragged
function dragTo(ev) {
  const r = tl.getBoundingClientRect(), x = (ev.clientX - r.left) * tgeo.W / r.width + grip.off;
  const v = Math.min(tgeo.end, Math.max(0, Math.round((x - tgeo.lab) / (tgeo.W - tgeo.lab - tgeo.rightPad) * tgeo.last)));
  if (v !== S.viewTurn) { S.viewTurn = v; updateHint(); }
}
tl.addEventListener("pointerdown", (e) => {
  if (S.editing || !tgeo) return;
  if (S.mode === "play") return pointAtSign(e, true);
  tl.setPointerCapture(e.pointerId);
  // the tooltip would cover the board you're dragging to see: put it away until you let go
  const w = $("timeline-wrap"), tip = w.dataset.tooltip;
  if (tip) { delete w.dataset.tooltip; tl.addEventListener("lostpointercapture", () => { w.dataset.tooltip = tip; }, { once: true }); }
  const r = tl.getBoundingClientRect(), off = tgeo.px - (e.clientX - r.left) * tgeo.W / r.width;
  if (S.replay) { S.replay = null; S.anim = null; }
  grip = { off: Math.abs(off) < 14 ? off : 0 }; // picked up by the handle, it doesn't jump to the pointer
  pointAtSign(e, true);
  dragTo(e);
});
tl.addEventListener("pointermove", (e) => {
  if (grip && tl.hasPointerCapture(e.pointerId)) { const x = e.clientX; if (Math.abs(x - (grip.x0 ??= x)) > 4) signTip.hidden = true; if (S.mode !== "play") dragTo(e); }
  else if (!S.editing && tgeo && e.pointerType === "mouse") pointAtSign(e);
});
tl.addEventListener("pointerleave", (e) => { if (!grip && e.pointerType === "mouse") pointAtSign(e); });
tl.addEventListener("lostpointercapture", () => { grip = null; });

// ---------- editor ----------
const TOOLS = [
  ["move", "Select and move (V): drag a piece to move it, or drag across empty tiles to select an area"],
  ["wall", "Wall (W)"], ["floor", "Erase (E)"], ["start", "Start"], ["goal", "Exit"],
  ["portal", "Portal: takes you back to t=0 on the same tile. Each portal works once"],
  ["portalT", "Powered portal: you can only go in while its color has power. You don't need power to come out"], ["portalB", "Powered portal, blue"], ["portalC", "Powered portal, green"],
  ["battery", "Battery: walk over it to pick it up. The number is how many turns it lasts. Scroll over it to change the number (above 20, it never runs out)"], ["crate", "Crate: walk into it to push it. It can hold down a plate"],
  ["cell", "Wall battery: keeps battery doors open until it runs out. The number is how many turns it lasts. Scroll over it to change the number"],
  ["doorC", "Battery door: stays open until the wall battery runs out"],
  ["belt", "Conveyor belt: moves you and crates one tile per turn, before anyone walks. Click it again to rotate it. After a full turn it becomes a teal powered belt, then a blue one. Powered belts only run while their color has power"],
  ["plate", "Plate: opens doors of its color while every plate of that color is held down"], ["plateB", "Plate, blue"],
  ["door", "Door"], ["doorB", "Door, blue"],
  ["socket", "Socket: walk over it with a battery to put it in. Doors of its color stay open until the battery runs out. Walk over it empty-handed to take the battery back"], ["socketB", "Socket, blue"], ["socketC", "Socket, green: opens battery doors"],
  ["crumble", "Crumbling floor: collapses after one person or crate has been on it. The next one falls in"],
  ["locker", "Locker: has a battery in it that you haven't put there yet. After you take it, you have to go back in time and put one in"],
];
// what a tool puts down, and in which color: teal unless it says B (blue) or C (green), or T for a teal kind of something plain
const baseOf = (id) => id.replace(/[BCT]$/, "");
const colOf = (id) => id.endsWith("B") ? 1 : id.endsWith("C") || id === "cell" ? 2 : id === "belt" || id === "portal" ? -1 : 0;
function buildTools() {
  const box = $("tools"); box.replaceChildren();
  for (const [id, label] of TOOLS) {
    const b = document.createElement("button");
    b.className = "tool" + (id === S.tool ? " is-active" : "");
    b.dataset.tooltip = label; b.dataset.tool = id;
    const cv = document.createElement("canvas");
    cv.width = cv.height = 48;
    const c = cv.getContext("2d");
    if (id !== "wall") { c.fillStyle = K.room.floor; rr(c, 2, 2, 44, 44, 8); c.fill(); }
    if (id === "floor") { c.strokeStyle = C.muted; c.lineWidth = 2; c.setLineDash([5, 4]); rr(c, 3, 3, 42, 42, 8); c.stroke(); }
    const base = baseOf(id);
    if (id === "move") {
      // four arrows out from the middle
      c.fillStyle = C.text; c.strokeStyle = C.text; c.lineWidth = 3; c.lineJoin = "round";
      c.beginPath(); c.moveTo(15, 9); c.lineTo(15, 35); c.lineTo(21.5, 29); c.lineTo(26, 39); c.lineTo(31, 36.7); c.lineTo(26.5, 27); c.lineTo(35, 26.5); c.closePath(); c.fill(); c.stroke();
    } else if (id === "start") robot(c, 1, 1, 46, { hue: hueOf(0), age: 0, small: true });
    else drawTile(c, base === "floor" ? "floor" : base, 0, 0, 48, { n: 1, open: base === "belt", icon: true, col: colOf(id), power: id === "battery" ? POWER : 6, max: 6 });
    if (id === "wall") { c.strokeStyle = C.muted; c.lineWidth = 2; rr(c, 1, 1, 46, 46, 5); c.stroke(); }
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
  showEditButtons();
  if (!on) S.playable = checkLevel(S.L).length === 0;
  if (!leaving) { restart(); showPlace(); }
  if (!on) packNow();
}
// the level's link, packed ahead of time: iPhones only allow copying right inside the tap
let levelLink = "";
function packLink() {
  const L = S.L;
  packLevel(levelToText(L)).then((z) => { if (S.L === L) levelLink = `${location.origin}${BASE}#z=${z}${bestOf() ? `&turns=${bestOf().n}` : ""}`; }).catch(() => {});
}
// the header's pencil (while playing) and the editor's reset (built-in levels)
function showEditButtons() {
  packLink();
  $("edit-level").hidden = S.editing; $("copy-moves").hidden = S.editing || !COPY;
  const best = S.playable ? bestOf() : null; $("v-best").textContent = best ? loopOf(best.n) : "not solved yet";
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
  const t = text || localStorage.getItem("tc:custom") || BLANK;
  localStorage.setItem("tc:custom", t);
  openText({ text: t, name: MINE, edit: true });
}
// a level that isn't one of the game's: yours (always as you last left it), or one from a link
function openText({ text, name, par = null, edit = false }) {
  if (S.editing) setEditing(false, true);
  showScreen(null);
  loadLevel("custom", (name === MINE && localStorage.getItem("tc:custom")) || text, name); S.par = par;
  if (edit) setEditing(true); else { showPlace(); updateHint(); }
}
function editLevel(lv) {
  if (S.editing) setEditing(false, true);
  showScreen(null); loadLevel(lv.id, mapOf(lv), lv.name); setEditing(true);
}
// the editor paints by editing the level's text, one char per tile (engine.js parseLevel)
const TOOL_CHAR = { wall: "#", floor: ".", key: "k", battery: "b", crate: "c", start: "S", portal: "P", portalT: "T", portalB: "U", portalC: "V", goal: "G", cell: "u", doorC: "F", belt: ">",
  plate: "p", plateB: "q", door: "D", doorB: "E", lock: "1", lockB: "2", socket: "s", socketB: "t", socketC: "r", locker: "J", crumble: "x" };
// The level's text split into a grid and its "@" numbers (gate turns, battery cell and battery
// charges, in reading order), so a tile can be changed and its number kept in step
const NUMBERED = { g: 6, u: 6, b: 4, A: FOREVER, B: FOREVER }; // and the number a new one starts with
function splitText(text) {
  const rows = text.split("\n");
  const tilde = rows.find((r) => r.startsWith("~")); if (tilde) rows.splice(rows.indexOf(tilde), 1); // the shape it asks for
  const nums = rows[rows.length - 1].startsWith("@") ? rows.pop().slice(1).trim().split(/\s+/).map((n) => (n === "∞" ? FOREVER : Number(n))) : [];
  const grid = rows.map((r) => [...r]);
  // fill in numbers a level left out (its batteries default to full)
  let n = 0; for (const r of grid) for (const c of r) if (NUMBERED[c] != null) { if (!(nums[n] > 0)) nums[n] = c === "b" ? POWER : 8; n++; }
  return { grid, nums: nums.slice(0, n), tilde };
}
const joinText = ({ grid, nums, tilde }) => grid.map((r) => r.join("")).join("\n") + (tilde ? "\n" + tilde : "") + (nums.length ? "\n@ " + nums.map((n) => (n === FOREVER ? "∞" : n)).join(" ") : "");
const numIndex = (grid, i, w) => grid.flat().slice(0, i).filter((c) => NUMBERED[c] != null).length;
// with two rooms side by side, each half has its own start and exit, and its own outer walls
const sameRoom = (a, b, w) => sides() === 1 || (a < w / 2) === (b < w / 2);
const edgeCol = (x, w) => x === 0 || x === w - 1 || (sides() > 1 && (x === w / 2 - 1 || x === w / 2));
// put ch at tile i (num: the number it carries, if it's a numbered thing)
function setChar(T, i, ch, w, num) {
  const x = i % w, y = Math.floor(i / w), old = T.grid[y][x];
  if (old === ch && num == null) return;
  if (NUMBERED[old] != null) T.nums.splice(numIndex(T.grid, i, w), 1);
  if (ch === "S" || ch === "G") for (const r of T.grid) for (let j = 0; j < r.length; j++) if (r[j] === ch && sameRoom(j, x, w)) r[j] = ".";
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
  const RIDING = { ">": "]", "<": "[", "^": "'", v: "," }; // a crate put down on a plain belt rides it
  setChar(T, i, tool === "belt" && TURN[cur] ? TURN[cur] : tool === "crate" && RIDING[cur] ? RIDING[cur] : TOOL_CHAR[tool], L.w);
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
const leftBehind = (cells, x, y) => ({ c: y === 0 || y === cells.length - 1 || edgeCol(x, cells[0].length) || cells[y][x].c === "u" ? "#" : ".", n: null });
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
  if (t.c === "S" || t.c === "G") for (const r of cells) for (let j = 0; j < r.length; j++) if (r[j].c === t.c && sameRoom(j, x, r.length)) r[j] = { c: ".", n: null };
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
  saveLevel(textOf(cells.map((r, y) => r.map((t, x) => ("SG".includes(t.c) ? t : { c: y === 0 || y === cells.length - 1 || edgeCol(x, r.length) ? "#" : ".", n: null })))));
}
// the tool that paints a tile's char (for picking a tile off the board)
function toolFor(ch) {
  const hit = Object.entries(TOOL_CHAR).find(([, c]) => c === ch);
  return hit ? hit[0] : ch === "C" ? "plate" : ch === "L" ? "lock" : ch === "M" ? "lockB" : "><^v←→↑↓⇐⇒⇑⇓".includes(ch) ? "belt" : "][',".includes(ch) ? "crate" : null;
}
const pickTile = (i) => { const t = i >= 0 && toolFor(splitText(levelToText(S.L)).grid[Math.floor(i / S.L.w)][i % S.L.w]); if (TOOLS.some(([id]) => id === t)) pickTool(t); }; // keys and locks, in old levels, aren't tools any more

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
  else localStorage.setItem("tc:custom", text);
  S.par = null;
  if (!builtIn() && S.name !== MINE) { S.name = MINE; $("level-name").textContent = S.name; document.title = `${S.name} · Time Combinator`; }
  if (!builtIn()) setLevelHash(text);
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
const SINGLE = ["start", "portal", "portalT", "portalB", "portalC", "goal"]; // placed one at a time, never painted in a stroke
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
  if (k < 0) { note(`There's no empty ${cols ? "column" : "row"} to remove. Move or delete something first.`); return false; }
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
  if (sides() > 1 && which[0] === "w") { // both rooms, so they stay the same size
    const halves = [0, 1].map((n) => ({ grid: g.map((r) => r.slice(n * w / 2, (n + 1) * w / 2)) }));
    if (which === "w+" && w >= 24) return;
    if (which === "w+") for (const H of halves) H.grid.forEach((r, y) => r.splice(w / 2 - 1, 0, y === 0 || y === h - 1 ? "#" : "."));
    else if (w <= 8 || !halves.every((H) => shrink(H, w / 2, h, true))) return;
    T.grid = g.map((_, y) => halves.flatMap((H) => H.grid[y]));
    return saveLevel(joinText(T));
  }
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
    else run = { delete: ED.delete, backspace: ED.delete, z: e.shiftKey ? ED.redo : ED.undo, v: () => pickTool("move"), e: () => pickTool("floor"), w: () => pickTool("wall"), i: () => pickTile(S.hover) }[k];
  }
  if (!run) return;
  e.preventDefault(); e.stopImmediatePropagation(); run();
}, true);

// a clicked button lets go of the keyboard, so Enter and Space go back to the editor
for (const id of ["editor-panel", "edbar"]) $(id).addEventListener("click", (e) => { if (e.detail > 0) e.target.closest("button")?.blur(); });

// ---------- wiring ----------
const HOLD_MS = 240; let lastKeyAct = 0, lastSpace = 0, goneOn = false;
document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) { const k = e.key.toLowerCase(); if (e.altKey || (k !== "z" && !(k === "y" && e.ctrlKey))) return; e.preventDefault(); const now = performance.now(); if (e.repeat && now - lastKeyAct < HOLD_MS) return; lastKeyAct = now; if (!S.screen) act(k === "y" || e.shiftKey ? "redo" : "undo"); return; }
  if (e.target.closest("input, textarea, select")) return;
  if (S.freeze && !S.screen) { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); goneOn = true; goOn(); } else if (PLAY_KEYS[e.key]) { e.preventDefault(); S.freeze.press = performance.now(); } return; }
  const a = e.shiftKey && e.key.toLowerCase() === "z" ? "redo" : PLAY_KEYS[e.key] || PLAY_KEYS[e.key.toLowerCase()];
  // solved: Space goes on (Mike), and Enter. Only a new press, once you've seen you won and stopped waiting
  if (!e.repeat) goneOn = false; else if (goneOn) return e.preventDefault();
  if (!S.screen && (S.mode === "solved" || S.settle?.through && S.mode === "paradox") && !S.editing && (e.key === " " || (e.key === "Enter" && !e.target.closest("button")))) {
    const now = performance.now(), calm = now - S.wonAt > 700 && now - lastSpace > 400;
    e.preventDefault(); if (e.key === " ") lastSpace = now;
    if (!e.repeat && calm) { goneOn = true; act("next"); }
    return;
  }
  if (e.key === " ") lastSpace = performance.now();
  if (!a) return;
  e.preventDefault();
  if (S.screen) return;
  // holding a key repeats at a walking pace, not the keyboard's own rate (Mike: "moves you too fast")
  const now = performance.now();
  if (e.repeat && (now - lastKeyAct < HOLD_MS || S.anim?.trip || S.rewind)) return; // a held key waits until you're back out of a portal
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
// one button is down at a time, and anything that could mean the finger is gone lets it up
let held = null, finger = null;
const letUp = () => { clearTimeout(held); held = finger = null; }, liftedUp = (e) => { if (e.pointerId === finger) letUp(); };
for (const ev of ["pointerup", "pointercancel"]) window.addEventListener(ev, liftedUp, true);
for (const ev of ["touchend", "touchcancel"]) window.addEventListener(ev, (e) => { if (!e.touches.length) letUp(); }, true);
for (const ev of ["blur", "pagehide", "contextmenu"]) window.addEventListener(ev, letUp);
document.addEventListener("visibilitychange", letUp);
document.querySelectorAll("#bar [data-act]").forEach((b) => {
  const a = b.dataset.act;
  if (!PAD.includes(a)) return b.addEventListener("click", () => { act(a); b.blur(); });
  b.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); letUp(); finger = e.pointerId; act(a);
    if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); // a touch holds on to its button; let it slide off
    const again = () => { if (!S.anim?.trip && !S.rewind) act(a); held = setTimeout(again, HOLD_MS); };
    held = setTimeout(again, HOLD_DELAY);
  });
  // without this the phone may take a few quick taps for picking out the button's text, and then never says the finger is up
  b.addEventListener("touchstart", (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  b.addEventListener("pointerleave", liftedUp);
  // a keyboard press on the focused button (Enter or Space) still works once
  b.addEventListener("click", (e) => { if (e.detail === 0) act(a); b.blur(); });
});
// no hover on touch screens, so no tooltips on the play buttons there
if (/Mac|iPhone|iPad/.test(navigator.platform)) document.querySelectorAll("[data-tooltip*='Ctrl+']").forEach((b) => (b.dataset.tooltip = b.dataset.tooltip.replace("Ctrl+", "Cmd+")));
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
// dark or bright, remembered. (The head of index.html sets it before anything is drawn)
const root = document.documentElement;
const lookLabel = () => {
  const bright = root.dataset.look === "bright";
  $("look").innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">${bright ? `<path d="M16.5 12.4A7 7 0 0 1 7.6 3.5a7 7 0 1 0 8.9 8.9z" fill="currentColor"/>` : `<circle cx="10" cy="10" r="3.6" fill="currentColor"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 1.8v2M10 16.2v2M1.8 10h2M16.2 10h2M4.2 4.2l1.4 1.4M14.4 14.4l1.4 1.4M4.2 15.8l1.4-1.4M14.4 5.6l1.4-1.4"/></g>`}</svg>`;
  $("look").dataset.tooltip = bright ? "Switch to dark mode" : "Switch to light mode"; $("look").setAttribute("aria-label", $("look").dataset.tooltip);
  document.querySelector("meta[name=theme-color]").content = C.bg;
};
$("look").onclick = () => {
  root.dataset.look = root.dataset.look === "bright" ? "dark" : "bright";
  try { localStorage.setItem("tc:look", root.dataset.look); } catch {}
  setLook(root.dataset.look); readColors(); worldKey = null; buildTools(); lookLabel(); updateHint();
};
lookLabel();
// a key drawn on screen goes down with the real one
const drawn = (e, both) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; return document.querySelectorAll(k === "z" && both ? `kbd[data-k$="z"]` : `kbd[data-k="${CSS.escape(k === "z" && e.shiftKey ? "shift+z" : k)}"]`); };
document.addEventListener("keydown", (e) => drawn(e).forEach((k) => k.classList.add("down")), true);
document.addEventListener("keyup", (e) => drawn(e, true).forEach((k) => k.classList.remove("down")), true);
addEventListener("blur", () => document.querySelectorAll("kbd.down").forEach((k) => k.classList.remove("down")));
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
// the level and every press so far, for a chat (Mike): what it is, its map, the moves with a line for each time through a
// portal, how it stands, and a link that plays it all back. tools/moves.mjs reads it too
const LETTER = { up: "U", down: "D", left: "L", right: "R", wait: "W" }, PRESS = Object.fromEntries(Object.entries(LETTER).map(([a, l]) => [l, a]));
function movesForChat() {
  packNow();
  // a press that ended in a paradox or under a door isn't part of the game you'd go back to, but you did press it
  const ended = S.mode === "paradox" || S.mode === "fail", tapes = S.game.tapes.map((t, k) => (ended && k === S.game.live ? [...t, S.tried] : t)).map((t) => t.map((a) => LETTER[a]).join(""));
  while (tapes.length > 1 && !tapes.at(-1) && S.game.solved) tapes.pop();
  const n = tapes.join("").length, now = S.game.solved ? `solved ${loops(S.L) ? "with" : "in"} ${aLoop(loopTurns(S.game.solved.sim))}` : S.mode === "paradox" ? "ended in a paradox" : S.mode === "fail" ? `${S.settle.word.toLowerCase()}: ${S.settle.why}` : `still playing, at t=${liveTurn()}`;
  const name = builtIn() ? `${levelNumber(S.levelId)} ${S.name} (id: ${S.levelId}${isEdited() ? ", edited" : ""})` : S.name;
  return { n, text: `Time Combinator: ${name}\n\`\`\`\n${packed.text}\n\`\`\`\nMy moves (${n}, W is a wait, a new line after each portal), ${now}:\n\`\`\`\n${tapes.map((t, i) => `${i + 1}: ${t}`).join("\n")}\n\`\`\`${packed.z ? `\n${location.origin}${BASE}#z=${packed.z}&moves=${tapes.join("-")}` : ""}` };
}
let copiedTimer = 0;
$("copy-moves").onclick = async () => {
  const { n, text } = movesForChat(), b = $("copy-moves");
  try { await navigator.clipboard.writeText(text); b.classList.add("done"); b.lastElementChild.textContent = n ? `Copied ${n} move${n === 1 ? "" : "s"}` : "Copied the level"; } catch { b.classList.add("failed"); b.lastElementChild.textContent = "Couldn't copy"; }
  // the tooltip makes way for it
  b.dataset.tip ??= b.dataset.tooltip; delete b.dataset.tooltip;
  clearTimeout(copiedTimer); copiedTimer = setTimeout(() => { b.dataset.tooltip = b.dataset.tip; b.classList.remove("done", "failed"); b.lastElementChild.textContent = ""; }, 1800);
};
document.addEventListener("keydown", (e) => { if (COPY && e.key.toLowerCase() === "c" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !S.screen && !S.editing && !e.target.closest("input, textarea")) $("copy-moves").click(); });
// play back the moves a link came with. All but the last just happen; the last one shows
function playMoves(code) {
  const all = code.split("-").flatMap((t) => [...t].map((l) => PRESS[l])).filter(Boolean), last = all.pop(); if (!last || !S.playable) return;
  for (const a of all) { const r = press(S.L, S.game, a); if (r.event && r.event.type !== "loop" || r.event?.settle.ok === false) return updateHint(); S.hist.push(S.game); S.game = r.game; }
  updateHint(); act(last);
}
$("copy-text").onclick = async () => {
  try { await navigator.clipboard.writeText(levelForChat()); const missing = checkLevel(S.L); flash("copy-text", "copied", "copy as text"); if (missing.length) note(`Copied, but this level has no ${missing.map((m) => m.replace(/^an? /, "")).join(" or ")}.`); } catch { flash("copy-text", "copy failed", "copy as text"); }
};
addEventListener("resize", () => { cache.game = null; updateHint(); });

buildTools();
// Where the address leads. A level's or screen's own page sends you here with ?go= (tools/pages.mjs). A level in the link
// opens ready to play if it's someone else's, and doesn't replace yours unless you edit it. Yours goes back to editing it,
// unless you were playing it before a refresh
const go = new URLSearchParams(location.search).get("go"), fromHash = await levelFromHash(), link = location.href;
if (fromHash) {
  // with moves it's somebody showing what they did: it goes by the level's own name
  const moves = location.hash.match(/moves=([UDLRW-]+)/)?.[1], known = moves && LEVELS.find((l) => levelToText(parseLevel(l.map)) === fromHash);
  const mine = !moves && fromHash === localStorage.getItem("tc:custom"), playing = history.state?.text != null && !history.state.edit;
  const edit = go === "editor" || (mine && !playing);
  openText({ text: fromHash, name: mine ? MINE : known?.name ?? "Shared level", par: Number(location.hash.match(/turns=(\d+)/)?.[1]) || null, edit });
  if (!edit) { hashSeq++; history.replaceState(history.state, "", link); } // the link stays as it came
  if (moves && !edit) playMoves(moves);
}
else if (go === "editor") { const lv = LEVELS.find((l) => slugOf(l) === location.hash.slice(1)); lv ? editLevel(lv) : openEditor(); }
else if (go && /^#moves=[UDLRW-]+$/.test(location.hash) && LEVELS.some((l) => l.id === go || slugOf(l) === go)) { const moves = location.hash.slice(7); playLevel(LEVELS.find((l) => l.id === go || slugOf(l) === go), true); playMoves(moves); } // /battery#moves=RRD-UL: a level with moves already played, to show somebody one moment
else if (go) openPlace({ level: go });
else showScreen("title");
arriving = false;
$("t-play").textContent = S.solved.size ? "continue" : "play";
render();
window.__tc = { wiresOf, onePlate, backInTime, derived, portalShut: (i) => portalShut(i, shownFrame(), shownSim()), knockedAt, looks, frame: () => shownSim()?.frames[shownTurn(shownSim())], crushedRows, doors: () => lifts.v, timeline: () => tgeo, signs: () => signs, levelForChat, S, act, LEVELS, loadLevel, playLevel: (lv) => { S.quiet = !TEACH; playLevel(lv, true); }, openLevel: playLevel, bestOf, BEST, showScreen };
