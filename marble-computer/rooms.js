// The rooms a machine can stand in. One cell is about as big as an inch and a half (a marble is a bit
// over half an inch), and everything here is sized to that. A room is only scenery: whatever is
// between the camera and the machine is left out, so nothing gets in the way from any side.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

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
const plain = (color, a = 0.05) => (g, w, h, r) => { g.fillStyle = color; g.fillRect(0, 0, w, h); speck(g, w, h, r, w * h / 40, a); };

// ---------- things ----------
class Room {
  constructor(look) { Object.assign(this, { look, group: new THREE.Group(), sides: [], solids: new Map() }); }
  mat(color, more = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.85, envMapIntensity: 0.35, ...more }); }
  // a wall gets light from the whole room, also on the sides the sun never reaches
  lit(color, k = 0.45) { return this.mat(color, { emissive: color, emissiveIntensity: k }); }
  // the shapes added while `fn` runs are left out when the camera is past the line `n · p = at`
  side(n, at, fn) { const was = this.into; this.into = new THREE.Group(); this.group.add(this.into); this.sides.push({ g: this.into, n, at }); fn(); this.into = was; }
  add(geo, mat, x = 0, y = 0, z = 0, ry = 0) {
    const m = new THREE.Mesh(geo, typeof mat === "string" ? this.mat(mat) : mat);
    m.position.set(x, y, z); m.rotation.y = ry; (this.into ?? this.group).add(m); return m;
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
  wall(w, h, color, x, y, z, ry = 0) { return this.add(new THREE.PlaneGeometry(w, h), this.lit(color), x, y + h / 2, z, ry); }
  // light coming in: a bright picture that nothing shades
  bright(w, h, map, x, y, z, ry = 0, k = 1) { return this.add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(k, k, k) }), x, y + h / 2, z, ry); }
  look_(camera) { for (const s of this.sides) s.g.visible = s.n[0] * (camera.position.x - this.group.position.x) + s.n[1] * (camera.position.z - this.group.position.z) > s.at; }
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

