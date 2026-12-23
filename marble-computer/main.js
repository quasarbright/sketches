import * as THREE from "three";
import { Design, Sim, KINDS, TWO_SIDED, LOW, HIGH, EAST, opposite } from "./engine.js";
import { EXAMPLES, OLD_EXAMPLES } from "./examples.js";
import * as E from "./edit.js";
import { World, Rig, FLOOR } from "./world.js";
import { PARTS, ALL_PARTS, PART, isOld } from "./parts.js";
import { bulbAt } from "./jar.js";
import { Wheel } from "./wheel.js";
import { beatSounds, sound, ring, rolling, rollers, setFloor, record, NAMES, noteName, isMuted, setMuted } from "./sound.js";
import { ROOMS } from "./rooms.js";
import { ABOUT, startDiagrams, stopDiagrams } from "./about.js";

const $ = (s) => document.querySelector(s);
const canvas = $("#view"), over = $("#over");
const mac = /Mac|iPhone|iPad/.test(navigator.platform), CMD = mac ? "⌘" : "Ctrl ";
const store = { get: (k) => { try { return localStorage.getItem("marble-computer:" + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem("marble-computer:" + k, v); } catch {} } };

// ---------- icons ----------
const svg = (d, cls = "") => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${d}</svg>`;
const ICON = {
  select: svg('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>'),
  frame: svg('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/>'),
  erase: svg('<path d="M7 21l-4.3-4.3a1.5 1.5 0 0 1 0-2.1L13 4.3a1.5 1.5 0 0 1 2.1 0l5 5a1.5 1.5 0 0 1 0 2.1L10.5 21H21"/><path d="M8 9.5l7 7"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
  fit: svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'), room: svg('<path d="M4 21V9l8-6 8 6v12z"/><path d="M10 21v-6h4v6"/>'), top: svg('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/>'),
  share: svg('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
  sound: svg('<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>'), mute: svg('<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>'),
  up: svg('<path d="M6 15l6-6 6 6"/>'), down: svg('<path d="M6 9l6 6 6-6"/>'),
  play: svg('<path d="M7 4l13 8-13 8z"/>', "solid"), pause: svg('<path d="M8 4v16M16 4v16" stroke-width="4"/>'), back: svg('<path d="M18 5l-9 7 9 7z"/><path d="M5 5v14"/>'), step: svg('<path d="M6 5l9 7-9 7z"/><path d="M19 5v14"/>'),
  slower: svg('<path d="M11 19l-9-7 9-7zM22 19l-9-7 9-7z"/>'), faster: svg('<path d="M13 19l9-7-9-7zM2 19l9-7-9-7z"/>'), restart: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  about: svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'),
  turn: svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'), mirror: svg('<path d="M12 3v18" stroke-dasharray="3 3"/><path d="M8 7l-5 10h5zM16 7l5 10h-5z"/>'),
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  dupe: svg('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M14.500 11.500v6M11.500 14.500h6M4 16a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 1"/>'),
  trash: svg('<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'), minus: svg('<path d="M5 12h14"/>'),
};
const TOOLS = [
  { id: "select", name: "Box Select", key: "V", tip: "drag a box around parts in 3D, then move, turn or copy them" },
  { id: "frame", name: "Screen Select", key: "G", tip: "drag a frame and select every part you see inside it" },
  { id: "erase", name: "Erase", key: "X", tip: "drag over parts to remove them" },
];

// ---------- what's on screen ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(FLOOR.far);
const rig = new Rig();

let design, sim, history, world;
let shown = null;              // while a drag or a hover previews a change: { design, ids, replaced, look }
let tool = "select", kind = "track", turnBy = 0, level = null;
let selected = new Set(), region = null, hoverId = null;
let clip = null, pasting = null;        // copied parts; what's being placed now
let drag = null, mouse = { x: 0, y: 0, over: false, alt: false, cmd: false, shift: false };
let playing = true, speed = 8, t = 0, stepping = false, dirty = true;

const viewDesign = () => shown?.design ?? design;
function refresh() {
  const look = { stands: design, selected, level };
  if (shown) {
    if (shown.look === "ghost") look.ghost = new Set(shown.ids); else look.selected = new Set(shown.ids);
  } else if (tool === "erase" && hoverId) look.bad = new Set([hoverId]);
  world.setDesign(viewDesign(), look);
  dirty = true;
}
function use(d) {
  design = d; sim.design = d; grabbed = null;
  selected = new Set([...selected].filter((id) => d.parts.has(id)));
  if (!selected.size) region = null;
}
// make a change for good: it's saved, and undo goes back to before it
function commit(d, sel) {
  shown = null;
  if (sim.nextId === 1) rewind();   // no marble has dropped yet, so this is still the start
  if (sel) selected = new Set(sel);
  use(d);
  history.push(JSON.stringify(d));
  save();
  refresh(); showButtons(); inspect();
}
function goto(state, back = false) {
  if (!state) return;
  const gone = design;
  const old = new Set(JSON.parse(JSON.stringify(design)).p.map(String)), next = JSON.parse(state).p, same = next.filter((p) => old.has(String(p))).length;
  const other = next.length > 0 && same < next.length / 2 && Math.abs(next.length - old.size) > 3;   // a whole other machine
  if (other) selected = new Set();
  shown = null; pasting = null; drag = null; region = null;
  use(Design.from(JSON.parse(state)));
  save();
  // undoing a delete or a cut selects what came back
  if (back && (tool === "select" || tool === "frame") && [...gone.parts.keys()].every((id) => design.parts.has(id))) {
    const ids = [...design.parts.keys()].filter((id) => !gone.parts.has(id));
    if (ids.length) selected = new Set(ids);
  }
  refresh(); showButtons(); inspect();
  if (other) glideTo(() => fit());
}

// ---------- camera ----------
const view = () => { const k = innerWidth >= 2200 ? 1.3 : 1; return { w: innerWidth, h: innerHeight, left: 206 * k, right: 266 * k, top: 110 * k, bottom: 100 * k }; };
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  rig.camera.aspect = innerWidth / innerHeight;
  dirty = true;
}
const EMPTY = { min: [-4, 0, -3], max: [4, 2, 3] };
let glide = null;
let trackpad = (store.get("trackpad") ?? (mac ? "1" : "0")) === "1";   // which one the hint talks about; the first scroll settles it
const looking = () => (trackpad ? "Two fingers turn, a two-finger double tap centers, a pinch zooms, " : "Right-drag turns, double right-click centers, scroll zooms, ") + `${K("W")} ${K("A")} ${K("S")} ${K("D")} fly.`;
// far enough to see the whole machine small, and no farther
function farthest() { const b = design.bounds() ?? EMPTY; return Math.max(60, 7 * Math.hypot(...b.max.map((v, i) => v + 1 - b.min[i]))); }
// move the camera there instead of jumping
function glideTo(set) {
  const from = { yaw: rig.yaw, pitch: rig.pitch, dist: rig.dist, target: rig.target.clone() };
  set();
  const to = { yaw: rig.yaw, pitch: rig.pitch, dist: rig.dist, target: rig.target.clone() };
  Object.assign(rig, { yaw: from.yaw, pitch: from.pitch, dist: from.dist }); rig.target.copy(from.target);
  glide = { from, to, start: performance.now() }; grabbed = null;
}
// Where the camera starts. The adder and the multiplier are built in columns, which line up from the front.
const home = () => Object.assign(rig, ["adder", "multiplier", "marble-counter", "marble-adder"].includes(doc) ? { yaw: 0, pitch: 0.5 } : doc === "gym" || doc === "gates" ? { yaw: 0, pitch: 0.75 } : { yaw: -0.42, pitch: 0.72 });
// It starts low enough and far enough back that the first look shows where the machine is.
const start = () => { home(); fit(); if (doc === "gym" || doc === "gates") return; Object.assign(rig, { pitch: Math.min(world.room.look.pitch ?? 1, design.bounds() ? 0.42 : 0.34), dist: rig.dist * (world.room.look.back ?? 1.3) }); };
let place = [new URLSearchParams(location.search).get("room"), store.get("room")].find((r) => r && Object.hasOwn(ROOMS, r)) ?? "workshop";
function setRoom(r) { if (r === place) return; place = r; store.set("room", r); world.setRoom(r); setFloor(ROOMS[r].floor); glideTo(start); dirty = true; showRooms(); }
function showRooms(open = !$("#rooms").hidden) {
  $("#rooms").hidden = !open; $('[data-act="rooms"]').classList.toggle("is-active", open); $('[data-act="rooms"]').setAttribute("aria-expanded", open);
  for (const b of document.querySelectorAll("[data-room]")) { b.classList.toggle("is-active", b.dataset.room === place); b.setAttribute("aria-checked", b.dataset.room === place); }
}
addEventListener("pointerdown", (e) => { if (!$("#rooms").hidden && !e.target.closest("#rooms, [data-act=rooms]")) showRooms(false); }, true);
// at its closest there are still a few cells around the part
const fit = (ids) => rig.fit((ids?.size ? E.boundsOf(design, ids) : design.bounds()) ?? EMPTY, view(), 18);
// if any of the parts are off screen or behind the panels, back up until they, and `also`, are in view
function reveal(ids, also) {
  const b = E.boundsOf(design, ids), v = view(), give = 40;
  const out = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => screen(i & 1 ? b.max[0] + 1 : b.min[0], i & 2 ? b.max[1] + 1 : b.min[1], i & 4 ? b.max[2] + 1 : b.min[2]))
    .some((p) => p.behind || p.x < v.left - give || p.x > v.w - v.right + give || p.y < v.top - give || p.y > v.h - v.bottom + give);
  if (out) glideTo(() => rig.fit(E.boundsOf(design, [...ids, ...also]), v, rig.dist));
}
// Looking around, panning and zooming all work on the spot under the pointer: it's what you turn
// around, what stays in your fingers, and what you get closer to. It's picked once, and kept for as long
// as the pointer stays there, however long you wait and whatever swings in front of it.
let grabbed = null;   // { at, on, does, x, y, time }
function grab(e, now, does, keep = 200) {
  if (grabbed) {
    const off = Math.hypot(e.x - grabbed.x, e.y - grabbed.y), going = now - grabbed.time < keep;   // or the slide at the end of a gesture
    // turning and zooming both hold the spot still, so one can take over from the other. Panning moves it.
    const same = grabbed.does === does || (grabbed.on && does !== "pan" && grabbed.does !== "pan");
    if (same && off < (going ? 24 : 3) && (going || does !== "pan")) { grabbed.time = now; return; }
  }
  glide = null;
  const { o, v } = ray(e), b = design.bounds(), dir = new THREE.Vector3(...v);
  const mid = (q) => new THREE.Vector3(...q.min.map((n, i) => (n + q.max[i] + 1) / 2));
  // what you see there, a part or the floor. A wall or the sky isn't something to turn around.
  const far = world.touch(rig.camera, dir, E.along(design, o, v, level)) ?? world.floorAt(o, v)?.t;
  let at = far ? dir.multiplyScalar(far).add(rig.camera.position) : selected.size ? mid(E.boundsOf(design, selected)) : b && does === "orbit" ? mid(b) : null;
  if (at && !rig.focus(at)) at = null;
  // or the middle of the view
  grabbed = { at: at ?? rig.target.clone(), on: !!(at && far), does, x: e.x, y: e.y, time: now };
}
function orbit(dx, dy) { rig.orbit(grabbed.at, -dx * 0.006, dy * 0.006); dirty = true; }
function pan(dx, dy) {
  const k = (2 * rig.dist * Math.tan((rig.fov * Math.PI) / 360)) / innerHeight, m = rig.camera.matrixWorld;
  rig.place();
  rig.target.addScaledVector(new THREE.Vector3().setFromMatrixColumn(m, 0), -dx * k).addScaledVector(new THREE.Vector3().setFromMatrixColumn(m, 1), dy * k);
  dirty = true;
}
function zoom(f) {
  const d = Math.min(Math.max(farthest(), rig.dist), Math.max(Math.min(2.5, rig.dist), rig.dist * f)), k = d / rig.dist;
  rig.target.sub(grabbed.at).multiplyScalar(k).add(grabbed.at); rig.dist = d; dirty = true;
}
// WASD fly over the machine, the way the camera faces, and E and Q go up and down
const flying = new Set(), FLY = { w: [0, 0, -1], s: [0, 0, 1], a: [-1, 0, 0], d: [1, 0, 0], e: [0, 1, 0], q: [0, -1, 0] };
let pace = 0;
function fly(sec) {
  const v = new THREE.Vector3();
  for (const k of flying) v.add(new THREE.Vector3(...FLY[k]));
  if (!v.lengthSq()) { pace = 0; return; }
  pace = Math.min(1, pace + sec * 5);
  glide = grabbed = null;
  const low = Math.min(0, rig.target.y);
  rig.target.add(v.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), rig.yaw).multiplyScalar(sec * pace * Math.max(4, rig.dist * 0.75) * (mouse.shift ? 2.5 : 1)));
  rig.target.y = Math.max(low, rig.target.y);
  dirty = true; hoverSoon = true;
}
// bring a spot to the middle of the view, from as far away as it is now
function center(at) { glideTo(() => { rig.focus(at); rig.target.copy(at); }); }
function ray(e) {
  rig.place();
  const v = new THREE.Vector3((e.x / innerWidth) * 2 - 1, 1 - (e.y / innerHeight) * 2, 0.5).unproject(rig.camera).sub(rig.camera.position).normalize();
  return { o: rig.camera.position.toArray(), v: v.toArray() };
}
// the source whose light bulb the pointer is on
function bulb(e) {
  let best = null, near = Math.max(16, 0.26 * rig.cell(innerHeight));
  for (const p of design.parts.values()) if (p.kind === "source" && !(level !== null && p.y > level)) {
    const [x, y, z] = bulbAt(p.y === 0), at = [p.x + 0.5 + x, p.y + y, p.z + 0.5 + z], s = screen(...at), d = Math.hypot(s.x - e.x, s.y - e.y);
    if (d >= near) continue;
    // a sign in front doesn't cover it, but any other part does
    const { o, v } = ray(e), q = E.pick(unsigned(), o, v, level, true);
    if (q?.part && q.part.id !== p.id && q.t < v.reduce((n, k, i) => n + k * (at[i] - o[i]), 0) - 0.3) continue;
    best = p; near = d;
  }
  return best;
}
let bare = null, bareOf = null;
function unsigned() {
  if (bareOf !== design) { bareOf = design; bare = E.remove(design, [...design.parts.values()].filter((p) => p.kind === "label").map((p) => p.id)); }
  return bare;
}
const hit = (e, d = design) => { const { o, v } = ray(e); return E.pick(d, o, v, level); };
// the same for tools that work on what's there: a raised grid doesn't cover the parts below it
const see = (e) => { const { o, v } = ray(e); return E.pick(design, o, v, level, true); };
// Which cell a drag is over, on the level of the cell it started in. It's measured from the exact
// spot that was grabbed, so nothing jumps to another cell before the mouse has really moved.
function slider(e, h, first) {
  const o0 = ray(e), at = [0, 1, 2].map((i) => o0.o[i] + o0.v[i] * h.t), into = (v, c) => Math.min(c + 0.98, Math.max(c + 0.02, v));
  const x0 = into(at[0], first[0]) - at[0], z0 = into(at[2], first[2]) - at[2];
  let going = false;
  return (ev) => {
    going ||= Math.hypot(ev.x - e.x, ev.y - e.y) > 5;
    if (!going) return first;
    const { o, v } = ray(ev), l = E.onLevel(o, v, 0, at[1]);
    return l && [Math.floor(l.x + x0), first[1], Math.floor(l.z + z0)];
  };
}
// the cell on level y the pointer is over
const cellOn = (e, y, h = 0) => { const { o, v } = ray(e); return E.onLevel(o, v, y, h)?.cell ?? null; };
const screen = (x, y, z) => { const p = new THREE.Vector3(x, y, z).project(rig.camera); return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, behind: p.z > 1 }; };
// how far along an axis (0, 1, 2) through point c the pointer is
function along(e, c, axis) {
  const { o, v } = ray(e), w = c.map((q, i) => q - o[i]), b = v[axis], d = w.reduce((s, q, i) => s + q * v[i], 0), den = 1 - b * b;
  return den < 1e-4 ? 0 : (b * d - w[axis]) / den;
}

// ---------- tools ----------
let before = ["select"];   // what was out before the eraser
// the eraser's key or button again goes back to that
function pick(id) { if (id === "erase" && tool === "erase") setTool(...before); else setTool(id); }
function setTool(id, k) {
  if (drag) cancelDrag();
  if (id === "erase" && tool !== "erase") before = [tool, kind];
  tool = id; if (k) kind = k;
  shown = null; pasting = null; turnBy = 0; hoverId = null;
  if (id !== "select" && id !== "frame") { selected = new Set(); region = null; }
  buttons(); hint(); refresh(); inspect(); hover();
}
let lastLevel = null;
function setLevel(l) {
  if (l !== null) lastLevel = Math.max(0, l);
  level = l === null ? null : Math.max(0, l);
  $("#level .num").textContent = level ?? "All";
  $("#level .all").disabled = level === null;
  refresh(); hover();
}
const topLevel = () => Math.max(0, ...[...design.parts.values()].map((p) => p.y));

function placeDir(cell) { return (E.autoDir(design, kind, ...cell, EAST) + turnBy) % 4; }
function placeAt(h, replace) { return replace && h.part ? h.cell : h.next; }
let lastEvery = 8, lastPitch = 0, lastOn = false;   // what the next source, note, and flipper or seesaw starts out as
const newProps = () => (kind === "source" ? { every: lastEvery } : TWO_SIDED.has(kind) ? { on: lastOn } : kind === "note" ? { pitch: lastPitch } : {});

function paint(cells, replace) {
  const c = cells[0], dir = KINDS[kind].turns ? placeDir(c) : 0;
  return E.paint(design, kind, cells, { dir, props: newProps(), replace });
}
// show what a click would do
function hover() {
  if (drag) return;
  const before = shown, hadHover = hoverId;
  shown = null; hoverId = null;
  if (mouse.over && !glide) {
    const h = (pasting || (tool === "place" && !mouse.alt) ? hit : see)(mouse);
    if (pasting && h) shown = { ...pasteAt(h), look: "ghost" };
    else if (tool === "place" && h && !mouse.alt) {
      const c = placeAt(h, mouse.cmd);
      if (c[1] >= 0) shown = { ...paint([c], mouse.cmd), replaced: mouse.cmd && h.part ? [h.part] : [], look: "ghost" };
    } else hoverId = h?.part?.id ?? null;
  }
  if (before || shown || hadHover !== hoverId) refresh();
  const g = !pasting && tool !== "place" && gizmoAt(mouse);
  const light = !g && !pasting && tool === "select" && mouse.over && !glide && bulb(mouse);
  canvas.title = light ? (light.off ? "Turn it on" : "Turn it off") : "";
  canvas.style.cursor = light ? "pointer" : g ? "grab" : pasting || tool === "place" ? "copy"
    : tool === "erase" ? "crosshair" : hoverId ? (selected.has(hoverId) ? "move" : "pointer") : "crosshair";
}
function pasteAt(h) {
  const b = E.boundsOf(pasting.clip, pasting.clip.parts.keys()), pivot = E.pivotOf(b);
  return E.paste(design, pasting.clip, { dx: h.next[0] - pivot[0], dy: h.next[1] - b.min[1], dz: h.next[2] - pivot[1], turns: pasting.turns, mirror: pasting.mirror && E.mirrorOf(b, pasting.mirror.axis), pivot });
}

// each drag is { move(e), up(e) }; `cancel` puts things back
function cancelDrag() { drag?.cancel?.(); drag = null; shown = null; refresh(); hint(); }

// a lift is built up or down from where the stroke starts, however far the mouse goes to the side
function tower(e, first) {
  const c = first.map((v) => v + 0.5), u0 = along(e, c, 1), flat = rig.pitch > 1.2, size = rig.cell(innerHeight), cell = (n) => Math.trunc(n + 0.2 * Math.sign(n));   // the one the mouse is in
  return (ev) => [first[0], Math.max(0, first[1] + Math.max(-60, Math.min(60, cell(flat ? (e.y - ev.y) / size : along(ev, c, 1) - u0)))), first[2]];
}
function startPlace(e) {
  let h = hit(e);
  if (!h) return;
  if (e.altKey) {   // pick up the kind you clicked on
    h = see(e);
    if (h.part) { if (h.part.kind === "source") lastEvery = h.part.every; if (h.part.kind === "note") lastPitch = h.part.pitch; if (TWO_SIDED.has(h.part.kind)) lastOn = h.part.on; setTool("place", h.part.kind); }
    return;
  }
  const replace = e.metaKey || e.ctrlKey, first = placeAt(h, replace), over = kind === "lift" ? tower(e, first) : slider(e, h, first);
  if (first[1] < 0) return;
  let cells = [first];
  // the stroke stays on the level it began on, so it never climbs over what it just laid
  drag = {
    move(ev) {
      const c = over(ev);
      if (!c || Math.hypot(c[0] - first[0], c[2] - first[2]) > 200) return;
      cells = kind === "lift" ? E.stack(first, c[1]) : E.walk(cells, c, ev.shiftKey);
      shown = { ...paint(cells, replace), replaced: [], look: "sel" };
      refresh();
    },
    up() {
      const r = paint(cells, replace);
      const one = r.ids.length === 1 && kind === "label";
      commit(r.design);
      if (kind === "note" && r.ids.length) ring(lastPitch);
      if (one) { setTool("select"); selected = new Set(r.ids); refresh(); inspect(); $("#inspect input")?.focus(); }
    },
  };
  drag.move(e);
}

function startSelect(e) {
  const g = gizmoAt(e);
  if (g) return g.start(e);
  const h = see(e), light = !e.shiftKey && bulb(e);
  if (!h) return;
  if (light) { drag = { move() {}, up() { toggle(light.id); } }; return; }
  const add = e.shiftKey && !e.altKey, sub = e.shiftKey && e.altKey;
  if (h.part && selected.has(h.part.id) && !e.shiftKey) return startMove(e, h);
  const base = add || sub ? new Set(selected) : new Set(), a = h.cell, over = slider(e, h, a);
  let moved = false, box = null;
  const keep = { selected, region };
  drag = {
    move(ev) {
      const c = over(ev);
      if (!c) return;
      if (!moved && c[0] === a[0] && c[2] === a[2] && Math.hypot(ev.x - e.x, ev.y - e.y) < 6) return;
      moved = true;
      // over a part lower than where the drag began, the box ends at that part
      const low = see(ev)?.part;
      box = E.boxFrom(design, [a, low && low.y < a[1] ? [low.x, low.y, low.z] : c], level);
      choose(E.idsInBox(design, box, level), base, sub);
      region = { ...box, base, sub };
      refresh();
    },
    up() {
      if (!moved) {
        region = null;
        const id = h.part?.id;
        if (clickable(h.part) && !add && !sub) { press(id); selected = new Set(); refresh(); return inspect(); }
        if (add || sub) { if (id) { selected = new Set(selected); if (!selected.delete(id) && add) selected.add(id); } }
        else { selected = new Set(id ? [id] : []); if (h.part?.kind === "note") ring(h.part.pitch); }
      } else if (!selected.size) region = null;
      refresh(); inspect();
    },
    cancel() { ({ selected, region } = keep); },
  };
}
function choose(ids, base, sub) {
  selected = new Set(base);
  for (const id of ids) if (sub) selected.delete(id); else selected.add(id);
}

function startFrame(e) {
  const g = gizmoAt(e);
  if (g) return g.start(e);
  const h = see(e);
  if (h?.part && selected.has(h.part.id) && !e.shiftKey) return startMove(e, h);
  const add = e.shiftKey && !e.altKey, sub = e.shiftKey && e.altKey, base = add || sub ? new Set(selected) : new Set(), keep = selected;
  const spots = [...design.parts.values()].filter((p) => level === null || p.y <= level).map((p) => [p.id, screen(p.x + 0.5, p.y + (E.HEIGHT[p.kind] ?? 1) / 2, p.z + 0.5)]);
  let moved = false;
  region = null;
  drag = {
    move(ev) {
      if (!moved && Math.hypot(ev.x - e.x, ev.y - e.y) < 5) return;
      moved = true;
      const x0 = Math.min(e.x, ev.x), x1 = Math.max(e.x, ev.x), y0 = Math.min(e.y, ev.y), y1 = Math.max(e.y, ev.y);
      drag.frame = { x0, y0, x1, y1 };
      choose(spots.filter(([, s]) => !s.behind && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1).map(([id]) => id), base, sub);
      refresh();
    },
    up() {
      if (!moved) choose(h?.part ? [h.part.id] : [], base, sub);
      refresh(); inspect();
    },
    cancel() { selected = keep; },
  };
}

// preview a move, turn or mirror of the selection, and keep it on release
function shifting(e, offset, copyable = true) {
  const ids = [...selected], keep = region, b = E.boundsOf(design, ids), pivot = E.pivotOf(b), was = carried();
  let T = null, copy = false;
  drag = {
    move(ev) {
      const o = offset(ev);
      if (!o) return;
      T = { dx: 0, dy: 0, dz: 0, turns: 0, ...o, pivot };
      T.dy = Math.max(T.dy, -b.min[1]);
      copy = copyable && ev.altKey;
      const still = !T.dx && !T.dy && !T.dz && !(T.turns % 4);
      shown = still ? null : { ...(copy ? E.transform(design, ids, T, true) : E.transform(was.from, ids, [...was.moves, T])), look: "sel" };
      region = still || !keep ? keep : null;
      drag.box = shown ? E.boundsOf(shown.design, shown.ids) : null;
      refresh(); hint();
    },
    up() { if (shown) { region = null; const { replaced } = shown; commit(shown.design, shown.ids); if (!copy) carry(was, T, replaced); } else { refresh(); inspect(); } hint(); },
    cancel() { region = keep; },
    shifting: true,
  };
  drag.move(e);
}
function startMove(e, h) {
  const y = h.part.y, { o, v } = ray(e), at = h.t, hy = o[1] + v[1] * at - y;   // slide on the plane you grabbed it at
  const spot = (ev) => { const r = ray(ev), l = E.onLevel(r.o, r.v, y, hy); return l && [r.o[0] + r.v[0] * l.t, r.o[2] + r.v[2] * l.t]; };
  const from = spot(e) ?? [h.cell[0], h.cell[2]], id = h.part.id;
  let moved = false;
  shifting(e, (ev) => {
    if (Math.hypot(ev.x - e.x, ev.y - e.y) > 4) moved = true;
    const p = spot(ev);
    return p && moved ? { dx: Math.round(p[0] - from[0]), dz: Math.round(p[1] - from[1]) } : {};
  });
  const up = drag.up;
  // a plain click on one of several selected parts picks just that one
  drag.up = () => { if (!moved && h.part.kind === "note") ring(h.part.pitch); if (!moved && selected.size > 1) { selected = new Set([id]); region = null; } up(); };
}

function cordAt(e) {
  for (const [k, c] of world.cords) for (let i = 1; i < c.points.length; i++) {
    const p = screen(...c.points[i - 1].toArray()), q = screen(...c.points[i].toArray());
    const dx = q.x - p.x, dy = q.y - p.y, u = Math.min(1, Math.max(0, ((e.x - p.x) * dx + (e.y - p.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(e.x - p.x - dx * u, e.y - p.y - dy * u) < 7) return { k, ...c };
  }
  return null;
}
function startErase(e) {
  // parts are looked up in the design as it was, so a stroke never digs into what's behind
  const gone = new Set(), cut = new Set();
  const make = () => { const d = E.remove(design, gone); d.cords = d.cords.filter(([a, b]) => !cut.has(a + "-" + b)); return d; };
  let last = e;
  drag = {
    move(ev) {
      const n = Math.max(1, Math.ceil(Math.hypot(ev.x - last.x, ev.y - last.y) / 8));
      for (let i = 1; i <= n; i++) {
        const p = { x: last.x + ((ev.x - last.x) * i) / n, y: last.y + ((ev.y - last.y) * i) / n };
        const c = cordAt(p), h = see(p)?.part;
        if (c) cut.add(c.k); else if (h) gone.add(h.id);
      }
      last = ev;
      shown = { design: make(), ids: [], replaced: [...gone].map((id) => design.parts.get(id)), look: "sel" };
      refresh();
    },
    up() { hoverId = null; if (gone.size || cut.size) commit(make()); },
  };
  drag.move(e);
}

// ---------- handles on the selection ----------
// Arrows move it along one axis, the curved arrow turns it either way, and the dots resize the box. They're
// drawn at a constant size on screen, on the sides facing the camera.
const panels = () => [...document.querySelectorAll(".mc-head, .mc-rail, .mc-top, .mc-inspect, .mc-level, .mc-bar, mike-footer a, mike-footer span")].map((el) => el.getBoundingClientRect()).filter((r) => r.width);
function gizmo() {
  if ((tool !== "select" && tool !== "frame") || !selected.size || pasting) return [];
  const moving = drag?.box, b = moving ?? E.boundsOf(viewDesign(), shown?.ids ?? selected);
  if (!b || (drag && !drag.shifting && !drag.grip)) return [];
  const rects = panels(), clear = (p) => p.x > 8 && p.y > 8 && p.x < innerWidth - 8 && p.y < innerHeight - 8 && !rects.some((q) => p.x > q.left - 8 && p.x < q.right + 8 && p.y > q.top - 8 && p.y < q.bottom + 8);
  const firstClear = (places) => places.find((ps) => ps.every(clear)) ?? places[0];
  const out = [], r = region ?? b, lo = r.min.map((v, i) => Math.min(v, b.min[i])), hi = r.max.map((v, i) => Math.max(v, b.max[i]) + 1);
  const mid = lo.map((v, i) => (v + hi[i]) / 2), cam = rig.camera.position.toArray(), px = (rig.camera.position.distanceTo(new THREE.Vector3(...mid)) * 2 * Math.tan((rig.camera.fov * Math.PI) / 360)) / innerHeight;
  [0, 1, 2].forEach((axis) => {
    const s = axis === 1 || cam[axis] > mid[axis] ? 1 : -1, face = [...mid];
    face[axis] = s > 0 ? hi[axis] : lo[axis];
    const from = [...face];
    // it slides back over the parts if it would end up under a panel or off the window
    const long = hi[axis] - lo[axis] + px * 76, place = (back) => [18, 58].map((n) => { const q = [...face]; q[axis] += s * (px * n - back); return screen(...q); });
    const [a, z] = firstClear(Array.from({ length: 25 }, (_, i) => place((long * i) / 24)));
    out.push({
      type: "arrow", axis, a, b: z,
      start(e) {
        const u0 = along(e, from, axis);
        shifting(e, (ev) => ({ [["dx", "dy", "dz"][axis]]: Math.round(along(ev, from, axis) - u0) }));
        drag.grip = "arrow" + axis;
      },
    });
  });
  // turning: an arc on the ground at the corner nearest the camera
  const nx = cam[0] > mid[0] ? 1 : -1, nz = cam[2] > mid[2] ? 1 : -1, out2 = px * 34;
  const arcAt = (sx, sz, k) => {
    const x = sx * ((hi[0] - lo[0]) / 2 + out2 * 0.7) * k, z = sz * ((hi[2] - lo[2]) / 2 + out2 * 0.7) * k, ang = Math.atan2(z, x), rad = Math.hypot(x, z), w = Math.min(0.6, out2 / rad), pts = [];
    for (let i = 0; i <= 12; i++) { const q = ang - w + (2 * w * i) / 12; pts.push(screen(mid[0] + rad * Math.cos(q), lo[1], mid[2] + rad * Math.sin(q))); }
    pts.turn = 2 * w;
    return pts;
  };
  // another corner if that one's under a panel, or closer in if they all are
  const pts = firstClear([1, 0.75, 0.5].flatMap((k) => [[nx, nz], [nx, -nz], [-nx, nz], [-nx, -nz]].map(([x, z]) => arcAt(x, z, k))));
  out.push({
    type: "spin", pts, at: pts[6],
    start(e) {
      // it follows the pointer around the middle of the selection: a quarter of the way around is a quarter turn
      const p = pts[0], q = pts.at(-1), angle = (ev) => { const r = ray(ev), g = E.onLevel(r.o, r.v, 0, lo[1]); return g && Math.atan2(g.z - mid[2], g.x - mid[0]); };
      // (around a big selection that's a long way to drag, so the first quarter comes after 70 px at most)
      let moved = false, last = angle(e), sum = 0;
      const wide = pts.slice(1).reduce((n, b, i) => n + Math.hypot(b.x - pts[i].x, b.y - pts[i].y), 0) / pts.turn;   // px per radian
      shifting(e, (ev) => {
        if (Math.hypot(ev.x - e.x, ev.y - e.y) > 5) moved = true;
        const a = angle(ev);
        if (a !== null) { const by = a - (last ?? a); sum += by - 2 * Math.PI * Math.round(by / (2 * Math.PI)); last = a; }
        const n = Math.round(sum / (Math.PI / 2));
        return { turns: !moved ? 0 : n || (Math.abs(sum) * wide > 70 ? Math.sign(sum) : 0) };
      });
      drag.grip = "spin";
      const up = drag.up;
      drag.up = () => (moved ? up() : ((drag = null), turnSelection(Math.hypot(e.x - p.x, e.y - p.y) < Math.hypot(e.x - q.x, e.y - q.y) ? -1 : 1)));   // a click turns it toward the head it's on
    },
  });
  if (region && !moving) for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
    if (axis !== 1 && s !== (cam[axis] > mid[axis] ? 1 : -1) && drag?.grip !== "grip" + axis + s) continue;   // the far sides would only get in the way
    const f = [0, 1, 2].map((i) => (region.min[i] + region.max[i] + 1) / 2);
    f[axis] = s > 0 ? region.max[axis] + 1 : region.min[axis];
    // the middle of the side, or another spot on it if that's under a panel
    const [u, v] = [0, 1, 2].filter((i) => i !== axis), spots = [0, -0.25, 0.25, -0.45, 0.45];
    const on = (p, q) => { const c = [...f]; c[u] += p * (region.max[u] + 1 - region.min[u]); c[v] += q * (region.max[v] + 1 - region.min[v]); return [screen(...c)]; };
    const [at] = firstClear(spots.flatMap((p) => spots.map((q) => on(p, q))));
    out.push({
      type: "grip", id: "grip" + axis + s, at,
      start(e) {
        const keep = { selected, region }, box = { min: [...region.min], max: [...region.max] }, u0 = along(e, f, axis), first = s > 0 ? box.max[axis] : box.min[axis];
        drag = {
          grip: "grip" + axis + s,
          move(ev) {
            const n = first + Math.round(along(ev, f, axis) - u0);
            const min = [...box.min], max = [...box.max];
            if (s > 0) max[axis] = Math.max(n, min[axis]); else min[axis] = Math.max(axis === 1 ? 0 : -Infinity, Math.min(n, max[axis]));
            region = { ...region, min, max };
            choose(E.idsInBox(design, region, level), region.base, region.sub);
            refresh();
          },
          up() { if (!selected.size) region = null; refresh(); inspect(); },
          cancel() { ({ selected, region } = keep); },
        };
      },
    });
  }
  // a jump pad's landing cell
  const p = selected.size === 1 && !shown && design.parts.get([...selected][0]);
  if (p?.kind === "pad" && (!drag || drag.grip === "aim")) out.push(aimHandle(p));
  return out;
}
function aimHandle(p) {
  const c = [p.x + p.tx, p.y + p.ty, p.z + p.tz], ring = [];
  for (let i = 0; i < 24; i++) ring.push(screen(c[0] + 0.5 + 0.55 * Math.cos((i / 12) * Math.PI), c[1] + 0.06, c[2] + 0.5 + 0.55 * Math.sin((i / 12) * Math.PI)));
  return {
    type: "aim", ring, at: screen(c[0] + 0.5, c[1] + 0.06, c[2] + 0.5),
    start(e) {
      const before = design;
      const aim = (cell) => { const d = E.clone(before), q = d.parts.get(p.id); return cell && d.aim(q, ...cell) ? d : null; };
      let next = null, moved = false;
      drag = {
        grip: "aim",
        move(ev) {
          if (!moved && Math.hypot(ev.x - e.x, ev.y - e.y) < 4) return;
          moved = true;
          const h = hit(ev, before);
          // onto a part: land in it. Otherwise stay at this height.
          const d = aim(h?.part && h.part.id !== p.id ? h.cell : cellOn(ev, c[1]));
          if (d) { next = d; design = d; refresh(); }
        },
        up() { design = before; if (next) commit(next, [p.id]); else refresh(); },
        cancel() { design = before; },
      };
    },
  };
}
const near = (e, p, r) => Math.hypot(e.x - p.x, e.y - p.y) <= r;
function gizmoAt(e) {
  const gs = gizmo();
  const seg = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, u = Math.min(1, Math.max(0, ((e.x - a.x) * dx + (e.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(e.x - a.x - dx * u, e.y - a.y - dy * u); };
  return gs.find((g) => g.type === "aim" && near(e, g.at, 16)) ?? gs.find((g) => g.type === "grip" && near(e, g.at, 10)) ?? gs.find((g) => g.type === "arrow" && (seg(g.a, g.b) < 9 || near(e, g.b, 13)))
    ?? gs.find((g) => g.type === "spin" && g.pts.some((p, i) => i && seg(g.pts[i - 1], p) < 10));
}

// ---------- drawing the handles, boxes and frames ----------
const pt = (p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
function boxEdges(min, max, cls, pad = 0) {
  const c = (i) => screen((i & 1 ? max[0] + 1 + pad : min[0] - pad), (i & 2 ? max[1] + 1 + pad : min[1] - pad), (i & 4 ? max[2] + 1 + pad : min[2] - pad));
  const p = [...Array(8).keys()].map(c);
  if (p.some((q) => q.behind)) return "";
  return `<path class="edge ${cls}" d="${[[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].map(([a, b]) => `M${pt(p[a])}L${pt(p[b])}`).join("")}"/>`;
}
function drawOver() {
  let s = "";
  const hot = drag?.grip ?? (() => { const g = !drag && mouse.over && gizmoAt(mouse); return g && (g.type === "arrow" ? "arrow" + g.axis : g.id ?? g.type); })();
  if (region) s += boxEdges(region.min, region.max, "");
  else if (selected.size && !shown) { const b = E.boundsOf(design, selected); if (b) s += boxEdges(b.min, b.max, ""); }
  if (selected.size && !shown && !drag) { const b = E.boundsOf(design, selected); if (b) s += dropLine(b, { design, ids: selected }); }
  if (selected.size && !shown) for (const p of covering()) s += boxEdges([p.x, p.y, p.z], [p.x, p.y, p.z], "swap", 0.02);
  if (shown) {
    const b = E.boundsOf(shown.design, shown.ids);
    if (b) s += boxEdges(b.min, b.max, "cell");
    if (tool !== "erase") for (const p of shown.replaced ?? []) s += boxEdges([p.x, p.y, p.z], [p.x, p.y, p.z], "swap", 0.02);
    if (b && (tool === "place" || pasting || drag?.shifting)) s += dropLine(b, shown);
  } else if (hoverId && !drag && (tool === "select" || tool === "frame") && !selected.has(hoverId)) {
    const p = design.parts.get(hoverId);
    if (p) s += boxEdges([p.x, p.y, p.z], [p.x, p.y, p.z], "cell");
  }
  if (drag?.frame) { const f = drag.frame; s += `<rect class="frame" x="${f.x0}" y="${f.y0}" width="${f.x1 - f.x0}" height="${f.y1 - f.y0}"/>`; }
  if (tool === "erase" && !drag && mouse.over) { const c = cordAt(mouse); if (c) s += `<path class="cut" d="M${c.points.map((p) => pt(screen(...p.toArray()))).join("L")}"/>`; }
  for (const g of gizmo()) {
    if (g.type === "arrow") {
      const id = "arrow" + g.axis, dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, n = Math.hypot(dx, dy);
      if (n < 9) continue;   // pointing straight at you
      const ux = dx / n, uy = dy / n, q = (f, w) => `${(g.b.x + ux * f - uy * w).toFixed(1)},${(g.b.y + uy * f + ux * w).toFixed(1)}`;
      s += `<g class="ax-${"xyz"[g.axis]} ${hot === id ? "on" : ""}"><line class="shaft" x1="${g.a.x}" y1="${g.a.y}" x2="${g.b.x}" y2="${g.b.y}"/><path d="M${q(13, 0)}L${q(-3, 8)}L${q(-3, -8)}Z" stroke="none"/></g>`;
    } else if (g.type === "spin") {
      const tip = (a, b) => {   // a head on each end: it turns both ways
        const n = Math.hypot(a.x - b.x, a.y - b.y) || 1, ux = (a.x - b.x) / n, uy = (a.y - b.y) / n;
        const q = (f, w) => `${(a.x + ux * f - uy * w).toFixed(1)},${(a.y + uy * f + ux * w).toFixed(1)}`;
        return `M${q(12, 0)}L${q(-2, 8)}L${q(-2, -8)}Z`;
      };
      s += `<g class="${hot === "spin" ? "on" : ""}"><path class="spin" d="M${g.pts.map(pt).join("L")}"/><path class="spin-tip" d="${tip(g.pts.at(-1), g.pts.at(-3))}${tip(g.pts[0], g.pts[2])}"/></g>`;
    } else if (g.type === "grip") s += `<rect class="grip ${hot === g.id ? "on" : ""}" x="${g.at.x - 5}" y="${g.at.y - 5}" width="10" height="10" rx="2"/>`;
    else if (g.type === "aim") s += `<path class="aim ${hot === "aim" ? "on" : ""}" d="M${g.ring.map(pt).join("L")}Z"/>`;
  }
  over.innerHTML = s;
}

// how high something is: lines from its corners straight down to its footprint on the floor, or on
// whatever is under it, and its level
function dropLine(b, { design: d, ids }) {
  if (!b.min[1]) return "";
  const mine = new Set(ids);
  let y = 0;
  for (const p of d.parts.values()) if (!mine.has(p.id) && p.y < b.min[1] && E.inBox(p, { min: [b.min[0], 0, b.min[2]], max: [b.max[0], b.min[1], b.max[2]] })) y = Math.max(y, p.y + (E.HEIGHT[p.kind] ?? 1));
  const c = [[b.min[0], b.min[2]], [b.max[0] + 1, b.min[2]], [b.max[0] + 1, b.max[2] + 1], [b.min[0], b.max[2] + 1]];
  const low = c.map(([x, z]) => screen(x, y, z)), top = c.map(([x, z]) => screen(x, b.min[1], z));
  if ([...low, ...top].some((p) => p.behind)) return "";
  const at = top.reduce((a, p) => (p.x > a.x ? p : a)), text = `y-level ${b.min[1]}`;
  return `<path class="drop" d="M${low.map(pt).join("L")}Z${low.map((p, i) => `M${pt(p)}L${pt(top[i])}`).join("")}"/>`
    + `<g class="tag" transform="translate(${at.x + 10},${at.y - 10})"><rect width="${text.length * 6.6 + 14}" height="21" rx="6"/><text x="7" y="15">${text}</text></g>`;
}

// ---------- commands ----------
const canEditSel = () => selected.size > 0;
function apply(T) {
  if (!canEditSel()) return;
  const b = E.boundsOf(design, selected);
  if (T.dy) T.dy = Math.max(T.dy, -b.min[1]);
  const was = carried(), one = { pivot: E.pivotOf(b), ...T }, r = E.transform(was.from, selected, [...was.moves, one]);
  region = null;
  commit(r.design, r.ids);
  carry(was, one, r.replaced);
}
// While the same parts stay selected, every move is worked out again from before the first one. So
// parts they pass over come back, and only the ones they're left on top of are replaced.
let load = null;
const carried = () => (load && load.now === history.now && load.ids === [...selected].sort().join() ? load : { from: design, moves: [] });
function carry(was, T, replaced) {
  load = { from: was.from, moves: [...was.moves, T], replaced, now: history.now, ids: [...selected].sort().join() };
  hint(); dirty = true;
}
const covering = () => (selected.size && !shown ? carried().replaced ?? [] : shown?.look === "sel" || pasting ? shown?.replaced ?? [] : []);
// turning again goes around the same cell, so four turns always come back
let spin = { key: "", pivot: null };
function turnSelection(n) {
  const b = E.boundsOf(design, selected), key = JSON.stringify([[...selected], b]);
  const pivot = spin.key === key ? spin.pivot : E.pivotOf(b);
  apply({ turns: n, pivot });
  spin = { key: JSON.stringify([[...selected], E.boundsOf(design, selected)]), pivot };
}
function turn(n) {
  if (pasting) pasting.turns += n;
  else if (tool === "place") turnBy = (turnBy + n + 4) % 4;
  else if (selected.size) return turnSelection(n);
  else if (hoverId) { const id = hoverId; const r = E.transform(design, [id], { turns: n, pivot: E.pivotOf(E.boundsOf(design, [id])) }); return commit(r.design); }
  hover();
}
// left to right as you're looking at it
function mirror() {
  const axis = Math.round(rig.yaw / (Math.PI / 2)) % 2 ? 2 : 0;
  if (pasting) {
    // it was turned after mirroring, so mirroring again on screen undoes the turn the other way
    pasting.turns = -pasting.turns + (axis ? 2 : 0); pasting.mirror = pasting.mirror ? null : { axis: 0 };
    hover();
  } else if (selected.size) apply({ mirror: E.mirrorOf(E.boundsOf(design, selected), axis) });
}
function copy() {
  if (!selected.size) return toast("Select some parts to copy");
  clip = E.copyOut(design, selected);
  store.set("clip", JSON.stringify(clip));
  toast(`Copied ${count(selected.size)}`);
  return true;
}
const count = (n) => (n === 1 ? "1 part" : `${n} parts`);
function cut() {
  if (!selected.size) return toast("Select some parts to cut");
  if (copy()) { const n = selected.size; erase(); toast(`Cut ${count(n)}`); }
}
function startPaste() {
  const saved = store.get("clip");
  if (saved) try { clip = Design.from(JSON.parse(saved)); } catch {}   // copied here or in another tab
  if (!clip?.parts.size) return toast("Nothing copied yet");
  setTool("select");
  selected = new Set(); region = null;
  pasting = { clip, turns: 0, mirror: null, last: null };
  hint(); inspect(); refresh(); hover();
}
// a copy beside the original, in the first free spot to the right as you're looking at it
function duplicate() {
  if (!selected.size) return toast("Select some parts to duplicate");
  const b = E.boundsOf(design, selected), q = ((Math.round(rig.yaw / (Math.PI / 2)) % 4) + 4) % 4, [x, z] = [[1, 0], [0, -1], [-1, 0], [0, 1]][q];
  let n = (x ? b.max[0] - b.min[0] : b.max[2] - b.min[2]) + 1, r;
  do { r = E.transform(design, selected, { dx: x * n, dz: z * n }, true); n++; } while (r.replaced.length);
  const from = [...selected];
  region = null;
  commit(r.design, r.ids);
  reveal(r.ids, from);
}
function erase() { if (selected.size) { const d = E.remove(design, selected); selected = new Set(); region = null; commit(d); } }
function selectAll() { setTool("select"); selected = new Set(design.parts.keys()); region = null; refresh(); inspect(); }
function escape() {
  if (drag) return cancelDrag();
  if (!$("#rooms").hidden) return showRooms(false);
  if (pasting) { if (pasting.last) selected = new Set(pasting.last); pasting = null; shown = null; refresh(); inspect(); return hover(); }
  if (tool !== "select") return setTool("select");
  selected = new Set(); region = null; refresh(); inspect();
}
// Turn a source on or off. One that drops a single marble at the start does it again from the start.
function toggle(id) {
  const d = E.clone(design), p = d.parts.get(id), over = ended();
  if (p.off) delete p.off; else p.off = true;
  commit(d); sound("switch");
  if (p.every === "once") { rewind(); sim.step(); t = 0; if (over) playing = true; }
}
// throw a switch (older machines have them). If everything had come to rest, it happens right now and not at the end of a beat.
function press(id) {
  if (sim.done) t = 1;
  sim.press(id); sound("switch"); dirty = true;
  if (!playing) toast("Paused. Its cord waits until you press play");
}
const clickable = (p) => p?.kind === "switch";
// a machine with a switch is never over: it waits for the next click
const ended = () => { if (!sim.done) return false; for (const p of design.parts.values()) if (clickable(p)) return false; return true; };
function flip(id) {
  const d = E.clone(design), p = d.parts.get(id);
  p.dir = opposite(p.dir); p.on = !p.on;   // the same part, turned over
  // a finished machine still shows its answer; changing the start takes it back to the start
  if (ended()) { rewind(); t = 1; playing = false; toast("Back at the start"); }
  commit(d);
}
// the other side up, still open the same way: what's about to be placed, or what's selected
function recolor(on) {
  if (tool === "place") { if (TWO_SIDED.has(kind)) { lastOn = !lastOn; hover(); } return; }
  const d = E.clone(design), two = [...selected].map((id) => d.parts.get(id)).filter((p) => TWO_SIDED.has(p.kind) || p.kind === "lamp");
  if (!two.length) return;
  for (const p of two) p.on = on ?? !p.on;
  if (two.length === 1 && two[0].kind !== "lamp") lastOn = two[0].on;
  if (ended()) { rewind(); t = 1; playing = false; toast("Back at the start"); }
  commit(d);
}
function setProps(id, props) { const d = E.clone(design); Object.assign(d.parts.get(id), props); commit(d); }

let toastTimer = 0;
function toast(s, ms = 1800) { const el = $("#toast"); el.textContent = s; el.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("on"), ms); }

// ---------- panels ----------
const thumbs = {};
const tip = (name, key, does) => `${name}${key ? ` (${key})` : ""}${does ? `: ${does}` : ""}`;
const ico = (act, icon, label, key, does, cls = "") => `<button class="mc-ico ${cls}" data-act="${act}" data-tooltip="${tip(label, key, does)}" aria-label="${label}">${ICON[icon]}</button>`;
const shiftZ = mac ? "⇧⌘Z" : "Ctrl Shift Z";
function build() {
  $("#examples").innerHTML = [...EXAMPLES, ...OLD_EXAMPLES, SHARED].map((x) => `<button data-example="${x.id}" data-tooltip="${x.name}: ${x.tip}">${x.name}</button>`).join("");
  $("#rail").innerHTML = `<div class="mc-group">${TOOLS.map((x) => `<button class="mc-tool" data-tool="${x.id}" data-tooltip="${tip(x.name, x.key, x.tip)}">${ICON[x.id]}<span>${x.name}</span><span class="k">${x.key}</span></button>`).join("")}</div>`
    + `<div class="mc-group">${PARTS.map((p) => `<button class="mc-tool" data-kind="${p.kind}" data-tooltip="${tip(p.name, p.key, p.does)}"><img src="${thumbs[p.kind]}" alt=""><span>${p.name}</span><span class="k">${p.key}</span></button>`).join("")}</div>`;
  $("#top").innerHTML = `<div class="mc-group">${ico("undo", "undo", "Undo", CMD + "Z")}${ico("redo", "redo", "Redo", shiftZ)}</div>`
    + `<div class="mc-group">${ico("fit", "fit", "Fit", "F", "bring the selection, or the whole machine, into view")}${ico("top", "top", "Top View", "T", "look straight down, and back")}${ico("rooms", "room", "Room", "", "where the machine stands")}</div>`
    + `<div class="mc-group">${ico("share", "share", "Copy Link", "", "a link that opens this machine")}${ico("mute", "sound", "Sound", "")}</div>`;
  $("#rooms").innerHTML = Object.entries(ROOMS).map(([id, r]) => `<button role="menuitemradio" data-room="${id}"><img src="rooms/${id}.webp" alt="" width="64" height="40">${r.name}</button>`).join("");
  $("#level").innerHTML = `<span class="name">Y-level</span>${ico("levelup", "up", "Y-level Up", "]", "raise the grid you build on")}<span class="num">All</span>${ico("leveldown", "down", "Y-level Down", "[", "lower the grid and fade what's above it")}<button class="mc-ico all" data-act="levelall" data-tooltip="Show every y-level (\\)">Show all</button>`;
  $("#bar").innerHTML = `<div class="mc-group">${ico("back", "back", "Back One Beat", ",", "put every marble back where it was")}${ico("play", "pause", "Pause", "Space")}${ico("step", "step", "Step", ".", "move every marble one cell")}</div>`
    + `<div class="mc-group">${ico("slower", "slower", "Slower", "-")}<span class="speed" data-tooltip="How many cells a marble moves in a second"></span>${ico("faster", "faster", "Faster", "=")}</div>`
    + `<div class="mc-group">${ico("restart", "restart", "Restart", "Backspace", "clear the marbles and put everything back")}${ico("about", "about", "About", "?")}</div>`;
  $('#bar [data-act="restart"]').dataset.tooltip = "Restart (N): clear the marbles and put everything back";
  $("#about").innerHTML = "";
}
function buttons() {
  for (const b of document.querySelectorAll("[data-tool]")) b.classList.toggle("is-active", b.dataset.tool === tool);
  for (const b of document.querySelectorAll("[data-kind]")) b.classList.toggle("is-active", tool === "place" && b.dataset.kind === kind);
}
// Every machine along the top is its own document, with its own undo and its own place in storage. So
// opening one never touches another, and changes to an example are still there when you come back.
const SHARED = { id: "shared", name: "Shared", tip: "the machine from the last link you opened", hint: "" };
const EMPTY_JSON = JSON.stringify(new Design()), histories = {};
let doc = "marble-counter", about = null;   // the machine that's open, and the one its hint is about (it may have been changed a little)
const original = (id) => EXAMPLES.find((x) => x.id === id)?.json ?? EMPTY_JSON;
const read = (s) => { try { return s ? JSON.stringify(Design.from(JSON.parse(s))) : null; } catch { return null; } };
const historyOf = (id) => (histories[id] ??= new E.History(read(store.get("doc:" + id)) ?? original(id)));
// an example that hasn't been changed isn't stored, so it stays up to date
const save = (id = doc) => { const s = historyOf(id).now; store.set("doc:" + id, s === original(id) ? "" : s); };
const alike = (json, x) => { const have = new Set(JSON.parse(json).p.map((p) => p.slice(1, 5).join())), p = JSON.parse(x.json).p; return p.length > 0 && p.filter((q) => have.has(q.slice(1, 5).join())).length > p.length * 0.7; };
function showButtons() {
  $('[data-act="undo"]').disabled = !history.past.length;
  $('[data-act="redo"]').disabled = !history.future.length;
  const x = EXAMPLES.find((q) => q.id === doc), reset = $('[data-act="reset"]');
  about = x && alike(history.now, x) ? doc : null;
  reset.hidden = !x || doc === "yours" || history.now === x.json;
  if (x) reset.dataset.tooltip = `Put the ${x.name} back the way it came. Undo brings your changes back`;
  for (const o of OLD_EXAMPLES) $(`[data-example="${o.id}"]`).hidden = doc !== o.id && !store.get("doc:" + o.id);
  $('[data-example="shared"]').hidden = doc !== "shared" && historyOf("shared").now === EMPTY_JSON;
  for (const b of document.querySelectorAll("[data-example]")) b.classList.toggle("is-active", b.dataset.example === doc);
  hint();
}
function showPlay() {
  $('[data-act="back"]').disabled = !past.length && t <= 0;
  const b = $('[data-act="play"]'), over = ended(), on = playing && !over;
  if (b.dataset.on === String(on)) return;
  b.dataset.on = on; b.innerHTML = ICON[on ? "pause" : "play"]; b.setAttribute("aria-label", on ? "Pause" : "Play");
  b.dataset.tooltip = `${on ? "Pause" : "Play"} (Space)`;
  hint();
}
const K = (s) => `<kbd>${s}</kbd>`;
function hint() {
  let s;
  if (drag?.grip === "aim") s = `Drag the ring to the cell where marbles should land, or onto a part to land in it. ${K("Esc")} puts it back.`;
  else if (drag?.grip === "spin") s = `Drag along the arrow, either way, to turn it a quarter at a time. ${K("Esc")} puts it back.`;
  else if (drag?.shifting) s = `Hold ${K(mac ? "⌥" : "Alt")} to leave a copy behind. ${K("Esc")} puts it back.`;
  else if (pasting) s = `Click to place it, as many times as you like. ${K("R")} turns, ${K("M")} mirrors, ${K("Esc")} finishes.`;
  else if (tool === "place") s = `${PART[kind].does}<br>${KINDS[kind].turns ? `${K("R")} turns. ` : ""}${TWO_SIDED.has(kind) ? `${K("C")} changes the color it starts with. ` : ""}${K("Shift")} keeps a stroke straight. ${K(CMD.trim())} replaces the part you point at. ${K(mac ? "⌥" : "Alt")} click picks up its kind.`;
  else if (tool === "erase") s = "Click or drag over parts to remove them.";
  else if (covering().length) s = `This covers ${count(covering().length)}. Move it off and they come back; leave it here and they're replaced.`;
  else if (selected.size) s = `Drag it, or pull an arrow. Arrow keys nudge it too, and ${K("Shift")} ${K("↑")} ${K("↓")} raise and lower it.${region ? " The white dots resize the box." : ""}<br>${K("R")} turns, ${K("M")} mirrors, ${K(CMD + "D")} duplicates, ${K(CMD + "C")} ${K(CMD + "X")} ${K(CMD + "V")} copy, cut and paste, ${K("Delete")} removes.`;
  else {
    const x = EXAMPLES.find((q) => q.id === about);
    s = !design?.parts.size ? `Pick Source and click to place one a few y-levels up (${K("]")} raises the grid), then drag track under it.<br>`
      : `${x?.hint ? x.hint + "<br>" : ""}${sim?.done && sim.nextId > 1 && ended() ? `Finished. ${K("Space")} runs it again. ` : "Drag to select. "}`;
    s += looking();
  }
  const el = $("#hint");
  if (el.innerHTML !== s) el.innerHTML = s;
}
for (const on of ["pointerover", "pointerleave"]) $("#inspect").addEventListener(on, (e) => {
  const k = on === "pointerover" && e.target.closest("[data-pitch]"), p = design.parts.get([...selected][0]), out = $("#pitch-name");
  if (out && p) out.textContent = noteName(k ? +k.dataset.pitch : p.pitch);
});
function inspect() {
  const el = $("#inspect");
  // let go of a group that was left on top of other parts
  if (load?.replaced?.length && load.now === history.now && carried() !== load) { toast(`Replaced ${count(load.replaced.length)}`); load = null; }
  hint();
  if (!selected.size || pasting) { el.hidden = true; el.dataset.for = ""; return; }
  const p = selected.size === 1 ? design.parts.get([...selected][0]) : null;
  const typing = el.contains(document.activeElement) && document.activeElement.tagName === "INPUT" && el.dataset.for === String(p?.id);
  if (typing) return;   // don't rebuild the box out from under the keyboard
  let s = p ? `<h2><img src="${thumbs[p.kind]}" alt="">${PART[p.kind].name}</h2><p>${PART[p.kind].does}</p>` : `<h2>${count(selected.size)}</h2>`;
  if (p?.kind === "lever" || p?.kind === "gate") s += `<div class="mc-field" data-tips="below"><span>Starts</span><div class="mc-seg">${[["", "Red"], ["1", "Green"]].map(([k, n]) => `<button data-lit="${k}" class="mc-${n.toLowerCase()} ${!!p.on === !!k ? "is-active" : ""}" data-tooltip="${n} side up, open the same way (C)">${n}</button>`).join("")}</div><div class="mc-seg"><button data-act="flip" data-tooltip="The other side up, and open the other way (double-click it)">Flip It Over</button></div></div>`;
  if (p?.kind === "lamp") s += `<div class="mc-field"><span>Starts</span><div class="mc-seg">${[["", "Off"], ["1", "On"]].map(([k, n]) => `<button data-lit="${k}" class="${!!p.on === !!k ? "is-active" : ""}">${n}</button>`).join("")}</div></div>`;
  if (p?.kind === "source") {
    const mode = typeof p.every === "number" ? "every" : p.every;
    s += `<div class="mc-field"><span>Light bulb</span><div class="mc-seg">${[["", "Off"], ["1", "On"]].map(([k, n]) => `<button data-bulb="${k}" class="${!p.off === !!k ? "is-active" : ""}">${n}</button>`).join("")}</div></div>`;
    s += `<div class="mc-field"><span>Drops a marble</span><div class="mc-seg">${[["once", "Once"], ["every", "Repeat"], ...(mode === "cord" ? [["cord", "On its cord"]] : [])].map(([k, n]) => `<button data-mode="${k}" class="${mode === k ? "is-active" : ""}">${n}</button>`).join("")}</div>`;
    if (mode === "every") s += `<div class="mc-step">Every ${ico("less", "minus", "Fewer", "")}<b>${p.every}</b>${ico("more", "plus", "More", "")} beats</div>`;
    s += `</div>`;
    if (mode === "once") s += `<p>One marble at the start.</p>`;
    if (mode === "cord") s += `<p>Each time its cord is pulled.</p>`;
  }
  if (p?.kind === "pad") s += `<div class="mc-field"><span>Landing height</span><div class="mc-step">${ico("less", "minus", "Lower", "")}<b>${p.y + p.ty}</b>${ico("more", "plus", "Higher", "")} ${p.ty ? `${Math.abs(p.ty)} ${p.ty > 0 ? "up" : "down"}` : "level"}</div></div>`;
  if (p?.kind === "note") {
    let white = 0;
    const from = 12 * Math.floor(p.pitch / 12);
    const keys = Array.from({ length: 12 }, (_, i) => { const black = NAMES[i].length > 1, at = black ? white - 0.31 : white++; return `<button data-pitch="${from + i}" class="${black ? "black" : "white"} ${p.pitch === from + i ? "is-active" : ""}" style="--at:${at}" aria-label="${noteName(from + i)}">${black ? "" : NAMES[i]}</button>`; });
    s += `<div class="mc-field"><span>Pitch <em id="pitch-name">${noteName(p.pitch)}</em></span><div class="mc-piano" style="--n:${white}">${keys.join("")}</div></div>`;
  }
  // one note, or several that keep their tune
  const notes = [...selected].map((id) => design.parts.get(id)).filter((q) => q?.kind === "note");
  if (notes.length) {
    const lo = Math.min(...notes.map((q) => q.pitch)), hi = Math.max(...notes.map((q) => q.pitch)), o = (q) => 4 + Math.floor(q / 12);
    s += `<div class="mc-field" data-tips="below"><div class="mc-step">Octave ${ico("octdown", "minus", "An Octave Lower", "")}<b>${o(lo)}${o(hi) > o(lo) ? "–" + o(hi) : ""}</b>${ico("octup", "plus", "An Octave Higher", "")}</div></div>`;
  }
  if (p?.kind === "label") s += `<div class="mc-field"><span>Text</span><input type="text" maxlength="80" placeholder="Label"></div>`;
  s += `<div class="mc-acts">${ico("turn", "turn", "Turn", "R")}${ico("mirror", "mirror", "Mirror", "M")}${ico("copy", "copy", "Copy", CMD + "C")}${ico("dupe", "dupe", "Duplicate", CMD + "D")}${ico("delete", "trash", "Delete", "Delete", "", "danger")}</div>`;
  el.classList.toggle("is-note", p?.kind === "note");
  el.innerHTML = s; el.hidden = false; el.dataset.for = p?.id ?? "many";
  const input = el.querySelector("input");
  if (input) {
    input.value = p.text;
    input.addEventListener("input", () => { const d = E.clone(design); d.parts.get(p.id).text = input.value; use(d); refresh(); });
    const done = () => { if (design.parts.get(p.id)) commit(design); };
    input.addEventListener("change", done);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === "Escape") input.blur(); e.stopPropagation(); });
  }
}

