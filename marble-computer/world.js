// Draws a design and the marbles in it with three.js. Used for the page, the part pictures and the
// diagrams in the about box, so a part looks the same everywhere.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DIRS, SHOVES } from "./engine.js";
import { RADIUS, FLAT, STAND, PIVOT, THICK, arc, throwPath, marbleAt, flapWith, gone, over, tipped, cordTip, panelOut, ejected, EJECT, HOLE } from "./motion.js";
import { ballAt, FADE } from "./lawn.js";
import { noteName } from "./sound.js";
import { bloom } from "./bloom.js";
import { ROOMS } from "./rooms.js";
import { glass, marbleGeo } from "./marbles.js";
import { addJar, INSIDE, UP } from "./jar.js";

export const COLORS = {
  track: "#d9a566", ramp: "#d9a566", lever: "#d8c9ae", gate: "#8fa6bf", trigger: "#f4c63d", pad: "#46b97b",
  source: "#efe6d6", tally: "#9a79e0", label: "#aab3c5",
  plate: "#d9a566", stopper: "#a284e6", switch: "#4a5468", lamp: "#4a5468", wall: "#a86a3c", bumper: "#12a596", lift: "#3f9e63", note: "#6b4630", drain: "#4a5468",
};
// The plain ground in the About box, the color of the mat in the workshop: nearly every part is wood, and
// shadows, white marbles and grid lines all show up on it.
export const FLOOR = { color: "#4f6b7b", far: "#8fa3ad", sky: "#6d8794", line: "#dbe8ee", strength: 0.5 };
let ground = null;
// speckled, drawn once and repeated every 8 cells
function groundMap() {
  if (ground) return ground;
  const n = 512, c = document.createElement("canvas"); c.width = c.height = n;
  const g = c.getContext("2d"); let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = FLOOR.color; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 70; i++) {   // soft patches, wrapped around the edges
    const x = r() * n, y = r() * n, s = 30 + r() * 80, v = r() < 0.5 ? "0,0,0" : "255,255,255";
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
      const f = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s);
      f.addColorStop(0, `rgba(${v},.022)`); f.addColorStop(1, `rgba(${v},0)`); g.fillStyle = f; g.fillRect(x + dx - s, y + dy - s, 2 * s, 2 * s);
    }
  }
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.55 ? `rgba(0,0,0,${0.04 + r() * 0.1})` : `rgba(255,255,255,${0.04 + r() * 0.1})`; const s = 1 + r() * 1.8; g.fillRect(r() * n, r() * n, s, s); }
  ground = new THREE.CanvasTexture(c); ground.colorSpace = THREE.SRGBColorSpace; ground.wrapS = ground.wrapT = THREE.RepeatWrapping; ground.anisotropy = 8;
  return ground;
}
// one color for each letter, darker in the low octaves and paler in the high ones
export const barColor = (pitch) => "#" + new THREE.Color().setHSL((((pitch % 12) + 12) % 12 / 12 + 0.985) % 1, 0.78, [0.27, 0.32, 0.37, 0.43, 0.58, 0.7, 0.8][Math.floor(pitch / 12) + 3] ?? 0.43).getHexString();
export const CORD = { rest: "#a01228", lit: "#ff5cb0" };
const dark = (c, k = 0.7) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();

// ---------- shapes ----------
// Everything is made of boxes. A part's own space: x and z from -0.5 to 0.5, y from 0 to 1, and it
// points toward +x.
function paintGeo(g, color) {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.deleteAttribute("uv");
  return g.index ? g.toNonIndexed() : g;
}
const box = (x0, y0, z0, x1, y1, z1, color) => paintGeo(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), color);
// a shape in the x-y plane, pushed out from z0 to z1
function slab(points, z0, z1, color) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return paintGeo(new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0), color);
}
const can = (r0, r1, y0, y1, color) => paintGeo(new THREE.CylinderGeometry(r1, r0, y1 - y0, 24).translate(0, (y0 + y1) / 2, 0), color);
// a square block with a round hole through it, and a ring
function holed(h) {
  const s = new THREE.Shape([[-G, -G], [G, -G], [G, G], [-G, G]].map((p) => new THREE.Vector2(...p)));
  s.holes.push(new THREE.Path().absarc(0, 0, HOLE, 0, 2 * Math.PI, true));
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2);
}
// the floor of a lift, open in the middle for a cup and the bar that carries it
function shaft(h) {
  const s = new THREE.Shape([[-G, -G], [G, -G], [G, G], [-G, G]].map((p) => new THREE.Vector2(...p))), r = 0.225, w = 0.05, a = Math.asin(w / r), hole = new THREE.Path();
  hole.moveTo(w, -0.38).lineTo(-w, -0.38).absarc(0, 0, r, -Math.PI / 2 - a, Math.PI / 2 + a, true).lineTo(-w, 0.38).lineTo(w, 0.38).absarc(0, 0, r, Math.PI / 2 - a, -Math.PI / 2 + a, true);
  s.holes.push(hole);
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 16 }).rotateX(-Math.PI / 2);
}
const ringGeo = (r0, r1, y, color) => paintGeo(new THREE.LatheGeometry([[r0, 0.1], [r1, 0.1], [r1, y], [r0, y], [r0, 0.1]].map((p) => new THREE.Vector2(...p)), 40), color);
// a square with round corners, from y0 to y1
function round(half, r, y0, y1, color) {
  const pts = [];
  for (let i = 0; i < 4; i++) for (let k = 0; k <= 6; k++) { const a = ((i + k / 6) * Math.PI) / 2, s = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i]; pts.push([s[0] * (half - r) + r * Math.cos(a), s[1] * (half - r) + r * Math.sin(a)]); }
  return slab(pts, 0, y1 - y0, color).rotateX(-Math.PI / 2).translate(0, y0, 0);
}
const G = 0.485;   // parts stop just short of their cell, so each cube reads as its own

