// Draws a design and the marbles in it with three.js. Used for the page, the part pictures and the
// diagrams in the about box, so a part looks the same everywhere.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DIRS, flightBeats } from "./engine.js";

export const COLORS = {
  track: "#d9a566", ramp: "#d9a566", lever: "#ef6a4c", gate: "#4d8df0", trigger: "#f4c63d", pad: "#46b97b",
  source: "#efe6d6", tally: "#9a79e0", label: "#aab3c5",
};
// mossy grass: it's green because nearly every part is wood, and mid-toned so that shadows, white
// marbles and dark grid lines all show up on it
export const FLOOR = { color: "#66784f", far: "#c3d2cf", sky: "#6fa3c7", line: "#1d2614", strength: 0.85 };
let ground = null;
// speckled grass, drawn once and repeated every 8 cells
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
export const CORDS = ["#ff2e7e", "#19c3ff", "#ffe100", "#8a3dff", "#ff7300", "#ffffff"];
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
const SHAPES = {
  track: (open) => tray(open, COLORS.track, true),
  ramp() {
    const c = COLORS.ramp, w = dark(c, 0.86);
    const slope = slab([[-G, 0], [G, 0], [G, 0.18], [-G, 1.15]], -0.33, 0.33, c);
    const side = [[-G, 0], [G, 0], [G, 0.5], [-G, 1.47]];
    const ch = slab([[0.2, 0], [0, 0.17], [-0.12, 0.17], [0.08, 0], [-0.12, -0.17], [0, -0.17]], 0, 0.012, dark(c, 0.62));
    ch.rotateX(-Math.PI / 2).rotateZ(-Math.PI / 4).translate(0, 0.672, 0);
    return [slope, slab(side, -G, -0.33, w), slab(side, 0.33, G, w), ch];
  },
  lever: (open) => tray(open, COLORS.lever),
  // a gate has a dark band around it, because marbles can't move it
  gate: (open) => [...tray(open, COLORS.gate)],
  trigger() {
    const c = COLORS.trigger, w = dark(c, 0.86), out = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = [sx * G, sx * 0.3].sort((a, b) => a - b), z = [sz * G, sz * 0.3].sort((a, b) => a - b);
      out.push(box(x[0], 0, z[0], x[1], 0.62, z[1], w));
    }
    for (const s of [-1, 1]) {
      const a = [s * G, s * 0.34].sort((p, q) => p - q);
      out.push(box(-0.3, 0, a[0], 0.3, 0.2, a[1], c), box(a[0], 0, -0.3, a[1], 0.2, 0.3, c));
    }
    return out;
  },
  pad() {
    const c = COLORS.pad;
    return [box(-G, 0, -G, G, 0.12, G, dark(c, 0.8)), box(-0.18, 0.12, -0.18, 0.18, 0.2, 0.18, "#2b3340")];
  },
  source() {
    const c = COLORS.source, w = dark(c, 0.86), r = "#e2574a", out = [];
    for (const s of [-1, 1]) {
      const a = [s * G, s * 0.36].sort((p, q) => p - q), n = [s * 0.36, s * 0.24].sort((p, q) => p - q);
      out.push(box(-G, 0.42, a[0], G, 1 - 0.14, a[1], w), box(a[0], 0.42, -0.36, a[1], 1 - 0.14, 0.36, c));
      out.push(box(-G, 0.86, a[0], G, 0.985, a[1], r), box(a[0], 0.86, -0.36, a[1], 0.985, 0.36, r));
      out.push(box(-0.36, 0.05, n[0], 0.36, 0.42, n[1], c), box(n[0], 0.05, -0.24, n[1], 0.42, 0.24, w));
    }
    return out;
  },
  tally() {
    const c = COLORS.tally, w = dark(c, 0.8), out = [];
    for (const s of [-1, 1]) {
      const a = [s * G, s * 0.33].sort((p, q) => p - q);
      out.push(box(-G, 0.02, a[0], G, 0.985, a[1], c), box(a[0], 0.02, -0.33, a[1], 0.985, 0.33, w));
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
const plateGeo = (color) => () => [box(-0.4, -0.03, -0.31, 0.4, 0.03, 0.31, color), box(-0.05, -0.17, -0.31, 0.05, -0.03, 0.31, dark(color, 0.6))];

// ---------- words and numbers ----------
const texCache = new Map();
function words(text, { color = "#1b1a18", size = 128, bg = null, weight = 700, pad = 0, fill = 0.74 } = {}) {
  const k = [text, color, bg, pad, size].join("|");
  if (texCache.has(k)) return texCache.get(k);
  const c = document.createElement("canvas"), g = c.getContext("2d"), font = `${weight} ${size * fill}px Rubik, system-ui, sans-serif`;
  g.font = font;
  c.width = Math.max(size, Math.ceil(g.measureText(text).width + pad * 2)); c.height = size;
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, c.width, c.height, size * 0.22); g.fill(); }
  g.font = font; g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, c.width / 2, size * 0.54);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.userData = { ratio: c.width / c.height };
  if (texCache.size > 600) texCache.clear();   // tallies make a new one per number
  texCache.set(k, t);
  return t;
}