const wasTop = { on: false, yaw: 0, pitch: 0 };
const ACT = {
  undo: () => goto(history.undo(), true), redo: () => goto(history.redo()),
  fit: () => glideTo(() => fit(selected)),
  top: () => glideTo(() => {
    if (rig.pitch > 1.5) { if (wasTop.on) Object.assign(rig, { yaw: wasTop.yaw, pitch: wasTop.pitch }); else home(); }
    else { Object.assign(wasTop, { on: true, yaw: rig.yaw, pitch: rig.pitch }); rig.yaw = Math.round(rig.yaw / (Math.PI / 2)) * (Math.PI / 2); rig.pitch = 1.5707; }
  }),
  rooms: () => showRooms($("#rooms").hidden),
  share: async () => {
    const link = location.href.split("#")[0] + "#m=" + pack(JSON.stringify(design));
    try { await navigator.clipboard.writeText(link); toast("Link copied"); } catch { history2(link); toast("The link is in the address bar"); }
  },
  mute: () => { setMuted(!isMuted()); showMute(); },
  levelup: () => setLevel(level === null ? lastLevel ?? 1 : level + 1),
  leveldown: () => setLevel(level === null ? lastLevel ?? topLevel() : level - 1),
  flip: () => flip([...selected][0]),
  levelall: () => setLevel(null),
  play: () => { backing = false; if (ended()) { restart(); playing = true; } else playing = !playing; dirty = true; },
  slower: () => setSpeed(speed / 2), faster: () => setSpeed(speed * 2),
  restart: () => restart(),
  reset: () => { selected = new Set(); region = null; pasting = null; commit(Design.from(JSON.parse(original(doc)))); restart(); glideTo(() => fit()); },
  about: () => window.cohesion.openModal(ABOUT(thumbs), { className: "cohesion-about" }),
  turn: () => turn(1), mirror, copy, dupe: duplicate, delete: erase,
  octdown: () => octave(-12), octup: () => octave(12),
  less: () => bump(-1), more: () => bump(1),
};
function octave(n) {
  const d = E.clone(design), notes = [...selected].map((id) => d.parts.get(id)).filter((p) => p?.kind === "note");
  if (notes.some((p) => p.pitch + n < LOW || p.pitch + n > HIGH)) return toast(n > 0 ? "That's the highest octave" : "That's the lowest octave");
  for (const p of notes) p.pitch += n;
  if (notes.length === 1) lastPitch = notes[0].pitch;
  commit(d); for (const q of new Set(notes.slice(0, 8).map((p) => p.pitch))) ring(q, 0, 1 / Math.sqrt(Math.min(8, notes.length)));
}
const history2 = (link) => window.history.replaceState(null, "", link);
function bump(n) {
  const p = design.parts.get([...selected][0]);
  if (p.kind === "source") { lastEvery = Math.max(1, p.every + n); setProps(p.id, { every: lastEvery }); }
  else { const d = E.clone(design); if (d.aim(d.parts.get(p.id), p.x + p.tx, p.y + p.ty + n, p.z + p.tz)) commit(d); }
}
function showMute() { const b = $('[data-act="mute"]'); b.innerHTML = ICON[isMuted() ? "mute" : "sound"]; b.dataset.tooltip = isMuted() ? "Sound is off" : "Sound is on"; }
function setSpeed(s) { speed = Math.min(256, Math.max(1, s)); $("#bar .speed").textContent = speed + "/s"; $('[data-act="slower"]').disabled = speed === 1; $('[data-act="faster"]').disabled = speed === 256; }
function restart() { if (ended()) playing = true; rewind(); sim.step(); t = 0; dirty = true; }
// Every beat is kept, so you can go back through them one at a time.
let past = [], backing = false;
function rewind() { sim.reset(); past = []; backing = false; }
function advance() { past.push(sim.save()); if (past.length > 1500) past.shift(); sim.step(); }
function wentBack() { if (past.length) { sim.load(past.pop()); t = 1; } else t = 0; backing = false; dirty = true; }

