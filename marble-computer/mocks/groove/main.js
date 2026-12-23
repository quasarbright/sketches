import * as THREE from "three";
import { Rig, FLOOR } from "../../world.js";
import { Sim } from "../../engine.js";
import { Grooved, LOW, DIP, BOWL } from "./build.js";
import { FLAT } from "../../motion.js";
import { Machine, spot, REST, R } from "./physics.js";
import { SCENES } from "./scenes.js";

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search), canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }), rig = new Rig();
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(FLOOR.far);
const room = q.get("room") ?? "workshop", BEATS = 1.6, FALL = 0.6;   // beats a second
let world, scene, at = null, t = 0, machine, sim, playing = !q.has("hold"), stats = {};

function size() { renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight, false); rig.camera.aspect = innerWidth / innerHeight; }
function go(id, how = {}) {
  at = id; scene = { ...SCENES[id], ...how }; t = 0;
  world = new Grooved(renderer, { room, today: scene.today, arrowsOn: scene.arrowsOn });
  const made = scene.make(); scene.made = made;
  world.setDesign(made.d ?? made.sim, { bad: made.bad });
  restart(); size();
  rig.yaw = scene.yaw; rig.pitch = scene.pitch;
  const b = (made.d ?? made.sim).bounds(); b.max[1] = Math.max(b.max[1], 0);
  rig.fit(scene.box ?? b, { w: innerWidth, h: innerHeight, left: 70, right: 70, top: 120, bottom: 110 }, 5);
  rig.dist *= scene.zoom ?? 0.88; rig.place();
  $("title").textContent = scene.title; $("says").textContent = scene.says;
  $("tags").replaceChildren(...(made.tags ?? []).map(([s]) => { const e = document.createElement("div"); e.className = "tag"; e.textContent = s; return e; }));
  for (const b of $("nav").children) b.setAttribute("aria-pressed", b.dataset.id === id);
  draw();
}
function restart() { const m = scene.made; t = 0; machine = m.machine && new Machine(m.machine); sim = new Sim(m.sim ?? m.d); if (m.sim) sim.step(); }
function forward(dt) {
  if (scene.made.sim) { let n = Math.floor(t + dt) - Math.floor(t); while (n--) sim.step(); }
  t += dt;
  if (machine) while (machine.t < t) machine.step();
}
function marbles() {
  const m = scene.made;
  if (m.still) return m.still.map(([x, z, low = 0], i) => ({ id: i + 1, at: [x + 0.5, LOW + R + low, z + 0.5], dim: low < -0.1 ? 0.55 : 0 }));
  if (!machine) return [];
  return machine.marbles.filter((b) => t >= b.start - (b.falls ? FALL : 0) && !(b.gone && t - b.gone > 0.9)).map((b) => {
    let [x, z] = spot(b.path, b.s), y = LOW + R, dim = 0;
    for (const h of machine.holes) { const r = Math.hypot(h[0] - x, h[1] - z) / BOWL; if (r < 1) y -= DIP * (1 - r * r); }
    if (t < b.start) { const k = 1 - (b.start - t) / FALL; y += 0.75 * (1 - k * k); }   // out of its jar
    // a drain: over the edge and down into the dark
    const end = b.path.points.at(-1), left = b.path.long - b.s;
    if (!b.then && !b.path.then && !b.path.lever && !m.machine.ends && !b.path.stop) {
      const past = b.gone ? t - b.gone : 0;
      if (b.gone) [x, z] = [0, 1].map((i) => end[i]);
      const fell = Math.max(0, 0.27 - left) + past;
      y -= 1.6 * fell * fell; dim = Math.min(1, Math.max(0, (fell - 0.2) / 0.22));
      if (y < -0.1) return null;
    }
    return { id: b.id, at: [x + 0.5, y, z + 0.5], dim };
  }).filter(Boolean);
}
function draw() {
  rig.place();
  world.update(sim, scene.made.sim ? t % 1 : 0, rig.camera, rig.dist);
  const spins = [...world.parts.values()].filter((o) => o.spin); spins.forEach((o, i) => o.spin(machine?.wheels[i]?.a ?? REST));
  for (const [id, l] of machine?.levers ?? []) {   // the flap swings over as a marble leaves
    const p = scene.made.d.parts.get(id), x = Math.min(1, (t - l.turned) / 0.45), k = x * x * (3 - 2 * x), now = l.lean === p.dir ? 1 : -1;
    world.parts.get(id).pose(x < 1 ? -now : now, x < 1 ? FLAT + (Math.PI - 2 * FLAT) * k : FLAT, 0);
  }
  world.warn(t / BEATS);
  world.place(marbles());
  world.render(renderer, rig.camera, rig.cell(canvas.height));
  (scene.made.tags ?? []).forEach(([, x, y, z], i) => { const p = new THREE.Vector3(x + 0.5, y, z + 0.5).project(rig.camera), e = $("tags").children[i]; e.style.left = ((p.x + 1) / 2) * innerWidth + "px"; e.style.top = ((1 - p.y) / 2) * innerHeight + "px"; });
}
for (const [id, s] of Object.entries(SCENES)) { const b = document.createElement("button"); b.textContent = s.name; b.dataset.id = id; b.onclick = () => { history.replaceState(null, "", "?scene=" + id); go(id); }; $("nav").append(b); }
let grab = null;
canvas.onpointerdown = (e) => { grab = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = (e) => { if (!grab) return; rig.orbit(rig.target.clone(), -(e.clientX - grab[0]) * 0.006, (e.clientY - grab[1]) * 0.006); grab = [e.clientX, e.clientY]; if (!playing) draw(); };
canvas.onpointerup = canvas.onpointercancel = () => (grab = null);
canvas.addEventListener("wheel", (e) => { e.preventDefault(); rig.dist = Math.min(80, Math.max(3, rig.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
addEventListener("resize", () => { size(); draw(); });
if (q.has("shot")) document.body.classList.add("shot");
let last = 0;
function loop(now) { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (playing) { if (scene.long) { forward(dt * BEATS); if (t > scene.long) restart(); } draw(); } requestAnimationFrame(loop); }
go(SCENES[q.get("scene")] ? q.get("scene") : "parts");
window.mock = { go, rig, draw, get t() { return t; }, to(b) { if (b < t) restart(); if (b > t) forward(b - t); draw(); }, get machine() { return machine; }, get sim() { return sim; }, get scene() { return scene; }, frame() { return canvas.toDataURL("image/jpeg", 0.93); }, THREE };
if (playing) requestAnimationFrame(loop);
