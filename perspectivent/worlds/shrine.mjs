// A shrine path at dusk: red gates one after another down a stone path, lanterns, tall cedars in
// the mist, a pagoda and mountains.
import { NOISE, FLAT, kit } from "./kit.mjs";

export const fogColor = 0x9a8fb4;
export const hemi = [0x9fb0ea, 0x3d3a52, 2.0];
export const sun = [0xffb59a, 1.5];
export const sunDir = [-0.75, 0.55, -0.35];
export const rayColor = 0xffd23f;
export const rounds = [];
export const start = [0, 0, 16];
const LAMP_Z0 = 9, LAMP_GAP = 9, LAMP_N = 14, LAMP_X = 2.15;

export const glsl = NOISE + /* glsl */`
#define L3(r,g,b) pow(vec3(r,g,b)/255.0, vec3(2.2))
const vec3 wLit = vec3(0.95, 0.95, 1.2);
vec3 wHaze(vec3 d) { return mix(L3(176.0,152.0,186.0), L3(84.0,88.0,128.0), smoothstep(0.0, 0.4, -d.y)); }
float wHazeAmt(vec3 p, vec3 eye) {
  float r = length(p.xz - eye.xz);
  float low = exp(-max(p.y, 0.0) / 26.0); // the mist lies low
  return max((1.0 - exp(-max(r - 6.0, 0.0) / 210.0)) * mix(0.45, 0.94, low), smoothstep(700.0, 1800.0, r));
}
// the lanterns' light: they stand at even steps along the path, so the nearest few are known
vec3 wGlow(vec3 p, vec3 n) {
  if (abs(p.x) > 14.0) return vec3(0.0);
  float k = clamp(floor((${LAMP_Z0.toFixed(1)} - p.z) / ${LAMP_GAP.toFixed(1)} + 0.5), 0.0, ${(LAMP_N - 1).toFixed(1)});
  float s = 0.0;
  for (float i = -1.0; i < 1.5; i += 1.0) {
    float q = k + i; if (q < 0.0 || q > ${(LAMP_N - 1).toFixed(1)}) continue;
    for (float sx = -1.0; sx < 1.5; sx += 2.0) {
      vec3 l = vec3(sx * ${LAMP_X.toFixed(2)}, 1.12, ${LAMP_Z0.toFixed(1)} - q * ${LAMP_GAP.toFixed(1)}) - p;
      float r2 = dot(l, l); s += (0.35 + 0.65 * max(0.0, dot(n, l) / sqrt(r2 + 0.01))) / (0.35 + r2);
    }
  }
  return vec3(1.0, 0.52, 0.2) * s * 1.7;
}
vec3 wSky(vec3 d) {
  float e = d.y;
  if (e < 0.0) return wHaze(d);
  vec3 c = mix(L3(246.0,176.0,150.0), L3(178.0,142.0,186.0), smoothstep(0.03, 0.2, e));
  c = mix(c, L3(82.0,90.0,158.0), smoothstep(0.14, 0.42, e));
  c = mix(c, L3(26.0,32.0,82.0), smoothstep(0.36, 0.95, e));
  vec2 q = d.xz / (e + 0.1);
  c = mix(c, L3(232.0,160.0,168.0), 0.5 * smoothstep(0.55, 0.78, wfbm(q * vec2(0.4, 1.7) + 8.0)) * smoothstep(0.05, 0.15, e) * (1.0 - smoothstep(0.35, 0.7, e)));
  // the moon
  vec3 md = normalize(vec3(0.045, 0.27, -1.0));
  float m = acos(clamp(dot(d, md), -1.0, 1.0)), w = max(fwidth(m), 1e-4);
  c += vec3(0.30, 0.26, 0.24) * exp(-m * 11.0);
  vec3 moon = L3(255.0,242.0,220.0) * (0.86 + 0.2 * wfbm((d.xy - md.xy) * 26.0));
  c = mix(c, moon, 1.0 - smoothstep(0.062 - w, 0.062 + w, m));
  // three ridges of mountains, each paler with distance
  vec2 a = normalize(d.xz); float ew = max(fwidth(e), 1e-4);
  float peak = 0.30 * exp(-pow(length(a - normalize(vec2(0.245, -1.0))) * 3.0, 1.15)); // one tall cone
  float h0 = max(peak, 0.05 + 0.03 * wfbm(a * 5.0 + 4.0)), h1 = 0.03 + 0.12 * wfbm(a * 3.3 + 1.0), h2 = 0.0 + 0.10 * wfbm(a * 5.9 + 7.0);
  vec3 mist = L3(196.0,164.0,188.0);
  vec3 far = mix(mist, L3(120.0,118.0,176.0), smoothstep(0.0, 0.2, e));
  far = mix(far, L3(250.0,226.0,230.0), smoothstep(0.205, 0.225, e + 0.02 * wfbm(a * 40.0) * 1.5 - 0.01)); // snow on the cone
  c = mix(c, far, 1.0 - smoothstep(h0 - ew, h0 + ew, e));
  c = mix(c, mix(mist, L3(92.0,94.0,150.0), smoothstep(0.0, 0.1, e)), 1.0 - smoothstep(h1 - ew, h1 + ew, e));
  c = mix(c, mix(L3(176.0,152.0,186.0), L3(66.0,72.0,122.0), smoothstep(0.0, 0.085, e)), 1.0 - smoothstep(h2 - ew, h2 + ew, e));
  return c;
}
vec3 wGround(vec2 p) {
  float far = clamp(1.0 - length(fwidth(p)) * 0.6, 0.0, 1.0);
  // moss, with patches of fallen needles
  vec3 c = mix(L3(66.0,92.0,70.0), L3(98.0,120.0,78.0), smoothstep(0.3, 0.7, wfbm(p * 0.35)));
  c = mix(c, L3(110.0,86.0,76.0), 0.6 * smoothstep(0.55, 0.75, wfbm(p * 0.16 + 9.0)));
  c *= 1.0 + far * 0.7 * (wfbm(p * 3.0) - 0.5);
  float on = step(p.y, 34.0) * step(-119.0, p.y);
  // the path: long slabs, two side by side, joints staggered, in a border of small stones
  float side = step(0.0, p.x), row = floor((p.y + side * 0.7) / 1.4);
  vec3 slab = L3(158.0,156.0,170.0) * (0.86 + 0.28 * wh(vec2(row, side * 7.0 + 3.0))) * (1.0 + far * 0.3 * (wfbm(p * 2.2) - 0.5));
  slab *= 1.0 - 0.55 * max(wjoint(p.y + side * 0.7, 1.4, 0.05), wline(p.x, 0.05));
  vec3 peb = L3(112.0,110.0,126.0) * (1.0 + far * 0.7 * (wh(floor(p * 9.0)) - 0.5));
  float ax = abs(p.x), fw = max(fwidth(p.x), 1e-4);
  c = mix(c, peb, on * (1.0 - smoothstep(1.75 - fw, 1.75 + fw, ax)));
  c = mix(c, slab, on * (1.0 - smoothstep(1.2 - fw, 1.2 + fw, ax)));
  return c;
}
` + FLAT;

