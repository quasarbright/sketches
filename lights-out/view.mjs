// Draws the game. Light is ordinary light. A sound is drawn by the world's own shader: it looks up how
// far that sound got in every direction before something stopped it, and lights up the outlines it reached.
import * as THREE from 'three';
import { clarity, lasts, R, TOP, UP, around, lampOf, lit, dirOf, earOf, partsOf, laserOf } from './rules.mjs';
import { buildWorld, Guard } from './world.mjs';

export const V = { fade: 6, beams: 3, slots: 40, rays: 720 };
const SOUND = new THREE.Color(0xdcdfe4);

// Less clear means less of the drawing, never a blur: lines break into short strokes, then nothing. c is 1 for all
// of it and 0 for none, and the pulse, the room and the guards all go through this. at is a spot in the world.
const kept = /* glsl */`
  float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float smoke(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float strokes(float grain, float c){ float t = .82 - .62 * c; return smoothstep(t, t + .04, grain); }`;

const reveal = kept + /* glsl */`
  uniform float uTime, uDark; uniform sampler2D uRows; uniform vec4 uSound[${V.slots}]; uniform float uLoud[${V.slots}]; uniform float uHigh[${V.slots}];
  varying vec3 vAt, vTint; varying vec4 vEdge; varying float vGround; varying vec3 vUp;
  float reached(int row, vec2 to, float d) {
    float a = (atan(to.y, to.x) / 6.2831853 + .5) * ${V.rays}. - .5, i = floor(a), limit = d - .24 - d * .03;
    float r0 = texelFetch(uRows, ivec2(int(mod(i, ${V.rays}.)), row), 0).r, r1 = texelFetch(uRows, ivec2(int(mod(i + 1., ${V.rays}.)), row), 0).r;
    return mix(smoothstep(limit - .06, limit + .03, r0), smoothstep(limit - .06, limit + .03, r1), a - i);
  }
  vec3 heard() {
    // Crate panels are set back into the crate, so measure from just outside the surface.
    vec2 out2 = vAt.xz + vUp.xz * .15; float pic = 0., wave = 0., best = 0.; float grain = smoke(vAt * 5.), fog = smoke(vAt * vec3(1.6, 1.3, 1.6) - vec3(0., uTime * .3, uTime * .12)), thick = .03 + distance(vAt, cameraPosition) * .006;
    for (int i = 0; i < ${V.slots}; i++) {
      vec4 s = uSound[i]; vec2 to = out2 - s.xy; float d = length(to);
      if (d > s.z) continue;
      // the pulse is a ball growing out of the sound, and nothing shows until it gets there
      float past = (uTime - s.w) * ${R.pulse.toFixed(1)} - length(vec3(to, vAt.y - uHigh[i])), c = uLoud[i] * (1. - d * d / (s.z * s.z)), age = past / ${R.pulse.toFixed(1)}, last = (.6 + ${V.fade - .6} * uLoud[i] * uLoud[i]) * (.3 + .7 * d / s.z);
      if (past < 0. || age > last) continue;
      float ok = reached(i, to, d), p = ok * c * smoothstep(0., .45, 1. - age / last) * (1. + 1.4 * (1. - uLoud[i]) * smoothstep(3.5, .5, distance(s.xy, cameraPosition.xz) + d)), front = ok * ((1. - smoothstep(thick, thick * 1.6, past)) * strokes(grain, c) + exp(-past * 2.6) * .05 * smoothstep(.3, .7, fog));
      if (p > pic) { pic = p; best = c; }
      wave = max(wave, front * (.25 + .75 * c));
    }
    // The room is a ghost like the guards are: bright uneven edges, smoke drifting off them, and nothing in between.
    vec4 e = vEdge; float near = min(min(e.x, e.y), min(e.z, e.w)), px = fwidth(near), wide = (.002 + thick * .22) * (.15 + 2.8 * pow(grain, 1.6));
    float line = (1. - smoothstep(wide, wide + px * 1.3 + .004, near)) * strokes(grain, best + .15) * (.35 + .9 * smoothstep(.3, .7, fog));
    if (vGround > 1.5) line = max(line, smoothstep(.72, .97, 1. - abs(dot(normalize(vUp), normalize(cameraPosition - vAt)))) * (.2 + .8 * fog) * step(.12, best));   // a barrel has no edges, so its sides glow where they turn away
    // smoke curls: thin where the noise crosses its middle, thicker right by an edge
    float curl = pow(1. - abs(2. * smoke(vAt * vec3(.9, .8, .9) + vec3(fog * 1.6, -uTime * .1, grain * .35)) - 1.), 7.) * smoothstep(.35, .7, fog);
    float haze = (.14 * curl * exp(-near * 2.) + .5 * exp(-near * 22.) * smoothstep(.35, .75, fog) + .05 * exp(-near * 5.) * smoothstep(.45, .8, fog)) * smoothstep(.1, .5, best);
    // dimmer than a guard, who has to stand out from the room
    float v = pic * (.46 * line + .5 * haze) + wave * (.4 + .5 * line);
    return vec3(${[SOUND.r, SOUND.g, SOUND.b].map(n => n.toFixed(3))}) * v * uDark;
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
    this.u = { uTime: { value: 0 }, uDark: { value: 0 }, uRows: { value: this.rowsTex }, uSound: { value: Array.from({ length: V.slots }, () => new THREE.Vector4(0, 0, -1, -99)) }, uLoud: { value: new Array(V.slots).fill(0) }, uHigh: { value: new Array(V.slots).fill(0) } };
    this.sounds = new Array(V.slots).fill(null);

    const mat = this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 edge; attribute float ground; varying vec3 vAt, vUp, vTint; varying vec4 vEdge; varying float vGround;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vTint = color; vUp = normal; vEdge = edge; vGround = ground;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + reveal).replace('#include <opaque_fragment>', `
        // Light shows color and sound shows gray. Gray only makes up what the light is short of, so light wins
        // and a dimly lit spot is never darker than a heard one.
        ${soft}
        vec3 gray = heard(); outgoingLight += gray * clamp(1. - dot(outgoingLight, vec3(.3, .55, .15)) / max(dot(gray, vec3(.3, .55, .15)), .0001), 0., 1.);
        #include <opaque_fragment>`);
    };
    const world = new THREE.Mesh(buildWorld(level), mat); world.castShadow = world.receiveShadow = true; this.scene.add(world);

    this.ambient = new THREE.HemisphereLight(0xf4f2ff, 0xa88c92, 1.5);
    this.sun = new THREE.DirectionalLight(0xffe6bd, 2); this.sun.position.set(level.w / 2 + 11, 20, level.d / 2 - 10); this.sun.target.position.set(level.w / 2, 0, level.d / 2);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); Object.assign(this.sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 50 }); this.sun.shadow.bias = -.002; this.sun.shadow.normalBias = .03;
    this.scene.add(this.ambient, this.sun, this.sun.target);
    this.dressing();

    const solid = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    solid.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', soft + '\n#include <opaque_fragment>'); };
    this.solid = solid; this.lasers = []; this.guards = []; this.beams = []; this.ghosts = []; this.coins = [];
    this.flash = new THREE.PointLight(0xffd9a0, 0, 34, 1.2); this.shaded(this.flash); this.scene.add(this.flash);
    this.tracer = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(6, 3)), new THREE.LineBasicMaterial({ color: 0xffe2ad, transparent: true, blending: THREE.AdditiveBlending })); this.tracer.frustumCulled = false; this.tracer.visible = false; this.scene.add(this.tracer);
    this.bits = []; this.hits = [];
    this.hand();
    this.resize();
  }

  // a light that walls stop, with shadows only worked out when it goes off
  shaded(l) { l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.camera.near = .2; l.shadow.bias = -.004; l.shadow.normalBias = .07; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; }
  dressing() {
    this.props = [];                                     // these keep a faint cold color in the dark, like the rest of the room
    const s = this.scene, box = (w, h, d, hex, x, y, z, more = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: hex, ...more })); m.position.set(x, y, z); s.add(m); if (!more.emissive) this.props.push(m.material); return m; };
    const { w, d } = this.level, outline = m => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), this.dimLine); l.position.copy(m.position); s.add(l); return m; };
    this.dimLine = new THREE.LineBasicMaterial({ color: SOUND, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x66738c })); roof.position.set(w / 2, TOP, d / 2); s.add(roof);
    this.lamps = []; for (let z = 5; z < d; z += 6) for (const x of [5, 15]) this.lamps.push(box(3, .1, .35, 0x222831, x, TOP - .12, z, { emissive: 0xfff3d6 }));
    // the control room's rail, with a gap at the stairs
    const rail = (x0, x1) => { outline(box(x1 - x0, .07, .07, 0x2c3a44, (x0 + x1) / 2, UP + .58, 2.94)); for (let x = x0; x <= x1 + .01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 1.7))) outline(box(.06, .58, .06, 0x2c3a44, x, UP + .29, 2.94)); };
    rail(.05, 1); rail(3, w - .05);
    const cx = this.level.start.x + .95; outline(box(.5, .8, .32, 0x34434e, cx, UP + .4, 2.62));
    this.switch = new THREE.Group(); this.switch.position.set(cx, UP + .84, 2.62); const lever = new THREE.Mesh(new THREE.BoxGeometry(.1, .34, .07).translate(0, .15, 0), this.lever = new THREE.MeshLambertMaterial({ color: 0xe4483a, emissive: 0x5a120b })); this.switch.add(lever); this.switch.rotation.x = -.6; s.add(this.switch);
    // the door out, with a sign that runs on its own battery
    this.door = outline(box(.08, 1.88, 1.2, 0x2f8f5b, .05, UP + .94, 1)).material; this.props.pop();
    this.spill = new THREE.PointLight(0xffd9a0, 0, 12, 1.3); this.shaded(this.spill); this.spill.position.set(.9, UP + 1.3, 1); s.add(this.spill);
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#0c7a45'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#eafff2'; x.font = '800 74px Barlow, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('EXIT', 128, 52);
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(.86, .32).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), toneMapped: false })); this.sign.material.map.colorSpace = THREE.SRGBColorSpace; this.sign.position.set(.1, UP + 2.1, 1); s.add(this.sign);
    this.signGlow = new THREE.PointLight(0x35e08a, .5, 5, 1.6); this.signGlow.position.set(.8, UP + 1.95, 1); s.add(this.signGlow);
    // the case
    this.case = new THREE.Group(); const k = this.level.stand;
    if (k) { const body = new THREE.BoxGeometry(.52, .34, .16), m = { color: 0xffc62e, emissive: 0x4a3000 }; const b = new THREE.Mesh(body, new THREE.MeshLambertMaterial(m)); b.castShadow = true; const h = new THREE.Mesh(new THREE.TorusGeometry(.08, .02, 4, 8, Math.PI).translate(0, .17, 0), new THREE.MeshLambertMaterial({ color: 0x2b1a16 }));
      this.caseLine = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); this.case.add(b, h, new THREE.LineSegments(new THREE.EdgesGeometry(body), this.caseLine)); this.case.position.set(k.x, 1.18, k.z); s.add(this.case); }
  }

  hand() {
    this.front = new THREE.Scene(); this.frontCam = new THREE.PerspectiveCamera(50, 1, .01, 5);
    this.frontLight = new THREE.HemisphereLight(0xffffff, 0x445566, 2); this.front.add(this.frontLight);
    // The right hand holds the gun: palm behind the grip, three fingers around the front, one on the trigger, thumb along the side.
    const m = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true }), STEEL = m(0x59657a), DARK = m(0x434e63), WOOD = m(0xb5673a), BRASS = m(0xe5b04c), SKIN = m(0xf0b088), COAT = m(0x4a3b6b), CUFF = m(0x6d5a99);
    const add = (to, mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); to.add(o); return o; };
    const tube = (to, mat, r0, r1, l, x, y, z, rx, ry = 0) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, l, 7).rotateX(Math.PI / 2), mat); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); to.add(o); return o; };
    const gun = this.gun = new THREE.Group();
    add(gun, STEEL, .034, .04, .19, 0, .012, -.075); add(gun, DARK, .04, .056, .1, 0, .006, .04); add(gun, BRASS, .007, .014, .014, 0, .037, -.158); add(gun, DARK, .022, .012, .012, 0, .038, .08); add(gun, DARK, .008, .006, .05, 0, -.052, .012); add(gun, WOOD, .036, .12, .05, 0, -.068, .078, .28);
    add(gun, SKIN, .05, .09, .042, .006, -.062, .112, .28); for (let i = 0; i < 3; i++) { const y = -.052 - i * .026, z = .046 + i * .008; add(gun, SKIN, .062, .023, .028, .002, y, z, .2); add(gun, SKIN, .02, .023, .062, .029, y, z + .034, .2); add(gun, SKIN, .016, .021, .03, -.027, y, z + .014, .2); }
    add(gun, SKIN, .018, .02, .07, .029, -.022, .052, .1); add(gun, SKIN, .02, .024, .07, -.028, -.018, .078, .12, .1);
    tube(gun, SKIN, .031, .029, .06, .01, -.098, .148, .62); tube(gun, CUFF, .05, .044, .045, .014, -.122, .182, .62, -.08); tube(gun, COAT, .062, .047, .3, .026, -.215, .325, .62, -.08);
    // The left fist comes in to rap on the barrel.
    const fist = this.fist = new THREE.Group(); add(fist, SKIN, .07, .066, .05, 0, 0, 0); for (let i = 0; i < 4; i++) add(fist, SKIN, .034, .0155, .056, .042, .025 - i * .0168, -.002); add(fist, SKIN, .05, .02, .02, .014, .03, .034, 0, .3);
    const arm = new THREE.Group(); fist.add(arm); arm.rotation.set(0, -1.25, .3, 'ZYX'); tube(arm, SKIN, .028, .027, .05, 0, 0, .05, 0); tube(arm, CUFF, .046, .04, .045, 0, 0, .085, 0); tube(arm, COAT, .085, .044, 1, 0, 0, .6, 0); this.front.add(fist);
    this.front.add(this.gun); this.kick = 0; this.rap = 9;
  }

  // start of a try
  reset(g) {
    for (const o of [...this.guards, ...this.beams.flatMap(b => b.objects), ...this.ghosts.map(x => x.body), ...this.coins]) this.scene.remove(o);
    this.guards = []; this.beams = []; this.ghosts = []; this.coins = []; for (let i = 0; i < V.beams; i++) this.beam(); g.guards.forEach(q => this.enter(q)); this.bang = 9;
    this.sounds.fill(null); this.u.uSound.value.forEach(s => s.set(0, 0, -1, -99)); this.clock = 0; this.power = 1; this.powerTo = 1; this.tracer.visible = false; this.bits.forEach(b => this.scene.remove(b.p)); this.bits = []; this.hits = []; this.kick = 0; this.rap = this.toss = this.thrust = 9;
    this.mat.needsUpdate = true;
  }
  enter(q) { // very near, a guard shows in their own colors by themselves, evenly dim, whatever the light
    const near = { value: 0 }, mat = this.solid.clone(); mat.onBeforeCompile = s => { s.uniforms.uNear = near; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNear;').replace('#include <opaque_fragment>', soft + `
      outgoingLight = max(outgoingLight, diffuseColor.rgb * uNear * (.027 + .014 * normal.y));\n#include <opaque_fragment>`); }; mat.customProgramCacheKey = () => 'guard';
    const m = new Guard([mat], true); m.near = near; this.scene.add(m); this.guards.push(m); const b = q.light && this.beams.find(b => b.i < 0); if (b) { b.i = this.guards.length - 1; b.spot.shadow.autoUpdate = true; } }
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
      const u = { k: { value: 1 }, fresh: { value: 1 }, blur: { value: 0 }, base: { value: 0 }, seed: { value: i * 3.7 }, uTime: this.u.uTime }, T = THREE, id = i + 1;
      const mk = (hull, frag, more) => new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, ...more,
        vertexShader: `uniform float k, fresh, blur, base, seed, uTime; attribute vec3 away; varying vec3 at, n, v, r; ${kept}
          void main(){ vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; n = normalize(mat3(modelMatrix) * normal); v = cameraPosition - w.xyz; r = normalize(mat3(modelMatrix) * away);
            ${hull ? `float far = length(v); w.xyz += normalize(mat3(modelMatrix) * away) * (.007 + far * .0044) * (.25 + 2.1 * pow(smoke(at * 4. + seed), 1.5)) * (${hull} + 1.6 * fresh * fresh * fresh);` : ''}
            gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float k, fresh, blur, base, seed, uTime; varying vec3 at, n, v, r; ${kept}
          // the head goes first and the boots last
          float shown(){ return strokes(smoke(at * 7. + seed), 1. - blur - ((at.y - base) / 1.9 - .5) * .6 * blur); }\nvoid main(){ ${frag} }` });
      const line = dim => `gl_FragColor = vec4(vec3(1.), ${dim} * k * shown());`;
      const passes = [
        mk(0, 'gl_FragColor = vec4(0.);', { colorWrite: false, depthFunc: T.GreaterDepth, stencilWrite: true, stencilRef: id, stencilZPass: T.ReplaceStencilOp }),
        mk('.55', line('.4 * (1. - smoothstep(.3, .6, blur))'), { side: T.BackSide, depthFunc: T.GreaterDepth, stencilWrite: true, stencilRef: id, stencilFunc: T.NotEqualStencilFunc }),
        mk(0, 'gl_FragColor = vec4(0., 0., 0., .85 * min(1., k * 1.6));', { depthWrite: true }),
        mk('1.', line('1.'), { side: T.BackSide }),
        mk(0, `float rim = 1. - abs(dot(n, normalize(v))), s = smoke(at * vec3(4., 2.6, 4.) + vec3(seed, -uTime * .35, 0.));
          gl_FragColor = vec4(vec3(1.), (.04 + .9 * smoothstep(.42, .68, s) * smoothstep(.08, .6, rim)) * k * k * (1. - smoothstep(.2, .45, blur)) * shown());`, { depthFunc: T.LessEqualDepth }),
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
        fragmentShader: 'uniform float k; void main(){ gl_FragColor = vec4(vec3(1., .16, .1) * (.3 + .7 * k), 1.); }' })), dot = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat()); line.frustumCulled = false; this.scene.add(line, dot); this.lasers[i] = { line, dot }; }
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
      if (e.type === 'shot') { this.kick = 1; const p = this.tracer.geometry.attributes.position, me = g.player, m = new THREE.Vector3(.42, -.28, -.85).applyEuler(new THREE.Euler(me.pitch, me.yaw, 0, 'YXZ')); p.setXYZ(0, me.x + m.x, me.y + me.eye + m.y, me.z + m.z); p.setXYZ(1, e.tx, e.ty, e.tz); p.needsUpdate = true; this.tracer.visible = true; this.tracer.material.opacity = 1; if (e.hit == null) this.spark(e.tx + (me.x - e.tx) * .03, e.ty, e.tz + (me.z - e.tz) * .03, 0xffc46a, 16, 1, .07, .6); }
      if (e.type === 'gunfire') { const p = this.tracer.geometry.attributes.position; p.setXYZ(0, e.x, e.y, e.z); p.setXYZ(1, e.tx, e.ty, e.tz); p.needsUpdate = true; this.tracer.visible = true; this.tracer.material.opacity = 1; if (!e.on) this.spark(e.tx + (e.x - e.tx) * .03, e.ty, e.tz + (e.z - e.tz) * .03, 0xffc46a, 16, 1, .07, .6); }
      if (e.type === 'stab') this.thrust = 0;
      if (e.type === 'backup') this.bang = 0;
      if (e.type === 'over') this.powerTo = 1;
    }
  }

  // everything that fades by itself
  age(dt) {
    this.clock += dt; this.kick = Math.max(0, this.kick - dt * 4); this.rap += dt; this.bang += dt;
    if (this.tracer.visible && (this.tracer.material.opacity -= dt * 4) <= 0) this.tracer.visible = false;
    this.toss += dt; this.thrust += dt; this.bits = this.bits.filter(b => { const a = b.p.geometry.attributes.position; b.t += dt; b.fly.forEach(([x, y, z], i) => a.setXYZ(i, x * b.t, y * b.t - 4.9 * b.t * b.t, z * b.t)); a.needsUpdate = true; b.p.material.opacity = 1 - b.t / b.life; if (b.t < b.life) return true; this.scene.remove(b.p); b.p.geometry.dispose(); b.p.material.dispose(); return false; });
  }
  draw(g, dt) {
    this.age(dt); const t = this.clock, p = g.player, floor = o => this.level.floorAt(o.x, o.z);
    // The lights die in a blink, and from then on nothing glows by itself but the flashlights and the exit sign.
    this.power += Math.sign(this.powerTo - this.power) * Math.min(Math.abs(this.powerTo - this.power), dt * (this.powerTo ? 1.6 : 9));
    const on = this.power, off = 1 - on, rail = off && .5 * Math.max(this.heard(3, 2.5), this.heard(10, 2.5), this.heard(17, 2.5));
    this.ambient.intensity = 1.3 * on; this.sun.intensity = 1.6 * on; this.sun.visible = on > 0; this.signGlow.intensity = g.hasCase ? .5 : .12 + .88 * on;
    for (const m of this.props) m.emissive.copy(SOUND).multiplyScalar((.02 + .06 * (m.color.r + m.color.g + m.color.b)) * rail);
    for (const l of this.lamps) l.material.emissiveIntensity = on * 1.4;
    this.u.uTime.value = t; this.u.uDark.value = off; this.dimLine.opacity = .5 * rail; this.lever.emissiveIntensity = on; this.switch.rotation.x = -.6 + 1.2 * (g.dark ? 1 : 0);
    this.case.visible = !g.hasCase; if (this.caseLine) { this.caseLine.opacity = off && this.heard(this.level.stand.x, this.level.stand.z); this.case.children[0].material.emissiveIntensity = on; }

    while (this.guards.length < g.guards.length) this.enter(g.guards[this.guards.length]);
    g.guards.forEach((q, i) => {
      const m = this.guards[i]; m.pose(q, floor(q), q.light ? lampOf(g, q).room : 1);
      m.near.value = off * q.near; m.visible = !q.gone && (q.near > 0 || on > .02 || this.bang < 1.5 && Math.hypot(q.x - this.level.door.x, q.z - this.level.door.z) < 3 || lit(g, partsOf(g, q)));
    });
    for (const b of this.beams) {
      if (b.i < 0) continue;
      const q = g.guards[b.i], l = lampOf(g, q), f = dirOf(q.yaw), dying = q.down ? Math.max(0, 1 - (g.t - q.downAt) * 4) : 1, glow = (.12 + .88 * off) * dying; b.cone.visible = b.lens.visible = glow > 0;
      b.spot.position.set(l.x, l.y, l.z); b.spot.target.position.set(l.x + f.x * 5, l.y - 1, l.z + f.z * 5); b.spot.intensity = 70 * off * dying;
      around(this.level, l.x, l.z, l.y, R.beamRange, this.rows, b.row * V.rays, V.rays); this.rowsTex.needsUpdate = true;
      // what the beam lands on throws a little light back into the room
      const hit = Math.min(R.beamRange, this.rows[(b.row + ((Math.atan2(f.z, f.x) / 6.2831853 + .5) % 1)) * V.rays | 0]) - .45; b.near.position.set(l.x + f.x * hit, l.y, l.z + f.z * hit); b.near.intensity = 1.1 * off * dying / (1 + hit * hit * .12);
      b.cone.position.set(l.x, l.y, l.z); b.cone.rotation.y = q.yaw; b.cone.material.uniforms.uLamp.value.set(l.x, l.y, l.z); b.cone.material.uniforms.uOn.value = off * dying;
      b.lens.position.set(l.x, l.y, l.z);
      const dx = p.x - l.x, dz = p.z - l.z, facing = Math.max(0, (dx * f.x + dz * f.z) / (Math.hypot(dx, dz) || 1)); b.lens.scale.setScalar(q.down ? .28 : (facing && .16 + 1.2 * facing ** 6) || .001); b.lens.material.opacity = glow;
    }
    g.figures.forEach((f, i) => { const h = this.ghost(i), age = (g.t - f.t) / f.last; h.body.visible = off > .5 && !g.over; h.body.pose(f, floor(f)); h.u.blur.value = Math.min(1, 1 - f.loud); h.u.base.value = floor(f); h.u.k.value = (.55 + .45 * f.loud) * Math.max(0, 1 - age); h.u.fresh.value = Math.max(0, 1 - (g.t - f.t) * 2.5) * f.loud; h.u.seed.value = f.t * 7.3 + i; });
    for (let i = g.figures.length; i < this.ghosts.length; i++) if (this.ghosts[i]) this.ghosts[i].body.visible = false;
    g.guards.forEach((q, i) => {
      if (!(q.aim > 0) || q.down || g.over || off < .5) { if (this.lasers[i]) this.lasers[i].line.visible = this.lasers[i].dot.visible = false; return; }
      const { from, to, k } = laserOf(g, q), { line, dot } = this.laser(i), l = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), far = Math.hypot(to.x - p.x, to.z - p.z);
      line.visible = dot.visible = true; line.position.set(from.x, from.y, from.z); line.lookAt(to.x, to.y, to.z); line.scale.set(1, 1, l); line.material.uniforms.k.value = k; dot.position.set(to.x, to.y, to.z); dot.scale.setScalar(.012 + far * .005); dot.material.opacity = .4 + .6 * k;
    });
    this.hits = this.hits.filter(h => t - h.t < h.last);
    g.coins.forEach((c, i) => {
      const o = this.coins[i] ?? this.coin(), d = Math.hypot(c.x - p.x, c.z - p.z), h = this.hits.filter(h => Math.hypot(h.x - c.x, h.z - c.z) < .7).at(-1); o.position.set(c.x, c.y + .01, c.z); if (!c.still) o.rotation.set(t * 17, 0, t * 5); else o.rotation.set(0, i, 0);
      o.children[1].material.opacity = h ? h.k * (1 - (t - h.t) / h.last) : 0; o.children[1].scale.setScalar(Math.max(1, d * .28));
    });

    // the exit door bangs open when another guard comes in
    const open = Math.min(1, this.bang * 12) * Math.max(0, 1 - this.bang / 2.5) * off; this.spill.intensity = 16 * open; if (open > 0) this.spill.shadow.needsUpdate = true; this.door.emissive.setRGB(1, .8, .5).multiplyScalar(open);
    this.flash.intensity = g.flash ? 55 : 0; if (g.flash) { this.flash.position.set(g.flash.x, g.flash.y, g.flash.z); this.flash.shadow.needsUpdate = true; }
    const t2 = this.rap, away = t2 < .1 ? .035 * Math.abs(Math.sin(t2 / .08 * Math.PI)) : .035 + (t2 - .1) * (t2 - .1) * 6, sway = Math.sin(p.steps * Math.PI);
    this.gun.position.set(.27 + sway * .003, -.2 - Math.abs(sway) * .004, -.68 + this.kick * .06); this.gun.rotation.set(this.kick * .5, .07, 0);
    this.fist.position.set(.205 - away, -.18 - away * .5, -.74); this.fist.visible = g.dark && !g.over && away < .8;
    // the same hand flicks a coin: up from below, forward, and away
    if (this.toss < .45) { const a = this.toss / .45, go = Math.sin(Math.min(1, a * 1.6) * Math.PI); this.fist.visible = g.dark && !g.over; this.fist.position.set(-.12 + .05 * go, -.42 + .3 * go, -.62 - .16 * go); this.fist.rotation.set(-1.1 * a, 0, 0); } else if (this.thrust < .4) { const go = Math.sin(this.thrust / .4 * Math.PI); this.fist.visible = !g.over; this.fist.position.set(-.05 + .06 * go, -.3 + .14 * go, -.5 - .42 * go); this.fist.rotation.set(-.3, -.5, 0); }
    else this.fist.rotation.set(0, 0, 0);
    this.gun.visible = g.dark && !g.over; this.frontLight.intensity = 1.5 * on + .45 * this.heard(p.x, p.z) + (p.inLight ? .9 : 0) + (g.flash ? 2.2 : 0) + (this.thrust < .4 ? .8 : 0);

    this.camera.position.set(p.x, p.y + p.eye, p.z); this.camera.rotation.set(p.pitch, p.yaw, 0);
    this.renderer.toneMappingExposure = 1; this.renderer.clear(); this.renderer.render(this.scene, this.camera); this.renderer.clearDepth(); this.renderer.render(this.front, this.frontCam);
  }
  // where a point lands on screen, in CSS pixels
  project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.camera); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); this.renderer.setSize(w, h, false); for (const c of [this.camera, this.frontCam]) { c.aspect = w / h; c.updateProjectionMatrix(); } }
}
