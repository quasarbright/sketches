// An Italian square in late afternoon: a checkered pavement, a long arcade, an avenue of stone
// balls and a round domed temple, the kind of place perspective drawing was invented on.
import { NOISE, FLAT, kit } from "./kit.mjs";

export const fogColor = 0xe9d3a4;
export const hemi = [0xbfe0dc, 0xb98a58, 1.55];
export const sun = [0xffd9a0, 3.1];
export const sunDir = [0.8, 0.62, 0.5];
export const rayColor = 0x1b2447;
export const rounds = []; // round posts you slide around
export const start = [0, 0, 16];

export const glsl = NOISE + /* glsl */`
#define L3(r,g,b) pow(vec3(r,g,b)/255.0, vec3(2.2))
const vec3 wLit = vec3(1.25, 1.1, 0.9);
vec3 wHaze(vec3 d) { return mix(L3(238.0,212.0,160.0), L3(206.0,150.0,96.0), smoothstep(0.0, 0.5, -d.y)); }
float wHazeAmt(vec3 p, vec3 eye) { float r = length(p.xz - eye.xz); return max(0.92 * (1.0 - exp(-r / 1100.0)), smoothstep(1800.0, 3600.0, r)); }
vec3 wGlow(vec3 p, vec3 n) { return vec3(0.0); }
vec3 wSky(vec3 d) {
  float e = d.y;
  if (e < 0.0) return wHaze(d);
  vec3 c = mix(L3(238.0,212.0,160.0), L3(158.0,200.0,184.0), smoothstep(0.0, 0.2, e));
  c = mix(c, L3(38.0,122.0,138.0), smoothstep(0.12, 0.62, e));
  c = mix(c, L3(14.0,72.0,98.0), smoothstep(0.55, 1.0, e));
  // long thin clouds, lit from the right
  vec2 q = d.xz / (e + 0.09);
  float n = wfbm(q * vec2(0.55, 1.9) + 3.0);
  float cl = smoothstep(0.56, 0.74, n) * smoothstep(0.02, 0.12, e) * (1.0 - smoothstep(0.5, 0.9, e));
  c = mix(c, L3(255.0,236.0,204.0), cl * 0.75);
  // far hills, painted by direction since they're too far for any lens to bring closer
  vec2 a = normalize(d.xz);
  float h1 = 0.052 + 0.045 * wfbm(a * 3.1 + 11.0), h2 = 0.018 + 0.05 * wfbm(a * 4.7 + 2.0);
  float w = max(fwidth(e), 1e-4);
  c = mix(c, mix(L3(226.0,205.0,160.0), L3(120.0,160.0,156.0), smoothstep(0.0, 0.09, e)), 1.0 - smoothstep(h1 - w, h1 + w, e));
  c = mix(c, mix(L3(232.0,206.0,154.0), L3(108.0,132.0,104.0), smoothstep(-0.005, 0.06, e)), 1.0 - smoothstep(h2 - w, h2 + w, e));
  return c;
}
float wcheck(vec2 p, float s) { // checkers averaged over the pixel, so far ones fade to flat
  vec2 q = p / s, w = max(fwidth(q), 1e-4);
  vec2 i = 2.0 * (abs(fract((q - 0.5 * w) * 0.5) - 0.5) - abs(fract((q + 0.5 * w) * 0.5) - 0.5)) / w;
  return 0.5 - 0.5 * i.x * i.y;
}
vec3 wGround(vec2 p) {
  vec3 pale = L3(236.0,220.0,190.0), rose = L3(196.0,122.0,88.0), white = L3(250.0,242.0,224.0);
  vec3 c = mix(rose, pale, wcheck(p + vec2(1.0, 0.0), 2.0));
  // a big white frame every 12 m, and the avenue's two white lines
  float f = max(wjoint(p.x - 6.0, 12.0, 0.5), wjoint(p.y - 2.0, 12.0, 0.5));
  f = max(f, max(wline(p.x - 1.9, 0.7), wline(p.x + 1.9, 0.7)));
  c = mix(c, white, f);
  // slabs and wear
  c *= 1.0 - 0.18 * max(wjoint(p.x, 1.0, 0.025), wjoint(p.y, 1.0, 0.025));
  float far = clamp(1.0 - length(fwidth(p)) * 0.8, 0.0, 1.0);
  c *= 1.0 + far * (0.12 * (wh(floor(p)) - 0.5) + 0.16 * (wfbm(p * 0.6) - 0.5));
  // past the square, dry fields
  float out1 = smoothstep(0.0, 0.4, max(max(p.x - 60.0, -p.x - 60.0), max(p.y - 40.0, -p.y - 264.0)));
  vec3 field = mix(L3(196.0,164.0,96.0), L3(140.0,140.0,78.0), smoothstep(0.35, 0.65, wfbm(p * 0.012)));
  return mix(c, field, out1);
}
` + FLAT;