// A workbench against the back wall, in the late afternoon. The machine stands on a cutting mat.
function workshop() {
  const R = new Room({ outside: "#1a1613", line: "#d8e6ee", strength: 0.4, hemi: ["#fff0dc", "#6a5648", 0.8], sun: "#ffe2bc" });
  const W = 62, D = 38, MW = 38, MD = 26, low = -25, back = -22, side = 78;
  R.wood = paint(1024, 1024, boards("#7a5236", 10, 0.3));
  R.flat(W, D, R.mat("#ffffff", { map: R.wood, roughness: 0.6 }), 0, -0.09, 0);
  for (const [w, d, x, z] of [[W + 2.4, 1.2, 0, D / 2 + 0.6], [W + 2.4, 1.2, 0, -D / 2 - 0.6], [1.2, D, W / 2 + 0.6, 0], [1.2, D, -W / 2 - 0.6, 0]]) R.box(w, 3.2, d, "#442a1b", x, -2.5, z);
  for (const x of [-1, 1]) for (const z of [-1, 1]) R.box(3, 23, 3, "#39241a", x * (W / 2 - 3), low, z * (D / 2 - 3));
  R.box(W - 8, 1, D - 8, "#39241a", 0, low + 5, 0);
  // the mat: its lines are the cells
  const mat = paint(1536, 1024, (g, w, h, r) => {
    plain("#476374", 0.035)(g, w, h, r);
    const u = w / MW; g.strokeStyle = "rgba(226,238,244,.55)"; g.lineWidth = 3; g.strokeRect(u, u, w - 2 * u, h - 2 * u);
    g.fillStyle = "rgba(226,238,244,.6)"; g.font = `600 ${u * 0.6}px Rubik, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    for (let i = 5; i < MW - 3; i += 5) g.fillText(i, (i + 1) * u, h - u / 2);
  });
  R.add(rounded(MW, MD, 0.9, 0.05), R.mat("#3a5261"), 0, -0.075, 0);
  R.top = R.flat(MW - 0.4, MD - 0.4, R.mat("#ffffff", { map: mat, roughness: 0.9 }), 0, -0.014, 0);
  // on the bench, around the mat
  const y = -0.08;
  R.under(5.8, 0.9, 21.8, y + 0.01, 4.12, 0.6, 1.25);
  R.add(pencil(), R.mat("#ffffff", { vertexColors: true, roughness: 0.5 }), 21.8, y + 0.1, 4, 1.25);
  mug(R, -24.5, y, -9, "#e4dccb");
  // a jar of marbles
  const jar = [22.6, -9]; R.under(6.4, 6.4, jar[0], y + 0.01, jar[1], 0.55);
  const r = random(5), tints = ["#1450c8", "#d3152f", "#f59a14", "#8fe31a", "#6a24d8", "#e8f4f1", "#0b0d14"].map((c) => R.mat(c, { roughness: 0.15, envMapIntensity: 0.9 })), ball = new THREE.SphereGeometry(0.22, 14, 10);
  for (let i = 0; i < 210; i++) { const a = r() * 7, q = 1.45 * Math.sqrt(r()); R.add(ball, tints[i % 7], jar[0] + q * Math.cos(a), y + 0.3 + (i / 210) * 2.7, jar[1] + q * Math.sin(a)); }
  R.add(new THREE.CylinderGeometry(1.75, 1.75, 4.4, 40, 1, true), R.mat("#cfe6ea", { transparent: true, opacity: 0.2, roughness: 0.05, envMapIntensity: 1.2, depthWrite: false }), jar[0], y + 2.2, jar[1]);
  // a steel rule along the back
  R.under(18, 1.8, -4, y + 0.01, -15.4, 0.4); R.box(17, 0.06, 0.9, R.mat("#9aa3ad", { metalness: 0.6, roughness: 0.4 }), -4, y, -15.4, 0.03);
  // the room
  const floor = paint(1024, 1024, plain("#4b4540", 0.06), [4, 4]);
  R.flat(2 * side, 150, R.mat("#ffffff", { map: floor }), 0, low, back + 75);
  R.under(W + 26, D + 26, 0, low + 0.05, 0, 0.75);
  R.side([0, 1], back + 4, () => {
    R.wall(2 * side, 90, "#7a6b5a", 0, low, back);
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
  for (const s of [-1, 1]) R.side([-s, 0], -side + 6, () => { R.wall(150, 90, "#786857", s * side, low, back + 75, (-s * Math.PI) / 2); R.box(12, 44, 40, R.lit("#6b5442", 0.3), s * (side - 7), low, 0); });
  R.side([0, -1], -110, () => { R.wall(2 * side, 90, "#75665a", 0, low, back + 150, Math.PI); R.box(34, 66, 1, R.lit("#a08a6c", 0.4), 24, low, back + 149.4); R.box(28, 62, 1.2, R.lit("#57707a", 0.4), 24, low, back + 149); R.add(new THREE.SphereGeometry(1.3, 20, 14), "#c9a45a", 35, low + 30, back + 147.4); R.box(46, 26, 1, R.lit("#a07c4e", 0.4), -34, low + 28, back + 149.4); for (const [x, q, c] of [[-50, 34, "#e8e2d2"], [-38, 40, "#d9c98f"], [-26, 33, "#a9c3cc"], [-18, 42, "#e8e2d2"]]) R.box(7, 9, 0.3, R.lit(c, 0.5), x, low + q - 3, back + 148.7); });
  return R;
}

// A kid's room in the morning. The machine is on the rug.
function playroom() {
  const R = new Room({ outside: "#b9c4cc", line: "#17324a", strength: 0.55, hemi: ["#eef5ff", "#6b5a4c", 0.62], sun: "#fff0d8" });
  const W = 46, D = 32, back = -32, side = 80, y = -0.14;
  R.flat(2 * side, 150, R.mat("#ffffff", { map: paint(1024, 1024, boards("#8d7a68", 14, 0.22), [4, 4]), roughness: 0.6 }), 0, y, back + 75);
  R.under(W + 5, D + 5, 0, y + 0.01, 0, 0.4);
  // a flat woven rug: a quiet field for the machine, with a striped border
  const rug = paint(1472, 1024, (g, w, h, r) => {
    const u = w / W, ring = (i, c) => { g.fillStyle = c; g.fillRect(i * u, i * u, w - 2 * i * u, h - 2 * i * u); };
    ring(0, "#e9dfca"); ring(1, "#d3a290"); ring(2.5, "#e9dfca"); ring(3, "#86a3af"); ring(4.5, "#e9dfca"); ring(5, "#6b93a8");
    for (let q = 0; q < h; q += 3) { g.fillStyle = `rgba(0,0,0,${q % 6 ? 0.05 : 0})`; g.fillRect(0, q, w, 1.5); }
    speck(g, w, h, r, 40000, 0.07);
  });
  R.add(rounded(W, D, 0.5, 0.12), R.mat("#d9cfba"), 0, y, 0);
  R.top = R.flat(W, D, R.mat("#ffffff", { map: rug, roughness: 1 }), 0, -0.014, 0);
  // toys around the rug
  const cube = (x, z, c, ry, q = y) => { if (q === y) R.under(2.6, 2.6, x, y + 0.012, z, 0.45, ry); R.add(rounded(1.3, 1.3, 0.12, 1.3), c, x, q, z, ry); };
  cube(-25.4, -6, "#d8a13a", 0.3); cube(-27, -4.6, "#4f8a5b", -0.2); cube(-26.1, -5.3, "#c8553d", 0.6, y + 1.3); cube(-25, 2, "#3f78a0", 1);
  R.under(8, 8, 27.5, y + 0.012, -10, 0.5); R.add(new THREE.SphereGeometry(2.8, 32, 20), R.mat("#c8553d", { roughness: 0.4 }), 27.5, y + 2.8, -10);
  // crayons
  [["#3f78a0", 25.4, 1, 0.5], ["#4f8a5b", 26.6, 2.6, -0.4], ["#d8a13a", 25, 4, 1.1]].forEach(([c, x, z, a]) => { R.under(3.2, 0.7, x, y + 0.012, z, 0.5, a); R.add(new THREE.CylinderGeometry(0.12, 0.12, 2.3, 12).rotateZ(Math.PI / 2), c, x, y + 0.12, z, a); });
  R.side([0, 1], back + 14, () => {
    R.wall(2 * side, 80, "#a9b9b6", 0, y, back); R.box(2 * side, 3, 0.6, "#e6e2d8", 0, y, back + 0.3);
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
    R.wall(150, 80, "#9fafac", s * side, y, back + 75, (-s * Math.PI) / 2); R.box(0.6, 3, 150, "#e6e2d8", s * (side - 0.3), y, back + 75);
    if (s > 0) { R.under(34, 64, side - 14, y + 0.012, 0, 0.5); R.box(27, 8, 56, "#cfc7b6", side - 14, y + 3, 0); R.box(26, 4.5, 54, "#7393a3", side - 14, y + 11, 1); R.box(27, 20, 1.6, "#cfc7b6", side - 14, y, -28); }
  });
  R.side([0, -1], -110, () => { R.wall(2 * side, 80, "#94a4a1", 0, y, back + 150, Math.PI); });
  return R;
}

// A science museum after hours: the machine is the exhibit, on a wide low stand.
function museum() {
  const R = new Room({ outside: "#0d1218", line: "#2b3340", strength: 0.42, hemi: ["#e6edf7", "#4a5058", 0.7], sun: "#fff3e2" });
  const W = 48, D = 32, low = -16, back = -88, side = 150;
  const slate = paint(1536, 1024, (g, w, h, r) => {
    plain("#b3aa9b", 0.045)(g, w, h, r);
    for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(255,255,255,${0.015 + r() * 0.03})`; g.lineWidth = 1 + r() * 3; const x = r() * w, q = r() * h; g.beginPath(); g.moveTo(x, q); g.bezierCurveTo(x + 120 * r(), q + 60 * (r() - 0.5), x + 240 * r(), q + 90 * (r() - 0.5), x + 380 * r(), q + 120 * (r() - 0.5)); g.stroke(); }
  });
  R.top = R.flat(W, D, R.mat("#ffffff", { map: slate, roughness: 0.75 }), 0, -0.014, 0);
  const brass = R.mat("#a98445", { metalness: 0.55, roughness: 0.38, envMapIntensity: 0.7 }), stand = R.lit("#414d5a", 0.2);
  for (const [w, d, x, z] of [[W + 2, 1, 0, D / 2 + 0.5], [W + 2, 1, 0, -D / 2 - 0.5], [1, D, W / 2 + 0.5, 0], [1, D, -W / 2 - 0.5, 0]]) R.box(w, 1.1, d, brass, x, -0.6, z);
  R.box(W + 1, 13.4, D + 1, stand, 0, low + 2, 0); R.box(W - 3, 2, D - 3, "#12161c", 0, low, 0);
  // the floor: big polished tiles
  const tiles = paint(1024, 1024, (g, w, h, r) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = shade((i + j) % 2 ? "#4a5059" : "#565d67", 0.94 + r() * 0.12); g.fillRect(i * 256, j * 256, 256, 256); g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2; g.strokeRect(i * 256, j * 256, 256, 256); } speck(g, w, h, r, 9000, 0.05); }, [5, 4]);
  R.flat(2 * side, 240, R.mat("#ffffff", { map: tiles, roughness: 0.35, envMapIntensity: 0.35 }), 0, low, back + 120);
  R.under(W + 24, D + 24, 0, low + 0.05, 0, 0.75);
  R.side([0, 1], back + 26, () => {
    R.wall(2 * side, 150, "#4d5967", 0, low, back); R.box(2 * side, 6, 1.2, "#2b323b", 0, low, back + 0.6);
    const night = sky("#1d3350", "#4d7391");
    for (const x of [-108, -36, 36, 108]) {
      const s = new THREE.Shape(); s.moveTo(-17, 0); s.lineTo(17, 0); s.lineTo(17, 60); s.absarc(0, 60, 17, 0, Math.PI); s.lineTo(-17, 0);
      const g = new THREE.ShapeGeometry(s, 24), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5, p.getY(i) / 78);
      R.add(g, new THREE.MeshBasicMaterial({ map: night }), x, low + 26, back + 0.4);
      for (const q of [-8.5, 0, 8.5]) R.box(0.9, 66, 0.6, "#2b323b", x + q, low + 26, back + 0.6);
      for (const q of [20, 40, 60]) R.box(34, 0.9, 0.6, "#2b323b", x, low + 26 + q, back + 0.6);
    }
    for (const x of [-72, 0, 72]) { R.under(30, 30, x, low + 0.06, back + 10, 0.6); R.box(17, 5, 17, "#4a535e", x, low, back + 10); R.can(6.5, 5.8, 120, "#566070", x, low + 5, back + 10); }
    // two glass cases, each lit from above
    for (const [x, kind] of [[-37, 0], [37, 1]]) {
      const z = back + 24; R.under(40, 26, x, low + 0.06, z, 0.7);
      R.box(28, 17, 14, R.lit("#4b5866", 0.25), x, low, z); R.box(28, 0.5, 14, "#7a828c", x, low + 17, z);
      if (kind) { R.can(3, 1, 5, brass, x, low + 17.5, z); R.add(new THREE.SphereGeometry(5.4, 32, 20), R.mat("#4d7182", { emissive: "#24404c", emissiveIntensity: 0.6 }), x, low + 27.5, z); R.add(new THREE.TorusGeometry(6.4, 0.3, 10, 48).rotateY(0.4), brass, x, low + 27.5, z); }
      else for (const [dx, r0, h] of [[-7, 3.2, 1.2], [0, 4.4, 1.2], [7.4, 2.4, 1.2]]) R.add(new THREE.CylinderGeometry(r0, r0, h, 20).rotateX(Math.PI / 2), brass, x + dx, low + 23.5, z);
      R.box(28, 17, 14, R.mat("#bcd6e4", { transparent: true, opacity: 0.09, roughness: 0.05, depthWrite: false }), x, low + 17.5, z);
      R.box(28.4, 0.9, 14.4, R.mat("#2b323b", { emissive: "#ffe2b0", emissiveIntensity: 0.12 }), x, low + 34.5, z);
    }
  });
  for (const s of [-1, 1]) R.side([-s, 0], -side + 20, () => { R.wall(240, 150, "#495562", s * side, low, back + 120, (-s * Math.PI) / 2); for (const z of [-40, 20, 80]) { R.box(17, 5, 17, "#434c57", s * (side - 10), low, z); R.can(6.5, 5.8, 120, "#4d5765", s * (side - 10), low + 5, z); } });
  R.side([0, -1], -140, () => { R.wall(2 * side, 150, "#465260", 0, low, back + 240, Math.PI); for (const x of [-72, 0, 72]) { R.box(17, 5, 17, R.lit("#56616d", 0.3), x, low, back + 230); R.can(6.5, 5.8, 120, R.lit("#64707d", 0.3), x, low + 5, back + 230); } for (const x of [-36, 36]) { R.box(40, 54, 0.8, R.lit("#a98445", 0.35), x, low + 24, back + 239.5); R.box(37, 51, 1, R.lit("#6d8794", 0.4), x, low + 25.5, back + 239.3); } });
  return R;
}

export const ROOMS = { workshop, playroom, museum };
