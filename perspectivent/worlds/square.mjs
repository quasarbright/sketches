// An Italian square in late afternoon: inlaid marble underfoot, painted houses over long arcades with
// awnings and window boxes, cafe tables, orange trees, fountains, an avenue of stone balls and a
// round domed temple, the kind of place perspective drawing was invented on.
import { NOISE, FLAT, kit } from "./kit.mjs";
import { things } from "./things.mjs";

export const fogColor = 0xf0d9b4;
export const hemi = [0xb4d2f4, 0xd09a72, 1.65];
export const sun = [0xffdca6, 3.0];
export const sunDir = [0.8, 0.62, 0.5];
export const rayColor = 0x1b2447;
export const rounds = []; // round posts you slide around
export const start = [0, 0, 12];
const FOUNT_X = 21, FOUNTS = [13, -84, -134, -184]; // fountains on the open side of the square

export const glsl = NOISE + /* glsl */`
#define L3(r,g,b) pow(vec3(r,g,b)/255.0, vec3(2.2))
const vec3 wLit = vec3(1.25, 1.1, 0.9);
vec3 wHaze(vec3 d) { return mix(L3(250.0,222.0,182.0), L3(222.0,170.0,122.0), smoothstep(0.0, 0.5, -d.y)); }
float wHazeAmt(vec3 p, vec3 eye) { float r = length(p.xz - eye.xz); return max(0.92 * (1.0 - exp(-r / 1100.0)), smoothstep(1800.0, 3600.0, r)); }
vec3 wGlow(vec3 p, vec3 n) { return vec3(0.0); }
float wHeads(float x, float r) { // a row of round heads of different sizes
  float i = floor(x), f = 2.0 * (x - i) - 1.0, h = wh(vec2(i, 7.0)); return r * (0.35 + 0.65 * h) * sqrt(max(0.0, 1.0 - f * f)); }
float wSpires(float x, float r) { // a scatter of cypresses: narrow points, some of them missing
  float i = floor(x), f = abs(2.0 * (x - i) - 1.0), h = wh(vec2(i, 3.0)); return r * step(0.45, h) * h * sqrt(max(0.0, 1.0 - f * 1.7)); }
float wTown(float x) { // roofs and towers on a hill
  float i = floor(x), h = wh(vec2(i, 9.0)), t = step(0.86, h); float f = abs(2.0 * (x - i) - 1.0);
  return mix(0.004 + 0.009 * h - 0.004 * f, 0.03 * h * step(f, 0.45), t); }
vec3 wSky(vec3 d) {
  float e = d.y;
  if (e < 0.0) return wHaze(d);
  vec3 c = mix(L3(255.0,226.0,180.0), L3(168.0,216.0,214.0), smoothstep(0.0, 0.2, e));
  c = mix(c, L3(58.0,150.0,190.0), smoothstep(0.12, 0.5, e));
  c = mix(c, L3(22.0,92.0,150.0), smoothstep(0.42, 1.0, e));
  float a = atan(d.x, -d.z), seam = 1.0 - smoothstep(2.7, 3.1, abs(a)), w = max(fwidth(e), 1e-4);
  // long thin clouds high up
  vec2 q = d.xz / (e + 0.12);
  c = mix(c, L3(255.0,244.0,224.0), 0.6 * smoothstep(0.54, 0.76, wfbm(q * vec2(0.6, 1.8) + 3.0)) * smoothstep(0.2, 0.36, e) * (1.0 - smoothstep(0.7, 0.95, e)));
  // heaped clouds with the low sun on their tops
  for (int i = 0; i < 6; i++) {
    float k = i < 3 ? 0.0 : 1.0, j = float(i) - 3.0 * k;
    float top = seam * mix(0.3, 0.13, k) * smoothstep(0.34, 0.82, wn(vec2(a * mix(2.1, 3.3, k) + 20.8 + k * 7.0, 8.0 + k)));
    top *= 1.0 - 0.27 * j - 0.1 * wn(vec2(a * 5.0 + j * 7.0, 4.0));
    float line = top + min(1.0, top * 9.0) * (wHeads(a * 7.5 + j * 3.3 + k, 0.055) + wHeads(a * 18.0 + j * 5.7, 0.024) + wHeads(a * 43.0 + j * 2.1, 0.008)) + 0.02 * seam;
    float under = clamp((line - e) / (0.06 + 0.4 * top), 0.0, 1.0);
    vec3 cl = mix(L3(255.0,248.0,232.0), L3(236.0,176.0,160.0), smoothstep(0.03, 0.75, under));
    cl = mix(cl, L3(168.0,164.0,200.0), 0.6 * smoothstep(0.5, 1.0, under));
    c = mix(c, mix(L3(255.0,226.0,184.0), cl, smoothstep(0.0, 0.1, e)), smoothstep(0.0, 0.006, line - e) * mix(0.82, 0.95, k));
  }
  // four ranges of hills, with cypresses along their tops, striped fields and a town with towers
  for (int i = 0; i < 4; i++) {
    float k = float(i), n = wn(vec2(a * (2.2 + 0.7 * k) + k * 5.3 + 2.0, 3.0 + k));
    float h = seam * (0.012 + (0.115 - 0.024 * k) * smoothstep(0.1, 0.95, n)), base = h;
    if (i == 2) h += smoothstep(0.62, 0.7, n) * wTown(a * 95.0);
    if (i > 0) h += wSpires(a * (120.0 - 22.0 * k), 0.009 + 0.004 * k) * (i == 2 ? 1.0 - smoothstep(0.58, 0.66, n) : 1.0);
    vec3 hc = i == 0 ? L3(150.0,176.0,196.0) : i == 1 ? L3(142.0,172.0,146.0) : i == 2 ? L3(150.0,164.0,96.0) : L3(112.0,142.0,82.0);
    if (i > 1) hc = mix(hc, L3(222.0,186.0,104.0), 0.6 * step(0.5, wn(vec2(a * 26.0 + k * 3.0, 1.0))) * (0.75 + 0.25 * sin(a * 900.0) * clamp(1.5 - fwidth(a) * 900.0, 0.0, 1.0)));
    if (e > base) hc = i == 2 && n > 0.62 ? mix(L3(232.0,190.0,142.0), L3(196.0,104.0,72.0), step(0.55, fract(a * 95.0))) : L3(58.0,92.0,72.0);
    c = mix(c, mix(L3(252.0,222.0,180.0), hc, 0.35 + 0.2 * k), 1.0 - smoothstep(h - w, h + w, e));
  }
  return c;
}
float wcheck(vec2 p, float s) { // checkers averaged over the pixel, so far ones fade to flat
  vec2 q = p / s, w = max(fwidth(q), 1e-4);
  vec2 i = 2.0 * (abs(fract((q - 0.5 * w) * 0.5) - 0.5) - abs(fract((q + 0.5 * w) * 0.5) - 0.5)) / w;
  return 0.5 - 0.5 * i.x * i.y;
}
float wdisc(float d) { float w = max(fwidth(d), 1e-4); return 1.0 - smoothstep(-w, w, d); } // 1 inside, d is the distance to the edge
vec3 wGround(vec2 p) {
  float px = length(fwidth(p)), far = clamp(1.0 - px * 0.8, 0.0, 1.0), near = clamp(1.2 - px * 5.0, 0.0, 1.0), ax = abs(p.x);
  vec3 pale = L3(246.0,228.0,196.0), rose = L3(206.0,112.0,82.0), white = L3(255.0,248.0,232.0), green = L3(88.0,134.0,122.0), honey = L3(232.0,184.0,118.0);
  // big squares, each with a diamond set in it
  vec2 s = p + vec2(1.0, 0.0), i = floor(s / 2.0), f = s - 2.0 * i - 1.0;
  vec3 c = mix(rose, pale, wcheck(s, 2.0));
  float dia = abs(f.x) + abs(f.y), odd = mod(i.x + i.y, 2.0);
  c = mix(c, mix(mix(rose, honey, 0.45), mix(pale, honey, 0.4), odd), far * wdisc(dia - 0.62) * 0.8);
  c = mix(c, odd > 0.5 ? rose : pale, far * wdisc(dia - 0.24));
  // a white frame with green edges every 12 m
  float g1 = min(abs(mod(p.x - 6.0 + 6.0, 12.0) - 6.0), abs(mod(p.y - 2.0 + 6.0, 12.0) - 6.0));
  c = mix(c, green, wdisc(g1 - 0.42)); c = mix(c, white, wdisc(g1 - 0.3));
  // the avenue: a runner of overlapping circles between two white bands
  if (ax < 2.6) {
    vec2 q = vec2(p.x, mod(p.y, 2.4) - 1.2); float r = length(q), r2 = length(vec2(p.x, 1.2 - abs(q.y)));
    vec3 v = mix(pale, white, 0.5);
    v = mix(v, rose, wdisc(r - 1.12)); v = mix(v, white, wdisc(r - 0.98));
    v = mix(v, green, wdisc(abs(q.x) + abs(q.y) - 0.86)); v = mix(v, honey, wdisc(abs(q.x) + abs(q.y) - 0.68)); v = mix(v, white, wdisc(r - 0.36)); v = mix(v, rose, wdisc(r - 0.25));
    v = mix(v, green, wdisc(length(vec2(ax - 1.05, 1.2 - abs(q.y))) - 0.24));
    v = mix(v, mix(mix(white, rose, 0.35), honey, 0.3), smoothstep(0.35, 1.1, fwidth(p.y))); // too far to tell apart
    v = mix(v, green, wdisc(1.36 - ax)); v = mix(v, white, wdisc(1.46 - ax));
    c = mix(c, v, wdisc(ax - 2.35)); c = mix(c, green, wdisc(abs(ax - 2.4) - 0.05));
  }
  // rings of wedges around the fountains
  float fr = 99.0; vec2 fq = vec2(0.0);
${FOUNTS.map((z) => `  { vec2 q = p - vec2(${FOUNT_X.toFixed(1)}, ${z.toFixed(1)}); float r = length(q); if (r < fr) { fr = r; fq = q; } }`).join("\n")}
  if (fr < 10.5) {
    float an = atan(fq.x, fq.y) / 6.28318 * 24.0, ring = floor(fr / 1.6);
    float wd = clamp((0.25 - abs(fract(an * 0.5 + ring * 0.5) - 0.5)) / max(fwidth(fract(an * 0.5 + 0.25) < 0.1 ? 0.01 : an * 0.5), 1e-3) + 0.5, 0.0, 1.0);
    vec3 v = mix(mod(ring, 3.0) < 1.0 ? green : mod(ring, 3.0) < 2.0 ? rose : honey, pale, wd);
    v = mix(v, white, wjoint(fr, 1.6, 0.14));
    c = mix(c, v, wdisc(fr - 9.6)); c = mix(c, green, wdisc(abs(fr - 9.75) - 0.24)); c = mix(c, white, wdisc(abs(fr - 9.75) - 0.12));
  }
  // slabs, wear and the veins of the marble
  c *= 1.0 - 0.14 * near * max(wjoint(p.x, 1.0, 0.02), wjoint(p.y, 1.0, 0.02));
  c *= 1.0 + far * (0.1 * (wh(floor(p)) - 0.5) + 0.16 * (wfbm(p * 0.6) - 0.5));
  c *= 1.0 - 0.05 * near * smoothstep(0.05, 0.0, abs(wfbm(p * 1.3 + wn(p * 3.0)) - 0.5));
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
const LEAF = `float g = wclump(p * vec3(2.2, 1.2, 2.2)); c *= 0.62 + 0.62 * smoothstep(0.05, 0.7, g);`;

export function build(ctx) {
  const { THREE, colliders, mulberry, COURSE, TOWER } = ctx;
  const K = kit(ctx), { box, cyl, ball, lathe, extrude } = K;
  const stone = K.material(STONE), plaster = K.material(PLASTER), tiles = K.material(TILES), leaf = K.material(LEAF), plain = K.material("");
  const V = (x, y, z) => new THREE.Vector3(x, y, z), at1 = (g, c, x, y, z, sx, sy, sz) => K.paint(g.scale(sx, sy, sz), c).translate(x, y, z);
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
  const low = [ // the arcade itself
    extrude(arch, 0.9, TRAV, 0.8).translate(0, 0, -0.9),
    extrude(rim, 0.12, 0xfff3dc, 0.4), box(0.5, 0.7, 0.3, 0xfff3dc, 0, 5.75, 0.05),
    ...[-2.58, 2.58].map((x) => box(1.0, 0.26, 1.1, 0xfff3dc, x, 3.5, -0.45)),
    ...[-2.58, 2.58].map((x) => box(1.0, 0.4, 1.1, TRAV2, x, 0, -0.45)),
    box(W, 0.3, 1.3, 0xfff3dc, 0, H1 - 0.15, -0.4), box(W, 0.18, 1.6, 0xfff3dc, 0, H1 + 0.15, -0.3)];
  const high = [ // the moldings of a painted floor
    box(W, 0.3, 1.2, 0xfff3dc, 0, H2 - 0.3, -0.3, 0.75), box(1.75, 0.2, 0.34, 0xfff3dc, 0, 8.28, 0.07), box(1.75, 0.2, 0.3, 0xfff3dc, 0, 10.95, 0.05), box(2.0, 0.14, 0.42, 0xfff3dc, 0, 11.15, 0.08),
    ...[-0.75, 0.75].map((x) => box(0.2, 2.5, 0.2, 0xfff3dc, x, 8.45, 0.03)), box(0.34, H2 - H1, 0.2, 0xfff3dc, -2.83, H1, 0.02)];
  const FLOOR = H2 - H1;
  const wall = [extrude(win, 0.5, 0xffffff, 0.7).translate(0, 0, -0.5), box(W, FLOOR, 4.0, 0xffffff, 0, H1, -4.5, 2), ...[-2.96, 2.96].map((x) => box(0.06, FLOOR, 2.1, 0xffffff, x, H1, -1.52, 0.7))];
  const ceil = [box(W, 0.3, 5, 0xcaa888, 0, H1 - 0.75, -3.45), box(W, H1 - 0.6, 0.3, 0xe6d2ac, 0, 0, -6.1)];
  const trim = [ // the back doors' stone frames
    ...[-0.95, 0.95].map((x) => box(0.34, 3.3, 0.34, 0xf6ead0, x, 0, -5.8)), box(2.5, 0.36, 0.42, 0xf6ead0, 0, 3.3, -5.8)];
  const doors = [box(1.6, 3.3, 0.08, 0x3f7468, 0, 0, -5.9), box(0.05, 3.3, 0.1, 0x26463f, 0, 0, -5.88), ...[-0.4, 0.4].flatMap((x) => [0.3, 1.8].map((y) => box(0.52, 1.2, 0.12, 0x356459, x, y, -5.88)))];
  const pane = [box(1.3, 2.4, 0.06, 0x3c5a68, 0, 8.5, -0.35), box(0.07, 2.4, 0.08, 0xfff3dc, 0, 8.5, -0.32), box(1.3, 0.07, 0.08, 0xfff3dc, 0, 9.9, -0.32)];
  const shut = [-1.2, 1.2].map((x) => box(0.7, 2.4, 0.09, 0xffffff, x, 8.5, 0.1));
  const gable = new THREE.Shape(); gable.moveTo(1.0, 0); gable.lineTo(-3.2, 2.3); gable.lineTo(-7.2, 0); gable.closePath();
  const roof = [extrude(gable, W, 0xffffff, 0.7).rotateY(-Math.PI / 2).translate(3, H2, 0), box(W, 0.16, 0.24, 0xe8c4a0, 0, H2 + 2.22, -3.2)];
  const bays = [], PAINT = [0xf2b04a, 0xe07a5c, 0xf8e2b4, 0xd05f48, 0xf4c878, 0xeba088, 0x9db8a4, 0xf6d49a, 0xe8906a];
  const SHUT = [0x2f7d68, 0x3c74a0, 0x4c8f5a, 0x2f6f7f], CLOTH = [0xe2503c, 0x2f8f86, 0xf0b040, 0x3f78b0], FLOWER = [0xff5a5a, 0xff7fae, 0xfff0e0, 0xffb347];
  // houses two bays wide, each with its own color and one or two painted floors
  for (const [x, r, o] of [[-13, Math.PI / 2, 0], [48, -Math.PI / 2, 5]]) for (let i = 0; i < 38; i++) {
    const h = Math.floor(i / 2) + o; bays.push({ x, z: 28 - i * W, r, h, i, c: PAINT[(h * 5) % PAINT.length], tall: h % 5 === 1 || h % 5 === 4 || h % 7 === 3 });
  }
  const only = ({ x, z, r }) => ({ x, z, r }), floors = bays.flatMap((b) => (b.tall ? [b, { ...b, y: FLOOR }] : [b]));
  const at = (l, f) => l.map((b) => ({ ...only(b), y: b.y ?? 0, ...f?.(b) }));
  K.add(low, stone, at(bays)); K.add(ceil, plaster, at(bays)); K.add(trim, stone, at(bays)); K.add(doors, plain, at(bays));
  K.add(high, plain, at(floors)); K.add(wall, plaster, at(floors, (b) => ({ c: b.c }))); K.add(pane, plain, at(floors));
  K.add(shut, K.material("c *= 1.0 - 0.35 * wjoint(p.y, 0.15, 0.05);"), at(floors, (b) => ({ c: SHUT[(b.h * 3) % 4] })));
  K.add(roof, tiles, at(bays, (b) => ({ y: b.tall ? FLOOR : 0, c: [0xd8754a, 0xc9663f, 0xe08a58][b.h % 3] })));
  // a chimney on every other house
  K.add([box(0.8, 1.8, 0.8, 0xf0d8b0, 1.2, H2 + 0.9, -4.6), box(1.0, 0.16, 1.0, 0xd8754a, 1.2, H2 + 2.7, -4.6), ...[-0.25, 0.25].map((x) => cyl(0.13, 0.16, 0.45, 0xc9663f, 1.2 + x, H2 + 2.86, -4.6, 10))], plain, at(bays.filter((b) => b.i % 4 === 1), (b) => ({ y: b.tall ? FLOOR : 0 })));
  // window boxes full of flowers
  const rnd = mulberry(5), { puff, limb } = K, tufts = (...o) => K.tufts(rnd, ...o), leafy = K.material(`float g = wclump(p * 5.0); c *= 0.66 + 0.55 * smoothstep(0.05, 0.65, g);`, { side: THREE.DoubleSide });
  const boxes = floors.filter((b) => (b.i * 7 + (b.y ? 3 : 0)) % 5 !== 2 && (b.x < 0 || b.i % 2)), row = [-0.6, -0.2, 0.2, 0.6].map((x) => [x, 8.72, 0.36, 0.24, 0.8]);
  K.add([box(1.7, 0.26, 0.34, 0xb86a48, 0, 8.4, 0.34), ...row.map(([x, y, z, r, f], i) => puff(x, y, z, r, f, 0x2f6a4a, 0x6faa5c, i, 8)), ...tufts(row, 30, 0.08, [0x5c9a50, 0x7fb860])], leafy, at(boxes));
  K.add(tufts(row, 56, 0.085, [0xffffff, 0xe8e0e0], 1.02), plain, at(boxes, (b) => ({ c: FLOWER[(b.h + b.i) % 4] })));
  // striped awnings over some of the arches
  const cloth = (w, d, drop) => { const g = new THREE.PlaneGeometry(w, d, 14, 4).rotateX(-Math.PI / 2 + Math.atan2(drop, d)), v = new THREE.PlaneGeometry(w, 0.4, 14, 1), stripe = (x) => (Math.floor((x / w + 0.5) * 6.999) % 2 ? 0xfff6e6 : 0xffffff);
    return [[g.translate(0, 5.35 - drop / 2, d / 2 + 0.02)], [v.translate(0, 5.17 - drop, d + 0.02)]].map(([q]) => paintFaces(q, (x) => stripe(x))); };
  const paintFaces = (g, f) => { g = g.toNonIndexed(); const p = g.attributes.position; const c = new Float32Array(p.count * 3), t = new THREE.Color(); g.deleteAttribute("uv");
    for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3; t.set(f(x)); for (let k = 0; k < 3; k++) c.set([t.r, t.g, t.b], 3 * (i + k)); }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; };
  const DBL = { side: THREE.DoubleSide }, awn = bays.filter((b) => [1, 4, 6].includes(b.i % 7));
  const striped = K.material(""  , DBL);
  { // white cloth, and colored stripes laid just above it
    const sheets = cloth(4.4, 1.9, 1.0), band = [];
    for (let i = 0; i < 7; i += 2) { const x = (i + 0.5) / 7 * 4.4 - 2.2; band.push(paintFaces(new THREE.PlaneGeometry(4.4 / 7, 2.147, 1, 4).rotateX(-Math.PI / 2 + Math.atan2(1.0, 1.9)).translate(x, 4.862, 0.975), () => 0xffffff), paintFaces(new THREE.PlaneGeometry(4.4 / 7, 0.4).translate(x, 4.17, 1.94), () => 0xffffff)); }
    K.add(sheets, striped, at(awn)); K.add(band, striped, at(awn, (b) => ({ c: CLOTH[b.h % 4] })));
  }
  // bougainvillea pouring down some of the walls
  { const C = []; for (let i = 0; i < 20; i++) { const t = i / 19, wide = 0.95 * (1 - t) + 0.12; C.push([-2.8 + wide * Math.sin(i * 2.4) + 0.5 * t, 12.2 - t * 6.9, 0.16 + 0.1 * Math.sin(i * 1.7), 0.56 - 0.26 * t, 1]); }
    const vines = bays.filter((b) => b.i % 9 === 3 || b.i % 13 === 6);
    K.add([...C.map(([x, y, z, r, f], i) => puff(x, y, z, r, f, 0xb8307f, 0xff6fb0, i, 10)), ...tufts(C, 360, 0.15, [0xff5aa0, 0xff8cc4, 0xe03f90, 0x5c9a50])], leafy, at(vines)); }
  for (const { x, z } of bays) for (const dz of [-3, 3]) {
    const back = x + Math.sign(x) * 0.9;
    solid(Math.min(x, back), Math.max(x, back), 0, 3.6, z + dz - 0.85, z + dz + 0.85);
  }
  solid(-20, -18.8, 0, 12, -204, 40); solid(53.8, 55, 0, 12, -204, 40);

  // the avenue: two rows of stone balls on short posts, every 5 m, and outside them two rows of big
  // ones on tall pedestals. Nothing stands in the middle: the view runs clear to the temple.
  const post = [box(0.62, 0.14, 0.62, TRAV2, 0, 0, 0, 0.2), box(0.5, 0.56, 0.5, TRAV, 0, 0.14, 0, 0.2),
    box(0.62, 0.1, 0.62, 0xf6ead0, 0, 0.7, 0, 0.2), ball(0.33, 0xfff0d6, 0, 1.1, 0, 28), box(0.36, 0.38, 0.52, 0xd98468, 0, 0.23, 0, 0.4), box(0.52, 0.38, 0.36, 0xd98468, 0, 0.23, 0, 0.4)];
  const big = [box(1.5, 0.22, 1.5, TRAV2, 0, 0, 0), box(1.26, 0.16, 1.26, 0xf6ead0, 0, 0.22, 0), box(1.02, 1.5, 1.02, TRAV, 0, 0.38, 0),
    box(1.3, 0.14, 1.3, 0xf6ead0, 0, 1.88, 0), box(1.12, 0.12, 1.12, TRAV2, 0, 2.02, 0),
    lathe([[0.42, 0], [0.3, 0.08], [0.26, 0.2], [0.34, 0.3]], 0xf6ead0, 0, 2.14, 0, 24), ball(0.72, 0xfff0d6, 0, 3.08, 0, 36), ...[0, 1].flatMap((t) => [box(t ? 1.05 : 0.7, 1.1, t ? 0.7 : 1.05, 0x6fa394, 0, 0.58, 0), box(t ? 1.08 : 0.56, 0.96, t ? 0.56 : 1.08, 0xfff0d6, 0, 0.65, 0), box(t ? 1.1 : 0.3, 0.3, t ? 0.3 : 1.1, 0xd98468, 0, 0, 0).translate(0, -0.15, 0).rotateX(t ? Math.PI / 4 : 0).rotateZ(t ? 0 : Math.PI / 4).translate(0, 1.13, 0)])];
  const posts = [], bigs = [];
  for (let z = 11; z > -196; z -= 5) for (const x of [-1.9, 1.9]) { posts.push({ x, z }); rounds.push({ x, z, r: 0.33, h: 1.4 }); }
  for (let z = -1.5; z > -200; z -= 10) for (const x of [-5.4, 5.4]) { if (x > 0 && z === -11.5) continue; /* the turtle fountain's spot */ bigs.push({ x, z }); solid(x - 0.7, x + 0.7, 0, 3.8, z - 0.7, z + 0.7); }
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
    cap.push(lathe(dome, 0x4fb0a0, 0, 16.6, z, 96), lathe([[1.4, 0], [0.9, 0.9], [0.1, 1.6], [0.001, 1.7]], 0x5f9c8c, 0, 26.6, z, 32), ball(0.35, 0xe0b050, 0, 28.6, z));

    K.add(cap, K.material(`float a = atan(p.x, p.z + 220.0) / 6.28318 * 24.0; c *= 1.0 - 0.28 * wline(fract(a + 0.5) - 0.5, 0.08); c *= 0.9 + 0.2 * wfbm(vec2(a, p.y) * 0.8);`));
    // the door, facing down the avenue
    const f = z + 8.62;
    // narrow enough that orthographic on an upright phone, 2 m wide, still sees its stone frame
    K.add([box(3.4, 6.0, 0.3, 0xe2c99a, 0, 1, f), box(4.2, 0.5, 0.7, 0xf6ead0, 0, 7, f), box(2.3, 3.9, 0.2, 0xf6ead0, 0, 1, f + 0.12), box(1.86, 3.68, 0.2, 0xcfae78, 0, 1, f + 0.15), box(2.7, 0.24, 0.5, 0xf6ead0, 0, 4.9, f + 0.2),
      box(1.5, 3.5, 0.2, 0x2e5f63, 0, 1, f + 0.16), cyl(0.62, 0.62, 0.3, 0xf6ead0, 0, -0.15, 0, 48).rotateX(Math.PI / 2).translate(0, 5.95, f + 0.1), cyl(0.46, 0.46, 0.3, 0x2e5f63, 0, -0.15, 0, 48).rotateX(Math.PI / 2).translate(0, 5.95, f + 0.13),
      ...[-0.38, 0.38].flatMap((x) => [1.1, 1.8, 2.5, 3.2, 3.9].flatMap((y) => [box(0.58, 0.54, 0.06, 0x3d7c7c, x, y, f + 0.26, 0.3), box(0.42, 0.38, 0.04, 0x4f9390, x, y + 0.08, f + 0.29, 0.2), ball(0.035, 0xd9a54a, x, y + 0.27, f + 0.32, 20)])),
      box(0.04, 3.5, 0.04, 0x173335, 0, 1, f + 0.25),], plain);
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

  // ---- cafe tables under striped umbrellas, along the left arcade
  {
    const T = [], U = [], n = 8, cafes = [];
    T.push(cyl(0.05, 0.05, 2.9, 0xfff3dc, 0, 0, 0, 10), cyl(0.3, 0.34, 0.08, 0x5a6a64, 0, 0, 0, 20), cyl(0.62, 0.62, 0.05, 0xfffaf0, 0, 0.74, 0, 28), ball(0.07, 0xf2b84c, 0, 2.98, 0, 12), cyl(0.05, 0.07, 0.2, 0x3c74a0, 0.25, 0.79, 0.1, 10), ball(0.09, 0xff7f6a, 0.25, 1.03, 0.1, 10));
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, X = Math.sin(a) * 1.0, Z = Math.cos(a) * 1.0, S = []; S.push(cyl(0.23, 0.23, 0.05, 0x3f8f7c, 0, 0.44, 0, 18), ...[0, 1, 2, 3].map((k) => cyl(0.018, 0.018, 0.45, 0x2f5f56, Math.sin(k * 1.571 + 0.78) * 0.18, 0, Math.cos(k * 1.571 + 0.78) * 0.18, 6)), ...[-0.18, -0.06, 0.06, 0.18].map((x) => box(0.03, 0.5, 0.03, 0x2f5f56, x, 0.46, 0.2)), box(0.44, 0.09, 0.04, 0x3f8f7c, 0, 0.92, 0.2)); T.push(...S.map((g) => g.rotateY(a).translate(X, 0, Z))); }
    for (let k = 0; k < n; k++) { const g = new THREE.ConeGeometry(1.55, 0.62, 5, 3, true, k / n * 2 * Math.PI, 2 * Math.PI / n), v = new THREE.CylinderGeometry(1.55, 1.55, 0.16, 5, 1, true, k / n * 2 * Math.PI, 2 * Math.PI / n); (k % 2 ? U : T).push(K.paint(g, k % 2 ? 0xffffff : 0xfffaf0).translate(0, 2.62, 0), K.paint(v, k % 2 ? 0xffffff : 0xfffaf0).translate(0, 2.24, 0)); }
    for (let z = 21, i = 0; z > -196; z -= 9, i++) { cafes.push({ x: -9.7, z, r: i * 0.7, c: CLOTH[i % 4] }); solid(-10.2, -9.2, 0, 0.8, z - 0.5, z + 0.5); }
    K.add(T, striped, cafes.map(({ c, ...o }) => o)); K.add(U, striped, cafes);
  }
  // ---- orange trees in clay pots
  {
    const C = [[0, 2.35, 0, 0.82, 1]], pot = [lathe([[0.3, 0], [0.34, 0.05], [0.46, 0.6], [0.52, 0.62], [0.52, 0.76], [0.44, 0.76], [0.42, 0.68], [0.001, 0.68]], 0xd07a4e, 0, 0, 0, 16), box(0.8, 0.1, 0.8, TRAV2, 0, 0, 0), limb([[0, 0.6, 0], [0.04, 1.2, 0.02], [0, 1.9, 0]], 0.07, 0.05, 0x7a5a42, 8)];
    const fruit = []; for (let i = 0; i < 16; i++) { const u = 1 - 1.7 * (i + 0.5) / 16, a = i * 2.4, s = Math.sqrt(1 - u * u); fruit.push(ball(0.085, 0xff9a2e, Math.cos(a) * s * 0.86, 2.35 + u * (u < 0 ? 0.56 : 0.86), Math.sin(a) * s * 0.86, 8)); }
    const pots = []; for (let z = 25.5; z > -198; z -= 9) pots.push({ x: -7.9, z }); for (let z = 26; z > -198; z -= 9) if (z > -2 || z < -62) pots.push({ x: 8.4, z });
    for (const f of FOUNTS) for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 2 * Math.PI; pots.push({ x: FOUNT_X + Math.sin(a) * 8.4, z: f + Math.cos(a) * 8.4 }); }
    for (const { x, z } of pots) solid(x - 0.4, x + 0.4, 0, 0.8, z - 0.4, z + 0.4);
    K.add(pot, plain, pots); K.add([puff(...C[0], 0x2a6248, 0x7cb45c, 2, 10), ...tufts(C, 110, 0.11, [0x4f9050, 0x86bd62, 0x3a7a4c], 1.0), ...fruit], leafy, pots);
  }
  // ---- fountains: a wide basin, two bowls and a ball, with water running over
  {
    const at0 = FOUNTS.map((z) => ({ x: FOUNT_X, z })), W0 = 0x57b8c4, S = [lathe([[4.9, 0], [4.9, 0.18], [4.55, 0.22], [4.4, 0.5], [4.5, 0.78], [4.7, 0.84], [4.7, 0.98], [4.15, 0.98], [4.1, 0.2]], 0xfff0d6, 0, 0, 0, 72),
      lathe([[1.1, 0], [0.95, 0.5], [0.5, 0.9], [0.42, 1.5], [0.6, 1.95], [1.3, 2.2], [2.2, 2.55], [2.28, 2.7], [2.1, 2.7], [1.2, 2.42], [0.3, 2.4]], 0xf6e2c0, 0, 0, 0, 56),
      lathe([[0.34, 2.3], [0.26, 2.9], [0.3, 3.4], [0.8, 3.65], [1.15, 3.9], [1.18, 4.0], [1.05, 4.0], [0.5, 3.8], [0.16, 3.8]], 0xfff0d6, 0, 0, 0, 40), cyl(0.12, 0.18, 0.6, 0xfff0d6, 0, 3.8, 0, 16), ball(0.42, 0xf2b84c, 0, 4.72, 0, 32)];
    K.add(S, stone, at0);
    const disc = (r, y) => K.paint(new THREE.RingGeometry(0.01, r, 48, Math.ceil(r * 2)).rotateX(-Math.PI / 2), W0).translate(0, y, 0), fall = [disc(4.3, 0.74), disc(2.15, 2.62), disc(1.08, 3.94)];
    const jets = [];
    for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * Math.PI, s = Math.sin(a), c = Math.cos(a); jets.push(limb([[s * 2.2, 2.68, c * 2.2], [s * 2.5, 2.5, c * 2.5], [s * 2.72, 1.7, c * 2.72], [s * 2.82, 0.72, c * 2.82]], 0.035, 0.07, 0xe4fbff, 6)); if (i % 2) jets.push(limb([[s * 1.12, 3.98, c * 1.12], [s * 1.34, 3.85, c * 1.34], [s * 1.5, 3.3, c * 1.5], [s * 1.55, 2.62, c * 1.55]], 0.03, 0.055, 0xe4fbff, 6)); jets.push(K.paint(new THREE.TorusGeometry(0.2, 0.025, 6, 16).rotateX(Math.PI / 2), 0xf4ffff).translate(s * 2.84, 0.76, c * 2.84)); }
    K.add(fall, K.material(`c *= 0.85 + 0.35 * wn(p.xz * 2.0); c = mix(c, vec3(0.8, 0.97, 1.0), 0.5 * smoothstep(0.86, 0.98, 1.0 - abs(2.0 * wn(p.xz * 2.7 + 4.0) - 1.0)));`), at0); K.add(jets, K.light(0xdaf6fa), at0).castShadow = false;
    for (const z of FOUNTS) solid(FOUNT_X - 4.3, FOUNT_X + 4.3, 0, 0.98, z - 4.3, z + 4.3);
    // obelisks between them
    const ob = [box(3.4, 0.3, 3.4, 0xfff0d6, 0, 0, 0), box(2.8, 0.3, 2.8, TRAV2, 0, 0.3, 0), box(1.9, 1.9, 1.9, 0xfff0d6, 0, 0.6, 0), box(2.2, 0.24, 2.2, TRAV2, 0, 2.5, 0), K.paint(ctx.fine(new THREE.CylinderGeometry(0.62, 1.0, 10, 4, 12).rotateY(Math.PI / 4)), 0xe8967a).translate(0, 7.74, 0), K.paint(new THREE.ConeGeometry(0.62, 0.9, 4, 2).rotateY(Math.PI / 4), 0xf2b84c).translate(0, 13.19, 0), ball(0.3, 0xf2b84c, 0, 13.8, 0, 20)];
    const obs = [-109, -159].map((z) => ({ x: FOUNT_X, z })); K.add(ob, plain, obs); for (const { x, z } of obs) solid(x - 1.7, x + 1.7, 0, 8, z - 1.7, z + 1.7);
  }
  // ---- two bell towers standing over the roofs
  for (const [x, z, k] of [[-27, -96, 1], [62, -70, 0.8]]) {
    const w = 7 * k, H = 38 * k, B = [box(w, H, w, 0xdf8a62, x, 0, z, 1)], S = [box(w + 1.2, 1.2, w + 1.2, TRAV, x, 0, z, 1)];
    for (const y of [0.34, 0.66, 0.98]) S.push(box(w + 0.7, 0.7, w + 0.7, 0xfff3dc, x, H * y, z, 1));
    for (const a of [-1, 1]) for (const b of [-1, 1]) S.push(box(1.0 * k, H, 1.0 * k, 0xfff3dc, x + a * w / 2, 0, z + b * w / 2, 1), box(1.3 * k, 6 * k, 1.3 * k, 0xfff3dc, x + a * (w / 2 - 0.7 * k), H + 0.6, z + b * (w / 2 - 0.7 * k), 1));
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (const y of [0.16, 0.48, 0.8]) S.push(box(dx ? 0.3 : 1.3 * k, 3.4 * k, dz ? 0.3 : 1.3 * k, 0x4c5a68, x + dx * w / 2, H * y, z + dz * w / 2, 1)); S.push(cyl(0.35 * k, 0.35 * k, 6 * k, 0xfff3dc, x + dx * (w / 2 - 0.7 * k), H + 0.6, z + dz * (w / 2 - 0.7 * k), 12, 1)); }
    // a clock on the side toward the square and the side toward the start
    for (const [dx, dz] of [[-Math.sign(x), 0], [0, 1]]) { const q = [cyl(1.9 * k, 1.9 * k, 0.24, 0xf2b84c, 0, 0, 0, 48), cyl(1.65 * k, 1.65 * k, 0.3, 0xfffaf0, 0, 0, 0, 48), ...Array.from({ length: 12 }, (_, i) => box(0.12 * k, 0.33, 0.34 * k, 0x33404a, 0, 0, 1.4 * k).rotateY(i * Math.PI / 6)), box(0.17 * k, 0.36, 0.95 * k, 0x33404a, 0, 0, 0.4 * k).rotateY(2.2), box(0.12 * k, 0.37, 1.35 * k, 0x33404a, 0, 0, 0.6 * k).rotateY(-2.6)]; S.push(...q.map((g) => { g.rotateX(Math.PI / 2); if (dx) g.rotateY(dx * Math.PI / 2); return g.translate(x + dx * (w / 2 + 0.05), H * 0.9, z + dz * (w / 2 + 0.05)); })); }
    S.push(box(w + 0.9, 0.8, w + 0.9, 0xfff3dc, x, H + 0.6 + 6 * k, z, 1), lathe([[1.5, 0], [1.4, 0.4], [1.1, 1.8], [0.7, 2.5], [0.001, 2.7]].map(([r, y]) => [r * k, y * k]), 0xc99a4a, x, H + 2.4 * k, z, 28), ball(0.55 * k, 0xf2b84c, x, H + 1.4 + 14.4 * k, z, 20));
    K.add(B, K.material(STONE.replaceAll("0.55", "0.42").replaceAll("1.2", "1.0"))); K.add(S, plain);
    K.add([K.paint(ctx.fine(new THREE.ConeGeometry(w * 0.74, 8 * k, 4, 10).rotateY(Math.PI / 4), 0.8), 0x5fb0a0).translate(x, H + 1.4 + 10 * k, z)], tiles);
    solid(x - w / 2, x + w / 2, 0, H, z - w / 2, z + w / 2);
  }
  // ---- pigeons on the pavement
  {
    const P = [at1(new THREE.SphereGeometry(0.11, 12, 8), 0xa9b2c4, 0, 0.17, 0, 0.85, 0.85, 1.4), at1(new THREE.SphereGeometry(0.055, 10, 8), 0x7d8598, 0, 0.31, 0.13, 0.9, 1, 1.05), at1(new THREE.SphereGeometry(0.058, 12, 8), 0x5d8f86, 0, 0.255, 0.1, 0.95, 0.75, 0.95), at1(new THREE.SphereGeometry(0.06, 12, 8), 0x84709c, 0, 0.225, 0.105, 1, 0.6, 1), box(0.1, 0.03, 0.16, 0x707a90, 0, 0.16, -0.2), box(0.014, 0.014, 0.032, 0x3b3d48, 0, 0.292, 0.196), ...[-0.04, 0.04].map((x) => box(0.012, 0.09, 0.012, 0xe07050, x, 0, 0.01))];
    const flock = []; for (const [x, z, n, r] of [[-4.0, 7, 5, 1.1], [3.6, 3, 7, 1.0], [12, 12, 14, 3], [-6.6, -12, 6, 1.4], [14, -72, 12, 4], [3.7, -26, 5, 0.9]]) for (let i = 0; i < n; i++) { const a = rnd() * 6.3, q = r * Math.sqrt(rnd()); flock.push({ x: x + Math.sin(a) * q, z: z + Math.cos(a) * q, r: rnd() * 6.3, s: 0.9 + rnd() * 0.25 }); }
    K.add(P, plain, flock);
  }

  // cypresses behind the buildings and around the temple, and umbrella pines
  const trees = [], um = [];
  for (let z = 30; z > -224; z -= 7) trees.push({ x: -25 - rnd() * 6, z: z + rnd() * 4, s: [1, 1.15 + rnd() * 0.6, 1] });
  for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) trees.push({ x: sx * (17 + i * 4.6), z: -228 - rnd() * 16, s: [1 + rnd() * 0.3, 0.9 + rnd() * 0.6, 1 + rnd() * 0.3] });
  for (let i = 0; i < 160; i++) trees.push({ x: (rnd() - 0.5) * 1100, z: -304 - rnd() * 560, s: [1.2, 0.8 + rnd() * 0.9, 1.2] });
  const prof = []; for (let k = 0; k <= 30; k++) { const t = k / 30; prof.push([Math.max(0.001, 1.35 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 0.8) * (1 - 0.35 * t)), 0.5 + 13 * t]); }
  K.add([lathe(prof, 0x3f7a50, 0, 0, 0, 14), cyl(0.18, 0.24, 0.9, 0x5b4634, 0, 0, 0, 8)], leaf, trees);

  for (let z = 22; z > -230; z -= 23) um.push({ x: -31 - rnd() * 8, z: z + rnd() * 8, s: 1 + rnd() * 0.35, r: rnd() * 6 }, { x: 62 + rnd() * 10, z: z + rnd() * 8, s: 1 + rnd() * 0.4, r: rnd() * 6 });
  for (const [x, z] of [[-26, -214], [27, -216], [-40, -236], [42, -232]]) um.push({ x, z, s: 1.1, r: x });
  { const C = [[0, 15.6, 0, 3.2, 0.42], [2.9, 14.9, 0.6, 2.4, 0.42], [-2.7, 15.1, 1.0, 2.5, 0.42], [0.5, 15.0, -2.8, 2.4, 0.42], [-0.6, 14.8, 2.9, 2.2, 0.42], [2.2, 15.3, -2.0, 2.0, 0.4]];
    K.add([limb([[0, 0, 0], [0.4, 5, 0.2], [-0.2, 10, 0], [0, 14, 0]], 0.42, 0.24, 0x9a6a50, 9), ...C.slice(1).map(([x, y, z]) => limb([[0, 11.5, 0], [x * 0.5, 13, z * 0.5], [x, y - 0.3, z]], 0.18, 0.08, 0x9a6a50, 6)), ...C.map(([x, y, z, r, f], i) => puff(x, y, z, r, f, 0x2a5f4c, 0x7fb063, i * 2, 10)), ...tufts(C, 200, 0.28, [0x4f8f56, 0x86b864, 0x3a7a50], 0.98)], leaf, um); }

  // an aqueduct crossing far behind the temple
  const aq = []; for (let i = -34; i <= 34; i++) aq.push({ x: i * 15.4, z: -444, s: [2.6, 3.4, 5] });
  K.add([extrude(arch, 0.9, 0xd8b888, 0.9)], stone, aq);

  // the turtle fountain: one near where you start, one at the end of the avenue
  const T = things(ctx, K), tz = -201.4, fx = 6.5, fz = -12.6;
  const nearby = T.park(T.turtles, { x: fx, y: 0, z: fz, size: 5.2, turn: -0.3 });
  const show = T.place(T.turtles, { z: tz, from: start[2], floor: 0, eye: 1.65, size: 5, near: 1.05 });
  for (const [x, z, q] of [[fx, fz, 2.7], [0, tz, 2.6]]) solid(x - q, x + q, 0, 3, z - q, z + q);
  return (pos, width) => { nearby(); show(pos, width); };
}
