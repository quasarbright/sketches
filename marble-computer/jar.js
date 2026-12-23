// The source: a jar of real marbles that lets them out at the bottom, one at a time.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const lathe = (pts, n = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
// a round-cornered profile through these corners: each corner is cut by `c` with a few steps
function soft(pts, c = 0.02) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, d] = [pts[i - 1], pts[i], pts[i + 1]], to = (q) => { const l = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1, k = Math.min(c, l / 2) / l; return [b[0] + (q[0] - b[0]) * k, b[1] + (q[1] - b[1]) * k]; }, p = to(a), q = to(d);
    for (let j = 0; j <= 4; j++) { const t = j / 4, s = 1 - t; out.push([0, 1].map((k) => s * s * p[k] + 2 * s * t * b[k] + t * t * q[k])); }
  }
  out.push(pts.at(-1));
  return out;
}
const turned = (pts, c) => lathe(soft(pts, c));
// ---------- what it's made of ----------
let mats = null;
function materials() {
  if (mats) return mats;
  // walnut, turned: long soft grain
  const c = document.createElement("canvas"); c.width = 256; c.height = 256;
  const g = c.getContext("2d"); let seed = 5; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = "#8a4f2a"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) { const y = r() * 256; g.strokeStyle = r() < 0.6 ? `rgba(48,22,8,${0.08 + r() * 0.2})` : `rgba(230,160,100,${0.05 + r() * 0.12})`; g.lineWidth = 0.6 + r() * 2.4; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + 9 * (r() - 0.5), 170, y + 9 * (r() - 0.5), 256, y); g.stroke(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
  const glass = new THREE.MeshPhysicalMaterial({ color: "#eaf7f6", roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 1.5, transparent: true, depthWrite: false });
  // clear in the middle, and more like a mirror toward the edges
  glass.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", "float rim = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.6); vec3 shine = totalSpecular; diffuseColor.a = opacity * clamp(.05 + .62 * rim + max(shine.r, max(shine.g, shine.b)) * .8, 0., 1.);\n#include <opaque_fragment>"); };
  return (mats = {
    wood: new THREE.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.7 }),
    brass: new THREE.MeshStandardMaterial({ color: "#d8a545", roughness: 0.24, metalness: 0.92, envMapIntensity: 1.25 }),
    // red while it's blocked, with the grain and the shine still there
    woodRed: new THREE.MeshPhysicalMaterial({ map, color: "#ff6a5c", emissive: "#e0140c", emissiveIntensity: 0.42, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.7 }),
    brassRed: new THREE.MeshStandardMaterial({ color: "#ff5040", emissive: "#d0100a", emissiveIntensity: 0.3, roughness: 0.24, metalness: 0.85, envMapIntensity: 1.5 }),
    lit: new THREE.MeshStandardMaterial({ color: "#fff0b0", emissive: "#ffc94a", emissiveIntensity: 0.95, roughness: 0.2 }),
    unlit: new THREE.MeshPhysicalMaterial({ color: "#7b8088", roughness: 0.12, clearcoat: 1, envMapIntensity: 0.8 }),
    hole: new THREE.MeshBasicMaterial({ color: "#0b0806", shadowSide: THREE.DoubleSide }), glass,
  });
}

// ---------- the pile ----------
// Marbles dropped into the jar one after another until they lie still. `wide(y)` is how far from the middle
// the glass is. It always comes out the same.
function pile(n, r, floor, top, wide) {
  const P = []; let seed = 3; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, k = 0.6 * wide(floor + r) * Math.sqrt(rnd());
    P.push([k * Math.cos(a), floor + r + i * r * 0.55, k * Math.sin(a)]);
  }
  for (let step = 0; step < 900; step++) {
    if (step < 760) for (const p of P) p[1] -= 0.004;
    for (let again = 0; again < 3; again++) {
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
        const a = P[i], b = P[j], d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], l = Math.hypot(...d) || 1e-6;
        if (l < 2 * r) { const k = (2 * r - l) / l / 2; for (let q = 0; q < 3; q++) { a[q] += d[q] * k; b[q] -= d[q] * k; } }
      }
      for (const p of P) {
        p[1] = Math.max(floor + r, p[1]);
        const most = Math.max(0, wide(p[1]) - r), l = Math.hypot(p[0], p[2]);
        if (l > most) { p[0] *= most / l; p[2] *= most / l; }
      }
    }
  }
  return P.filter((p) => p[1] + r < top);
}
const spin = (i) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(i * 1.7, i * 2.3, i * 0.9));