const pack = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unpack = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

// ---------- mouse and keys ----------
const wheel = new Wheel();
const point = (e) => ({ x: e.clientX, y: e.clientY, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, ctrlKey: e.ctrlKey });
const track = (e) => Object.assign(mouse, { x: e.clientX, y: e.clientY, alt: e.altKey, cmd: e.metaKey || (e.ctrlKey && !mac), shift: e.shiftKey });
let look = null, space = false;
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  document.activeElement?.blur?.();
  track(e); mouse.over = true;
  canvas.setPointerCapture(e.pointerId);
  if (e.button === 2 || e.button === 1 || space || (mac && e.ctrlKey)) { look = { pan: e.button === 1 || e.shiftKey, right: e.button === 2 || (mac && e.ctrlKey), x: e.clientX, y: e.clientY, at: e.timeStamp }; grab(point(e), e.timeStamp, look.pan ? "pan" : "orbit"); canvas.style.cursor = "grabbing"; return; }
  if (e.button || drag) return;
  if (pasting) {
    const h = hit(e = point(e));
    if (h) { const r = pasteAt(h); commit(r.design, r.ids); pasting.last = r.ids; selected = new Set(); hint(); refresh(); inspect(); hover(); }
    return;
  }
  glide = null;
  ({ select: startSelect, frame: startFrame, erase: startErase, place: startPlace })[tool](point(e));
  shownNow();
});
const shownNow = () => { dirty = true; };
canvas.addEventListener("pointermove", (e) => {
  const held = locked(), dx = held ? e.movementX : e.clientX - mouse.x, dy = held ? e.movementY : e.clientY - mouse.y;
  if (held) Object.assign(mouse, { shift: e.shiftKey, alt: e.altKey }); else track(e);
  mouse.over = true; dirty = true;
  if (look) {
    if (!look.moved) {
      if (Math.hypot(e.clientX - look.x, e.clientY - look.y) < 4) return;
      look.moved = true; stay();
    }
    if (!grabbed) grab(point(e), e.timeStamp, look.pan ? "pan" : "orbit"); return look.pan ? pan(dx, dy) : orbit(dx, dy);
  }
  if (drag) drag.move(point(e)); else hoverSoon = true;
});
let hoverSoon = false, lastRight = null;
// While you drag the camera around, the cursor is held where it was, so it never runs into the edge of
// the screen. If the browser won't do that, the drag works anyway.
const locked = () => document.pointerLockElement === canvas;
function stay() { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* it moves, then */ } }
function free() { if (locked()) document.exitPointerLock(); }
document.addEventListener("pointerlockchange", () => { if (locked() && !look) free(); });   // let go before it was held
const release = (e) => {
  if (look) {
    const l = look; look = null; if (l.pan) grabbed = null; hoverSoon = true; free();
    if (!l.right || l.moved) lastRight = null;
    else if (lastRight && e.timeStamp - lastRight.at < 500 && Math.hypot(l.x - lastRight.x, l.y - lastRight.y) < 10) { lastRight = null; centerOn({ x: l.x, y: l.y }); }
    else lastRight = { x: l.x, y: l.y, at: e.timeStamp };
    return;
  }
  if (!drag || e.button) return;
  const d = drag; d.up(point(e)); if (drag === d) drag = null;
  hint(); refresh(); hoverSoon = true;
};
canvas.addEventListener("pointerup", release);
canvas.addEventListener("pointercancel", () => { look = null; free(); if (drag) cancelDrag(); });
canvas.addEventListener("pointerleave", () => { if (!drag && !look) { mouse.over = false; hoverSoon = true; } });
// a double right-click brings what's under it to the middle, whatever tool is out. So does a double-click
// when you're not building, except that it flips a lever or gate.
function centerOn(at) {
  const p = see(at)?.part, { o, v } = ray(at), g = p ? null : world.floorAt(o, v);
  if (p) center(new THREE.Vector3(p.x + 0.5, p.y + 0.4, p.z + 0.5));
  else if (g) center(g.at);
}
canvas.addEventListener("dblclick", (e) => {
  if (tool !== "select" && tool !== "frame") return;
  const at = point(e), p = see(at)?.part;
  if (p?.kind === "lever" || p?.kind === "gate") flip(p.id); else if (p?.kind !== "switch") centerOn(at);
});
// a mouse wheel zooms. On a trackpad two fingers look around, with shift they pan, and a pinch zooms.
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  track(e);
  const r = wheel.read(e, e.timeStamp);
  if (!r) return;
  grab(point(e), e.timeStamp, r.does);
  if (r.does === "zoom") zoom(r.by);
  else if (r.does === "pan") pan(r.x, r.y);
  else orbit(r.x * 0.5, r.y * 0.4);   // a swipe glides on after the fingers lift, so it needs less than a drag
  const now = e.ctrlKey || wheel.pad;
  if (now !== trackpad) { trackpad = now; store.set("trackpad", now ? "1" : "0"); hint(); }
  hoverSoon = true;
}, { passive: false });
// Safari sends a pinch as its own kind of event
let pinch = 1;
canvas.addEventListener("gesturestart", (e) => { e.preventDefault(); pinch = 1; });
canvas.addEventListener("gesturechange", (e) => { e.preventDefault(); grab(mouse, e.timeStamp, "zoom", 1e9); zoom(pinch / e.scale); pinch = e.scale; });