// a floor with a post in each corner and a wall on every side that's closed. open[0] is +x, then
// +z, -x, -z.
function tray(open, color, arrow) {
  const wall = dark(color, 0.86), out = [box(-G, 0, -G, G, 0.18, G, color)], p = 0.27;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = [sx * G, sx * p].sort((a, b) => a - b), z = [sz * G, sz * p].sort((a, b) => a - b);
    out.push(box(x[0], 0.18, z[0], x[1], 0.5, z[1], wall));
  }
  if (!open[0]) out.push(box(p + 0.06, 0.18, -p, G, 0.5, p, wall));
  if (!open[2]) out.push(box(-G, 0.18, -p, -p - 0.06, 0.5, p, wall));
  if (!open[1]) out.push(box(-p, 0.18, p + 0.06, p, 0.5, G, wall));
  if (!open[3]) out.push(box(-p, 0.18, -G, p, 0.5, -p - 0.06, wall));
  if (arrow) out.push(chevron(dark(color, 0.62)));
  return out;
}
function chevron(color) {
  const g = slab([[0.2, 0], [0, 0.17], [-0.12, 0.17], [0.08, 0], [-0.12, -0.17], [0, -0.17]], 0, 0.012, color);
  return g.rotateX(-Math.PI / 2).translate(0, 0.18, 0);
}
// The painted side of a flipper or a seesaw. The green one has a shallow divot in the middle, so its shading
// tells it from the red one without seeing color.
const GREEN = "#17692f", RED = "#b3231f", ARM = "#efe6d2", DIVOT = 0.05;
// a board with the round opening of a divot through it
function drilled(x0, x1, y0, y1, color) {
  const s = new THREE.Shape([[x0, -0.29], [x1, -0.29], [x1, 0.29], [x0, 0.29]].map((p) => new THREE.Vector2(...p)));
  s.holes.push(new THREE.Path().absarc((x0 + x1) / 2, 0, DIVOT, 0, 2 * Math.PI, true));
  return paintGeo(new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2).translate(0, y0, 0), color);
}
// the divot itself, `deep` into the face at `y`, which looks up or down. It gets a little darker toward the bottom.
// Far smaller than a marble, or it looks like a cup to hold one. Red and blue fade faster, so the shine does not turn it gray.
function divot(x, y, up, deep) {
  const R = (DIVOT ** 2 + deep ** 2) / (2 * deep), a = Math.asin(DIVOT / R), pts = [];
  for (let i = 0; i <= 10; i++) { const q = (i / 10) * a; pts.push(new THREE.Vector2(R * Math.sin(q), R - deep - R * Math.cos(q))); }
  const g = new THREE.LatheGeometry(pts.reverse(), 36), at = g.attributes.position, dim = Array.from({ length: at.count }, (_, i) => 1 - 0.4 * Math.min(1, -at.getY(i) / deep)), c = new THREE.Color(GREEN);
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(dim.flatMap((k) => [c.r * k ** 4, c.g * k, c.b * k ** 3])), 3)); g.deleteAttribute("uv");
  return (up ? g : g.rotateX(Math.PI)).translate(x, y, 0).toNonIndexed();
}
const face = (on, x0, x1, y0, y1, deep = 0.016) => (on ? [drilled(x0, x1, y0, y1, GREEN), divot((x0 + x1) / 2, y1 > 0 ? y1 : y0, y1 > 0, deep)] : [box(x0, y0, -0.29, x1, y1, 0.29, RED)]);
const feet = (s, top, color) => [-1, 1].map((k) => box(Math.min(s * 0.36, s * G), 0, Math.min(k * 0.36, k * G), Math.max(s * 0.36, s * G), top, Math.max(k * 0.36, k * G), color));
const SHAPES = {
  track: (open) => tray(open, COLORS.track, true),
  plate: (open) => tray(open, COLORS.plate),
  stopper: (open) => [...tray(open, COLORS.stopper, true), box(0.34, 0.18, -0.12, 0.47, 0.19, 0.12, "#2c2150")],
  switch: () => { const c = COLORS.switch; return [box(-0.42, 0, -0.32, 0.42, 0.2, 0.32, c), box(-0.34, 0.2, -0.24, 0.34, 0.27, 0.24, dark(c, 0.75)), box(-0.27, 0.27, -0.055, 0.27, 0.275, 0.055, "#10141d")]; },
  lamp: () => { const c = COLORS.lamp; return [box(-0.36, 0, -0.36, 0.36, 0.12, 0.36, c), can(0.24, 0.24, 0.12, 0.2, "#c9a24a"), can(0.2, 0.2, 0.2, 0.3, dark("#c9a24a", 0.8))]; },
  // a hollow wooden box for a bar to lie across
  note: () => { const c = COLORS.note; return [box(-G, 0, -G, G, 0.1, G, c)]; },
  drain: () => { const c = COLORS.drain; return [paintGeo(holed(0.17), c), ringGeo(HOLE, 0.36, 0.186, "#c9a24a")]; },
  // four posts, with a floor at the bottom and a lid at the top
  lift(ends) {
    const c = COLORS.lift, w = dark(c, 0.8), out = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      out.push(box(Math.min(x * G, x * 0.37), 0, Math.min(z * G, z * 0.37), Math.max(x * G, x * 0.37), 1, Math.max(z * G, z * 0.37), c));
      out.push(box(Math.min(x * 0.37, x * 0.33), 0, z * 0.42 - 0.02, Math.max(x * 0.37, x * 0.33), 1, z * 0.42 + 0.02, "#3a4152"));   // the chain
    }
    if (ends[0]) out.push(paintGeo(shaft(0.125), w), paintGeo(new THREE.PlaneGeometry(0.76, 0.8).rotateX(-Math.PI / 2).translate(0, 0.012, 0), "#101713"));
    if (ends[1]) out.push(box(-G, 0.8, -G, G, 1, G, w), chevron(dark(c, 0.5)).translate(0, 0.82, 0));
    return out;
  },
  // planks with a frame around them
  wall() {
    const c = COLORS.wall, out = [box(-0.44, 0.03, -0.44, 0.44, 0.97, 0.44, dark(c, 0.5))];
    for (let i = 0; i < 4; i++) { const y = 0.02 + i * 0.241, k = [1, 0.9, 1.06, 0.95][i]; out.push(box(-0.465, y, -0.465, 0.465, y + 0.226, 0.465, dark(c, k))); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) out.push(box(Math.min(x * G, x * 0.36), 0, Math.min(z * G, z * 0.36), Math.max(x * G, x * 0.36), 1, Math.max(z * G, z * 0.36), dark(c, 0.76)));
    return out;
  },
  // a post in the middle of a base, with a sleeve on each side that a panel's rod slides in
  bumper() {
    const c = COLORS.bumper, w = "#2f3a4a", out = [box(-0.38, 0, -0.38, 0.38, 0.06, 0.38, w), box(-0.13, 0.06, -0.13, 0.13, 0.92, 0.13, w), box(-0.2, 0.9, -0.2, 0.2, 0.985, 0.2, c)];
    for (let i = 0; i < 4; i++) out.push(box(0.13, 0.3, -0.13, 0.17, 0.56, 0.13, dark(w, 0.65)).rotateY((-i * Math.PI) / 2));
    return out;
  },
  ramp() {
    const c = COLORS.ramp, w = dark(c, 0.86);
    const slope = slab([[-G, 0], [G, 0], [G, 0.18], [-G, 1.15]], -0.33, 0.33, c);
    const side = [[-G, 0], [G, 0], [G, 0.5], [-G, 1.47]];
    return [slope, slab(side, -G, -0.33, w), slab(side, 0.33, G, w)];
  },
  lever: (open) => tray(open, COLORS.lever),
  gate: (open) => [...tray(open, COLORS.gate)],
  trigger(legs) {
    const c = COLORS.trigger, w = dark(c, 0.86), out = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = [sx * G, sx * 0.3].sort((a, b) => a - b), z = [sz * G, sz * 0.3].sort((a, b) => a - b);
      out.push(box(x[0], 0, z[0], x[1], 0.62, z[1], w));
    }
    if (!legs) for (const s of [-1, 1]) {
      const a = [s * G, s * 0.34].sort((p, q) => p - q);
      out.push(box(-0.3, 0, a[0], 0.3, 0.2, a[1], c), box(a[0], 0, -0.3, a[1], 0.2, 0.3, c));
    }
    return out;
  },
  pad() {
    const c = COLORS.pad;
    return [box(-G, 0, -G, G, 0.12, G, dark(c, 0.8)), box(-0.18, 0.12, -0.18, 0.18, 0.2, 0.18, "#2b3340")];
  },
  source: () => [box(-0.2, 0.3, -0.2, 0.2, 0.32, 0.2, "#000")],   // never seen: the jar is in jar.js
  tally(legs) {
    const c = COLORS.tally, w = dark(c, 0.8), out = [];
    for (const s of [-1, 1]) {
      const a = [s * G, s * 0.33].sort((p, q) => p - q);
      const low = legs ? 0.48 : 0.02;
      out.push(box(-G, low, a[0], G, 0.985, a[1], c), box(a[0], low, -0.33, a[1], 0.985, 0.33, w));
      if (legs) out.push(...feet(s, 0.48, w));
    }
    return out;
  },
  label: () => [box(-0.05, 0, -0.05, 0.05, 0.3, 0.05, "#5c6577"), box(-0.2, 0, -0.2, 0.2, 0.05, 0.2, "#5c6577")],
};
const geoCache = new Map();
function shape(name, make) {
  if (!geoCache.has(name)) geoCache.set(name, mergeGeometries(make()));
  return geoCache.get(name);
}
// A pusher's panel, facing +x with its front at x = 0. Next to a track it's narrow enough to go in at the end.
const PANEL = 0.485;
const panelGeo = (narrow) => () => {
  const c = COLORS.bumper, z = narrow ? 0.25 : 0.35, y = narrow ? 0.2 : 0.09;
  return [box(-0.07, y, -z, 0, 0.74, z, c), box(-0.09, 0.29, -0.14, -0.07, 0.57, 0.14, dark(c, 0.6)), box(-0.36, 0.4, -0.03, -0.08, 0.46, 0.03, "#dfe4ec")];
};
// the spring around the rod, one unit long
class Coil extends THREE.Curve { getPoint(t, to = new THREE.Vector3()) { const a = t * Math.PI * 2 * 3.5; return to.set(t, 0.11 * Math.cos(a), 0.11 * Math.sin(a)); } }
const coilGeo = () => [paintGeo(new THREE.TubeGeometry(new Coil(), 80, 0.022, 6), "#ffcf4a")];
const plateGeo = (color) => () => [box(-0.4, -0.03, -0.31, 0.4, 0.03, 0.31, color), box(-0.05, -0.17, -0.31, 0.05, -0.03, 0.31, dark(color, 0.6))];

