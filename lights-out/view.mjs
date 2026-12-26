// Draws the game. Light is ordinary light. A sound is drawn by the world's own shader: it looks up how
// far that sound got in every direction before something stopped it, and lights up the outlines it reached.
import * as THREE from 'three';
import { humOf, stunned, clarity, lasts, R, TOP, UP, around, lampOf, lit, dirOf, earOf, partsOf, stateOf, laserOf } from './rules.mjs';
import { buildWorld } from './world.mjs';
import { Guard } from './models/guard.mjs';
import { Hands, nudge } from './models/hands.mjs';
import { shape, lever, loot } from './models/props.mjs';

export const V = { fade: 6, beams: 3, slots: 40, rays: 720 };
const WARY = { noticing: .35, suspicious: .8, searching: 1, hunting: .4 };   // how far a guard leans in and looks around
// Aiming brings the gun up over the first fifth of a second. It stays up between shots, and kicks as each goes off.
// Stunned: bent over, hands to the face, swaying, and straightening up at the end. k is 1 at the hit and 0 when they come to.
const dazed = (k, t) => { const up = Math.min(1, k * 8), held = up * Math.min(1, (1 - k) * 12); return k > 0 ? { hit: up * (.75 + .5 * Math.sin(t * 2.6)), held, glance: held * .5 * Math.sin(t * 3.1) } : {}; };
const poseOf = q => { const aim = q.aim > 0 ? q.fired ? 1 : Math.min(1, q.aim * 5) : 0; return { aim, armed: q.scared || q.state === 'hunting' || q.mode === 'chase', scared: q.scared ? q.scare ?? 1 : 0, fire: aim && q.fired ? Math.max(0, 1 - (q.aim ?? 9) * 6) : 0 }; };
const RAY = .6, TORCH = new THREE.Vector3(-.049, -.25, -.24);
const SOUND = new THREE.Color(0xdcdfe4);

