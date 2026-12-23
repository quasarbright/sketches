// A railway across a shallow, still sea on a summer morning: two tracks on a low stone causeway, an
// island platform, a railcar waiting, houses on stilts, a lighthouse, and the terminus far ahead.
// The water is a mirror: below the horizon the sky is itself upside down, everything standing in the
// water is drawn a second time upside down, and the see-through water lies on top (wClear).
import { NOISE, kit } from "./kit.mjs";

const RAIL_H = 0.17;          // how far the rails stand above the ties you walk on
const Z0 = 260, Z1 = -186;    // where the causeway starts, behind you, and ends, inside the terminus
const GAUGE = 1.435, SIDE = 4.4; // the second track is this far to the right
const HALL = -150;            // the front of the terminus

export const fogColor = 0xd9eef2;
export const hemi = [0xdcefff, 0x9fc4b8, 1.75];
export const sun = [0xfff0d6, 2.7];
export const sunDir = [0.62, 0.78, 0.42];
export const rayColor = 0x1b2447;
export const rounds = [];
export const start = [0, 0.41, 16];
export const water = true;
const PLAT = { x0: -5.6, x1: -2.0, z0: 11, z1: -27, top: 1.12 }; // the platform
// the causeway is a low ledge you step onto; around it the water is ankle deep
export function floorAt(x, z) {
  if (z > Z0 || z < Z1) return 0;
  const u = Math.abs(x > SIDE / 2 ? x - SIDE : x);
  return u < 1.3 ? 0.41 : u < 1.7 ? 0.25 : 0;
}

const s2l = (v) => { v /= 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(4); };
const hex = (h) => `vec3(${s2l(h >> 16)}, ${s2l((h >> 8) & 255)}, ${s2l(h & 255)})`;
const COL = { bed: 0xd8cbb2, tie: 0x6d4f3c, rail: 0xc3c8cf, wood: 0xa9805a, dark: 0x5b4334, white: 0xf6f1e6, coral: 0xe2654a, teal: 0x2f7f86 };
const TIE_GAP = 0.65, TIE0 = Z0 - 0.3;

export const glsl = NOISE + /* glsl */`
const vec3 wLit = vec3(1.25, 1.2, 1.1);
float wHeads(float x, float r) { // a row of round heads of different sizes
  float i = floor(x), f = 2.0 * (x - i) - 1.0, h = wh(vec2(i, 7.0)); return r * (0.35 + 0.65 * h) * sqrt(max(0.0, 1.0 - f * f)); }
vec3 wUp(vec3 d) { // the sky above the horizon
  float e = max(d.y, 0.0);
  vec3 c = mix(${hex(0xf7efdc)}, ${hex(0xa9dcea)}, smoothstep(0.0, 0.16, e));
  c = mix(c, ${hex(0x4fa9dc)}, smoothstep(0.1, 0.5, e));
  c = mix(c, ${hex(0x1f6fbe)}, smoothstep(0.42, 1.0, e));
  float a = atan(d.x, -d.z), seam = 1.0 - smoothstep(2.7, 3.1, abs(a)); // (no clouds where the angle wraps around, behind you)
  // high wisps
  vec2 w = d.xz / (e + 0.12);
  c = mix(c, vec3(1.0), 0.55 * smoothstep(0.54, 0.78, wfbm(w * vec2(0.7, 1.7) + 8.0)) * smoothstep(0.16, 0.34, e) * (1.0 - smoothstep(0.7, 0.95, e)));
  // big heaped clouds standing on the horizon: banks of round heads, one in front of the other,
  // each white along its top and bluer below, a far range and a nearer, lower one
  for (int i = 0; i < 6; i++) {
    float k = i < 3 ? 0.0 : 1.0, j = float(i) - 3.0 * k;
    float top = seam * mix(0.36, 0.17, k) * smoothstep(0.3, 0.82, wn(vec2(a * mix(1.9, 3.1, k) + 3.7 + k * 11.0, 2.0 + k)));
    top *= 1.0 - 0.27 * j - 0.1 * wn(vec2(a * 5.0 + j * 7.0, 4.0));
    float line = top + min(1.0, top * 9.0) * (wHeads(a * 7.0 + j * 3.3 + k, 0.062) + wHeads(a * 17.0 + j * 5.7, 0.026) + wHeads(a * 41.0 + j * 2.1, 0.009)) + (0.03 + 0.02 * k) * seam;
    float under = clamp((line - e) / (0.07 + 0.35 * top), 0.0, 1.0);
    vec3 cl = mix(vec3(1.0), ${hex(0xb7d2e6)}, smoothstep(0.05, 1.0, under) * (0.75 + 0.35 * wfbm(vec2(a * 14.0, e * 20.0))));
    cl = mix(${hex(0xf6eee0)}, cl, smoothstep(0.0, 0.11, e)); // they pale into the haze at the bottom
    c = mix(c, cl, smoothstep(0.0, 0.007, line - e) * mix(0.86, 0.96, k));
  }
  // far islands
  vec2 o = normalize(d.xz + vec2(1e-6));
  float h = 0.045 * smoothstep(0.52, 0.8, wfbm(o * 3.3 + 4.0)) + 0.012 * smoothstep(0.5, 0.6, wfbm(o * 3.3 + 4.0)) * wfbm(o * 40.0);
  float fw = max(fwidth(e), 1e-4);
  return mix(c, mix(${hex(0xb9d8d6)}, ${hex(0x86b7bd)}, smoothstep(0.0, 0.03, e)), step(1e-4, h) * (1.0 - smoothstep(h - fw, h + fw, e)));
}
// below the horizon: the sky upside down, a little deeper, as still water shows it
vec3 wHaze(vec3 d) {
#ifdef PI // painting something solid or the water's own tint (three.js defines PI there): one color does
  return ${hex(0xe9efe4)};
#endif
  if (d.y > 0.0) return ${hex(0xe9efe4)};
#ifdef SKY_PAINTED
  return wPainted(d);
#endif
  return wUp(vec3(d.x, -d.y, d.z)) * mix(vec3(1.0), vec3(0.72, 0.9, 0.94), smoothstep(0.0, 0.25, -d.y));
}
float wHazeAmt(vec3 p, vec3 eye) { float r = length(p.xz - eye.xz); return max(0.9 * (1.0 - exp(-r / 1500.0)), smoothstep(1800.0, 3600.0, r)); }
vec3 wGlow(vec3 p, vec3 n) { return vec3(0.0); }
vec3 wSky(vec3 d) { float e = d.y; if (e < 0.0) return wHaze(d); return wUp(d); }
// how much of the mirror shows through the water's own color: most of it far off, less at your feet
float wMirror(float down) { return mix(0.9, 0.34, smoothstep(0.03, 0.75, down)); }
float wClear(vec2 p) { vec3 v = vec3(p.x, 0.0, p.y) - cameraPosition; return wMirror(abs(v.y) / max(length(v), 1e-3)); }
vec3 wGround(vec2 p) { // pale sand under clear green water, with a net of light on it
  float far = clamp(1.0 - length(fwidth(p)) * 1.6, 0.0, 1.0);
  float bar = smoothstep(0.42, 0.66, wfbm(p * 0.035 + 2.0));
  vec3 c = mix(${hex(0x52bdb4)}, ${hex(0xc4e6c8)}, bar);
  vec2 q = p * 0.9 + 0.7 * vec2(wn(p * 0.7), wn(p * 0.7 + 9.0));
  float net = 1.0 - abs(2.0 * wn(q * 1.3) - 1.0); net = max(net, 1.0 - abs(2.0 * wn(q * 1.9 + 5.0) - 1.0));
  c *= 1.0 + far * (0.3 * smoothstep(0.86, 0.99, net) - 0.06);
  return c;
}
bool wAlong(float z) { return z < ${Z0.toFixed(1)} && z > ${Z1.toFixed(1)}; }
float wOff(float x) { return x > ${(SIDE / 2).toFixed(1)} ? x - ${SIDE.toFixed(1)} : x; } // from the middle of the nearer track
bool wTie(vec2 p) { return abs(wOff(p.x)) < 1.3 && mod(${TIE0.toFixed(2)} - p.y + 0.12, ${TIE_GAP}) < 0.24; }
// seen from inside the earth: the causeway is solid too (the same heights you walk on)
float wFloorY(vec3 p) { float u = abs(wOff(p.x)); return !wAlong(p.z) ? 0.0 : u < 1.3 ? 0.41 : u < 1.7 ? 0.25 : 0.0; }
vec3 wCut(vec3 s) { // looking level: the causeway's own cross-section, and the deep
  return wFloorY(s) > 0.0 && s.y > 0.0 ? (s.y > 0.25 ? ${hex(COL.tie)} : ${hex(COL.bed)}) : ${hex(0x3f9fa4)};
}
vec3 wPlan(vec2 p) { // one flat plan of the water and the tracks
  float u = abs(wOff(p.x));
  if (u < 1.7 && wAlong(p.y)) {
    if (abs(u - ${(GAUGE / 2).toFixed(4)}) < 0.04) return ${hex(COL.rail)};
    return wTie(p) ? ${hex(COL.tie)} : ${hex(COL.bed)};
  }
  return mix(wGround(p) * wLit, wHaze(vec3(wRay.x, -abs(wRay.y), wRay.z)), wMirror(abs(wRay.y)));
}
// behind everything for the angle lenses: the tie tops, then the bed, then the mirrored sky
vec3 wBackdrop(vec3 eye, vec3 d, out vec2 q) {
  q = eye.xz - d.xz * ((eye.y - 0.41) / d.y);
  if (wAlong(q.y) && wTie(q)) return ${hex(COL.tie)};
  q = eye.xz - d.xz * ((eye.y - 0.25) / d.y);
  if (wAlong(q.y) && abs(wOff(q.x)) < 1.7) return ${hex(COL.bed)};
  q = eye.xz - d.xz * (eye.y / d.y);
  return wHaze(normalize(d));
}
`;