// ---------- how marbles move between cells ----------
const RADIUS = 0.2;
const REST = { ramp: 0.9, lever: 0.5, gate: 0.5, pad: 0.44 };
const restY = (kind) => REST[kind] ?? 0.38;
const SOLID = new Set(["track", "ramp", "lever", "gate", "pad"]);
const isFall = (m) => m && !m[0] && !m[2];

// Velocities (in cells per beat) at a cell, arriving by the move `a` and leaving by the move `b`.
// A marble that drops onto something solid stops falling at once; everything else is smooth.
function through(kind, a, b) {
  const solid = SOLID.has(kind);
  if (a && solid && isFall(a)) return { arrive: [0, -1.5, 0], leave: b ? [b[0] * 0.5, kind === "ramp" ? -0.5 : 0, b[2] * 0.5] : [0, 0, 0], hit: true };
  let v;
  if (a && b) v = a.map((n, i) => (n + b[i]) / 2);
  else if (b) v = b.map((n) => n * (isFall(b) ? 0 : 0.3));
  else v = (a ?? [0, 0, 0]).map((n) => n * 0.3);
  if (kind === "ramp") v = [v[0], -Math.hypot(v[0], v[2]), v[2]];
  else if (solid) v[1] = 0;
  else if (a && b && isFall(b) && !isFall(a)) v = [a[0] * 0.5, -0.7, a[2] * 0.5];
  return { arrive: v, leave: v, hit: false };
}
const hermite = (p, u, q, v, t) => {
  const s = 1 - t;
  return p * (1 + 2 * t) * s * s + u * t * s * s + q * t * t * (3 - 2 * t) - v * t * t * s;
};
const center = ([x, y, z], kind) => [x + 0.5, y + restY(kind), z + 0.5];

// a throw is a real ballistic arc: steady sideways, falling at a constant rate
export function arc(from, to, toKind, beats, u) {
  const a = center(from, "pad"), b = center(to, toKind), rise = Math.abs(b[1] - a[1]), n = u;
  const g = 2 * rise + 5;   // enough to come down onto the landing cell from above
  const y = a[1] + (b[1] - a[1] + g / 2) * n - (g / 2) * n * n;
  return [a[0] + (b[0] - a[0]) * n, y, a[2] + (b[2] - a[2]) * n];
}

const marbleGeo = new THREE.SphereGeometry(RADIUS, 28, 18);
const envs = new WeakMap();
const smooth = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

