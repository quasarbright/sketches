// small helpers the places share: colored parts merged into one mesh, instanced copies, and a
// surface material that draws its detail (joints, grain) per pixel from the place in the world
export const NOISE = /* glsl */`
vec3 wRay = vec3(0.0, -1.0, 0.0); // which way the pixel looks, set by the earth before it asks for wPlan
float wh(vec2 q) { q = fract(q * vec2(0.1031, 0.1030)); q += dot(q, q.yx + 33.33); return fract((q.x + q.y) * q.y); }
float wn(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
float wfbm(vec2 q) { return 0.5 * wn(q) + 0.27 * wn(q * 2.1 + 5.2) + 0.15 * wn(q * 4.3 + 1.7) + 0.08 * wn(q * 8.9 + 9.1); }
float wclump(vec3 q) { // round clumps: 1 in the middle of one, 0 in the gaps
  vec3 i = floor(q), f = q - i; float d = 1.0;
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) {
    vec3 o = vec3(float(x), float(y), float(z)) + step(0.5, f) - 1.0, k = i + o;
    vec3 h = vec3(wh(k.xy + k.z * 17.0), wh(k.yz + k.x * 13.0 + 5.0), wh(k.zx + k.y * 11.0 + 9.0));
    vec3 v = o + 0.2 + 0.6 * h - f; d = min(d, dot(v, v));
  }
  return 1.0 - clamp(sqrt(d) * 1.35, 0.0, 1.0);
}
// how much of a pixel a line at 0 (w wide, in the units of x) covers
float wline(float x, float w) { float fw = max(fwidth(x), 1e-5); return clamp((w * 0.5 - abs(x)) / fw + 0.5, 0.0, 1.0) * min(1.0, w / fw); }
float wjoint(float x, float every, float w) { float q = x / every; float fw = max(fwidth(q), 1e-5), ww = w / every;
  return clamp((ww * 0.5 - abs(fract(q - 0.5) - 0.5)) / fw + 0.5, 0.0, 1.0) * min(1.0, ww / fw) * (1.0 - smoothstep(0.25, 0.6, fw)); }
`;

// for a place whose ground is flat: what the earth looks like from inside, or behind everything
export const FLAT = /* glsl */`
float wFloorY(vec3 p) { return 0.0; }
vec3 wPlan(vec2 p) { return wGround(p) * wLit; }
vec3 wCut(vec3 s) { return wPlan(s.xz); }
vec3 wBackdrop(vec3 eye, vec3 d, out vec2 q) { q = eye.xz - d.xz * (eye.y / d.y); return wPlan(q); }
`;