const PLANK = /* glsl */`
  float a = abs(n.y) > 0.7 ? p.x : p.y, b = abs(n.y) > 0.7 ? p.z : (abs(n.x) > abs(n.z) ? p.z : p.x);
  float row = floor(b / 0.22); c *= 0.86 + 0.26 * wh(vec2(row, 3.0)); c *= 1.0 - 0.3 * wjoint(b, 0.22, 0.02); c *= 0.9 + 0.2 * wfbm(vec2(a * 0.8, b * 5.0));`;
const BOARD = /* glsl */`
  if (abs(n.y) < 0.7) { c *= 1.0 - 0.14 * wjoint(p.y, 0.24, 0.025); } c *= 0.94 + 0.12 * wfbm(vec2(p.x + p.z, p.y) * 0.8);`;
const TILES = /* glsl */`
  float a = abs(n.x) > abs(n.z) ? p.z : p.x; c *= 0.84 + 0.26 * abs(sin(a * 8.0)) * clamp(1.0 - fwidth(a) * 4.0, 0.0, 1.0); c *= 0.93 + 0.14 * wfbm(vec2(a, p.y) * 0.9);`;
const STONE = /* glsl */`c *= 0.86 + 0.28 * wfbm(vec2(p.x + p.z, p.y * 1.7 + p.x) * 1.3); c *= 1.0 - 0.12 * wjoint(p.x + p.z, 1.6, 0.03);`;

