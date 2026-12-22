// Everything drawn in 3D: the room, the tail, the egg, and the two cameras (your eyes, and a view
// of the whole room from outside for the start screen and after a crash).
import * as THREE from "three";
import { HALF, RADIUS, STEP, RADIUS_GLSL, wallAhead, frontOf, endOf, lastIndex, settledIndex, tailPoint } from "./game.mjs";

const AROUND = 24;                              // sides of the tail's cross-section
const TILE = 2 * (2 * Math.PI * RADIUS);        // one skin tile is as long as two trips around the body
const LAMP = 1.1;                              // the light you carry
const coarse = matchMedia("(pointer: coarse)").matches;

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0f141c");
  const camera = new THREE.PerspectiveCamera(75, 1, 0.03, 420);
  scene.add(camera);

  // light from everywhere, a bit brighter from above, plus a lamp overhead that casts the shadows
  // (they show you where the tail and the egg are over the floor)
  scene.add(new THREE.HemisphereLight("#eaf4ff", "#5b7488", 2.1));
  const sun = new THREE.DirectionalLight("#fff3dc", 1.9);
  sun.position.set(3, 24, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 8, far: 40 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 5;
  scene.add(sun);
  // a faint light that travels with you, so nearby tail looks round from every side
  const lamp = new THREE.PointLight("#ffffff", LAMP, 9, 0);
  camera.add(lamp);

  // ---------- the room ----------
  const room = { uEye: { value: new THREE.Vector3() }, uWarn: { value: 1 } };
  const walls = new THREE.MeshLambertMaterial({ side: THREE.BackSide, dithering: true });
  walls.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, room);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt; varying vec3 vFace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position; vFace = -normal;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vAt; varying vec3 vFace; uniform vec3 uEye; uniform float uWarn;`)
      .replace("#include <color_fragment>", `
        vec3 f = step(.5, abs(vFace));
        vec2 at = f.x > .5 ? vAt.zy : f.y > .5 ? vAt.xz : vAt.xy;
        // each pair of walls has its own tint, so you can tell which way you're facing
        vec3 wall = f.x > .5 ? vec3(.105, .175, .30) : f.z > .5 ? vec3(.17, .15, .31)
                  : vFace.y > 0. ? vec3(.075, .19, .19) : vec3(.23, .30, .40);
        // tile lines, always about as thick, fading out where they'd be too fine to draw
        vec2 cell = at / 2. + .5, w = fwidth(cell);
        vec2 l = smoothstep(.013 + w, vec2(.013), abs(fract(cell - .5) - .5)) * clamp(1.4 - w * 4., 0., 1.);
        float line = max(l.x, l.y);
        // corners are darker, the way they are in a real room
        vec2 e = ${HALF.toFixed(1)} - abs(at);
        float shade = mix(.5, 1., (1. - .8 * exp(-e.x * .7)) * (1. - .8 * exp(-e.y * .7)));
        wall *= shade;
        wall = mix(wall, wall * 1.9 + .02, line);
        // the patch of wall you're about to reach turns red
        float near = uWarn * smoothstep(5., 1.6, distance(vAt, uEye));
        wall = mix(wall, vec3(.80, .05, .08), near * (.72 + .28 * line));
        diffuseColor.rgb = wall;`);
  };
  const cube = new THREE.Mesh(new THREE.BoxGeometry(2 * HALF, 2 * HALF, 2 * HALF), walls);
  cube.receiveShadow = true;
  scene.add(cube);
  // from outside you look in through the near walls, so a crash into one of those gets its own red mark
  const mark = new THREE.Mesh(cube.geometry, new THREE.ShaderMaterial({
    uniforms: room, transparent: true, depthWrite: false,
    vertexShader: "varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec3 vAt; uniform vec3 uEye; void main() { gl_FragColor = vec4(1., .3, .38, .8 * smoothstep(3.2, .4, distance(vAt, uEye))); }",
  }));
  scene.add(mark);

  // ---------- the tail: a tube that gets rings added at the front ----------
  const tail = { uFront: { value: 0 }, uEnd: { value: 0 }, uSkin: { value: null }, uBump: { value: null }, uHasSkin: { value: 0 }, uHasBump: { value: 0 }, uHit: { value: new THREE.Vector4() } };
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true;
  tail.uSkin.value = tail.uBump.value = blank;
  const VERT_HEAD = `attribute vec3 along; attribute vec2 aPath;
    uniform float uFront, uEnd; varying vec2 vSkin; varying vec3 vWorld; varying float vCap; ${RADIUS_GLSL}`;
  const VERT_POS = "vec3 transformed = position + normal * radiusAt(aPath.x);";
  const tubeVertex = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\n" + VERT_HEAD)
      .replace("#include <beginnormal_vertex>", `
        float slope = clamp((radiusAt(aPath.x + .05) - radiusAt(aPath.x - .05)) / .1, -6., 6.);
        vec3 objectNormal = normalize(normal - along * slope);`)
      .replace("#include <begin_vertex>", VERT_POS + `
        vSkin = vec2(aPath.y, ${(1 - 440 / 2048).toFixed(5)} + skinAt(aPath.x - uEnd) / ${TILE.toFixed(6)}); vWorld = transformed;
        vCap = smoothstep(.75, .4, uFront - aPath.x);`);
  };
  const skin = new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0, side: THREE.DoubleSide });
  skin.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, tail);
    tubeVertex(s);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec2 vSkin; varying vec3 vWorld; varying float vCap; uniform sampler2D uSkin, uBump; uniform float uHasSkin, uHasBump; uniform vec4 uHit;
        // stand-in pattern until the painted skin loads: a light belly and dark diamonds down the back
        vec3 plainSkin(vec2 uv) {
          float back = abs(uv.x - .5) * 2., d = back * 1.6 + abs(fract(uv.y * 3.) - .5) * 1.5, w = fwidth(d);
          vec3 c = mix(vec3(.10, .52, .24), vec3(.62, .80, .42), smoothstep(.72, .82, back));
          c = mix(c, vec3(.55, .85, .30), smoothstep(.62 + w, .62, d));
          return mix(c, vec3(.03, .22, .11), smoothstep(.50 + w, .50, d));
        }`)
      .replace("#include <color_fragment>", `
        diffuseColor.rgb = uHasSkin > .5 ? texture2D(uSkin, vSkin).rgb : plainSkin(vSkin);
        // scales would pinch together on the rounded front, so it's plain
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .10, .055), vCap);
        // the piece you ran into stays red
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .09, .14), uHit.w * smoothstep(1.9, 1., distance(vWorld, uHit.xyz)));
        // a little darker where it's close to a wall
        vec3 gap = ${HALF.toFixed(1)} - abs(vWorld);
        diffuseColor.rgb *= mix(.62, 1., smoothstep(0., 1.8, min(gap.x, min(gap.y, gap.z))));`)
      .replace("#include <normal_fragment_maps>", `
        if (uHasBump > .5) { // light the scales as real bumps, from their height map
          float h = texture2D(uBump, vSkin).r * .02 * (1. - vCap);
          h *= smoothstep(.08, .4, abs(dot(normal, normalize(vViewPosition)))); // no sparkle along the edges
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
          normal = normalize(abs(det) * normal - grad);
        }`);
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, tail); tubeVertex(s); s.vertexShader = s.vertexShader.replace("#include <beginnormal_vertex>", ""); };

  const VERTS = AROUND + 1;
  let cap = 0, geo = null, arr = null, rings = 0, first = 0; // ring k in the buffers is tail point first + k
  const tube = new THREE.Mesh(new THREE.BufferGeometry(), skin);
  tube.customDepthMaterial = depth;
  tube.castShadow = tube.receiveShadow = true;
  tube.frustumCulled = false;
  scene.add(tube);

  function allocate(n) {
    cap = n;
    geo?.dispose();
    geo = new THREE.BufferGeometry();
    arr = { position: 3, normal: 3, along: 3, aPath: 2 };
    for (const k in arr) {
      const a = new THREE.BufferAttribute(new Float32Array(cap * VERTS * arr[k]), arr[k]);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(k, a);
      arr[k] = a;
    }
    const idx = new Uint32Array((cap - 1) * AROUND * 6);
    let o = 0;
    for (let r = 0; r < cap - 1; r++) for (let j = 0; j < AROUND; j++) {
      const a = r * VERTS + j, b = a + VERTS;
      idx[o++] = a; idx[o++] = b; idx[o++] = a + 1; idx[o++] = a + 1; idx[o++] = b; idx[o++] = b + 1;
    }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    tube.geometry = geo;
  }

  let arcZero = 0; // distances are sent to the GPU relative to this, to keep them small
  const V = () => new THREE.Vector3();
  const c = V(), before = V(), after = V(), t = V(), up = V(), side = V(), n = V();
  function writeRing(k, p, prev, next, u, arc) {
    c.fromArray(p); t.fromArray(next).sub(before.fromArray(prev));
    if (t.lengthSq() < 1e-12) t.set(0, 0, -1);
    t.normalize();
    up.fromArray(u).addScaledVector(t, -up.dot(t));
    if (up.lengthSq() < 1e-8) up.set(t.y, t.z, t.x).addScaledVector(t, -(t.y * t.x + t.z * t.y + t.x * t.z));
    up.normalize();
    side.crossVectors(t, up);
    for (let j = 0; j <= AROUND; j++) {
      const a = (j / AROUND) * 2 * Math.PI, v = k * VERTS + j;
      n.copy(up).multiplyScalar(-Math.cos(a)).addScaledVector(side, -Math.sin(a)); // 0 is the belly, half way is the back
      arr.position.array.set([c.x, c.y, c.z], v * 3);
      arr.normal.array.set([n.x, n.y, n.z], v * 3);
      arr.along.array.set([t.x, t.y, t.z], v * 3);
      arr.aPath.array.set([arc - arcZero, j / AROUND], v * 2);
    }
  }
  function writePoint(g, i) {
    const p = tailPoint(g, i), last = lastIndex(g);
    writeRing(i - first, p.p, i > g.base ? tailPoint(g, i - 1).p : p.p, i < last ? tailPoint(g, i + 1).p : g.pos, p.up, i * STEP);
  }

  let drawn = null, settled = -1;
  function updateTail(g, whole, back) {
    const front = whole ? g.s + 0.45 - back : frontOf(g), end = Math.min(endOf(g), front);
    const lo = Math.max(g.base, Math.floor(end / STEP) - 1), last = lastIndex(g);
    if (g !== drawn || last + 2 - first >= cap) { // a new game, or out of room: start the buffers over
      const live = last - lo + 2;
      if (!cap || live * 1.6 > cap) allocate(Math.max(2048, live * 3));
      drawn = g; first = lo; settled = lo - 1;
      arcZero = Math.floor(lo * STEP / TILE) * TILE;
    }
    const from = settled + 1;
    for (let i = from; i <= last; i++) writePoint(g, i);
    settled = Math.max(settled, settledIndex(g) - 1);
    const tipUp = g.up, prev = tailPoint(g, last).p;
    const gapToTip = g.s - last * STEP;
    writeRing(last + 1 - first, g.pos, gapToTip > 1e-3 ? prev : tailPoint(g, last - 1).p, g.pos.map((x, k) => x + g.fwd[k] * 0.02), tipUp, whole ? g.s : Math.max(g.s, front));
    rings = last + 2 - first;
    for (const k in arr) {
      arr[k].clearUpdateRanges();
      const size = arr[k].itemSize * VERTS;
      arr[k].addUpdateRange((from - first) * size, (rings - (from - first)) * size);
      arr[k].needsUpdate = true;
    }
    const skip = lo - first;
    geo.setDrawRange(skip * AROUND * 6, Math.max(0, rings - 1 - skip) * AROUND * 6);
    tail.uFront.value = front - arcZero;
    tail.uEnd.value = end - arcZero;
  }

  // ---------- the head (you only see it from outside) ----------
  const head = new THREE.Group();
  const NOSE = 1.4; // how far the head reaches ahead of its center
  let scalp;
  {
    const green = new THREE.MeshStandardMaterial({ color: "#2f9d57", roughness: 0.45 });
    const jaw = new THREE.MeshStandardMaterial({ color: "#b9d98a", roughness: 0.5 });
    scalp = green;
    const ball = new THREE.SphereGeometry(1, 40, 28);
    const skull = new THREE.SphereGeometry(1, 48, 32).rotateY(-Math.PI / 2).rotateX(-Math.PI / 2); // so the skin runs nose to neck
    const add = (mat, pos, scale, shape = ball) => { const m = new THREE.Mesh(shape, mat); m.position.set(...pos); m.scale.set(...scale); m.castShadow = m.receiveShadow = true; head.add(m); return m; };
    add(green, [0, 0.06, -0.3], [0.62, 0.42, 0.88], skull);
    add(jaw, [0, -0.1, -0.3], [0.5, 0.28, 0.8]);
    const white = new THREE.MeshStandardMaterial({ color: "#ffe08a", roughness: 0.2 });
    const black = new THREE.MeshStandardMaterial({ color: "#10140f", roughness: 0.15 });
    for (const s of [-1, 1]) {
      add(white, [s * 0.42, 0.28, -0.55], [0.17, 0.17, 0.17]);
      add(black, [s * 0.51, 0.31, -0.63], [0.07, 0.13, 0.09]);
    }
    const pink = new THREE.MeshStandardMaterial({ color: "#ff5a6e", roughness: 0.6 });
    for (const s of [-1, 1]) { const m = add(pink, [s * 0.05, -0.1, -1.36], [0.03, 0.02, 0.22]); m.rotation.y = -s * 0.28; }
    add(pink, [0, -0.1, -1.12], [0.03, 0.02, 0.2]);
    head.scale.setScalar(1.15);
  }
  head.visible = false;
  scene.add(head);

  // ---------- the egg ----------
  const profile = [];
  for (let i = 0; i <= 48; i++) { // a hen's egg: a circle whose top half is stretched
    const a = (i / 48) * Math.PI, y = -Math.cos(a);
    profile.push(new THREE.Vector2(Math.max(0, Math.sin(a)) * 0.42 * (1 - 0.1 * y), y * (y > 0 ? 0.62 : 0.48)));
  }
  const shell = new THREE.MeshStandardMaterial({ color: "#f6e3c5", roughness: 0.55, emissive: "#f6e3c5", emissiveIntensity: 0.26 });
  shell.onBeforeCompile = (s) => { // small brown speckles
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vEgg;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvEgg = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vEgg;
      vec3 rnd(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }`)
      .replace("#include <color_fragment>", `
        vec3 q = vEgg * 9.; float spot = 0.;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
          vec3 o = floor(q) + vec3(x, y, z), r = rnd(o + 40.);
          float size = .30 * max(0., r.x - .45), d = distance(q, o + r), w = fwidth(d);
          spot = max(spot, smoothstep(size + w, size - w, d) * step(.45, r.x));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .22, .10), spot * .55);`);
  };
  const egg = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), shell);
  egg.rotation.set(0.25, 0, -0.3);
  egg.castShadow = true;
  scene.add(egg);
  // where the tail hides the egg, a faint outline of it shows through
  const ghost = new THREE.Mesh(egg.geometry, new THREE.MeshBasicMaterial({ color: "#f6e3c5", transparent: true, opacity: 0.28, depthFunc: THREE.GreaterDepth, depthWrite: false }));
  egg.add(ghost);

  // bits of shell that fly past when you eat one
  const BITS = 26, bits = new THREE.InstancedMesh(new THREE.CircleGeometry(0.032, 3), new THREE.MeshStandardMaterial({ color: "#fff1d8", roughness: 0.6, side: THREE.DoubleSide }), BITS);
  bits.frustumCulled = false; bits.visible = false;
  scene.add(bits);
  let bitList = [], bitAge = 9, eggAge = 9;
  function burst(at, fwd) {
    bitAge = 0; eggAge = 0;
    bitList = Array.from({ length: BITS }, () => ({
      from: Math.random() * 6.3,
      p: new THREE.Vector3(...at.map((c) => c + (Math.random() - 0.5) * 0.8)), spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()).normalize(),
      v: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(2 + Math.random() * 2.5).addScaledVector(new THREE.Vector3(...fwd), 8.5),
    }));
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = V();
  function updateBits(dt) {
    bitAge += dt; eggAge += dt;
    bits.visible = bitAge < 0.7;
    if (bits.visible) bitList.forEach((b, i) => {
      b.p.addScaledVector(b.v, dt); b.v.y -= 9 * dt;
      m4.compose(b.p, q4.setFromAxisAngle(b.spin, b.from + bitAge * 14), s3.setScalar((1 - (bitAge / 0.7) ** 2) * Math.min(1, b.p.distanceTo(camera.position) / 1.2)));
      bits.setMatrixAt(i, m4);
    });
    bits.instanceMatrix.needsUpdate = true;
    const k = Math.min(1, eggAge / 0.35);
    egg.scale.setScalar(k < 1 ? 1 - (1 - k) ** 3 : 1);
  }

  // ---------- cameras ----------
  let W = 1, H = 1, quality = 1;
  function resize(w, h) {
    W = w; H = h;
    renderer.setPixelRatio(devicePixelRatio * quality);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
  }
  function setQuality(q) { quality = q; resize(W, H); }
  const FAR_FOV = 40;
  const basis = new THREE.Matrix4(), x3 = V(), z3 = V();
  const eyeQ = new THREE.Quaternion(), farQ = new THREE.Quaternion(), farP = V();
  const far = { x: 0, y: 0 };                     // how far to slide the picture, in half-screens
  /** Back out over a top corner until the whole room fits in part of the screen (fractions of it). */
  function outside({ x0, y0, x1, y1 }) {
    const dir = V().set(0.72, 0.52, 1).normalize(), ty = Math.tan((FAR_FOV * Math.PI) / 360), tx = ty * camera.aspect;
    farQ.setFromRotationMatrix(basis.lookAt(dir, V(), new THREE.Vector3(0, 1, 0)));
    const inv = farQ.clone().invert(), corners = [];
    for (let i = 0; i < 8; i++) corners.push(V().set(i & 1 ? HALF : -HALF, i & 2 ? HALF : -HALF, i & 4 ? HALF : -HALF).applyQuaternion(inv));
    const box = (d) => {
      const xs = corners.map((c) => c.x / (d - c.z) / tx), ys = corners.map((c) => c.y / (d - c.z) / ty);
      return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    };
    let lo = 18, hi = 400;
    for (let i = 0; i < 30; i++) {
      const d = (lo + hi) / 2, b = box(d);
      if (b[1] - b[0] > 2 * (x1 - x0) || b[3] - b[2] > 2 * (y1 - y0)) lo = d; else hi = d;
    }
    const b = box(hi);
    farP.copy(dir).multiplyScalar(hi);
    far.x = x0 + x1 - 1 - (b[0] + b[1]) / 2;
    far.y = 1 - (y0 + y1) - (b[2] + b[3]) / 2;
  }
  /** out: 0 is through the snake's eyes, 1 is the whole room from outside. */
  function render(g, { out = 0, dt = 0, shake = 0, free = { x0: 0, y0: 0, x1: 1, y1: 1 } } = {}) {
    updateBits(dt);
    // a head that hit the wall is drawn with its nose against it, not sticking through
    const whole = out > 0.07; // by then the camera has risen clear of the neck
    const back = whole && g.dead === "wall" ? Math.max(0, NOSE - wallAhead(g.pos, g.fwd)) : 0;
    updateTail(g, whole, back);
    const pos = x3.set(0, 0, 0).fromArray(g.pos), fwd = z3.fromArray(g.fwd);
    basis.lookAt(pos, V().copy(pos).add(fwd), up.fromArray(g.up));
    eyeQ.setFromRotationMatrix(basis);
    head.visible = whole;
    if (back) head.position.fromArray(tailPoint(g, Math.round((g.s - back) / STEP)).p); else head.position.copy(pos);
    head.quaternion.copy(eyeQ);
    const eye = V().copy(pos);
    if (g.dead) eye.addScaledVector(fwd, -0.35); // just outside what you hit
    if (out > 0) {
      const k = out * out * (3 - 2 * out);
      outside(free);
      // straight back into the room first, then out, watching the crash the whole way
      const via = V().copy(pos).addScaledVector(fwd, -6);
      camera.position.copy(eye).multiplyScalar((1 - k) ** 2).addScaledVector(via, 2 * k * (1 - k)).addScaledVector(farP, k * k)
        .addScaledVector(up, 1.6 * Math.min(1, out * 9) * (1 - k));
      if (k < 1) {
        const at = V().copy(pos).addScaledVector(fwd, 0.5 * (1 - k)).multiplyScalar(1 - k);
        const over = V().copy(up).multiplyScalar(1 - k).add(V().set(0.01, k, 0.01));
        camera.quaternion.setFromRotationMatrix(basis.lookAt(camera.position, at, over));
      } else camera.quaternion.copy(farQ);
    } else { camera.position.copy(eye); camera.quaternion.copy(eyeQ); }
    if (shake) camera.position.addScaledVector(up, Math.sin(shake * 40) * 0.07 * shake).addScaledVector(V().crossVectors(fwd, up), Math.sin(shake * 53) * 0.07 * shake);
    // 75 degrees up and down, or more on a tall screen, so the sides aren't too narrow
    const tall = Math.min(100, Math.max(75, (2 * Math.atan(Math.tan((62 * Math.PI) / 360) / camera.aspect) * 180) / Math.PI));
    camera.fov = tall + (FAR_FOV - tall) * Math.min(1, out * 1.1);
    // slide the picture so the room sits in the part of the screen the menu doesn't cover
    if (out > 0) camera.setViewOffset(W, H, (-far.x * out * W) / 2, (far.y * out * H) / 2, W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    lamp.intensity = LAMP * (1 - out);
    room.uEye.value.copy(pos); room.uWarn.value = g.dead === "wall" ? 1 : 1 - out;
    mark.visible = out > 0 && g.dead === "wall";
    tail.uHit.value.set(...g.pos, g.dead === "tail" ? 1 : 0);
    egg.position.fromArray(g.egg);
    renderer.render(scene, camera);
  }

  /** Where the egg is on screen: { x, y } in -1..1 when you can see it, or the angle to turn toward it. */
  function findEgg(g) {
    camera.updateMatrixWorld();
    const p = V().fromArray(g.egg).applyMatrix4(camera.matrixWorldInverse);
    const ty = Math.tan((camera.fov * Math.PI) / 360), tx = ty * camera.aspect;
    if (p.z < -0.1 && Math.abs(p.x / p.z) < tx * 0.97 && Math.abs(p.y / p.z) < ty * 0.97) return { seen: true };
    return { seen: false, angle: Math.atan2(p.y, p.x) };
  }

  /** The painted skin: x goes around the body (the edges meet on the belly), y along it, head at the top. */
  function setSkin(url, bumpUrl) {
    const load = (u, color) => new Promise((ok, no) => new THREE.TextureLoader().load(u, (tex) => {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      if (color) tex.colorSpace = THREE.SRGBColorSpace;
      ok(tex);
    }, undefined, no));
    load(url, true).then((tex) => { tail.uSkin.value = tex; tail.uHasSkin.value = 1;
      const top = tex.clone(); // the head gets the stretch of skin with one dark band, at the back
      top.repeat.set(1, 0.36); top.offset.set(0, 0.636);
      scalp.map = top; scalp.color.set("#ffffff"); scalp.needsUpdate = true;
    }, () => {});
    if (bumpUrl) load(bumpUrl, false).then((tex) => { tail.uBump.value = tex; tail.uHasBump.value = 1; }, () => {});
  }

  return { render, resize, setQuality, burst, findEgg, setSkin, get quality() { return quality; }, renderer };
}