export function kit({ THREE, scene, lensify, mergeGeometries, fine, id }) {
  const col = new THREE.Color();
  // paint a geometry one color (or by a function of the position), ready to merge
  function paint(geo, color) {
    geo = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(geo.attributes)) if (k !== "position" && k !== "normal") geo.deleteAttribute(k);
    const p = geo.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      col.set(typeof color === "function" ? color(p.getX(i), p.getY(i), p.getZ(i)) : color);
      a.set([col.r, col.g, col.b], 3 * i);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
    return geo;
  }
  const seg = (v, s) => Math.max(1, Math.ceil(v / s));
  const box = (w, h, d, color, x = 0, y = 0, z = 0, s = 0.5) => // y is the bottom
    paint(new THREE.BoxGeometry(w, h, d, seg(w, s), seg(h, s), seg(d, s)), color).translate(x, y + h / 2, z);
  const cyl = (r1, r0, h, color, x = 0, y = 0, z = 0, n = 24, s = 0.5) =>
    paint(new THREE.CylinderGeometry(r1, r0, h, n, seg(h, s)), color).translate(x, y + h / 2, z);
  const ball = (r, color, x, y, z, n = 32) => paint(new THREE.SphereGeometry(r, n, n / 2), color).translate(x, y, z);
  const lathe = (pts, color, x = 0, y = 0, z = 0, n = 32) =>
    paint(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), n), color).translate(x, y, z);
  const extrude = (shape, depth, color, s = 0.6) =>
    paint(fine(new THREE.ExtrudeGeometry(shape, { depth, steps: seg(depth, s), bevelEnabled: false, curveSegments: 20 }), s), color);
  // a limb is a tube along a curve, thinner toward its end; a puff is a lumpy ball of leaves
  const c1 = new THREE.Color(), c2 = new THREE.Color();
  function limb(pts, r0, r1, color, n = 8) {
    const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), L = Math.max(3, Math.ceil(cv.getLength() / 0.55)), g = new THREE.TubeGeometry(cv, L, 1, n, false), p = g.attributes.position, m = new THREE.Vector3(0, 0, 0);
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
    const q = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i) / (flat * flat), p.getZ(i)).normalize(); q.setXYZ(i, v.x, v.y, v.z); }
    c1.set(lo); c2.set(hi); const t = new THREE.Color();
    return paint(g, (a, b) => t.copy(c1).lerp(c2, Math.min(1, Math.max(0, b / flat * 0.55 + 0.5)))).scale(r, r, r).translate(x, y, z);
  }
  const tufts = (rnd, centers, n, size, colors, out = 1.04) => { // loose petals and tufts around the puffs, so their edges aren't smooth
    const P = [];
    for (let i = 0; i < n; i++) {
      const [x, y, z, r, flat] = centers[i % centers.length], u = rnd() * 2 - 1, a = rnd() * 6.283, s = Math.sqrt(1 - u * u), k = r * (out + 0.16 * rnd());
      const g = new THREE.CircleGeometry(size * (0.7 + 0.7 * rnd()), 5).rotateX(rnd() * 3).rotateY(rnd() * 6);
      P.push(paint(g, colors[i % colors.length]).translate(x + Math.cos(a) * s * k, y + (u < 0 ? u * 0.62 : u) * k * flat, z + Math.sin(a) * s * k));
    }
    return P;
  };
  // surf: GLSL that edits `vec3 c` given the place `p` and the surface's direction `n`
  const material = (surf = "", opts = {}) => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...opts });
    const extra = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>
          vec3 wN = normalize(cross(dFdx(vHazeW), dFdy(vHazeW)));
          { vec3 p = vHazeW, n = wN, c = diffuseColor.rgb; ${surf}
            diffuseColor.rgb = c * mix(0.72, 1.0, smoothstep(0.0, 0.7, p.y)); }`)
        .replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.rgb += diffuseColor.rgb * wGlow(vHazeW, inverseTransformDirection(normal, viewMatrix));");
    };
    lensify(m, extra);
    m.customProgramCacheKey = () => `${id}:` + surf + JSON.stringify(opts);
    return m;
  };
  // Triangles share their corners again: the pieces come in with three corners each, and the card
  // would work out the lens for every one of them.
  function share(geo) {
    if (geo.index) return geo;
    const at = Object.entries(geo.attributes), n = geo.attributes.position.count, seen = new Map(), index = new Uint32Array(n), keep = [];
    const f = new Float32Array(1), u = new Uint32Array(f.buffer);
    for (let i = 0; i < n; i++) {
      let h1 = 0x811c9dc5, h2 = 0x1b873593; // two hashes of the corner's numbers make one 53-bit key
      for (const [, a] of at) for (let k = 0; k < a.itemSize; k++) {
        f[0] = Math.round(a.array[i * a.itemSize + k] * 1e5) / 1e5 + 0;
        h1 = Math.imul(h1 ^ u[0], 0x01000193); h1 ^= h1 >>> 15; h2 = Math.imul(h2 + u[0], 0xcc9e2d51 | 0); h2 ^= h2 >>> 13;
      }
      const key = (h1 >>> 0) * 0x200000 + (h2 >>> 11);
      let j = seen.get(key);
      if (j === undefined) { j = keep.length; keep.push(i); seen.set(key, j); }
      index[i] = j;
    }
    const out = new THREE.BufferGeometry();
    for (const [name, a] of at) {
      const z = a.itemSize, arr = new a.array.constructor(keep.length * z);
      keep.forEach((i, j) => { for (let k = 0; k < z; k++) arr[j * z + k] = a.array[i * z + k]; });
      out.setAttribute(name, new THREE.BufferAttribute(arr, z, a.normalized));
    }
    return out.setIndex(new THREE.BufferAttribute(keep.length < 65536 ? new Uint16Array(index) : index, 1));
  }
  const CELL = 40; // copies are drawn in blocks this many meters wide, so blocks out of view can be skipped
  function add(parts, mat, at) {
    const geo = share(Array.isArray(parts) ? mergeGeometries(parts) : parts), made = [];
    const put = (m) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); made.push(m); return m; };
    if (!at) { geo.computeBoundingSphere(); put(new THREE.Mesh(geo, mat)).userData.ball = geo.boundingSphere; }
    else {
      const cells = new Map();
      for (const o of at) {
        const k = `${Math.floor((o.x ?? 0) / CELL)},${Math.floor((o.z ?? 0) / CELL)}`;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(o);
      }
      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (const list of at.length < 8 ? [at] : cells.values()) {
        const m = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((o, i) => {
          const s = o.s ?? 1;
          M.compose(new THREE.Vector3(o.x ?? 0, o.y ?? 0, o.z ?? 0), q.setFromEuler(e.set(0, o.r ?? 0, 0)),
            Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
          m.setMatrixAt(i, M);
          if (o.c != null) m.setColorAt(i, col.set(o.c));
        });
        m.computeBoundingSphere();
        m.userData.ball = m.boundingSphere;
        put(m);
      }
    }
    return { made, set castShadow(v) { for (const m of made) m.castShadow = v; } };
  }
  const light = (color) => lensify(new THREE.MeshBasicMaterial({ color }));
  return { paint, box, cyl, ball, lathe, extrude, limb, puff, tufts, material, add, light, share };
}