document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.act) ACT[b.dataset.act]?.();
  else if (b.dataset.tool) pick(b.dataset.tool);
  else if (b.dataset.kind) setTool("place", b.dataset.kind);
  else if (b.dataset.example) open(b.dataset.example);
  else if (b.dataset.room) { setRoom(b.dataset.room); showRooms(false); }
  else if (b.dataset.lit !== undefined) recolor(!!b.dataset.lit);
  else if (b.dataset.bulb !== undefined) { const p = design.parts.get([...selected][0]); if (!p.off !== !!b.dataset.bulb) toggle(p.id); }
  else if (b.dataset.pitch) { lastPitch = +b.dataset.pitch; setProps([...selected][0], { pitch: lastPitch }); ring(lastPitch); }
  else if (b.dataset.mode) { lastEvery = b.dataset.mode === "every" ? 8 : b.dataset.mode; setProps([...selected][0], { every: lastEvery }); }
  if (!b.closest(".cohesion-modal")) b.blur();
});
const olden = () => { if (isOld(design)) toast("This machine uses older parts. They still work, but you can't add more of them", 5000); };
function open(id) {
  doc = id; history = historyOf(id); store.set("open", id); world.centered = false;
  selected = new Set(); region = null; pasting = null; shown = null; load = null; tool = "select";
  use(Design.from(JSON.parse(history.now)));
  setLevel(null); lastLevel = null;
  refresh(); showButtons(); inspect(); buttons(); restart(); olden();
  glideTo(start);
}
const held = new Set(), modal = () => document.querySelector(".cohesion-modal-backdrop");
addEventListener("keydown", (e) => {
  if (modal() || e.target.closest?.("input, textarea")) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, cmd = e.metaKey || e.ctrlKey;
  const run = (f) => { e.preventDefault(); f(); };
  if (k === "Shift" || k === "Alt" || k === "Meta" || k === "Control") { modifiers(e); if (k === "Alt") e.preventDefault(); return; }
  if (cmd) {
    const f = { z: () => (e.shiftKey ? ACT.redo() : ACT.undo()), y: ACT.redo, c: copy, x: cut, v: startPaste, d: duplicate, a: selectAll }[k];
    // leave the browser its own copy when there's nothing selected here
    if (f && !(k === "c" && !selected.size && String(getSelection()))) run(() => { if (!drag) f(); });
    return;
  }
  if (k === "Escape") return run(escape);
  if (k === " ") { e.preventDefault(); if (!e.repeat) { space = true; spaceUsed = false; } return; }
  if (drag) return;
  if (FLY[k]) { e.preventDefault(); flying.add(k); dirty = true; return; }
  const t = TOOLS.find((q) => q.key.toLowerCase() === k), p = PARTS.find((q) => q.key === k);
  if (t) return run(() => pick(t.id));
  if (p) return run(() => setTool("place", p.kind));
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[k]) return run(() => {
    if (!selected.size) return;
    if (e.shiftKey) return arrows[k][1] && apply({ dy: -arrows[k][1] });
    // along the grid, the way it looks from here
    let [x, z] = arrows[k];
    for (let i = ((Math.round(rig.yaw / (Math.PI / 2)) % 4) + 4) % 4; i > 0; i--) [x, z] = [z, -x];
    apply({ dx: x, dz: z });
  });
  const f = {
    r: () => turn(e.shiftKey ? -1 : 1), c: () => recolor(), m: mirror, f: ACT.fit, t: ACT.top, "[": ACT.leveldown, "]": ACT.levelup, "\\": ACT.levelall, n: ACT.restart,
    Delete: erase, Backspace: erase, ".": ACT.step, ",": ACT.back, "-": ACT.slower, "=": ACT.faster, "+": ACT.faster, "?": ACT.about,
  }[k];
  if (f) run(f);
});
let spaceUsed = false;
canvas.addEventListener("pointerdown", () => { if (space) spaceUsed = true; }, true);
function modifiers(e) { mouse.alt = e.altKey; mouse.cmd = e.metaKey || (e.ctrlKey && !mac); mouse.shift = e.shiftKey; if (drag?.shifting) drag.move({ ...mouse, altKey: e.altKey }); else hoverSoon = true; }
addEventListener("keyup", (e) => {
  if (e.key === " ") { if (space && !spaceUsed && !modal()) ACT.play(); space = false; return; }
  flying.delete(e.key.toLowerCase());
  if (["Shift", "Alt", "Meta", "Control"].includes(e.key)) { modifiers(e); if (e.key !== "Shift") flying.clear(); }
});
addEventListener("blur", () => { space = false; look = null; flying.clear(); Object.assign(mouse, { alt: false, cmd: false, shift: false }); });
addEventListener("resize", resize);
document.addEventListener("cohesion-modal-open", (e) => { if (e.detail.className?.includes("cohesion-about")) startDiagrams(e.detail.el); });
document.addEventListener("cohesion-modal-close", (e) => { if (e.detail.className?.includes("cohesion-about")) stopDiagrams(); });

