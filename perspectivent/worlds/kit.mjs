// small helpers the places share: colored parts merged into one mesh, instanced copies, and a
// surface material that draws its detail (joints, grain) per pixel from the place in the world
export const NOISE = /* glsl */`
vec3 wRay = vec3(0.0, -1.0, 0.0); // which way the pixel looks, set by the earth before it asks for wPlan
float wh(vec2 q) { q = fract(q * vec2(0.1031, 0.1030)); q += dot(q, q.yx + 33.33); return fract((q.x + q.y) * q.y); }
float wn(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
float wfbm(vec2 q) { return 0.5 * wn(q) + 0.27 * wn(q * 2.1 + 5.2) + 0.15 * wn(q * 4.3 + 1.7) + 0.08 * wn(q * 8.9 + 9.1); }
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
  const CELL = 40; // copies are drawn in blocks this many meters wide, so blocks out of view can be skipped
  function add(parts, mat, at) {
    const geo = Array.isArray(parts) ? mergeGeometries(parts) : parts, made = [];
    const put = (m) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); made.push(m); return m; };
    if (!at) put(new THREE.Mesh(geo, mat));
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
  return { paint, box, cyl, ball, lathe, extrude, material, add, light };
}
