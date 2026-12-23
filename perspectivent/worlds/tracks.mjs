// The railroad: a straight track to the horizon with a signal, telegraph poles, distance signs, a
// suburb on the left and a small city on the right.
import { NOISE, kit } from "./kit.mjs";

const COL = {
  ground: 0x5f8a43, ballast: 0x8c877e, tie: 0x6b513c, rail: 0xc3c8cf, pole: 0x7a5f45,
  chalk: 0xe9e4d8, ochre: 0xd6a756, board: 0x23262c,
};
const EARTH_COLOR = 0x5b8a3e; // the grass as it looks lit from above
const RAIL_H = 0.17;          // how far the rails stand above the ties you walk on
const TRACK_START = 30, TRACK_LEN = 3000, GAUGE = 1.435;

export const fogColor = 0xdde8f1;
export const hemi = [0xcfe2f5, 0x4a5a32, 1.5];
export const sun = [0xfff1dc, 2.2];
export const sunDir = [0.45, 1, 0.3];
export const rayColor = 0x1b2447;
const CAR_Z = 8.4;
export const rounds = [{ x: 0, z: CAR_Z, r: 1.25, h: 1.6 }]; // the handcar: you slide around it
export const start = [0, 0.41, 16];
// the track bed is a low ledge you step onto
export function floorAt(x, z) {
  if (Math.abs(x) < 1.7 && z < TRACK_START && z > TRACK_START - TRACK_LEN) return Math.abs(x) < 1.3 ? 0.41 : 0.25;
  return 0;
}

const s2l = (v) => { v /= 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(4); };
const hex = (h) => `vec3(${s2l(h >> 16)}, ${s2l((h >> 8) & 255)}, ${s2l(h & 255)})`;
const T0 = TRACK_START.toFixed(1), T1 = (TRACK_START - TRACK_LEN).toFixed(1), TIE0 = (TRACK_START - 0.3).toFixed(2);

export const glsl = NOISE + /* glsl */`
const vec3 wLit = vec3(1.0);
vec3 wHaze(vec3 d) { return mix(${hex(0xdde8f1)}, ${hex(0x93b08a)}, smoothstep(0.0, 0.3, -d.y)); }
float wHazeAmt(vec3 p, vec3 eye) { return smoothstep(2000.0, 3800.0, length(p.xz - eye.xz)); }
vec3 wGlow(vec3 p, vec3 n) { return vec3(0.0); }
vec3 wSky(vec3 d) { // pale at the horizon and deeper blue overhead
  float e = d.y;
  vec3 horizon = ${hex(0xdde8f1)}, mid = ${hex(0xa9c8e6)}, zenith = ${hex(0x5f97cf)};
  return e < 0.0 ? wHaze(d) : e < 0.25 ? mix(horizon, mid, e / 0.25) : mix(mid, zenith, min(1.0, (e - 0.25) / 0.6));
}
float wGrid(vec2 p, float spacing, float width) {
  vec2 q = p / spacing;
  vec2 fw = fwidth(q);
  vec2 d = abs(fract(q - 0.5) - 0.5) / max(fw, 1e-5);
  float line = 1.0 - clamp(min(d.x, d.y) - width, 0.0, 1.0);
  float fade = 1.0 - smoothstep(0.15, 0.5, max(fw.x, fw.y)); // drop lines finer than a pixel
  return line * fade;
}
vec3 wGrass(vec3 c, vec2 p) { // a little variation so the grass isn't flat paint, then a faint grid
  float n = fract(sin(dot(floor(p * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
  c *= pow(0.94 + 0.08 * n, 2.2);
  c *= mix(1.0, 1.44, wGrid(p, 1.0, 0.0) * 0.5);
  return c * mix(1.0, 1.94, wGrid(p, 10.0, 0.6) * 0.6);
}
vec3 wGround(vec2 p) { return wGrass(${hex(COL.ground)}, p); }
bool wAlong(float z) { return z < ${T0} && z > ${T1}; }
// seen from inside the earth: the track bed is solid too (the same heights you walk on)
float wFloorY(vec3 p) { return !wAlong(p.z) ? 0.0 : abs(p.x) < 1.3 ? 0.41 : abs(p.x) < 1.7 ? 0.25 : 0.0; }
vec3 wCut(vec3 s) { // looking level: the bed's own cross-section
  return wFloorY(s) > 0.0 && s.y > 0.0 ? (s.y > 0.25 ? ${hex(COL.tie)} : ${hex(COL.ballast)}) : ${hex(EARTH_COLOR)};
}
vec3 wPlan(vec2 p) { // one flat plan of the ground and track at y = 0, so ties stay straight bars
  vec3 c = wGrass(${hex(EARTH_COLOR)}, p);
  if (abs(p.x) < 1.7 && wAlong(p.y)) {
    c = ${hex(COL.ballast)};
    float tz = mod(${TIE0} - p.y + 0.12, 0.65);
    if (abs(p.x) < 1.3 && tz < 0.24) c = ${hex(COL.tie)};
    if (abs(abs(p.x) - ${(GAUGE / 2).toFixed(4)}) < 0.04) c = ${hex(COL.rail)};
  }
  return c;
}
// behind everything for the angle lenses, at the heights of the tie tops, then the bed, then the
// grass, so where it meets the real track the two line up
vec3 wBackdrop(vec3 eye, vec3 d, out vec2 q) {
  q = eye.xz - d.xz * ((eye.y - 0.41) / d.y);
  if (wAlong(q.y) && abs(q.x) < 1.3 && mod(${TIE0} - q.y + 0.12, 0.65) < 0.24) return ${hex(COL.tie)};
  q = eye.xz - d.xz * ((eye.y - 0.25) / d.y);
  if (wAlong(q.y) && abs(q.x) < 1.7) return ${hex(COL.ballast)};
  q = eye.xz - d.xz * (eye.y / d.y);
  return ${hex(EARTH_COLOR)};
}
`;