// where the marbles come out: a brass ring on four posts, open between them, under a dark hole
const spout = (top) => [lathe(soft([[0.25, 0.03], [0.31, 0.03], [0.31, 0.075], [0.25, 0.075], [0.25, 0.03]], 0.012)), lathe([[0.235, top - 0.03], [0.275, top - 0.03], [0.275, top], [0.235, top]]),
  ...[0, 1, 2, 3].map((i) => { const a = ((i + 0.5) * Math.PI) / 2; return new THREE.CylinderGeometry(0.018, 0.018, top - 0.06, 12).translate(0.28 * Math.cos(a), (top + 0.06) / 2, 0.28 * Math.sin(a)); })];

// ---------- the shape ----------
// A bell of glass: straight sides that round over at the top, with a brass knob, on a turned walnut foot.
// y runs from 0 to 1 in its cell. With `legs` it stands on the floor, with room under it for a marble to come out.
function bell(legs) {
  const b = legs ? 0.52 : 0.34, R = 0.32, top = 0.915, bend = legs ? 0.17 : 0.24;
  const at = (y) => (y > top - bend ? R * Math.sqrt(Math.max(0, 1 - ((y - top + bend) / bend) ** 2)) : R), prof = [[R, b]];
  for (let i = 0; i <= 26; i++) { const a = (i / 26) * (Math.PI / 2); prof.push([R * Math.cos(a), top - bend + bend * Math.sin(a)]); }
  const base = legs ? [[0, 0.44], [0.4, 0.44], [0.44, 0.47], [0.44, 0.5], [0.4, 0.53], [0, 0.53]] : [[0.25, 0.23], [0.33, 0.23], [0.44, 0.27], [0.44, 0.32], [0.405, 0.345], [0, 0.345]];
  return {
    wood: [turned(base)],
    brass: [lathe([[0.3, b + 0.004], [0.342, b + 0.004], [0.348, b + 0.018], [0.338, b + 0.034], [0.3, b + 0.034]]), turned([[0, 0.908], [0.075, 0.908], [0.06, 0.925], [0.022, 0.93], [0.022, 0.94], [0, 0.94]], 0.006), new THREE.SphereGeometry(0.032, 20, 14).translate(0, 0.955, 0)],
    glass: [lathe(prof)], pile: [legs ? 14 : 28, legs ? 0.105 : 0.118, b + 0.012, top, (y) => at(y) - 0.015],
  };
}
// where the middle of the bulb you click is, from the middle of the cell's floor
export const bulbAt = (legs) => [0, legs ? 0.74 : 0.555, 0.385];
const BACK = -0.065;   // the bell stands a little back, to leave room for it
const flat = (list) => mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!["position", "normal", "uv"].includes(k)) q.deleteAttribute(k); return q; }));
const cache = new Map();
function make(legs) {
  if (cache.has(legs)) return cache.get(legs);
  const s = bell(legs), out = { glass: flat(s.glass), marbles: [] };
  if (legs) for (const x of [-1, 1]) for (const z of [-1, 1]) s.wood.push(turned([[0, 0], [0.035, 0], [0.045, 0.03], [0.03, 0.1], [0.05, 0.3], [0.055, 0.46], [0, 0.46]], 0.015).translate(x * 0.34, 0, z * 0.34));
  for (const g of [...s.glass, ...s.brass]) g.translate(0, 0, BACK);
  if (!legs) s.brass.push(...spout(0.24));
  // the light bulb you click: a screw socket on the front of the foot, and the glass
  const [lx, ly, lz] = bulbAt(legs);
  s.brass.push(turned([[0, -0.215], [0.07, -0.215], [0.07, -0.195], [0.058, -0.185], [0.064, -0.17], [0.056, -0.158], [0.062, -0.143], [0.054, -0.13], [0, -0.13]], 0.006).translate(lx, ly, lz));
  const pear = [[0, -0.14], [0.048, -0.14], [0.055, -0.115], [0.09, -0.075]]; for (let i = 0; i <= 14; i++) { const a = -0.42 + (i / 14) * (Math.PI / 2 + 0.42); pear.push([0.13 * Math.cos(a), 0.13 * Math.sin(a)]); }
  s.bulb = [lathe(pear, 28).translate(lx, ly, lz)];
  s.shut = [new THREE.CylinderGeometry(0.232, 0.232, 0.018, 32).translate(0, legs ? 0.425 : 0.2, 0)];
  s.hole = [new THREE.CircleGeometry(0.24, 40).rotateX(Math.PI / 2).translate(0, legs ? 0.437 : 0.212, 0)];
  for (const m of ["wood", "brass", "hole", "bulb", "shut"]) if (s[m]) out[m] = flat(s[m]);
  const r = s.pile[1], by = new Map();
  pile(...s.pile).forEach((p, i) => { const l = [0, 1, 3, 6, 7, 8][(i * 5 + 2) % 6], g = new THREE.SphereGeometry(r, 20, 14).applyMatrix4(spin(i)).translate(p[0], p[1], p[2] + BACK); by.has(l) ? by.get(l).push(g) : by.set(l, [g]); });
  for (const [l, list] of by) out.marbles.push([l + 1, flat(list)]);
  out.all = flat([out.wood, out.brass, out.bulb, ...out.marbles.map(([, g]) => g)]);
  cache.set(legs, out);
  return out;
}