// ---------- words and numbers ----------
const texCache = new Map();
// a long sign goes on a few lines, about as long as each other
function wrap(text) {
  if (text.length <= 22) return [text];
  const most = Math.max(16, Math.ceil(text.length / Math.ceil(text.length / 22)) + 2), out = [""];
  for (const w of text.split(" ")) if (out.at(-1) && out.at(-1).length + w.length >= most) out.push(w); else out[out.length - 1] += (out.at(-1) && " ") + w;
  return out;
}
function words(text, { color = "#1b1a18", size = 128, bg = null, weight = 700, pad = 0, fill = 0.74 } = {}) {
  const k = [text, color, bg, pad, size].join("|");
  if (texCache.has(k)) return texCache.get(k);
  const c = document.createElement("canvas"), g = c.getContext("2d"), font = `${weight} ${size * fill}px Rubik, system-ui, sans-serif`;
  g.font = font;
  const lines = wrap(text), step = size * 0.86;
  c.width = Math.max(size, Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width)) + pad * 2)); c.height = size + step * (lines.length - 1);
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, c.width, c.height, size * 0.22); g.fill(); }
  g.font = font; g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle";
  lines.forEach((l, i) => g.fillText(l, c.width / 2, size * 0.54 + step * i));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.userData = { ratio: c.width / c.height, tall: c.height / size };
  if (texCache.size > 600) texCache.clear();   // tallies make a new one per number
  texCache.set(k, t);
  return t;
}

const ROLL = new THREE.Vector3(), TURN = new THREE.Quaternion(), WHITE = new THREE.Color("#fff");
const envs = new WeakMap();
// The inside of a drain. It's as deep as it looks, whatever is under it: a disc over the hole pushes back
// everything that's been drawn there, and then the inside goes in, and the marbles falling down it.
const well = { disc: new THREE.CircleGeometry(HOLE + 0.004, 40).rotateX(-Math.PI / 2), wall: (() => {
  const g = new THREE.CylinderGeometry(HOLE, HOLE, 1.7, 40, 6, true), p = g.attributes.position, c = new Float32Array(p.count * 3), top = new THREE.Color("#8a6a34"), low = new THREE.Color("#040506");
  for (let i = 0; i < p.count; i++) top.clone().lerp(low, Math.min(1, (Math.max(0, 0.85 - p.getY(i)) / 0.75) ** 0.6)).toArray(c, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g.translate(0, -0.85, 0);
})(),
  // first mark where the hole can be seen, then, only there, push everything back
  mark: new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }),
  clear: new THREE.ShaderMaterial({ transparent: true, depthFunc: THREE.AlwaysDepth, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.ZeroStencilOp, vertexShader: "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "void main(){ gl_FragColor = vec4(.004, .005, .006, 1.); gl_FragDepth = 1.; }" }),
  inside: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, transparent: true }) };
// a shallow bowl a marble sits in, with its bottom at 0
function cupGeo() {
  const pts = [], n = 8, a = 0.82;
  for (let i = 0; i <= n; i++) { const q = (i / n) * a; pts.push(new THREE.Vector2(0.228 * Math.sin(q), 0.22 - 0.228 * Math.cos(q))); }
  for (let i = n; i >= 0; i--) { const q = (i / n) * a; pts.push(new THREE.Vector2(0.258 * Math.sin(q), 0.22 - 0.258 * Math.cos(q))); }
  return new THREE.LatheGeometry(pts.reverse(), 28);
}
const LEAN = 0.95;   // how far back a card on the floor leans
const bulbGeo = new THREE.SphereGeometry(0.33, 28, 20);
// A cord fills up with pink from one end: `fill` is how far it has got, from the end `back` says, and
// `heat` how pink that part is. While `only` is on, just the glowing part is drawn, for the bloom.
function cordMat(faint, only) {
  const m = new THREE.MeshBasicMaterial({ color: CORD.rest, transparent: faint, opacity: faint ? 0.2 : 1 });
  m.userData = { fill: { value: 0 }, back: { value: 0 }, heat: { value: 0 }, only, pink: { value: new THREE.Color(CORD.lit) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData);
    s.vertexShader = s.vertexShader.replace("void main() {", "varying float along; uniform float back;\nvoid main() {\nalong = back > .5 ? 1. - uv.x : uv.x;");
    s.fragmentShader = s.fragmentShader.replace("void main() {", "varying float along; uniform float fill, heat, only; uniform vec3 pink;\nvoid main() {")
      .replace("#include <opaque_fragment>", "float on = heat * clamp((fill - along) / max(fwidth(along), 1e-5) + .5, 0., 1.);\noutgoingLight = only > .5 ? pink * on : mix(outgoingLight, pink, on);\n#include <opaque_fragment>");
  };
  return m;
}
const OFF = new THREE.Color("#8f8b80"), LIT = new THREE.Color("#ffd98a");
let glows = null;
function glowMap() {
  if (glows) return glows;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, "rgba(255,255,255,.9)"); f.addColorStop(0.3, "rgba(255,255,255,.42)"); f.addColorStop(0.65, "rgba(255,255,255,.1)"); f.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  return (glows = new THREE.CanvasTexture(c));
}
const smooth = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