export function build(ctx) {
  const { THREE, scene, lensify, colliders, mulberry, COURSE, TOWER, mergeGeometries, renderer } = ctx;
  const lambert = (color, extra) => lensify(new THREE.MeshLambertMaterial({ color }), extra);

  function openBottom(geo) {
    const g = geo.groups[3], idx = Array.from(geo.index.array); // BoxGeometry's -y face
    idx.splice(g.start, g.count);
    geo.setIndex(idx); geo.clearGroups();
    return geo;
  }

  function addBox(w, h, d, x, y, z, color, { collide = false, seg = 0.5, mat } = {}) {
    const onGround = y === 0;
    if (onGround) { y = -0.05; h += 0.05; } // sink into the ground so no seam shows at its foot
    const geo = new THREE.BoxGeometry(w, h, d,
      Math.max(1, Math.ceil(w / seg)), Math.max(1, Math.ceil(h / seg)), Math.max(1, Math.ceil(d / seg)));
    if (onGround) openBottom(geo);
    const m = new THREE.Mesh(geo, mat || lambert(color));
    m.position.set(x, y + h / 2, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    if (collide) colliders.push({
      min: new THREE.Vector3(x - w / 2, y, z - d / 2), max: new THREE.Vector3(x + w / 2, y + h, z + d / 2),
    });
    return m;
  }

  // Clouds: one flat see-through layer 600 m up, on the same grid as the ground (fine near you, coarse
  // far off, so every lens bends it smoothly). Three octaves of value noise per pixel make the
  // puffs; it's one cheap pass, seen from below or, flying higher, from above.
  const CLOUD_Y = 600;
  const cloudMat = lensify(new THREE.MeshBasicMaterial({
    color: 0xf6f9fd, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCloudW;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCloudW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vCloudW;
        float vhash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 q) {
          vec2 i = floor(q), f = fract(q);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(vhash(i), vhash(i + vec2(1, 0)), f.x), mix(vhash(i + vec2(0, 1)), vhash(i + vec2(1, 1)), f.x), f.y);
        }`)
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", `
        vec2 cp = vCloudW.xz / 900.0;
        float cn = 0.55 * vnoise(cp) + 0.3 * vnoise(cp * 2.3 + 7.1) + 0.15 * vnoise(cp * 5.1 + 3.7);
        // thin out toward the far edge of the layer, so it melts into the sky at the horizon
        float far = 1.0 - smoothstep(2200.0, 3800.0, length(vCloudW.xz - cameraPosition.xz));
        float ca = smoothstep(0.5, 0.72, cn) * 0.9 * far;
        if (ca < 0.01) discard;
        vec4 diffuseColor = vec4(diffuse * (0.93 + 0.07 * cn), ca);`);
  });
  const clouds = new THREE.Mesh(ctx.groundGeo, cloudMat);
  clouds.renderOrder = 1; // after the solid world, so it's see-through over it
  scene.add(clouds);

  // the railroad: ballast, ties, two rails, straight to the horizon
  // The track near you is drawn a second time, cut ten times finer, and moves with you; the long
  // track leaves a gap for it. Very wide lenses (the sphere) bend the rails and ties right under you
  // sharply, and 0.5 m pieces showed there as straight segments with kinks.
  const TIE_GAP = 0.65, NEAR_TRACK = 30.5 * TIE_GAP; // half its length: its ends fall between ties
  const nearTrackUniforms = { nearTrackZ: { value: 1e9 } };
  const outsideNearTrack = (sh) => {
    sh.uniforms.nearTrackZ = nearTrackUniforms.nearTrackZ;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vTrackZ;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        { vec4 pvW = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          pvW = instanceMatrix * pvW;
          #endif
          vTrackZ = (modelMatrix * pvW).z; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vTrackZ;\nuniform float nearTrackZ;")
      .replace("void main() {", `void main() {\nif (abs(vTrackZ - nearTrackZ) < ${NEAR_TRACK.toFixed(4)}) discard;`);
  };
  // ballast, ties and two rails from z0 back len meters, cut into pieces `step` meters long, with
  // `count` ties from tie0 back
  function buildTrack(len, z0, step, fine, tie0, count) {
    const group = new THREE.Group(), n = Math.round(len / step);
    const mat = (c) => fine ? lambert(c) : lambert(c, outsideNearTrack);
    const ballast = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, len, fine ? 34 : 8, 1, n), mat(COL.ballast));
    ballast.position.set(0, 0.125, z0 - len / 2); ballast.receiveShadow = true; group.add(ballast);

    const tieGeo = new THREE.BoxGeometry(2.6, 0.16, 0.24, fine ? 26 : 6, fine ? 2 : 1, fine ? 3 : 1);
    const ties = new THREE.InstancedMesh(tieGeo, mat(COL.tie), count);
    const mtx = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      mtx.makeTranslation(0, 0.25 + 0.08, tie0 - i * TIE_GAP);
      ties.setMatrixAt(i, mtx);
    }
    ties.castShadow = ties.receiveShadow = true; group.add(ties);

    // rail: a little I-beam profile (head, web, foot), extruded along z
    const prof = new THREE.Shape();
    [[-0.075, 0], [0.075, 0], [0.075, 0.015], [0.015, 0.03], [0.012, 0.12], [0.035, 0.13],
     [0.035, RAIL_H], [-0.035, RAIL_H], [-0.035, 0.13], [-0.012, 0.12], [-0.015, 0.03], [-0.075, 0.015]]
      .forEach(([x, y], i) => (i ? prof.lineTo(x, y) : prof.moveTo(x, y)));
    const railGeo = new THREE.ExtrudeGeometry(prof, { depth: len, steps: n, bevelEnabled: false });
    const railMat = mat(COL.rail);
    for (const sx of [-1, 1]) {
      const r = new THREE.Mesh(railGeo, railMat);
      r.position.set(sx * GAUGE / 2, 0.41, z0 - len);
      r.castShadow = r.receiveShadow = true; group.add(r);
    }
    for (const o of group.children) o.frustumCulled = false;
    scene.add(group);
    return group;
  }
  buildTrack(TRACK_LEN, TRACK_START, 0.5, false, TRACK_START - 0.3, Math.floor(TRACK_LEN / TIE_GAP));
  // the fine piece, centered on a tie: it runs exactly over the long track's gap, with ties at the
  // same places
  // (5 cm longer at each end, so its end caps sit inside the long track's rails and bed)
  const nearTrack = buildTrack(2 * NEAR_TRACK + 0.1, NEAR_TRACK + 0.05, 0.05, true, 30 * TIE_GAP, 61);
  function placeNearTrack(z) {
    // center it on the tie nearest z (tie i sits at TRACK_START - 0.3 - i * TIE_GAP), inside the track
    const iMax = Math.floor(TRACK_LEN / TIE_GAP) - 31;
    const i = Math.min(iMax, Math.max(30, Math.round((TRACK_START - 0.3 - z) / TIE_GAP)));
    const c = TRACK_START - 0.3 - i * TIE_GAP;
    nearTrackUniforms.nearTrackZ.value = c;
    nearTrack.position.z = c;
  }

  // telegraph poles every 50 m on the left, with sagging wires between them
  {
    const n = 60, gap = 50, x = -4.5;
    const poleGeo = new THREE.CylinderGeometry(0.13, 0.16, 9, 10, 9);
    const armGeo = new THREE.BoxGeometry(2.4, 0.14, 0.14, 6, 1, 1);
    const poles = new THREE.InstancedMesh(poleGeo, lambert(COL.pole), n);
    const arms = new THREE.InstancedMesh(armGeo, lambert(COL.pole), n);
    const mtx = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const z = 10 - i * gap;
      poles.setMatrixAt(i, mtx.makeTranslation(x, 4.5, z));
      arms.setMatrixAt(i, mtx.makeTranslation(x, 8.4, z));
    }
    poles.castShadow = arms.castShadow = true;
    scene.add(poles, arms);
    const wirePts = [];
    for (const dx of [-1, 1]) for (let i = 0; i < n - 1; i++) {
      const z0 = 10 - i * gap;
      const seg = 16;
      for (let k = 0; k < seg; k++) {
        for (const kk of [k, k + 1]) {
          const t = kk / seg;
          wirePts.push(x + dx, 8.55 - 1.4 * 4 * t * (1 - t), z0 - t * gap);
        }
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.Float32BufferAttribute(wirePts, 3));
    scene.add(new THREE.LineSegments(wg, lensify(new THREE.LineBasicMaterial({ color: 0x15171b }))));
  }

  // a signal gantry over the track, 10 m ahead of where you start. Its signal hangs over the middle
  // of the track, so even the narrow orthographic window on a phone (under 2 m wide) opens with
  // something standing in it. Any distance works for orthographic; 10 m keeps it from looming in
  // perspective.
  {
    const z = 6, post = 2.6, top = 3.7;
    for (const x of [-post, post]) addBox(0.2, top + 0.3, 0.2, x, 0, z, COL.pole, { collide: true, seg: 0.5 });
    addBox(2 * post + 0.2, 0.3, 0.2, 0, top, z, COL.pole);
    addBox(0.08, 0.3, 0.08, 0, top - 0.3, z, COL.pole);
    addBox(0.46, 1.1, 0.24, 0, top - 1.4, z, 0x1d1f23);
    for (const [y, c] of [[3.08, 0xd8362b], [2.62, 0x2fb45a]])
      addBox(0.24, 0.24, 0.04, 0, y - 0.12, z + 0.13, 0, { mat: lensify(new THREE.MeshBasicMaterial({ color: c })) });
  }

  // a red handcar on the rails, with a lantern at eye height: the one thing orthographic and
  // reverse, which only see a few meters around the middle, can always find at the start
  {
    const K = kit(ctx), z = CAR_Z, RED = 0xd8402a, DARK = 0x2a2c31, WOOD = 0x9a6b3f, BRASS = 0xd9a63f, P = [];
    const across = (r, len, c, x, y, zz, n = 28) => K.cyl(r, r, len, c, 0, 0, 0, n, 0.2).translate(0, -len / 2, 0).rotateZ(Math.PI / 2).translate(x, y, zz);
    for (const dz of [-0.62, 0.62]) {
      P.push(across(0.045, 1.5, DARK, 0, 0.84, z + dz, 12));
      for (const sx of [-1, 1]) P.push(across(0.26, 0.09, DARK, sx * GAUGE / 2, 0.84, z + dz), across(0.3, 0.03, DARK, sx * (GAUGE / 2 - 0.06), 0.84, z + dz), across(0.1, 0.13, RED, sx * GAUGE / 2, 0.84, z + dz));
    }
    P.push(K.box(1.7, 0.14, 2.1, RED, 0, 1.0, z, 0.25), K.box(1.56, 0.05, 1.96, WOOD, 0, 1.14, z, 0.25));
    // the frame in the middle and the pump beam, one handle down and the other up
    for (const sx of [-1, 1]) P.push(K.box(0.1, 0.86, 0.1, RED, 0, 0, 0, 0.2).rotateZ(sx * 0.3).translate(sx * 0.3, 1.17, z));
    P.push(K.box(0.42, 0.1, 0.16, RED, 0, 1.95, z, 0.2));
    P.push(K.box(0.09, 0.1, 1.9, DARK, 0, -0.05, 0, 0.2).rotateX(0.22).translate(0, 1.82, z));
    for (const e of [-1, 1]) P.push(across(0.035, 1.15, WOOD, 0, 1.82 - e * 0.95 * Math.sin(0.22), z + e * 0.93, 12));
    // the lantern on top
    P.push(K.cyl(0.13, 0.15, 0.06, BRASS, 0, 2.05, z, 24), K.cyl(0.05, 0.15, 0.1, BRASS, 0, 2.33, z, 24),
      K.paint(new THREE.TorusGeometry(0.07, 0.014, 8, 24), BRASS).translate(0, 2.48, z));
    K.add(P, K.material(""));
    K.add([K.cyl(0.115, 0.115, 0.22, 0xffffff, 0, 2.11, z, 24, 0.1)], K.light(0xffdf9a));
  }

  // distance signs on the right of the track, all the same size, so far ones are only readable
  // with a lens that doesn't shrink them
  const SIGN_DISTS = [10, 25, 50, 100, 200, 400, 800, 1600];
  async function buildSigns() {
    try { await document.fonts.load("700 120px 'JetBrains Mono'"); } catch {}
    for (const d of SIGN_DISTS) {
      const cv = document.createElement("canvas");
      cv.width = 512; cv.height = 256;
      const g = cv.getContext("2d");
      g.fillStyle = "#23262c"; g.fillRect(0, 0, 512, 256);
      g.strokeStyle = "#e9e4d8"; g.lineWidth = 10; g.strokeRect(14, 14, 484, 228);
      g.fillStyle = "#e9e4d8"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "700 124px 'JetBrains Mono', monospace";
      g.fillText(`${d} m`, 256, 134);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const z = -d;
      const board = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.5, 6, 3),
        lensify(new THREE.MeshBasicMaterial({ map: tex })));
      board.position.set(3.6, 3.2, z);
      scene.add(board);
      const back = addBox(3.1, 1.6, 0.08, 3.6, 2.4, z - 0.06, COL.board);
      back.castShadow = true;
      addBox(0.12, 2.4, 0.12, 3.6, 0, z - 0.06, COL.pole, { seg: 0.5 });
    }
    scene.traverse((o) => { o.frustumCulled = false; }); // (these arrive after the rest)
  }
  buildSigns();

  // a small city ahead and to the right, past the distance signs: a grid of blocks with office
  // towers, taller toward the middle, banded with window rows. Plain boxes with per-face colors,
  // merged into one mesh, so it costs nothing to download.
  {
    const rnd = mulberry(29);
    const WALLS = [0xb9b4aa, 0x9ea3a8, 0xc7b79a, 0x8d949c, 0xd5d0c6, 0xa89a88];
    const GLASS = [0x55677a, 0x5d7186, 0x626a74]; // soft contrast, so far-off window rows don't shimmer
    const parts = [];
    const wallC = new THREE.Color(), glassC = new THREE.Color(), roofC = new THREE.Color(0x6d6f73);
    // a tower: sides in 1.75 m rows, every other row a band of windows
    function tower(x, z, w, d, h) {
      wallC.setHex(WALLS[Math.floor(rnd() * WALLS.length)]);
      glassC.setHex(GLASS[Math.floor(rnd() * GLASS.length)]);
      const rows = Math.ceil(h / 1.75), rowH = h / rows;
      const g = new THREE.BoxGeometry(w, h, d, Math.ceil(w / 4), rows, Math.ceil(d / 4))
        .toNonIndexed();
      g.translate(x, h / 2, z);
      const pos = g.attributes.position, nrm = g.attributes.normal, n = pos.count;
      const col = new Float32Array(n * 3);
      for (let t = 0; t < n; t += 3) {
        const yc = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3;
        const side = Math.abs(nrm.getY(t)) < 0.5;
        const row = Math.floor(yc / rowH); // both triangles of a row's quad share a color
        const c = !side ? roofC : row > 0 && row % 2 === 1 && yc < h - 1 ? glassC : wallC;
        for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], 3 * (t + k));
      }
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      g.deleteAttribute("uv");
      parts.push(g);
      colliders.push({ min: new THREE.Vector3(x - w / 2, 0, z - d / 2), max: new THREE.Vector3(x + w / 2, h, z + d / 2) });
    }
    const BLOCK = 34, X0 = 70, Z0 = -190;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) {
      const bx = X0 + i * BLOCK, bz = Z0 - j * BLOCK;
      // taller toward the middle of the grid
      const mid = 1 - Math.hypot((i - 2.5) / 3, (j - 4) / 4.5);
      const lots = rnd() < 0.5 ? 1 : 2;
      for (let k = 0; k < lots; k++) {
        const w = lots === 1 ? 16 + rnd() * 8 : 10 + rnd() * 3, d = 16 + rnd() * 8;
        const x = bx + (lots === 1 ? 0 : (k ? 6.5 : -6.5)), z = bz + (rnd() - 0.5) * 4;
        const h = 12 + Math.max(0, mid) * (40 + rnd() * 45) + rnd() * 10;
        tower(x, z, w, d, h);
        if (h > 40 && rnd() < 0.6) { // a smaller box on the roof
          const g = new THREE.BoxGeometry(w * 0.4, 3, d * 0.4, 2, 2, 2).toNonIndexed();
          g.translate(x, h + 1.5, z); g.deleteAttribute("uv");
          const c = new Float32Array(g.attributes.position.count * 3);
          for (let q = 0; q < c.length; q += 3) c.set([roofC.r, roofC.g, roofC.b], q);
          g.setAttribute("color", new THREE.BufferAttribute(c, 3));
          parts.push(g);
        }
      }
    }
    const city = new THREE.Mesh(mergeGeometries(parts), lensify(new THREE.MeshLambertMaterial({ vertexColors: true })));
    city.castShadow = city.receiveShadow = true;
    city.geometry.computeBoundingSphere(); city.userData.ball = city.geometry.boundingSphere;
    scene.add(city);
  }

  // a suburb on the left, behind the power lines: two rows of houses with gable roofs, facing the
  // tracks, and a tree in most yards. All of it is merged into one mesh with per-vertex colors.
  {
    const rnd = mulberry(11);
    const WALLS = [0xe8dcc0, 0xa9b89a, 0x9fb7c9, 0xa65a46, 0xecebe6, 0xe3c76a, 0xc9b49a];
    const ROOFS = [0x4a3f3a, 0x5b5f66, 0x6e3b2e, 0x3f4a52];
    const parts = [];
    const tint = (geo, hex) => {
      const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; }
      geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
      return geo;
    };
    const part = (geo, hex, x, y, z) => {
      geo = geo.index ? geo.toNonIndexed() : geo;
      for (const k of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(k)) geo.deleteAttribute(k);
      if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      geo.translate(x, y, z);
      parts.push(tint(geo, hex));
    };
    const box = (w, h, d, open = false) => {
      const g = new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.5), Math.ceil(h / 0.5), Math.ceil(d / 0.5));
      return open ? openBottom(g) : g;
    };
    // a gable roof from z = 0 to len, already in small pieces: two slopes, two ends, the underside
    function gable(w, rh, len) {
      const pos = [], nz = Math.ceil(len / 0.5), nx = Math.ceil(w / 0.5), ny = Math.ceil(rh / 0.5);
      const patch = (nu, nv, f) => {
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
          const a = f(i / nu, j / nv), b = f((i + 1) / nu, j / nv), c = f((i + 1) / nu, (j + 1) / nv), e = f(i / nu, (j + 1) / nv);
          pos.push(...a, ...b, ...c, ...a, ...c, ...e);
        }
      };
      patch(nz, nx, (u, v) => [w * (1 - v), rh * v, len * (1 - u)]);
      patch(nz, nx, (u, v) => [-w * (1 - v), rh * v, len * u]);
      patch(2 * nx, ny, (u, v) => [w * (2 * u - 1), rh * (1 - Math.abs(2 * u - 1)) * v, len]);
      patch(2 * nx, ny, (u, v) => [w * (1 - 2 * u), rh * (1 - Math.abs(2 * u - 1)) * v, 0]);
      patch(2 * nx, nz, (u, v) => [w * (2 * u - 1), 0, len * v]);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    }
    function house(x, z) {
      const w = 7 + rnd() * 3, d = 8 + rnd() * 4, floors = rnd() < 0.45 ? 2 : 1, h = floors * 2.9 + 0.3;
      const wall = WALLS[Math.floor(rnd() * WALLS.length)], roof = ROOFS[Math.floor(rnd() * ROOFS.length)];
      part(box(w, h + 0.05, d, true), wall, x, h / 2 - 0.05, z);
      colliders.push({ min: new THREE.Vector3(x - w / 2, 0, z - d / 2), max: new THREE.Vector3(x + w / 2, h, z + d / 2) });
      // gable roof, ridge running along the tracks, with a little overhang
      const rh = 1.6 + rnd() * 1.2, ow = w / 2 + 0.4;
      part(gable(ow, rh, d + 0.8), roof, x, h, z - d / 2 - 0.4);
      // the side facing the tracks (+x): a door and windows on each floor
      const fx = x + w / 2 + 0.03;
      part(box(0.08, 2.1, 1.0, true), 0x5a3d2b, fx, 1.05, z + (rnd() - 0.5) * (d - 3));
      for (let f = 0; f < floors; f++) {
        for (const dz of [-d / 3.2, d / 3.2]) part(box(0.08, 1.2, 1.3), 0x2c3a46, fx, 1.6 + f * 2.9, z + dz);
      }
      if (rnd() < 0.5) part(box(0.7, 1.6, 0.7), 0x7b6a5e, x - w / 4, h + rh * 0.55, z + d / 4);
      // a tree in the yard, between the house and the tracks
      if (rnd() < 0.75) {
        const tx = x + w / 2 + 1.6 + rnd() * 1.4, tz = z + (rnd() - 0.5) * d, th = 2 + rnd() * 1.5;
        part(new THREE.CylinderGeometry(0.15, 0.22, th, 6, Math.ceil(th / 0.5), true), 0x6b4f3a, tx, th / 2, tz);
        const r = 1.6 + rnd() * 1.2;
        part(new THREE.IcosahedronGeometry(r, 5), rnd() < 0.5 ? 0x4f7d3a : 0x3f6d34, tx, th + r * 0.8, tz);
      }
    }
    for (let z = 6; z > -760; z -= 20 + rnd() * 8) house(-14 - rnd() * 1.5, z);
    for (let z = -4; z > -760; z -= 22 + rnd() * 8) house(-33 - rnd() * 3, z);
    // in blocks 60 m long, so the ones out of view can be skipped
    const blocks = new Map();
    for (const g of parts) {
      g.computeBoundingSphere();
      const k = Math.floor(g.boundingSphere.center.z / 60);
      if (!blocks.has(k)) blocks.set(k, []);
      blocks.get(k).push(g);
    }
    const suburbMat = lensify(new THREE.MeshLambertMaterial({ vertexColors: true }));
    for (const list of blocks.values()) {
      const m = new THREE.Mesh(mergeGeometries(list), suburbMat);
      m.castShadow = m.receiveShadow = true;
      m.geometry.computeBoundingSphere(); m.userData.ball = m.geometry.boundingSphere;
      scene.add(m);
    }
  }

  // a jumping course on the right: steps up to a lookout tower (course.mjs)
  for (const { x, z, w, top } of COURSE) addBox(w, 0.5, w, x, top - 0.5, z, COL.ochre, { collide: true });
  // pillars holding the steps up
  for (const { x, z, top } of COURSE) addBox(0.3, top - 0.5, 0.3, x, 0, z, COL.pole, { seg: 1 });
  // the tower: a block with a lookout deck on top
  addBox(TOWER.w, TOWER.top - 0.5, TOWER.w, TOWER.x, 0, TOWER.z, COL.chalk, { collide: true });
  addBox(TOWER.deckW, 0.5, TOWER.deckW, TOWER.x, TOWER.top - 0.5, TOWER.z, COL.ochre, { collide: true });

  // called every frame: the clouds and the fine piece of track come along with you
  return (p, ground) => {
    placeNearTrack(p.z);
    clouds.position.set(ground.position.x, CLOUD_Y, ground.position.z);
  };
}