// ---------- go ----------
const show = () => world.render(renderer, rig.camera, rig.cell(canvas.height));
function pictures() {
  const w = new World(renderer, { floor: false }), r = new Rig(26);
  renderer.setPixelRatio(1); renderer.setSize(120, 120, false); renderer.setClearColor(0, 0);
  for (const { kind } of ALL_PARTS) {
    const d = new Design();
    d.add(kind, 0, 0, 0, kind === "label" ? { text: "A" } : kind === "pad" ? { tx: 0, ty: 1, tz: 0 } : kind === "note" ? { pitch: 7 } : {});
    w.setDesign(d);
    if (kind === "pad") w.parts.get(1).group.children.find((c) => c.isLine).visible = false;
    r.camera.aspect = 1;
    r.target.set(0.5, { ramp: 0.55, source: 0.45, tally: 0.45, label: 0.42, wall: 0.5, bumper: 0.5, lift: 0.5, lamp: 0.42, switch: 0.32 }[kind] ?? 0.24, 0.5); r.dist = { ramp: 4.6, label: 2.8, wall: 4.4, bumper: 4.4, lift: 4.4, switch: 3.4 }[kind] ?? 3.9; r.yaw = -0.55; r.pitch = 0.55;
    r.place();
    w.update(new Sim(d), 0, r.camera);
    renderer.render(w.scene, r.camera);
    thumbs[kind] = canvas.toDataURL();
  }
  renderer.setClearColor(FLOOR.far, 1);
}