const WOOD = `float u = abs(n.x) > abs(n.z) ? p.z : p.x; c *= 0.85 + 0.3 * wfbm(vec2(u * 7.0, p.y * 0.8));`;
const ROCK = `c *= 0.72 + 0.56 * wfbm(vec2(p.x + p.z * 1.3, p.y * 1.4) * 1.5); c = mix(c, c * vec3(0.62, 0.9, 0.55), smoothstep(0.45, 0.7, wfbm(p.xz * 0.9 + p.y * 0.5)));`;
const LACQ = `c *= 0.92 + 0.16 * wfbm(vec2(p.x * 3.0 + p.z * 5.0, p.y * 0.9));`;

const lensifyGlow = ({ THREE, lensify }) => lensify(new THREE.MeshBasicMaterial({ vertexColors: true }));

export function build(ctx) {
  const { THREE, colliders, mulberry, COURSE, TOWER, scene } = ctx;
  const K = kit(ctx), { box, cyl, lathe } = K;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const solid = (x0, x1, y0, y1, z0, z1) => colliders.push({ min: V(x0, y0, z0), max: V(x1, y1, z1) });
  const lacquer = K.material(LACQ), wood = K.material(WOOD), rock = K.material(ROCK), plain = K.material(""), roofM = K.material(
    `float u = abs(n.x) > abs(n.z) ? p.z : p.x; c *= 0.8 + 0.35 * abs(sin(u * 11.0)) * clamp(1.0 - fwidth(u) * 4.0, 0.0, 1.0);`, { side: THREE.DoubleSide });
  const RED = 0xe0452a, INK = 0x2b2430, GOLD = 0xe0b050;

  // one gate: posts 3.1 m apart, 3.3 m tall
  const bend = (g, k, tilt = 0) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + k * p.getX(i) ** 2 + tilt * Math.abs(p.getX(i))); g.computeVertexNormals(); return g; };
  const gate = [
    ...[-1.55, 1.55].flatMap((x) => [cyl(0.13, 0.15, 3.0, RED, x, 0, 0, 16, 0.3), cyl(0.19, 0.2, 0.36, INK, x, 0, 0, 16, 0.2)]),
    box(3.9, 0.2, 0.12, RED, 0, 2.3, 0, 0.25), box(0.2, 0.34, 0.1, RED, 0, 2.5, 0, 0.2),
    bend(box(4.3, 0.2, 0.24, RED, 0, 2.84, 0, 0.2), 0.022), bend(box(4.7, 0.13, 0.34, INK, 0, 3.04, 0, 0.2), 0.022),
  ];
  const gates = [];
  for (let i = 0; i < 34; i++) gates.push({ z: -3 - i * 3.2 });
  K.add(gate, lacquer, gates);
  for (const { z } of gates) for (const x of [-1.55, 1.55]) solid(x - 0.15, x + 0.15, 0, 3, z - 0.15, z + 0.15);
  // a pair of paper lanterns under every other gate, off to the sides so the view down the middle is clear
  const hang = gates.filter((_, i) => i % 2 === 0).flatMap((g) => [-0.95, 0.95].map((x) => ({ ...g, x })));
  K.add([K.paint(new THREE.SphereGeometry(0.2, 24, 18).scale(1, 1.08, 1), (x, y) => (Math.abs(Math.sin(y * 62)) < 0.22 ? 0xe89a58 : 0xffd9a0)).translate(0, 2.03, 0)], lensifyGlow(ctx), hang).castShadow = false;
  K.add([cyl(0.09, 0.09, 0.05, INK, 0, 1.79, 0, 16), cyl(0.09, 0.09, 0.05, INK, 0, 2.22, 0, 16)], plain, hang);
  // the big gate at the entrance, with its name board
  K.add(gate, lacquer, [{ z: 5, s: 2.7 }]);
  for (const x of [-4.2, 4.2]) solid(x - 0.45, x + 0.45, 0, 8, 4.5, 5.5);

  // stone lanterns on both sides of the path, lit
  const sq = (w, h, y, c) => box(w, h, w, c, 0, y, 0, 0.12);
  const ST = 0xa3a2b4;
  const pyramid = K.paint(ctx.fine(new THREE.ConeGeometry(0.46, 0.3, 4, 3).rotateY(Math.PI / 4), 0.2), ST).translate(0, 1.5, 0);
  const lamp = [sq(0.5, 0.14, 0, ST), cyl(0.11, 0.14, 0.66, ST, 0, 0.14, 0, 12, 0.2), sq(0.44, 0.1, 0.8, ST), sq(0.4, 0.05, 1.3, ST), pyramid,
    K.paint(new THREE.SphereGeometry(0.07, 12, 8), ST).translate(0, 1.7, 0),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(0.05, 0.42, 0.05, ST, a * 0.15, 0.9, b * 0.15, 0.2)))];
  const lamps = [];
  for (let i = 0; i < LAMP_N; i++) for (const x of [-LAMP_X, LAMP_X]) { lamps.push({ x, z: LAMP_Z0 - i * LAMP_GAP }); solid(x - 0.22, x + 0.22, 0, 1.6, LAMP_Z0 - i * LAMP_GAP - 0.22, LAMP_Z0 - i * LAMP_GAP + 0.22); }
  K.add(lamp, rock, lamps);
  K.add([box(0.27, 0.38, 0.27, 0xffffff, 0, 0.91, 0, 0.1)], K.light(0xffd08a), lamps).castShadow = false;

  // a square roof with corners that sweep up
  function roof(w, h, lift, y, x = 0, z = 0, color = 0x4a4c66) {
    const g = new THREE.PlaneGeometry(2, 2, 36, 36).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getZ(i), r = Math.max(Math.abs(u), Math.abs(v));
      p.setXYZ(i, u * w / 2, h * Math.pow(1 - r, 1.35) + lift * Math.pow(Math.abs(u * v), 2.5), v * w / 2);
    }
    g.computeVertexNormals();
    const under = new THREE.PlaneGeometry(2, 2, 24, 24).rotateX(Math.PI / 2), q = under.attributes.position;
    for (let i = 0; i < q.count; i++) { const u = q.getX(i), v = q.getZ(i); q.setXYZ(i, u * w / 2 * 0.985, -0.16 + lift * Math.pow(Math.abs(u * v), 2.5), v * w / 2 * 0.985); }
    under.computeVertexNormals();
    return [K.paint(g, color).translate(x, y, z), K.paint(under, 0x8e3b2a).translate(x, y, z)];
  }
  // the pagoda
  function pagoda(x, z, k) {
    const walls = [box(9.4 * k, 1 * k, 9.4 * k, 0x8d8b9c, x, 0, z)], roofs = [], glow = [];
    let y = 1 * k, w = 6.4 * k;
    for (let i = 0; i < 5; i++) {
      const h = (i ? 2.5 : 3.6) * k;
      walls.push(box(w, h, w, 0xe9dcd0, x, y, z));
      for (const a of [-1, -0.34, 0.34, 1]) { walls.push(box(0.26 * k, h, w + 0.16 * k, RED, x + a * (w / 2 - 0.1 * k), y, z)); walls.push(box(w + 0.16 * k, h, 0.26 * k, RED, x, y, z + a * (w / 2 - 0.1 * k))); }
      walls.push(box(w + 0.9 * k, 0.24 * k, w + 0.9 * k, RED, x, y, z));
      const d = w + 0.24 * k, gw = w * 0.26, gh = h * 0.42, gy = y + h * 0.26;
      for (const turn of [0, 1]) {
        const put = (list, bw, bh, bd, c, u, by) => list.push(turn ? box(bd, bh, bw, c, x, by, z + u) : box(bw, bh, bd, c, x + u, by, z));
        for (const sx of i ? [-0.26, 0.26] : [-0.3, 0.3]) {
          put(glow, gw, gh, d, 0xffffff, sx * w, gy);
          for (const b of [-0.5, -0.25, 0, 0.25, 0.5]) put(walls, 0.07 * k, gh, d + 0.08 * k, 0x3a2024, sx * w + b * gw, gy);
          for (const b of [0, 0.5, 1]) put(walls, gw, 0.07 * k, d + 0.08 * k, 0x3a2024, sx * w, gy + b * gh);
        }
        // a door in the middle downstairs, and a dark band of brackets under every roof
        if (!i) { put(walls, 1.5 * k, h * 0.72, d + 0.06 * k, 0x3a2024, 0, y); put(walls, 0.06 * k, h * 0.72, d + 0.12 * k, GOLD, 0, y); }
        put(walls, w + 0.3 * k, 0.3 * k, d + 0.1 * k, INK, 0, y + h * 0.8);
        for (let b = -3; b <= 3; b++) put(walls, 0.24 * k, 0.34 * k, d + 1.1 * k, 0xb8402c, b * w / 6.4, y + h * 0.88);
      }
      roofs.push(...roof(w + 5 * k, 1.7 * k, 0.9 * k, y + h, x, z));
      y += h + 1.1 * k; w *= 0.88;
    }
    walls.push(cyl(0.1 * k, 0.16 * k, 6.4 * k, GOLD, x, y - 0.2 * k, z, 12));
    for (let i = 0; i < 7; i++) walls.push(cyl((0.55 - i * 0.04) * k, (0.55 - i * 0.04) * k, 0.12 * k, GOLD, x, y + (1.2 + i * 0.5) * k, z, 20));
    K.add(walls, lacquer); K.add(roofs, roofM); K.add(glow, K.light(0xffbe78));
    solid(x - 4.7 * k, x + 4.7 * k, 0, 1 * k, z - 4.7 * k, z + 4.7 * k); solid(x - 3.2 * k, x + 3.2 * k, 0, 20, z - 3.2 * k, z + 3.2 * k);
  }
  pagoda(-17, -72, 1.05);

  // the shrine at the end of the path
  {
    const z = -124, P = [box(16, 0.5, 11, 0x8d8b9c, 0, 0, z), box(14, 0.5, 9, 0x8d8b9c, 0, 0.5, z), box(10, 4.4, 6, 0xe9dcd0, 0, 1, z)];
    for (const x of [-5, -3, -1.3, 1.3, 3, 5]) P.push(cyl(0.17, 0.17, 4.4, RED, x, 1, z + 4, 14));
    P.push(box(10.6, 0.3, 0.3, RED, 0, 5, z + 4), box(3, 0.2, 0.3, RED, 0, 3.9, z + 3.1));
    K.add(P, lacquer);
    K.add([box(2.2, 2.6, 0.1, 0xffffff, 0, 1.1, z + 3.04)], K.light(0xffc27c));
    K.add([box(0.07, 2.6, 0.1, 0x6b2d20, 0, 1.1, z + 3.1), box(2.2, 0.07, 0.1, 0x6b2d20, 0, 2.3, z + 3.1), ...[-0.55, 0.55].map((x) => box(0.05, 2.6, 0.1, 0x6b2d20, x, 1.1, z + 3.1))], wood);
    // a china cat 10 cm tall on a shelf on the doors, at eye height: reverse blows up whatever is at the far end
    const C = 0xf4ece4, f = z + 3.2, tip = (x, c, r, h) => K.paint(new THREE.ConeGeometry(r, h, 16), c).translate(x, 1.7, f);
    K.add([box(0.24, 0.012, 0.09, 0xb8402c, 0, 1.588, f, 0.04), K.paint(new THREE.SphereGeometry(0.027, 28, 18).scale(1, 1.05, 0.9), C).translate(0, 1.627, f),
      K.paint(new THREE.SphereGeometry(0.024, 28, 18).scale(1.12, 0.92, 0.95), C).translate(0, 1.672, f), tip(-0.016, C, 0.01, 0.022), tip(0.016, 0xd98a4a, 0.01, 0.022),
      K.paint(new THREE.TorusGeometry(0.02, 0.004, 10, 32).rotateX(Math.PI / 2), RED).translate(0, 1.652, f), K.ball(0.006, GOLD, 0, 1.648, f + 0.021, 14),
      ...[-1, 1].flatMap((s) => [K.paint(new THREE.SphereGeometry(0.0032, 12, 8).scale(1, 1.5, 0.6), INK).translate(s * 0.0095, 1.675, f + 0.0215), K.ball(0.0085, C, s * 0.012, 1.602, f + 0.02, 14)]),
      K.ball(0.0025, 0xd9705c, 0, 1.669, f + 0.023, 10), K.paint(new THREE.CapsuleGeometry(0.008, 0.03, 6, 14), C).translate(0.029, 1.655, f + 0.005)], K.material("c *= vec3(2.7, 2.1, 1.55);"));
    K.add(roof(17, 5, 1.2, 5.4, 0, z), roofM);
    solid(-5, 5, 0, 6, z - 3, z + 3);
  }

  // the jumping course: rough stone pillars with flat mossy tops
  const rnd = mulberry(8), pil = [], tops = [];
  for (const { x, z, w, top } of COURSE) {
    const g = new THREE.CylinderGeometry(w * 0.44, w * 0.5, top - 0.3, 9, Math.ceil(top * 2)), p = g.attributes.position, ph = rnd() * 9;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + 0.09 * Math.sin(a * 3 + ph + p.getY(i) * 0.9) + 0.05 * Math.sin(p.getY(i) * 2.3 + ph); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    const n = g.toNonIndexed(); n.computeVertexNormals();
    pil.push(K.paint(n, 0x8c8a9e).translate(x, (top - 0.3) / 2, z));
    tops.push(box(w, 0.3, w, 0x7f9a5c, x, top - 0.3, z)); solid(x - w / 2, x + w / 2, top - 0.5, top, z - w / 2, z + w / 2);
    solid(x - 1, x + 1, 0, top - 0.5, z - 1, z + 1);
  }
  K.add(pil, rock); K.add(tops, K.material(`c *= 0.62 + 0.76 * wfbm(p.xz * 2.5 + p.y); c = mix(c, vec3(0.2, 0.19, 0.25) * (0.7 + 0.6 * wfbm(p.xz * 5.0)), smoothstep(0.5, 0.62, wfbm(p.xz * 1.3 + p.y * 3.0))); if (n.y < 0.7) c *= 0.8;`));
  // the lookout: a timber bell tower
  {
    const { x, z, w, deckW, top } = TOWER, P = [];
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) P.push(box(0.4, top - 0.5, 0.4, RED, x + a * 2.6, 0, z + b * 2.6));
    for (const y of [2.6, 5.6, 8.6]) for (const a of [-1, 0, 1]) P.push(box(w, 0.28, 0.24, RED, x, y, z + a * 2.6), box(0.24, 0.28, w, RED, x + a * 2.6, y, z));
    P.push(box(w + 0.8, 0.5, w + 0.8, 0x8d8b9c, x, 0, z), box(deckW, 0.5, deckW, 0xb98a62, x, top - 0.5, z));
    for (const a of [-1, 1]) for (const b of [-1, 1]) P.push(cyl(0.16, 0.16, 3.6, RED, x + a * 2.9, top, z + b * 2.9, 12));
    P.push(lathe([[0.75, 0], [0.7, 0.2], [0.6, 0.9], [0.42, 1.3], [0.001, 1.45]], 0x5d7a6e, x, top + 1.9, z, 28));
    K.add(P, lacquer); K.add(roof(9.6, 2.6, 0.8, top + 3.6, x, z), roofM);
    solid(x - w / 2, x + w / 2, 0, top - 0.5, z - w / 2, z + w / 2); solid(x - deckW / 2, x + deckW / 2, top - 0.5, top, z - deckW / 2, z + deckW / 2);
  }

  // cedars: straight trunks, in the mist
  const trees = [];
  const clear = (x, z) => (x > 4 && x < 44 && z < 4 && z > -64) || (Math.abs(x + 17) < 12 && Math.abs(z + 72) < 13) || (Math.abs(x) < 14 && z < -100 && z > -142);
  for (let i = 0; i < 520; i++) {
    const s = rnd() < 0.5 ? -1 : 1, x = s * (8.5 + Math.pow(rnd(), 1.4) * 110), z = 40 - rnd() * 330;
    if (!clear(x, z) && !(x < -6 && x > -30 && z > -66 && z < 2) && !(Math.abs(x) < 24 && z > -12)) { const k = 0.8 + rnd() * 0.6; trees.push({ x, z, s: [k, k * (0.9 + rnd() * 0.3), k], r: rnd() * 6 }); }
  }
  // Three shapes of cedar. A tier is a cone whose rim is pulled in and out and up and down, so it
  // ends in ragged, drooping branch tips.
  const bark = K.material(`c *= 0.65 + 0.7 * wfbm(vec2(atan(n.x, n.z) * 5.0, p.y * 0.4));`);
  const needles = K.material(`c *= 0.6 + 0.8 * wfbm(vec2(p.x * 1.3 + p.z, p.y * 1.6) * 1.5);`, { side: THREE.DoubleSide });
  const trunk = () => lathe(Array.from({ length: 40 }, (_, i) => [0.52 * Math.pow(1 - i / 41, 0.55) + (i < 2 ? 0.25 - i * 0.12 : 0), i * 0.62]), 0x6d5560, 0, 0, 0, 10);
  const tint = new THREE.Color(), dk = new THREE.Color(0x24443f), lt = new THREE.Color(0x517a60);
  function tier(r, h, y, dx, dz, seed) {
    const g = new THREE.ConeGeometry(1, 1, 20, 3, true), p = g.attributes.position, shade = [];
    for (let i = 0; i < p.count; i++) {
      const t = 0.5 - p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i)); // t: 0 at the tip, 1 at the rim
      const k = Math.round((a / (2 * Math.PI) + 0.5) * 20) % 20, odd = k % 2;
      const j = Math.sin(k * 12.9898 + seed * 78.233) * 43758.5453, rnd1 = j - Math.floor(j);
      const out = r * (0.12 * t + 0.88 * Math.pow(t, 1.25)) * (1 + t * t * ((odd ? 0.14 : -0.2) + (rnd1 - 0.5) * 0.36));
      p.setXYZ(i, Math.sin(a) * out + dx, y + h * (1 - t) - t * t * t * (0.35 + 0.9 * rnd1 + (odd ? 0.45 : 0)), Math.cos(a) * out + dz);
      shade.push(t);
    }
    g.computeVertexNormals();
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { tint.copy(dk).lerp(lt, Math.pow(shade[i], 1.6)); col.set([tint.r, tint.g, tint.b], 3 * i); }
    const out = g.toNonIndexed(); out.deleteAttribute("uv");
    const src = g.index.array, c2 = new Float32Array(src.length * 3);
    for (let i = 0; i < src.length; i++) for (let q = 0; q < 3; q++) c2[3 * i + q] = col[3 * src[i] + q];
    out.setAttribute("color", new THREE.BufferAttribute(c2, 3));
    return out;
  }
  function cedar(base, R, seed) {
    const parts = []; let y = base, i = 0;
    while (y < 25) {
      const u = (y - base) / (26.5 - base), r = R * Math.pow(1 - u, 0.8) * (0.86 + 0.28 * rnd()) + 0.25;
      parts.push(tier(r, 2.6 + rnd() * 0.9, y, (rnd() - 0.5) * 0.5 * (1 - u), (rnd() - 0.5) * 0.5 * (1 - u), seed + i));
      y += 0.95 + rnd() * 0.75; i++;
    }
    return parts;
  }
  const kinds = [cedar(9, 2.5, 1), cedar(6, 2.8, 40), cedar(12, 2.2, 80)], groups = [[], [], []], young = [];
  trees.forEach((t, i) => {
    groups[i % 3].push(t);
    if (i % 4 === 0) { const x = t.x + (rnd() - 0.5) * 7, z = t.z + (rnd() - 0.5) * 7, k = 0.22 + rnd() * 0.2;
      if (Math.abs(x) > 7 && !clear(x, z)) young.push({ x, z, s: [k * 1.5, k, k * 1.5], r: rnd() * 6 }); }
  });
  K.add([trunk()], bark, trees);
  kinds.forEach((k, i) => K.add(k, needles, groups[i]));
  K.add(cedar(0.8, 3.2, 120), needles, young);
  // ferns at the feet of the trunks nearest the path
  const frond = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 2 * Math.PI, g = new THREE.PlaneGeometry(0.2, 1, 2, 5).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let v = 0; v < p.count; v++) { const t = p.getZ(v) + 0.5; p.setXYZ(v, p.getX(v) * (1.15 - t), 0.5 * Math.sin(t * 2.5), t * 0.85); }
    g.computeVertexNormals(); frond.push(K.paint(g, (x, y, z) => (z > 0.5 ? 0x7fa25e : 0x4d7a4c)).rotateY(a));
  }
  const ferns = [];
  for (const t of trees) if (Math.abs(t.x) < 34) for (let i = 0; i < 4; i++) { const a = rnd() * 6.3, r = 0.8 + rnd() * 0.9; ferns.push({ x: t.x + Math.sin(a) * r, z: t.z + Math.cos(a) * r, s: 0.7 + rnd() * 0.8, r: a }); }
  K.add(frond, K.material("", { side: THREE.DoubleSide }), ferns);
}