const STONE = /* glsl */`
  float up = step(0.7, abs(n.y));
  float u = abs(n.x) > abs(n.z) ? p.z : p.x;
  float row = floor(p.y / 0.55);
  float s = u + 0.6 * mod(row, 2.0);
  float j = max(wjoint(p.y, 0.55, 0.03), wjoint(s, 1.2, 0.03)) * (1.0 - up);
  c *= 1.0 - 0.2 * j;
  c *= 0.95 + 0.1 * wh(vec2(floor(s / 1.2), row)) * (1.0 - up);
  c *= 0.93 + 0.14 * wfbm(vec2(u, p.y) * 0.9);`;
const PLASTER = /* glsl */`
  float u = abs(n.x) > abs(n.z) ? p.z : p.x;
  c *= 0.9 + 0.2 * wfbm(vec2(u * 0.5, p.y * 0.35));
  c *= 1.0 - 0.1 * smoothstep(0.55, 0.8, wn(vec2(u * 2.2, p.y * 0.25)));`;
const TILES = /* glsl */`
  float a = abs(n.x) > abs(n.z) ? p.z : p.x, b = abs(n.x) > abs(n.z) ? p.x : p.z;
  c *= 0.8 + 0.3 * abs(sin(a * 9.0)) * clamp(1.0 - fwidth(a) * 4.0, 0.0, 1.0);
  c *= 0.88 + 0.24 * wh(floor(vec2(a * 2.86, b * 2.0)));`;
const LEAF = `c *= 0.7 + 0.6 * wfbm(vec2(p.x + p.z, p.y) * 2.4);`;