export class World {
  constructor(renderer, { floor = true, room = null } = {}) {
    this.scene = new THREE.Scene();
    if (!envs.has(renderer)) {
      const pm = new THREE.PMREMGenerator(renderer);
      envs.set(renderer, pm.fromScene(new RoomEnvironment(), 0.04).texture);
    }
    this.scene.environment = envs.get(renderer);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, envMapIntensity: 0.55 });
    this.matSel = this.mat.clone(); this.matSel.emissive.set("#ffb347"); this.matSel.emissiveIntensity = 0.28;
    this.matGhost = this.mat.clone(); this.matGhost.transparent = true; this.matGhost.opacity = 0.62;
    this.matFaint = this.mat.clone(); Object.assign(this.matFaint, { transparent: true, opacity: 0.13, depthWrite: false });
    this.matBad = this.mat.clone(); this.matBad.emissive.set("#ff2c3c"); this.matBad.emissiveIntensity = 0.75;


    this.scene.add((this.hemi = new THREE.HemisphereLight("#dfe8ff", "#4b4038", 0.55)));
    this.sun = new THREE.DirectionalLight("#fff1dc", 2.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    this.only = { value: 0 };   // see cordMat
    this.parts = new Map();     // id -> { sig, group, part, ... }
    this.cords = new Map();     // "a-b" -> { sig, mesh, a, b, points }
    this.marbles = new Map();   // marble id -> mesh
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.level = null;
    // the nearest few lit lamps really shine on what's around them
    this.shine = floor ? Array.from({ length: 4 }, () => { const l = new THREE.PointLight("#ffb14a", 0, 3, 1.6); this.scene.add(l); return l; }) : [];
    if (floor) this.addFloor();
    if (floor && Object.hasOwn(ROOMS, room)) this.setRoom(room);
  }

  addFloor() {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { eye: { value: new THREE.Vector3() }, line: { value: new THREE.Color("#8b98b5") }, reach: { value: 40 }, strength: { value: 0.3 }, edge: { value: new THREE.Vector4(-1e6, -1e6, 1e6, 1e6) } },
      vertexShader: "varying vec3 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec3 p; uniform vec3 eye, line; uniform float reach, strength; uniform vec4 edge;
        float grid(float s){ vec2 q = p.xz / s, w = fwidth(q); vec2 g = abs(fract(q - .5) - .5) / w; return (1. - min(min(g.x, g.y), 1.)) * clamp(1.4 - max(w.x, w.y) * 3., 0., 1.); }
        void main(){ if (p.x < edge.x || p.z < edge.y || p.x > edge.z || p.z > edge.w) discard; float a = max(grid(1.) * .55, grid(4.)) * strength * (1. - smoothstep(reach * .5, reach, distance(p.xz, eye.xz))); gl_FragColor = vec4(line, a);
          #include <colorspace_fragment>
        }`,
    });
    this.grid = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m);
    // the ground stays at the bottom whatever level the grid is on, so shadows show how high things are
    const g = new THREE.MeshStandardMaterial({ map: groundMap(), roughness: 1, metalness: 0, envMapIntensity: 0.2, transparent: true, depthWrite: false });
    this.groundReach = { value: 40 };
    g.onBeforeCompile = (s) => {
      s.uniforms.reach = this.groundReach;
      s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 atWorld;\nvoid main() {").replace("#include <uv_vertex>", "atWorld = (modelMatrix * vec4(position, 1.)).xyz;\nvMapUv = atWorld.xz / 8.;");
      s.fragmentShader = s.fragmentShader.replace("void main() {", "varying vec3 atWorld; uniform float reach;\nvoid main() {")
        .replace("#include <opaque_fragment>", "diffuseColor.a *= 1. - smoothstep(reach * .3, reach, distance(atWorld.xz, cameraPosition.xz));\n#include <opaque_fragment>");
    };
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), g);
    this.ground.receiveShadow = true; this.ground.renderOrder = -2; this.grid.renderOrder = -1;
    // hazy at the horizon, where the ground fades out, and darker higher up
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 48), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { low: { value: new THREE.Color(FLOOR.far) }, high: { value: new THREE.Color(FLOOR.sky) } },
      vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 10., 1.); gl_Position.z = 0.; }",
      fragmentShader: `varying vec3 d; uniform vec3 low, high;
        void main(){ gl_FragColor = vec4(mix(low, high, smoothstep(0., .3, normalize(d).y)), 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.scene.add(this.grid, this.ground, this.sky);
  }

  // a room in place of the plain ground
  setRoom(name) {
    const was = this.room, room = ROOMS[name].make();
    if (was) { this.scene.remove(was.group); was.dispose(); }
    this.room = room; this.scene.add(room.group);
    this.scene.remove(this.ground, this.sky);
    this.scene.background = new THREE.Color(room.look.outside);
    const [sky, ground, k] = room.look.hemi;
    this.hemi.color.set(sky); this.hemi.groundColor.set(ground); this.hemi.intensity = k; this.sun.color.set(room.look.sun);
    this.centered = false;
    if (this.design) this.stretch(this.design);
  }
  // the spot on the floor, or on anything else flat in the room, that a ray hits first: null if that's a wall
  floorAt(o, v) {
    const ray = new THREE.Raycaster(new THREE.Vector3(...o), new THREE.Vector3(...v)), seen = [];
    this.room.group.traverseVisible((m) => { if (m.isMesh) seen.push(m); });
    const h = ray.intersectObjects(seen, false)[0];
    return h && h.face.normal.clone().transformDirection(h.object.matrixWorld).y > 0.5 ? { t: h.distance, at: h.point } : null;
  }
  // how far along a ray from the camera the first of these parts really is: its shape, not its cell
  touch(camera, dir, ids) {
    const ray = new THREE.Raycaster(camera.position, dir, 0.6);
    ray.camera = camera;   // signs always face it
    let best;
    for (const id of ids) {
      const group = this.parts.get(id)?.group, seen = [];
      if (!group) continue;
      group.updateWorldMatrix(true, true);
      group.traverseVisible((m) => { if ((m.isMesh || m.isSprite) && m.layers.test(ray.layers)) seen.push(m); });
      const h = ray.intersectObjects(seen, false)[0];
      if (h && !(best < h.distance)) best = h.distance;
    }
    return best;
  }
  // Another machine goes in the middle of the room. After that the room only grows to stay under what's
  // built, a few cells past it, and comes back in when that's gone.
  stretch(design) {
    const b = design.bounds(), room = this.room, [w, d] = room.size, k = room.margin;
    if (!this.centered) {
      const x = b ? Math.round((b.min[0] + b.max[0] + 1) / 2) : 0, z = b ? Math.round((b.min[2] + b.max[2] + 1) / 2) : 0;
      this.home = [x - w / 2, z - d / 2, x + w / 2, z + d / 2];
    }
    const h = this.home, to = b ? [Math.min(h[0], b.min[0] - k), Math.min(h[1], b.min[2] - k), Math.max(h[2], b.max[0] + 1 + k), Math.max(h[3], b.max[2] + 1 + k)] : h;
    if (!this.centered) { this.centered = true; this.edges = this.goal = to; this.settle(to); }
    else if (to.some((v, i) => v !== this.goal[i])) { this.goal = to; this.from = { at: performance.now(), edges: this.edges }; }
  }
  settle(to) { this.edges = to; this.room.place(...to); this.grid.material.uniforms.edge.value.set(...to); }

  // show a design. `selected` ids are lit up, `ghost` ids are see-through, `bad` ids are red, and
  // parts above `level` are faint.
  setDesign(design, { stands = design, selected = new Set(), ghost = new Set(), bad = new Set(), level = null } = {}) {
    this.design = design; this.level = level;
    if (this.room) this.stretch(stands);
    const seen = new Set();
    for (const p of design.parts.values()) {
      seen.add(p.id);
      let open = null;
      if (p.kind === "bumper") open = DIRS.map(([x, z]) => SHOVES.has(design.at(p.x + x, p.y, p.z + z)?.kind));   // where its panel has to be narrow
      if (p.kind === "lift") open = [-1, 1].map((k) => design.at(p.x, p.y + k, p.z)?.kind !== "lift");   // is it the bottom, is it the top
      if (["track", "plate", "stopper", "lever", "gate"].includes(p.kind)) {
        const w = design.sides(p);   // turned into the part's own space
        open = [0, 1, 2, 3].map((d) => w[(d + p.dir) % 4]);
      }
      const look = level !== null && p.y > level && !ghost.has(p.id) && !selected.has(p.id) ? "faint" : bad.has(p.id) ? "bad" : ghost.has(p.id) ? "ghost" : selected.has(p.id) ? "sel" : "";
      const sig = JSON.stringify([p.kind, p.x, p.y, p.z, p.dir, open, p.text, p.every, p.off, p.tx, p.ty, p.tz, p.on, p.pitch, look, p.kind === "pad" && [throwPath(design, p).g, throwPath(design, p).mouth]]);
      const old = this.parts.get(p.id);
      if (old?.sig === sig) { old.part = p; continue; }
      if (old) this.root.remove(old.group);
      const made = this.build(p, open, look);
      made.sig = sig; made.part = p;
      this.parts.set(p.id, made);
      this.root.add(made.group);
    }
    for (const [id, o] of this.parts) if (!seen.has(id)) { this.root.remove(o.group); this.parts.delete(id); }

    const live = new Set();
    for (const [a, b] of design.cords) {
      const pa = design.parts.get(a), pb = design.parts.get(b), faint = level !== null && Math.max(pa.y, pb.y) > level;
      const  k = a + "-" + b, color = CORD.rest;
      const sig = JSON.stringify([pa.x, pa.y, pa.z, pa.kind, pb.x, pb.y, pb.z, pb.kind, color, faint]);
      live.add(k);
      if (this.cords.get(k)?.sig === sig) continue;
      this.dropCord(k);
      const curve = cordCurve(anchor(pa), anchor(pb));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.036, 8), cordMat(faint, this.only));
      mesh.layers.enable(3);
      mesh.castShadow = !faint;
      this.root.add(mesh);
      this.cords.set(k, { sig, mesh, a, b, long: anchor(pa).distanceTo(anchor(pb)), points: curve.getPoints(28) });
    }
    for (const k of [...this.cords.keys()]) if (!live.has(k)) this.dropCord(k);
    this.fitSun();
  }
  dropCord(k) {
    const c = this.cords.get(k);
    if (!c) return;
    this.root.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh.material.dispose();
    this.cords.delete(k);
  }

  build(p, open, look) {
    const mat = look === "faint" ? this.matFaint : look === "bad" ? this.matBad : look === "ghost" ? this.matGhost : look === "sel" ? this.matSel : this.mat;
    const group = new THREE.Group(), o = { group }, see = { ghost: 0.6, faint: 0.15 }[look] ?? 1;
    group.position.set(p.x + 0.5, p.y, p.z + 0.5);
    const turned = new THREE.Group();
    if (p.dir !== undefined) turned.rotation.y = (-p.dir * Math.PI) / 2;
    group.add(turned);
    const add = (geo, to = turned) => { const m = new THREE.Mesh(geo, mat); m.castShadow = look !== "faint"; m.receiveShadow = true; if (look !== "faint") m.layers.enable(1); to.add(m); return m; };
    // on the grass, parts that marbles fall through stand on legs, so there's a way out at the bottom
    const legs = p.y === 0 && this.grid && ["source", "tally", "trigger"].includes(p.kind);
    const body = add(shape(p.kind + (open ? open.map(Number).join("") : "") + (legs ? "-legs" : ""), () => SHAPES[p.kind](legs || open)));
    if (p.kind === "lever" || p.kind === "gate") {
      if (p.kind === "gate") {
        // a V on a pivot: one arm flat, one standing
        const v = new THREE.Group(), axle = "#26437c"; v.position.y = PIVOT; turned.add(v);
        // Only the side that stands up shows its color. Its paint goes back under the middle as it comes down.
        const arms = [1, -1].map((side) => {
          const lift = new THREE.Group(), on = side < 0 === !!p.on; v.add(lift);
          const arm = new THREE.Group(); arm.rotation.y = side < 0 ? Math.PI : 0; lift.add(arm);
          const plain = () => [box(0, THICK - 0.035, -0.29, 0.46, THICK - 0.008, 0.29, ARM), box(0, THICK - 0.041, -0.29, 0.46, THICK - 0.035, 0.29, on ? GREEN : RED)];
          lift.userData.wood = add(shape("gate-arm" + on, plain), arm);
          // the divot only opens once the arm stands, so lying flat it's an unmarked board
          if (on) lift.userData.cut = add(shape("gate-cut", () => [drilled(0, 0.46, THICK - 0.035, THICK - 0.008, ARM), drilled(0, 0.46, THICK - 0.041, THICK - 0.035, GREEN), divot(0.23, THICK - 0.041, false, 0.016)]), arm);
          lift.userData.paint = add(shape("gate-paint" + on, () => face(on, 0, 0.46, THICK - 0.012, THICK, 0.016)), arm);
          return lift;
        });
        add(shape("gate-axle", () => [box(-0.045, -0.045, -0.49, 0.045, 0.03, -0.29, axle), box(-0.045, -0.045, 0.29, 0.045, 0.03, 0.49, axle)]), v);
        // `k` is how far it has gone from leaning `side` to leaning the other way
        o.tip = (side, k) => {
          const up = side > 0 ? k : 1 - k;   // how far up the arm on the +x side is
          arms[0].rotation.z = up * STAND; arms[1].rotation.z = -(1 - up) * STAND;
          [up, 1 - up].forEach((q, i) => { const { paint, wood, cut } = arms[i].userData; if (cut) { cut.visible = q >= 0.9; wood.visible = !cut.visible; } paint.visible = q > 0.01; paint.scale.x = Math.max(0.01, q); });
        };
        return o;
      }
      // the flap turns around the middle on two arms, so a marble can sit between them
      const r = new THREE.Group(); r.position.y = 0.21; turned.add(r);
      // One side is green and the other is red. It lies on the way that's shut, so one of them is always up.
      add(shape("lever-flap" + !!p.on, () => [drilled(0.13, 0.475, -0.012, 0.012, ARM), ...face(!p.on, 0.13, 0.475, 0.012, 0.022), ...face(!!p.on, 0.13, 0.475, -0.022, -0.012), ...[-1, 1].map((k) => box(-0.03, -0.022, Math.min(k * 0.25, k * 0.3), 0.14, 0.022, Math.max(k * 0.25, k * 0.3), "#4a4038")), ...[-1, 1].map((k) => box(-0.05, -0.05, Math.min(k * 0.29, k * 0.49), 0.05, 0.05, Math.max(k * 0.29, k * 0.49), "#4a4038"))]), r);
      // the plate in the middle that a marble presses
      const plate = add(shape("lever-plate", () => [box(-0.2, 0, -0.24, 0.2, 0.05, 0.24, "#ffd36b")]));
      // `angle` is measured from the side it was lying on when it leaned `side`
      o.pose = (side, angle, press) => {
        r.rotation.z = side > 0 ? Math.PI - angle : angle;
        plate.position.y = 0.175 - 0.035 * press;
      };
    }
    if (p.kind === "pad") {
      o.spring = add(shape("pad-plate", () => [box(-0.4, 0, -0.4, 0.4, 0.07, 0.4, "#7fe3ab"), box(-0.22, 0.07, -0.22, 0.22, 0.085, 0.22, "#2f8f5c")]));
      const pts = [];
      for (let i = 0; i <= 60; i++) { const q = arc(this.design, p, i / 60); pts.push(new THREE.Vector3(q[0] - p.x - 0.5, q[1] - p.y, q[2] - p.z - 0.5)); }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: "#eafff2", dashSize: 0.14, gapSize: 0.16, transparent: true, opacity: look === "faint" ? 0.08 : look ? 1 : 0.6 }));
      line.computeLineDistances();
      group.add(line);
    }
    if (p.kind === "plate") {
      const ch = () => chevron("#8a5f10").scale(0.8, 1, 0.8).translate(0, 0.05 - 0.144 - 0.036 + 0.001, 0);
      o.plate = add(shape("plate", () => [box(-0.25, 0, -0.25, 0.25, 0.05, 0.25, "#ffd36b"), ch()]));
    }
    if (p.kind === "source") {
      body.visible = false;
      const turn = new THREE.Group(); turned.add(turn);
      const red = addJar(turn, { legs, glassOf: glass, look, on: !p.off });
      o.full = (on, shake) => { red(on && look !== "faint" && look !== "ghost"); turn.position.x = shake; };   // red while its way out is blocked, with a shudder each time it tries
    }
    if (p.kind === "drain" && look !== "faint" && look !== "ghost") {
      for (const [geo, m, order] of [[well.disc, well.mark, 10], [well.disc, well.clear, 10.5], [well.wall, well.inside, 11]]) { const q = new THREE.Mesh(geo, m); q.position.y = 0.176; q.renderOrder = order; group.add(q); }
    }
    if (p.kind === "lift") {
      const cup = () => add(shape("cup", () => [paintGeo(cupGeo(), "#efe9da"), box(-0.03, -0.06, -0.37, 0.03, -0.03, 0.37, "#8c93a3")]));
      o.cup = cup();
      if (open[0]) o.next = cup();   // the one coming up from under the floor
      // `t` is how far the chain has moved, up to a cell
      o.rise = (t, out) => {
        // at the top a cup waits for its marble to be pushed out, and goes on up into the lid
        o.cup.position.y = 0.18 + (open[1] ? 0.71 * smooth(0.55, 0.97, t) : t);
        if (out) o.cup.position.y -= 0.09 * smooth(0, 0.12, t) * (1 - smooth(0.6, 0.97, t));   // it ducks, so the marble can roll out
        if (o.next) { o.next.position.y = 0.18 - 1 + t; o.next.visible = t > 0.8; }
      };
      o.rise(0);
      // at the top a panel like a pusher's shoves the marble out
      if (open[1] && !open[0]) {
        const c = COLORS.bumper;
        add(shape("eject-back", () => [box(-G, 0.18, -0.27, -0.44, 0.78, 0.27, dark(COLORS.lift, 0.8)), box(-0.44, 0.38, -0.08, -0.41, 0.54, 0.08, "#2f3a4a")]));
        const panel = add(shape("eject", () => [box(-0.05, 0.2, -0.26, 0, 0.72, 0.26, c), box(-0.07, 0.34, -0.12, -0.05, 0.58, 0.12, dark(c, 0.6))]));
        const coil = add(shape("coil", coilGeo)); coil.position.set(-0.42, 0.46, 0);
        const rod = add(shape("eject-rod", () => [box(0, 0.435, -0.025, 1, 0.485, 0.025, "#dfe4ec")])); rod.position.x = -0.43;
        o.eject = (x) => { panel.position.x = x; coil.scale.x = x - 0.07 + 0.42; rod.scale.x = x - 0.06 + 0.43; };
        o.eject(EJECT);
      }
    }
    if (p.kind === "bumper") {
      const sides = open.map((narrow, d) => {
        const g = new THREE.Group(); g.rotation.y = (-d * Math.PI) / 2; turned.add(g);
        const coil = add(shape("coil", coilGeo), g); coil.position.set(0.17, 0.43, 0);
        return { half: narrow ? 0.25 : 0.35, coil, panel: add(shape("panel" + (narrow ? "-narrow" : ""), panelGeo(narrow)), g) };
      });
      o.push = (d, out) => { sides[d].panel.position.x = PANEL + out; sides[d].coil.scale.x = PANEL + out - 0.09 - 0.17; };
      o.half = (d) => sides[d].half;
      for (let d = 0; d < 4; d++) o.push(d, 0);
    }
    if (p.kind === "stopper") o.peg = add(shape("peg", () => [box(0.35, 0, -0.1, 0.46, 0.24, 0.1, "#fff6e4"), box(0.345, 0.17, -0.105, 0.465, 0.26, 0.105, "#e2412f")]));
    if (p.kind === "switch") {
      o.handle = new THREE.Group(); o.handle.position.y = 0.2; turned.add(o.handle);
      add(shape("handle", () => [box(-0.045, 0, -0.045, 0.045, 0.44, 0.045, "#cfd6e4"), paintGeo(new THREE.SphereGeometry(0.115, 20, 14).translate(0, 0.47, 0), "#ff4b3a")]), o.handle);
      o.at = null;
    }
    if (p.kind === "lamp") {
      const m = new THREE.MeshStandardMaterial({ color: "#8f8b80", emissive: "#ffab2e", emissiveIntensity: 0, roughness: 0.25, transparent: see < 1, opacity: see });
      const bulb = new THREE.Mesh(bulbGeo, m); bulb.position.y = 0.56; bulb.castShadow = !look; bulb.layers.enable(1); group.add(bulb);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color: "#ffb84a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      halo.position.y = 0.56; halo.scale.setScalar(1.5); group.add(halo);
      // `k` is how lit it is
      o.glow = (k) => { m.emissiveIntensity = 1.5 * k; m.color.copy(OFF).lerp(LIT, k); halo.material.opacity = 0.6 * k * see; halo.visible = k > 0.01; };
      o.glow(p.on ? 1 : 0);
    }
    if (p.kind === "trigger") o.flap = add(shape("flap", () => [box(-0.31, 0, -0.31, 0.31, 0.05, 0.31, "#fff0b8")]));
    if (p.kind === "note") {
      const c = barColor(p.pitch), bar = new THREE.Group(); turned.add(bar);
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, envMapIntensity: 0.7, emissive: look === "sel" ? "#ffb347" : look === "bad" ? "#ff2c3c" : c, emissiveIntensity: look === "sel" ? 0.22 : look === "bad" ? 0.5 : 0, transparent: see < 1, opacity: see, depthWrite: look !== "faint" });
      const tile = () => [round(0.45, 0.07, 0.1, 0.18, "#fff")];
      add(shape("tile", tile), bar).material = m;
      // the same tile again, only in the picture the glow is made from
      const aura = new THREE.Mesh(shape("tile", tile), new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      aura.layers.set(3); aura.visible = false; bar.add(aura);
      // the name reads from the front whichever way the tile points
      const ink = "#1b1a18", t = words(noteName(p.pitch), { color: ink, size: 128 }), tall = Math.min(0.4, 0.62 / t.userData.ratio), name = new THREE.Mesh(new THREE.PlaneGeometry(tall * t.userData.ratio, tall), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: see, depthWrite: false }));
      name.rotation.set(-Math.PI / 2, 0, 0); name.position.set(0, 0.184, 0); group.add(name);
      if (!look || look === "sel") bar.add(new THREE.Mesh(shape("bar-way", () => [chevron("#fff").scale(0.5, 1, 0.62).translate(0.27, 0.102, 0)]), new THREE.MeshBasicMaterial({ color: ink, transparent: true, opacity: 0.7 }))).children.at(-1).position.x = 0.07;
      const own = m.emissiveIntensity, rest = m.color.clone(), glow = m.emissive.clone(), hot = rest.clone().lerp(new THREE.Color("#fff"), 0.22);
      // `k` is how hard it's still ringing, `t` how many beats ago it was struck
      o.ring = (k, t) => {
        bar.position.y = -0.012 * k * Math.cos(t * 11); bar.rotation.z = 0.012 * k * Math.sin(t * 9); name.position.y = 0.184 + bar.position.y;
        m.color.copy(rest).lerp(hot, k); m.emissive.copy(glow).lerp(hot, k); m.emissiveIntensity = own + 0.42 * k;
        aura.visible = k > 0.01 && look !== "faint"; aura.material.color.copy(hot).multiplyScalar(0.55 * k);
      };
    }
    if (p.kind === "tally") {
      o.faces = [];
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.6), new THREE.MeshBasicMaterial({ transparent: true, opacity: see }));
        f.rotation.y = (i * Math.PI) / 2;
        f.position.set(Math.sin(f.rotation.y) * 0.492, legs ? 0.735 : 0.5, Math.cos(f.rotation.y) * 0.492);
        f.userData.k = legs ? 0.74 : 1; f.scale.x = f.userData.k;
        group.add(f); o.faces.push(f);
      }
    }
    if (p.kind === "label") {
      const t = words(p.text || "Label", { color: p.text ? "#f3f5fa" : "#8c95a8", bg: look === "sel" ? "#6b4a1c" : "#2a3140", pad: 30 });
      const tall = 0.56 * t.userData.tall, wide = tall * t.userData.ratio;
      if (p.y === 0 && this.grid) {
        // on the floor it's a card that leans back, low enough not to hide what's behind it
        body.visible = false; o.sign = new THREE.Group(); o.long = wide > 1.6;
        const card = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: see, side: THREE.DoubleSide }));
        card.rotation.x = -LEAN; card.position.y = 0.02 + (tall / 2) * Math.cos(LEAN); o.sign.add(card);
      } else {
        o.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: see }));
        o.sign.scale.set(wide, tall, 1);
        o.sign.position.y = 0.3 + tall / 2;
      }
      group.add(o.sign);
    }
    return o;
  }

  // the light's shadow covers what's built
  fitSun() {
    const b = this.design.bounds() ?? { min: [0, 0, 0], max: [1, 1, 1] };
    const c = b.min.map((v, i) => (v + b.max[i] + 1) / 2), r = Math.hypot(...b.max.map((v, i) => v + 1 - b.min[i])) / 2 + 2;
    this.sun.target.position.set(...c);
    this.sun.position.set(c[0] + r * 0.55, c[1] + r * 1.5, c[2] + r * 0.8);
    const s = this.sun.shadow.camera;
    s.left = s.bottom = -r; s.right = s.top = r; s.near = 0.1; s.far = r * 4;
    s.updateProjectionMatrix();
  }

  marble(id, at, size, live) {
    live.add(id);
    let mesh = this.marbles.get(id);
    if (!mesh) {
      this.marbles.set(id, (mesh = new THREE.Mesh(marbleGeo, glass(id))));
      mesh.castShadow = true; mesh.layers.enable(1); mesh.position.set(...at);
      mesh.rotation.set(id * 1.7, id * 2.3, 0.6);
      this.scene.add(mesh);
    }
    // it turns as it rolls
    ROLL.set(at[2] - mesh.position.z, 0, mesh.position.x - at[0]);
    const far = ROLL.length();
    if (far > 1e-5 && far < 2) mesh.quaternion.premultiply(TURN.setFromAxisAngle(ROLL.divideScalar(far), far / RADIUS));
    mesh.position.set(...at);
    mesh.scale.setScalar(Math.max(0.001, size));
    if (mesh.renderOrder) { mesh.material.dispose(); mesh.material = glass(id); mesh.renderOrder = 0; mesh.castShadow = true; mesh.layers.enable(1); }
    return mesh;
  }
  // it's `deep` down a drain: drawn after the inside of the hole, and darker the deeper it is
  sink(mesh, deep) {
    mesh.material = mesh.material.clone(); mesh.material.transparent = true; mesh.renderOrder = 12;
    const k = Math.max(0, 1 - Math.max(0, deep) / 0.95);
    mesh.material.color.setScalar(k); mesh.material.envMapIntensity *= k * k; mesh.material.clearcoat = k; mesh.material.specularIntensity = k;
    mesh.castShadow = deep < -0.1; mesh.layers.disable(1); mesh.visible = k > 0;
  }

  // draw it, with a glow around the cords that are lit
  render(renderer, camera, cell) {
    renderer.render(this.scene, camera);
    if (this.lit) bloom(renderer, this, camera, cell);
  }

  faded(p) { return this.level !== null && p.y > this.level; }

  // the cords these pulls run along: when each starts and is full, in parts of a beat
  runs(pulls) {
    const runs = new Map();
    for (const [from] of pulls) {
      const far = new Map([[from, 0]]), ways = [];
      for (let more = true; more;) {
        more = false;
        for (const c of this.cords.values()) for (const [a, b] of [[c.a, c.b], [c.b, c.a]]) if (far.has(a) && !far.has(b)) { far.set(b, far.get(a) + c.long); ways.push([c, far.get(a), a === c.b]); more = true; }
      }
      const all = Math.max(...far.values()) || 1;
      for (const [c, at, back] of ways) runs.set(c, { start: at / all, end: (at + c.long) / all, back });
    }
    return runs;
  }

  // A pull runs along the cords from the part that did it, and gets to the farthest one as the beat
  // ends. Whatever is on the cord moves in the next beat.
  pull(sim, t) {
    if (this.pulse?.sim !== sim || this.pulse.beat !== sim.beat || this.pulse.of !== this.design) this.pulse = { sim, beat: sim.beat, of: this.design, runs: this.runs(sim.pulls), last: this.runs(sim.wasPulls) };
    this.lit = this.ringing;
    for (const c of this.cords.values()) {
      const r = this.pulse.runs.get(c), was = this.pulse.last.has(c), u = r ? Math.min(1, Math.max(0, (t - r.start) / (r.end - r.start))) : 0, { fill, back, heat } = c.mesh.material.userData;
      // full when the other end acts, and then it goes dark again
      if (r) { fill.value = u; back.value = r.back ? 1 : 0; heat.value = 1; } else { fill.value = was ? 1 : 0; heat.value = was ? 1 - smooth(0.05, 0.6, t) : 0; }
      this.lit ||= heat.value > 0 && fill.value > 0;
    }
  }

  // `span` is about how far away the camera is, for how much floor to draw
  update(sim, t, camera, span = 30) {
    const bright = [];
    this.easing = this.ringing = false;
    const beat = Math.sin(Math.PI * Math.min(1, t / 0.55));
    const passed = new Set(sim.passed.map((p) => p.id));
    // the marble leaving each part, and the parts one is getting to or waiting in
    const leaving = new Map(), coming = new Set(), on = new Set();
    for (const m of sim.marbles) {
      const from = sim.design.at(...m.seg.from), to = sim.design.at(...m.seg.to);
      if (m.seg.kind === "roll") { if (from) leaving.set(from.id, m); if (to) coming.add(to.id); }
      else if (m.seg.kind === "land" || m.seg.kind === "fall") { if (to) coming.add(to.id); }
      else if (!m.fly && from) on.add(from.id);
    }
    const right = camera?.matrixWorld.elements, yaw = right ? Math.atan2(-right[2], right[0]) : 0;
    for (const [id, o] of this.parts) {
      const p = o.part;
      if (o.long !== undefined) o.sign.rotation.y = o.long ? (Math.cos(yaw) < 0 ? Math.PI : 0) : yaw;   // a card on the floor turns to you
      const now = sim.flipped.has(id), was = sim.wasFlipped.has(id), m = leaving.get(id);
      if (o.tip) {
        const k = m?.seg.tip ? tipped(over(m, marbleAt(sim, m, t))) * (now === was ? 1 - cordTip(t) : 1) : now === was ? 0 : cordTip(t);
        o.tip(was ? -1 : 1, k);
      }
      if (o.pose) {
        const x = m && gone(m, marbleAt(sim, m, t));
        const angle = now === was ? FLAT : m ? flapWith(x, t) : FLAT + (Math.PI - 2 * FLAT) * smooth(0.3, 0.85, t);
        o.pose(was ? -1 : 1, angle, Math.max(m ? 1 - smooth(0.25, 0.5, x) : on.has(id) ? 1 : 0, coming.has(id) ? smooth(0.68, 0.95, t) : 0));
      }
      if (o.plate) o.plate.position.y = 0.175 - 0.04 * Math.max(m ? 1 - smooth(0.25, 0.5, over(m, marbleAt(sim, m, t))) : on.has(id) ? 1 : 0, coming.has(id) ? smooth(0.68, 0.95, t) : 0);
      if (o.full) o.full(sim.blocked.has(id), sim.tried.has(id) ? 0.05 * Math.sin(t * 6 * Math.PI) * (1 - t) : 0);
      if (o.rise) o.rise(sim.beat && !sim.stuck.has(sim.top(p).id) ? t : 0, !!m && m.seg.to[1] === m.seg.from[1]);
      if (o.eject) o.eject(m && m.seg.to[1] === m.seg.from[1] ? ejected(gone(m, marbleAt(sim, m, t))) : EJECT);
      if (o.peg) {
        // down while it lets one by, and back up behind it
        const down = m ? (sim.open.has(id) ? 1 : 1 - smooth(0.75, 0.98, t)) : sim.open.has(id) ? smooth(0, 0.5, t) : 0;
        o.peg.position.y = 0.18 - 0.25 * down;
      }
      if (o.handle) {
        const to = sim.lit(p) ? 1 : 0;
        o.at = o.at === null ? to : Math.abs(to - o.at) < 0.02 ? to : o.at + (to - o.at) * 0.35;
        if (o.at !== to) this.easing = true;
        o.handle.rotation.z = 0.62 - 1.24 * o.at;
      }
      if (o.glow) {
        const k = (now !== was ? smooth(0, 0.3, t) : 1), to = sim.lit(p) ? 1 : 0, lit = now !== was ? (to ? k : 1 - k) : to;
        o.glow(lit); if (lit > 0.02 && !this.faded(p)) bright.push([p, lit]);
      }
      if (o.ring) {
        const since = sim.rings.filter((r) => r.id === id).map((r) => r.age + t - r.at).filter((s) => s >= 0), s = Math.min(...since);
        const k = since.length ? Math.max(0, 1 - s / 2.6) ** 2 : 0;
        o.ring(k, since.length ? s : 0); this.ringing ||= k > 0.01;
      }
      if (o.push && (o.out || sim.shoves.some((s) => s.id === id))) {
        o.out = false;
        for (let d = 0; d < 4; d++) {
          let out = Math.max(0, ...sim.shoves.filter((s) => s.id === id && s.side === d).map((s) => panelOut(s.age + t - s.at)));
          if (out) { o.out = true; out = Math.min(out, room(p, d, o.half(d), sim, t)); }
          o.push(d, out);
        }
      }
      if (o.spring) o.spring.position.y = 0.2 + (passed.has(id) ? 0.22 * beat : 0);
      if (o.flap) o.flap.position.y = 0.3 - (passed.has(id) ? 0.18 * beat : 0);
      if (o.faces) {
        const n = sim.counts.get(id) ?? 0;
        if (o.n !== n) { o.n = n; const tx = words(String(n), { color: "#fff", bg: "#35265c", pad: 24 }); for (const f of o.faces) { f.material.map = tx; f.material.needsUpdate = true; f.scale.y = f.userData.k * Math.min(1, 1.43 / tx.userData.ratio); } }
      }
    }
    const near = camera ? bright.sort((a, b) => Math.hypot(a[0].x - camera.position.x, a[0].y - camera.position.y, a[0].z - camera.position.z) - Math.hypot(b[0].x - camera.position.x, b[0].y - camera.position.y, b[0].z - camera.position.z)) : bright;
    this.shine.forEach((l, i) => { const b = near[i]; l.intensity = b ? 2.4 * b[1] : 0; if (b) l.position.set(b[0].x + 0.5, b[0].y + 0.62, b[0].z + 0.5); });
    this.pull(sim, t);

    const live = new Set();
    for (const m of sim.marbles) {
      const at = marbleAt(sim, m, t), k = m.seg.kind === "new" ? smooth(0.45, 1, t) : 1;
      at[1] += UP * (1 - k); this.marble(m.id, at, k ? INSIDE + (1 - INSIDE) * k : 0, live);
    }
    for (const m of sim.sunk) { const at = marbleAt(sim, m, t), mesh = this.marble(m.id, at, 1, live); this.sink(mesh, m.y + 0.18 - at[1]); }
    for (const b of sim.lawn.balls) this.marble(b.id, ballAt(b, t), b.fade ? 1 - (b.fade - 1 + t) / FADE : 1, live);
    for (const [id, mesh] of this.marbles) if (!live.has(id)) { this.scene.remove(mesh); this.marbles.delete(id); }

    if (this.grid && camera) {
      const y = this.level ?? 0, size = Math.max(80, span * 8);
      for (const m of [this.grid, this.ground]) { m.scale.set(size, 1, size); m.position.set(camera.position.x, m === this.grid ? y - 0.004 : -0.012, camera.position.z); }
      this.groundReach.value = size / 2;
      this.grid.material.uniforms.eye.value.copy(camera.position);
      this.grid.material.uniforms.reach.value = size * 0.32;
      // a raised grid is a different color, so it can't be taken for the floor
      this.grid.material.uniforms.strength.value = y ? 0.95 : (this.room?.look ?? FLOOR).strength;
      if (this.from) {
        const u = Math.min(1, (performance.now() - this.from.at) / 320), k = 1 - (1 - u) ** 3;
        this.settle(this.goal.map((v, i) => this.from.edges[i] + (v - this.from.edges[i]) * k));
        if (u === 1) this.from = null; else this.easing = true;
      }
      this.room?.look_(camera);
      this.grid.material.uniforms.line.value.set(y ? "#ffb347" : (this.room?.look ?? FLOOR).line);
    }
  }
}

