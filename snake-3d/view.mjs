// Everything drawn in 3D: the room, the tail, the egg, and the two cameras (your eyes, and a view
// of the whole room from outside for the start screen and after a crash).
import * as THREE from "three";
import { HALF, RADIUS, STEP, RADIUS_GLSL, wallAhead, frontOf, endOf, lastIndex, settledIndex, tailPoint, nearestOnTail } from "./game.mjs";
import { createHead, NOSE } from "./head.mjs";
import { bendNeck } from "./neck.mjs";
import { planWatch, along as curve } from "./watch.mjs";

const PANEL = (2 * HALF) / 6;                   // the walls are 6 by 6 panels
const AROUND = 24;                              // sides of the tail's cross-section
const TILE = 2 * (2 * Math.PI * RADIUS);        // one skin tile is as long as two trips around the body
const LAMP = 1.1;                              // the light you carry
const coarse = matchMedia("(pointer: coarse)").matches;

/** Over a top corner: where the outside view starts. */
export const CORNER = { yaw: 0.62, pitch: 0.4, zoom: 1 };

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  renderer.setClearColor("#0f141c");
  renderer.autoClear = false;
  const camera = new THREE.PerspectiveCamera(75, 1, 0.03, 420);
  scene.add(camera);

  // light from everywhere, a bit brighter from above, plus a lamp overhead that casts the shadows
  // (they show you where the tail and the egg are over the floor)
  scene.add(new THREE.HemisphereLight("#eaf4ff", "#5b7488", 2.1));
  const sun = new THREE.DirectionalLight("#fff3dc", 1.9);
  sun.position.set(3, 24, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -8.5, right: 8.5, top: 8.5, bottom: -8.5, near: 8, far: 40 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 5;
  scene.add(sun);
  // a faint light that travels with you, so nearby tail looks round from every side
  const lamp = new THREE.PointLight("#ffffff", LAMP, 9, 0);
  camera.add(lamp);

  // ---------- the room ----------
  const room = { uEye: { value: new THREE.Vector3() }, uWarn: { value: 1 } };
  const walls = new THREE.MeshLambertMaterial({ side: THREE.BackSide, dithering: true, transparent: true });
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
        vec2 cell = (at + ${HALF.toFixed(2)}) / ${PANEL.toFixed(5)}, w = fwidth(cell);
        vec2 l = smoothstep(.013 + w, vec2(.013), abs(fract(cell - .5) - .5)) * clamp(1.4 - w * 4., 0., 1.);
        float line = max(l.x, l.y);
        // corners are darker, the way they are in a real room
        vec2 e = ${HALF.toFixed(2)} - abs(at);
        float shade = mix(.5, 1., (1. - .8 * exp(-e.x * .7)) * (1. - .8 * exp(-e.y * .7)));
        wall *= shade;
        wall = mix(wall, wall * 1.9 + .02, line);
        // the patch of wall you're about to reach turns red
        float near = uWarn * smoothstep(4.2, 1.9, distance(vAt, uEye));
        wall = mix(wall, vec3(.80, .05, .08), near * (.72 + .28 * line));
        // each panel is a dim mirror: the reflections are already on screen behind the wall, and they
        // show through it, more at a glancing angle. The lines between panels aren't mirrors.
        float glance = 1. - abs(dot(normalize(vAt - cameraPosition), vFace));
        float mirror = mix(MIRROR_LOW, MIRROR_HIGH, glance * glance * glance) * (1. - line) * (1. - .55 * near);
        diffuseColor = vec4(wall, 1. - mirror);`.replace("MIRROR_LOW", "0.34").replace("MIRROR_HIGH", "0.62"));
  };
  const cube = new THREE.Mesh(new THREE.BoxGeometry(2 * HALF, 2 * HALF, 2 * HALF), walls);
  cube.receiveShadow = true;
  scene.add(cube);
  // from outside you look in through the near walls, so a crash into one of those gets its own red mark,
  // hollow in the middle so it doesn't cover the face
  const mark = new THREE.Mesh(cube.geometry, new THREE.ShaderMaterial({
    uniforms: room, transparent: true, depthWrite: false,
    vertexShader: "varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec3 vAt; uniform vec3 uEye; void main() { gl_FragColor = vec4(1., .3, .38, .5 * smoothstep(3.2, 1.3, distance(vAt, uEye)) * smoothstep(.2, 1.5, distance(vAt, uEye))); }",
  }));
  scene.add(mark);

  // ---------- the tail: a tube that gets rings added at the front ----------
  const tail = { uFront: { value: 0 }, uEnd: { value: 0 }, uSkin: { value: null }, uBump: { value: null }, uHasSkin: { value: 0 }, uHasBump: { value: 0 }, uHead: { value: 0 }, uBite: { value: new THREE.Vector3() }, uGulp: { value: [0, 1, 2].map(() => new THREE.Vector2()) } };
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true;
  tail.uSkin.value = tail.uBump.value = blank;
  const VERT_HEAD = `attribute vec3 along; attribute vec2 aPath;
    uniform float uFront, uEnd, uHead; varying vec2 vSkin; varying vec3 vWorld; varying float vCap, vArc; ${RADIUS_GLSL}`;
  const VERT_POS = "vec3 transformed = position + normal * radiusAt(aPath.x);";
  const tubeVertex = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\n" + VERT_HEAD)
      .replace("#include <beginnormal_vertex>", `
        float slope = clamp((radiusAt(aPath.x + .05) - radiusAt(aPath.x - .05)) / .1, -6., 6.);
        vec3 objectNormal = normalize(normal - along * slope);`)
      .replace("#include <begin_vertex>", VERT_POS + `
        vSkin = vec2(aPath.y, skinAt(aPath.x) / ${TILE.toFixed(6)}); vWorld = transformed; vArc = aPath.x;
        vCap = smoothstep(.75, .4, uFront - aPath.x);`);
  };
  const skin = new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0, side: THREE.DoubleSide });
  skin.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, tail);
    tubeVertex(s);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec2 vSkin; varying vec3 vWorld; varying float vCap, vArc; uniform sampler2D uSkin, uBump; uniform float uHasSkin, uHasBump; uniform vec3 uBite;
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
        // the piece you bit turns red
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .09, .14), uBite.y * smoothstep(.95, .6, abs(vArc - uBite.x)));
        // a little darker where it's close to a wall
        vec3 gap = ${HALF.toFixed(2)} - abs(vWorld);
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
  depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, tail); tubeVertex(s); };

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
  // after a tail crash the neck is bent (see bite below), so its points aren't on the path anymore
  let neck = null;
  const spine = (g, i) => (neck && i >= neck.from ? neck.points[i - neck.from] : tailPoint(g, i));
  const tipOf = (g) => neck?.tip || { p: g.pos, fwd: g.fwd, up: g.up };
  function writePoint(g, i) {
    const p = spine(g, i), last = lastIndex(g);
    writeRing(i - first, p.p, i > g.base ? spine(g, i - 1).p : p.p, i < last ? spine(g, i + 1).p : tipOf(g).p, p.up, i * STEP);
  }

  let drawn = null, settled = -1;
  function updateTail(g, whole, back) {
    const front = whole ? g.s - 0.12 - back : frontOf(g), end = Math.min(endOf(g), front);
    const lo = Math.max(g.base, Math.floor(end / STEP) - 1), last = lastIndex(g);
    if (g !== drawn || last + 2 - first >= cap) { // a new game, or out of room: start the buffers over
      const live = last - lo + 2;
      if (!cap || live * 1.6 > cap) allocate(Math.max(2048, live * 3));
      drawn = g; first = lo; settled = lo - 1;
      arcZero = Math.floor(lo * STEP / TILE) * TILE;
    }
    if (neck) settled = Math.min(settled, neck.from - 2);
    const from = settled + 1;
    for (let i = from; i <= last; i++) writePoint(g, i);
    settled = Math.max(settled, settledIndex(g) - 1);
    const { p: tip, fwd, up: tipUp } = tipOf(g), prev = spine(g, last).p;
    const gapToTip = g.s - last * STEP;
    writeRing(last + 1 - first, tip, gapToTip > 1e-3 ? prev : spine(g, last - 1).p, tip.map((x, k) => x + fwd[k] * 0.02), tipUp, whole ? g.s : Math.max(g.s, front));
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
    tail.uHead.value = g.s - arcZero;
  }

  // ---------- the head (you only see it from outside) ----------
  const rig = createHead(), head = rig.group, scalp = rig.scalp;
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
  // the one being swallowed: it flies into the mouth, and then a lump goes down the neck
  const meal = new THREE.Mesh(egg.geometry, shell);
  meal.castShadow = true; meal.visible = meal.userData.on = false;
  scene.add(meal);
  const GULP = 0.2, mealFrom = V(), throat = V();
  let mealAge = 9, lumps = [];
  /** Swallow the egg that was here. */
  function eat(at) { mealFrom.fromArray(at); mealAge = 0; eggAge = 0; }
  function updateMeal(dt, whole) {
    const was = mealAge;
    mealAge += dt;
    const on = mealAge < GULP, k = Math.min(1, mealAge / GULP);
    meal.userData.on = on; meal.visible = on && whole;
    meal.position.copy(mealFrom).lerp(throat.set(0, -0.2, -0.2).applyMatrix4(head.matrixWorld), k * k);
    meal.quaternion.copy(egg.quaternion);
    meal.scale.setScalar(1 - 0.5 * k * k);
    if (was < GULP && !on) { rig.gulp(); lumps.unshift(0); lumps.length = Math.min(3, lumps.length); }
    lumps = lumps.map((d) => d + dt * 9).filter((d) => d < 16);
    return on;
  }
  // bits of shell that fly past when you eat one
  function shard() { // a curved scrap of eggshell with a ragged edge
    const g = new THREE.CircleGeometry(0.045, 9), p = g.attributes.position;
    [1, 1, 0.62, 0.9, 0.55, 0.8, 1.05, 0.6, 0.85, 0.7, 1].forEach((k, i) => p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, i ? -0.03 * k * k : 0));
    g.computeVertexNormals();
    return g;
  }
  const BITS = 12, bits = new THREE.InstancedMesh(shard(), new THREE.MeshStandardMaterial({ color: "#fff1d8", roughness: 0.6, side: THREE.DoubleSide }), BITS);
  bits.frustumCulled = false; bits.visible = false;
  scene.add(bits);
  let bitList = [], bitAge = 9, eggAge = 9;
  function burst(at, fwd) {
    bitAge = 0;
    const f = V().set(...fwd), u = V().set(f.y, f.z, f.x).cross(f).normalize(), w = V().crossVectors(f, u);
    bitList = Array.from({ length: BITS }, (_, i) => { // outward in a ring, so they pass around you
      const a = (i / BITS) * 6.283 + Math.random() * 0.4, dir = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
      return {
        size: 0.6 + Math.random() * 0.8, from: Math.random() * 6.3, spin: V().randomDirection(),
        p: V().set(...at).addScaledVector(dir, 0.35), v: dir.multiplyScalar(3.5 + Math.random() * 2).addScaledVector(f, 2 + Math.random() * 2),
      };
    });
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = V();
  function updateBits(dt) {
    bitAge += dt; eggAge += dt;
    bits.visible = bitAge < 0.7;
    if (bits.visible) bitList.forEach((b, i) => {
      b.p.addScaledVector(b.v, dt); b.v.y -= 9 * dt;
      m4.compose(b.p, q4.setFromAxisAngle(b.spin, b.from + bitAge * 14), s3.setScalar(b.size * (1 - (bitAge / 0.7) ** 2) * Math.min(1, b.p.distanceTo(camera.position) / 1.2)));
      bits.setMatrixAt(i, m4);
    });
    bits.instanceMatrix.needsUpdate = true;
    const k = Math.min(1, eggAge / 0.35);
    egg.scale.setScalar(k < 1 ? 1 - (1 - k) ** 3 : 1);
  }

  // ---------- reflections ----------
  // Each wall is a flat mirror, so what you see in it is the snake and the egg flipped to the other
  // side of that wall. They're drawn first, then the walls go over them, partly see-through. Only
  // the snake and the egg are flipped, never the walls, so there's one bounce and no mirror tunnel.
  const mirrors = new THREE.Scene();
  const mirrorTail = { ...tail, uFront: { value: 0 } };  // in a mirror you see your whole self, head included
  const mirrorFragment = (paint) => `
    varying vec3 vReal, vShown, vN; varying vec2 vSkin; uniform vec3 uWall; uniform sampler2D uSkin; uniform vec3 uColor; uniform float uHasSkin; uniform vec3 uBite; varying vec3 vTint; varying float vArc;
    void main() {
      float to = dot(vShown - cameraPosition, uWall), from = ${HALF.toFixed(2)} - dot(cameraPosition, uWall);
      if (from < 0. || dot(vReal, uWall) > ${HALF.toFixed(2)}) discard;          // behind this mirror
      vec3 hit = abs(cameraPosition + (vShown - cameraPosition) * from / to) * (1. - abs(uWall));
      if (max(hit.x, max(hit.y, hit.z)) > ${HALF.toFixed(2)}) discard;           // past its edge
      vec3 n = normalize(vN);
      vec3 light = mix(vec3(.24, .30, .36), vec3(.62, .65, .68), n.y * .5 + .5) + vec3(.6, .57, .52) * max(0., dot(n, normalize(vec3(3., 24., 2.))));
      vec3 c = ${paint} * light;
      float deep = ${HALF.toFixed(2)} - dot(vReal, uWall);                       // softer the farther it is from the glass
      gl_FragColor = vec4(mix(c, vec3(.005, .007, .012), .6 * smoothstep(0., ${(2 * HALF).toFixed(1)}, deep)), 1.);
      #include <colorspace_fragment>
    }`;
  const mirrorEnd = `vN = nn; vReal = at; vShown = at + uWall * 2. * (${HALF.toFixed(2)} - dot(at, uWall));
      gl_Position = projectionMatrix * viewMatrix * vec4(vShown, 1.);`;
  const walls6 = [];
  const solids = [egg, meal, ...rig.parts];
  for (const n of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    const uWall = { value: V().set(...n) }, group = new THREE.Group();
    const tubeCopy = new THREE.Mesh(tube.geometry, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...mirrorTail, uWall, uColor: { value: new THREE.Color() } },
      vertexShader: `attribute vec3 along; attribute vec2 aPath; uniform float uFront, uEnd, uHead; uniform vec3 uWall;
        varying vec3 vReal, vShown, vN, vTint; varying float vArc; varying vec2 vSkin; ${RADIUS_GLSL}
        void main() {
          vec3 at = position + normal * radiusAt(aPath.x), nn = normal; vArc = aPath.x; vTint = vec3(1.); vSkin = vec2(aPath.y, skinAt(aPath.x) / ${TILE.toFixed(6)}); ${mirrorEnd} }`,
      // the skin is read a little blurred, since these aren't perfect mirrors
      fragmentShader: mirrorFragment("mix(mix(vec3(.05, .35, .16), texture2D(uSkin, vSkin, 2.5).rgb, uHasSkin), vec3(1., .09, .14), uBite.y * smoothstep(.95, .6, abs(vArc - uBite.x)))"),
    }));
    tubeCopy.userData.tube = true;
    group.add(tubeCopy);
    for (const m of solids) {
      const copy = new THREE.Mesh(m.geometry, new THREE.ShaderMaterial({
        side: THREE.DoubleSide, uniforms: { uWall, uColor: { value: m.material.color }, uSkin: tail.uSkin, uHasSkin: tail.uHasSkin, uBite: tail.uBite },
        vertexColors: !!m.material.vertexColors,
        vertexShader: `uniform vec3 uWall; varying vec3 vReal, vShown, vN, vTint; varying float vArc; varying vec2 vSkin;
          void main() { vArc = 0.; vTint = ${m.material.vertexColors ? "color" : "vec3(1.)"}; vec3 at = (modelMatrix * vec4(position, 1.)).xyz, nn = mat3(modelMatrix) * normal; vSkin = uv * vec2(1., .36) + vec2(0., .636); ${mirrorEnd} }`,
        fragmentShader: mirrorFragment(m.material === scalp ? "mix(uColor, texture2D(uSkin, vSkin, 1.5).rgb, uHasSkin)" : "uColor * vTint"),
      }));
      copy.matrixAutoUpdate = false;
      copy.userData.of = m;
      group.add(copy);
    }
    group.children.forEach((c) => (c.frustumCulled = false));
    const face = new THREE.Box3(V().setScalar(-HALF), V().setScalar(HALF));
    n.forEach((s, k) => { const e = "xyz"[k]; if (s) face.min[e] = face.max[e] = s * HALF; });
    walls6.push({ group, face });
    mirrors.add(group);
  }
  const seen = new THREE.Frustum();
  function drawMirrors(front) {
    mirrorTail.uFront.value = front - arcZero;
    head.updateMatrixWorld(true); egg.updateMatrixWorld(true); meal.updateMatrixWorld(true); camera.updateMatrixWorld();
    seen.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { group, face } of walls6) {
      group.visible = seen.intersectsBox(face);
      if (group.visible) for (const c of group.children) {
        if (c.userData.tube) { if (c.geometry !== geo) c.geometry = geo; }
        else { c.matrix.copy(c.userData.of.matrixWorld); c.visible = c.userData.of.userData.on ?? true; }
      }
    }
    // three uploads a shape once per frame number, and the shadow pass of the last draw already used this
    // one up, which left the mirrored tail a draw behind. A new number gets it uploaded now.
    renderer.info.render.frame++;
    renderer.render(mirrors, camera);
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
  /** From outside, looking at the middle of the room, far enough back that it fits in part of the
   *  screen (fractions of it) whichever way it's turned. The walls only show from the inside, so
   *  you always look in past the near ones. */
  function outside({ x0, y0, x1, y1 }, { yaw, pitch, zoom }) {
    const ty = Math.tan((FAR_FOV * Math.PI) / 360), tx = ty * camera.aspect;
    const wide = HALF * Math.SQRT2, high = HALF * Math.cos(pitch) + wide * Math.sin(Math.abs(pitch)), near = wide * Math.cos(pitch) + HALF * Math.sin(Math.abs(pitch));
    const room = Math.max(wide / (tx * (x1 - x0)), high / (ty * (y1 - y0))) + near * 0.35; // the widest and tallest parts are a bit nearer than the middle
    farP.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(room / zoom);
    farQ.setFromRotationMatrix(basis.lookAt(farP, V(), new THREE.Vector3(0, 1, 0)));
    far.x = x0 + x1 - 1;
    far.y = 1 - (y0 + y1);
  }
  // ---------- biting your own tail ----------
  // The head pulls back with its mouth open, strikes, and bites the spot it ran into. The end of the
  // neck and the head go where the bite needs them, and bendNeck works out the bend in between.
  const STRIKE = 1.25, REAR = 1.35;                   // when, and how far back it goes first
  const JAWS = V().set(0, -0.48, -0.92);              // the middle of what's bitten, from the end of the neck
  const ramp = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  let bitten = null;
  const biteQ = new THREE.Quaternion(), headQ = new THREE.Quaternion(), headP = V();
  function findBite(g) {
    const arc = nearestOnTail(g, g.pos), i = Math.round(arc / STEP), at = V().fromArray(tailPoint(g, i).p);
    const along = V().fromArray(tailPoint(g, Math.min(i + 1, lastIndex(g))).p).sub(V().fromArray(tailPoint(g, Math.max(i - 1, g.base)).p)).normalize();
    const flat = (v) => v.addScaledVector(along, -v.dot(along));
    // straight at the tail from the side you came from, with the mouth across it
    const dir = flat(V().fromArray(g.fwd)).addScaledVector(flat(at.clone().sub(V().fromArray(g.pos))), 0.8).normalize();
    const over = V().crossVectors(along, dir);
    if (over.dot(V().fromArray(g.up)) < 0) over.negate();
    const look = dir.clone().addScaledVector(over, 0.3).normalize(); // the jaw opens farther down than the top does up
    biteQ.setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), look, over));
    const found = { g, arc, at, dir, q: biteQ.clone(), bend: bendNeck(g, arc) };
    // plan the camera around the snake as it will be, neck bent and all
    const face = [V().set(0, 0, -1), V().set(0, 1, 0)].map((v) => v.applyQuaternion(found.q).toArray());
    const [ready, bit] = [REAR, 0].map((back) => jawsAt(found, back));
    const body = [], bent = bendNeck(g, arc)(bit.toArray(), ...face, 240);
    for (let i = Math.max(g.base, Math.ceil(endOf(g) / STEP)); i < bent.from; i++) body.push(tailPoint(g, i).p);
    for (let i = bent.from; i * STEP < frontOf(g); i++) body.push(tailPoint(g, i).p);
    const mid = (p) => p.clone().add(V().set(0, 0.1, -0.5).applyQuaternion(found.q)).toArray();
    found.watch = planWatch({
      body, neck: bent.points.map((p) => p.p), heads: [mid(ready), mid(bit)], eye: g.pos, fwd: g.fwd,
      at: at.toArray(), dir: dir.toArray(), over: over.toArray(), side: along.toArray(), far: farP.toArray(),
    });
    return found;
  }
  /** Where the neck ends for the jaws to be this far short of the bite. */
  function jawsAt({ at, dir, q }, back) {
    const p = JAWS.clone().applyQuaternion(q).negate().add(at).addScaledVector(dir, -back);
    return p.clampScalar(-HALF + 0.55, HALF - 0.55);
  }
  /** Where the head is this long after the crash, and how open the mouth is. */
  function bite(g, since) {
    const { q, bend } = bitten;
    const rear = ramp(0.55, 1, since), hit = ramp(STRIKE, STRIKE + 0.14, since);
    // now and then it tugs at it
    const beat = Number.isFinite(since) ? (since - STRIKE) % 2.4 : 0, tug = since > STRIKE + 1 ? Math.sin(ramp(0, 0.5, beat) * Math.PI * 4) * 0.5 : 0;
    headP.copy(jawsAt(bitten, REAR * (1 - hit) + 0.09 * Math.abs(tug)));
    headP.lerp(V().fromArray(g.pos), 1 - rear);
    headQ.copy(eyeQ).slerp(q, rear);
    if (tug) headQ.multiply(q4.setFromAxisAngle(s3.set(0, 0, 1), tug * 0.14));
    neck = bend(headP.toArray(), V().set(0, 0, -1).applyQuaternion(headQ).toArray(), V().set(0, 1, 0).applyQuaternion(headQ).toArray(), since === Infinity ? 240 : 0);
    const shut = ramp(STRIKE + 0.1, STRIKE + 0.17, since);
    tail.uBite.value.z = 0.16 * shut + 0.05 * Math.abs(tug);
    return ramp(0.65, 1.05, since) * (1 - 0.3 * shut);
  }

  // After a wall crash the head is drawn far enough back along its path that none of it is past a wall.
  const EDGES = [[0, 0, -NOSE - 0.2], [0.8, 0, -0.4], [-0.8, 0, -0.4], [0.5, 0.52, -0.7], [-0.5, 0.52, -0.7], [0, -0.45, -0.4], [0.42, -0.1, -1.18], [-0.42, -0.1, -1.18]];
  function backOff(g) {
    const f = V().fromArray(g.fwd), u = V().fromArray(g.up), r = V().crossVectors(f, u), at = V();
    for (let i = 0; i < 24; i++) {
      const p = tailPoint(g, Math.round((g.s - i * 0.1) / STEP)).p;
      if (EDGES.every(([x, y, z]) => at.fromArray(p).addScaledVector(r, x).addScaledVector(u, y).addScaledVector(f, -z).toArray().every((c) => Math.abs(c) < HALF))) return i * 0.1;
    }
    return 2.4;
  }

  /** out: 0 is through the snake's eyes, 1 is the whole room from outside. since: seconds after a
   *  crash (leave it out for how things end up). pose: a fixed face for a still picture, like
   *  { mouth: 1 } or { tongue: 1, wave: 1, phase: 2 } (see pose in head.mjs). */
  function render(g, { out = 0, dt = 0, shake = 0, free = { x0: 0, y0: 0, x1: 1, y1: 1 }, orbit = CORNER, since = Infinity, pose = null } = {}) {
    updateBits(dt);
    // a head that hit the wall is drawn with its nose against it, not sticking through
    const whole = out > (g.dead === "tail" ? 0.1 : 0.07); // by then the camera is clear of the neck
    const back = g.dead === "wall" ? backOff(g) : 0;
    const pos = x3.set(0, 0, 0).fromArray(g.pos), fwd = z3.fromArray(g.fwd);
    basis.lookAt(pos, V().copy(pos).add(fwd), up.fromArray(g.up));
    eyeQ.setFromRotationMatrix(basis);
    head.visible = whole;
    if (back) head.position.fromArray(tailPoint(g, Math.round((g.s - back) / STEP)).p);
    // you see your own head in the mirrors, so it's kept from going through one just before a crash
    else head.position.copy(pos).addScaledVector(fwd, whole ? 0 : -Math.max(0, NOSE + 0.05 - wallAhead(g.pos, g.fwd)));
    head.quaternion.copy(eyeQ);
    neck = null;
    tail.uBite.value.set(0, 0, 0);
    let mouth = null;
    if (g.dead === "tail") {
      if (bitten?.g !== g) { outside(free, orbit); bitten = findBite(g); }
      if (whole) { mouth = bite(g, since); head.position.copy(headP); head.quaternion.copy(headQ); }
    }
    updateTail(g, whole, back);
    if (g.dead === "tail") { tail.uBite.value.x = bitten.arc - arcZero; tail.uBite.value.y = 1; }
    head.updateMatrixWorld(true);
    const eating = updateMeal(dt, whole);
    tail.uGulp.value.forEach((u, i) => u.set(g.s - (lumps[i] || 0) - arcZero, i in lumps ? 0.42 * ramp(0, 1.2, lumps[i]) * ramp(16, 11, lumps[i]) : 0));
    // the mouth opens as you come up to an egg, and stays open until it's in
    const toEgg = V().fromArray(g.egg).sub(pos), near_ = toEgg.length(), facing = toEgg.dot(fwd) / near_;
    const want = g.dead ? 0 : eating ? 1 : ramp(3.6, 2, near_) * ramp(0.35, 0.7, facing);
    rig.move(g.dead && since === Infinity ? 1 : dt, { want, dead: g.dead });
    if (mouth !== null) rig.now.mouth = mouth;
    if (g.dead === "tail" && since < STRIKE + 1.6) rig.now.shut = 0; // no blinking through the bite
    rig.pose(pose || rig.now);
    const eye = V().copy(pos);
    const step = 1 - (1 - Math.min(1, since / 0.2)) ** 3; // out of the tail, if that's what you hit
    if (g.dead === "tail") eye.lerp(V().fromArray(bitten.watch.start), step);
    else if (g.dead) eye.addScaledVector(fwd, -0.35);
    if (out > 0 && g.dead === "tail") {
      // over to the side to watch the bite, then out of the room
      const go = ramp(0, 0.24, out), leave = ramp(0.6, 1, out);
      outside(free, orbit);
      const { start, seat, viaIn, viaOut } = bitten.watch;
      camera.position.fromArray(leave ? curve(seat, viaOut, farP.toArray(), leave) : curve(start, viaIn, seat, go));
      headQ.setFromRotationMatrix(basis.lookAt(camera.position, V().copy(bitten.at).addScaledVector(bitten.dir, -0.5).multiplyScalar(1 - leave), V().set(0, 1, 0)));
      camera.quaternion.copy(eyeQ).slerp(headQ, ramp(0, 0.2, out));
      far.x *= leave; far.y *= leave;
    } else if (out > 0) {
      const k = out * out * (3 - 2 * out);
      outside(free, orbit);
      // straight back into the room first, then out, watching the crash the whole way
      const via = V().copy(pos).addScaledVector(fwd, -5);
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
    camera.fov = tall + (FAR_FOV - tall) * Math.min(1, out * (g.dead === "tail" ? 3 : 1.1));
    // slide the picture so the room sits in the part of the screen the menu doesn't cover
    if (out > 0) camera.setViewOffset(W, H, (-far.x * out * W) / 2, (far.y * out * H) / 2, W, H); else camera.clearViewOffset();
    if (api.close) { camera.position.copy(api.close.from); camera.up.set(0, 1, 0); camera.lookAt(api.close.at); camera.fov = 40; camera.clearViewOffset(); } // for tests and pictures
    camera.updateProjectionMatrix();
    lamp.intensity = LAMP * (1 - out);
    room.uEye.value.copy(pos); room.uWarn.value = g.dead === "wall" ? 1 : 1 - out;
    mark.visible = out > 0 && g.dead === "wall";
    egg.position.fromArray(g.egg);
    renderer.clear();
    drawMirrors(g.s - 0.12 - head.position.distanceTo(neck ? headP : pos));
    renderer.clearDepth();
    renderer.render(scene, camera);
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

  const api = { render, resize, setQuality, burst, eat, head: rig, setSkin, get quality() { return quality; }, renderer, camera, THREE, close: null,
    /** The middle of the drawn snake, for tests. */
    bones(g) { const p = []; for (let i = Math.max(g.base, Math.ceil(endOf(g) / STEP)); i * STEP < (head.visible ? g.s : frontOf(g)); i++) p.push(spine(g, i).p); return p; } };
  return api;
}
