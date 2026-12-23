// The about box: how a pile of marble parts turns into a computer, with small machines that run
// the same code as the page.
import * as THREE from "three";
import { Design, Sim, EAST, SOUTH, WEST, NORTH } from "./engine.js";
import { World, Rig, FLOOR } from "./world.js";
import { counter } from "./examples.js";
import { PARTS } from "./parts.js";

// one flipper, marbles going to each side in turn
function split() {
  const d = new Design();
  d.add("source", 0, 4, 0, { every: 6 });
  d.add("lever", 0, 2, 0, { dir: WEST });
  d.add("track", -1, 2, 0, { dir: WEST }); d.add("track", 1, 2, 0, { dir: EAST });
  return d;
}
// the same seesaw twice: marbles dropped on it, and marbles rolling in from its low side
function tip() {
  const d = new Design();
  d.add("source", -3, 3, 0, { every: 5 }); d.add("gate", -3, 0, 0, { dir: EAST }); d.add("track", -2, 0, 0, { dir: EAST }); d.add("drain", -1, 0, 0);
  d.add("source", 2, 3, 0, { every: 5 }); d.add("track", 2, 0, 0, { dir: EAST }); d.add("gate", 3, 0, 0, { dir: WEST }); d.add("track", 4, 0, 0, { dir: EAST }); d.add("drain", 5, 0, 0);
  return d;
}
// a stopper keeps the first marble, and the second sends both on
function wait() {
  const d = new Design();
  d.add("source", -3, 2, 0, { every: 8 });
  for (let x = -3; x < 0; x++) d.add("track", x, 0, 0, { dir: EAST });
  d.add("stopper", 0, 0, 0, { dir: EAST });
  for (let x = 1; x < 3; x++) d.add("track", x, 0, 0, { dir: EAST });
  d.add("drain", 3, 0, 0);
  return d;
}
const DIAGRAMS = { split: { make: split, speed: 5 }, count: { make: () => counter(3), speed: 7 }, wait: { make: wait, speed: 5 }, tip: { make: tip, speed: 5, again: 24 } };
const mac = /Mac/.test(navigator.platform);
const dia = (id, cap) => `<canvas class="mc-dia" data-dia="${id}"></canvas><p class="mc-cap">${cap}</p>`;