// how far a pusher's panel can go before it touches a marble in front of it
function room(p, d, half, sim, t) {
  const [dx, dz] = DIRS[d];
  let most = 1;
  for (const [x, y, z] of [...sim.marbles.map((m) => marbleAt(sim, m, t)), ...sim.lawn.balls.map((b) => ballAt(b, t))]) {
    const rx = x - p.x - 0.5, rz = z - p.z - 0.5, off = Math.max(0, Math.abs(rx * dz + rz * dx) - half), ahead = rx * dx + rz * dz;
    if (y > p.y + 0.74 + RADIUS || y < p.y || off >= RADIUS || ahead < 0.4 || ahead > 1.2) continue;
    most = Math.min(most, ahead - Math.sqrt(RADIUS * RADIUS - off * off) - PANEL);
  }
  return Math.max(0, most);
}

// cords tie on at the top back corner of a part, and hang a little
export const anchor = (p) => new THREE.Vector3(p.x + 0.88, p.y + ({ track: 0.5, lever: 0.5, gate: 0.5, plate: 0.5, stopper: 0.5, switch: 0.2, lamp: 0.12, trigger: 0.62, note: 0.11 }[p.kind] ?? 0.98), p.z + 0.12);
export function cordCurve(a, b) {
  const mid = a.clone().lerp(b, 0.5), len = a.distanceTo(b);
  mid.y -= Math.min(1.6, 0.12 + len * 0.1);
  mid.y = Math.max(mid.y, 0.1);
  return new THREE.QuadraticBezierCurve3(a, mid, b);
}

