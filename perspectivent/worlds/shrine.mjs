// A shrine garden at night under a full moon: a long tunnel of red gates down a stone path, strings
// of paper lanterns, raked gravel around mossy islands, cherry trees in blossom, clipped pines,
// tea houses with lit paper doors, a pagoda, and the shrine far ahead, where a lucky cat waves.
import { NOISE, FLAT, kit } from "./kit.mjs";

export const fogColor = 0x8f86c0;
export const hemi = [0xaeb4f4, 0x5a4a74, 2.1];
export const sun = [0xd6d4ff, 1.7];
export const sunDir = [-0.62, 0.66, 0.36];
export const rayColor = 0xffd23f;
export const rounds = [];
export const start = [0, 0, 16];
const END = -214;                                       // the shrine
const LAMP_Z0 = 9, LAMP_GAP = 9, LAMP_N = 24, LAMP_X = 2.15; // stone lanterns
const GATE_Z0 = -3, GATE_GAP = 2.5, GATE_N = 78;
const STRING_X = 5.3, STRING_Y = 3.75, POLE = 8;        // the strings of paper lanterns
// mossy islands in the gravel, one to a side every 13 m (the shader draws them from the same sums)
const ISLES = 18, ISLE0 = 30, ISLE_GAP = 13;
const isle = (j, s) => ({ x: s * (11 + 2.2 * Math.sin(j * 2.399 + s)), z: ISLE0 - ISLE_GAP * j + 2.5 * Math.sin(j * 1.7 + s * 2), r: 2.7 + 0.9 * Math.sin(j * 3.1 + s * 0.7) });
const f1 = (v) => v.toFixed(2);