// drifting noise, for smoke
const kept = /* glsl */`
  float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float smoke(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

const reveal = kept + /* glsl */`
  uniform float uTime, uDark; uniform sampler2D uRows; uniform vec4 uSound[${V.slots}]; uniform float uLoud[${V.slots}]; uniform float uHigh[${V.slots}]; uniform vec4 uHum; uniform vec3 uRayA, uRayB; uniform float uRay;
  varying vec3 vAt, vTint; varying vec4 vEdge; varying float vGround; varying vec3 vUp;
  float reached(int row, vec2 to, float d) {
    float a = (atan(to.y, to.x) / 6.2831853 + .5) * ${V.rays}. - .5, i = floor(a), limit = d - .24 - d * .03;
    float r0 = texelFetch(uRows, ivec2(int(mod(i, ${V.rays}.)), row), 0).r, r1 = texelFetch(uRows, ivec2(int(mod(i + 1., ${V.rays}.)), row), 0).r;
    return mix(smoothstep(limit - .06, limit + .03, r0), smoothstep(limit - .06, limit + .03, r1), a - i);
  }
  // the coil gun's ray lights what's close to it, all the way along
  vec3 rayed() {
    if (uRay <= 0.) return vec3(0.); vec3 ab = uRayB - uRayA, to = uRayA + ab * clamp(dot(vAt - uRayA, ab) / dot(ab, ab), 0., .985) - vAt; float d = length(to);
    return vTint * vec3(.22, .5, 1.) * uRay * uRay * .8 * max(0., dot(normalize(vUp), to / d)) * smoothstep(3.4, 0., d) / (.35 + d * d);
  }
  vec3 heard() {
    // Crate panels are set back into the crate, so measure from just outside the surface.
    vec2 out2 = vAt.xz + vUp.xz * .15; float pic = 0., wave = 0., best = 0., face = 0., fog = smoke(vAt * vec3(.8, .7, .8) - vec3(0., uTime * .16, uTime * .07)), thick = .05 + distance(vAt, cameraPosition) * .007;
    // crates and inside walls only shade what's low; sound goes over them and fills the space under the roof
    float over = smoothstep(2.3, 2.6, vAt.y) * step(vUp.y, .5);
    for (int i = 0; i < ${V.slots}; i++) {
      vec4 s = uSound[i]; vec3 to = vec3(out2.x - s.x, vAt.y - uHigh[i], out2.y - s.y); float flat2 = length(to.xz), d = length(vec3(to.x, to.y * .6, to.z));
      if (d > s.z) continue;
      // the pulse is a ball growing out of the sound, and nothing shows until it gets there
      float past = (uTime - s.w) * ${R.pulse.toFixed(1)} - length(to), c = uLoud[i] * (1. - d * d / (s.z * s.z)), age = past / ${R.pulse.toFixed(1)}, last = (.6 + ${V.fade - .6} * uLoud[i] * uLoud[i]) * (.3 + .7 * d / s.z);
      if (past < 0. || age > last) continue;
      float ok = max(over, reached(i, to.xz, flat2)), p = ok * c * smoothstep(0., .6, 1. - age / last) * (1. + 1.4 * (1. - uLoud[i]) * smoothstep(3.5, .5, distance(s.xy, cameraPosition.xz) + d));
      // a bright front, and a glow trailing off behind it
      // it draws a rim where it sweeps along something, and no disc where it lands flat
      float flatOn = abs(dot(normalize(vUp), to / max(length(to), .001))), front = ok * (1. - .85 * smoothstep(.75, 1., flatOn)) * (smoothstep(0., thick * .4, past) * (1. - smoothstep(thick * .4, thick * 2.2, past)) + .07 * exp(-past * 1.6));
      if (p > pic) { pic = p; best = c; }
      // sides that face the sound catch more of it, the way they would catch light
      face = max(face, p * (.15 + .85 * max(0., dot(normalize(vUp), -normalize(to)))) * exp(-length(to) * .22));
      wave = max(wave, front * c);
    }
    // Edges glow, and the sides facing the sound catch a little gray by those edges, black toward the middle.
    // Less clear means softer and dimmer, never broken up.
    vec4 e = vEdge; float near = min(min(e.x, e.y), min(e.z, e.w)), px = fwidth(near), soft = 1. - best, wide = (.004 + thick * .1) * (.6 + .8 * fog);
    float line = (1. - smoothstep(wide * .5, wide + px * 1.2 + soft * soft * .16, near)) * (1. - .45 * soft);
    if (vGround > 1.5) line = max(line, smoothstep(.6, 1., 1. - abs(dot(normalize(vUp), normalize(cameraPosition - vAt)))) * .8);   // a barrel has no edges, so its sides glow where they turn away
    float glow = exp(-near * (5. - 2.5 * soft)) * (.35 + .65 * fog);
    // how far off the gun's hum is heard: a thin blue ring on the floor and whatever it meets
    float hd = distance(vAt.xz, uHum.xy) - uHum.z, hum = uHum.z > 0. ? (.3 * smoothstep(thick * .7, 0., abs(hd)) + .035 * exp(hd * 2.5) * step(hd, 0.)) * smoothstep(1.4, .6, abs(vAt.y - uHum.w)) : 0.;
    // dimmer than a guard, who has to stand out from the room
    float v = pic * (.34 * line + .05 * glow) + face * (.012 + .02 * fog + .12 * exp(-near * 5.)) + wave * (.14 + .5 * line);
    return vec3(${[SOUND.r, SOUND.g, SOUND.b].map(n => n.toFixed(3))}) * v * uDark + vec3(.12, .42, 1.) * hum * uDark;
  }`;

// Bright light keeps its color and doesn't burn out to white or mint.
const soft = /* glsl */`{ float m = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); if (m > .6) outgoingLight *= (.6 + .4 * (1. - exp((.6 - m) / .9))) / m; }`;

export class View {
  constructor(canvas, level) {
    this.level = level;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = false; r.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(72, 1, .05, 80); this.camera.rotation.order = 'YXZ';
    this.rows = new Float32Array(V.rays * (V.slots + V.beams)).fill(99);
    this.rowsTex = new THREE.DataTexture(this.rows, V.rays, V.slots + V.beams, THREE.RedFormat, THREE.FloatType);
    this.u = { uTime: { value: 0 }, uDark: { value: 0 }, uRows: { value: this.rowsTex }, uSound: { value: Array.from({ length: V.slots }, () => new THREE.Vector4(0, 0, -1, -99)) }, uLoud: { value: new Array(V.slots).fill(0) }, uHigh: { value: new Array(V.slots).fill(0) }, uHum: { value: new THREE.Vector4() }, uRayA: { value: new THREE.Vector3() }, uRayB: { value: new THREE.Vector3(1, 0, 0) }, uRay: { value: 0 } };
    this.sounds = new Array(V.slots).fill(null);

    const mat = this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 edge; attribute float ground; varying vec3 vAt, vUp, vTint; varying vec4 vEdge; varying float vGround;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vTint = color; vUp = normal; vEdge = edge; vGround = ground;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + reveal).replace('#include <opaque_fragment>', `
        // Light shows color and sound shows gray. Gray only makes up what the light is short of, so light wins
        // and a dimly lit spot is never darker than a heard one.
        outgoingLight += rayed();
        ${soft}
        vec3 gray = heard(); outgoingLight += gray * clamp(1. - dot(outgoingLight, vec3(.3, .55, .15)) / max(dot(gray, vec3(.3, .55, .15)), .0001), 0., 1.);
        #include <opaque_fragment>`);
    };
    const world = new THREE.Mesh(buildWorld(level), mat); world.castShadow = world.receiveShadow = true; this.scene.add(world);

    this.ambient = new THREE.HemisphereLight(0xf4f2ff, 0xa88c92, 1.5);
    this.sun = new THREE.DirectionalLight(0xffe6bd, 2); this.sun.position.set(level.w / 2 + 11, 20, level.d / 2 - 10); this.sun.target.position.set(level.w / 2, 0, level.d / 2);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); Object.assign(this.sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 50 }); this.sun.shadow.bias = -.002; this.sun.shadow.normalBias = .03;
    this.scene.add(this.ambient, this.sun, this.sun.target);
    // each ceiling lamp throws a pool on the floor, only while the power is on
    this.pools = []; for (let z = 5; z < level.d; z += 6) for (const x of [5, 15]) { const l = new THREE.SpotLight(0xffdf9f, 0, 0, .66, .5, 2); l.position.set(x, TOP - .2, z); l.target.position.set(x, 0, z); this.scene.add(l, l.target); this.pools.push(l); }
    this.dressing();

    const solid = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    solid.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', soft + '\n#include <opaque_fragment>'); };
    this.solid = solid; this.lasers = []; this.guards = []; this.beams = []; this.ghosts = []; this.coins = [];
    this.flash = new THREE.PointLight(0xffc27a, 0, 5.5, 1.4); this.shaded(this.flash); this.scene.add(this.flash);
    this.tracer = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(6, 3)), new THREE.LineBasicMaterial({ color: 0xffe2ad, transparent: true, blending: THREE.AdditiveBlending })); this.tracer.frustumCulled = false; this.tracer.visible = false; this.scene.add(this.tracer);
    this.rays(); this.bits = []; this.hits = [];
    this.hand();
    this.resize();
  }

  // The coil gun's shot: a straight blue ray with two thin sparks crawling along it, gone in RAY seconds.
  rays() {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.ray = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: this.u.uRayA, b: this.u.uRayB, k: this.u.uRay, uTime: this.u.uTime },
      vertexShader: `uniform vec3 a, b; varying float vOff, vLen; varying vec3 vP; void main() { vec3 p = mix(a, b, position.x), s = normalize(cross(b - a, p - cameraPosition)); float w = .14 + .05 * distance(p, cameraPosition); vLen = position.x * distance(a, b); vOff = position.y * w; vP = p + s * vOff; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: `uniform float k, uTime; uniform vec3 a, b; varying float vOff, vLen; varying vec3 vP;
        float h(float n) { return fract(sin(n * 91.7) * 4375.5) - .5; }
        float zig(float s, float seed) { float i = floor(s); return mix(h(i + seed), h(i + 1. + seed), fract(s)); }
        void main() {
          float d = distance(vP, cameraPosition), w = (.0036 + .0028 * d) * (.45 + .55 * k), ends = smoothstep(0., .5, vLen) * smoothstep(0., .3, distance(a, b) - vLen), beat = uTime * 22., f = floor(beat), v = abs(vOff);
          float core = exp(-pow(v / w, 2.)), glow = exp(-v / (w * 4.)) * .45, sparks = 0.;
          for (int i = 0; i < 2; i++) { float n = float(i) * 37., s = vLen * (3.1 + float(i)); float o = mix(zig(s, f * 13. + n) + .5 * zig(s * 3.3, f * 7. + n), zig(s, (f + 1.) * 13. + n) + .5 * zig(s * 3.3, (f + 1.) * 7. + n), fract(beat)) * (.08 + .02 * d) * (1. + 1.4 * exp(-vLen * 1.2) + 1.4 * exp((vLen - distance(a, b)) * 1.2)) * ends; sparks += exp(-pow((vOff - o) / (w * .3), 2.)) * (.8 + h(floor(s) + n + f)); }
          float edge = (1. - smoothstep(.75, 1., v / (.14 + .05 * d))) * smoothstep(0., .25, vLen);
          gl_FragColor = vec4((vec3(.78, .92, 1.) * core + vec3(.12, .4, 1.) * (glow + sparks * .8)) * sqrt(k) * edge, 1.); }` }));
    this.ray.frustumCulled = false; this.ray.visible = false; this.rayAt = 9; this.scene.add(this.ray);
    this.struck = new THREE.PointLight(0x4f96ff, 0, 5, 1.5); this.scene.add(this.struck);
  }
  // The ray starts at the muzzle as it was when the gun fired, and stays there however you turn or walk after.
  // The gun has its own camera, which sees a narrower picture than the room's.
  fireRay(p, to) {
    this.rayAt = 0; const a = this.u.uRayA.value, b = this.u.uRayB.value.copy(to), wide = Math.tan(this.camera.fov * Math.PI / 360) / Math.tan(this.frontCam.fov * Math.PI / 360); this.look(p); this.hands.updateMatrixWorld(true);
    a.set(0, .03, -.25).applyMatrix4(this.hands.gun.matrixWorld); a.x *= wide; a.y *= wide; a.applyMatrix4(this.camera.matrixWorld); this.struck.position.copy(b).lerp(a, Math.min(.5, .35 / a.distanceTo(b)));
  }
  fadeRay() { const k = Math.max(0, 1 - this.rayAt / RAY) ** 1.6; this.ray.visible = k > 0; this.u.uRay.value = k; this.struck.intensity = 2 * k * k; return k; }

  // a light that walls stop, with shadows only worked out when it goes off
  shaded(l) { l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.camera.near = .2; l.shadow.bias = -.004; l.shadow.normalBias = .07; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; }
  dressing() {
    const s = this.scene, { w, d } = this.level, painted = more => new THREE.MeshLambertMaterial({ vertexColors: true, ...more });
    this.lamps = []; for (let z = 5; z < d; z += 6) for (const x of [5, 15]) { const m = new THREE.Mesh(new THREE.BoxGeometry(2.96, .03, .3), new THREE.MeshLambertMaterial({ color: 0x222831, emissive: 0xfff3d6 })); m.position.set(x, TOP - .145, z); s.add(m); this.lamps.push(m); }
    this.switch = new THREE.Mesh(shape(lever), this.lever = painted({ emissive: 0x5a120b })); this.switch.position.set(this.level.start.x + .95, UP + .84, 2.56); this.switch.rotation.x = -.6; s.add(this.switch);
    // the light from the door out, and its sign, which runs on its own battery
    this.spill = new THREE.PointLight(0xffd9a0, 0, 12, 1.3); this.shaded(this.spill); this.spill.position.set(.9, UP + 1.3, 1); s.add(this.spill);
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#0c7a45'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#eafff2'; x.font = '800 74px Barlow, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('EXIT', 128, 52);
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(.86, .32).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), toneMapped: false })); this.sign.material.map.colorSpace = THREE.SRGBColorSpace; this.sign.position.set(.3, UP + 2.14, 1); s.add(this.sign);
    this.signGlow = new THREE.PointLight(0x35e08a, .5, 5, 1.6); this.signGlow.position.set(.8, UP + 1.95, 1); s.add(this.signGlow);
    // the case
    this.case = new THREE.Group(); const k = this.level.stand;
    if (k) { const body = shape(loot), b = new THREE.Mesh(body, painted({ emissive: 0x4a3000 })); b.castShadow = true;
      this.caseLine = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); this.case.add(b, new THREE.LineSegments(new THREE.EdgesGeometry(body, 50), this.caseLine)); this.case.position.set(k.x, 1.18, k.z); s.add(this.case); }
  }

  hand() {
    this.front = new THREE.Scene(); this.frontCam = new THREE.PerspectiveCamera(50, 1, .01, 5);
    this.frontLight = new THREE.HemisphereLight(0xffffff, 0x445566, 2); this.front.add(this.frontLight);
    this.frontSun = new THREE.DirectionalLight(0xffe6bd, 1); this.frontSun.position.set(-2, 3, 1); this.front.add(this.frontSun);
    this.hands = new Hands([this.solid]); this.front.add(this.hands); this.kick = 0; this.rap = 9;
  }

  // start of a try
  reset(g) {
    for (const o of [...this.guards, ...this.beams.flatMap(b => b.objects), ...this.ghosts.map(x => x.body), ...this.coins]) this.scene.remove(o);
    this.guards = []; this.beams = []; this.ghosts = []; this.coins = []; for (let i = 0; i < V.beams; i++) this.beam(); g.guards.forEach(q => this.enter(q)); this.bang = 9;
    this.sounds.fill(null); this.u.uSound.value.forEach(s => s.set(0, 0, -1, -99)); this.clock = 0; this.power = 1; this.powerTo = 1; this.tracer.visible = false; this.rayAt = 9; this.bits.forEach(b => this.scene.remove(b.p)); this.bits = []; this.hits = []; this.kick = 0; this.rap = this.toss = this.thrust = this.jolt = 9;
    this.mat.needsUpdate = true;
  }
  enter(q) { // very near, a guard shows in their own colors by themselves, evenly dim, whatever the light
    const near = { value: 0 }, glow = { value: new THREE.Vector4(0, 0, 0, 0) }, mat = this.solid.clone(); mat.onBeforeCompile = s => { s.uniforms.uNear = near; s.uniforms.uGlow = glow; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNear; uniform vec4 uGlow; varying vec3 vAt;').replace('#include <opaque_fragment>', soft + `
      outgoingLight = max(outgoingLight, diffuseColor.rgb * uNear * (.11 + .05 * normal.y));
      // the flashlight in their own hand lights them a little, most on the side toward it
      if (uGlow.w > 0.) { vec3 to = uGlow.xyz - vAt; float d = length(to); vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt))); outgoingLight += diffuseColor.rgb * vec3(1., .84, .58) * uGlow.w * (.12 + .88 * max(0., dot(n, to / d))) / (1. + d * d * 5.); }\n#include <opaque_fragment>`); }; mat.customProgramCacheKey = () => 'guard';
    const m = new Guard([mat], true); m.near = near; m.glow = glow; this.scene.add(m); this.guards.push(m); const b = q.light && this.beams.find(b => b.i < 0); if (b) { b.i = this.guards.length - 1; b.spot.shadow.autoUpdate = true; } }
  // All the flashlights exist from the start, unlit, because adding a light mid-game makes the picture stall.
  beam(i = -1) {
    const spot = new THREE.SpotLight(0xffe3ae, 0, R.beamRange + 3, R.beamHalf + .05, .7, 2); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.camera.near = .25; spot.shadow.bias = -.003; spot.shadow.normalBias = .02;
    const near = new THREE.PointLight(0xffd9a0, 0, 4.5, 1.6), len = R.beamRange;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(R.beamHalf) * len, len, 28, 1, true).translate(0, -len / 2, 0).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uRows: this.u.uRows, uRow: { value: V.slots + this.beams.length }, uLamp: { value: new THREE.Vector3() }, uOn: { value: 0 } },
      vertexShader: 'varying vec3 p, n; void main(){ vec4 w = modelMatrix * vec4(position,1.); p = w.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D uRows; uniform int uRow; uniform vec3 uLamp; uniform float uOn; varying vec3 p, n;
        void main(){ vec2 to = p.xz - uLamp.xz; float d = length(to); int a = int(mod((atan(to.y, to.x) / 6.2831853 + .5) * ${V.rays}., ${V.rays}.));
          if (d > texelFetch(uRows, ivec2(a, uRow), 0).r) discard;
          float side = pow(abs(dot(normalize(n), normalize(cameraPosition - p))), 1.6);
          gl_FragColor = vec4(vec3(1., .86, .6) * uOn * side * .075 * pow(1. - min(d / ${len}., 1.), 1.5), 1.); }` }));
    cone.frustumCulled = false;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fffdf2'); gr.addColorStop(.18, '#ffe9b8'); gr.addColorStop(.4, 'rgba(255,205,120,.25)'); gr.addColorStop(1, 'rgba(255,190,90,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const lens = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    const objects = [spot, spot.target, near, cone, lens]; this.scene.add(...objects); const b = { i, row: V.slots + this.beams.length, spot, near, cone, lens, objects }; this.beams.push(b); spot.shadow.autoUpdate = false; spot.shadow.needsUpdate = true; cone.visible = lens.visible = false;
  }

  ghost(i) {
    if (!this.ghosts[i]) {
      // A heard guard is a ghost: a bright uneven outline and a little smoke, with nothing inside. The passes,
      // in order: mark the part hidden behind things, outline it faintly, then hide our own far side and outline the rest.
      const u = { foot: { value: 0 }, bare: { value: 0 }, k: { value: 1 }, fresh: { value: 1 }, blur: { value: 0 }, base: { value: 0 }, seed: { value: i * 3.7 }, uTime: this.u.uTime }, T = THREE, id = i + 1;
      // How sharp it is here, 0 to 1. A step came from the feet, so they stay sharp however far off it was.
      const sharp = 'float sharp(){ float up = (at.y - base) / 1.9; return max(1. - blur, foot * (1. - smoothstep(.1, .34, up))); }';
      const mk = (hull, frag, more) => new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, ...more,
        vertexShader: `uniform float foot, k, fresh, blur, base, seed, uTime; attribute vec3 away; varying vec3 at, n, v, r; ${kept} ${sharp}
          void main(){ vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; n = normalize(mat3(modelMatrix) * normal); v = cameraPosition - w.xyz; r = normalize(mat3(modelMatrix) * away);
            ${hull ? `float far = length(v); w.xyz += normalize(mat3(modelMatrix) * away) * (.007 + far * .0044) * (.25 + 2.1 * pow(smoke(at * 4. + seed), 1.5)) * (.3 + .7 * sharp()) * (${hull} + 1.6 * fresh * fresh * fresh);` : ''}
            gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float foot, bare, k, fresh, blur, base, seed, uTime; varying vec3 at, n, v, r; ${kept}
          ${sharp}
          float shown(){ float s = sharp(); return s * (.45 + .55 * s); }\nvoid main(){ ${frag} }` });
      const line = dim => `gl_FragColor = vec4(vec3(1.), ${dim} * k * shown());`;
      const front = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -24 };   // just in front of the guard themselves
      const passes = [
        mk(0, 'gl_FragColor = vec4(0.);', { colorWrite: false, depthFunc: T.GreaterDepth, stencilWrite: true, stencilRef: id, stencilZPass: T.ReplaceStencilOp }),
        mk('.55', line('(1. - bare) * .4'), { side: T.BackSide, depthFunc: T.GreaterDepth, stencilWrite: true, stencilRef: id, stencilFunc: T.NotEqualStencilFunc }),
        // (if you can also half see them, their own colors show through instead of black)
        mk(0, 'gl_FragColor = vec4(0., 0., 0., (1. - bare) * .85 * min(1., k * 1.6));', { depthWrite: true, ...front }),
        mk('1.', line('1.'), { side: T.BackSide }),
        mk(0, `float rim = 1. - abs(dot(n, normalize(v))), s = smoke(at * vec3(4., 2.6, 4.) + vec3(seed, -uTime * .35, 0.));
          // where the outline has gone soft, the body is a glow that's brightest where it turns away
          float turn = 1. - abs(dot(normalize(r), normalize(v))), far = 1. - sharp(), haze = far * (.05 + .5 * turn * turn) * (.45 + .8 * smoke(at * vec3(5., 3., 5.) + vec3(seed, -uTime * .5, 0.)));
          gl_FragColor = vec4(vec3(1.), ((.04 + .9 * smoothstep(.42, .68, s) * smoothstep(.08, .6, rim)) * k * shown() + haze) * k);`, { depthFunc: T.LessEqualDepth, ...front }),
      ];
      const body = new Guard(passes); body.traverse(o => { const n = passes.indexOf(o.material); if (n >= 0) { o.renderOrder = 10 + n; o.frustumCulled = false; } }); this.scene.add(body); this.ghosts[i] = { body, u };
    }
    return this.ghosts[i];
  }

  // How strongly the sounds still in the air draw what's at a point: the same sum as the shader's, for the odd props.
  heard(x, z) {
let most = 0; this.u.uSound.value.forEach((s, i) => { const dx = x - s.x, dz = z - s.y, d = Math.hypot(dx, dz); if (d > s.z) return; const c = this.u.uLoud.value[i] * clarity(d, s.z), age = this.clock - s.w - d / R.pulse, last = lasts(this.u.uLoud.value[i], d, s.z); if (age < 0 || age > last) return;
      const a = Math.floor((Math.atan2(dz, dx) / 6.2831853 + .5) * V.rays) % V.rays; if (this.rows[i * V.rays + a] > d - .8) most = Math.max(most, c * Math.min(1, (1 - age / last) / .45)); }); return most;
  }
  addSound(e) {
    // reuse an empty slot, or the one that has faded most
    let slot = 0, least = Infinity;
    this.sounds.forEach((s, i) => { const left = !s ? -1 : s.t + s.last - this.clock; if (left < least) { least = left; slot = i; } });
    this.sounds[slot] = { t: this.clock, last: lasts(e.loud) + e.r / R.pulse };
    const r = Math.min(e.r, 34);
    around(this.level, e.x, e.z, earOf(this.level, e), r, this.rows, slot * V.rays, V.rays); this.rowsTex.needsUpdate = true;
    this.u.uSound.value[slot].set(e.x, e.z, r, this.clock);
    this.u.uLoud.value[slot] = e.loud; this.u.uHigh.value[slot] = e.y ?? this.level.floorAt(e.x, e.z) + (['step', 'creep', 'thud'].includes(e.kind) ? .1 : 1.2);
  }
  // sparks where something hit: yellow for a bullet, white for a coin
  // a thin red line from a guard's gun to where they're aiming, with a dot at the end
  laser(i) {
    if (!this.lasers[i]) { const mat = o => new THREE.MeshBasicMaterial({ color: 0xff2a1c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...o }); // as thin on screen up close as far away
      const line = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 5, 40, true).rotateX(Math.PI / 2).translate(0, 0, .5), new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { k: { value: 0 } },
        vertexShader: 'uniform float k; void main(){ vec3 c = (modelMatrix * vec4(0., 0., position.z, 1.)).xyz, side = normalize(mat3(modelMatrix) * vec3(position.xy, 0.)); gl_Position = projectionMatrix * viewMatrix * vec4(c + side * distance(c, cameraPosition) * (.0012 + .0012 * k), 1.); }',
        fragmentShader: 'uniform float k; void main(){ gl_FragColor = vec4(vec3(1., .16, .1) * (.3 + .7 * k), 1.); }' })), dot = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat()); line.frustumCulled = false;
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#ffe0d8'); gr.addColorStop(.16, '#ff4a34'); gr.addColorStop(.4, 'rgba(255,40,24,.35)'); gr.addColorStop(1, 'rgba(255,30,16,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,70,50,.55)'; x.fillRect(2, 31, 60, 2); x.fillRect(31, 10, 2, 44);
      const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })); glint.renderOrder = 8;
      this.scene.add(line, dot, glint); this.lasers[i] = { line, dot, glint }; }
    return this.lasers[i];
  }
  spark(x, y, z, hex, n, speed, size, life) {
    const p = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(n * 3, 3)), new THREE.PointsMaterial({ color: hex, size, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    p.frustumCulled = false; p.position.set(x, y, z); this.scene.add(p); this.bits.push({ p, t: 0, life, fly: Array.from({ length: n }, () => [Math.random() * 4 - 2, Math.random() * 3, Math.random() * 4 - 2].map(v => v * speed)) });
  }
  coin() {
    const o = new THREE.Group(), geo = new THREE.CylinderGeometry(.045, .045, .014, 10); o.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xd7dde6, flatShading: true })));
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); o.add(line); this.scene.add(o); this.coins.push(o); return o;
  }

  events(g, list) {
    for (const e of list) {
      if (e.type === 'sound') { this.addSound(e); if (e.kind === 'tap') this.rap = 0; }
      if (e.type === 'lightsOut') this.powerTo = 0;
      if (e.type === 'throw') this.toss = 0;
      if (e.kind === 'coin') { this.hits.push({ x: e.x, z: e.z, t: this.clock, last: lasts(e.loud, 0, 1), k: Math.max(.35, e.loud) }); this.spark(e.x, e.y + .03, e.z, e.again ? 0x9aa0a8 : 0xffffff, e.again ? 7 : 16, e.again ? .35 : .7, e.again ? .035 : .06, e.again ? .3 : .45); }
      if (e.type === 'shot') { this.kick = 1; const me = g.player; this.fireRay(me, { x: e.tx, y: e.ty, z: e.tz }); this.spark(e.tx + (me.x - e.tx) * .03, e.ty, e.tz + (me.z - e.tz) * .03, 0x7fb4ff, 22, 1, .035, .5); }
      if (e.type === 'gunfire') { const p = this.tracer.geometry.attributes.position; const far = e.on ? .3 : 1;   // one that hits you would end in your face, as a stray line down the screen
        p.setXYZ(0, e.x, e.y, e.z); p.setXYZ(1, e.x + (e.tx - e.x) * far, e.y + (e.ty - e.y) * far, e.z + (e.tz - e.z) * far); p.needsUpdate = true; this.tracer.visible = true; this.tracer.material.opacity = 1; if (!e.on) this.spark(e.tx + (e.x - e.tx) * .03, e.ty, e.tz + (e.z - e.tz) * .03, 0xffc46a, 16, 1, .07, .6); }
      if (e.type === 'swing') this.thrust = 0; if (e.type === 'stab' || e.type === 'stun') this.jolt = 0;
      if (e.type === 'backup') this.bang = 0;
      if (e.type === 'over') this.powerTo = 1;
    }
  }

  // everything that fades by itself
  age(dt) {
    this.clock += dt; this.kick = Math.max(0, this.kick - dt * 4); this.rap += dt; this.bang += dt;
    if (this.tracer.visible && (this.tracer.material.opacity -= dt * 8) <= 0) this.tracer.visible = false;
    this.toss += dt; this.rayAt += dt; this.thrust += dt; this.jolt += dt; this.bits = this.bits.filter(b => { const a = b.p.geometry.attributes.position; b.t += dt; b.fly.forEach(([x, y, z], i) => a.setXYZ(i, x * b.t, y * b.t - 4.9 * b.t * b.t, z * b.t)); a.needsUpdate = true; b.p.material.opacity = 1 - b.t / b.life; if (b.t < b.life) return true; this.scene.remove(b.p); b.p.geometry.dispose(); b.p.material.dispose(); return false; });
  }
  draw(g, dt) {
    this.age(dt); const t = this.clock, p = g.player, floor = o => this.level.floorAt(o.x, o.z);
    // The lights die in a blink, and from then on nothing glows by itself but the flashlights and the exit sign.
    this.power += Math.sign(this.powerTo - this.power) * Math.min(Math.abs(this.powerTo - this.power), dt * (this.powerTo ? 1.6 : 9));
    const on = this.power, off = 1 - on;
    this.ambient.intensity = .6 * on; this.sun.intensity = .75 * on; for (const l of this.pools) { l.intensity = 120 * on; l.visible = on > 0; } this.sun.visible = on > 0; this.signGlow.intensity = g.hasCase ? .5 : .12 + .88 * on;
    for (const l of this.lamps) l.material.emissiveIntensity = on * 1.4;
    this.u.uTime.value = t; this.u.uDark.value = off; this.lever.emissiveIntensity = on; this.switch.rotation.x = -.6 + 1.2 * (g.dark ? 1 : 0);
    this.case.visible = !g.hasCase; if (this.caseLine) { this.caseLine.opacity = off && this.heard(this.level.stand.x, this.level.stand.z); this.case.children[0].material.emissiveIntensity = on; }

    while (this.guards.length < g.guards.length) this.enter(g.guards[this.guards.length]);
    g.guards.forEach((q, i) => {
      const m = this.guards[i], wary = WARY[stateOf(g, q)] ?? 0; m.wary = (m.wary || 0) + (wary - (m.wary || 0)) * Math.min(1, dt * 6); if (Math.abs(wary - m.wary) < .01) m.wary = wary;
      m.scare = Math.min(1, (m.scare ?? 0) + (q.scared ? dt * 3 : 0)); q.scared || (m.scare = 0);
      m.pose({ ...q, wary: m.wary, talk: g.t < q.talkTill ? 1 : 0, ...dazed(stunned(g, q), g.t), scared: 0, struck: g.t - q.struckAt, ...(g.over ? {} : poseOf({ ...q, scare: m.scare })), t: g.t, downFor: q.down ? g.t - q.downAt : 0 }, floor(q), q.light ? lampOf(g, q).room : 1);
      m.near.value = off * q.near; { const l = q.light && lampOf(g, q); m.glow.value.set(l.x || 0, l.y || 0, l.z || 0, l && !q.down ? off * .5 : 0); } m.visible = !q.gone && (q.near > 0 || q.shape || q.lamp || on > .02 || this.bang < 1.5 && Math.hypot(q.x - this.level.door.x, q.z - this.level.door.z) < 3 || this.rayAt < RAY && Math.hypot(q.x - this.u.uRayB.value.x, q.z - this.u.uRayB.value.z) < 4 || lit(g, partsOf(g, q)));
    });
    for (const b of this.beams) {
      if (b.i < 0) continue;
      // a dead guard's light goes to the next one through the door
      if (g.guards[b.i].down && g.t - g.guards[b.i].downAt > 1) { b.i = -1; b.cone.visible = b.lens.visible = false; b.spot.intensity = b.near.intensity = 0; b.spot.shadow.autoUpdate = false; continue; }
      const q = g.guards[b.i], l = lampOf(g, q), f = dirOf(q.yaw), dying = q.down ? Math.max(0, 1 - (g.t - q.downAt) * 4) : 1, glow = (.12 + .88 * off) * dying; b.cone.visible = b.lens.visible = glow > 0;
      b.spot.position.set(l.x, l.y, l.z); b.spot.target.position.set(l.x + f.x * 5, l.y - 1, l.z + f.z * 5);
      // scared hands shake; only the picture shakes, what the light touches in the rules doesn't
      if (q.scared && !q.down) { const s = b.spot.target.position, k = 5 * Math.PI / 180 * 1.5; s.x += k * f.z * Math.sin(g.t * 23); s.z -= k * f.x * Math.sin(g.t * 23); s.y += k * Math.sin(g.t * 31); } b.spot.intensity = 70 * off * dying;
      around(this.level, l.x, l.z, l.y, R.beamRange, this.rows, b.row * V.rays, V.rays); this.rowsTex.needsUpdate = true;
      // what the beam lands on throws a little light back into the room
      const hit = Math.min(R.beamRange, this.rows[(b.row + ((Math.atan2(f.z, f.x) / 6.2831853 + .5) % 1)) * V.rays | 0]) - .45; b.near.position.set(l.x + f.x * hit, l.y, l.z + f.z * hit); b.near.intensity = .7 * off * dying / (1 + hit * hit * .12);
      b.cone.position.set(l.x, l.y, l.z); b.cone.rotation.y = q.yaw; b.cone.material.uniforms.uLamp.value.set(l.x, l.y, l.z); // from inside the beam its haze would gray the whole picture
      b.haze = (b.haze ?? 1) + ((p.inLight ? .15 : 1) - (b.haze ?? 1)) * Math.min(1, dt * 8 || 1); b.cone.material.uniforms.uOn.value = off * dying * b.haze;
      // the glow sits on the flashlight as it's drawn, wherever the arm has it
      if (q.down) b.lens.position.set(l.x, l.y, l.z); else { const m = this.guards[b.i]; m.updateMatrix(); b.lens.position.copy(TORCH).applyMatrix4(m.b.handR.matrixWorld).applyMatrix4(m.matrix); }
      const dx = p.x - l.x, dz = p.z - l.z, facing = Math.max(0, (dx * f.x + dz * f.z) / (Math.hypot(dx, dz) || 1)); b.lens.scale.setScalar(q.down ? .28 : (facing && .1 + .5 * facing ** 8) || .001); b.lens.material.opacity = glow;
    }
    g.figures.forEach((f, i) => { const h = this.ghost(i), age = (g.t - f.t) / f.last; h.body.visible = off > .5 && !g.over; h.body.pose({ ...f, wary: WARY[f.state] ?? 0, ...dazed(f.stun, f.t), ...poseOf(f), t: f.t, downFor: f.down ? g.t - g.guards[f.id].downAt : 0 }, floor(f)); h.u.blur.value = Math.min(1, 1 - f.loud); h.u.foot.value = f.step ? 1 : 0; h.u.bare.value = g.guards[f.id]?.shape ? 1 : 0; h.u.base.value = floor(f); h.u.k.value = (.55 + .45 * f.loud) * Math.max(0, 1 - age); h.u.fresh.value = Math.max(0, 1 - (g.t - f.t) * 2.5) * f.loud; h.u.seed.value = f.t * 7.3 + i; });
    for (let i = g.figures.length; i < this.ghosts.length; i++) if (this.ghosts[i]) this.ghosts[i].body.visible = false;
    g.guards.forEach((q, i) => {
      if (!(q.aim > 0) || q.down || g.over || off < .5) { if (this.lasers[i]) for (const o of Object.values(this.lasers[i])) o.visible = false; return; }
      const { from, to, k, on } = laserOf(g, q), { line, dot, glint } = this.laser(i), eye = Math.hypot(from.x - p.x, from.z - p.z), l = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), far = Math.hypot(to.x - p.x, to.z - p.z);
      // pointed at you, it's a glint at the gun that grows until the shot, and only the start of the line
      line.visible = glint.visible = true; dot.visible = !on; glint.position.set(from.x, from.y, from.z); glint.scale.setScalar(eye * (.07 + .13 * k * k) * (on ? 1 : .6)); line.position.set(from.x, from.y, from.z); line.lookAt(to.x, to.y, to.z); line.scale.set(1, 1, on ? Math.min(.5, l * .3) : l); line.material.uniforms.k.value = k; dot.position.set(to.x, to.y, to.z); dot.scale.setScalar(.012 + far * .005); dot.material.opacity = .4 + .6 * k;
    });
    this.hits = this.hits.filter(h => t - h.t < h.last);
    g.coins.forEach((c, i) => {
      const o = this.coins[i] ?? this.coin(), d = Math.hypot(c.x - p.x, c.z - p.z), h = this.hits.filter(h => Math.hypot(h.x - c.x, h.z - c.z) < .7).at(-1); o.position.set(c.x, c.y + .01, c.z); if (!c.still) o.rotation.set(t * 17, 0, t * 5); else o.rotation.set(0, i, 0);
      o.children[1].material.opacity = h ? h.k * (1 - (t - h.t) / h.last) : 0; o.children[1].scale.setScalar(Math.max(1, d * .28));
    });

    // the exit door bangs open when another guard comes in
    const open = Math.min(1, this.bang * 12) * Math.max(0, 1 - this.bang / 2.5) * off; this.spill.intensity = 16 * open; if (open > 0) this.spill.shadow.needsUpdate = true;
    const burst = g.flash && !g.flash.mine ? Math.max(0, g.flash.left / R.flash) ** 1.5 : 0; this.flash.intensity = 9 * burst; if (this.flash.intensity) { this.flash.position.set(g.flash.x, g.flash.y, g.flash.z); this.flash.shadow.needsUpdate = true; }
    this.hands.pose({ steps: p.steps, kick: this.kick, rap: this.rap, toss: this.toss, swing: this.thrust, charge: 1 - p.shotIn / R.shotWait }); this.hands.visible = g.dark && !g.over;
this.look(p); const zap = this.fadeRay(), shot = burst * Math.max(0, 1 - this.flash.position.distanceTo(this.camera.position) / 7), glow = 1.5 * on + (p.inLight ? .9 : 0) + shot + 1.1 * zap; this.frontLight.intensity = glow * .7; this.frontSun.intensity = glow; this.frontSun.color.set(0xffe6bd); if (!shot) this.frontSun.color.lerp(this.struck.color, 1.1 * zap / (glow || 1));

    this.u.uHum.value.set(p.x, p.z, g.over ? 0 : humOf(p), p.y);
    this.renderer.toneMappingExposure = 1; this.renderer.clear(); this.renderer.render(this.scene, this.camera); this.renderer.clearDepth(); this.renderer.render(this.front, this.frontCam);
  }
  // Stands the camera where you are, so signs on screen line up with this frame's picture and not the last one.
  look(p) { this.camera.position.set(p.x, p.y + p.eye, p.z); const k = nudge(this.jolt); this.camera.rotation.set(p.pitch - .03 * k, p.yaw + .018 * k, .018 * k); this.camera.updateMatrixWorld(); }
  // where a point lands on screen, in CSS pixels
  project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.camera); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); this.renderer.setSize(w, h, false); for (const c of [this.camera, this.frontCam]) { c.aspect = w / h; c.updateProjectionMatrix(); } }
}
