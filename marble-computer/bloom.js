// The glow around lit cords. Only the cords are drawn into it, small, with everything in front of them
// cut out, then blurred and laid over the picture. Nothing is drawn while no cord is lit.
import * as THREE from "three";

const quad = "varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const black = new THREE.MeshBasicMaterial({ color: 0 });
const SCALE = 3;   // the glow's picture is this much smaller

class Bloom {
  constructor() {
    const opts = { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter };
    this.lit = new THREE.WebGLRenderTarget(4, 4, { ...opts, samples: 4 });
    this.a = new THREE.WebGLRenderTarget(4, 4, { ...opts, depthBuffer: false });
    this.b = this.a.clone();
    this.blur = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: quad, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 at; uniform sampler2D map; uniform vec2 dir;
        void main(){ vec3 c = texture2D(map, at).rgb * .1621; float w[7] = float[7](.1480, .1125, .0713, .0376, .0165, .0061, .0019);
          for (int i = 0; i < 7; i++) { vec2 d = dir * float(i + 1); c += (texture2D(map, at + d).rgb + texture2D(map, at - d).rgb) * w[i]; }
          gl_FragColor = vec4(c, 1.); }`,
    });
    this.lay = new THREE.ShaderMaterial({
      uniforms: { near: { value: null }, wide: { value: null } }, vertexShader: quad, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
      fragmentShader: `varying vec2 at; uniform sampler2D near, wide;
        void main(){ gl_FragColor = vec4(min(vec3(1.), texture2D(near, at).rgb * 0.9 + texture2D(wide, at).rgb * 1.3), 1.); }`,
    });
    this.wide = this.a.clone();
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blur); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    this.eye = new THREE.Camera(); this.size = new THREE.Vector2(); this.color = new THREE.Color();
  }
  pass(r, mat, target) { this.mesh.material = mat; r.setRenderTarget(target); r.render(this.scene, this.eye); }
  soften(r, from, to, px) {
    const u = this.blur.uniforms, { width: w, height: h } = this.a;
    u.map.value = from.texture; u.dir.value.set(px / w, 0); this.pass(r, this.blur, this.b);
    u.map.value = this.b.texture; u.dir.value.set(0, px / h); this.pass(r, this.blur, to);
  }
  // `cell` is how many pixels a cell is on the screen, so the glow is the same size next to the machine at any zoom
  draw(r, world, camera, cell) {
    r.getDrawingBufferSize(this.size);
    const w = Math.ceil(this.size.x / SCALE), h = Math.ceil(this.size.y / SCALE);
    for (const t of [this.lit, this.a, this.b, this.wide]) if (t.width !== w || t.height !== h) t.setSize(w, h);
    const alpha = r.getClearAlpha(), auto = r.autoClear, shadow = r.shadowMap.autoUpdate, layers = camera.layers.mask, back = world.scene.background;
    world.scene.background = null;   // it would be painted into the glow, and light up the whole room
    r.getClearColor(this.color); r.setClearColor(0, 1); r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.lit); r.clear(); r.autoClear = false;
    // everything solid, in black, then the cords
    camera.layers.set(1); world.scene.overrideMaterial = black; r.render(world.scene, camera); world.scene.overrideMaterial = null;
    world.only.value = 1; camera.layers.set(3); r.render(world.scene, camera); world.only.value = 0;
    camera.layers.mask = layers; r.autoClear = true; world.scene.background = back;
    const px = Math.min(2, Math.max(0.4, cell * 0.018 / SCALE));
    this.soften(r, this.lit, this.a, px); this.soften(r, this.a, this.wide, px * 2);
    this.lay.uniforms.near.value = this.a.texture; this.lay.uniforms.wide.value = this.wide.texture;
    r.autoClear = false; this.pass(r, this.lay, null);
    r.autoClear = auto; r.shadowMap.autoUpdate = shadow; r.setClearColor(this.color, alpha);
  }
}
const blooms = new WeakMap();
export function bloom(renderer, world, camera, cell) {
  if (!blooms.has(renderer)) blooms.set(renderer, new Bloom());
  blooms.get(renderer).draw(renderer, world, camera, cell);
}