export const glsl = NOISE + /* glsl */`
#define L3(r,g,b) pow(vec3(r,g,b)/255.0, vec3(2.2))
const vec3 wLit = vec3(1.0, 0.98, 1.25);
vec3 wHaze(vec3 d) { return mix(L3(150.0,132.0,196.0), L3(74.0,72.0,132.0), smoothstep(0.0, 0.4, -d.y)); }
float wHazeAmt(vec3 p, vec3 eye) {
  float r = length(p.xz - eye.xz);
  float low = exp(-max(p.y, 0.0) / 22.0); // the mist lies low
  return max((1.0 - exp(-max(r - 10.0, 0.0) / 330.0)) * mix(0.35, 0.8, low), smoothstep(700.0, 1800.0, r));
}
// lantern light: the stone lanterns stand at even steps, so the nearest few are known; the strings
// and the row under the gates are treated as glowing lines
vec3 wGlow(vec3 p, vec3 n) {
  if (abs(p.x) > 24.0 || p.y > 14.0) return vec3(0.0);
  float s = 0.0;
  float k = clamp(floor((${f1(LAMP_Z0)} - p.z) / ${f1(LAMP_GAP)} + 0.5), 0.0, ${f1(LAMP_N - 1)});
  for (float i = -1.0; i < 1.5; i += 1.0) {
    float q = k + i; if (q < 0.0 || q > ${f1(LAMP_N - 1)}) continue;
    vec3 l = vec3((p.x < 0.0 ? -1.0 : 1.0) * ${f1(LAMP_X)}, 1.12, ${f1(LAMP_Z0)} - q * ${f1(LAMP_GAP)}) - p;
    float r2 = dot(l, l); s += (0.35 + 0.65 * max(0.0, dot(n, l) / sqrt(r2 + 0.01))) / (0.35 + r2);
  }
  float run = smoothstep(${f1(END + 4)}, ${f1(END + 10)}, p.z) * (1.0 - smoothstep(34.0, 38.0, p.z));
  vec2 a = vec2((p.x < 0.0 ? -1.0 : 1.0) * ${f1(STRING_X)}, ${f1(STRING_Y - 0.45)}) - p.xy, b = vec2(0.0, 2.3) - p.xy;
  float ra = dot(a, a), rb = dot(b, b);
  s += run * 0.42 * (0.4 + 0.6 * max(0.0, dot(n.xy, a) / sqrt(ra + 0.01))) / (0.5 + 0.45 * ra);
  s += run * smoothstep(${f1(GATE_Z0 + 5)}, ${f1(GATE_Z0)}, p.z) * 0.5 * (0.4 + 0.6 * max(0.0, dot(n.xy, b) / sqrt(rb + 0.01))) / (0.45 + 0.8 * rb);
  return vec3(1.0, 0.5, 0.2) * s * 1.75;
}
float wclump(vec3 q) { // round clumps: 1 in the middle of one, 0 in the gaps
  vec3 i = floor(q), f = q - i; float d = 1.0;
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) {
    vec3 o = vec3(float(x), float(y), float(z)) + step(0.5, f) - 1.0, k = i + o;
    vec3 h = vec3(wh(k.xy + k.z * 17.0), wh(k.yz + k.x * 13.0 + 5.0), wh(k.zx + k.y * 11.0 + 9.0));
    vec3 v = o + 0.2 + 0.6 * h - f; d = min(d, dot(v, v));
  }
  return 1.0 - clamp(sqrt(d) * 1.35, 0.0, 1.0);
}
float wHeads(float x, float r) { // a row of round heads of different sizes
  float i = floor(x), f = 2.0 * (x - i) - 1.0, h = wh(vec2(i, 7.0)); return r * (0.35 + 0.65 * h) * sqrt(max(0.0, 1.0 - f * f)); }
vec3 wSky(vec3 d) {
  float e = d.y;
  if (e < 0.0) return wHaze(d);
  vec3 c = mix(L3(255.0,176.0,158.0), L3(196.0,122.0,186.0), smoothstep(0.0, 0.15, e));
  c = mix(c, L3(98.0,82.0,176.0), smoothstep(0.1, 0.32, e));
  c = mix(c, L3(36.0,42.0,118.0), smoothstep(0.28, 0.62, e));
  c = mix(c, L3(14.0,18.0,64.0), smoothstep(0.55, 1.0, e));
  // stars, a few of them bright
  vec2 sp = d.xz / (1.0 + e) * 47.0, si = floor(sp), sf = sp - si - 0.5;
  vec2 sx = dFdx(sp), sy = dFdy(sp); float sh = wh(si + 3.0), fw = max(length(fwidth(sp)), 1e-3);
  vec2 so = (vec2(wh(si + 17.0), wh(si + 41.0)) - 0.5) * 0.86;
  float sr = 0.028 + 0.05 * smoothstep(0.96, 1.0, sh);
  c += vec3(1.0, 0.95, 0.85) * step(0.88, sh) * (1.0 - smoothstep(sr, sr + fw, length(sf - so))) * min(1.0, 0.09 / fw) * smoothstep(0.3, 0.6, e)
    * smoothstep(0.06, 0.2, abs(sx.x * sy.y - sx.y * sy.x) / (dot(sx, sx) + dot(sy, sy) + 1e-12)); // none where a lens stretches the sky into streaks
  // the moon, with a soft ring of light
  vec3 md = normalize(vec3(0.05, 0.335, -1.0));
  float m = acos(clamp(dot(d, md), -1.0, 1.0)), w = max(fwidth(m), 1e-4);
  c += vec3(0.42, 0.34, 0.42) * exp(-m * 7.0) + vec3(0.10, 0.08, 0.12) * (1.0 - smoothstep(0.17, 0.175 + w, m));
  vec3 moon = mix(L3(255.0,244.0,214.0), L3(238.0,214.0,200.0), smoothstep(0.45, 0.62, wfbm((d.xy - md.xy) * 13.0 + 4.0)));
  c = mix(c, moon, 1.0 - smoothstep(0.088 - w, 0.088 + w, m));
  float a = atan(d.x, -d.z), seam = 1.0 - smoothstep(2.7, 3.1, abs(a)), ew = max(fwidth(e), 1e-4);
  // clouds in banks of round heads, moonlit along their tops; the far banks stand behind the mountain
  for (int i = 0; i < 6; i++) {
    float k = i < 3 ? 0.0 : 1.0, j = float(i) - 3.0 * k;
    if (i == 3) { // the great cone with its cap of snow
      float x = abs(a - 0.27), peak = 0.325 * exp(-pow(x * 3.1, 1.12)) - 0.02;
      peak = min(peak, 0.272 + 0.006 * wn(vec2(a * 60.0, 1.0)));
      vec3 rock = mix(L3(206.0,140.0,190.0), L3(78.0,74.0,156.0), smoothstep(0.02, 0.2, e));
      float snow = smoothstep(-0.004, 0.004, e - 0.205 + 0.05 * abs(fract(a * 17.0 + 0.3) - 0.5) + 0.03 * abs(fract(a * 41.0) - 0.5));
      rock = mix(rock, a < 0.268 + 0.022 * sin(e * 95.0) * smoothstep(0.3, 0.22, e) ? L3(255.0,236.0,240.0) : L3(188.0,176.0,226.0), snow);
      c = mix(c, rock, 1.0 - smoothstep(peak - ew, peak + ew, e));
    }
    float top = seam * mix(0.2, 0.07, k) * smoothstep(0.3, 0.8, wn(vec2(a * mix(2.3, 3.4, k) + 9.3 + k * 5.0, 5.0 + k)));
    top *= 1.0 - 0.27 * j;
    float line = top + min(1.0, top * 12.0) * (wHeads(a * 9.0 + j * 3.3 + k, 0.045) + wHeads(a * 21.0 + j * 5.7, 0.02)) + (0.03 + 0.012 * k) * seam;
    float under = clamp((line - e) / (0.05 + 0.4 * top), 0.0, 1.0);
    vec3 cl = mix(mix(L3(236.0,190.0,226.0), L3(255.0,206.0,206.0), k), mix(L3(112.0,92.0,180.0), L3(166.0,114.0,186.0), k), smoothstep(0.0, 0.7, under));
    c = mix(c, mix(L3(226.0,150.0,178.0), cl, smoothstep(0.0, 0.08, e)), smoothstep(0.0, 0.006, line - e) * mix(0.75, 0.95, k));
  }
  // wooded hills with round treetops, one range in front of the other
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float h = seam * (0.018 + (0.085 - 0.022 * k) * smoothstep(0.2, 0.85, wn(vec2(a * (3.0 + k) + k * 7.7, 1.0 + k)))) + wHeads(a * (46.0 - 8.0 * k) + k * 3.0, 0.007 + 0.002 * k) + wHeads(a * (83.0 - 9.0 * k), 0.004);
    vec3 hc = mix(L3(150.0,132.0,196.0), i == 0 ? L3(104.0,92.0,168.0) : i == 1 ? L3(70.0,70.0,140.0) : L3(42.0,50.0,106.0), smoothstep(-0.01, 0.05 + 0.02 * k, e));
    c = mix(c, hc, 1.0 - smoothstep(h - ew, h + ew, e));
  }
  return c;
}
vec3 wGround(vec2 p) {
  float px = length(fwidth(p)), far = clamp(1.0 - px * 0.6, 0.0, 1.0), ax = abs(p.x), sd = p.x < 0.0 ? -1.0 : 1.0;
  // moss, in soft patches of two greens
  float m1 = wfbm(p * 0.45), m2 = wfbm(p * 2.6);
  vec3 moss = mix(L3(38.0,84.0,86.0), L3(86.0,138.0,96.0), smoothstep(0.35, 0.68, m1 + 0.25 * (m2 - 0.5)));
  moss *= 1.0 + far * 0.4 * (wfbm(p * 7.0) - 0.5);
  // gravel raked in straight lines, and in rings around every island
  float dI = 99.0, j0 = floor((${f1(ISLE0)} - p.y) / ${f1(ISLE_GAP)} + 0.5);
  for (float o = -1.0; o < 1.5; o += 1.0) {
    float j = clamp(j0 + o, 0.0, ${f1(ISLES - 1)});
    vec2 q = p - vec2(sd * (11.0 + 2.2 * sin(j * 2.399 + sd)), ${f1(ISLE0)} - ${f1(ISLE_GAP)} * j + 2.5 * sin(j * 1.7 + sd * 2.0));
    float an = atan(q.x, q.y);
    dI = min(dI, length(q) - (2.7 + 0.9 * sin(j * 3.1 + sd * 0.7)) * (1.0 + 0.09 * sin(an * 3.0 + j) + 0.05 * sin(an * 5.0 - j)));
  }
  float rk = (dI < 1.75 ? dI : p.x) / 0.25, rf = clamp(1.3 - fwidth(dI < 1.75 ? dI : p.x) * 9.0, 0.0, 1.0);
  vec3 grav = L3(196.0,190.0,216.0) * (1.0 + rf * 0.26 * sin(rk * 6.2832)) * (1.0 + far * 0.22 * (wh(floor(p * 40.0)) - 0.5) * clamp(1.0 - px * 20.0, 0.0, 1.0));
  grav *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.12, abs(dI - 1.75))) * rf;
  float edge = 18.5 + 1.6 * sin(p.y * 0.21) + 0.9 * sin(p.y * 0.53 + 1.0);
  float in1 = step(p.y, 44.0) * step(${f1(END - 6)}, p.y), g = in1 * (1.0 - smoothstep(edge - 0.1, edge + 0.1, ax));
  vec3 c = mix(moss, grav, g * smoothstep(-0.05, 0.05, dI));
  c *= 1.0 - 0.35 * g * (1.0 - smoothstep(0.0, 0.22, abs(dI))); // the islands' stone rims
  // fallen petals, thicker near the trees
  vec2 pg = p * 3.1, pi = floor(pg), pf = pg - pi - 0.5; float ph = wh(pi + 11.0);
  vec2 po = (vec2(wh(pi + 5.0), wh(pi + 23.0)) - 0.5) * 0.6;
  float drift = smoothstep(0.42, 0.7, wfbm(p * 0.13 + 6.0)) * (0.5 + 0.5 * smoothstep(2.0, 6.0, ax));
  c = mix(c, L3(255.0,186.0,212.0), step(1.0 - 0.75 * drift, ph) * (1.0 - smoothstep(0.12, 0.12 + 3.1 * px + 0.02, length((pf - po) * vec2(1.0, 1.6)))) * clamp(1.2 - px * 6.0, 0.0, 1.0));
  c = mix(c, L3(236.0,168.0,204.0), 0.22 * drift * (1.0 - clamp(1.2 - px * 6.0, 0.0, 1.0)));
  // the path: long slabs, two side by side, joints staggered, in a border of small stones
  float on = step(p.y, 40.0) * step(${f1(END + 8)}, p.y);
  float side = step(0.0, p.x), row = floor((p.y + side * 0.7) / 1.4);
  vec3 slab = L3(150.0,146.0,176.0) * (0.86 + 0.28 * wh(vec2(row, side * 7.0 + 3.0))) * (1.0 + far * 0.3 * (wfbm(p * 2.2) - 0.5));
  slab *= 1.0 - 0.55 * max(wjoint(p.y + side * 0.7, 1.4, 0.05), wline(p.x, 0.05));
  vec2 cq = p * 6.5 + 0.3 * vec2(wn(p * 9.0), wn(p * 9.0 + 4.0)); float cob = length(fract(cq) - 0.5);
  vec3 peb = L3(86.0,82.0,118.0) * mix(1.0, (0.75 + 0.5 * wh(floor(cq))) * (1.15 - 0.9 * smoothstep(0.32, 0.55, cob)), clamp(1.2 - px * 8.0, 0.0, 1.0));
  float fw = max(fwidth(p.x), 1e-4);
  c = mix(c, peb, on * (1.0 - smoothstep(1.85 - fw, 1.85 + fw, ax)));
  c = mix(c, slab, on * (1.0 - smoothstep(1.2 - fw, 1.2 + fw, ax)));
  return c;
}
` + FLAT;

