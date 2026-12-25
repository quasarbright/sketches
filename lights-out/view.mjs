// Draws the game. Light is ordinary light. A sound is drawn by the world's own shader: it looks up how
// far that sound got in every direction before something stopped it, and lights up the outlines it reached.
import * as THREE from 'three';
import { R, EAR, TOP, UP, around, lampOf, lit, dirOf } from './rules.mjs';
import { buildWorld, Guard } from './world.mjs';

export const V = { fade: 12, remembered: .25, waveSpeed: 24, slots: 40, rays: 720 };
const SOUND = new THREE.Color(0xdcdfe4);

const reveal = /* glsl */`
  uniform float uTime, uDark; uniform sampler2D uRows; uniform vec4 uSound[${V.slots}]; uniform float uLoud[${V.slots}];
  varying vec3 vAt, vTint; varying vec4 vEdge; varying float vGround; varying vec3 vUp;
  float reached(int row, vec2 to, float d) {
    float a = (atan(to.y, to.x) / 6.2831853 + .5) * ${V.rays}. - .5, i = floor(a), limit = d - .12 - d * .03;
    float r0 = texelFetch(uRows, ivec2(int(mod(i, ${V.rays}.)), row), 0).r, r1 = texelFetch(uRows, ivec2(int(mod(i + 1., ${V.rays}.)), row), 0).r;
    return mix(step(limit, r0), step(limit, r1), a - i);
  }
  vec3 heard() {
    float pic = 0., wave = 0.;
    for (int i = 0; i < ${V.slots}; i++) {
      vec4 s = uSound[i]; vec2 to = vAt.xz - s.xy; float d = length(to);
      if (d > s.z) continue;
      float age = uTime - s.w, front = age * ${V.waveSpeed}.;
      if (age > ${V.fade}. || d > front) continue;
      float ok = reached(i, to, d) * (1. - smoothstep(s.z * .82, s.z, d));
      pic = max(pic, ok * pow(1. - age / ${V.fade}., 1.6) * uLoud[i]);
      wave = max(wave, ok * (1. - smoothstep(0., 1.6, front - d)) * uLoud[i]);
    }
    vec4 e = vEdge; float near = min(min(e.x, e.y), min(e.z, e.w)), px = fwidth(near);
    float line = 1. - smoothstep(.01 + px * .5, .01 + px * 1.6, near);
    vec2 g = abs(fract(vAt.xz + .5) - .5), gp = fwidth(vAt.xz);
    float grid = vGround * max(1. - smoothstep(0., gp.x * 1.4, g.x), 1. - smoothstep(0., gp.y * 1.4, g.y)) * (1. - smoothstep(.1, .5, max(gp.x, gp.y)));
    // the same facets as in the light, in one cold color
    float lum = dot(vTint, vec3(.3, .55, .15)), facet = .28 + .5 * max(dot(vUp, normalize(vec3(-.45, .8, .35))), 0.) + .3 * max(dot(vUp, normalize(vec3(.8, .1, -.6))), 0.);
    float v = facet * (.3 + lum) * (${V.remembered} * .17 + .3 * pic + .5 * wave) + line * (.07 + .22 * pic + .4 * wave) + grid * (.016 + .035 * pic + .1 * wave);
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
    this.rows = new Float32Array(V.rays * (V.slots + 1)).fill(99);
    this.rowsTex = new THREE.DataTexture(this.rows, V.rays, V.slots + 1, THREE.RedFormat, THREE.FloatType);
    this.u = { uTime: { value: 0 }, uDark: { value: 0 }, uRows: { value: this.rowsTex }, uSound: { value: Array.from({ length: V.slots }, () => new THREE.Vector4(0, 0, -1, -99)) }, uLoud: { value: new Array(V.slots).fill(0) } };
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

    this.ambient = new THREE.HemisphereLight(0xf4f2ff, 0xa88c92, 2.7);
    this.sun = new THREE.DirectionalLight(0xffe6bd, 3.1); this.sun.position.set(level.w / 2 + 11, 20, level.d / 2 - 10); this.sun.target.position.set(level.w / 2, 0, level.d / 2);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); Object.assign(this.sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 50 }); this.sun.shadow.bias = -.002; this.sun.shadow.normalBias = .03;
    this.scene.add(this.ambient, this.sun, this.sun.target);
    this.dressing();

    const solid = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    solid.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', soft + '\n#include <opaque_fragment>'); };
    this.solid = solid; this.guards = []; this.beams = []; this.ghosts = []; this.marks = [];
    this.flash = new THREE.PointLight(0xffd9a0, 0, 34, 1.2); this.scene.add(this.flash);
    this.tracer = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(6, 3)), new THREE.LineBasicMaterial({ color: 0xffe2ad, transparent: true, blending: THREE.AdditiveBlending })); this.tracer.frustumCulled = false; this.tracer.visible = false; this.scene.add(this.tracer);
    this.hand();
    this.resize();
  }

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
    const cx = this.level.start.x + 1.2; outline(box(.5, .8, .32, 0x34434e, cx, UP + .4, 2.62));
    this.switch = new THREE.Group(); this.switch.position.set(cx, UP + .84, 2.62); const lever = new THREE.Mesh(new THREE.BoxGeometry(.1, .34, .07).translate(0, .15, 0), new THREE.MeshLambertMaterial({ color: 0xe4483a, emissive: 0x5a120b })); this.switch.add(lever); this.switch.rotation.x = -.6; s.add(this.switch);
    // the door out, with a sign that runs on its own battery
    outline(box(.08, 2.1, 1.3, 0x2f8f5b, .05, UP + 1.05, 1));
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#0c7a45'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#eafff2'; x.font = '800 74px Barlow, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('EXIT', 128, 52);
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .42).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), toneMapped: false })); this.sign.material.map.colorSpace = THREE.SRGBColorSpace; this.sign.position.set(.1, UP + 2.33, 1); s.add(this.sign);
    this.signGlow = new THREE.PointLight(0x35e08a, .5, 5, 1.6); this.signGlow.position.set(.7, UP + 2.2, 1); s.add(this.signGlow);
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
    for (const o of [...this.guards, ...this.beams.flatMap(b => b.objects), ...this.ghosts.map(x => x.body), ...this.marks.map(m => m.sprite)]) this.scene.remove(o);
    this.guards = g.guards.map(() => { const m = new Guard([this.solid], true); this.scene.add(m); return m; });
    this.beams = g.guards.map((q, i) => q.light ? this.beam(i) : null).filter(Boolean); this.ghosts = []; this.marks = [];
    this.sounds.fill(null); this.u.uSound.value.forEach(s => s.set(0, 0, -1, -99)); this.clock = 0; this.power = 1; this.powerTo = 1; this.tracer.visible = false; this.kick = 0; this.rap = 9;
    this.mat.needsUpdate = true;
  }
  beam(i) {
    const spot = new THREE.SpotLight(0xffe3ae, 0, R.beamRange + 3, R.beamHalf + .05, .45, .7); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.camera.near = .25; spot.shadow.bias = -.003; spot.shadow.normalBias = .02;
    const near = new THREE.PointLight(0xffd9a0, 0, 4, 1.5), len = R.beamRange;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(R.beamHalf) * len, len, 28, 1, true).translate(0, -len / 2, 0).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uRows: this.u.uRows, uLamp: { value: new THREE.Vector3() }, uOn: { value: 0 } },
      vertexShader: 'varying vec3 p, n; void main(){ vec4 w = modelMatrix * vec4(position,1.); p = w.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D uRows; uniform vec3 uLamp; uniform float uOn; varying vec3 p, n;
        void main(){ vec2 to = p.xz - uLamp.xz; float d = length(to); int a = int(mod((atan(to.y, to.x) / 6.2831853 + .5) * ${V.rays}., ${V.rays}.));
          if (d > texelFetch(uRows, ivec2(a, ${V.slots}), 0).r) discard;
          float side = pow(abs(dot(normalize(n), normalize(cameraPosition - p))), 1.6);
          gl_FragColor = vec4(vec3(1., .86, .6) * uOn * side * .11 * pow(1. - min(d / ${len}., 1.), 1.5), 1.); }` }));
    cone.frustumCulled = false;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fffdf2'); gr.addColorStop(.18, '#ffe9b8'); gr.addColorStop(.4, 'rgba(255,205,120,.25)'); gr.addColorStop(1, 'rgba(255,190,90,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const lens = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    const objects = [spot, spot.target, near, cone, lens]; this.scene.add(...objects); return { i, spot, near, cone, lens, objects };
  }

  ghost(i) {
    if (!this.ghosts[i]) {
      // A heard guard is a ghost: a bright uneven outline and a little smoke, with nothing inside. The passes,
      // in order: mark the part hidden behind things, outline it faintly, then hide our own far side and outline the rest.
      const u = { k: { value: 1 }, fresh: { value: 1 }, seed: { value: i * 3.7 }, uTime: this.u.uTime }, T = THREE, id = i + 1;
      const noise = 'float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); } float smoke(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }';
      const mk = (hull, frag, more) => new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, ...more,
        vertexShader: `uniform float k, fresh, seed, uTime; attribute vec3 away; varying vec3 at, n, v; ${noise}
          void main(){ vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; n = normalize(mat3(modelMatrix) * normal); v = cameraPosition - w.xyz;
            ${hull ? `float far = length(v); w.xyz += normalize(mat3(modelMatrix) * away) * (.006 + far * .0034) * (.25 + 2.1 * pow(smoke(at * 4. + seed), 1.5)) * (${hull} + 1.6 * fresh * fresh * fresh);` : ''}
            gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float k, fresh, seed, uTime; varying vec3 at, n, v; ${noise}\nvoid main(){ ${frag} }` });
      const line = dim => `float s = smoke(at * 7. + seed); gl_FragColor = vec4(vec3(1.), ${dim} * k * smoothstep(0., .25, s + k - .45));`;
      const passes = [
        mk(0, 'gl_FragColor = vec4(0.);', { colorWrite: false, depthFunc: T.GreaterDepth, stencilWrite: true, stencilRef: id, stencilZPass: T.ReplaceStencilOp }),
        mk('.55', line('.4'), { side: T.BackSide, depthFunc: T.GreaterDepth, stencilWrite: true, stencilRef: id, stencilFunc: T.NotEqualStencilFunc }),
        mk(0, 'gl_FragColor = vec4(0.);', { colorWrite: false, depthWrite: true }),
        mk('1.', line('1.'), { side: T.BackSide }),
        mk(0, `float rim = 1. - abs(dot(n, normalize(v))), s = smoke(at * vec3(4., 2.6, 4.) + vec3(seed, -uTime * .35, 0.));
          gl_FragColor = vec4(vec3(1.), (.05 + .9 * smoothstep(.42, .68, s) * smoothstep(.08, .6, rim)) * k * k);`, { depthFunc: T.LessEqualDepth }),
      ];
      const body = new Guard(passes); body.traverse(o => { const n = passes.indexOf(o.material); if (n >= 0) { o.renderOrder = 10 + n; o.frustumCulled = false; } }); this.scene.add(body); this.ghosts[i] = { body, u };
    }
    return this.ghosts[i];
  }

  addSound(e) {
    // reuse an empty slot, or the one that has faded most
    let slot = 0, least = Infinity;
    this.sounds.forEach((s, i) => { const left = !s ? -1 : (1 - (this.clock - s.t) / V.fade) * (s.r > 6 ? 3 : 1); if (left < least) { least = left; slot = i; } });
    this.sounds[slot] = { t: this.clock, r: e.r };
    around(this.level, e.x, e.z, this.level.floorAt(e.x, e.z) + EAR, Math.min(e.r, 34), this.rows, slot * V.rays, V.rays); this.rowsTex.needsUpdate = true;
    this.u.uSound.value[slot].set(e.x, e.z, Math.min(e.r, 34), this.clock);
    this.u.uLoud.value[slot] = { creep: .5, step: e.by == null ? .55 : .8, huh: .7 }[e.kind] ?? 1;
  }
  mark({ id, x: mx, z: mz }, text, hex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.font = '800 116px Barlow, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 12; x.strokeStyle = 'rgba(5,8,14,.85)'; x.strokeText(text, 64, 68); x.fillStyle = hex; x.fillText(text, 64, 68);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, depthWrite: false, transparent: true, toneMapped: false })); sprite.renderOrder = 9; this.scene.add(sprite); this.marks = this.marks.filter(m => m.id !== id || this.scene.remove(m.sprite) && false); this.marks.push({ sprite, id, x: mx, z: mz, t: this.clock });
  }

  events(g, list) {
    for (const e of list) {
      if (e.type === 'sound') { this.addSound(e); if (e.kind === 'tap') this.rap = 0; }
      if (e.type === 'lightsOut') this.powerTo = 0;
      if (e.type === 'huh') this.mark(e, '?', '#ffffff');
      if (e.type === 'shout') this.mark(e, '!', '#ff6a55');
      if (e.type === 'shot') { this.kick = 1; const p = this.tracer.geometry.attributes.position, me = g.player, m = new THREE.Vector3(.42, -.28, -.85).applyEuler(new THREE.Euler(me.pitch, me.yaw, 0, 'YXZ')); p.setXYZ(0, me.x + m.x, me.y + me.eye + m.y, me.z + m.z); p.setXYZ(1, e.tx, e.ty, e.tz); p.needsUpdate = true; this.tracer.visible = true; this.tracer.material.opacity = 1; }
      if (e.type === 'over') this.powerTo = 1;
    }
  }

  // everything that fades by itself
  age(dt) {
    this.clock += dt; this.kick = Math.max(0, this.kick - dt * 4); this.rap += dt;
    if (this.tracer.visible && (this.tracer.material.opacity -= dt * 4) <= 0) this.tracer.visible = false;
  }
  draw(g, dt) {
    this.age(dt); const t = this.clock, p = g.player, floor = o => this.level.floorAt(o.x, o.z);
    // the lights stutter once on the way out
    this.power += Math.sign(this.powerTo - this.power) * Math.min(Math.abs(this.powerTo - this.power), dt * (this.powerTo ? 1.6 : 2.6));
    const on = this.powerTo ? this.power : this.power > .72 ? .25 : this.power > .5 ? .9 : this.power > .42 ? .1 : this.power * .5, off = 1 - on;
    this.ambient.intensity = 2.7 * on; this.sun.intensity = 3.1 * on; this.sun.visible = on > 0; this.signGlow.intensity = .5 + on;
    for (const m of this.props) m.emissive.copy(SOUND).multiplyScalar((.012 + .06 * (m.color.r + m.color.g + m.color.b)) * off);
    for (const l of this.lamps) l.material.emissiveIntensity = on * 1.4;
    this.u.uTime.value = t; this.u.uDark.value = off; this.dimLine.opacity = .22 * off; this.switch.rotation.x = -.6 + 1.2 * (g.dark ? 1 : 0);
    this.case.visible = !g.hasCase; if (this.caseLine) { this.caseLine.opacity = .7 * off; this.case.children[0].material.emissiveIntensity = on; }

    g.guards.forEach((q, i) => {
      const m = this.guards[i]; m.pose(q, floor(q), R.stride, q.light ? lampOf(g, q).room : 1);
      m.visible = on > .02 || q.light || lit(g, [{ x: q.x, y: floor(q) + 1.4, z: q.z }, { x: q.x, y: floor(q) + .5, z: q.z }]);
    });
    for (const b of this.beams) {
      const q = g.guards[b.i], l = lampOf(g, q), f = dirOf(q.yaw), glow = .12 + .88 * off;
      b.spot.position.set(l.x, l.y, l.z); b.spot.target.position.set(l.x + f.x * 5, l.y - .45, l.z + f.z * 5); b.spot.intensity = 48 * off;
      b.near.position.set(q.x + f.x * .9, l.y + .5, q.z + f.z * .9); b.near.intensity = 1.8 * off;
      around(this.level, l.x, l.z, l.y, R.beamRange, this.rows, V.slots * V.rays, V.rays); this.rowsTex.needsUpdate = true;
      b.cone.position.set(l.x, l.y, l.z); b.cone.rotation.y = q.yaw; b.cone.material.uniforms.uLamp.value.set(l.x, l.y, l.z); b.cone.material.uniforms.uOn.value = off;
      b.lens.position.set(l.x, l.y, l.z);
      const dx = p.x - l.x, dz = p.z - l.z, facing = Math.max(0, (dx * f.x + dz * f.z) / (Math.hypot(dx, dz) || 1)); b.lens.scale.setScalar((.25 + 1.1 * facing ** 4) * glow); b.lens.material.opacity = glow;
    }
    g.figures.forEach((f, i) => { const h = this.ghost(i); h.body.visible = off > .5 && !g.over; h.body.pose(f, floor(f), R.stride); const age = g.t - f.t; h.u.k.value = .3 + .7 * Math.max(0, 1 - age / V.fade) ** 1.6; h.u.fresh.value = Math.max(0, 1 - age * 2.5); h.u.seed.value = f.t * 7.3 + i; });
    for (let i = g.figures.length; i < this.ghosts.length; i++) if (this.ghosts[i]) this.ghosts[i].body.visible = false;
    this.marks = this.marks.filter(m => { const age = t - m.t, q = g.guards[m.id]; if (age > 1.8 || g.over) { this.scene.remove(m.sprite); return false; } if (q.seen) { m.x = q.x; m.z = q.z; } /* otherwise it stays where the voice came from */ m.sprite.position.set(m.x, floor(m) + 2.3 + Math.min(age, .2), m.z); const d = Math.hypot(m.x - p.x, m.z - p.z); m.sprite.scale.setScalar(Math.max(.6, d * .07) * Math.min(1, age * 9)); m.sprite.material.opacity = Math.min(1, (1.8 - age) * 3); return true; });

    this.flash.intensity = g.flash ? 90 : 0; if (g.flash) this.flash.position.set(g.flash.x, g.flash.y, g.flash.z);
    const t2 = this.rap, away = t2 < .1 ? .035 * Math.abs(Math.sin(t2 / .08 * Math.PI)) : .035 + (t2 - .1) * (t2 - .1) * 6, sway = Math.sin(p.walked / R.stride * Math.PI);
    this.gun.position.set(.27 + sway * .003, -.2 - Math.abs(sway) * .004, -.68 + this.kick * .06); this.gun.rotation.set(this.kick * .5, .07, 0);
    this.fist.position.set(.205 - away, -.18 - away * .5, -.74); this.fist.visible = g.dark && !g.over && away < .8;
    this.gun.visible = g.dark && !g.over; this.frontLight.intensity = .45 + 2 * on + (p.inLight ? 1.6 : 0) + (g.flash ? 3 : 0);

    this.camera.position.set(p.x, p.y + p.eye, p.z); this.camera.rotation.set(p.pitch, p.yaw, 0);
    this.renderer.toneMappingExposure = 1; this.renderer.clear(); this.renderer.render(this.scene, this.camera); this.renderer.clearDepth(); this.renderer.render(this.front, this.frontCam);
  }
  // where a point lands on screen, in CSS pixels
  project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.camera); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); this.renderer.setSize(w, h, false); for (const c of [this.camera, this.frontCam]) { c.aspect = w / h; c.updateProjectionMatrix(); } }
}