export const ABOUT = (thumbs) => `
<h2 class="title">Marble Computer</h2>
<p class="intro">A set of marble run parts that can compute. Marbles roll and fall through a grid of cells, and the parts they pass remember things and make choices.</p>

<div class="section-label">The same every time</div>
<p>A real marble bounces a little differently on every run. That's fine for a marble run, but a machine that adds wrong once in a hundred tries isn't much use. So here the world is a grid of cells, and on every beat each marble rolls to the next cell or falls, picking up speed the way things do. The smooth motion you see is drawn between those moves. Build the same machine twice and it does exactly the same thing twice.</p>
<p>Marbles that meet on a track stop where they touch and line up. If two want the same spot, whoever has waited longest goes first.</p>

<div class="section-label">A Flipper remembers</div>
<p>A <b>Flipper</b> has a flap that covers one of its two ways out, so a marble has to take the other one. It lands on a plate in the middle, and its weight sets off the flap, which swings up, shoves the marble out and comes down on the side it left by. Now the other way is open, and the next marble goes there. So the Flipper remembers whether it has seen an odd or an even number of marbles. That's one bit of memory. The flap is green on one side and red on the other, and the green side has a little divot in it, so the side on top tells you which it is.</p>
${dia("split", "Marbles take turns, and the flap turns from green to red and back.")}

<div class="section-label">Counting</div>
<p>Say a marble that finds a Flipper red turns it green and leaves the machine, and a marble that finds it green turns it red and rolls on to the next Flipper. That's what you do on paper when a digit is full: start it over and carry the one. A row of Flippers like that counts in binary, where they're worth 1, 2, 4 and so on from the right.</p>
${dia("count", "Add up the signs of the green Flippers. After 7 they all go back to red, and it starts over.")}

<div class="section-label">Adding</div>
<p>A marble can be a digit too: if it's there the digit is on, and if it isn't the digit is off. A <b>Stopper</b> holds a marble in place so you can read it. It keeps the first one, and when a second one rolls in behind it, it lets both go.</p>
${dia("wait", "The first marble stays. The second one sends both on.")}
<p>That's most of an adder. Each column has a Stopper, and up to three marbles arrive: one from each number, and one carried from the column before. One marble stays and is that digit of the sum. Two marbles leave together, and a Flipper behind the Stopper sends one down the <b>drain</b> and the other on to the next column, which is worth twice as much. A third one stays. You set the two numbers with the light bulbs: a source with its bulb off drops nothing.</p>

<div class="section-label">Looking without touching</div>
<p>A Flipper always flips, so you can't check what it says without changing it. A <b>Seesaw</b> is V-shaped, with one side down. A marble that drops on it rolls off the low side and leaves it as it was, so that's how you read it. To change it, roll a marble in from the low side: it goes over the middle and tips the V behind it. From the high side it's a closed door.</p>
${dia("tip", "On the left, marbles drop on a Seesaw and it stays put. On the right, the first one rolls through and shuts it.")}

<div class="section-label">Going around again</div>
<p>Marbles only roll and fall, so a machine would end when they reach the floor. A <b>lift</b> carries them back up to the start, which makes a loop.</p>

<div class="section-label">Shortcuts</div>
<table class="mc-keys">
<tr><td>Look around</td><td>Right-drag, or swipe with two fingers on a trackpad. It turns around whatever is under the pointer. <kbd>T</kbd> looks straight down.</td></tr>
<tr><td>Pan and zoom</td><td><kbd>Shift</kbd> with either one pans. A mouse wheel or a pinch zooms in on whatever is under the pointer.</td></tr>
<tr><td>Get around</td><td><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> fly, <kbd>E</kbd> and <kbd>Q</kbd> go up and down, and <kbd>Shift</kbd> goes faster. A double right-click (a two-finger double tap on a trackpad) centers what's under the pointer. <kbd>F</kbd> fits the selection or the whole machine.</td></tr>
<tr><td>Select</td><td>Click a part or drag a box. <kbd>Shift</kbd> adds, <kbd>Shift</kbd> <kbd>Alt</kbd> takes away, <kbd>${mac ? "⌘" : "Ctrl"}</kbd> <kbd>A</kbd> selects everything, <kbd>Esc</kbd> lets go.</td></tr>
<tr><td>Move</td><td>Drag, or nudge with the arrow keys. <kbd>Shift</kbd> <kbd>↑</kbd> and <kbd>Shift</kbd> <kbd>↓</kbd> raise and lower. Hold <kbd>${mac ? "⌥" : "Alt"}</kbd> while dragging to leave a copy.</td></tr>
<tr><td>Turn and mirror</td><td><kbd>R</kbd> turns, <kbd>Shift</kbd> <kbd>R</kbd> turns back, <kbd>M</kbd> mirrors.</td></tr>
<tr><td>Y-levels</td><td><kbd>]</kbd> and <kbd>[</kbd> raise and lower the grid you build on. <kbd>\\</kbd> goes back to showing every y-level.</td></tr>
<tr><td>Flip</td><td><kbd>C</kbd> swaps green and red on a Flipper or a Seesaw. A double-click tips it to its other side. Click the light bulb on a source to turn it on or off.</td></tr>
<tr><td>Run</td><td><kbd>Space</kbd> plays and pauses, <kbd>.</kbd> goes forward one beat and <kbd>,</kbd> goes back one, <kbd>-</kbd> and <kbd>=</kbd> change the speed, <kbd>N</kbd> starts over.</td></tr>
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
    const { make, speed, again } = DIAGRAMS[canvas.dataset.dia], d = make(), world = new World(renderer), rig = new Rig(), sim = new Sim(d);
    rig.yaw = -0.32; rig.pitch = 0.5;
    world.setDesign(d);
    sim.step();
    return { canvas, d, world, rig, sim, speed, again, t: 0, w: 0 };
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
      for (x.t += dt * x.speed; x.t >= 1; x.t--) {
        if (x.again && x.sim.beat >= x.again) x.sim.reset();
        x.sim.step();
      }
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      x.rig.camera.aspect = w / h; x.rig.camera.updateProjectionMatrix(); x.rig.place();
      x.world.update(x.sim, x.t, x.rig.camera, x.rig.dist);
      x.world.render(renderer, x.rig.camera, x.rig.cell(h));
      x.canvas.getContext("2d").drawImage(renderer.domElement, 0, 0);
    }
  };
  raf = requestAnimationFrame(loop);
}
export function stopDiagrams() { cancelAnimationFrame(raf); }
