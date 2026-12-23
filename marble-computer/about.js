// The about box: how a pile of marble parts turns into a computer, with small machines that run
// the same code as the page.
import * as THREE from "three";
import { Design, Sim, EAST, SOUTH, WEST, NORTH } from "./engine.js";
import { World, Rig, FLOOR } from "./world.js";
import { counter } from "./examples.js";
import { PARTS } from "./parts.js";

// one lever, marbles going to each side in turn
function split() {
  const d = new Design();
  d.add("source", 0, 4, 0, { every: 6 });
  d.add("lever", 0, 2, 0, { dir: WEST });
  d.add("track", -1, 2, 0, { dir: WEST }); d.add("track", 1, 2, 0, { dir: EAST });
  d.add("tally", -2, 0, 0); d.add("tally", 2, 0, 0);
  return d;
}
// a trigger on one side pulls a cord that flips a gate on the other
function pull() {
  const d = new Design();
  d.add("source", -2, 3, 0, { every: 4 });
  const g = d.add("gate", -2, 1, 0, { dir: SOUTH });
  d.add("source", 2, 3, 0, { every: 16 });
  const t = d.add("trigger", 2, 0, 0);
  d.toggleCord(g.id, t.id);
  return d;
}
// set a bit to 1: the gate checks it, and only a 0 goes on to the trigger
function write() {
  const d = new Design();
  d.add("source", 0, 5, 0, { every: "once" });
  const g = d.add("gate", 0, 3, 0, { dir: EAST });
  const t = d.add("trigger", 1, 1, 0);
  d.toggleCord(g.id, t.id);
  d.add("pad", 1, 0, 0, { tx: -1, ty: 5, tz: 0 });
  d.add("pad", -1, 0, 0, { tx: 1, ty: 5, tz: 0 });
  return d;
}
const DIAGRAMS = { split: { make: split, speed: 5 }, count: { make: () => counter(3), speed: 7 }, pull: { make: pull, speed: 5 }, write: { make: write, speed: 4 } };
const mac = /Mac/.test(navigator.platform);
const dia = (id, cap) => `<canvas class="mc-dia" data-dia="${id}"></canvas><p class="mc-cap">${cap}</p>`;