export class World {
  constructor(renderer, { floor = true } = {}) {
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
    this.marbleMat = new THREE.MeshStandardMaterial({ color: "#f3f6fb", roughness: 0.12, metalness: 0.35, envMapIntensity: 1.3 });

    this.scene.add(new THREE.HemisphereLight("#dfe8ff", "#4b4038", 0.55));
    this.sun = new THREE.DirectionalLight("#fff1dc", 2.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    this.parts = new Map();     // id -> { sig, group, part, ... }
    this.cords = new Map();     // "a-b" -> { sig, mesh, a, b, points }
    this.marbles = [];
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.level = null;
    if (floor) this.addFloor();
  }

  addFloor() {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { eye: { value: new THREE.Vector3() }, line: { value: new THREE.Color("#8b98b5") }, reach: { value: 40 }, strength: { value: 0.3 } },
      vertexShader: "varying vec3 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec3 p; uniform vec3 eye, line; uniform float reach, strength;
        float grid(float s){ vec2 q = p.xz / s, w = fwidth(q); vec2 g = abs(fract(q - .5) - .5) / w; return (1. - min(min(g.x, g.y), 1.)) * clamp(1.4 - max(w.x, w.y) * 3., 0., 1.); }
        void main(){ float a = max(grid(1.) * .55, grid(4.)) * strength * (1. - smoothstep(reach * .5, reach, distance(p.xz, eye.xz))); gl_FragColor = vec4(line, a);
          #include <colorspace_fragment>
        }`,
    });
    this.grid = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m);
    // the ground stays at the bottom whatever level the grid is on, so shadows show how high things are
    const g = new THREE.MeshStandardMaterial({ map: groundMap(), roughness: 1, metalness: 0, envMapIntensity: 0.2, transparent: true });
    this.groundReach = { value: 40 };
    g.onBeforeCompile = (s) => {
      s.uniforms.reach = this.groundReach;
      s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 atWorld;\nvoid main() {").replace("#include <uv_vertex>", "atWorld = (modelMatrix * vec4(position, 1.)).xyz;\nvMapUv = atWorld.xz / 8.;");
      s.fragmentShader = s.fragmentShader.replace("void main() {", "varying vec3 atWorld; uniform float reach;\nvoid main() {")
        .replace("#include <opaque_fragment>", "diffuseColor.a *= 1. - smoothstep(reach * .3, reach, distance(atWorld.xz, cameraPosition.xz));\n#include <opaque_fragment>");
    };
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), g);
    this.ground.receiveShadow = true; this.ground.renderOrder = -2; this.grid.renderOrder = -1;
    // hazy at the horizon, where the grass fades out, and bluer higher up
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

  // show a design. `selected` ids are lit up, `ghost` ids are see-through, `bad` ids are red, and
  // parts above `level` are faint.
  setDesign(design, { selected = new Set(), ghost = new Set(), bad = new Set(), level = null } = {}) {
    this.design = design; this.level = level;
    const groups = design.groups(), seen = new Set();
    const feeds = (p, d) => {  // does the neighbor on side d of p send marbles into it?
      const n = design.at(p.x + DIRS[d][0], p.y, p.z + DIRS[d][1]);
      if (!n) return false;
      const back = (d + 2) % 4;
      return n.kind === "track" || n.kind === "ramp" ? n.dir === back : (n.kind === "lever" || n.kind === "gate") && n.dir % 2 === d % 2;
    };
    for (const p of design.parts.values()) {
      seen.add(p.id);
      let open = null;
      if (p.kind === "track" || p.kind === "lever" || p.kind === "gate") {
        // the sides open in the world, then turned into the part's own space
        const w = [0, 1, 2, 3].map((d) => d === p.dir || (p.kind !== "track" && d % 2 === p.dir % 2) || feeds(p, d));
        // a ramp comes down into it from a level up
        for (let d = 0; d < 4; d++) if (!w[d]) {
          const r = design.at(p.x + DIRS[d][0], p.y, p.z + DIRS[d][1]);
          w[d] = r?.kind === "ramp" && r.dir === (d + 2) % 4;
        }
        open = [0, 1, 2, 3].map((d) => w[(d + p.dir) % 4]);
      }
      const look = level !== null && p.y > level && !ghost.has(p.id) && !selected.has(p.id) ? "faint" : bad.has(p.id) ? "bad" : ghost.has(p.id) ? "ghost" : selected.has(p.id) ? "sel" : "";
      const sig = JSON.stringify([p.kind, p.x, p.y, p.z, p.dir, open, p.text, p.every, p.tx, p.ty, p.tz, look, p.kind === "pad" && design.at(p.x + p.tx, p.y + p.ty, p.z + p.tz)?.kind]);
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
      const  k = a + "-" + b, color = CORDS[groups.get(a) % CORDS.length];
      const sig = JSON.stringify([pa.x, pa.y, pa.z, pa.kind, pb.x, pb.y, pb.z, pb.kind, color, faint]);
      live.add(k);
      if (this.cords.get(k)?.sig === sig) continue;
      this.dropCord(k);
      const curve = cordCurve(anchor(pa), anchor(pb));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.032, 7), new THREE.MeshBasicMaterial({ color, transparent: faint, opacity: faint ? 0.2 : 1 }));
      mesh.castShadow = !faint;
      this.root.add(mesh);
      this.cords.set(k, { sig, mesh, a, b, points: curve.getPoints(28) });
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
    const add = (geo, to = turned) => { const m = new THREE.Mesh(geo, mat); m.castShadow = look !== "faint"; m.receiveShadow = true; to.add(m); return m; };
    add(shape(p.kind + (open ? open.map(Number).join("") : ""), () => SHAPES[p.kind](open)));
    if (p.kind === "lever" || p.kind === "gate") {
      o.plate = new THREE.Group();
      o.plate.position.y = 0.32;
      add(shape(p.kind + "-plate", plateGeo(p.kind === "lever" ? "#ffd9c9" : "#cfe0ff")), o.plate);
      turned.add(o.plate);
      // the bit it's showing, turned to face whoever's looking
      o.digit = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: see }));
      o.digit.position.y = 0.034;
      o.plate.add(o.digit);
    }
    if (p.kind === "pad") {
      o.spring = add(shape("pad-plate", () => [box(-0.4, 0, -0.4, 0.4, 0.07, 0.4, "#7fe3ab"), box(-0.22, 0.07, -0.22, 0.22, 0.085, 0.22, "#2f8f5c")]));
      const from = [p.x, p.y, p.z], to = [p.x + p.tx, p.y + p.ty, p.z + p.tz], kind = this.design.at(...to)?.kind, pts = [];
      for (let i = 0; i <= 40; i++) { const q = arc(from, to, kind, flightBeats(p), i / 40); pts.push(new THREE.Vector3(q[0] - p.x - 0.5, q[1] - p.y, q[2] - p.z - 0.5)); }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: "#eafff2", dashSize: 0.14, gapSize: 0.16, transparent: true, opacity: look === "faint" ? 0.08 : look ? 1 : 0.6 }));
      line.computeLineDistances();
      group.add(line);
    }
    if (p.kind === "trigger") o.flap = add(shape("flap", () => [box(-0.31, 0, -0.31, 0.31, 0.05, 0.31, "#fff0b8")]));
    if (p.kind === "tally") {
      o.faces = [];
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.6), new THREE.MeshBasicMaterial({ transparent: true, opacity: see }));
        f.rotation.y = (i * Math.PI) / 2;
        f.position.set(Math.sin(f.rotation.y) * 0.492, 0.5, Math.cos(f.rotation.y) * 0.492);
        group.add(f); o.faces.push(f);
      }
    }
    if (p.kind === "label") {
      const t = words(p.text || "Label", { color: p.text ? "#f3f5fa" : "#8c95a8", bg: look === "sel" ? "#6b4a1c" : "#2a3140", pad: 30 });
      o.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: see }));
      o.sign.scale.set(0.56 * t.userData.ratio, 0.56, 1);
      o.sign.position.y = 0.58;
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

  // where a marble is, `t` of the way through the beat that was just stepped
  marbleAt(sim, m, t) {
    const d = sim.design, kindAt = (c) => d.at(...c)?.kind, s = m.seg;
    if (s.kind === "fly" || s.kind === "land" || s.kind === "hover") {
      const f = s.fly ?? m.fly;
      const u = s.kind === "hover" || s.late ? 1 : s.kind === "land" ? (f.beats - 1 + t) / f.beats : (f.beats - f.left - 1 + t) / f.beats;
      return arc(f.from, f.to, kindAt(f.to), f.beats, u);
    }
    const a = center(s.from, kindAt(s.from));
    if (s.kind !== "roll") return a;
    const b = center(s.to, kindAt(s.to)), move = s.to.map((v, i) => v - s.from[i]);
    const to = s.to[1] < 0 ? [s.to[0], s.to[1] - 1, s.to[2]] : sim.next(...s.to);
    const next = Array.isArray(to) ? to.map((v, i) => v - s.to[i]) : null;
    const from = through(kindAt(s.from), m.came, move), into = through(kindAt(s.to), move, next);
    const p = [0, 1, 2].map((i) => hermite(a[i], from.leave[i], b[i], into.arrive[i], t));
    if (from.hit && t < 0.36) p[1] += 0.3 * (t / 0.36) * (1 - t / 0.36);   // a little bounce
    return p;
  }

  // `span` is about how far away the camera is, for how much floor to draw
  update(sim, t, camera, span = 30) {
    const quarter = camera ? Math.round(Math.atan2(-camera.matrixWorld.elements[2], camera.matrixWorld.elements[0]) / (Math.PI / 2)) : 0;
    const beat = Math.sin(Math.PI * Math.min(1, t / 0.55));
    const passed = new Set(sim.passed.map((p) => p.id));
    for (const [id, o] of this.parts) {
      const p = o.part;
      if (o.plate) {
        const now = sim.flipped.has(id) ? -1 : 1, was = sim.wasFlipped.has(id) ? -1 : 1;
        const lean = was + (now - was) * smooth(0.4, 0.85, t);
        o.plate.rotation.z = -lean * 0.2;
        const dir = lean >= 0 ? p.dir : (p.dir + 2) % 4, bit = dir >= 2 ? 1 : 0;
        if (o.bit !== bit) { o.bit = bit; o.digit.material.map = words(String(bit), { color: bit ? "#201400" : "#6d7482", bg: bit ? "#ffcf3f" : "#e9ebf0", size: 160, fill: 1.02 }); o.digit.material.needsUpdate = true; }
        o.digit.rotation.y = (quarter * Math.PI) / 2 + (p.dir * Math.PI) / 2;
        // the plate is longer the way it tips; stretch the digit along it, since it's seen at a slant
        o.digit.scale.z = (quarter + p.dir) % 2 ? 1.3 : 1;
      }
      if (o.spring) o.spring.position.y = 0.2 + (passed.has(id) ? 0.22 * beat : 0);
      if (o.flap) o.flap.position.y = 0.3 - (passed.has(id) ? 0.18 * beat : 0);
      if (o.faces) {
        const n = sim.counts.get(id) ?? 0;
        if (o.n !== n) { o.n = n; const tx = words(String(n), { color: "#fff", bg: "#35265c", pad: 24 }); for (const f of o.faces) { f.material.map = tx; f.material.needsUpdate = true; f.scale.y = Math.min(1, 1.43 / tx.userData.ratio); } }
      }
    }
    for (const c of this.cords.values()) c.mesh.material.emissiveIntensity = 0.12 + (sim.pulled.has(c.a) || sim.pulled.has(c.b) ? 1.3 * Math.sin(Math.PI * t) : 0);

    let i = 0;
    for (const m of sim.marbles) {
      const at = this.marbleAt(sim, m, t);
      const mesh = (this.marbles[i] ??= (() => { const b = new THREE.Mesh(marbleGeo, this.marbleMat); b.castShadow = true; this.scene.add(b); return b; })());
      mesh.visible = true;
      mesh.position.set(...at);
      mesh.scale.setScalar(m.y < 0 ? Math.max(0.001, 1 - smooth(0.3, 1, t)) : m.seg.kind === "new" ? Math.max(0.001, smooth(0, 0.6, t)) : 1);
      i++;
    }
    for (; i < this.marbles.length; i++) this.marbles[i].visible = false;

    if (this.grid && camera) {
      const y = this.level ?? 0, size = Math.max(80, span * 8);
      for (const m of [this.grid, this.ground]) { m.scale.set(size, 1, size); m.position.set(camera.position.x, m === this.grid ? y - 0.004 : -0.012, camera.position.z); }
      this.groundReach.value = size / 2;
      this.grid.material.uniforms.eye.value.copy(camera.position);
      this.grid.material.uniforms.reach.value = size * 0.32;
      // a raised grid is a different color, so it can't be taken for the floor
      this.grid.material.uniforms.strength.value = y ? 0.95 : FLOOR.strength;
      this.grid.material.uniforms.line.value.set(y ? "#ffb347" : FLOOR.line);
    }
  }
}

// cords tie on at the top back corner of a part, and hang a little
export const anchor = (p) => new THREE.Vector3(p.x + 0.88, p.y + ({ track: 0.5, lever: 0.5, gate: 0.5, trigger: 0.62 }[p.kind] ?? 0.98), p.z + 0.12);
export function cordCurve(a, b) {
  const mid = a.clone().lerp(b, 0.5), len = a.distanceTo(b);
  mid.y -= Math.min(1.6, 0.12 + len * 0.1);
  mid.y = Math.max(mid.y, 0.1);
  return new THREE.QuadraticBezierCurve3(a, mid, b);
}

// camera angles as yaw and pitch around a point
export class Rig {
  constructor(fov = 22) { this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 4000); this.target = new THREE.Vector3(); this.yaw = -0.42; this.pitch = 0.72; this.dist = 20; this.fov = fov; }
  place() {
    // looking straight down, the view flattens (a long lens from far away), so stacked cells line up
    const flat = smooth(1.4, 1.565, this.pitch), cam = this.camera, half = (f) => Math.tan((f * Math.PI) / 360);
    cam.fov = this.fov * (1 - flat) + 0.6 * flat;
    this.far = (this.dist * half(this.fov)) / half(cam.fov);   // how far away it really is
    cam.near = this.far / 200; cam.far = this.far * 20 + 500; cam.updateProjectionMatrix();
    const c = Math.cos(this.pitch);
    cam.position.set(this.target.x + this.far * c * Math.sin(this.yaw), this.target.y + this.far * Math.sin(this.pitch), this.target.z + this.far * c * Math.cos(this.yaw));
    cam.position.y = Math.max(cam.position.y, 0.6);   // never under the grass
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }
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