// camera angles as yaw and pitch around a point
export class Rig {
  constructor(fov = 22) { this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 4000); this.target = new THREE.Vector3(); this.yaw = -0.42; this.pitch = 0.72; this.dist = 20; this.fov = fov; }
  // the camera's own directions: right, up, and back toward the viewer
  axes(yaw = this.yaw, pitch = this.pitch) {
    const s = Math.sin(yaw), c = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    return [new THREE.Vector3(c, 0, -s), new THREE.Vector3(-sp * s, cp, -sp * c), new THREE.Vector3(cp * s, sp, cp * c)];
  }
  // aim at something without moving: the target slides along the line of sight until it's as far away
  // as `at` is. Turning, panning and zooming then happen at the right distance for it.
  focus(at) {
    this.place();
    const back = this.axes()[2], deep = this.camera.position.clone().sub(at).dot(back);
    if (deep < 0.5) return false;
    this.dist *= deep / this.far;
    this.target.copy(this.camera.position).addScaledVector(back, -deep);
    this.place();
    return true;
  }
  // turn around a point, which stays where it is on the screen
  orbit(at, yaw, pitch) {
    const was = this.axes(), off = this.target.clone().sub(at), from = this.target.clone(), p0 = this.pitch;
    const turn = () => { this.target.copy(at); this.axes().forEach((a, i) => this.target.addScaledVector(a, off.dot(was[i]))); };
    this.yaw += yaw; this.pitch = Math.min(1.5707, Math.max(-0.6, p0 + pitch));
    turn();
    if (pitch < 0 && this.low() < 0) { this.pitch = p0; this.target.copy(from); turn(); }   // it's down at the ground
  }
  low() { return this.target.y + this.dist * Math.sin(this.pitch) - 0.6; }
  place() {
    if (this.low() < 0) this.target.y -= this.low();   // never under the ground
    // looking straight down, the view flattens (a long lens from far away), so stacked cells line up
    const flat = smooth(1.4, 1.565, this.pitch), cam = this.camera, half = (f) => Math.tan((f * Math.PI) / 360);
    cam.fov = this.fov * (1 - flat) + 0.6 * flat;
    this.far = (this.dist * half(this.fov)) / half(cam.fov);   // how far away it really is
    // depth is only so precise, and seen from far away thin things flicker through each other. So nothing
    // nearer than it has to be: looking straight down that is just above anything you could build.
    cam.near = Math.max(this.far / 60, (this.far - this.dist - 120) * flat); cam.far = flat ? this.far * (1 + 20 * (1 - flat)) + 500 : this.far * 20 + 500; cam.updateProjectionMatrix();
    const c = Math.cos(this.pitch);
    cam.position.set(this.target.x + this.far * c * Math.sin(this.yaw), this.target.y + this.far * Math.sin(this.pitch), this.target.z + this.far * c * Math.cos(this.yaw));
    // turned by the same numbers everything else uses; looking straight down has no "up" to go by
    this.camera.matrix.makeBasis(...this.axes()); this.camera.quaternion.setFromRotationMatrix(this.camera.matrix);
    this.camera.updateMatrixWorld();
  }
  // how many pixels tall a cell is where the camera is aimed
  cell(height) { return height / (2 * this.dist * Math.tan((this.fov * Math.PI) / 360)); }
  // back up until the box fits in the part of the view the page's panels leave free, in pixels:
  // { w, h, left, right, top, bottom }. It never gets closer than `near`.
  fit(b, view, near = 6) {
    const mid = b.min.map((v, i) => (v + b.max[i] + 1) / 2);
    this.target.set(...mid);
    const corners = [];
    for (const x of [b.min[0], b.max[0] + 1]) for (const y of [b.min[1], b.max[1] + 1]) for (const z of [b.min[2], b.max[2] + 1]) corners.push(new THREE.Vector3(x, y, z));
    this.camera.aspect = view.w / view.h; this.camera.updateProjectionMatrix();
    const spot = () => {
      this.place();
      const p = corners.map((c) => c.clone().project(this.camera));
      const f = (g, k) => g(...p.map((q) => q[k]));
      return { x0: f(Math.min, "x"), x1: f(Math.max, "x"), y0: f(Math.min, "y"), y1: f(Math.max, "y") };
    };
    const L = (view.left / view.w) * 2 - 1, R = 1 - (view.right / view.w) * 2, T = 1 - (view.top / view.h) * 2, B = (view.bottom / view.h) * 2 - 1;
    this.dist = Math.max(8, near);
    for (let i = 0; i < 24; i++) {
      const s = spot();
      this.dist *= Math.max(0.3, Math.min(3, Math.max((s.x1 - s.x0) / (R - L), (s.y1 - s.y0) / (T - B))));
      this.dist = Math.max(near, this.dist);
      const q = spot(), h = this.dist * Math.tan((this.fov * Math.PI) / 360);
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
      this.target.addScaledVector(right, ((q.x0 + q.x1) / 2 - (L + R) / 2) * h * this.camera.aspect).addScaledVector(up, ((q.y0 + q.y1) / 2 - (T + B) / 2) * h);
    }
    this.place();
  }
}