let last = 0, hz = 60, rolled = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  // raw frame times wobble, so a frame near the usual length counts as exactly the usual length
  if (dt > 0) hz += (1 / dt - hz) * 0.03;
  const step = Math.abs(dt * hz - 1) < 0.35 ? 1 / hz : dt;
  if (modal()) { if (rolled) { rolling({}); rolled = false; } return; }
  fly(Math.min(0.05, step));
  if (glide) {
    const u = Math.min(1, (now - glide.start) / 380), k = 1 - (1 - u) ** 3, { from, to } = glide;
    for (const f of ["yaw", "pitch", "dist"]) rig[f] = from[f] + (to[f] - from[f]) * k;
    rig.target.lerpVectors(from.target, to.target, k);
    if (u === 1) { glide = null; hoverSoon = true; }
    dirty = true;
  }
  if (playing || stepping) {
    if (!sim.done) {
      t += step * (stepping ? Math.min(speed, 8) : speed);
      while (t >= 1) {
        if (stepping) { t = 1; stepping = false; break; }
        t -= 1; advance();
        if (speed <= 32) beatSounds(sim, 1 / speed);
      }
      dirty = true;
    } else stepping = false;
  }
  if (backing) { t -= step * Math.min(speed, 8); if (t <= 0) wentBack(); dirty = true; }
  const rolls = (playing || stepping) && !sim.done;
  if (rolls || rolled) { rolling(rolls ? rollers(sim) : {}, speed / 8, Math.min(1, 26 / rig.dist)); rolled = rolls; }
  if (hoverSoon) { hoverSoon = false; hover(); }
  if (!dirty) return;
  dirty = false;
  rig.place();
  world.update(sim, Math.min(t, 1), rig.camera, rig.dist);
  show();
  drawOver(); showPlay();
  if (world.easing) dirty = true;   // a switch is still moving
}
// stepping by hand: finish this beat, or start the next one if it's finished
ACT.step = () => { if (ended()) restart(); else if (sim.done) return; else if (!playing && t >= 1) { advance(); beatSounds(sim, 1 / Math.min(speed, 8)); t = 0; } playing = backing = false; stepping = true; dirty = true; };