export function build(ctx) {
  const { THREE, colliders, mulberry, COURSE, TOWER } = ctx;
  const K = kit(ctx), { box, cyl, ball, lathe, extrude } = K;
  const stone = K.material(STONE), plaster = K.material(PLASTER), tiles = K.material(TILES), leaf = K.material(LEAF), plain = K.material("");
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const solid = (x0, x1, y0, y1, z0, z1) => colliders.push({ min: V(x0, y0, z0), max: V(x1, y1, z1) });
  const TRAV = 0xeadbbb, TRAV2 = 0xd9c49c;

  // one bay of the arcade, 6 m wide, its front at z = 0 facing +z
  const W = 6, H1 = 7.2, H2 = 12.4;
  const arch = new THREE.Shape();
  arch.moveTo(-3, 0); arch.lineTo(-2.15, 0); arch.lineTo(-2.15, 3.7); arch.absarc(0, 3.7, 2.15, Math.PI, 0, true);
  arch.lineTo(2.15, 0); arch.lineTo(3, 0); arch.lineTo(3, H1); arch.lineTo(-3, H1); arch.closePath();
  const rim = new THREE.Shape(); // the molding around the arch
  rim.absarc(0, 3.7, 2.5, 0, Math.PI, false); rim.absarc(0, 3.7, 2.15, Math.PI, 0, true);
  const win = new THREE.Shape();
  win.moveTo(-3, H1); win.lineTo(3, H1); win.lineTo(3, H2); win.lineTo(-3, H2); win.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-0.65, 8.5); hole.lineTo(-0.65, 10.9); hole.lineTo(0.65, 10.9); hole.lineTo(0.65, 8.5); hole.closePath();
  win.holes.push(hole);
  const stoneParts = [
    extrude(arch, 0.9, TRAV).translate(0, 0, -0.9),
    extrude(rim, 0.12, 0xf6ead0, 0.4),
    ...[-2.58, 2.58].map((x) => box(1.0, 0.26, 1.1, 0xf6ead0, x, 3.5, -0.45)),
    ...[-2.58, 2.58].map((x) => box(1.0, 0.4, 1.1, TRAV2, x, 0, -0.45)),
    box(W, 0.3, 1.3, 0xf6ead0, 0, H1 - 0.15, -0.4), box(W, 0.18, 1.6, 0xf6ead0, 0, H1 + 0.15, -0.3),
    box(W, 0.35, 1.3, 0xf6ead0, 0, H2 - 0.35, -0.3), box(W, 0.2, 1.8, 0xf6ead0, 0, H2, -0.2),
    box(1.8, 0.2, 0.3, 0xf6ead0, 0, 8.28, 0.05), box(1.8, 0.24, 0.3, 0xf6ead0, 0, 10.95, 0.05),
  ];
  const wall = [extrude(win, 0.5, 0xffffff).translate(0, 0, -0.5),
    box(W, 0.3, 5, 0xcaa888, 0, H1 - 0.75, -3.45)];
  const back = [box(W, H1 - 0.6, 0.3, 0xe6d2ac, 0, 0, -6.1)];
  const trim = [ // the back doors' stone frames
    ...[-0.95, 0.95].map((x) => box(0.34, 3.3, 0.34, 0xf6ead0, x, 0, -5.8)), box(2.5, 0.36, 0.42, 0xf6ead0, 0, 3.3, -5.8)];
  const dark = [box(1.3, 2.4, 0.06, 0x35524f, 0, 8.5, -0.35), // shutters, and a door at the back
    ...[-1.02, 1.02].map((x) => box(0.68, 2.4, 0.09, 0x3f7468, x, 8.5, 0.06)),
    box(1.6, 3.3, 0.08, 0x3f7468, 0, 0, -5.9), box(0.05, 3.3, 0.1, 0x26463f, 0, 0, -5.88),
    ...[-0.4, 0.4].flatMap((x) => [0.3, 1.8].map((y) => box(0.52, 1.2, 0.12, 0x356459, x, y, -5.88)))];
  const roof = [new THREE.BoxGeometry(W, 0.16, 7.6, 12, 1, 14)].map((g) =>
    K.paint(g, 0xb4603c).rotateX(0.32).translate(0, H2 + 1.2, -3));
  const bays = [], PAINT = [0xe2ab5c, 0xd98f6c, 0xf0dcb0, 0xcf7d5a, 0xe8bd78, 0xd98f6c, 0xf0dcb0];
  for (let i = 0; i < 38; i++) bays.push({ x: -13, z: 28 - i * W, r: Math.PI / 2, c: PAINT[Math.floor(i / 2) % PAINT.length] });
  for (let i = 0; i < 38; i++) bays.push({ x: 48, z: 28 - i * W, r: -Math.PI / 2, c: PAINT[Math.floor(i / 2 + 4) % PAINT.length] });
  const white = bays.map(({ c, ...o }) => o);
  K.add(stoneParts, stone, white); K.add(wall, plaster, bays); K.add(back, plaster, white); K.add(trim, stone, white); K.add(dark, plain, white); K.add(roof, tiles, white);
  for (const { x, z } of bays) for (const dz of [-3, 3]) {
    const back = x + Math.sign(x) * 0.9;
    solid(Math.min(x, back), Math.max(x, back), 0, 3.6, z + dz - 0.85, z + dz + 0.85);
  }
  solid(-20, -18.8, 0, 12, -204, 40); solid(53.8, 55, 0, 12, -204, 40);

  // the avenue: two rows of stone balls on short posts, every 5 m, and outside them two rows of big
  // ones on tall pedestals. Nothing stands in the middle: the view runs clear to the temple.
  const post = [box(0.62, 0.14, 0.62, TRAV2, 0, 0, 0, 0.2), box(0.5, 0.56, 0.5, TRAV, 0, 0.14, 0, 0.2),
    box(0.62, 0.1, 0.62, 0xf6ead0, 0, 0.7, 0, 0.2), ball(0.33, 0xf2e4c8, 0, 1.1, 0, 24)];
  const big = [box(1.5, 0.22, 1.5, TRAV2, 0, 0, 0), box(1.26, 0.16, 1.26, 0xf6ead0, 0, 0.22, 0), box(1.02, 1.5, 1.02, TRAV, 0, 0.38, 0),
    box(1.3, 0.14, 1.3, 0xf6ead0, 0, 1.88, 0), box(1.12, 0.12, 1.12, TRAV2, 0, 2.02, 0),
    lathe([[0.42, 0], [0.3, 0.08], [0.26, 0.2], [0.34, 0.3]], 0xf6ead0, 0, 2.14, 0, 24), ball(0.72, 0xf2e4c8, 0, 3.08, 0, 36)];
  const posts = [], bigs = [];
  for (let z = 11; z > -196; z -= 5) for (const x of [-1.9, 1.9]) { posts.push({ x, z }); rounds.push({ x, z, r: 0.33, h: 1.4 }); }
  for (let z = -1.5; z > -200; z -= 10) for (const x of [-5.4, 5.4]) { bigs.push({ x, z }); solid(x - 0.7, x + 0.7, 0, 3.8, z - 0.7, z + 0.7); }
  K.add(post, plain, posts); K.add(big, plain, bigs);

  // the round temple at the end
  {
    const z = -220, parts = [], N = 16;
    for (let i = 0; i < 4; i++) parts.push(cyl(15 - i * 0.7, 15 - i * 0.7, 0.25, i % 2 ? TRAV : 0xf6ead0, 0, i * 0.25, z, 96));
    parts.push(cyl(8.6, 8.6, 10, 0xeedfc0, 0, 1, z, 96));
    for (let i = 0; i < N; i++) {
      const a = (i + 0.5) / N * 2 * Math.PI, x = Math.sin(a) * 11.6, zz = z + Math.cos(a) * 11.6;
      parts.push(lathe([[0.75, 0], [0.75, 0.2], [0.62, 0.35], [0.56, 0.5], [0.56, 2.5], [0.54, 4.5], [0.48, 7.4], [0.62, 7.7], [0.7, 7.8], [0.7, 8.0]], 0xf6ead0, x, 1, zz, 20));
    }
    const ring = (r0, r1, h, y, c) => parts.push(lathe([[r0, 0], [r1, 0], [r1, h / 2], [r1, h], [r0, h], [r0, 0]], c, 0, y, z, 96));
    ring(8.4, 12.4, 0.9, 9, TRAV); ring(8.4, 13, 0.3, 9.9, 0xf6ead0); ring(8.0, 12.6, 0.8, 10.2, TRAV2);
    parts.push(cyl(8.0, 8.0, 5.4, 0xeedfc0, 0, 11, z, 96)); ring(7.4, 8.6, 0.5, 16.2, 0xf6ead0);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI; parts.push(box(1.2, 2.4, 0.2, 0x4b5f5a).rotateY(a).translate(Math.sin(a) * 7.98, 12.4, z + Math.cos(a) * 7.98)); }
    parts.push(cyl(1.1, 1.1, 2.4, 0xf6ead0, 0, 24.2, z, 32));
    K.add(parts, stone);
    const dome = [], cap = [];
    for (let k = 0; k <= 24; k++) { const t = k / 24 * Math.PI / 2; dome.push([Math.max(0.001, 7.9 * Math.cos(t)), 8.2 * Math.sin(t)]); }
    cap.push(lathe(dome, 0x5f9c8c, 0, 16.6, z, 96), lathe([[1.4, 0], [0.9, 0.9], [0.1, 1.6], [0.001, 1.7]], 0x5f9c8c, 0, 26.6, z, 32), ball(0.35, 0xe0b050, 0, 28.6, z));

    K.add(cap, K.material(`float a = atan(p.x, p.z + 220.0) / 6.28318 * 24.0; c *= 1.0 - 0.28 * wline(fract(a + 0.5) - 0.5, 0.08); c *= 0.9 + 0.2 * wfbm(vec2(a, p.y) * 0.8);`));
    // the door, facing down the avenue
    const f = z + 8.62;
    // narrow enough that orthographic on an upright phone, 2 m wide, still sees its stone frame
    K.add([box(3.4, 6.0, 0.3, 0xe2c99a, 0, 1, f), box(4.2, 0.5, 0.7, 0xf6ead0, 0, 7, f), box(2.3, 3.9, 0.2, 0xf6ead0, 0, 1, f + 0.12), box(1.86, 3.68, 0.2, 0xcfae78, 0, 1, f + 0.15), box(2.7, 0.24, 0.5, 0xf6ead0, 0, 4.9, f + 0.2),
      box(1.5, 3.5, 0.2, 0x2e5f63, 0, 1, f + 0.16), cyl(0.62, 0.62, 0.3, 0xf6ead0, 0, -0.15, 0, 48).rotateX(Math.PI / 2).translate(0, 5.95, f + 0.1), cyl(0.46, 0.46, 0.3, 0x2e5f63, 0, -0.15, 0, 48).rotateX(Math.PI / 2).translate(0, 5.95, f + 0.13),
      ...[-0.38, 0.38].flatMap((x) => [1.1, 1.8, 2.5, 3.2, 3.9].flatMap((y) => [box(0.58, 0.54, 0.06, 0x3d7c7c, x, y, f + 0.26, 0.3), box(0.42, 0.38, 0.04, 0x4f9390, x, y + 0.08, f + 0.29, 0.2), ball(0.035, 0xd9a54a, x, y + 0.27, f + 0.32, 20)])),
      box(0.04, 3.5, 0.04, 0x173335, 0, 1, f + 0.25),
      // a brass ring to knock with, at eye height: reverse blows up whatever is at the far end
      ball(0.009, 0xf2cc78, 0, 1.677, f + 0.297, 24), K.paint(new THREE.TorusGeometry(0.02, 0.0036, 16, 56), 0xf2cc78).translate(0, 1.655, f + 0.302),
      cyl(0.034, 0.036, 0.02, 0xb9803a, 0, -0.01, 0, 56).rotateX(Math.PI / 2).translate(0, 1.652, f + 0.28), ...Array.from({ length: 12 }, (_, i) => ball(0.0024, 0xf2cc78, Math.sin(i * Math.PI / 6) * 0.029, 1.652 + Math.cos(i * Math.PI / 6) * 0.029, f + 0.291, 12))], plain);
    solid(-9, 9, 0, 16, z - 9, z + 9);
  }

  // the jumping course: columns, each a step taller
  const colParts = [], slabs = [];
  for (const { x, z, w, top } of COURSE) {
    const h = top - 0.5, r = 0.82;
    if (h > 0.9) colParts.push(lathe([[r + 0.32, 0], [r + 0.32, 0.18], [r + 0.12, 0.34], [r, 0.42], ...Array.from({ length: Math.ceil(h * 2) }, (_, i) => [r - 0.1 * i / Math.ceil(h * 2), 0.42 + (h - 0.75) * (i + 1) / (Math.ceil(h * 2) + 1)]), [r - 0.08, h - 0.3], [r + 0.35, h]], 0xf2e4c8, x, 0, z, 40));
    else colParts.push(box(w * 0.7, h, w * 0.7, TRAV, x, 0, z));
    slabs.push(box(w - 0.24, 0.16, w - 0.24, TRAV2, x, top - 0.5, z), box(w - 0.06, 0.08, w - 0.06, 0xf6ead0, x, top - 0.34, z), box(w, 0.26, w, 0xf6e8cc, x, top - 0.26, z)); solid(x - w / 2, x + w / 2, top - 0.5, top, z - w / 2, z + w / 2);
    if (h > 0.9) solid(x - 0.8, x + 0.8, 0, h, z - 0.8, z + 0.8);
  }
  K.add(colParts, K.material(`c *= 0.93 + 0.14 * wfbm(vec2(p.x + p.z, p.y) * 0.9);`)); K.add(slabs, K.material(`
    // slab tops: four stones, a worn border line, small chips along the joints
    vec2 q = p.xz; float far = clamp(1.0 - length(fwidth(q)) * 3.0, 0.0, 1.0);
    float grain = wfbm(q * 1.7 + p.y); c *= 0.86 + 0.26 * grain; c *= 1.0 + far * 0.14 * (wn(q * 14.0) - 0.5);
    if (n.y > 0.7) { float j = max(wjoint(q.x + 0.04 * wn(q.yx * 3.0), 0.87, 0.03), wjoint(q.y + 0.04 * wn(q * 3.0), 1.3, 0.03)); c *= 1.0 - 0.32 * j; }
    else c *= 1.0 - 0.2 * wjoint(abs(n.x) > abs(n.z) ? p.z : p.x, 0.87, 0.03);`));
  // the lookout: a brick bell tower with an open top
  {
    const { x, z, w, deckW, top } = TOWER;
    K.add([box(w, top - 0.5, w, 0xc9714c, x, 0, z)], K.material(STONE.replaceAll("0.55", "0.3").replaceAll("1.2", "0.7")));
    const s = [box(deckW, 0.5, deckW, 0xf6ead0, x, top - 0.5, z), box(w + 0.4, 0.5, w + 0.4, TRAV, x, 0, z), box(w + 0.3, 0.3, w + 0.3, 0xf6ead0, x, 6, z)];
    for (const a of [-1, 1]) for (const b of [-1, 1]) { s.push(box(0.7, 4.6, 0.7, 0xf2e4c8, x + a * 3, top, z + b * 3)); solid(x + a * 3 - 0.35, x + a * 3 + 0.35, top, top + 4.6, z + b * 3 - 0.35, z + b * 3 + 0.35); }
    s.push(box(deckW + 0.4, 0.5, deckW + 0.4, 0xf6ead0, x, top + 4.6, z));
    K.add(s, stone);
    for (const [y] of [[2.2], [7.4]]) K.add([box(0.12, 2.4, 1.2, 0x3a2a26, x - w / 2, y, z), box(1.2, 2.4, 0.12, 0x3a2a26, x, y, z + w / 2)], plain);
    K.add([K.paint(ctx.fine(new THREE.ConeGeometry(5.3, 4.2, 4, 8).rotateY(Math.PI / 4)), 0xb4603c).translate(x, top + 7.2, z)], tiles);
    solid(x - w / 2, x + w / 2, 0, top - 0.5, z - w / 2, z + w / 2); solid(x - deckW / 2, x + deckW / 2, top - 0.5, top, z - deckW / 2, z + deckW / 2);
  }

  // cypresses behind the buildings and around the temple
  const rnd = mulberry(5), trees = [];
  for (let z = 30; z > -224; z -= 7) trees.push({ x: -25 - rnd() * 6, z: z + rnd() * 4, s: [1, 1.15 + rnd() * 0.6, 1] });
  for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) trees.push({ x: sx * (17 + i * 4.6), z: -228 - rnd() * 16, s: [1 + rnd() * 0.3, 0.9 + rnd() * 0.6, 1 + rnd() * 0.3] });
  for (let i = 0; i < 160; i++) trees.push({ x: (rnd() - 0.5) * 1100, z: -304 - rnd() * 560, s: [1.2, 0.8 + rnd() * 0.9, 1.2] });
  const prof = []; for (let k = 0; k <= 30; k++) { const t = k / 30; prof.push([Math.max(0.001, 1.35 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 0.8) * (1 - 0.35 * t)), 0.5 + 13 * t]); }
  K.add([lathe(prof, 0x3d5f42, 0, 0, 0, 14), cyl(0.18, 0.24, 0.9, 0x5b4634, 0, 0, 0, 8)], leaf, trees);

  // an aqueduct crossing far behind the temple
  const aq = []; for (let i = -34; i <= 34; i++) aq.push({ x: i * 15.4, z: -444, s: [2.6, 3.4, 5] });
  K.add([extrude(arch, 0.9, 0xd8b888, 0.9)], stone, aq);
}