const WOOD = `float u = abs(n.x) > abs(n.z) ? p.z : p.x; c *= 0.85 + 0.3 * wfbm(vec2(u * 7.0, p.y * 0.8));`;
const ROCK = `c *= 0.72 + 0.56 * wfbm(vec2(p.x + p.z * 1.3, p.y * 1.4) * 1.5); c = mix(c, vec3(0.09, 0.2, 0.13), 0.75 * smoothstep(0.35, 0.8, n.y) * smoothstep(0.38, 0.6, wfbm(p.xz * 1.7)));`;
const LACQ = `c *= 0.92 + 0.16 * wfbm(vec2(p.x * 3.0 + p.z * 5.0, p.y * 0.9));`;
const DECK = `if (n.y > 0.7) { c *= 1.0 - 0.35 * wjoint(p.x, 0.325, 0.02); c *= 0.8 + 0.4 * wfbm(vec2(p.x * 6.0, p.z * 0.7)); }`;
// blossom: clumps of flowers, darker pink in the gaps between them
const BLOOM = `float g = wclump(p * 3.6), h = wclump(p * 8.5 + 3.0); c *= mix(vec3(0.74, 0.5, 0.76), vec3(1.12, 1.08, 1.06), smoothstep(0.1, 0.62, 0.65 * g + 0.45 * h * clamp(1.4 - length(fwidth(p)) * 12.0, 0.0, 1.0)));`;
const PINE = `float g = wclump(p * vec3(4.0, 5.0, 4.0)); c *= 0.62 + 0.62 * smoothstep(0.05, 0.7, g);`;