export function build(ctx) {
  const { THREE, scene, lensify, colliders, mulberry, COURSE, TOWER, renderer } = ctx;
  const K = kit(ctx), { box, cyl, ball, lathe, extrude } = K;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const solid = (x0, x1, y0, y1, z0, z1) => colliders.push({ min: V(x0, y0, z0), max: V(x1, y1, z1) });

  // What stands in the water is drawn again upside down below it. Those copies light themselves (as
  // if they were the right way up) and cast no shadows.
  const sunV = V(...sunDir).normalize(), lin = (h, k) => { const c = new THREE.Color(h); return `vec3(${[c.r, c.g, c.b].map((v) => (v * k / Math.PI).toFixed(4)).join(", ")})`; };
  const upside = new THREE.Group(); upside.scale.y = -1; scene.add(upside);
  function flipped(surf, opts = {}, lit = true) {
    const m = lensify(new THREE.MeshBasicMaterial({ vertexColors: lit, ...opts }), (sh) => {
      // what stood below the surface would stick out above it here: press it flat against it
      sh.vertexShader = sh.vertexShader.replace("mvPosition = modelViewMatrix * mvPosition;", "vHazeW.y = min(vHazeW.y, -0.002); mvPosition = viewMatrix * vec4(vHazeW, 1.0);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        ${lit ? `{ vec3 wN = normalize(cross(dFdx(vHazeW), dFdy(vHazeW)));
          vec3 p = vec3(vHazeW.x, -vHazeW.y, vHazeW.z), n = vec3(wN.x, -wN.y, wN.z), c = diffuseColor.rgb; ${surf}
          diffuseColor.rgb = c * mix(0.72, 1.0, smoothstep(0.0, 0.7, p.y)) * (mix(${lin(hemi[1], hemi[2])}, ${lin(hemi[0], hemi[2])}, 0.5 + 0.5 * n.y)
            + ${lin(sun[0], sun[1])} * max(0.0, dot(n, vec3(${sunV.toArray().map((v) => v.toFixed(4)).join(", ")})))); }` : ""}`);
    });
    m.customProgramCacheKey = () => `flip:${lit}:` + surf + JSON.stringify(opts);
    return m;
  }
  const mats = new Map();
  function add(parts, surf, at, { mirror = true, opts } = {}) {
    const key = surf + JSON.stringify(opts ?? "");
    if (!mats.has(key)) mats.set(key, [K.material(surf, opts), flipped(surf, opts)]);
    const [mat, flip] = mats.get(key), out = K.add(parts, mat, at);
    if (mirror) reflect(out.made, flip);
    return out;
  }
  function reflect(list, flip) {
    for (const m of list) {
      let t;
      if (m.isInstancedMesh) { t = new THREE.InstancedMesh(m.geometry, flip, m.count); t.instanceMatrix = m.instanceMatrix; t.instanceColor = m.instanceColor; }
      else t = new THREE.Mesh(m.geometry, flip);
      if (m.userData.ball) { t.userData.ball = m.userData.ball.clone(); t.userData.ball.center.y *= -1; }
      upside.add(t);
    }
  }
  const glow = (parts, color, at) => { const out = K.add(parts, K.light(color), at); out.castShadow = false; reflect(out.made, flipped("", { color }, false)); return out; };

  /* the tracks: ballast, ties and two rails. The piece near you is drawn a second time, cut ten
   * times finer, and moves with you; the long track leaves a gap for it. Very wide lenses bend the
   * rails and ties right under you sharply, and 0.5 m pieces showed there as kinks. */
  const NEAR = 30.5 * TIE_GAP; // half its length: its ends fall between ties
  const nearZ = { value: 1e9 };
  const outsideNear = (sh) => {
    sh.uniforms.nearTrackZ = nearZ;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float nearTrackZ;")
      .replace("void main() {", `void main() {\nif (abs(vHazeW.x) < 2.0 && abs(vHazeW.z - nearTrackZ) < ${NEAR.toFixed(4)}) discard;`);
  };
  function track(x, len, z0, step, fine, tie0, count) {
    const group = new THREE.Group(), n = Math.round(len / step);
    const mat = (color) => lensify(new THREE.MeshLambertMaterial({ color }), fine ? undefined : outsideNear);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, len, fine ? 34 : 8, 1, n), mat(COL.bed));
    bed.position.set(x, 0.125, z0 - len / 2); group.add(bed);
    const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.16, 0.24, fine ? 26 : 6, fine ? 2 : 1, fine ? 3 : 1), mat(COL.tie), count), M = new THREE.Matrix4();
    for (let i = 0; i < count; i++) ties.setMatrixAt(i, M.makeTranslation(x, 0.33, tie0 - i * TIE_GAP));
    group.add(ties);
    // rail: a little I-beam profile (head, web, foot), extruded along z
    const prof = new THREE.Shape();
    [[-0.075, 0], [0.075, 0], [0.075, 0.015], [0.015, 0.03], [0.012, 0.12], [0.035, 0.13],
     [0.035, RAIL_H], [-0.035, RAIL_H], [-0.035, 0.13], [-0.012, 0.12], [-0.015, 0.03], [-0.075, 0.015]]
      .forEach(([px, y], i) => (i ? prof.lineTo(px, y) : prof.moveTo(px, y)));
    const railGeo = new THREE.ExtrudeGeometry(prof, { depth: len, steps: n, bevelEnabled: false }), railMat = mat(COL.rail);
    for (const sx of [-1, 1]) { const r = new THREE.Mesh(railGeo, railMat); r.position.set(x + sx * GAUGE / 2, 0.41, z0 - len); group.add(r); }
    for (const o of group.children) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; }
    bed.castShadow = false;
    scene.add(group);
    return group;
  }
  const LEN = Z0 - Z1, TIES = Math.floor(LEN / TIE_GAP);
  for (const x of [0, SIDE]) track(x, LEN, Z0, 0.5, false, TIE0, TIES);
  // (5 cm longer at each end, so its end caps sit inside the long track's rails and bed)
  const nearTrack = track(0, 2 * NEAR + 0.1, NEAR + 0.05, 0.05, true, 30 * TIE_GAP, 61);
  // the causeway's sides in the water: its bed reaches 25 cm down there
  for (const x of [-1.7, 1.7, SIDE - 1.7, SIDE + 1.7]) {
    const g = new THREE.PlaneGeometry(LEN, 0.25, LEN * 2, 1).rotateY(x === 1.7 || x > SIDE ? Math.PI / 2 : -Math.PI / 2);
    const m = new THREE.Mesh(g, flipped("", { color: 0xb9ae98, side: THREE.DoubleSide }, false)); m.position.set(x, 0.125, (Z0 + Z1) / 2); upside.add(m);
  }

  /* the platform on the left, with a little shelter */
  {
    const { x0, x1, z0, z1, top } = PLAT, w = x1 - x0, cx = (x0 + x1) / 2, len = z0 - z1, cz = (z0 + z1) / 2;
    add([box(w, top - 0.16, len, 0xe4d9c4, cx, 0, cz), box(w + 0.12, 0.16, len + 0.12, COL.white, cx, top - 0.16, cz)], STONE);
    add([box(w - 0.9, 0.012, len - 0.3, COL.wood, cx - 0.35, top, cz)], PLANK, undefined, { mirror: false });
    add([box(0.14, 0.014, len - 0.3, 0xf2c14e, x1 - 0.5, top, cz)], "", undefined, { mirror: false });
    solid(x0, x1, 0, top, z1, z0);
    const zs = [3, -1, -5, -9], px = -4.7, P = [];
    for (const z of zs) {
      P.push(cyl(0.07, 0.09, 2.7, COL.teal, px, top, z, 14, 0.3), box(2.9, 0.1, 0.1, COL.teal, -4.0, top + 2.62, z, 0.3), box(0.1, 0.22, 0.16, COL.teal, px, top, z));
      for (const s of [-1, 1]) P.push(box(0.05, 0.62, 0.05, COL.teal, 0, 0, 0, 0.2).rotateZ(-s * 0.85).translate(px + s * 0.06, top + 2.2, z));
      solid(px - 0.1, px + 0.1, top, top + 2.7, z - 0.1, z + 0.1);
    }
    P.push(box(0.1, 0.1, 13, COL.teal, px, top + 2.62, -3));
    add(P, "");
    add([box(3.3, 0.08, 14, COL.coral).rotateZ(0.09).translate(-4.05, top + 2.86, -3)], TILES);
    add([box(3.36, 0.16, 0.06, COL.white).rotateZ(0.09).translate(-4.05, top + 2.8, 4.02), box(3.36, 0.16, 0.06, COL.white).rotateZ(0.09).translate(-4.05, top + 2.8, -10.02), box(0.06, 0.16, 14.1, COL.white, -2.4, top + 2.94, -3)], "");
    const B = []; // benches, planters and a clock
    for (const z of [1, -3, -7]) {
      for (let i = 0; i < 3; i++) B.push(box(0.13, 0.05, 1.9, COL.wood, -5.05 + i * 0.16, top + 0.44, z, 0.25));
      for (let i = 0; i < 2; i++) B.push(box(0.05, 0.13, 1.9, COL.wood, -5.16, top + 0.62 + i * 0.18, z, 0.25));
      for (const s of [-0.75, 0.75]) B.push(box(0.5, 0.44, 0.07, COL.teal, -4.9, top, z + s, 0.2), box(0.06, 0.5, 0.07, COL.teal, -5.2, top + 0.4, z + s, 0.2));
      solid(-5.25, -4.6, top, top + 0.5, z - 0.95, z + 0.95);
    }
    const rnd = mulberry(4), leaf = [];
    for (const z of [6.5, 8.6, -12.5, -16.5, -20.5, -24.5]) {
      B.push(box(0.6, 0.45, 1.3, COL.white, -5.0, top, z, 0.3)); solid(-5.3, -4.7, top, top + 0.7, z - 0.65, z + 0.65);
      for (let i = 0; i < 16; i++) leaf.push(ball(0.1 + rnd() * 0.09, [0x4f9a5a, 0x3d8450, 0x67ad5c][i % 3], -5.0 + (rnd() - 0.5) * 0.5, top + 0.5 + rnd() * 0.16, z + (rnd() - 0.5) * 1.2, 10));
      for (let i = 0; i < 12; i++) leaf.push(ball(0.05 + rnd() * 0.03, [0xf26d5b, 0xffd166, 0xffffff, 0xf59ab5][i % 4], -5.0 + (rnd() - 0.5) * 0.56, top + 0.62 + rnd() * 0.16, z + (rnd() - 0.5) * 1.2, 8));
    }
    add(B, ""); add(leaf, "");
    // lamps along the back edge
    const L = [9.8, -14.5, -18.5, -22.5].map((z) => ({ x: -5.35, y: top, z }));
    add([cyl(0.045, 0.07, 2.7, COL.teal, 0, 0, 0, 12, 0.3), cyl(0.1, 0.12, 0.2, COL.teal, 0, 0, 0, 14), cyl(0.05, 0.22, 0.14, COL.teal, 0, 2.98, 0, 20)], "", L);
    glow([ball(0.16, 0xffffff, 0, 2.85, 0, 20)], 0xfff3d0, L);
    // steps down to the water at the near end
    for (const [i, h] of [[0, 0.74], [1, 0.37]]) { add([box(2.0, h, 0.5, COL.white, cx, 0, z0 + 0.25 + i * 0.5)], STONE); solid(cx - 1, cx + 1, 0, h, z0 + i * 0.5, z0 + 0.5 + i * 0.5); }
  }

  /* a two-car railcar waiting on the other track */
  {
    const y = 0.41 + RAIL_H, half = 1.34, prof = (x0, y0, x1, y1, r) => {
      const s = new THREE.Shape(); s.moveTo(-x0, y0); s.lineTo(x0, y0); s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r * 1.3, y1);
      s.lineTo(-x1 + r * 1.3, y1); s.quadraticCurveTo(-x1, y1, -x1, y1 - r); s.closePath(); return s;
    };
    const cars = [{ x: SIDE, z: -33 }, { x: SIDE, z: -50.2 }], L = 16.4;
    const at0 = (g) => g.translate(0, y, -L / 2), body = [], trim = [], glass = [], under = [];
    body.push(at0(extrude(prof(half, 0.62, half, 1.62, 0.01), L, COL.coral, 0.5)), at0(extrude(prof(half, 1.62, half, 3.1, 0.34), L, COL.white, 0.5)));
    trim.push(at0(extrude(prof(half + 0.012, 1.58, half + 0.012, 1.68, 0.01), L + 0.02, 0xf2c14e, 0.5)), at0(extrude(prof(half * 0.9, 3.08, half * 0.8, 3.24, 0.1), L - 0.4, 0xa9b6ba, 0.5)).translate(0, 0, 0.2),
      box(1.5, 0.24, 2.2, 0x98a6ab, 0, y + 3.22, -4), box(1.5, 0.24, 2.2, 0x98a6ab, 0, y + 3.22, 4));
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) glass.push(box(0.03, 0.82, 1.3, 0x3d6b80, s * (half + 0.005), y + 1.86, -5.1 + i * 1.7, 0.25));
      for (const dz of [-7.1, 7.1]) { trim.push(box(0.05, 2.05, 1.05, 0xf8dfae, s * (half + 0.005), y + 0.68, dz, 0.25)); glass.push(box(0.03, 0.86, 0.66, 0x3d6b80, s * (half + 0.04), y + 1.72, dz, 0.25)); }
      // the ends: three windows, two lamps
      for (const dx of [-0.82, 0, 0.82]) glass.push(box(0.68, 0.84, 0.03, 0x3d6b80, dx, y + 1.86, s * (L / 2 + 0.01), 0.2));
      under.push(box(0.5, 0.2, 0.3, 0x30343a, 0, y + 0.42, s * (L / 2 + 0.12), 0.2));
      for (const dz of [-5.7, 5.7]) { under.push(box(0.12, 0.3, 2.6, 0x3a3f45, s * 0.92, y + 0.34, dz)); for (const w of [-0.9, 0.9]) under.push(cyl(0.42, 0.42, 0.1, 0x4a4f55, 0, -0.05, 0, 28).rotateZ(Math.PI / 2).translate(s * GAUGE / 2, y + 0.42, dz + w)); }
    }
    under.push(box(2.1, 0.34, 5, 0x3a3f45, 0, y + 0.3, 0));
    add(body, "", cars); add(trim, "", cars); add(glass, "c *= 0.8 + 0.7 * smoothstep(0.35, 0.65, wn(vec2(p.z * 0.6 + p.y * 1.4 + p.x, 1.0)));", cars); add(under, "", cars);
    glow([-1, 1].flatMap((s) => [-0.95, 0.95].map((dx) => cyl(0.12, 0.12, 0.06, 0xffffff, 0, -0.03, 0, 20).rotateX(Math.PI / 2).translate(dx, y + 1.22, s * (L / 2 + 0.02)))), 0xfff2c4, cars);
    for (const c of cars) solid(SIDE - half, SIDE + half, 0, y + 3.2, c.z - L / 2, c.z + L / 2);
  }

  /* telegraph poles in the water on the left, with sagging wires */
  {
    const gap = 26, x = -8.4, n = 17, zAt = (i) => 190 - i * gap, at = Array.from({ length: n }, (_, i) => ({ x, z: zAt(i) })), pts = [];
    add([cyl(0.11, 0.17, 8.6, COL.dark, 0, 0, 0, 12), box(2.3, 0.13, 0.13, COL.dark, 0, 7.9, 0), box(1.6, 0.13, 0.13, COL.dark, 0, 7.2, 0),
      ...[-1.05, -0.4, 0.4, 1.05].map((dx) => cyl(0.05, 0.06, 0.16, COL.white, dx, 8.03, 0, 10))], "", at);
    for (const dx of [-1.05, -0.4, 0.4, 1.05]) for (let i = 0; i < n - 1; i++) for (let k = 0; k < 20; k++) for (const kk of [k, k + 1]) {
      const t = kk / 20; pts.push(x + dx, 8.2 - 3.4 * t * (1 - t), zAt(i) - t * gap);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const line = () => lensify(new THREE.LineBasicMaterial({ color: 0x33414c }));
    scene.add(new THREE.LineSegments(g, line())); upside.add(new THREE.LineSegments(g, line()));
  }

  /* the terminus: a white hall with a barrel roof over both tracks and a clock over the way in */
  {
    const cx = SIDE / 2, R = 8, D = 34, zf = HALL, zb = HALL - D, S = 4.6; // half the way in, its depth, where the arch springs from
    const front = new THREE.Shape(); front.moveTo(-R - 3, 0); front.lineTo(-R, 0); front.lineTo(-R, S); front.absarc(0, S, R, Math.PI, 0, true); front.lineTo(R, 0); front.lineTo(R + 3, 0);
    front.lineTo(R + 3, 13); front.lineTo(5.4, 14.6); front.lineTo(3.4, 17.4); front.lineTo(-3.4, 17.4); front.lineTo(-5.4, 14.6); front.lineTo(-R - 3, 13); front.closePath();
    const ring = (r0, r1) => { const s = new THREE.Shape(); s.absarc(0, S, r1, 0, Math.PI, false); s.absarc(0, S, r0, Math.PI, 0, true); return s; };
    const W = [extrude(front, 1, COL.white, 0.7).translate(cx, 0, zf - 1)], T = [extrude(ring(R, R + 0.5), 0.16, 0xf2c14e, 0.7).translate(cx, 0, zf)];
    for (const s of [-1, 1]) {
      const x = cx + s * (R + 1.5);
      W.push(box(5, 16.5, 5, COL.white, x + s * 1.6, 0, zf - 1.6), box(1, 9, D, COL.white, cx + s * (R + 1), 0, zf - D / 2));
      T.push(box(5.5, 0.4, 5.5, 0xf2c14e, x + s * 1.6, 16.5, zf - 1.6), box(5.3, 0.3, 5.3, 0xe8dfcc, x + s * 1.6, 8.6, zf - 1.6), box(5.3, 0.9, 5.3, 0xcbbfa6, x + s * 1.6, 0, zf - 1.6));
      add([K.paint(ctx.fine(new THREE.ConeGeometry(4.1, 4.4, 4, 9).rotateY(Math.PI / 4)), COL.coral).translate(x + s * 1.6, 19.1, zf - 1.6)], TILES);
      const wx = x + s * 1.6; for (const y of [3, 10.6]) T.push(box(1.5, 3, 0.1, 0x3d7f8c, wx, y, zf + 0.92), box(1.9, 0.25, 0.3, 0xe8dfcc, wx, y - 0.25, zf + 0.95), box(0.08, 3, 0.14, COL.white, wx, y, zf + 0.94), box(1.5, 0.08, 0.14, COL.white, wx, y + 1.6, zf + 0.94));
      solid(Math.min(wx - 2.5, cx + s * R), Math.max(wx + 2.5, cx + s * R), 0, 16, zf - 4.2, zf + 0.9); solid(cx + s * (R + 1) - 0.5, cx + s * (R + 1) + 0.5, 0, 9, zb, zf);
      W.push(box(4.4, 1.1, D - 1, 0xe4d9c4, cx + s * (R - 2.0) + s * 0.3, 0, zf - D / 2 - 0.5)); solid(cx + s * (R - 1.7) - 2.2, cx + s * (R - 1.7) + 2.2, 0, 1.1, zb, zf - 1); // platforms inside
    }
    // the roof, a coral shell outside and pale inside
    const shell = (r, c) => K.paint(ctx.fine(new THREE.CylinderGeometry(r, r, D, 40, 40, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), 1), c).translate(cx, S, zf - D / 2);
    add([shell(R + 1.4, COL.coral)], TILES, undefined, { opts: { side: THREE.DoubleSide } });
    add([shell(R + 0.4, 0xf3e7cd)], "", undefined, { mirror: false, opts: { side: THREE.DoubleSide } });
    add(Array.from({ length: 6 }, (_, i) => extrude(ring(R - 0.2, R + 0.3), 0.3, COL.teal, 0.8).translate(cx, 0, zf - 4 - i * 5.4)), "", undefined, { mirror: false });
    // the back wall: a fan window over two pairs of doors, one at the end of each track
    const B = [box(2 * R + 2, S + 4.6, 0.5, 0xf5e6c6, cx, 0, zb), box(2 * R + 2, 9, 0.5, 0xf5e6c6, cx, S, zb - 0.4)], F = [], P = [];
    const half = (r) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI, false); s.closePath(); return s; };
    P.push(extrude(half(5.4), 0.06, 0xbfe9f5, 0.6).translate(cx, 5.6, zb + 0.26));
    for (let i = 0; i <= 8; i++) F.push(box(0.12, 5.4, 0.12, COL.teal).rotateZ(Math.PI / 2 - i * Math.PI / 8).translate(cx, 5.6, zb + 0.36));
    for (const r of [1.8, 3.6, 5.4]) { const s = new THREE.Shape(); s.absarc(0, 0, r + 0.09, 0, Math.PI, false); s.absarc(0, 0, r - 0.09, Math.PI, 0, true); F.push(extrude(s, 0.12, COL.teal, 0.6).translate(cx, 5.6, zb + 0.32)); }
    F.push(box(11.2, 0.24, 0.3, COL.teal, cx, 5.4, zb + 0.34));
    for (const x of [0, SIDE]) {
      F.push(box(2.6, 3.7, 0.12, COL.white, x, 0.41, zb + 0.3), box(2.2, 3.4, 0.12, COL.teal, x, 0.41, zb + 0.34), box(0.05, 3.4, 0.04, 0x1d565c, x, 0.41, zb + 0.41));
      for (const s of [-0.54, 0.54]) { P.push(box(0.74, 1.35, 0.04, 0xffe9b8, x + s, 2.2, zb + 0.4, 0.3)); F.push(box(0.05, 1.35, 0.05, 0x1d565c, x + s, 2.2, zb + 0.42), box(0.74, 0.05, 0.05, 0x1d565c, x + s, 2.85, zb + 0.42), box(0.74, 1.1, 0.06, 0x3a949b, x + s, 0.75, zb + 0.39, 0.3)); }
    }
    // a clock 8 cm wide on the doors at eye height: reverse blows up whatever is at the far end
    const zc = zb + 0.44, disc = (r, d, c, z) => cyl(r, r, d, c, 0, 0, 0, 48, 0.1).rotateX(Math.PI / 2).translate(0, 2.06, z);
    F.push(disc(0.042, 0.02, 0xd9a63f, zc), disc(0.036, 0.004, 0xfffaf0, zc + 0.02), disc(0.003, 0.004, 0x23262c, zc + 0.026));
    for (let i = 0; i < 12; i++) F.push(box(0.0022, i % 3 ? 0.004 : 0.008, 0.002, 0x23262c, 0, i % 3 ? 0.028 : 0.024, 0, 0.05).rotateZ(-i * Math.PI / 6).translate(0, 2.06, zc + 0.025));
    for (const [a, l, w] of [[-5.1, 0.017, 0.0034], [-0.9, 0.026, 0.0022]]) F.push(box(w, l, 0.002, 0x23262c, 0, 0, 0, 0.05).rotateZ(a).translate(0, 2.06, zc + 0.027));
    // and a big one on the front
    const big = (r, d, c, z) => cyl(r, r, d, c, 0, 0, 0, 56, 0.4).rotateX(Math.PI / 2).translate(cx, 14.9, z);
    T.push(big(1.75, 0.3, 0xf2c14e, zf), big(1.5, 0.1, 0xfffaf0, zf + 0.26), big(0.12, 0.08, 0x23262c, zf + 0.4));
    for (let i = 0; i < 12; i++) T.push(box(0.1, i % 3 ? 0.2 : 0.36, 0.05, 0x23262c, 0, i % 3 ? 1.14 : 0.98, 0).rotateZ(-i * Math.PI / 6).translate(cx, 14.9, zf + 0.37));
    for (const [a, l, w] of [[-5.1, 0.8, 0.14], [-0.9, 1.15, 0.1]]) T.push(box(w, l, 0.05, 0x23262c).rotateZ(a).translate(cx, 14.9, zf + 0.42));
    T.push(box(7.6, 0.35, 1.5, COL.coral, cx, 17.4, zf - 0.5));
    add(W, STONE); add(T, ""); add(B, "", undefined, { mirror: false }); add(F, "", undefined, { mirror: false });
    // these are lit from outside, so they glow in their own colors
    K.add(P, lensify(new THREE.MeshBasicMaterial({ vertexColors: true }))).castShadow = false;
    solid(cx - R - 1, cx + R + 1, 0, 14, zb - 0.8, zb + 0.5);
  }

  /* houses on stilts, off to both sides */
  {
    const rnd = mulberry(21), PASTEL = [0xf4c9b4, 0xf7e3a8, 0xbfe0d2, 0xc4d8ee, 0xf1b7b0, 0xfbf3e2, 0xd8cdea];
    const wide = 5.4, deep = 6, floor = 1.9, h = 2.9;
    const gable = new THREE.Shape(); gable.moveTo(-wide / 2, 0); gable.lineTo(wide / 2, 0); gable.lineTo(wide / 2, h); gable.lineTo(0, h + 2.1); gable.lineTo(-wide / 2, h); gable.closePath();
    const walls = [extrude(gable, deep, 0xffffff, 0.7).translate(0, floor, -deep / 2)];
    const slope = Math.atan2(2.1, wide / 2), len = Math.hypot(2.1, wide / 2) + 0.7;
    const roof = [-1, 1].map((s) => box(len, 0.16, deep + 1, 0xffffff).rotateZ(-s * slope).translate(s * (wide / 4 + 0.22), floor + h + 1.02, 0));
    const wood = [box(wide + 2.4, 0.18, deep + 2.6, COL.wood, 0, floor - 0.18, 0.3)], extra = [];
    for (const x of [-3.4, 0, 3.4]) for (const z of [-3.2, 0.3, 4]) wood.push(cyl(0.11, 0.13, floor, COL.dark, x, 0, z, 9));
    for (const x of [-3.7, 3.7]) { wood.push(box(0.07, 0.07, deep + 2.6, COL.dark, x, floor + 0.9, 0.3)); for (let i = 0; i < 6; i++) wood.push(box(0.06, 0.9, 0.06, COL.dark, x, floor, -3.4 + i * 1.6)); }
    for (let i = 0; i < 7; i++) wood.push(box(1, 0.05, 0.08, COL.dark, 1.6, i * 0.29, 4.75 - i * 0.02, 0.3)); // a ladder down
    for (const x of [1.1, 2.1]) wood.push(box(0.07, 2.4, 0.07, COL.dark, x, 0, 4.76));
    extra.push(box(1.05, 2.1, 0.1, COL.teal, 1.3, floor, deep / 2 + 0.02), box(1.5, 1.2, 0.08, 0x44707f, -1.2, floor + 0.95, deep / 2 + 0.02), box(1.7, 0.1, 0.2, COL.white, -1.2, floor + 0.85, deep / 2 + 0.05), box(0.07, 1.2, 0.12, COL.white, -1.2, floor + 0.95, deep / 2 + 0.03));
    for (const s of [-1, 1]) for (const z of [-1.5, 1.5]) extra.push(box(0.08, 1.2, 1.2, 0x44707f, s * (wide / 2 + 0.02), floor + 0.95, z), box(0.12, 1.2, 0.07, COL.white, s * (wide / 2 + 0.03), floor + 0.95, z), box(0.2, 0.1, 1.4, COL.white, s * (wide / 2 + 0.05), floor + 0.85, z));
    extra.push(box(0.5, 1.6, 0.5, 0xc98a6a, -1.3, floor + h + 0.9, -1.4));
    const at = [];
    for (let z = -2; z > -140; z -= 13 + rnd() * 5) at.push({ x: -18 - rnd() * 5, z, r: Math.PI / 2 + (rnd() - 0.5) * 0.3 });
    for (let z = -14; z > -150; z -= 17 + rnd() * 8) at.push({ x: -36 - rnd() * 12, z, r: Math.PI / 2 + (rnd() - 0.5) * 0.7 });
    for (let z = -78; z > -150; z -= 15 + rnd() * 6) at.push({ x: 20 + rnd() * 8, z, r: -Math.PI / 2 + (rnd() - 0.5) * 0.4 });
    for (const a of at) { const k = Math.abs(Math.sin(a.r)); solid(a.x - 3.2 * k - 1, a.x + 3.2 * k + 1, 0, floor + h, a.z - 3.4, a.z + 3.4); }
    const ROOF = [COL.coral, 0x3f8f98, 0xe08a4c, 0x5f7fae];
    add(walls, BOARD, at.map((a) => ({ ...a, c: PASTEL[Math.floor(rnd() * PASTEL.length)] })));
    add(roof, TILES, at.map((a) => ({ ...a, c: ROOF[Math.floor(rnd() * ROOF.length)] })));
    add(wood, "", at); add(extra, "", at);
  }

  /* a lighthouse on a rock */
  {
    const x = 74, z = -128, P = [], n = 7;
    for (let i = 0; i < n; i++) { const r = (k) => 4 - k * 0.28; P.push(cyl(r(i + 1), r(i), 3.6, i % 2 ? COL.coral : COL.white, x, 3 + i * 3.6, z, 40)); }
    P.push(cyl(3.1, 2.4, 0.7, COL.white, x, 28.2, z, 40), cyl(1.5, 1.5, 0.5, COL.teal, x, 28.9, z, 28), lathe([[2, 0], [1.6, 0.7], [0.5, 1.6], [0.001, 2]], COL.coral, x, 31.6, z, 32), ball(0.3, 0xf2c14e, x, 33.8, z, 16));
    for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI; P.push(box(0.1, 1, 0.1, COL.white, x + Math.sin(a) * 2.95, 28.9, z + Math.cos(a) * 2.95)); if (i % 2) P.push(box(0.1, 2.3, 0.1, COL.teal, x + Math.sin(a) * 1.5, 29.3, z + Math.cos(a) * 1.5)); }
    P.push(lathe([[2.9, 0], [3, 0], [3, 0.08], [2.9, 0.08], [2.9, 0]], COL.white, x, 29.9, z, 40));
    add(P, ""); glow([cyl(1.2, 1.2, 2.2, 0xffffff, x, 29.4, z, 24)], 0xfff0b8);
    solid(x - 4, x + 4, 0, 28, z - 4, z + 4);
  }
  /* round islands with trees, and the lighthouse's rock */
  {
    const rnd = mulberry(33), G = [], ROCKS = [], TREE = [];
    const isle = (x, z, r, h, trees) => {
      const g = new THREE.SphereGeometry(1, 44, 20, 0, 2 * Math.PI, 0, Math.PI / 2), p = g.attributes.position, ph = rnd() * 9;
      for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + 0.12 * Math.sin(a * 3 + ph) + 0.06 * Math.sin(a * 7 + ph * 2); p.setXYZ(i, p.getX(i) * r * k, p.getY(i) * h * (1 + 0.1 * Math.sin(a * 5 + ph)), p.getZ(i) * r * k); }
      const n = g.toNonIndexed(); n.computeVertexNormals();
      (trees ? G : ROCKS).push(K.paint(n, (px, py) => (py < 0.35 + 0.08 * h ? 0xe9dcbb : trees ? 0x6fae63 : 0xb3a893)).translate(x, 0, z));
      for (let i = 0; i < trees; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 0.62, s = 0.8 + rnd() * 0.8; TREE.push({ x: x + Math.sin(a) * d * r, z: z + Math.cos(a) * d * r, y: h * Math.sqrt(1 - d * d) * 0.9 - 0.3, s }); }
    };
    isle(74, -128, 11, 3.6, 0); isle(120, -230, 34, 13, 26); isle(-95, -190, 26, 9, 18); isle(-150, -60, 30, 12, 22); isle(58, -210, 14, 5, 8); isle(46, -118, 6, 2, 0); isle(130, -20, 26, 10, 18);
    add(G, "c *= 0.78 + 0.44 * wfbm(p.xz * 0.35 + p.y);"); add(ROCKS, "c *= 0.7 + 0.6 * wfbm(p.xz * 0.5 + p.y);");
    add([cyl(0.16, 0.26, 2.6, 0x7a5a42, 0, 0, 0, 8), K.paint(new THREE.IcosahedronGeometry(1.5, 3).scale(1.15, 0.85, 1.15), 0x4f9355).translate(0, 3, 0), K.paint(new THREE.IcosahedronGeometry(1.0, 3), 0x66a95c).translate(0.7, 3.9, 0.3)], "c *= 0.75 + 0.5 * wfbm(vec2(p.x + p.z, p.y) * 1.3);", TREE);
  }
  /* sailboats and rowboats */
  {
    const hull = (l, w, h, c) => { const g = new THREE.BoxGeometry(w, h, l, 6, 3, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getZ(i) / l + 0.5, y = p.getY(i) / h + 0.5; const k = Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)), 0.6) * (0.6 + 0.4 * y); p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) + 0.25 * h * Math.pow(Math.abs(2 * t - 1), 3)); } const n = g.toNonIndexed(); n.computeVertexNormals(); return K.paint(n, c).translate(0, h / 2, 0); };
    const sail = (pts, c) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return extrude(s, 0.05, c, 0.7).rotateY(Math.PI / 2); };
    add([hull(6, 2, 0.9, 0xffffff), box(1.2, 0.06, 4, COL.wood, 0, 0.86, 0), cyl(0.05, 0.07, 8, COL.dark, 0, 0.8, -0.4, 10), sail([[0.6, 1.7], [0.6, 8.3], [-2.4, 1.9]], 0xfffaf0), sail([[0.2 + 0.7, 7.6], [0.9, 1.5], [3.1, 1.3]], 0xf6d7c6)], "",
      [{ x: 40, z: -84, r: 0.6, c: 0xffffff }, { x: 62, z: -60, r: 2.2, c: 0xffd6c8 }, { x: 96, z: -150, r: 1.2, s: 1.3 }, { x: -58, z: -130, r: 2.6, s: 1.2 }, { x: 34, z: -190, r: 0.2, s: 1.2 }, { x: 150, z: -90, r: 1.9, s: 1.4 }, { x: -70, z: -40, r: 1, s: 1.1 }].map((o) => ({ c: 0xffffff, ...o })));
    const rows = [{ x: -11.4, z: -4, r: 0.3, c: 0x3f8f98 }, { x: -12.6, z: -36, r: -0.5, c: COL.coral }, { x: -11.8, z: -66, r: 0.15, c: 0xf2c14e }, { x: 12.5, z: 6, r: 0.8, c: COL.coral }, { x: 13.6, z: -66, r: -0.4, c: 0xf2c14e }];
    add([hull(3.4, 1.3, 0.55, 0xffffff)], "", rows); add([box(0.95, 0.05, 0.3, COL.wood, 0, 0.56, 0.5), box(0.95, 0.05, 0.3, COL.wood, 0, 0.56, -0.5), box(0.06, 0.05, 2.6, COL.dark, 0.32, 0.64, 0).rotateY(0.12)], "", rows);
    for (const b of rows) solid(b.x - 0.6, b.x + 0.6, 0, 0.6, b.z - 1.3, b.z + 1.3);
  }

  /* distance signs along the left of the track, all the same size, so far ones are only readable
   * with a lens that doesn't shrink them */
  (async () => {
    try { await document.fonts.load("700 120px 'JetBrains Mono'"); } catch {}
    for (const d of [10, 25, 50, 100]) {
      const cv = document.createElement("canvas"); cv.width = 512; cv.height = 256;
      const g = cv.getContext("2d");
      g.fillStyle = "#1f5f6b"; g.fillRect(0, 0, 512, 256);
      g.strokeStyle = g.fillStyle = "#fbf6ea"; g.lineWidth = 10; g.strokeRect(14, 14, 484, 228);
      g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 124px 'JetBrains Mono', monospace"; g.fillText(`${d} m`, 256, 134);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const z = start[2] - d - 5, x = -3.75, y0 = z > PLAT.z1 ? PLAT.top : 0; // measured from where you start, 5 m on
      const board = new THREE.Mesh(new THREE.PlaneGeometry(2, 1, 6, 3), lensify(new THREE.MeshBasicMaterial({ map: tex })));
      board.position.set(x, 3.3, z); scene.add(board);
      const twin = new THREE.Mesh(board.geometry, lensify(new THREE.MeshBasicMaterial({ map: tex }))); twin.position.copy(board.position); upside.add(twin);
      add([box(2.08, 1.08, 0.06, 0x174a54, x, 2.76, z - 0.05), ...[-0.8, 0.8].map((s) => cyl(0.05, 0.05, 3.7 - y0, COL.white, x + s, y0, z - 0.12, 10))], "");
    }
    scene.traverse((o) => { o.frustumCulled = false; }); // (these arrive after the rest)
  })();

  /* the jumping course on the right: decks on posts, up to a lookout */
  {
    const decks = [], piles = [], rails = [];
    for (const { x, z, w, top } of COURSE) {
      decks.push(box(w, 0.14, w, 0xc79a6c, x, top - 0.14, z));
      // one white post under each, flaring up to hold the deck, with a coral band at the waterline
      const h = top - 0.14;
      rails.push(lathe([[0.34, 0], [0.3, h * 0.3], [0.26, Math.max(h * 0.5, h - 0.8)], [0.4, h - 0.3], [1.05, h - 0.02], [1.05, h]], COL.white, x, 0, z, 28));
      piles.push(cyl(0.36, 0.37, Math.min(0.3, h * 0.5), COL.coral, x, 0.12, z, 28), box(w + 0.06, 0.1, 0.08, COL.teal, x, top - 0.16, z + w / 2), box(w + 0.06, 0.1, 0.08, COL.teal, x, top - 0.16, z - w / 2), box(0.08, 0.1, w, COL.teal, x - w / 2, top - 0.16, z), box(0.08, 0.1, w, COL.teal, x + w / 2, top - 0.16, z));
      solid(x - w / 2, x + w / 2, top - 0.5, top, z - w / 2, z + w / 2);
    }
    const { x, z, w, deckW, top } = TOWER;
    for (const a of [-1, 1]) for (const b of [-1, 1]) piles.push(box(0.45, top - 0.5, 0.45, COL.white, x + a * 2.6, 0, z + b * 2.6), box(0.2, 3.2, 0.2, COL.white, x + a * 3.2, top, z + b * 3.2));
    for (const y of [2.4, 5.4, 8.4]) for (const a of [-1, 1]) piles.push(box(w, 0.26, 0.22, COL.coral, x, y, z + a * 2.6), box(0.22, 0.26, w, COL.coral, x + a * 2.6, y, z));
    for (const y of [2.6, 5.6]) for (const a of [-1, 1]) piles.push(box(6, 0.14, 0.1, COL.white).rotateZ(a * 0.52).translate(x, y + 1.4, z + 2.6), box(0.1, 0.14, 6, COL.white).rotateX(a * 0.52).translate(x - 2.6, y + 1.4, z));
    decks.push(box(deckW, 0.5, deckW, COL.wood, x, top - 0.5, z));
    add(decks, PLANK); add(piles, ""); add(rails, "");
    add([K.paint(ctx.fine(new THREE.ConeGeometry(5.6, 2.6, 4, 7).rotateY(Math.PI / 4)), COL.coral).translate(x, top + 4.5, z)], TILES);
    solid(x - w / 2, x + w / 2, 0, top - 0.5, z - w / 2, z + w / 2); solid(x - deckW / 2, x + deckW / 2, top - 0.5, top, z - deckW / 2, z + deckW / 2);
  }

  // called every frame: the fine piece of track comes along with you, centered on a tie
  return (p) => {
    const i = Math.min(TIES - 31, Math.max(30, Math.round((TIE0 - p.z) / TIE_GAP)));
    nearZ.value = nearTrack.position.z = TIE0 - i * TIE_GAP;
  };
}