// and the other way: back to where the marbles were at the start of this beat
ACT.back = () => { if (backing) wentBack(); if (!past.length && t <= 0) return; playing = stepping = false; backing = true; dirty = true; };

await Promise.race([document.fonts.load("700 90px Rubik").catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
for (const x of EXAMPLES) x.json = JSON.stringify(x.make());
pictures();
build();
world = new World(renderer, { room: place }); setFloor(ROOMS[place].floor); showRooms(false);
let linked = null;
try { const m = location.hash.match(/^#m=([\w-]+)/); if (m) linked = read(unpack(m[1])); } catch {}
if (location.hash) window.history.replaceState(null, "", location.pathname + location.search);
doc = [...EXAMPLES, ...OLD_EXAMPLES.filter((x) => store.get("doc:" + x.id)), SHARED].find((x) => x.id === store.get("open"))?.id;
if (!doc) {
  // there used to be one place for everything: what's in it goes to the example it's a version of, or to Yours
  const old = read(store.get("design"));
  doc = !old || old === EMPTY_JSON ? "marble-counter" : EXAMPLES.find((x) => x.json === old)?.id ?? EXAMPLES.find((x) => alike(old, x))?.id ?? "yours";
  if (old && old !== EMPTY_JSON) { histories[doc] = new E.History(old); save(); }
}
if (linked && linked !== EMPTY_JSON) {
  // a link opens beside your own machines. Undo goes back to the last one that was opened.
  doc = EXAMPLES.find((x) => historyOf(x.id).now === linked)?.id ?? "shared";
  if (doc === "shared") { if (historyOf(doc).now === EMPTY_JSON) histories[doc] = new E.History(linked); else historyOf(doc).push(linked); save(); }
}
store.set("open", doc);
history = historyOf(doc);
design = Design.from(JSON.parse(history.now));
sim = new Sim(design);
resize(); start(); setSpeed(8); setLevel(null); buttons(); showButtons(); showMute(); restart(); inspect(); olden();
requestAnimationFrame(frame);

// for tests
window.marble = { bulbAt,
  get camera() { return rig.camera.position; },
  get design() { return design; }, get sim() { return sim; }, get selected() { return [...selected]; }, get region() { return region; }, get tool() { return tool; }, get level() { return level; }, get t() { return t; },
  rig, renderer, world, screen, gizmo, EXAMPLES, get grabbed() { return grabbed; }, over(p) { const { o, v } = ray(p), d = new THREE.Vector3(...v); world.touch(rig.camera, d, E.along(design, o, v, level)); return see(p)?.part?.id ?? 0; },
  floor(p) { const { o, v } = ray(p); return world.floorAt(o, v); },
  record, rolling, rollers, beatSounds, ring,
  freeze(on) { playing = !on; },
  // for making clips: move on by `beats` and draw it right away
  film(beats) { playing = false; t += beats; while (t >= 1) { t -= 1; advance(); } rig.place(); world.update(sim, t, rig.camera, rig.dist); show(); return canvas.toDataURL("image/jpeg", 0.92); }, showing: () => shown,
};