export function build(ctx) {
  const { THREE, colliders, mulberry, COURSE, TOWER, scene, lensify } = ctx;
  const K = kit(ctx), { box, cyl, ball, lathe, paint } = K;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const solid = (x0, x1, y0, y1, z0, z1) => colliders.push({ min: V(x0, y0, z0), max: V(x1, y1, z1) });
  const DBL = { side: THREE.DoubleSide };
  const lacquer = K.material(LACQ), wood = K.material(WOOD), rock = K.material(ROCK), plain = K.material(""), roofM = K.material(
    `float u = abs(n.x) > abs(n.z) ? p.z : p.x; c *= 0.72 + 0.5 * abs(sin(u * 9.0)) * clamp(1.0 - fwidth(u) * 4.0, 0.0, 1.0) + 0.22 * (1.0 - clamp(1.0 - fwidth(u) * 4.0, 0.0, 1.0));`, DBL);
  const glowM = lensify(new THREE.MeshBasicMaterial({ vertexColors: true })); // paper with a light inside
  const RED = 0xea4a2c, INK = 0x2b2440, GOLD = 0xf0b84c, CREAM = 0xf0e6e0, STONE = 0xa9a6c4, TIMBER = 0x6b4238, TILE = 0x4c5188;
  const rnd = mulberry(8);

  // ---- gates: posts 3.1 m apart, 3.3 m tall
  const bend = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + k * p.getX(i) ** 2); g.computeVertexNormals(); return g; };
  const gateOf = (n) => [
    ...[-1.55, 1.55].flatMap((x) => [cyl(0.13, 0.15, 3.0, RED, x, 0, 0, n, 0.5), cyl(0.19, 0.2, 0.36, INK, x, 0, 0, n, 0.36)]),
    box(3.9, 0.2, 0.12, RED, 0, 2.3, 0, 0.45), box(0.2, 0.34, 0.1, RED, 0, 2.5, 0, 0.4), box(0.36, 0.44, 0.05, INK, 0, 2.44, 0.09, 0.4), box(0.26, 0.34, 0.05, GOLD, 0, 2.49, 0.1, 0.4),
    bend(box(4.3, 0.2, 0.24, RED, 0, 2.84, 0, 0.36), 0.022), bend(box(4.7, 0.13, 0.34, INK, 0, 3.04, 0, 0.36), 0.022),
  ];
  const gates = Array.from({ length: GATE_N }, (_, i) => ({ z: GATE_Z0 - i * GATE_GAP }));
  K.add(gateOf(12), lacquer, gates);
  for (const { z } of gates) for (const x of [-1.55, 1.55]) solid(x - 0.15, x + 0.15, 0, 3, z - 0.15, z + 0.15);
  // a paper lantern: ribbed, brighter at the middle, with dark rings top and bottom
  const paper = (r, a, b) => paint(new THREE.SphereGeometry(r, 16, 14).scale(1, 1.15, 1), (x, y) => (Math.abs(Math.sin(y / r * 9)) < 0.25 ? a : b));
  const caps = (r) => [cyl(r * 0.5, r * 0.5, r * 0.25, INK, 0, r * 1.04, 0, 12), cyl(r * 0.5, r * 0.5, r * 0.25, INK, 0, -r * 1.29, 0, 12)];
  // a pair under every third gate, off to the sides so the view down the middle is clear
  const hang = gates.filter((_, i) => i % 3 === 0).flatMap((g) => [-1.0, 1.0].map((x) => ({ ...g, x, y: 2.09 })));
  K.add([paper(0.15, 0xf09a50, 0xffdfa8)], glowM, hang).castShadow = false;
  K.add(caps(0.15), plain, hang).castShadow = false;
  // the big gate at the entrance
  K.add(gateOf(28).map((g) => g), lacquer, [{ z: 5, s: 2.7 }]);
  for (const x of [-4.2, 4.2]) solid(x - 0.45, x + 0.45, 0, 8, 4.5, 5.5);

  // ---- strings of lanterns on both sides, from pole to pole
  const poles = [], bulbs = [], reds = [], rope = [];
  for (let z = 36; z > END + 12; z -= POLE) for (const x of [-STRING_X, STRING_X]) {
    poles.push({ x, z });
    solid(x - 0.1, x + 0.1, 0, 4, z - 0.1, z + 0.1);
    if (z - POLE > END + 12) {
      const sag = (t) => STRING_Y - 0.55 * 4 * t * (1 - t);
      for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6; (i % 2 ? reds : bulbs).push({ x, z: z - t * POLE, y: sag(t) - 0.24 }); }
      for (let i = 0; i < 12; i++) { const a = sag(i / 12), b = sag((i + 1) / 12), L = POLE / 12; rope.push(box(0.025, 0.025, Math.hypot(L, a - b), INK, 0, 0, 0, 0.7).rotateX(Math.atan2(a - b, L) * -1).translate(x, (a + b) / 2, z - (i + 0.5) * L)); }
    }
  }
  K.add([cyl(0.06, 0.08, 3.95, TIMBER, 0, 0, 0, 10), cyl(0.14, 0.16, 0.3, INK, 0, 0, 0, 10), ball(0.09, GOLD, 0, 3.98, 0, 10)], wood, poles);
  K.add(rope, plain).castShadow = false;
  K.add([paper(0.21, 0xf09a50, 0xffe2b0)], glowM, bulbs).castShadow = false; K.add([paper(0.21, 0xc83020, 0xff6a42)], glowM, reds).castShadow = false;
  K.add(caps(0.21), plain, [...bulbs, ...reds]).castShadow = false;

  // ---- stone lanterns on both sides of the path, lit
  const pyramid = paint(ctx.fine(new THREE.ConeGeometry(0.5, 0.32, 6, 2), 0.3), STONE).translate(0, 1.5, 0);
  const lamp = [cyl(0.3, 0.34, 0.14, STONE, 0, 0, 0, 6), cyl(0.11, 0.15, 0.66, STONE, 0, 0.14, 0, 12), cyl(0.3, 0.2, 0.12, STONE, 0, 0.78, 0, 6), cyl(0.3, 0.28, 0.06, STONE, 0, 1.3, 0, 6), pyramid,
    ball(0.075, STONE, 0, 1.7, 0, 10), ...Array.from({ length: 6 }, (_, i) => box(0.05, 0.42, 0.05, STONE, 0, 0.89, 0.23).rotateY(i * Math.PI / 3 + Math.PI / 6))];
  const lamps = [];
  for (let i = 0; i < LAMP_N; i++) for (const x of [-LAMP_X, LAMP_X]) { const z = LAMP_Z0 - i * LAMP_GAP; lamps.push({ x, z }); solid(x - 0.22, x + 0.22, 0, 1.6, z - 0.22, z + 0.22); }
  K.add(lamp, K.material(`c *= 0.8 + 0.4 * wfbm(vec2(p.x + p.z, p.y) * 5.0);`), lamps);
  K.add([cyl(0.2, 0.2, 0.4, 0xffd890, 0, 0.9, 0, 6)], glowM, lamps).castShadow = false;

  // ---- roofs: tiled, w by d, their slopes hollow and their corners sweeping up
  function roof(w, d, h, lift, y, x = 0, z = 0, color = TILE) {
    const half = Math.min(w, d) / 2, nx = Math.ceil(Math.min(40, w * 2.2)), nz = Math.ceil(Math.min(40, d * 2.2));
    const up = (u, v) => lift * Math.pow(Math.abs(u), 5) * Math.pow(Math.abs(v), 5) + lift * 0.18 * (Math.pow(Math.abs(u), 6) + Math.pow(Math.abs(v), 6));
    const g = new THREE.PlaneGeometry(2, 2, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getZ(i), t = Math.min((1 - Math.abs(u)) * w / 2, (1 - Math.abs(v)) * d / 2) / half;
      p.setXYZ(i, u * w / 2, h * Math.pow(t, 1.35) + up(u, v), v * d / 2);
    }
    g.computeVertexNormals();
    const under = new THREE.PlaneGeometry(2, 2, Math.ceil(nx / 2), Math.ceil(nz / 2)).rotateX(Math.PI / 2), q = under.attributes.position;
    for (let i = 0; i < q.count; i++) { const u = q.getX(i), v = q.getZ(i); q.setXYZ(i, u * w / 2 * 0.985, -0.18 + up(u, v), v * d / 2 * 0.985); }
    under.computeVertexNormals();
    const out = [paint(g, color).translate(x, y, z), paint(under, 0x9c3f34).translate(x, y, z)];
    const L = Math.abs(w - d); // the ridge, with a gold cap at each end
    if (L > 0.5) { const l = L + 0.7, wide = w > d;
      out.push(box(wide ? l : 0.42, 0.42, wide ? 0.42 : l, 0x3a3e70, x, y + h - 0.08, z), ...[-1, 1].map((s) => box(wide ? 0.24 : 0.56, 0.72, wide ? 0.56 : 0.24, GOLD, x + (wide ? s * l / 2 : 0), y + h - 0.12, z + (wide ? 0 : s * l / 2)))); }
    return out;
  }
  // paper doors with a light behind: a glowing panel and its lattice, facing +z
  const shoji = (w, h, x, y, z, glow, bars, nx = 4, ny = 5) => {
    glow.push(box(w, h, 0.04, 0xffcf8a, x, y, z, 0.6));
    for (let i = 0; i <= nx; i++) bars.push(box(i % nx ? 0.035 : 0.09, h, 0.07, TIMBER, x - w / 2 + w * i / nx, y, z + 0.02, 0.8));
    for (let i = 0; i <= ny; i++) bars.push(box(w, i % ny ? 0.035 : 0.09, 0.07, TIMBER, x, y + h * i / ny - 0.03, z + 0.02, 0.8));
    bars.push(box(w, h * 0.2, 0.09, 0x8a5644, x, y, z + 0.02, 0.8));
  };
  // ---- tea houses, one or two floors, 12 m wide, facing +z before they're turned to the path
  function teahouse(floors) {
    const P = [], R = [], G = [], B = [];
    B.push(box(12.6, 0.45, 9.2, STONE, 0, 0, 0.4, 1)); P.push(box(12.2, 0.16, 8.8, 0xa8704c, 0, 0.45, 0.4, 0.8));
    let y = 0.61, w = 11, d = 6.4;
    for (let f = 0; f < floors; f++) {
      const h = f ? 2.5 : 2.9, n = f ? 4 : 5, step = w / n;
      P.push(box(w, h, d, f ? CREAM : 0xe9dccf, 0, y, 0, 1));
      for (let i = 0; i <= n; i++) P.push(box(0.2, h, 0.2, TIMBER, -w / 2 + i * step, y, d / 2 + 0.06, 0.8), box(0.2, h, 0.2, TIMBER, -w / 2 + i * step, y, -d / 2 - 0.06, 0.8));
      for (const s of [-1, 1]) for (const v of [-0.33, 0, 0.33]) P.push(box(0.12, h, 0.2, TIMBER, s * (w / 2 + 0.02), y, v * d, 0.8));
      for (let i = 0; i < n; i++) shoji(step - 0.24, h * 0.74, -w / 2 + (i + 0.5) * step, y + 0.02, d / 2 + 0.05, G, P, 3, 4);
      P.push(box(w + 0.2, 0.18, 0.26, TIMBER, 0, y + h * 0.77, d / 2 + 0.06, 0.8));
      if (!f) for (let i = 0; i <= n; i++) P.push(cyl(0.09, 0.09, h, TIMBER, (-w / 2 - 0.2) + i * (w + 0.4) / n, y, d / 2 + 1.55, 10)); // the veranda's posts
      else { P.push(box(w + 1, 0.07, 0.09, RED, 0, y + 0.72, d / 2 + 0.85, 0.8), box(w + 1, 0.07, 0.09, RED, 0, y + 0.3, d / 2 + 0.85, 0.8)); for (let i = 0; i <= 14; i++) P.push(box(0.07, 0.85, 0.07, RED, (i / 14 - 0.5) * (w + 0.9), y, d / 2 + 0.85, 0.9)); }
      R.push(...roof(w + 3.4, d + 4.4, f === floors - 1 ? 2.5 : 1.25, 0.7, y + h));
      // red lanterns under the eaves
      for (let i = 0; i < n; i++) { const X = -w / 2 + (i + 0.5) * step; G.push(paper(0.24, 0xc22c1e, 0xff6a42).translate(X, y + h - 0.62, d / 2 + 1.5)); P.push(...caps(0.24).map((c) => c.translate(X, y + h - 0.62, d / 2 + 1.5))); }
      y += h + 1.0; w -= 1.8; d -= 1.2;
    }
    return { P, R, G, B };
  }
  const T = Math.PI / 2, one = [], two = [];
  for (const [x, z, f] of [[-22, 22, 2], [-22, 3, 1], [-22, -14, 2], [-22, -31, 1], [-22, -48, 2], [-22, -98, 1], [-22, -115, 2], [-22, -133, 1], [-22, -151, 2], [-22, -169, 1], [-22, -187, 2],
    [22, 32, 1], [22, 15, 2], [23, -76, 2], [23, -93, 1], [23, -110, 2], [23, -128, 1], [23, -146, 2], [23, -164, 1], [23, -182, 2]]) {
    (f === 1 ? one : two).push({ x, z, r: x < 0 ? T : -T });
    solid(x - 4.9, x + 4.9, 0, 0.61, z - 6.3, z + 6.3); solid(x - 3.3, x + 3.3, 0, 7.5, z - 5.6, z + 5.6);
  }
  for (const [n, at] of [[1, one], [2, two]]) { const { P, R, G, B } = teahouse(n); K.add(P, wood, at); K.add(R, roofM, at); K.add(G, glowM, at).castShadow = false; K.add(B, rock, at); }

  // ---- the pagoda
  function pagoda(x, z, k) {
    const walls = [box(9.4 * k, 1 * k, 9.4 * k, STONE, x, 0, z)], roofs = [], glow = [];
    let y = 1 * k, w = 6.4 * k;
    for (let i = 0; i < 5; i++) {
      const h = (i ? 2.5 : 3.6) * k;
      walls.push(box(w, h, w, CREAM, x, y, z, 1));
      for (const a of [-1, -0.34, 0.34, 1]) { walls.push(box(0.26 * k, h, w + 0.16 * k, RED, x + a * (w / 2 - 0.1 * k), y, z, 1)); walls.push(box(w + 0.16 * k, h, 0.26 * k, RED, x, y, z + a * (w / 2 - 0.1 * k), 1)); }
      walls.push(box(w + 0.9 * k, 0.24 * k, w + 0.9 * k, RED, x, y, z, 1));
      const d = w + 0.24 * k, gw = w * 0.26, gh = h * 0.42, gy = y + h * 0.26;
      for (const turn of [0, 1]) {
        const put = (list, bw, bh, bd, c, u, by) => list.push(turn ? box(bd, bh, bw, c, x, by, z + u, 1) : box(bw, bh, bd, c, x + u, by, z, 1));
        for (const sx of i ? [-0.26, 0.26] : [-0.3, 0.3]) {
          put(glow, gw, gh, d, 0xffc67c, sx * w, gy);
          for (const b of [-0.5, -0.25, 0, 0.25, 0.5]) put(walls, 0.07 * k, gh, d + 0.08 * k, 0x3a2024, sx * w + b * gw, gy);
          for (const b of [0, 0.5, 1]) put(walls, gw, 0.07 * k, d + 0.08 * k, 0x3a2024, sx * w, gy + b * gh);
        }
        if (!i) { put(walls, 1.5 * k, h * 0.72, d + 0.06 * k, 0x3a2024, 0, y); put(walls, 0.06 * k, h * 0.72, d + 0.12 * k, GOLD, 0, y); }
        put(walls, w + 0.3 * k, 0.3 * k, d + 0.1 * k, INK, 0, y + h * 0.8);
        for (let b = -3; b <= 3; b++) put(walls, 0.24 * k, 0.34 * k, d + 1.1 * k, 0xc8442c, b * w / 6.4, y + h * 0.88);
      }
      roofs.push(...roof(w + 5 * k, w + 5 * k, 1.7 * k, 1.1 * k, y + h, x, z));
      y += h + 1.1 * k; w *= 0.88;
    }
    walls.push(cyl(0.1 * k, 0.16 * k, 6.4 * k, GOLD, x, y - 0.2 * k, z, 12));
    for (let i = 0; i < 7; i++) walls.push(cyl((0.55 - i * 0.04) * k, (0.55 - i * 0.04) * k, 0.12 * k, GOLD, x, y + (1.2 + i * 0.5) * k, z, 20));
    K.add(walls, lacquer); K.add(roofs, roofM); K.add(glow, glowM);
    solid(x - 4.7 * k, x + 4.7 * k, 0, 1 * k, z - 4.7 * k, z + 4.7 * k); solid(x - 3.2 * k, x + 3.2 * k, 0, 20, z - 3.2 * k, z + 3.2 * k);
  }
  pagoda(-21, -73, 1.2);

  // ---- the lucky cat, 1 m tall and facing +z. Its raised arm is separate, so it can wave.
  const catM = K.material("c *= vec3(1.75, 1.5, 1.3);");
  const at = (g, c, x, y, z, sx = 1, sy = 1, sz = 1) => paint(g.scale(sx, sy, sz), c).translate(x, y, z);
  const S = (r, n = 28) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7));
  const arc = (r, t, len, turn) => new THREE.TorusGeometry(r, t, 8, 20, len).rotateZ(turn);
  const CAT = 0xfaf4ee, PINK = 0xf58f95, CAL = 0xe8923e;
  const catBody = [
    cyl(0.36, 0.38, 0.07, GOLD, 0, 0, 0, 40, 0.2), cyl(0.34, 0.34, 0.05, 0xc8281e, 0, 0.07, 0, 40, 0.2),
    at(S(0.3), CAT, 0, 0.35, 0, 1, 0.95, 0.88), at(S(0.27), CAT, 0, 0.72, 0.02, 1.14, 0.92, 0.95),
    ...[-1, 1].flatMap((s) => [
      paint(new THREE.ConeGeometry(0.1, 0.2, 20, 4), s > 0 ? CAL : INK).rotateZ(-s * 0.32).translate(s * 0.18, 0.96, 0.02), paint(new THREE.ConeGeometry(0.06, 0.14, 16, 4), PINK).rotateZ(-s * 0.32).translate(s * 0.178, 0.945, 0.07),
      paint(arc(0.052, 0.011, Math.PI, 0), 0x33243a).translate(s * 0.115, 0.735, 0.262), at(S(0.036, 14), PINK, s * 0.19, 0.675, 0.225, 1.2, 0.7, 0.5),
      paint(arc(0.026, 0.007, Math.PI, Math.PI), 0x33243a).translate(s * 0.026, 0.655, 0.279),
      ...[-0.16, 0.08, 0.3].map((t) => box(0.15, 0.008, 0.008, 0x54405a, 0, 0, 0, 0.1).rotateZ(-s * t).translate(s * 0.29, 0.69 - t * 0.1, 0.2)),
      at(S(0.1, 20), CAT, s * 0.17, 0.17, 0.2, 1, 0.75, 1.25), ...[-0.035, 0, 0.035].map((q) => ball(0.014, PINK, s * 0.17 + q, 0.175 - Math.abs(q) * 0.3, 0.32, 10))]),
    ball(0.02, PINK, 0, 0.69, 0.277, 14),
    at(S(0.12, 20), CAL, 0.2, 0.8, -0.02, 0.8, 1.1, 1.3), at(S(0.13, 20), INK, -0.2, 0.82, -0.05, 0.8, 1, 1.3),
    paint(new THREE.TorusGeometry(0.215, 0.032, 12, 44).rotateX(Math.PI / 2), 0xd8281e).translate(0, 0.52, 0.01), ball(0.055, GOLD, 0, 0.485, 0.235, 20), box(0.07, 0.01, 0.02, 0x7a4a1c, 0, 0.462, 0.28, 0.1),
    // the gold coin it holds, with its lines of writing, and the paw that holds it
    at(S(0.13, 32), GOLD, 0.02, 0.32, 0.27, 0.78, 1.15, 0.28), paint(new THREE.TorusGeometry(0.118, 0.009, 8, 40).scale(0.78, 1.15, 1), 0xb9741e).translate(0.02, 0.32, 0.292),
    ...[[0, 0.055, 0.07, 0.014], [0, 0.02, 0.09, 0.014], [0, -0.02, 0.07, 0.014], [0, -0.06, 0.09, 0.014], [0, 0, 0.014, 0.15]].map(([x, y, w, h]) => box(w, h, 0.012, 0x8a4f16, 0.02 + x, 0.32 + y - h / 2, 0.302, 0.1)),
    paint(new THREE.CapsuleGeometry(0.062, 0.16, 6, 16), CAT).rotateZ(-0.9).translate(0.19, 0.4, 0.17), ball(0.07, CAT, 0.115, 0.34, 0.26, 20),
  ];
  const catArm = [paint(new THREE.CapsuleGeometry(0.068, 0.3, 8, 18), CAT).translate(0, 0.18, 0), at(S(0.092, 22), CAT, 0, 0.4, 0.025, 1, 1, 1), at(S(0.045, 16), PINK, 0, 0.385, 0.092, 1.1, 0.85, 0.5),
    ...[-0.048, 0, 0.048].map((q) => ball(0.019, PINK, q, 0.445 - Math.abs(q) * 0.35, 0.098, 12))];
  const bodyG = ctx.mergeGeometries(catBody), armG = ctx.mergeGeometries(catArm), arms = [];
  function cat(x, y, z, s, side = -1) {
    const g = new THREE.Group(), b = new THREE.Mesh(bodyG, catM), a = new THREE.Mesh(armG, catM);
    a.position.set(side * 0.27, 0.45, 0.03); g.add(b, a); g.position.set(x, y, z); g.scale.setScalar(s);
    b.castShadow = b.receiveShadow = s > 0.5; scene.add(g); arms.push({ a, side, off: arms.length * 1.1 });
  }

  // ---- the shrine at the end of the path
  {
    const z = END, P = [], G = [], W = [];
    K.add([box(30, 0.35, 17, STONE, 0, 0, z, 1), box(28, 0.35, 15.4, 0xb9b6d2, 0, 0.35, z, 1), box(26, 0.3, 14, STONE, 0, 0.7, z, 1)], rock);
    P.push(box(20, 5, 5.4, CREAM, 0, 1, z, 1));
    for (const x of [-10, -7.4, -4.8, -2.3, 2.3, 4.8, 7.4, 10]) P.push(cyl(0.22, 0.22, 5, RED, x, 1, z + 5.4, 14), cyl(0.3, 0.3, 0.3, INK, x, 1, z + 5.4, 14), cyl(0.26, 0.26, 0.2, GOLD, x, 5.3, z + 5.4, 14), box(0.3, 5, 0.2, RED, x, 1, z + 2.75, 1));
    P.push(box(21, 0.4, 0.4, RED, 0, 5.6, z + 5.4, 1), box(21, 0.3, 0.3, RED, 0, 4.7, z + 2.8, 1), box(21, 0.24, 0.24, GOLD, 0, 5.05, z + 2.82, 1));
    for (const s of [-1, 1]) for (const x of [3.55, 6.1, 8.7]) shoji(2.2, 3.2, s * x, 1.05, z + 2.74, G, W, 4, 5);
    // the middle doors, 1.5 m wide each leaf pair, dark lattice over warm light
    shoji(1.1, 3.0, -0.56, 1.05, z + 2.9, G, W, 3, 6); shoji(1.1, 3.0, 0.56, 1.05, z + 2.9, G, W, 3, 6);
    P.push(box(0.3, 3.5, 0.36, RED, -1.3, 1, z + 2.94), box(0.3, 3.5, 0.36, RED, 1.3, 1, z + 2.94), box(3.4, 0.3, 0.4, RED, 0, 4.3, z + 2.94));
    // a thick straw rope over the doors, with folded paper streamers
    const twist = []; for (let i = 0; i < 34; i++) { const t = i / 33 - 0.5; twist.push(at(S(0.19 * (1 - 1.5 * t * t), 12), i % 2 ? 0xe9cf96 : 0xc9a566, t * 4.2, 4.15 + 1.1 * t * t, z + 3.5, 0.6, 1, 1)); }
    P.push(...twist);
    for (const x of [-1.35, -0.45, 0.45, 1.35]) for (let i = 0; i < 3; i++) P.push(box(0.17, 0.2, 0.02, 0xfffaf4, x + (i % 2 ? 0.07 : -0.03), 3.72 - i * 0.18, z + 3.56 + i * 0.01, 0.2));
    // big red lanterns between the columns
    for (const s of [-1, 1]) for (const x of [3.55, 6.1, 8.7]) { G.push(paper(0.55, 0xb8281c, 0xff5a38).translate(s * x, 4.4, z + 5.4)); P.push(...caps(0.55).map((c) => c.translate(s * x, 4.4, z + 5.4))); }
    K.add(P, lacquer); K.add(W, wood); K.add(G, glowM);
    K.add([...roof(29, 17, 2.6, 1.6, 6, 0, z), ...roof(20, 9.5, 5, 1.6, 9.2, 0, z)], roofM); K.add([box(16, 2.4, 5, CREAM, 0, 7.4, z, 1), ...[-8, -5, -2, 2, 5, 8].map((x) => box(0.3, 2.4, 5.2, RED, x, 7.4, z, 1))], lacquer);
    solid(-15, 15, 0, 1, z - 8.5, z + 8.5); solid(-10.2, 10.2, 0, 9, z - 3, z + 3.2);
    for (const x of [-10, -7.4, -4.8, -2.3, 2.3, 4.8, 7.4, 10]) solid(x - 0.25, x + 0.25, 0, 6, z + 5.15, z + 5.65);
    // two big cats beside the doors, and one 5 cm tall on a shelf between them at eye height, which
    // the reverse lens blows up to fill the picture
    cat(-0.93, 1, z + 3.7, 1.0, -1); cat(0.93, 1, z + 3.7, 1.0, 1);
    for (const x of [-0.93, 0.93]) solid(x - 0.4, x + 0.4, 1, 2.1, z + 3.3, z + 4.1);
    K.add([box(0.2, 0.012, 0.06, 0xc8382a, 0, 1.61, z + 3.0, 0.04), ...[[0.047, 0xffc850, 0], [0.041, 0xe8402a, 0.001], [0.036, 0xffd877, 0.002]].map(([q, c, o]) => cyl(q, q, 0.004, c, 0, 0, 0, 64).rotateX(Math.PI / 2).translate(0, 1.652, z + 2.975 + o))], catM);
    cat(0, 1.622, z + 3.01, 0.046, -1);
  }

  // ---- the jumping course: lacquered columns, each a step taller, with plank decks
  const pil = [], tops = [];
  for (const { x, z, w, top } of COURSE) {
    const h = top - 0.3;
    if (h > 0.8) pil.push(cyl(0.5, 0.5, h - 0.35, RED, x, 0, z, 24), cyl(0.68, 0.72, 0.42, INK, x, 0, z, 24, 0.2), cyl(0.56, 0.56, 0.12, GOLD, x, h * 0.62, z, 24), cyl(0.56, 0.56, 0.12, GOLD, x, h - 0.62, z, 24), lathe([[0.5, 0], [0.6, 0.1], [0.95, 0.32], [1.1, 0.42]], RED, x, h - 0.44, z, 4), box(w * 0.86, 0.12, w * 0.86, INK, x, h - 0.1, z));
    else pil.push(box(w * 0.8, h, w * 0.8, RED, x, 0, z));
    pil.push(...[-1, 1].flatMap((s) => [box(w, 0.3, 0.14, RED, x, h, z + s * (w / 2 - 0.07)), box(0.14, 0.3, w - 0.28, RED, x + s * (w / 2 - 0.07), h, z)]), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(0.22, 0.24, 0.22, GOLD, x + a * (w / 2 - 0.09), h + 0.03, z + b * (w / 2 - 0.09)))));
    tops.push(box(w - 0.26, 0.29, w - 0.26, 0xd9a672, x, h, z));
    solid(x - w / 2, x + w / 2, top - 0.5, top, z - w / 2, z + w / 2); solid(x - 0.6, x + 0.6, 0, top - 0.5, z - 0.6, z + 0.6);
  }
  K.add(pil, lacquer); K.add(tops, K.material(DECK));
  // the lookout: a timber bell tower
  {
    const { x, z, w, deckW, top } = TOWER, P = [];
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) P.push(box(0.4, top - 0.5, 0.4, RED, x + a * 2.6, 0, z + b * 2.6), box(0.5, 0.5, 0.5, INK, x + a * 2.6, 0, z + b * 2.6));
    for (const y of [2.6, 5.6, 8.6]) for (const a of [-1, 1]) P.push(box(w, 0.28, 0.24, RED, x, y, z + a * 2.6), box(0.24, 0.28, w, RED, x + a * 2.6, y, z));
    P.push(box(w + 0.8, 0.4, w + 0.8, STONE, x, 0, z), box(deckW + 0.1, 0.4, deckW + 0.1, RED, x, top - 0.55, z));
    for (const a of [-1, 1]) for (const b of [-1, 1]) P.push(cyl(0.16, 0.16, 3.6, RED, x + a * 2.9, top, z + b * 2.9, 12));
    P.push(lathe([[0.75, 0], [0.7, 0.2], [0.6, 0.9], [0.42, 1.3], [0.001, 1.45]], 0x6f9a86, x, top + 1.9, z, 28));
    K.add(P, lacquer); K.add([box(deckW, 0.12, deckW, 0xd9a672, x, top - 0.12, z)], K.material(DECK)); K.add(roof(9.6, 9.6, 2.6, 1.0, top + 3.6, x, z), roofM);
    K.add([-1, 1].flatMap((a) => [-1, 1].map((b) => paper(0.34, 0xc22c1e, 0xff6a42).translate(x + a * 3.3, top + 2.9, z + b * 3.3))), glowM);
    solid(x - w / 2, x + w / 2, 0, top - 0.5, z - w / 2, z + w / 2); solid(x - deckW / 2, x + deckW / 2, top - 0.5, top, z - deckW / 2, z + deckW / 2);
  }

  // ---- trees. A limb is a tube along a curve, thinner toward its end; a puff is a lumpy ball.
  const c1 = new THREE.Color(), c2 = new THREE.Color();
  function limb(pts, r0, r1, color, n = 8) {
    const cv = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), L = Math.max(3, Math.ceil(cv.getLength() / 0.55)), g = new THREE.TubeGeometry(cv, L, 1, n, false), p = g.attributes.position, m = V(0, 0, 0);
    for (let i = 0; i <= L; i++) { cv.getPointAt(i / L, m); const r = r0 + (r1 - r0) * Math.pow(i / L, 0.8); for (let k = 0; k <= n; k++) { const q = i * (n + 1) + k; p.setXYZ(q, m.x + (p.getX(q) - m.x) * r, m.y + (p.getY(q) - m.y) * r, m.z + (p.getZ(q) - m.z) * r); } }
    return paint(g, color);
  }
  function puff(x, y, z, r, flat, lo, hi, seed, n = 16) {
    const g = new THREE.IcosahedronGeometry(1, n > 12 ? 5 : 4), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
      const k = 1 + 0.13 * Math.sin(X * 4.1 + seed) * Math.sin(Y * 4.7 + seed * 1.7) * Math.sin(Z * 4.3 + seed * 0.6) * 2 + 0.07 * Math.sin(X * 9 + seed * 2) * Math.sin(Z * 8.3 + seed) + 0.05 * Math.sin(Y * 11 + seed);
      p.setXYZ(i, X * k, (Y < 0 ? Y * 0.62 : Y) * k * flat, Z * k);
    }
    // smooth normals: the icosahedron's corners aren't shared, so take them from the ball itself
    const q = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i) / (flat * flat), p.getZ(i)).normalize(); q.setXYZ(i, v.x, v.y, v.z); }
    c1.set(lo); c2.set(hi); const t = new THREE.Color();
    return paint(g, (a, b) => t.copy(c1).lerp(c2, Math.min(1, Math.max(0, b / flat * 0.55 + 0.5)))).scale(r, r, r).translate(x, y, z);
  }
  const leafy = (centers, n, size, colors, out = 1.04) => { // loose petals and tufts around the puffs, so their edges aren't smooth
    const P = [];
    for (let i = 0; i < n; i++) {
      const [x, y, z, r, flat] = centers[i % centers.length], u = rnd() * 2 - 1, a = rnd() * 6.283, s = Math.sqrt(1 - u * u), k = r * (out + 0.16 * rnd());
      const g = new THREE.CircleGeometry(size * (0.7 + 0.7 * rnd()), 5).rotateX(rnd() * 3).rotateY(rnd() * 6);
      P.push(paint(g, colors[i % colors.length]).translate(x + Math.cos(a) * s * k, y + (u < 0 ? u * 0.62 : u) * k * flat, z + Math.sin(a) * s * k));
    }
    return P;
  };
  const bark = K.material(`c *= 0.65 + 0.7 * wfbm(vec2((p.x + p.z) * 4.0, p.y * 6.0));`);
  function cherry(seed) {
    const W = [], C = [], n = 6, H = 3.1 + 0.5 * Math.sin(seed), lean = 0.5 * Math.sin(seed * 2.1);
    W.push(limb([[0, -0.1, 0], [0.15 + lean * 0.2, H * 0.4, 0.1], [lean * 0.7 - 0.1, H * 0.75, -0.1], [lean, H, 0]], 0.36, 0.22, 0x6a4a5a, 10));
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + seed, R = 2.1 + 0.8 * Math.sin(seed * 3 + i * 2.2), y = H + 1.0 + 0.7 * Math.sin(i * 1.9 + seed);
      const x = lean + Math.cos(a) * R, z = Math.sin(a) * R;
      W.push(limb([[lean * 0.9, H * 0.85, 0], [lean + Math.cos(a) * R * 0.45, H + 0.35, Math.sin(a) * R * 0.45], [x, y, z]], 0.19, 0.06, 0x6a4a5a, 7));
      C.push([x, y + 0.35, z, 1.45 + 0.3 * Math.sin(i * 2.7 + seed), 0.78]);
      if (i % 2 === 0) C.push([lean + Math.cos(a + 0.5) * R * 0.6, y + 1.35, Math.sin(a + 0.5) * R * 0.6, 1.35, 0.8]);
      else C.push([x * 1.25, y - 0.45, z * 1.25, 0.8, 0.8]);
    }
    C.push([lean, H + 2.9, 0, 1.45, 0.8]);
    return { W, F: [...C.map(([x, y, z, r, f], i) => puff(x, y, z, r, f, 0xd873ae, 0xffd3e4, seed * 5 + i, r > 1 ? 14 : 10)), ...leafy(C, 760, 0.13, [0xffd9e8, 0xffb9d4, 0xf59ac4])] };
  }
  function pine(seed) {
    const W = [], C = [], b = Math.sin(seed) > 0 ? 1 : -1;
    const T = [[0, -0.1, 0], [0.5 * b, 1.3, 0.1], [-0.35 * b, 2.7, -0.1], [0.45 * b, 4.1, 0.1], [0.05 * b, 5.4, 0]];
    W.push(limb(T, 0.34, 0.1, 0x5e4450, 10));
    [[1.9, 2.0, 0.4, 1.35], [-2.0, 2.9, -0.3, 1.45], [0.5, 2.6, 1.7, 1.1], [1.75, 4.0, -0.5, 1.2], [-0.2, 3.7, -1.6, 1.1], [-1.3, 4.6, 0.5, 1.05], [0.1, 5.6, 0, 1.2]].forEach(([x, y, z, r], i) => {
      C.push([x * b, y, z, r, 0.36]);
      if (i < 6) { const k = Math.min(3, Math.floor(y / 1.36)), [tx, ty, tz] = T[k]; W.push(limb([[tx, ty, tz], [(tx + x * b) / 2, (ty + y) / 2 - 0.05, (tz + z) / 2], [x * b, y - 0.1, z]], 0.13, 0.05, 0x5e4450, 6)); }
    });
    return { W, F: [...C.map(([x, y, z, r, f], i) => puff(x, y, z, r, f, 0x1d4a56, 0x6fae84, seed * 3 + i)), ...leafy(C, 260, 0.09, [0x4f8f78, 0x86bd8c, 0x2f6a66], 1.0)] };
  }
  const nearCourse = (x, z, d) => COURSE.some((c) => Math.hypot(c.x - x, c.z - z) < d) || Math.hypot(TOWER.x - x, TOWER.z - z) < d + 3;
  const cherries = [[], [], []], pines = [[], []], rocks = [], shrubs = [];
  for (let j = 0; j < ISLES; j++) for (const s of [-1, 1]) {
    const i = isle(j, s), busy = s > 0 && i.z < 1 && i.z > -62, a0 = rnd() * 6.3;
    const put = (a, r) => ({ x: i.x + Math.sin(a) * r * i.r, z: i.z + Math.cos(a) * r * i.r });
    if (!busy) {
      if ((j + (s > 0 ? 1 : 0)) % 3 === 1) pines[j % 2].push({ x: i.x, z: i.z, s: 0.9 + rnd() * 0.25, r: rnd() * 6.3 });
      else cherries[(j * 2 + (s > 0 ? 1 : 0)) % 3].push({ x: i.x, z: i.z, s: 0.95 + rnd() * 0.3, r: rnd() * 6.3 });
      solid(i.x - 0.4, i.x + 0.4, 0, 3.2, i.z - 0.4, i.z + 0.4);
    }
    for (let q = 0; q < 3; q++) { const p = put(a0 + q * 0.8, 0.62), k = [0.85, 0.5, 0.36][q]; if (!nearCourse(p.x, p.z, 1.9)) rocks.push({ ...p, s: [k, k * (1.5 - q * 0.35), k * 0.8], r: rnd() * 6 }); }
    for (let q = 0; q < 2; q++) { const p = put(a0 + 2.6 + q * 1.1, 0.6), k = 0.5 + 0.28 * rnd(); if (!nearCourse(p.x, p.z, 2)) shrubs.push({ ...p, s: k, r: rnd() * 6 }); }
  }
  // more cherry trees behind the tea houses, and on the far side of the course
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, z = 34 - i * 9.6 + rnd() * 3, x = s < 0 ? -32 - rnd() * 5 : (z < 0 && z > -66 ? 44 : 33) + rnd() * 5; cherries[i % 3].push({ x, z, s: 1.25 + rnd() * 0.5, r: rnd() * 6.3 }); }
  const bloom = K.material(BLOOM, DBL), needle = K.material(PINE, DBL);
  cherries.forEach((l, i) => { const t = cherry(i * 2.3 + 1); K.add(t.W, bark, l); K.add(t.F, bloom, l); });
  pines.forEach((l, i) => { const t = pine(i * 3.1 + 1); K.add(t.W, bark, l); K.add(t.F, needle, l); });
  { const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.16 * Math.sin(p.getX(i) * 3 + 1) * Math.sin(p.getY(i) * 3.7) + 0.1 * Math.sin(p.getZ(i) * 5 + 2); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); K.add([paint(g, 0x8f8cb0)], rock, rocks); }
  // clipped azaleas, dotted with flowers
  K.add([puff(0, 0.35, 0, 1, 0.8, 0x23565a, 0x5c9a72, 3), ...leafy([[0, 0.35, 0, 1, 0.8]], 90, 0.075, [0xff8fc0, 0xffc2dc, 0xf56aa8], 1.0)], needle, shrubs);

  // ---- bamboo groves beyond the houses: jointed canes with thin hanging leaves
  {
    const P = [], canes = [];
    const pipe = (r1, r0, h, c, x, y) => paint(new THREE.CylinderGeometry(r1, r0, h, 5, 1, true), c).translate(x, y + h / 2, 0);
    for (let i = 0; i < 8; i++) { const y = i * 1.7, x = 0.0035 * y * y, r = 0.075 * (1 - i / 13); P.push(pipe(r, r * 1.04, 1.7, i % 2 ? 0x7fae78 : 0x8fbc80, x, y), pipe(r * 1.35, r * 1.35, 0.06, 0xc8dca0, x, y)); }
    for (let i = 0; i < 90; i++) { const y = 5 + rnd() * 8.6, a = rnd() * 6.3, R = 0.3 + rnd() * 1.1 * (1.2 - Math.abs(y - 9) / 6), g = new THREE.PlaneGeometry(0.13, 0.8, 1, 1), p = g.attributes.position; p.setX(0, 0); p.setX(1, 0); g.rotateX(0.5 + rnd() * 0.6).rotateY(a); P.push(paint(g, [0x4f8c74, 0x78b083, 0xa3cc8c][i % 3]).translate(0.0035 * y * y + Math.sin(a) * R, y, Math.cos(a) * R)); }
    for (let i = 0; i < 620; i++) { const s = rnd() < 0.5 ? -1 : 1, z = 46 - rnd() * 290, in0 = s < 0 ? 40 : z < 2 && z > -68 ? 52 : 41; canes.push({ x: s * (in0 + rnd() * 16), z, s: [1, 0.85 + rnd() * 0.45, 1], r: rnd() * 6.3 }); }
    for (let i = 0; i < 160; i++) canes.push({ x: (rnd() - 0.5) * 84, z: END - 14 - rnd() * 16, s: [1, 0.9 + rnd() * 0.5, 1], r: rnd() * 6.3 });
    K.add(P, K.material("", DBL), canes);
  }

  // ---- petals drifting down around you
  const N = 160, petal = new THREE.CircleGeometry(0.035, 5); petal.scale(1, 0.65, 1);
  const fall = new THREE.InstancedMesh(petal, lensify(new THREE.MeshBasicMaterial({ color: 0xffc4dc, side: THREE.DoubleSide })), N), seeds = Array.from({ length: N }, () => [rnd() * 26, rnd() * 7, rnd() * 26, rnd() * 6.3, 0.5 + rnd() * 0.6]);
  scene.add(fall);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one3 = V(1, 1, 1), at3 = V(0, 0, 0), wrap = (v, c, w) => c + ((v - c) % w + 1.5 * w) % w - w / 2;
  return (pos) => {
    const t = performance.now() / 1000;
    for (const { a, off } of arms) a.rotation.x = 0.28 + 0.42 * Math.sin(t * 3.4 + off);
    seeds.forEach(([x, y, z, r, v], i) => {
      at3.set(wrap(x + t * 0.35 + 0.5 * Math.sin(t * v + r), pos.x, 26), ((y - t * v * 0.55) % 7 + 7) % 7, wrap(z + 0.5 * Math.cos(t * v * 0.8 + r), pos.z, 26));
      M.compose(at3, Q.setFromEuler(E.set(t * v * 1.7 + r, r + t * 0.6, t * v)), one3); fall.setMatrixAt(i, M);
    });
    fall.instanceMatrix.needsUpdate = true;
  };
}
