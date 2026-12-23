// The rooms a machine can stand in. One cell is about as big as an inch and a half (a marble is a bit
// over half an inch), and everything here is sized to that. A room is only scenery: whatever is
// between the camera and the machine is left out, so nothing gets in the way from any side.
// A room grows with the machine. What the machine stands on (`size`, in cells) gets wider and deeper to
// stay under it, and everything around that is tied to an edge of it and moves along.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { glass, SHARED } from "./marbles.js";

// ---------- painted surfaces ----------
function random(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function paint(w, h, draw, repeat) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h, random(7));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const shade = (c, k) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();
const speck = (g, w, h, r, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * a})` : `rgba(255,255,255,${r() * a})`; g.fillRect(r() * w, r() * h, 1.6, 1.6); } };
// boards running along x, `rows` of them in one picture
const boards = (color, rows, gap = 0.35) => (g, w, h, r) => {
  const tall = h / rows;
  for (let i = 0; i < rows; i++) {
    let x = -r() * w * 0.5;
    while (x < w) {
      const long = w * (0.45 + r() * 0.4), k = 0.86 + r() * 0.26;
      g.fillStyle = shade(color, k); g.fillRect(x, i * tall, long, tall);
      g.strokeStyle = `rgba(0,0,0,.10)`; g.lineWidth = 1;
      for (let j = 0; j < 7; j++) { const y = (i + r()) * tall; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + long * 0.3, y + 4 * (r() - 0.5), x + long * 0.6, y + 4 * (r() - 0.5), x + long, y); g.stroke(); }
      g.fillStyle = `rgba(0,0,0,${gap})`; g.fillRect(x + long - 1.5, i * tall, 1.5, tall);
      x += long;
    }
    g.fillStyle = `rgba(0,0,0,${gap})`; g.fillRect(0, i * tall, w, 1.8);
  }
};
// a color as the shaders want it
const vec = (c) => { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; };
const plain = (color, a = 0.05) => (g, w, h, r) => { g.fillStyle = color; g.fillRect(0, 0, w, h); speck(g, w, h, r, w * h / 40, a); };

// ---------- things ----------
class Room {
  constructor(size, look) { Object.assign(this, { size, look, group: new THREE.Group(), sides: [], tied: [], placed: [], rect: { value: new THREE.Vector4() }, at: [0, 0], margin: 2 }); }
  // the shapes added while `fn` runs are tied to an edge: -1 is the left or the back, 1 is the right or the front
  tie(x, z, fn) { const was = this.at; this.at = [x, z]; fn(); this.at = was; }
  // m gets longer as the room does: its own `axis`, along the room's `way`, is `long` now
  wide(m, axis, way, long) { (m.userData.wide ??= []).push([axis, way, long]); if (!this.tied.includes(m)) this.tied.push(m); return m; }
  // put everything where it goes when the machine's place is x0..x1 by z0..z1
  place(x0, z0, x1, z1) {
    const more = { x: x1 - x0 - this.size[0], z: z1 - z0 - this.size[1] };
    this.more = more; this.rect.value.set(x0, z0, x1, z1);
    this.group.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    for (const m of this.tied) {
      const { home, tie, wide } = m.userData;
      m.position.set(home.x + (tie[0] * more.x) / 2, home.y, home.z + (tie[1] * more.z) / 2);
      for (const [axis, way, long] of wide ?? []) m.scale[axis] = 1 + more[way] / long;
    }
    for (const f of this.placed) f(x1 - x0, z1 - z0);
  }
  // the top the machine stands on. `pattern` is a line of shader that changes the color `c` by `d`, how far
  // in from the edge it is, in cells. The picture stays put as the top grows around it.
  surface(color, map, cells, pattern, r = 0) {
    const m = this.mat(color, { map, roughness: 0.9, transparent: true, depthWrite: false });
    m.onBeforeCompile = (s) => {
      s.uniforms.rect = this.rect;
      s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 atWorld;\nvoid main() {").replace("#include <uv_vertex>", `atWorld = (modelMatrix * vec4(position, 1.)).xyz;\nvMapUv = atWorld.xz / vec2(${cells.map((n) => n.toFixed(1))});`);
      s.fragmentShader = s.fragmentShader.replace("void main() {", "varying vec3 atWorld; uniform vec4 rect;\nvoid main() {").replace("#include <map_fragment>", `#include <map_fragment>
        vec2 half_ = (rect.zw - rect.xy) / 2., in_ = half_ - abs(atWorld.xz - (rect.xy + rect.zw) / 2.);
        float r = ${r.toFixed(2)}, d = min(in_.x, in_.y); vec2 q = max(r - in_, 0.); if (r > 0. && min(in_.x, in_.y) < r) d = min(d, r - length(q)); if (r > 0. && d < 0.) discard;
        vec3 c = diffuseColor.rgb; ${pattern}
        diffuseColor.rgb = c;`);
    };
    m.customProgramCacheKey = () => pattern + cells + r;
    this.top = this.wide(this.wide(this.flat(...this.size, m, 0, -0.014, 0), "x", "x", this.size[0]), "z", "z", this.size[1]);
    this.top.renderOrder = -2;
    return this.top;
  }
  // a big flat thing whose picture stays put while it moves and grows
  still(m, cells) {
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <uv_vertex>", `vMapUv = (modelMatrix * vec4(position, 1.)).xz / vec2(${cells.map((n) => n.toFixed(1))});`); };
    m.customProgramCacheKey = () => "still" + cells; m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping;
    return m;
  }
  mat(color, more = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.85, envMapIntensity: 0.35, ...more }); }
  // a wall gets light from the whole room, also on the sides the sun never reaches
  lit(color, k = 0.45) { return this.mat(color, { emissive: color, emissiveIntensity: k }); }
  // the shapes added while `fn` runs are left out when the camera is past the line `n · p = at`
  side(n, at, fn) { const was = this.into; this.into = new THREE.Group(); this.group.add(this.into); this.sides.push({ g: this.into, n, at }); this.tie(-n[0], -n[1], fn); this.into = was; }
  add(geo, mat, x = 0, y = 0, z = 0, ry = 0) {
    const m = new THREE.Mesh(geo, typeof mat === "string" ? this.mat(mat) : mat);
    m.position.set(x, y, z); m.rotation.y = ry; (this.into ?? this.group).add(m);
    Object.assign(m.userData, { home: m.position.clone(), tie: this.at }); if (this.at[0] || this.at[1]) this.tied.push(m);
    return m;
  }
  box(w, h, d, mat, x, y, z, ry) { return this.add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, ry); }
  can(r0, r1, h, mat, x, y, z) { return this.add(new THREE.CylinderGeometry(r1, r0, h, 32), mat, x, y + h / 2, z); }
  // a flat picture on the floor (or a tabletop) at height y
  flat(w, d, mat, x, y, z) { const m = this.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat, x, y, z); m.receiveShadow = true; return m; }
  // a soft dark patch under something, since the sun only casts shadows around the machine
  under(w, d, x, y, z, k = 0.45, ry = 0) {
    blob ??= paint(128, 128, (g) => { const f = g.createRadialGradient(64, 64, 8, 64, 64, 64); f.addColorStop(0, "rgba(0,0,0,1)"); f.addColorStop(0.55, "rgba(0,0,0,.55)"); f.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = f; g.fillRect(0, 0, 128, 128); });
    const m = this.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, opacity: k, depthWrite: false }), x, y, z, ry);
    m.renderOrder = -1.5; return m;
  }
  // a wall that can only be seen from inside: `ry` turns it, and it faces +z before that
  wall(w, h, color, x, y, z, ry = 0) { return this.add(new THREE.PlaneGeometry(w, h), typeof color === "string" ? this.lit(color) : color, x, y + h / 2, z, ry); }
  // light coming in: a bright picture that nothing shades
  bright(w, h, map, x, y, z, ry = 0, k = 1) { return this.add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(k, k, k) }), x, y + h / 2, z, ry); }
  dispose() { this.group.traverse((o) => { o.geometry?.dispose(); if (o.material && !SHARED.has(o.material)) { if (o.material.map !== blob) o.material.map?.dispose(); o.material.dispose(); } }); }
  look_(camera) { for (const s of this.sides) s.g.visible = s.n[0] * (camera.position.x - this.group.position.x) + s.n[1] * (camera.position.z - this.group.position.z) > s.at - (Math.abs(s.n[0]) * this.more.x + Math.abs(s.n[1]) * this.more.z) / 2; }
}
let blob = null;
const rounded = (w, d, r, h) => {
  const s = new THREE.Shape(), a = w / 2 - r, b = d / 2 - r;
  s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, 1.5 * Math.PI); s.absarc(a, -b, r, 1.5 * Math.PI, 2 * Math.PI);
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2);
};
const pencil = () => {
  const c = (g, color) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(color); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; };
  return mergeGeometries([c(new THREE.CylinderGeometry(0.1, 0.1, 4.2, 6), "#d99a1c"), c(new THREE.CylinderGeometry(0.1, 0.1, 0.35, 12).translate(0, 2.25, 0), "#b9bfc8"), c(new THREE.CylinderGeometry(0.095, 0.095, 0.3, 12).translate(0, 2.55, 0), "#c96f74"), c(new THREE.CylinderGeometry(0.1, 0.03, 0.45, 6).translate(0, -2.32, 0), "#d8b487"), c(new THREE.CylinderGeometry(0.03, 0.002, 0.12, 6).translate(0, -2.6, 0), "#22242a")]).rotateZ(Math.PI / 2);
};
const sky = (top, low, more) => paint(256, 256, (g, w, h, r) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, top); f.addColorStop(1, low); g.fillStyle = f; g.fillRect(0, 0, w, h); more?.(g, w, h, r); });
function mug(R, x, y, z, color) {
  R.under(4, 4, x, y + 0.01, z, 0.5);
  const m = R.mat(color, { roughness: 0.35, envMapIntensity: 0.6, side: THREE.DoubleSide });
  R.add(new THREE.CylinderGeometry(1.2, 1.1, 2.6, 32, 1, true), m, x, y + 1.3, z);
  R.can(1.1, 1.1, 0.1, m, x, y, z); R.can(1.12, 1.12, 0.02, "#2a1509", x, y + 2.05, z);
  R.add(new THREE.TorusGeometry(0.75, 0.16, 12, 24, Math.PI).rotateZ(-Math.PI / 2), m, x + 1.12, y + 1.35, z);
}

// 300 marbles dropped into the jar until they lay still, less the ones nobody can see: x y z in hundredths
const PILE = "147 20 -38,146 20 41,-40 20 -147,40 20 -147,-79 20 -130,-135 20 -70,82 20 128,-152 20 7,1 20 -112,-8 20 152,93 20 -70,-113 20 15,112 20 62,-75 20 -88,0 20 -152,6 20 114,46 20 111,-102 20 113,76 20 -131,-67 20 93,-148 20 -33,-112 20 -103,108 20 -107,-145 20 46,152 20 2,108 20 22,83 51 -106,113 20 102,113 20 -18,76 20 85,132 20 -75,133 51 17,32 20 149,61 20 -95,118 46 -48,-39 20 -107,137 51 66,-128 20 83,59 50 140,121 55 -92,-96 47 84,-102 43 -71,-69 20 136,-59 54 -140,-98 55 -116,-110 31 -33,-85 55 126,-113 46 44,34 42 -114,113 86 13,27 55 115,-21 55 -151,-34 20 116,117 79 -26,-62 59 -100,-12 55 119,21 55 -151,39 84 147,146 81 41,0 63 -117,151 55 -19,-113 56 -3,100 84 -72,-150 55 27,62 56 -139,-72 84 92,-151 55 -13,-143 55 -52,64 56 99,67 87 -95,-83 99 127,-139 88 6,109 87 53,-107 70 -40,95 55 74,-132 63 76,-35 82 -120,-51 76 125,-39 45 147,101 57 113,-123 71 -89,11 55 152,138 76 -63,-105 82 27,35 81 -122,8 90 116,-113 105 -23,-20 80 151,-110 79 105,1 102 -114,-109 101 -66,78 84 131,-103 89 67,133 117 29,-148 89 -32,72 95 -134,-19 122 82,79 92 90,103 86 -111,34 111 -148,-150 121 25,26 139 -8,48 104 114,63 134 91,-88 90 -98,-141 121 -56,152 89 2,-51 115 105,8 108 152,96 124 70,-11 123 43,-144 89 48,90 119 -91,123 80 89,-113 119 40,4 126 -82,30 153 30,-80 120 78,-119 137 5,110 113 -47,-71 93 -134,136 112 69,69 141 -24,0 89 -152,109 113 106,48 118 -111,-23 136 -119,42 127 146,148 103 -35,83 133 -128,-35 152 104,-93 131 -45,-60 122 -109,-55 143 -48,-151 125 -15,128 110 -83,-53 127 -12,152 129 -4,107 151 -34,89 162 77,-48 130 55,-5 158 75,-34 111 -148,117 146 4,-108 122 106,18 143 119,141 137 -56,34 150 69,-11 154 -48,-16 122 122,16 141 -117,-80 141 34,-136 169 -68,124 145 87,-9 124 2,78 146 -63,39 158 -45,63 154 -100,-126 151 -33,-47 111 145,79 125 130,-8 174 123,66 145 46,123 149 -90,-114 138 -80,-78 139 130,20 163 -83,-43 151 146,-43 149 20,-55 144 -142,123 179 67,-143 149 52,-105 149 67,49 148 -144,-65 176 123,-85 151 -12,-32 145 -81,-72 158 88,105 154 42,-4 147 152,99 157 116,-132 116 75,-47 166 -16,-104 162 110,-42 169 63,-9 162 34,97 168 -114,-152 160 9,-8 162 -9,0 132 -152,-114 178 -7,-85 170 -48,-100 124 -115,143 148 52,20 183 53,-113 167 32,-50 178 -68,-87 161 -124,-71 178 15,-80 177 53,-128 179 83,80 159 11,48 173 -9,-75 149 -82,150 162 -26,54 184 29,31 166 149,46 167 103,108 177 -65,103 193 98,68 174 136,121 187 27,151 163 16,-43 182 -146,12 187 -52,-7 168 -136,-147 186 38,16 186 13,77 178 -39,-15 178 -95,80 197 -4,36 176 -119,118 183 -12,57 185 69,-51 166 -109";

// A workbench against the back wall, in the late afternoon. The machine stands on a cutting mat.
function workshop() {
  const MW = 38, MD = 26, W = 62, D = 38, low = -25, back = -22, side = 78;
  const R = new Room([MW, MD], { outside: "#1a1613", line: "#d8e6ee", strength: 0.4, hemi: ["#fff0dc", "#6a5648", 0.8], sun: "#ffe2bc" });
  const all = (m, w, d) => R.wide(R.wide(m, "x", "x", w), "z", "z", d);
  all(R.flat(W, D, R.still(R.mat("#ffffff", { map: paint(1024, 1024, boards("#7a5236", 10, 0.3)), roughness: 0.6 }), [62, 38]), 0, -0.09, 0), W, D);
  for (const s of [-1, 1]) {
    R.tie(0, s, () => R.wide(R.box(W + 2.4, 3.2, 1.2, "#442a1b", 0, -2.5, s * (D / 2 + 0.6)), "x", "x", W));
    R.tie(s, 0, () => R.wide(R.box(1.2, 3.2, D, "#442a1b", s * (W / 2 + 0.6), -2.5, 0), "z", "z", D));
    for (const z of [-1, 1]) R.tie(s, z, () => R.box(3, 23, 3, "#39241a", s * (W / 2 - 3), low, z * (D / 2 - 3)));
  }
  all(R.box(W - 8, 1, D - 8, "#39241a", 0, low + 5, 0), W, D);
  // the mat: its lines are the cells, and they're numbered along the front
  R.surface("#ffffff", paint(512, 512, plain("#476374", 0.035), [1, 1]), [12, 12], `c = mix(c, ${vec("#e2eef4")}, .55 * step(1., d) * step(d, 1.09)); c *= mix(.72, 1., step(.12, d));`, 0.9);
  const counts = [];
  R.placed.push((w, d) => {
    for (let i = 0; i < Math.max(counts.length, Math.ceil(w / 5)); i++) {
      const n = (i + 1) * 5, on = n < w - 3;
      if (on && !counts[i]) { const f = R.flat(1.4, 0.7, new THREE.MeshBasicMaterial({ map: paint(128, 64, (g) => { g.fillStyle = "rgba(226,238,244,.7)"; g.font = "600 52px Rubik, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(n, 64, 34); }), transparent: true, depthWrite: false }), 0, -0.008, 0); f.renderOrder = -1.4; counts[i] = f; }
      if (counts[i]) { counts[i].visible = on; counts[i].position.set(n + 1 - w / 2, -0.008, d / 2 - 0.5); }
    }
  });
  // on the bench, around the mat
  const y = -0.08;
  R.tie(1, 0, () => { R.under(5.8, 0.9, 21.8, y + 0.01, 4.12, 0.6, 1.25); R.add(pencil(), R.mat("#ffffff", { vertexColors: true, roughness: 0.5 }), 21.8, y + 0.1, 4, 1.25); });
  R.tie(-1, -1, () => mug(R, -24.5, y, -9, "#e4dccb"));
  // a jar of marbles
  R.tie(1, -1, () => {
    const jar = [22.6, -9]; R.under(6.4, 6.4, jar[0], y + 0.01, jar[1], 0.55);
    // the same marbles as in the machine, lying where they came to rest
    const by = new Map();
    PILE.split(",").forEach((p, i) => { const [px, py, pz] = p.split(" ").map((n) => n / 100), k = 1 + ((i * 5) % 9), g = new THREE.SphereGeometry(0.2, 20, 14).rotateX(i * 1.7).rotateY(i * 2.3).translate(px, py, pz); by.has(k) ? by.get(k).push(g) : by.set(k, [g]); });
    for (const [k, list] of by) R.add(mergeGeometries(list), glass(k), jar[0], y + 0.06, jar[1]);
    R.can(1.71, 1.71, 0.06, R.mat("#cfe6ea", { transparent: true, opacity: 0.35, roughness: 0.05 }), jar[0], y, jar[1]);
    R.add(new THREE.TorusGeometry(1.75, 0.05, 10, 48).rotateX(Math.PI / 2), R.mat("#dff0f2", { transparent: true, opacity: 0.55, roughness: 0.05, envMapIntensity: 1.2 }), jar[0], y + 4.4, jar[1]);
    R.add(new THREE.CylinderGeometry(1.75, 1.75, 4.4, 40, 1, true), R.mat("#cfe6ea", { transparent: true, opacity: 0.2, roughness: 0.05, envMapIntensity: 1.2, depthWrite: false }), jar[0], y + 2.2, jar[1]);
  });
  // a steel rule along the back
  R.tie(0, -1, () => { R.under(18, 1.8, -4, y + 0.01, -15.4, 0.4); R.box(17, 0.06, 0.9, R.mat("#9aa3ad", { metalness: 0.6, roughness: 0.4 }), -4, y, -15.4, 0.03); });
  // the room
  const floor = paint(1024, 1024, plain("#4b4540", 0.06), [4, 4]);
  all(R.flat(2 * side, 150, R.still(R.mat("#ffffff", { map: floor }), [39, 39]), 0, low, back + 75), 2 * side, 150);
  all(R.under(W + 26, D + 26, 0, low + 0.05, 0, 0.75), W + 26, D + 26);
  R.side([0, 1], back + 4, () => {
    R.wide(R.wall(2 * side, 90, "#7a6b5a", 0, low, back), "x", "x", 2 * side);
    // pegboard, with the shapes of a few tools on it
    const peg = paint(1024, 512, (g, w, h) => { g.fillStyle = "#48534f"; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(0,0,0,.2)"; for (let x = 8; x < w; x += 16) for (let q = 8; q < h; q += 16) { g.beginPath(); g.arc(x, q, 1.7, 0, 7); g.fill(); } });
    R.box(62, 31, 0.5, R.mat("#ffffff", { map: peg }), 12, 3, back + 0.4);
    const iron = R.mat("#5d646d", { metalness: 0.4, roughness: 0.5 }), grip = "#8b3a2a", z = back + 1;
    const hammer = (x, q) => { R.box(0.8, 8, 0.5, "#7d5a38", x, q, z); R.box(3.6, 1.3, 1, iron, x, q + 8, z); };
    const driver = (x, q, c) => { R.can(0.55, 0.55, 2.8, c, x, q + 4, z); R.can(0.14, 0.14, 4, iron, x, q, z); };
    const saw = (x, q) => { const s = new THREE.Shape([[0, 0], [12, 1.4], [12, 3.2], [0, 4.2]].map((p) => new THREE.Vector2(...p))); R.add(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }), iron, x, q, z); R.box(3.4, 4.6, 0.7, "#8f6238", x - 1.4, q - 0.2, z); };
    hammer(-10, 9); hammer(-5, 9); [grip, "#c08a2d", "#2f6a6d", grip].forEach((c, i) => driver(0.5 + i * 2.4, 11, c)); saw(13, 9); saw(13, 17);
    for (const x of [31, 35, 39]) R.add(new THREE.TorusGeometry(1.4, 0.3, 10, 24), iron, x, 15, z);
    // a shelf with boxes
    R.box(62, 0.9, 7, "#4a3020", 12, 37, back + 4);
    [["#7d5a3c", 9, 7], ["#54656b", 7, 6], ["#8a6a45", 11, 5], ["#6a4a3f", 6, 8], ["#59624f", 9, 6]].reduce((x, [c, w, h]) => (R.box(w, h, 6, c, x + w / 2, 37.9, back + 4), x + w + 2), -17);
    // the window the light comes in at
    const wx = -46, out = sky("#ffe2b0", "#ffc27a");
    R.box(29, 37, 0.7, "#4a3424", wx, 8, back + 0.1); R.bright(26, 34, out, wx, 9.5, back + 0.6, 0, 0.92);
    R.box(0.8, 34, 0.5, "#4a3424", wx, 9.5, back + 0.7); for (const q of [20, 31.5]) R.box(26, 0.8, 0.5, "#4a3424", wx, q, back + 0.7);
  });
  for (const s of [-1, 1]) R.side([-s, 0], -side + 6, () => { R.wide(R.wall(150, 90, "#786857", s * side, low, back + 75, (-s * Math.PI) / 2), "x", "z", 150); R.box(12, 44, 40, R.lit("#6b5442", 0.3), s * (side - 7), low, 0); });
  R.side([0, -1], -110, () => { R.wide(R.wall(2 * side, 90, "#75665a", 0, low, back + 150, Math.PI), "x", "x", 2 * side); R.box(34, 66, 1, R.lit("#a08a6c", 0.4), 24, low, back + 149.4); R.box(28, 62, 1.2, R.lit("#57707a", 0.4), 24, low, back + 149); R.add(new THREE.SphereGeometry(1.3, 20, 14), "#c9a45a", 35, low + 30, back + 147.4); R.box(46, 26, 1, R.lit("#a07c4e", 0.4), -34, low + 28, back + 149.4); for (const [x, q, c] of [[-50, 34, "#e8e2d2"], [-38, 40, "#d9c98f"], [-26, 33, "#a9c3cc"], [-18, 42, "#e8e2d2"]]) R.box(7, 9, 0.3, R.lit(c, 0.5), x, low + q - 3, back + 148.7); });
  return R;
}

// A kid's room in the morning. The machine is on the rug.
function playroom() {
  const W = 46, D = 32, back = -32, side = 80, y = -0.14;
  const R = new Room([W, D], { outside: "#b9c4cc", line: "#17324a", strength: 0.55, hemi: ["#eef5ff", "#6b5a4c", 0.62], sun: "#fff0d8" });
  R.wide(R.wide(R.flat(2 * side, 150, R.still(R.mat("#ffffff", { map: paint(1024, 1024, boards("#8d7a68", 14, 0.22)), roughness: 0.6 }), [40, 37.5]), 0, y, back + 75), "x", "x", 2 * side), "z", "z", 150);
  R.margin = 7;   // the machine stays inside the stripes
  R.wide(R.wide(R.under(W + 5, D + 5, 0, y + 0.01, 0, 0.4), "x", "x", W + 5), "z", "z", D + 5);
  // a flat woven rug: a quiet field for the machine, with a striped border
  R.wide(R.wide(R.box(W, 0.12, D, "#d9cfba", 0, y, 0), "x", "x", W), "z", "z", D);
  const weave = paint(512, 512, (g, w, h, r) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); for (let q = 0; q < h; q += 8) { g.fillStyle = "rgba(0,0,0,.07)"; g.fillRect(0, q, w, 4); } speck(g, w, h, r, 9000, 0.09); }, [1, 1]);
  R.surface("#ffffff", weave, [8, 8], `vec3 cream = ${vec("#e9dfca")}; c *= d < 1. ? cream : d < 2.5 ? ${vec("#d3a290")} : d < 3. ? cream : d < 4.5 ? ${vec("#86a3af")} : d < 5. ? cream : ${vec("#6b93a8")};`);
  // toys around the rug
  const cube = (x, z, c, ry, q = y) => { if (q === y) R.under(2.6, 2.6, x, y + 0.012, z, 0.45, ry); R.add(rounded(1.3, 1.3, 0.12, 1.3), c, x, q, z, ry); };
  R.tie(-1, -1, () => { cube(-25.4, -6, "#d8a13a", 0.3); cube(-27, -4.6, "#4f8a5b", -0.2); cube(-26.1, -5.3, "#c8553d", 0.6, y + 1.3); cube(-25, 2, "#3f78a0", 1); });
  R.tie(1, -1, () => { R.under(8, 8, 27.5, y + 0.012, -10, 0.5); R.add(new THREE.SphereGeometry(2.8, 32, 20), R.mat("#c8553d", { roughness: 0.4 }), 27.5, y + 2.8, -10); });
  // crayons
  R.tie(1, 0, () => [["#3f78a0", 25.4, 1, 0.5], ["#4f8a5b", 26.6, 2.6, -0.4], ["#d8a13a", 25, 4, 1.1]].forEach(([c, x, z, a]) => { R.under(3.2, 0.7, x, y + 0.012, z, 0.5, a); R.add(new THREE.CylinderGeometry(0.12, 0.12, 2.3, 12).rotateZ(Math.PI / 2), c, x, y + 0.12, z, a); }));
  R.side([0, 1], back + 14, () => {
    R.wide(R.wall(2 * side, 80, "#a9b9b6", 0, y, back), "x", "x", 2 * side); R.box(2 * side, 3, 0.6, "#e6e2d8", 0, y, back + 0.3);
    // a low bookcase
    const sx = 6; R.under(64, 16, sx, y + 0.012, back + 7, 0.5);
    R.box(56, 1, 8, "#b9b7ae", sx, 21, back + 4.2); R.box(56, 1.4, 8, "#b9b7ae", sx, y, back + 4.2); R.box(56, 0.8, 8, "#b9b7ae", sx, 10.5, back + 4.2); R.box(55, 21, 0.4, "#8f9a94", sx, y, back + 0.6);
    for (const x of [-28, -9.5, 9.5, 27]) R.box(1, 21, 8, "#b9b7ae", sx + x + 0.5, y, back + 4.2);
    const r = random(11), spines = ["#70564f", "#5c6f78", "#847553", "#606c5b", "#675e6c", "#808a88"];
    for (const [a, b, q] of [[-26, -11, 11.3], [-7, 5, 11.3], [12, 24, 1.3], [-26, -16, 1.3]]) for (let x = a; x < b;) { const w = 0.6 + r() * 0.9; R.box(w - 0.06, 6 + r() * 2.4, 5.4, spines[Math.floor(r() * 6)], sx + x, q, back + 4.4); x += w; }
    R.box(9, 6, 6, "#8d9a96", sx - 2, 1.3, back + 4.6); R.box(9, 6, 6, "#7e9aa5", sx + 18, 11.3, back + 4.6);
    // window with thin curtains
    const wx = -46; R.box(33, 36, 0.6, "#ece8de", wx, 17, back + 0.1); R.bright(30, 33, sky("#cfe6f5", "#f4f7f0", (g, w, h) => { g.fillStyle = "rgba(120,150,110,.5)"; g.beginPath(); g.ellipse(70, h + 10, 110, 80, 0, 0, 7); g.ellipse(210, h + 20, 90, 100, 0, 0, 7); g.fill(); }), wx, 18.5, back + 0.6, 0, 0.95);
    R.box(0.9, 33, 0.5, "#ece8de", wx, 18.5, back + 0.7); R.box(30, 0.9, 0.5, "#ece8de", wx, 35, back + 0.7);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) R.can(1.1, 1.1, 42, "#cdbf9f", wx + s * (17 + i * 1.6), 13, back + 1.8);
  });
  for (const s of [-1, 1]) R.side([-s, 0], -side + 30, () => {
    R.wide(R.wall(150, 80, "#9fafac", s * side, y, back + 75, (-s * Math.PI) / 2), "x", "z", 150); R.box(0.6, 3, 150, "#e6e2d8", s * (side - 0.3), y, back + 75);
    if (s > 0) { R.under(34, 64, side - 14, y + 0.012, 0, 0.5); R.box(27, 8, 56, "#cfc7b6", side - 14, y + 3, 0); R.box(26, 4.5, 54, "#7393a3", side - 14, y + 11, 1); R.box(27, 20, 1.6, "#cfc7b6", side - 14, y, -28); }
  });
  R.side([0, -1], -110, () => { R.wide(R.wall(2 * side, 80, "#94a4a1", 0, y, back + 150, Math.PI), "x", "x", 2 * side); });
  return R;
}

// The skeleton of a long-necked dinosaur, walking to the right. Its feet are at y = 0.
function dinosaur() {
  const all = [], V = (x, y, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1), keep = (g) => all.push(g.index ? g.toNonIndexed() : g);
  const ball = (p, r, sx = 1, sy = 1, sz = 1) => keep(new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz).translate(p.x, p.y, p.z));
  // a bone is thinner in the middle than at its ends
  const bone = (a, b, r, end = r * 1.5) => {
    const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 9, 4), q = new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), m = a.clone().lerp(b, 0.5);
    keep(g.applyQuaternion(q).translate(m.x, m.y, m.z)); ball(a, end); ball(b, end);
  };
  const spine = new THREE.CatmullRomCurve3([[-66, 5], [-52, 8], [-38, 15], [-24, 24], [-12, 30], [0, 32], [11, 31], [20, 34], [30, 37.5], [39, 38], [47, 34.5], [53, 28.5]].map((p) => V(...p)));
  const n = 74, size = (u) => 0.35 + 1.25 * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 1.3 + (u > 0.8 ? 0.25 : 0);
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = spine.getPointAt(u), t = spine.getTangentAt(u), r = size(u), a = Math.atan2(t.y, t.x);
    keep(new THREE.CylinderGeometry(r * 0.78, r * 0.78, 1.45, 10).rotateZ(Math.PI / 2).rotateZ(a).translate(p.x, p.y, p.z));
    keep(new THREE.BoxGeometry(0.5, r * 2.1, 0.35).translate(0, r * 1.5, 0).rotateZ(a - 0.25).translate(p.x, p.y, p.z));   // the fin on top
    if (u < 0.45 && u > 0.1) keep(new THREE.BoxGeometry(0.4, r * 1.7, 0.3).translate(0, -r * 1.3, 0).rotateZ(a + 0.3).translate(p.x, p.y, p.z));
  }
  // ribs, longest in the middle
  for (let i = 0; i < 13; i++) {
    const x = -9 + i * 1.75, k = Math.sin((Math.PI * (i + 2.2)) / 16), y = 31.2 + (x > 6 ? 0 : (x - 6) * 0.05), r = 8.6 * k;
    for (const s of [-1, 1]) keep(new THREE.TorusGeometry(r, 0.36, 6, 18, 2.5).rotateZ(Math.PI / 2 - 2.5).scale(0.78, 1.12, 1).rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2).translate(x, y - r * 1.05, 0));
  }
  // hips, shoulders and legs, mid-step
  for (const s of [-1, 1]) {
    bone(V(-15, 30, s * 2.5), V(-6, 27, s * 5), 1.1, 1.7);
    const hip = V(-10.5, 26, s * 5.2), knee = V(-10.5 + s * 4 + 2, 14.5, s * 5.6), foot = V(-11 + s * 6, 2, s * 5.6);
    bone(hip, knee, 1.05, 1.75); bone(knee, foot, 0.8, 1.3); bone(knee.clone().add(V(0.9, 0, s * 0.7)), foot.clone().add(V(0.8, 0, s * 0.4)), 0.4, 0.6);
    bone(V(14, 31, s * 3.6), V(11.5, 23, s * 6), 0.95, 1.5);
    const arm = V(12.5, 22.5, s * 6), elbow = V(11.5 - s * 3, 12.5, s * 6), hand = V(13 - s * 5.5, 2, s * 6);
    bone(arm, elbow, 0.9, 1.5); bone(elbow, hand, 0.68, 1.1); bone(elbow.clone().add(V(-0.8, 0, s * 0.6)), hand.clone().add(V(-0.7, 0, s * 0.4)), 0.36, 0.55);
    for (const f of [foot, hand]) for (const w of [-1, 0, 1]) bone(f.clone(), V(f.x + 3, 0.6, f.z + w * 1.3), 0.45, 0.62);
  }
  // the head: a snout, a brow with an eye hole, and a jaw. It bends down to look at what's on show.
  const body = all.length;
  ball(V(49.5, 66.3), 2.1, 1.25, 0.95, 0.85); ball(V(53, 65), 1.6, 1.5, 0.62, 0.85);
  for (const s of [-1, 1]) { keep(new THREE.TorusGeometry(0.85, 0.3, 8, 16).translate(50.2, 66.9, s * 1.75)); bone(V(48.6, 64, s * 1.2), V(54.4, 62.9, s * 0.6), 0.36, 0.5); }
  for (let i = 0; i < 6; i++) keep(new THREE.ConeGeometry(0.16, 0.8, 6).rotateX(Math.PI).translate(51.4 + i * 0.68, 63.8, i % 2 ? 0.8 : -0.8));
  for (const g of all.slice(body)) g.translate(-48, -66, 0).scale(1.25, 1.25, 1.25).rotateZ(-0.62).translate(53, 28.5, 0);
  for (const g of all) g.deleteAttribute("uv");
  return mergeGeometries(all);
}

// The big hall of a natural history museum in the daytime. The machine is one of the exhibits, on a wide
// low stand of its own, with a rope around it.
function museum() {
  const W = 58, D = 42, low = -16, back = -78, side = 150;
  const R = new Room([44, 28], { outside: "#cfc6b4", line: "#2b3340", strength: 0.42, hemi: ["#fff8ea", "#8a7a66", 0.85], sun: "#fff3e0", pitch: 0.27, back: 1.35 });
  const all = (m, w, d) => R.wide(R.wide(m, "x", "x", w), "z", "z", d), long = (m, w) => R.wide(m, "x", "x", w);
  const stone = R.lit("#cdbfa4", 0.3), trim = R.lit("#e4d9c4", 0.3), shadow = R.lit("#ab9c80", 0.3), brass = R.mat("#b48a45", { metalness: 0.55, roughness: 0.38, envMapIntensity: 0.8 }), green = R.mat("#2f4a42", { roughness: 0.6 });
  // the stand: pale stone, with a brass line around the part with the grid
  const pale = paint(1024, 1024, (g, w, h, r) => {
    plain("#b9b1a2", 0.04)(g, w, h, r);
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(255,255,255,${0.03 + r() * 0.05})`; g.lineWidth = 1 + r() * 3; const x = r() * w, q = r() * h; g.beginPath(); g.moveTo(x, q); g.bezierCurveTo(x + 120 * r(), q + 60 * (r() - 0.5), x + 240 * r(), q + 90 * (r() - 0.5), x + 380 * r(), q + 120 * (r() - 0.5)); g.stroke(); }
  });
  all(R.flat(W, D, R.still(R.mat("#ffffff", { map: pale, roughness: 0.75 }), [40, 40]), 0, -0.03, 0), W, D);
  R.surface("#ffffff", pale, [40, 40], `c = mix(c * .93, ${vec("#a47c38")}, step(d, .22));`);
  for (const s of [-1, 1]) {
    R.tie(0, s, () => long(R.box(W + 2, 1.1, 1, brass, 0, -1.1, s * (D / 2 + 0.5)), W));
    R.tie(s, 0, () => R.wide(R.box(1, 1.1, D, brass, s * (W / 2 + 0.5), -1.1, 0), "z", "z", D));
  }
  all(R.box(W + 1, 12.8, D + 1, green, 0, low + 2, 0), W, D); all(R.box(W - 3, 2, D - 3, "#1d2b27", 0, low, 0), W, D);
  // a floor of stone tiles, two colors in a checkerboard
  const tiles = paint(1024, 1024, (g, w, h, r) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = shade((i + j) % 2 ? "#8d8373" : "#c3b8a2", 0.95 + r() * 0.1); g.fillRect(i * 256, j * 256, 256, 256); g.strokeStyle = "rgba(60,45,25,.35)"; g.lineWidth = 2; g.strokeRect(i * 256, j * 256, 256, 256); } speck(g, w, h, r, 9000, 0.05); });
  all(R.flat(2 * side, 260, R.still(R.mat("#ffffff", { map: tiles, roughness: 0.4, envMapIntensity: 0.35 }), [60, 60]), 0, low, back + 130), 2 * side, 260);
  all(R.under(W + 24, D + 24, 0, low + 0.05, 0, 0.6), W + 24, D + 24);
  // a red rope on brass posts goes around it. The side nearest the camera is left out.
  const cloth = R.mat("#9c2230", { roughness: 0.9 }), away = 9;
  const post = (x, z) => { R.under(7, 7, x, low + 0.06, z, 0.5); R.can(2, 1.7, 0.7, brass, x, low, z); R.can(0.42, 0.42, 15, brass, x, low + 0.6, z); R.add(new THREE.SphereGeometry(0.95, 20, 14), brass, x, low + 16, z); };
  const rope = (w) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-w / 2, 0, 0), new THREE.Vector3(0, -6, 0), new THREE.Vector3(w / 2, 0, 0)), 24, 0.5, 8);
  for (const s of [-1, 1]) {
    const z = s * (D / 2 + away), x = s * (W / 2 + away), w = W / 2 + away, d = D / 2 + away;
    R.side([0, -s], -D / 2, () => {
      for (const k of [-1, 0, 1]) R.tie(k, s, () => post(k * w, z));
      for (const k of [-0.5, 0.5]) R.tie(k, s, () => R.wide(R.add(rope(w), cloth, k * w, low + 14.2, z), "x", "x", 2 * w));
    });
    R.side([-s, 0], -W / 2, () => {
      R.tie(s, 0, () => post(x, 0)); for (const k of [-1, 1]) R.tie(s, k, () => post(x, k * d));   // (the corners are in both sides, so a rope always has two ends)
      for (const k of [-0.5, 0.5]) R.tie(s, k, () => R.wide(R.add(rope(d), cloth, x, low + 14.2, k * d, Math.PI / 2), "x", "z", 2 * d));
    });
  }
  const arch = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h); s.absarc(0, h, w, 0, Math.PI); s.lineTo(-w, 0); return new THREE.ShapeGeometry(s, 28); };
  const column = (x, z, mat = trim) => { R.under(26, 26, x, low + 0.06, z, 0.5); R.box(15, 5, 15, mat, x, low, z); R.can(6.6, 6.2, 2, mat, x, low + 5, z); R.can(5.4, 4.8, 74, mat, x, low + 7, z); R.can(5, 7.4, 4, mat, x, low + 81, z); R.box(16, 3, 16, mat, x, low + 85, z); };
  const picture = (w, h, draw) => paint(w * 12, h * 12, draw);
  R.side([0, 1], back + 44, () => {
    R.wide(R.wall(2 * side, 160, stone, 0, low, back), "x", "x", 2 * side);
    long(R.box(2 * side, 7, 1.4, shadow, 0, low, back + 0.7), 2 * side); long(R.box(2 * side, 5, 5, trim, 0, low + 88, back + 2), 2 * side);
    // tall arched windows between the columns
    const day = sky("#b9d9ee", "#f3f4e6");
    for (const x of [-105, -35, 35, 105]) {
      R.add(arch(20.5, 46), trim, x, low + 18, back + 0.3);
      const g = arch(17, 46), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5, p.getY(i) / 63);
      R.add(g, new THREE.MeshBasicMaterial({ map: day }), x, low + 19, back + 0.5);
      for (const q of [-8.5, 0, 8.5]) R.box(0.8, q ? 60 : 63, 0.5, trim, x + q, low + 19, back + 0.7);
      for (const q of [15, 30, 46]) R.box(34, 0.8, 0.5, trim, x, low + 19 + q, back + 0.7);
    }
    for (const x of [-140, -70, 0, 70, 140]) column(x, back + 9);
    // the big one, on its own stand
    const z = back + 30, k = 0.48, x = 3; R.under(86, 34, x, low + 0.07, z, 0.6);
    R.box(74, 5, 16, green, x, low, z); R.box(75, 0.8, 17, brass, x, low + 5, z); R.box(73, 0.3, 15, "#a8957a", x, low + 5.6, z);
    R.add(dinosaur().scale(k, k, k), R.mat("#a9aaa6", { roughness: 0.7, emissive: "#55585c", emissiveIntensity: 0.25 }), x, low + 5.9, z);
    for (const q of [-7, 9]) R.can(0.3, 0.3, 30 * k, "#3b3f45", x + q * k, low + 5.9, z);   // what holds it up
  });
  // glass cases along the sides, and pictures over them
  for (const s of [-1, 1]) R.side([-s, 0], -side + 50, () => {
    const x = s * side, turn = (-s * Math.PI) / 2;
    R.wide(R.wall(260, 160, stone, x, low, back + 130, turn), "x", "z", 260);
    R.wide(R.box(1.4, 7, 260, shadow, x - s * 0.7, low, back + 130), "z", "z", 260); R.wide(R.box(5, 5, 260, trim, x - s * 2, low + 88, back + 130), "z", "z", 260);
    for (const z of [-70, 0, 70]) column(x - s * 9, z);
    for (const [z, kind] of [[-35, 0], [35, 1]]) {
      const cx = x - s * 26; R.under(26, 40, cx, low + 0.06, z, 0.6);
      R.box(14, 14, 30, green, cx, low, z); R.box(14.6, 0.7, 30.6, brass, cx, low + 14, z);
      if (kind === (s > 0 ? 1 : 0)) { R.can(3, 1, 5, brass, cx, low + 14.7, z); R.add(new THREE.SphereGeometry(5.4, 32, 20), R.lit("#4f86a3", 0.2), cx, low + 24.5, z); R.add(new THREE.TorusGeometry(6.4, 0.3, 10, 48).rotateY(turn + 0.4), brass, cx, low + 24.5, z); }
      else for (const [dz, r0] of [[-9, 3.4], [0, 4.6], [9, 2.8]]) {   // curled-up fossils
        const coil = new THREE.CatmullRomCurve3(Array.from({ length: 46 }, (_, i) => { const a = i * 0.42, q = r0 * Math.exp(-i * 0.05); return new THREE.Vector3(0, q * Math.cos(a), q * Math.sin(a)); }));
        R.add(new THREE.TubeGeometry(coil, 120, r0 * 0.2, 8), "#a57f52", cx, low + 15 + r0 * 1.25, z + dz, 0.3 * s);
      }
      R.box(14, 17, 30, R.mat("#dcecf0", { transparent: true, opacity: 0.13, roughness: 0.05, depthWrite: false }), cx, low + 14.7, z); R.box(14.4, 0.8, 30.4, brass, cx, low + 31.7, z);
      // a painting of far-off mountains
      const art = picture(34, 24, (g, w, h, r) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, "#e9c98f"); f.addColorStop(0.6, "#e7dcc0"); g.fillStyle = f; g.fillRect(0, 0, w, h); ["#8fa3a0", "#647d74", "#40594a", "#2c3f33"].forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let q = 0; q <= w; q += 12) g.lineTo(q, h * (0.42 + k * 0.15) + Math.sin(q / (50 - k * 8) + k * 2 + z) * (26 - k * 5) + r() * 5); g.lineTo(w, h); g.fill(); }); });
      R.box(1.4, 28, 38, brass, x - s * 0.9, low + 44, z); R.bright(34, 24, art, x - s * 1.8, low + 46, z, turn, 0.9);
    }
  });
  // the way in, behind you
  R.side([0, -1], -110, () => {
    const z = back + 260; R.wide(R.wall(2 * side, 160, stone, 0, low, z, Math.PI), "x", "x", 2 * side); long(R.box(2 * side, 5, 5, trim, 0, low + 88, z - 2), 2 * side);
    for (const x of [-105, -35, 35, 105]) column(x, z - 9);
    R.add(arch(23, 40), trim, 0, low, z - 0.4, Math.PI); R.add(arch(19, 40), R.lit("#8d7c62", 0.35), 0, low, z - 0.7, Math.PI);
    for (const [x, c] of [[-70, "#7d2f35"], [70, "#2f5a63"]]) { R.box(22, 56, 0.4, R.lit(c, 0.35), x, low + 28, z - 1); R.box(26, 1.2, 1.2, brass, x, low + 84, z - 1.4); }
  });
  return R;
}

export const ROOMS = { workshop: { name: "Workshop", floor: "mat", make: workshop }, playroom: { name: "Playroom", floor: "rug", make: playroom }, museum: { name: "Museum", floor: "stone", make: museum } };