// the same material for a part that's picked, being placed, in the way, or on another level
const looks = new Map();
function looked(m, look) {
  const k = look + m.uuid;
  if (!look) return m;
  if (!looks.has(k)) {
    const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile;
    if (look === "faint") Object.assign(c, { transparent: true, opacity: 0.13, depthWrite: false });
    else if (look === "ghost") Object.assign(c, { transparent: true, opacity: 0.62 });
    else if (c.emissive) { c.emissive.set(look === "bad" ? "#ff2c3c" : "#ffb347"); c.emissiveMap = null; c.emissiveIntensity = look === "bad" ? 0.75 : 0.3; }
    looks.set(k, c);
  }
  return looks.get(k);
}
// Adds it to `group`. `glassOf(id)` is a marble's material. Gives back `full(on)`, which turns it red.
// `on` lights the bulb, and off shuts the way out.
export function addJar(group, { legs = false, glassOf, look, on = true }) {
  const g = make(legs), M = materials(), here = look !== "faint";
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, looked(mat, look)); group.add(m); return m; };
  const hard = ["wood", "brass"].map((k) => { const m = add(g[k], M[k]); m.castShadow = here; m.receiveShadow = true; return [m, m.material, M[k + "Red"]]; });
  add(g.hole, M.hole).castShadow = here;
  add(g.bulb, on ? M.lit : M.unlit).castShadow = here;
  if (!on) add(g.shut, M.brass);
  for (const [id, geo] of g.marbles) add(geo, glassOf(id)).receiveShadow = true;
  if (look !== "faint" && look !== "bad") { const m = new THREE.Mesh(g.glass, M.glass); m.renderOrder = 1; group.add(m); }
  if (here) { const m = new THREE.Mesh(g.all, M.hole); m.layers.set(1); group.add(m); }   // what hides a glow behind it, in one piece
  return (on) => { for (const [m, was, red] of hard) m.material = on ? red : was; };
}
// a marble on its way out starts as one of the pile, this big and this far up, and comes down inside
export const INSIDE = 0.54, UP = 0.24;