export const ABOUT = (thumbs) => `
<h2 class="title">Marble Computer</h2>
<p class="intro">A set of marble run parts that can compute. Marbles roll and fall through a grid of cells, and the parts they pass remember things, make choices and count.</p>

<div class="section-label">The same every time</div>
<p>A real marble bounces a little differently on every run. That's fine for a marble run, but a machine that adds wrong once in a hundred tries isn't much use. So here the world is a grid of cells, and on every beat each marble rolls to the next cell or falls, picking up speed the way things do. Even a throw is planned: it always takes the same number of beats and lands in the cell you chose. The smooth motion you see is drawn between those moves. Build the same machine twice and it does exactly the same thing twice.</p>
<p>Marbles that meet on a track stop where they touch and line up. If two want the same spot, whoever has waited longest goes first, and a jump pad waits to throw until the way is clear.</p>

<div class="section-label">A lever remembers</div>
<p>A <b>lever</b> has a flap that covers one of its two ways out, so a marble has to take the other one. It lands on a plate in the middle, and its weight sets off the flap, which swings up, shoves the marble out and comes down on the side it left by. Now the other way is open. The next marble goes to the other side, so the lever remembers whether it has seen an odd or an even number of marbles. That's one bit of memory, and the flap has a 0 painted on one face and a 1 on the other.</p>
${dia("split", "Marbles take turns, and each tally counts half of them.")}

<div class="section-label">Counting</div>
<p>Say a marble that finds a 0 turns it to 1 and leaves the machine, and a marble that finds a 1 turns it to 0 and rolls on to the next lever. That's what you do on paper when a digit is full: write 0 and carry the one. A row of levers like that counts in binary, where the digits are worth 1, 2, 4 and so on from the right.</p>
${dia("count", "The levers and the tally always agree. After 7, everything goes back to 0.")}
<p>The adder works the same way. It drops a marble on the lever for each 1 in the second number, and the carries sort themselves out.</p>

<div class="section-label">Looking without touching</div>
<p>A lever always flips, so you can't check what it says without changing it. A <b>gate</b> is a V-shaped seesaw with one side down. A marble that drops on it slides off the low side and leaves it as it was, so that's how you read it. To change it, roll a marble in from the low side: it goes over the middle and tips the V behind it. From the high side it's a closed door. A gate also tips when a marble somewhere else pulls a <b>cord</b> tied to it. A <b>trigger</b> is a part that does nothing except pull its cord.</p>
${dia("pull", "Every marble through the trigger on the right flips the gate on the left.")}
<p>Parts on one cord flip together, so you can think of a cord as one bit that you can read in one place and change in another.</p>
<p>A gate and a trigger together can set a bit to whatever you want. To set it to 1, send a marble through its gate. If the bit is already 1, you're done. If it's 0, the gate sends the marble on to a trigger that flips it.</p>
${dia("write", "The bit starts at 0, and the first marble goes through the trigger. That turns the gate to 1, so from then on the marble goes the other way and leaves it alone.")}

<div class="section-label">Going around again</div>
<p>Marbles only roll and fall, so a machine would end when they reach the floor and roll away. A <b>jump pad</b> throws a marble back up to a cell you choose, which makes a loop. The multiplier uses one: it counts the first number down by one, adds the second number, and throws the marble back to do it again until there's nothing left to count.</p>

<div class="section-label">What you can build</div>
<p>Follow one marble around a machine and its position works like a place in a program. Gates are the ifs, levers and triggers change the memory, and pads jump back to an earlier step. That's enough to run any program that fits in a fixed number of bits: a calculator, a traffic light, a game of tic-tac-toe, or a small processor if you have the patience.</p>
<p>What it can't do is get more memory while it runs. You build every lever by hand, so a program that needs more and more room will run out. Real computers have the same limit.</p>

<div class="section-label">Shortcuts</div>
<table class="mc-keys">
<tr><td>Look around</td><td>Right-drag, or swipe with two fingers on a trackpad. It turns around whatever is under the pointer. <kbd>T</kbd> looks straight down.</td></tr>
<tr><td>Pan and zoom</td><td><kbd>Shift</kbd> with either one pans. A mouse wheel or a pinch zooms in on whatever is under the pointer.</td></tr>
<tr><td>Get around</td><td><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> fly, <kbd>E</kbd> and <kbd>Q</kbd> go up and down, and <kbd>Shift</kbd> goes faster. Double-click a part to center it. <kbd>F</kbd> fits the selection or the whole machine.</td></tr>
<tr><td>Select</td><td>Click a part or drag a box. <kbd>Shift</kbd> adds, <kbd>Shift</kbd> <kbd>Alt</kbd> takes away, <kbd>${mac ? "⌘" : "Ctrl"}</kbd> <kbd>A</kbd> selects everything, <kbd>Esc</kbd> lets go.</td></tr>
<tr><td>Move</td><td>Drag, or nudge with the arrow keys. <kbd>Shift</kbd> <kbd>↑</kbd> and <kbd>Shift</kbd> <kbd>↓</kbd> raise and lower. Hold <kbd>${mac ? "⌥" : "Alt"}</kbd> while dragging to leave a copy.</td></tr>
<tr><td>Turn and mirror</td><td><kbd>R</kbd> turns, <kbd>Shift</kbd> <kbd>R</kbd> turns back, <kbd>M</kbd> mirrors.</td></tr>
<tr><td>Levels</td><td><kbd>]</kbd> and <kbd>[</kbd> raise and lower the grid you build on. <kbd>\\</kbd> goes back to showing every level.</td></tr>
<tr><td>Change a bit</td><td>Double-click a lever or gate.</td></tr>
<tr><td>Run</td><td><kbd>Space</kbd> plays and pauses, <kbd>.</kbd> steps, <kbd>-</kbd> and <kbd>=</kbd> change the speed, <kbd>N</kbd> starts over.</td></tr>
</table>

<div class="section-label">The parts</div>
<table>${PARTS.map((p) => `<tr><td><img src="${thumbs[p.kind]}" alt=""></td><td>${p.name}</td><td>${p.does}</td></tr>`).join("")}</table>
`;

let raf = 0, renderer = null;
export function startDiagrams(el) {
  renderer ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(FLOOR.far);
  const dias = [...el.querySelectorAll("[data-dia]")].map((canvas) => {
    const { make, speed } = DIAGRAMS[canvas.dataset.dia], d = make(), world = new World(renderer), rig = new Rig(), sim = new Sim(d);
    rig.yaw = -0.32; rig.pitch = 0.5;
    world.setDesign(d);
    sim.step();
    return { canvas, d, world, rig, sim, speed, t: 0, w: 0 };
  });
  let last = performance.now();
  const box = el.closest(".cohesion-modal") ?? el;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000), b = box.getBoundingClientRect();
    last = now;
    for (const x of dias) {
      const r = x.canvas.getBoundingClientRect();
      if (!r.width || r.bottom < b.top || r.top > b.bottom) continue;   // only the ones you can see run
      const dpr = Math.min(devicePixelRatio, 2), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (x.w !== w) { x.w = x.canvas.width = w; x.canvas.height = h; x.rig.fit(x.d.bounds(), { w, h, left: w * 0.08, right: w * 0.08, top: h * 0.08, bottom: h * 0.08 }); }
      for (x.t += dt * x.speed; x.t >= 1; x.t--) x.sim.step();
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      x.rig.camera.aspect = w / h; x.rig.camera.updateProjectionMatrix(); x.rig.place();
      x.world.update(x.sim, x.t, x.rig.camera, x.rig.dist);
      renderer.render(x.world.scene, x.rig.camera);
      x.canvas.getContext("2d").drawImage(renderer.domElement, 0, 0);
    }
  };
  raf = requestAnimationFrame(loop);
}
export function stopDiagrams() { cancelAnimationFrame(raf); }
