import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import {
  parseExpr, backPlaneF, backPlaneText, convergenceDepth, normalizedLens, compileLens, planeRatio, fitScreenH,
  sensorSpreadToLens, lensToSensorSpread,
  LUT, lutDepth, sampleLens, PRESETS, linearS, NEAR,
} from "./lens.mjs";
import { drawDiagram, lutFn } from "./diagram.mjs";
import { drawRenderDemo, EYE_LENS, SENSOR_LENS, RENDER_PIXELS } from "./render-demo.mjs";
import { drawAbout3D, FUNCTIONS, FUNCTION_PERIOD, sensorSweep, setEngine } from "./about3d.mjs";
import { SCENE3, axes } from "./render3d.mjs";
import { drawGraphDemo, GRAPHS } from "./graph-demo.mjs";
import { PHYS, COURSE, TOWER } from "./course.mjs";
import { PLACES } from "./places.mjs";
import { first, store, slowPlaces } from "./first.mjs";

// Under ?background the shared lib removes the panel, so its controls aren't in the page. The
// code that drives them still runs, on stand-ins that nobody sees.
const standIns = new Map();
const $ = (id) => document.getElementById(id) ?? standIns.get(id) ??
  standIns.set(id, document.createElement(id === "diagram" ? "canvas" : "input")).get(id);
const isBg = new URLSearchParams(location.search).has("background");

/* =====================================================================
 * renderer
 * ===================================================================== */
const canvas = $("c");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  if (!renderer.capabilities.isWebGL2) throw new Error("no webgl2");
} catch (e) {
  $("nogl").style.display = "grid";
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
// The camera object only supplies the view matrix. Projection happens in the lens shader.
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, LUT.zMax);
const FOV = 60 * Math.PI / 180;

/* =====================================================================
 * the lens, on the GPU
 * Every material gets its projection replaced: a point at view-space (x, y, -z) lands at
 * x / (hx * gx(z)), y / (hy * gy(z)), where g is the normalized lens read from a lookup table.
 * The clip-space w is gy(z), so the GPU's own clipping drops whatever no ray reaches (g <= 0),
 * and for the back-plane family this is an exact projective map.
 * ===================================================================== */
const lutData = new Float32Array(LUT.N * 4);   // RGBA: gx, gy, unused, unused
const lutTex = new THREE.DataTexture(lutData, LUT.N, 1, THREE.RGBAFormat, THREE.FloatType);
lutTex.minFilter = lutTex.magFilter = THREE.NearestFilter;
lutTex.needsUpdate = true;

const FAR = LUT.zMax;
const lensUniforms = {
  lensLUT: { value: lutTex },
  lensHalf: { value: new THREE.Vector2(1, 1) },
  lensRange: { value: new THREE.Vector4(NEAR, FAR, LUT.a0, LUT.a1) },
  lensC: { value: LUT.C },
  lensOn: { value: 1 },   // 0 while drawing the side view: an ordinary perspective camera
  // the angle lenses: x = 0 off, 1 lat-long, 2 fisheye; y and z = half the view's angular width
  // and height (radians)
  lensSphere: { value: new THREE.Vector3(0, 1, 1) },
  // Switching kinds of lens bends the picture from one to the other. lensW is how much of each kind
  // is in the lens (the f(z) lens in the table, lat-long, fisheye), adding up to 1; a switch slides
  // it from whatever mix is on screen to all of the new kind, so a switch mid-bend starts from
  // what you see (see LENS_MIX). lensLL and lensFE are the lat-long's and the fisheye's half width and height.
  lensW: { value: new THREE.Vector3(1, 0, 0) },
  lensLL: { value: new THREE.Vector2(1, 1) },
  lensFE: { value: new THREE.Vector2(1, 1) },
  lensLine: { value: new THREE.Vector4(0, 1, 1, 0) }, // a straight lens: g = x + y z, and the depth z w + y (see lineLens)
  lensFar: { value: new THREE.Vector2(0, 0) }, // how much wider the f(z) lens gets per meter, very far out (the sky)
};

// Partway between kinds of lens. The two angle lenses both put a direction somewhere on the picture,
// so partway between them it's partway between the two spots (lensAngle). To mix in an f(z) lens,
// think of it as "divide by how far the view reaches": a point x meters to the side lands at
// x / reach, and an f(z) lens's reach is half the view times g(z). An angle lens has a reach at every
// point too (x over where it lands), so the lens partway between has a reach partway between theirs.
// That is also what slides between two f(z) lenses. Points behind you start past the edge of the
// picture and come in from there.
// v is a point from your eye (x right, y up, -z ahead); flatReach the f(z) lens's reach there.
const LENS_MIX = /* glsl */`
vec2 lensAngle(vec3 v) {
  float s = length(v.xy), m = -v.z;
  vec2 q = vec2(0.0);
  if (lensW.y > 0.0) q += lensW.y * vec2(atan(v.x, m), atan(v.y, length(v.xz))) / lensLL;
  if (lensW.z > 0.0 && s > 0.0) q += lensW.z * v.xy * (atan(s, m) / s) / lensFE;
  return q / (lensW.y + lensW.z);
}
vec2 lensReach(vec3 v, vec2 flatReach) {
  float s = length(v.xy), r = length(v), m = -v.z;
  vec2 at = lensAngle(v);
  // right in the middle that's 0 over 0: how fast the picture moves there instead
  float ahead = max(m, 1e-3 * r), fish = s < 1e-5 * r ? 1.0 / ahead : atan(s, m) / s;
  vec2 mid = (lensW.y + lensW.z) / (lensW.y / (lensLL * vec2(ahead, max(length(v.xz), 1e-3 * r))) + lensW.z * fish / lensFE);
  vec2 q = vec2(abs(at.x) < 1e-4 ? mid.x : v.x / at.x, abs(at.y) < 1e-4 ? mid.y : v.y / at.y);
  return lensW.x * flatReach + (1.0 - lensW.x) * q;
}`;
// The same lens the other way around: which direction a pixel looks, very far out. There's no
// formula for it partway between two lenses, so it starts from a mix of the two lenses' own answers
// and closes in on the direction that lands on this pixel (Newton's method; five steps get within a
// pixel). p is the direction as a fisheye picture has it: angle from straight ahead, which way it leans.
const LENS_UNMIX = /* glsl */`
uniform vec3 lensW;
uniform vec2 lensLL, lensFE, lensFar, lensHalf;
${LENS_MIX}
vec3 fishDir(vec2 p) { float a = length(p); return vec3(a < 1e-6 ? p : p * (sin(a) / a), -cos(a)); }
vec2 fishOf(vec3 d) { float s = length(d.xy); return s < 1e-7 ? vec2(0.0) : d.xy * (atan(s, -d.z) / s); }
vec2 unmixMiss(vec2 p, vec2 ndc) {
  vec3 d = fishDir(p);
  if (lensW.x <= 0.0) return lensAngle(d) - ndc;
  return d.xy - ndc * lensReach(d, -d.z * lensHalf * lensFar);
}
vec3 unmix(vec2 ndc) {
  vec2 p = lensW.x * fishOf(vec3(ndc * lensHalf * lensFar, -1.0)) + lensW.z * ndc * lensFE;
  vec2 ll = ndc * lensLL;
  if (lensW.y > 0.0) p += lensW.y * fishOf(vec3(cos(ll.y) * sin(ll.x), sin(ll.y), -cos(ll.y) * cos(ll.x)));
  for (int i = 0; i < 5; i++) {
    vec2 e = unmixMiss(p, ndc);
    vec2 a = (unmixMiss(p + vec2(1e-3, 0.0), ndc) - e) * 1e3, b = (unmixMiss(p + vec2(0.0, 1e-3), ndc) - e) * 1e3;
    float det = a.x * b.y - b.x * a.y;
    if (abs(det) < 1e-9) break;
    vec2 st = vec2(b.y * e.x - b.x * e.y, a.x * e.y - a.y * e.x) / det;
    p -= st * min(1.0, 0.5 / max(length(st), 1e-9));
  }
  return fishDir(p);
}`;

const LENS_PARS = /* glsl */`
uniform sampler2D lensLUT;
uniform vec2 lensHalf;
uniform vec4 lensRange;   // near, far, asinh(zMin/C), asinh(zMax/C)
uniform float lensC;
uniform float lensOn;
uniform vec3 lensSphere, lensW;
uniform vec2 lensLL, lensFE, lensFar;
${LENS_MIX}
varying float vLensDepth;
varying vec2 vLensSign;
varying vec4 vLensDir;
varying vec2 vLensP;
// the fisheye: a direction's angle from straight ahead is its distance from the middle of the
// picture, the same number of degrees per pixel everywhere, in the direction it leans
vec2 fishAngles(vec3 d) {
  float r = length(d), s = length(d.xy);
  float a = acos(clamp(-d.z / r, -1.0, 1.0));
  return s < 1e-7 * r ? vec2(0.0) : d.xy * (a / s);
}
vec2 lensG(float z) {
  float t = (asinh(z / lensC) - lensRange.z) / (lensRange.w - lensRange.z);
  float fi = clamp(t, 0.0, 1.0) * ${(LUT.N - 1).toFixed(1)};
  int i0 = int(floor(fi));
  int i1 = min(i0 + 1, ${LUT.N - 1});
  vec2 a = texelFetch(lensLUT, ivec2(i0, 0), 0).rg;
  vec2 b = texelFetch(lensLUT, ivec2(i1, 0), 0).rg;
  return mix(a, b, fract(fi));
}
vec4 lensOne(vec4 mv, vec3 sph) {
  vLensDir = vec4(0.0); vLensP = vec2(0.0);
  if (lensOn < 0.5) { vLensDepth = -1.0; vLensSign = vec2(1.0); return projectionMatrix * mv; }
  if (sph.x > 1.5) {
    float r = length(mv.xyz);
    vLensSign = vec2(1.0);
    if (r < lensRange.x) return vec4(0.0, 0.0, 2.0, 1.0);
    vec2 p = fishAngles(mv.xyz);
    vLensDir = vec4(mv.xyz, atan(mv.x, -mv.z)); vLensP = p;
    vLensDepth = (r - lensRange.x) / (lensRange.y - lensRange.x);
    return vec4(p.x / sph.y, p.y / sph.z, 2.0 * vLensDepth - 1.0, 1.0);
  }
  if (sph.x > 0.5) {
    // The screen is a latitude-longitude rectangle on a sphere around the eye: across the picture
    // is the direction's longitude (left-right angle), up the picture its latitude (elevation).
    float r = length(mv.xyz);
    vLensSign = vec2(1.0);
    if (r < lensRange.x) return vec4(0.0, 0.0, 2.0, 1.0);
    vec3 d = mv.xyz;
    float lon = atan(d.x, -d.z), lat = asin(clamp(d.y / r, -1.0, 1.0));
    vLensDir = vec4(d, lon); vLensP = fishAngles(d);
    vLensDepth = (r - lensRange.x) / (lensRange.y - lensRange.x);
    return vec4(lon / sph.y, lat / sph.z, 2.0 * vLensDepth - 1.0, 1.0);
  }
  float z = -mv.z;
  if (z < lensRange.x) {
    // Behind the eye plane. The card clips a triangle where clip z + w crosses zero, and finds
    // that point by straight-line blending between its corners. With w = g(z) going negative
    // behind the eye, a corner back there passed the test and the cut landed near w = 0, which
    // smeared triangles across the whole screen. So back here w stays at its value on the eye
    // plane, and z + w is negative in proportion to how far behind the corner is.
    vec2 g0 = lensG(lensRange.x);
    float w0 = max(abs(g0.y), 1e-4), s0 = g0.y < 0.0 ? -1.0 : 1.0;
    vLensDepth = 0.0;
    vLensSign = vec2(g0.x < 0.0 ? -1.0 : 1.0, s0);
    return vec4(mv.x / lensHalf.x * (w0 / g0.x), s0 * mv.y / lensHalf.y, -w0 * (1.0 + (lensRange.x - z)), w0);
  }
  vec2 g = lensG(z);
  // Where f goes negative the rays have crossed (converging lenses, past the point where they
  // meet): they keep going, out the other side, so the picture there is upside down and mirrored,
  // like a pinhole camera's. The GPU needs w > 0, so w = |f| and the sign goes on x and y instead.
  float w = abs(g.y), sy = g.y < 0.0 ? -1.0 : 1.0;
  float zl = 2.0 * (z - lensRange.x) / (lensRange.y - lensRange.x) - 1.0;
  vLensDepth = (z - lensRange.x) / (lensRange.y - lensRange.x);
  // Right around a crossing everything is blown up past the edges of the picture (more than 25×
  // the screen), so it's dropped: drawing it would only paint a few huge smeared triangles.
  // A triangle with corners on both sides of the crossing has no picture as one triangle: its
  // edges run out through infinity and back, but the card would draw them straight across the
  // screen. Its corners carry different signs, so the blend between them isn't ±1 inside it, and
  // the fragment shader drops it.
  vLensSign = vec2(g.x < 0.0 ? -1.0 : 1.0, sy);
  // (far off a small g is only a lens like 1/(z + 5) closing in, with nothing crossed)
  float least = z < 60.0 ? 0.04 : 0.004;
  if (w < least || abs(g.x) < least) { vLensSign = vec2(0.0); return vec4(0.0, 0.0, 2.0, 1.0); }
  return vec4(mv.x / lensHalf.x * (w / g.x), sy * mv.y / lensHalf.y, zl * w, w);
}
// the lens on screen: one kind, or partway between them (see LENS_MIX)
vec4 lensProject(vec4 mv) {
  if (lensOn < 0.5) return lensOne(mv, vec3(0.0, 1.0, 1.0));
  if (lensW.x >= 1.0) return lensOne(mv, vec3(0.0, 1.0, 1.0));
  if (lensW.y >= 1.0) return lensOne(mv, vec3(1.0, lensLL));
  if (lensW.z >= 1.0) return lensOne(mv, vec3(2.0, lensFE));
  float r = length(mv.xyz), z = -mv.z;
  bool front = z >= lensRange.x;
  if (lensW.x <= 0.0 && r >= lensRange.x) { // between the two angle lenses
    vLensSign = vec2(1.0);
    vLensDir = vec4(mv.xyz, atan(mv.x, z)); vLensP = fishAngles(mv.xyz);
    vLensDepth = (r - lensRange.x) / (lensRange.y - lensRange.x);
    return vec4(lensAngle(mv.xyz), 2.0 * vLensDepth - 1.0, 1.0);
  }
  vec2 q = lensReach(mv.xyz, front ? lensHalf * lensG(z) : z * lensHalf * lensFar);
  vec2 least = (r < 60.0 ? 0.04 : 0.004) * lensHalf;
  vLensDir = vec4(mv.xyz, atan(mv.x, z)); vLensP = fishAngles(mv.xyz);
  vLensDepth = (r - lensRange.x) / (lensRange.y - lensRange.x);
  // too close, or behind you and not in the picture yet
  if (r < lensRange.x || any(lessThan(front ? abs(q) : q, least))) { vLensSign = vec2(0.0); return vec4(0.0, 0.0, 2.0, 1.0); }
  vLensSign = vec2(q.x < 0.0 ? -1.0 : 1.0, q.y < 0.0 ? -1.0 : 1.0); // (crossed rays: see lensOne)
  float w = abs(q.y);
  return vec4(mv.x * (w / q.x), vLensSign.y * mv.y, (2.0 * vLensDepth - 1.0) * w, w);
}
`;

// Each place brings its own shader code (see worlds/): its sky, its haze and its ground, as functions
// of a direction or a spot. The far haze takes the sky's color below the horizon and is complete
// before the ground ends 4 km out, so no edge shows, from the ground or from high up.
const linHex = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const NO_HAZE = "vec3 wHaze(vec3 d) { return vec3(0.0); } float wHazeAmt(vec3 p, vec3 eye) { return 0.0; }"; // the About's little scene
// A straight f(z) (perspective, orthographic and everything between) is an ordinary projection the
// card can do by itself. The full version above writes each pixel's depth in the shader, and then the
// card has to paint every surface, hidden or not. This one leaves depth to the card, which skips what's
// hidden, so a long row of gates costs about as much as the first one. See lineLens for when it's used.
function lensifyLine(sh, glsl) {
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\nuniform float lensOn;\nuniform vec2 lensHalf;\nuniform vec4 lensLine;\nvarying vec3 vHazeW;")
    .replace("#include <project_vertex>",
      "vec4 pvHw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\npvHw = instanceMatrix * pvHw;\n#endif\nvHazeW = (modelMatrix * pvHw).xyz;\n" +
      THREE.ShaderChunk.project_vertex.replace("gl_Position = projectionMatrix * mvPosition;",
        "gl_Position = lensOn < 0.5 ? projectionMatrix * mvPosition : vec4(mvPosition.xy / lensHalf, lensLine.w - lensLine.z * mvPosition.z, lensLine.x - lensLine.y * mvPosition.z);"));
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vHazeW;\n" + glsl)
    .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n" + FAR_HAZE);
}
// the far haze (see worlds/), after the color space conversion so it converts too
const FAR_HAZE = "gl_FragColor.rgb = mix(gl_FragColor.rgb, sRGBTransferOETF(vec4(wHaze(normalize(vHazeW - cameraPosition)), 1.0)).rgb, wHazeAmt(vHazeW, cameraPosition));\n";
function lensify(mat, extra, uniforms = lensUniforms, glsl = NO_HAZE, id = "") {
  // three.js caches compiled programs by onBeforeCompile's source text, which is the same for
  // every material here, so materials with extra shader code need their own key
  mat.customProgramCacheKey = () => `lens:${id}:` + (extra ? extra.toString() : "");
  mat.onBeforeCompile = function (sh) { // (this: the material, or its plain twin)
    Object.assign(sh.uniforms, uniforms);
    if (this.defines?.PV_LINE) { lensifyLine(sh, glsl); if (extra) extra(sh); return; }
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\n" + LENS_PARS + "varying vec3 vHazeW;")
      .replace("#include <project_vertex>",
        "vec4 pvHw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\npvHw = instanceMatrix * pvHw;\n#endif\nvHazeW = (modelMatrix * pvHw).xyz;\n" +
        THREE.ShaderChunk.project_vertex.replace(
          "gl_Position = projectionMatrix * mvPosition;", "gl_Position = lensProject(mvPosition);"));
    if (this.defines?.PV_PLAIN) {
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vHazeW;\n" + glsl)
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n" + FAR_HAZE);
      if (extra) extra(sh);
      return;
    }
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vLensDepth;\nvarying vec2 vLensSign;\nvarying vec4 vLensDir;\nvarying vec2 vLensP;\nuniform vec3 lensW;\nvarying vec3 vHazeW;\n" + glsl)
      .replace("void main() {", "void main() {\nif (min(abs(vLensSign.x), abs(vLensSign.y)) < 0.999) discard;\n"
        // On the sphere a triangle is drawn straight between its corners, which is only right when
        // it covers a small patch of longitude. One straddling the seam straight behind you (its
        // longitudes jump from +180° to -180°) would be drawn across the whole picture, and ones
        // right below or above you wrap around the pole. Where the drawn direction is off from the
        // true one by more than about 3°, drop it: the flat ground painted behind shows instead.
        // The fisheye has one such spot, straight behind you, where every direction around the
        // edge of a 360° picture meets; the same test drops the triangles there.
        // (while blending between two lenses, each angle lens in the blend checks its own)
        + "bool pvFish = lensW.z > 0.001, pvLL = lensW.y > 0.001;"
        + "if (pvFish && vLensDepth > -0.5) { vec3 dd = vLensDir.xyz; float sd = length(dd.xy);"
        + " float ad = acos(clamp(-dd.z / length(dd), -1.0, 1.0));"
        + " vec2 pd = sd < 1e-7 ? vec2(0.0) : dd.xy * (ad / sd);"
        + " if (length(pd - vLensP) > 0.06) discard; }"
        + "if (pvLL && vLensDepth > -0.5) { vec3 dd = normalize(vLensDir.xyz);"
        + " if (abs(atan(dd.x, -dd.z) - vLensDir.w) * max(length(dd.xz), 0.05) > 0.06) discard; }")
      .replace("#include <dithering_fragment>",
        "#include <dithering_fragment>\n"
        + FAR_HAZE
        + "gl_FragDepth = vLensDepth < -0.5 ? gl_FragCoord.z : clamp(vLensDepth, 0.0, 1.0);");
    if (extra) extra(sh);
  };
  return mat;
}

const RAIL_H = 0.17;   // how far the rails stand above the ties you walk on (worlds/tracks.mjs), the tallest thing underfoot in any place
const EYE = 1.65;     // your eye, above whatever you stand on

// how much wider the lens on screen has gotten z meters away than it is up close, before the spread:
// 1 for orthographic, far below 1 for reverse, big for a normal camera
function lensWidth(z) {
  const i = Math.round((Math.asinh(z / LUT.C) - LUT.a0) / (LUT.a1 - LUT.a0) * (LUT.N - 1)), w = lensUniforms.lensW.value.x;
  return w * Math.min(Math.abs(lutData[4 * i]), Math.abs(lutData[4 * i + 1])) + (1 - w) * z;
}

/* =====================================================================
 * lens state (what the panel edits)
 * ===================================================================== */
const state = {
  // The lens is normalized at a reference distance D, and H is half the view's height there. The
  // panel shows a straight-ray lens as a sensor and a spread instead (sensorSpread); the picture
  // doesn't depend on D. A 2.8 m view (and sensor, for orthographic) centered on your eye ends
  // 8 cm above the rail tops. With D = 2.42 a normal camera sees 60°.
  D: 2.42,
  H: 1.4,
  Hasked: 1.4,    // the size asked for; H is smaller when a lens's sensor would reach the rails (fitScreen)
  split: false,
  active: "x",    // which field the presets and slider apply to when split
  x: { src: "z", s: 0 },   // s is the back-plane size, or null when the lens isn't in that family
  y: { src: "z", s: 0 },
  // the lat-long sphere lens, which isn't a divide-by-f(z) lens: when on, the screen is a patch of
  // a sphere around the eye, aw° wide and ah° tall, R meters out
  // ahFit: the height follows the width so a degree is as tall as it is wide on screen (nothing
  // looks stretched), until you drag the height off that snap
  sphere: false, aw: 160, ah: 90, ahFit: true,
  // fish: with sphere on, the angle lens is a fisheye instead (see fishAngles): fw° across the
  // width, and the height follows at the same degrees per pixel
  fish: false, fw: 240,
};
// what's currently on the GPU, possibly mid-morph between two lenses
const shown = new Float32Array(LUT.N * 2);
let lutVersion = 0; // goes up when the lens on screen changes
// How wide the f(z) lens looks at the sky (H·g(z) / z very far out, across and up). While lenses
// change, the sky slides by angle: 1.1^z reaches so wide out there that even a trace of it in the
// mix would throw the whole sky away in the first frame.
const farShown = [0, 0];
const farOf = (samples, H) => [0, 1].map((k) => H * lutFn(samples, k)(SKY_R) / SKY_R);
let morph = null; // { from: Float32Array, to: Float32Array, t0, dur }

function axisFn(ax) {
  const a = state[ax];
  if (a.s != null) return backPlaneF(a.s, state.D);
  return parseExpr(a.src);
}
// back-plane size of an axis: from the slider, or recognized from a typed straight line
function effS(ax) {
  const a = state[ax];
  if (a.s != null) return a.s;
  try { return linearS(parseExpr(a.src), state.D); } catch { return null; }
}
function targetSamples() {
  const gx = normalizedLens(axisFn("x"), state.D);
  const gy = normalizedLens(axisFn(state.split ? "y" : "x"), state.D);
  if (!gx || !gy) return null;
  return sampleLens(gx, gy, undefined, NEAR);
}
function uploadShown() {
  for (let i = 0; i < LUT.N; i++) {
    lutData[4 * i] = shown[2 * i];
    lutData[4 * i + 1] = shown[2 * i + 1];
  }
  lutTex.needsUpdate = true; lutVersion++;
}
// the view's half height on screen, sliding with the lens while it morphs (state.H is where it's going)
let shownH = 1.4;
function applyLens(animate) {
  const t = targetSamples();
  if (!t) return;
  if (animate) {
    morph = { from: shown.slice(), to: t, fromH: shownH, toH: state.H, fromFar: farShown.slice(), toFar: farOf(t, state.H), t0: performance.now(), dur: MORPH_MS };
  } else {
    morph = null;
    shown.set(t); shownH = state.H;
    farShown.splice(0, 2, ...farOf(t, state.H));
    uploadShown();
  }
}
const easeInOut = (u) => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const MORPH_MS = 900;
function stepMorph(now) {
  if (!morph) return false;
  const u = Math.min(1, (now - morph.t0) / morph.dur);
  const k = easeInOut(u);
  // What slides is each ray's height at each distance, H·g(z) (Mike: switching between "ortho x,
  // persp y" and "reverse" jumped, because the view's height H changed at once while only g slid)
  const { from, to, fromH, toH } = morph;
  shownH = fromH + (toH - fromH) * k;
  for (let i = 0; i < shown.length; i++) shown[i] = (from[i] * fromH * (1 - k) + to[i] * toH * k) / shownH;
  for (const i of [0, 1]) farShown[i] = u >= 1 ? morph.toFar[i] : Math.tan(Math.atan(morph.fromFar[i]) * (1 - k) + Math.atan(morph.toFar[i]) * k);
  uploadShown();
  if (u >= 1) morph = null;
  return true;
}

/* =====================================================================
 * the places
 * Each one is a module in worlds/ that builds itself into its own group, loaded when it's first
 * shown and kept after that. Everything is cut into small pieces so curved lenses bend edges
 * smoothly: every lens but the normal camera bends straight edges, and the graphics card cuts
 * triangles at the eye plane as if edges stayed straight. A long triangle that crosses the eye
 * plane gets cut in the wrong place and smears across the screen, so pieces are about half a meter.
 * ===================================================================== */
const fine = (geo, edge = 0.5) => new TessellateModifier(edge, 12).modify(geo);

// ground: a grid that follows you, dense near you and coarse far away (sinh-spaced rows), painted
// per pixel in world space so nothing on it swims.
const groundGeo = (() => {
  const n = 320, c = 3, A = Math.asinh(4000 / c);
  const g = new THREE.PlaneGeometry(2, 2, n, n);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, c * Math.sinh(p.getX(i) * A));
    p.setZ(i, c * Math.sinh(p.getZ(i) * A));
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
})();
// The sky and the earth fill the screen with one big triangle. Two triangles making a rectangle meet
// along the screen's diagonal, and on some graphics cards that showed as a thin line across the sky.
const skyGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
function makeWorld(id, look) {
  const group = new THREE.Group(), colliders = []; // { min: Vector3, max: Vector3 }
  const w = { id, look, group, mats: new Set(), seen: 0, meshes: [] };
  const lens = (mat, extra) => { w.mats.add(mat); return lensify(mat, extra, lensUniforms, look.glsl, id); };
  const groundMat = lens(new THREE.MeshLambertMaterial({ color: 0xffffff }), (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal *= faceDirection;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = wGround(vHazeW.xz);" + (look.water ? "diffuseColor.a = 1.0 - wClear(vHazeW.xz);" : ""))
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.rgb += diffuseColor.rgb * wGlow(vHazeW, vec3(0.0, 1.0, 0.0));");
  });
  // Curved lenses (1/z) bend rays so they come up to the ground from below. The point they hit is
  // still the same patch of ground, so both sides look and light the same.
  groundMat.side = THREE.DoubleSide;
  // a place with water: its ground is see-through by wClear, over reflections built below it
  groundMat.transparent = !!look.water;
  groundMat.forceSinglePass = true; // (three.js would draw a see-through, two-sided surface twice)
  const ground = new THREE.Mesh(groundGeo, groundMat), sky = makeSky(look.glsl), earth = makeEarth(look.glsl);
  ground.receiveShadow = true;
  group.add(ground, sky, earth);
  const follow = look.build({ THREE, scene: group, lensify: lens, colliders, mulberry, COURSE, TOWER, fine, mergeGeometries, renderer, groundGeo, id });
  group.traverse((o) => { o.frustumCulled = false; }); // three.js would cull for its own camera, not the lens
  // blocks that can be skipped when they're out of view
  const blocks = [];
  group.traverse((o) => {
    if (o.userData.ball) blocks.push(o);
  });
  if (!look.water) ground.renderOrder = 8; // it's behind most things, so it goes after them (see nearFirst)
  return Object.assign(w, { colliders, rounds: look.rounds, ground, sky, earth, follow, blocks,
    floorAt: look.floorAt ?? (() => 0), start: new THREE.Vector3(...look.start), sunDir: new THREE.Vector3(...look.sunDir).normalize() });
}
let world = null; // the place you're in

// the sky. It's infinitely far away, so each pixel
// asks the lens where its ray is heading out there (its position at a very far depth) and takes
// the color for that direction. A sphere mesh doesn't work: lenses like z² bend its huge
// triangles into fans with gaps between them.
const SKY_R = 4500;
const skyUniforms = {
  skyG: { value: new THREE.Vector2(1, 1) },     // the lens at SKY_R, x and y
  skyRot: { value: new THREE.Matrix3() },
  lensW: lensUniforms.lensW, lensLL: lensUniforms.lensLL, lensFE: lensUniforms.lensFE,
  lensFar: lensUniforms.lensFar, lensHalf: lensUniforms.lensHalf,
};
// a pixel's direction in the world for the sphere lens (sky and ground backdrop)
const SPHERE_PIX = /* glsl */`
bool fishOut(vec2 ndc, vec3 sph) { return sph.x > 1.5 && length(ndc * sph.yz) > ${Math.PI.toFixed(6)}; }
vec3 spherePix(vec2 ndc, vec3 sph, mat3 rot) {
  if (sph.x > 1.5) { // the fisheye
    vec2 p = ndc * sph.yz;
    float a = length(p);
    vec2 sxy = a < 1e-7 ? vec2(0.0) : p * (sin(a) / a);
    return rot * vec3(sxy, -cos(a));
  }
  float lon = ndc.x * sph.y, lat = ndc.y * sph.z;
  return rot * vec3(cos(lat) * sin(lon), sin(lat), -cos(lat) * cos(lon));
}`;
// The sky's clouds take a lot of noise, far too much to work out again for every pixel of every frame.
// They never move, so on the way into a place its sky is painted once onto the inside of a cube.
// A lens that blows the sky up past what the cube holds still works it out pixel by pixel.
const earthSky = {}; // (handed to earthUniforms below)
const SKY_PX = matchMedia("(pointer: coarse)").matches || devicePixelRatio < 1.5 ? 1024 : 2048;
const skyCube = new THREE.WebGLCubeRenderTarget(SKY_PX, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
skyUniforms.skyCube = earthSky.skyCube = { value: skyCube.texture };
const makeSkyPainter = (glsl) => new THREE.ShaderMaterial({
  uniforms: { face: { value: 0 } }, depthTest: false, depthWrite: false,
  vertexShader: `varying vec2 vNdc; void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */`
    #define SKY_ONCE
    uniform int face;
    varying vec2 vNdc;
    ${glsl}
    void main() {
      vec2 q = vNdc;
      vec3 d = face == 0 ? vec3(1.0, -q.y, -q.x) : face == 1 ? vec3(-1.0, -q.y, q.x) : face == 2 ? vec3(q.x, 1.0, q.y)
        : face == 3 ? vec3(q.x, -1.0, -q.y) : face == 4 ? vec3(q.x, -q.y, 1.0) : vec3(-q.x, -q.y, -1.0);
      gl_FragColor = sRGBTransferOETF(vec4(wSky(normalize(d)), 1.0));
    }`,
});
const painter = new THREE.Mesh(skyGeo), painterScene = new THREE.Scene().add(painter);
painter.frustumCulled = false;
function bakeSky(w) {
  w.painter ??= makeSkyPainter(w.look.glsl);
  painter.material = w.painter;
  skyCube.texture.generateMipmaps = false;
  for (let i = 0; i < 6; i++) {
    if (i === 5) skyCube.texture.generateMipmaps = true; // once, after the last face
    w.painter.uniforms.face.value = i; w.painter.uniformsNeedUpdate = true;
    renderer.setRenderTarget(skyCube, i); renderer.render(painterScene, camera);
  }
  renderer.setRenderTarget(null);
}
// the painted sky, for a place's own code to use too (the sea mirrors it)
const PAINTED = /* glsl */`
#define SKY_PAINTED
uniform samplerCube skyCube;
vec3 wPainted(vec3 d) { vec3 c = texture(skyCube, d, -0.5).rgb; return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`;
const skyMaterial = (glsl, live) => new THREE.ShaderMaterial({
  uniforms: skyUniforms, depthTest: true, depthWrite: false,
  vertexShader: /* glsl */`
    varying vec2 vNdc;
    void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform vec2 skyG;
    uniform mat3 skyRot;
    ${LENS_UNMIX}
    ${SPHERE_PIX}
    ${live ? "" : PAINTED}
    ${glsl}
    varying vec2 vNdc;
    // Two shaders, not an if: a graphics card may work out both sides of one, and the live sky costs
    // more than everything else on screen together (40 ms a frame on an M3 Pro).
    ${live ? "vec3 sky(vec3 d) { return wSky(d); }" : `vec3 sky(vec3 d) {
      vec3 c = wPainted(d);
      #ifdef SKY_STARS
      c += wStars(d) * (1.0 - smoothstep(0.08, 0.2, c.r)); // too fine for the cube, and not in front of the moon or clouds
      #endif
      return c;
    }`}
    void main() {
      vec3 c = wHaze(vec3(0.0, 0.0, -1.0));
      if (lensW.x >= 1.0) {
        if (abs(skyG.x) > 1e-6 && abs(skyG.y) > 1e-6) // (crossed rays come in with g < 0: flipped)
          c = sky(normalize(skyRot * vec3(vNdc * lensHalf * skyG, -${SKY_R.toFixed(1)})));
      } else {
        // an angle lens, or partway to or from one: the sky bends along with everything else
        c = sky(normalize(lensW.y >= 1.0 ? spherePix(vNdc, vec3(1.0, lensLL), skyRot)
          : lensW.z >= 1.0 ? spherePix(vNdc, vec3(2.0, lensFE), skyRot) : skyRot * unmix(vNdc)));
        // a fisheye pixel more than 180° from straight ahead has no direction of its own (it would
        // show the world a second time), so it's the page's dark instead
        if (fishOut(vNdc, vec3(2.0, lensFE))) c = mix(c, ${linHex(0x14161a)}, smoothstep(0.5, 1.0, lensW.z));
      }
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});
const makeSky = (glsl) => { const m = behind(skyMaterial(glsl, false), 9); m.userData = { painted: m.material, live: skyMaterial(glsl, true) }; return m; };
// drawn after everything solid, so only the pixels nothing else covers are painted
const behind = (mat, order) => { const m = new THREE.Mesh(skyGeo, mat); m.renderOrder = order; return m; };
// The earth is solid. Every lens sends its rays out from your eye (a point for a normal camera,
// a plane the size of the screen for orthographic), always centered on your eye so the eye is in
// the same place for every lens. Rays that start below the ground are inside the earth, so they
// see the ground and nothing beyond it. Which patch of ground: the one where the ray's line
// crosses the surface, the same rule as for every ray that starts above it, so the ground (paving,
// track bed and all) runs on unbroken. A ray running level never crosses it: the ground's own cut.
const earthUniforms = {
  skyCube: earthSky.skyCube,
  earthG: { value: new THREE.Vector2(0, 0) },   // the lens at the eye plane, x and y
  earthDG: { value: new THREE.Vector2(0, 0) },  // and how fast it changes with depth there
  earthWorld: { value: new THREE.Matrix4() },
  lensW: lensUniforms.lensW, lensLL: lensUniforms.lensLL, lensFE: lensUniforms.lensFE,
  lensFar: lensUniforms.lensFar, lensHalf: lensUniforms.lensHalf,
};
const earthMaterial = (glsl) => new THREE.ShaderMaterial({
  uniforms: earthUniforms, depthTest: true, depthWrite: true,
  vertexShader: /* glsl */`
    varying vec2 vNdc;
    void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform vec2 earthG, earthDG;
    uniform mat4 earthWorld;
    ${LENS_UNMIX}
    ${SPHERE_PIX}
    ${PAINTED}
    ${glsl}
    varying vec2 vNdc;
    void main() {
      // Partway between kinds of lens the rays start partway between their starts.
      vec4 start = earthWorld * vec4(lensW.x * vNdc * lensHalf * earthG, -${NEAR.toFixed(3)}, 1.0);
      vec3 far = vec3(0.0); // where the pixel looks, far out
      if (lensW.x < 1.0) far = lensW.y >= 1.0 ? spherePix(vNdc, vec3(1.0, lensLL), mat3(1.0))
        : lensW.z >= 1.0 ? spherePix(vNdc, vec3(2.0, lensFE), mat3(1.0)) : unmix(vNdc);
      // a hair above the surface counts, so no sliver shows where the real surface is clipped
      if (start.y >= wFloorY(start.xyz) + 0.02) {
        // An angle lens's rays all start at your eye, above the ground. There the earth is only a
        // backdrop: the ground painted flat, behind everything, filling the spots right below you
        // and straight behind you that the sphere can't draw as triangles.
        if (lensW.x >= 1.0) discard;
        vec3 sd = mat3(earthWorld) * far;
        if (sd.y > -1e-4 || (lensW.z >= 1.0 && fishOut(vNdc, vec3(2.0, lensFE)))) discard;
        vec4 eye = earthWorld * vec4(0.0, 0.0, 0.0, 1.0);
        vec2 q;
        vec3 k = wBackdrop(eye.xyz, sd, q);
        k = mix(k, wHaze(normalize(sd)), wHazeAmt(vec3(q.x, 0.0, q.y), eye.xyz));
        gl_FragColor = vec4(k, 1.0);
        #include <colorspace_fragment>
        gl_FragDepth = 1.0;
        return;
      }
      vec2 lean = vNdc * lensHalf * earthDG;
      if (lensW.x < 1.0) lean = lensW.x * (lean - vNdc * lensHalf * lensFar) + far.xy / max(-far.z, 0.05);
      vec3 dir = mat3(earthWorld) * vec3(lean, -1.0);
      wRay = normalize(dir);
      vec3 c = abs(dir.y) < 1e-5 ? wCut(start.xyz) : wPlan(start.xz - dir.xz * (start.y / dir.y));
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
      gl_FragDepth = 0.0;
    }`,
});
// When every ray starts above the ground it's only ever a backdrop, so it can leave depth alone, and
// then the card paints it only where nothing stands in front. `part`: partway between kinds of lens.
const backdropMaterial = (glsl, part) => new THREE.ShaderMaterial({
  uniforms: earthUniforms, depthTest: true, depthWrite: false,
  vertexShader: `varying vec2 vNdc; void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform mat4 earthWorld;
    ${part ? LENS_UNMIX : "uniform vec3 lensW; uniform vec2 lensLL, lensFE;"}
    ${SPHERE_PIX}
    ${PAINTED}
    ${glsl}
    varying vec2 vNdc;
    void main() {
      ${part ? "vec3 sd = mat3(earthWorld) * unmix(vNdc);" : `vec3 sph = lensW.y >= 1.0 ? vec3(1.0, lensLL) : vec3(2.0, lensFE), sd = spherePix(vNdc, sph, mat3(earthWorld));
      if (fishOut(vNdc, sph)) discard;`}
      if (sd.y > -1e-4) discard;
      vec3 eye = earthWorld[3].xyz;
      vec2 q;
      vec3 k = wBackdrop(eye, sd, q);
      k = mix(k, wHaze(normalize(sd)), wHazeAmt(vec3(q.x, 0.0, q.y), eye));
      gl_FragColor = vec4(k, 1.0);
      #include <colorspace_fragment>
    }`,
});
const makeEarth = (glsl) => { const m = behind(earthMaterial(glsl), 10); m.userData = { full: m.material, backdrop: backdropMaterial(glsl, false), part: backdropMaterial(glsl, true) }; return m; };
// Which of these the lens on screen needs.
function pickBackground() {
  const { sky, earth } = world, half = lensUniforms.lensHalf.value, g = earthUniforms.earthG.value;
  // The live sky is for zooming in by hand: when the picture is a good few of the cube's pixels tall,
  // but blown up. Lenses like log look at a speck of sky, which the painted one covers.
  const tall = 2 * Math.atan(Math.abs(half.y * skyUniforms.skyG.value.y)) * SKY_PX / (Math.PI / 2);
  const blown = tall > 40 && tall < 0.5 * renderer.domElement.height;
  sky.material = kindNow === 0 && !morph && blown ? sky.userData.live : sky.userData.painted;
  // A lens whose rays all start above the ground never sees the inside of the earth.
  const W = lensUniforms.lensW.value;
  const m = camera.matrixWorld.elements, x = W.x * half.x * Math.abs(g.x), y = W.x * half.y * Math.abs(g.y);
  const lowest = m[13] - Math.abs(m[1]) * x - Math.abs(m[5]) * y - Math.abs(m[9]) * NEAR;
  const above = lowest > (world.look.water ? 0.45 : 0.03); // (the causeway stands 41 cm above the sea)
  earth.visible = !(W.x >= 1 && above);
  earth.material = !above ? earth.userData.full : W.y >= 1 || W.z >= 1 ? earth.userData.backdrop : earth.userData.part;
}

function updateSky() {
  skyUniforms.skyG.value.set(...farShown.map((f) => THREE.MathUtils.clamp(f * SKY_R / shownH, -1e7, 1e7)));
  const { x: fx, y: fy } = skyUniforms.skyG.value;
  // on the way to or from an angle lens, a very wide one narrows by angle too
  const wx = lensUniforms.lensW.value.x, calm = (g) => {
    const f = Math.max(0, g) * shownH / SKY_R, a = Math.atan(f), most = 0.9;
    return (a > most ? Math.tan(most + (a - most) * wx * wx) : f) / shownH;
  };
  lensUniforms.lensFar.value.set(calm(fx), calm(fy));
  skyUniforms.skyRot.value.setFromMatrix4(camera.matrixWorld);
  const ex = lutFn(shown, 0)(NEAR), ey = lutFn(shown, 1)(NEAR);
  earthUniforms.earthG.value.set(Number.isFinite(ex) ? ex : 0, Number.isFinite(ey) ? ey : 0);
  const dx = (lutFn(shown, 0)(2 * NEAR) - ex) / NEAR, dy = (lutFn(shown, 1)(2 * NEAR) - ey) / NEAR;
  earthUniforms.earthDG.value.set(Number.isFinite(dx) ? dx : 0, Number.isFinite(dy) ? dy : 0);
  earthUniforms.earthWorld.value.copy(camera.matrixWorld);
}

function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* lights */
const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(); // colored by the place (enter)
scene.add(hemi);
sun.castShadow = true;
const SHADOW_HALF = 80, SHADOW_PX = matchMedia("(pointer: coarse)").matches ? 2048 : 4096;
sun.shadow.mapSize.set(SHADOW_PX, SHADOW_PX);
Object.assign(sun.shadow.camera, { left: -SHADOW_HALF, right: SHADOW_HALF, top: SHADOW_HALF, bottom: -SHADOW_HALF, near: 1, far: 400 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);
// Nothing that casts a shadow moves, so the shadows are only drawn again when their box moves. It
// follows you in steps of about 4 m, a whole number of the shadow picture's pixels each way, so
// shadow edges don't crawl.
const shadowBox = { key: "", x: new THREE.Vector3(), y: new THREE.Vector3(), at: new THREE.Vector3() };
function placeSun() {
  const d = world.sunDir, step = 2 * SHADOW_HALF / SHADOW_PX * Math.round(4 / (2 * SHADOW_HALF / SHADOW_PX));
  shadowBox.x.set(0, 1, 0).cross(d).normalize(); shadowBox.y.crossVectors(d, shadowBox.x);
  // centered ahead of where the place runs, or on you when you've gone past everything
  const at = shadowBox.at.set(player.pos.x, 0, player.pos.z - 35);
  const u = Math.round(at.dot(shadowBox.x) / step) * step, v = Math.round(at.dot(shadowBox.y) / step) * step;
  const key = `${world.id},${u.toFixed(2)},${v.toFixed(2)}`;
  if (key === shadowBox.key) return false;
  shadowBox.key = key;
  sun.target.position.copy(d).multiplyScalar(at.dot(d)).addScaledVector(shadowBox.x, u).addScaledVector(shadowBox.y, v);
  sun.position.copy(sun.target.position).addScaledVector(d, 200);
  return true;
}

// No body in the main view, and nothing that casts your shadow: you are only an eye. (A body
// shadow on the ground in front of you read as a third-person camera, Mike 2026-11-19.)

/* =====================================================================
 * moving around
 * ===================================================================== */
const { RADIUS, HEIGHT } = PHYS;
const player = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), onGround: false, air: 0,
  yaw: 0, pitch: 0,
  mode: "walk",
};
const keys = new Set();
let locked = false;

function walkQuat(yaw, pitch, out = new THREE.Quaternion()) {
  return out.setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
}
function setMode(m) {
  if (m === player.mode) return;
  // walking and flying both turn by yaw and pitch only, so up in the world is always up on the
  // screen (Mike, 2026-11-19): switching modes never changes where you look
  player.vel.set(0, 0, 0);
  player.mode = m;
  $("jump").textContent = m === "walk" ? "jump" : "up";
  $("down").hidden = m === "walk";
  $("jump").classList.toggle("pv-raised", m !== "walk"); // up above down
  updateModeButton();
  updateHint();
}
function resetPlayer() {
  player.pos.copy(world.start); player.vel.set(0, 0, 0);
  player.yaw = 0; player.pitch = 0;
}

function look(dx, dy) {
  const k = 0.0022;
  player.yaw -= dx * k;
  player.pitch = THREE.MathUtils.clamp(player.pitch - dy * k, -1.55, 1.55);
}

function collide(axis, pos, vel) {
  const minX = pos.x - RADIUS, maxX = pos.x + RADIUS, minZ = pos.z - RADIUS, maxZ = pos.z + RADIUS;
  const minY = pos.y, maxY = pos.y + HEIGHT;
  let hitGround = false;
  for (const c of world.colliders) {
    if (maxX <= c.min.x || minX >= c.max.x || maxY <= c.min.y || minY >= c.max.y ||
        maxZ <= c.min.z || minZ >= c.max.z) continue;
    if (axis === "y") {
      if (vel.y <= 0) { pos.y = c.max.y; hitGround = true; } else pos.y = c.min.y - HEIGHT;
      vel.y = 0;
    } else {
      const v = vel[axis];
      const half = RADIUS;
      if (v > 0) pos[axis] = c.min[axis] - half - 1e-4;
      else if (v < 0) pos[axis] = c.max[axis] + half + 1e-4;
      else {
        // pushed in without moving on this axis: leave by the nearer side
        const a = pos[axis] - (c.min[axis] - half), b = (c.max[axis] + half) - pos[axis];
        pos[axis] += a < b ? -a - 1e-4 : b + 1e-4;
      }
    }
  }
  return hitGround;
}
// round things (posts, statues) push you out sideways, so you slide around them; dead center goes right
function slideRound(p) {
  for (const o of world.rounds) {
    if (p.y >= o.h || p.y + HEIGHT <= 0) continue;
    let dx = p.x - o.x, dz = p.z - o.z; const d = Math.hypot(dx, dz), r = o.r + RADIUS;
    if (d >= r) continue;
    const vx = player.vel.x, vz = player.vel.z, v = Math.hypot(vx, vz);
    if (v > 0.1 && d > 1e-6) { // moving nearly straight at it: lean to the side you're already on
      const side = (dx * -vz + dz * vx) / (v * d); // > 0: passing on the right
      if (Math.abs(side) < 0.25) { const s = side < -0.01 ? -1 : 1; dx += s * -vz / v * 0.12; dz += s * vx / v * 0.12; }
    }
    const n = Math.hypot(dx, dz) || 1; p.x = o.x + dx / n * r; p.z = o.z + dz / n * r;
  }
}

const floorAt = (x, z) => world.floorAt(x, z); // the train tracks have a low ledge you step onto

let moved = false;
const touchMove = { x: 0, y: 0 };
let touchJump = false, touchDown = false;

function update(dt) {
  const fwdIn = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - touchMove.y;
  const sideIn = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + touchMove.x;
  const fast = keys.has("ShiftLeft") || keys.has("ShiftRight");

  if (player.mode === "walk") {
    const speed = fast ? PHYS.RUN : PHYS.WALK;
    const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    let mx = -sy * fwdIn + cy * sideIn, mz = -cy * fwdIn - sy * sideIn;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    player.vel.x = mx * speed; player.vel.z = mz * speed;
    // a jump still counts for a moment after you walk off an edge (coyote time)
    player.air = player.onGround ? 0 : player.air + dt;
    if ((keys.has("Space") || touchJump) && player.air <= PHYS.COYOTE && player.vel.y <= 0) {
      player.vel.y = PHYS.JUMP_V; player.onGround = false; player.air = PHYS.COYOTE + 1;
    }
    player.vel.y -= PHYS.G * dt;

    const p = player.pos;
    p.x += player.vel.x * dt; collide("x", p, player.vel);
    p.z += player.vel.z * dt; collide("z", p, player.vel); slideRound(p);
    p.y += player.vel.y * dt;
    let grounded = collide("y", p, player.vel);
    const fl = floorAt(p.x, p.z);
    if (p.y <= fl) {
      // step up onto the low track bed instead of stopping at it
      p.y = fl; player.vel.y = Math.max(0, player.vel.y); grounded = true;
    }
    player.onGround = grounded;
  } else {
    const speed = fast ? 60 : 15;
    const up = (keys.has("Space") || touchJump ? 1 : 0) - (keys.has("ControlLeft") || keys.has("ControlRight") || keys.has("KeyC") || touchDown ? 1 : 0);
    // forward is where you look; sideways and up/down stay level with the world
    const q = walkQuat(player.yaw, player.pitch);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const r = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const u = new THREE.Vector3(0, 1, 0);
    const v = f.multiplyScalar(fwdIn).add(r.multiplyScalar(sideIn)).add(u.multiplyScalar(up));
    if (v.lengthSq() > 1) v.normalize();
    player.pos.addScaledVector(v, speed * dt);
    player.pos.y = Math.max(player.pos.y, floorAt(player.pos.x, player.pos.z));
  }

  // camera
  camera.position.set(player.pos.x, player.pos.y + EYE, player.pos.z);
  walkQuat(player.yaw, player.pitch, camera.quaternion);
  camera.updateMatrixWorld();

  // the ground grid follows you in 8 m steps (its lines are drawn in world space)
  const { ground } = world;
  ground.position.set(Math.round(player.pos.x / 8) * 8, 0, Math.round(player.pos.z / 8) * 8);
  // the hint on small screens goes once you've got going
  if (!moved && Math.hypot(player.pos.x - world.start.x, player.pos.z - world.start.z) > 1.5) { moved = true; document.body.classList.add("pv-moved"); }
}

/* input */
addEventListener("keydown", (e) => {
  // typing a function is typing; a slider you've just moved only keeps its arrow keys
  const field = e.target.closest?.("input, textarea");
  if (field && (field.type !== "range" || e.code.startsWith("Arrow"))) return;
  if (e.code === "KeyF" && !e.repeat) { setMode(player.mode === "walk" ? "fly" : "walk"); return; }
  if ((e.code === "KeyP" || e.code === "KeyN") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { stepLens(e.code === "KeyN" ? 1 : -1); return; }
  if (e.code === "KeyR" && !e.repeat && !e.metaKey && !e.ctrlKey) { resetPlayer(); return; }
  keys.add(e.code);
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => keys.clear());

let dragging = null;
canvas.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse") {
    if (!locked) canvas.requestPointerLock?.()?.catch?.(() => {});
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY };
  } else {
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  try { canvas.setPointerCapture(e.pointerId); } catch {} // throws while the pointer is locked
});
canvas.addEventListener("pointermove", (e) => {
  if (locked) { look(e.movementX, e.movementY); return; }
  if (!dragging || dragging.id !== e.pointerId) return;
  look((e.clientX - dragging.x) * (e.pointerType === "touch" ? 1.6 : 1), (e.clientY - dragging.y) * (e.pointerType === "touch" ? 1.6 : 1));
  dragging.x = e.clientX; dragging.y = e.clientY;
});
const endDrag = (e) => { if (dragging?.id === e.pointerId) dragging = null; };
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
document.addEventListener("pointerlockchange", () => {
  locked = document.pointerLockElement === canvas;
  document.body.classList.toggle("pv-locked", locked);
  updateHint();
});

// touch joystick + jump
{
  const stick = $("stick"), knob = $("knob");
  let sid = null;
  const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px, ${dy}px)`; };
  stick.addEventListener("pointerdown", (e) => { sid = e.pointerId; stick.setPointerCapture(sid); move(e); });
  stick.addEventListener("pointermove", (e) => { if (e.pointerId === sid) move(e); });
  const end = (e) => { if (e.pointerId !== sid) return; sid = null; touchMove.x = touchMove.y = 0; setKnob(0, 0); };
  stick.addEventListener("pointerup", end); stick.addEventListener("pointercancel", end);
  function move(e) {
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const max = r.width / 2 - 12, l = Math.hypot(dx, dy);
    if (l > max) { dx *= max / l; dy *= max / l; }
    setKnob(dx, dy);
    touchMove.x = dx / max; touchMove.y = dy / max;
  }
  const jump = $("jump");
  jump.addEventListener("pointerdown", (e) => { touchJump = true; jump.setPointerCapture(e.pointerId); });
  const up = () => { touchJump = false; };
  jump.addEventListener("pointerup", up); jump.addEventListener("pointercancel", up);
  const down = $("down");
  down.addEventListener("pointerdown", (e) => { touchDown = true; down.setPointerCapture(e.pointerId); });
  const up2 = () => { touchDown = false; };
  down.addEventListener("pointerup", up2); down.addEventListener("pointercancel", up2);
}

const ICON_WALK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4"/><path d="M4 13h4"/></svg>`;
const ICON_FLY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>`;
function updateModeButton() {
  // offers the other mode
  $("mode").innerHTML = player.mode === "walk" ? `${ICON_FLY}<span class="lbl">fly</span>` : `${ICON_WALK}<span class="lbl">walk</span>`;
  $("mode").setAttribute("aria-label", player.mode === "walk" ? "fly" : "walk");
}
const kbd = (k) => `<kbd>${k}</kbd>`;
function updateHint() {
  const coarse = matchMedia("(pointer: coarse)").matches;
  let h;
  if (coarse) {
    h = player.mode === "walk" ? "Drag to look, use the stick to walk." : "Drag to look, the stick flies where you look.";
  } else if (!locked) {
    h = "Click the view to look around.";
  } else if (player.mode === "walk") {
    h = `${kbd("WASD")} walk · ${kbd("Space")} jump · ${kbd("F")} fly · ${kbd("P")} ${kbd("N")} previous, next lens · ${kbd("Esc")} free the mouse`;
  } else {
    h = `${kbd("WASD")} fly · ${kbd("Space")}/${kbd("Ctrl")} up and down · ${kbd("Shift")} fast · ${kbd("F")} walk · ${kbd("P")} ${kbd("N")} previous, next lens`;
  }
  $("hint").innerHTML = h;
}
$("mode").addEventListener("click", () => setMode(player.mode === "walk" ? "fly" : "walk"));
$("reset").addEventListener("click", resetPlayer);

/* =====================================================================
 * the panel
 * ===================================================================== */
const D0 = 2.42; // the reference distance the lens is normalized at; the picture doesn't depend on it
const fmtD = (d) => (d < 9.95 ? d.toFixed(1) : Math.round(d)) + " m";
// the tallest view, and sensor, whose bottom edge clears the rails at your feet (the default)
const CLEAR_H = EYE - RAIL_H - 0.08;
const A_MAX = CLEAR_H;            // the sensor's half height: it stops above the rails
const DEG = Math.PI / 180;
const MIN_HALF = 1 * DEG;         // rays from one point spread at least this much (half angle)
const MIN_CROSS = 0.5;            // rays that come together cross at least this far ahead

const chipsEl = $("chips");
for (const p of PRESETS) {
  const b = document.createElement("button");
  b.className = "pv-chip"; b.dataset.id = p.id; b.title = p.tip;
  // names only, so the chips stay a few rows; the formula is in the field above once picked, and
  // in the tooltip
  b.textContent = p.label;
  b.title = `f(z) = ${p.src}. ${p.tip}`;
  b.addEventListener("click", () => choosePreset(p));
  chipsEl.appendChild(b);
}
// a preset that only makes sense with split axes
{
  const b = document.createElement("button");
  b.className = "pv-chip"; b.dataset.id = "mixed";
  b.title = "Orthographic side to side, perspective up and down: things keep their width however far away they are, but still get shorter.";
  b.textContent = "ortho x, persp y";
  b.addEventListener("click", () => {
    state.sphere = false;
    state.split = true;
    state.x = { src: "1", s: 1 }; state.y = { src: "z", s: 0 };
    state.D = D0; state.Hasked = CLEAR_H;
    fitScreen();
    syncPanel(); applyLens(true);
  });
  chipsEl.appendChild(b);
}
{
  const b = document.createElement("button");
  b.className = "pv-chip"; b.dataset.id = "sphere";
  b.title = "Latitude-longitude: across the picture is the angle left and right, up is the angle up and down, like a world map. Make it 360° wide to see all the way around.";
  b.textContent = "lat-long";
  b.addEventListener("click", () => { state.sphere = true; state.fish = false; syncPanel(); });
  chipsEl.appendChild(b);
}
{
  const b = document.createElement("button");
  b.className = "pv-chip"; b.dataset.id = "fisheye";
  b.title = "Fisheye: how far something is from the middle of the picture is how many degrees it is from straight ahead. It can see past 180°, all the way around to straight behind you.";
  b.textContent = "fisheye";
  b.addEventListener("click", () => { state.sphere = true; state.fish = true; syncPanel(); });
  chipsEl.appendChild(b);
}

// each lens's rays as a little picture (its real f), for the list layout
{
  for (const b of chipsEl.children) {
    const p = PRESETS.find((q) => q.id === b.dataset.id), lines = [];
    if (p) {
      const f = parseExpr(p.src), top = Math.max(...Array.from({ length: 25 }, (_, i) => Math.abs(f(0.5 + i * 0.5))));
      for (const v of [-1, -0.5, 0, 0.5, 1]) lines.push(Array.from({ length: 25 }, (_, i) => `${i ? "L" : "M"}${(2 + i * 1.25).toFixed(1)} ${(10 - v * 8.5 * f(0.5 + i * 0.5) / top).toFixed(1)}`).join(""));
    } else if (b.dataset.id === "mixed") lines.push("M2 3H32", "M2 10H32", "M2 17H32", "M2 10L32 5", "M2 10L32 15");
    else if (b.dataset.id === "sphere") lines.push("M4 3H30V17H4Z", "M4 10H30", "M13 3V17", "M21 3V17");
    else lines.push("M8 10a9 9 0 1 0 18 0a9 9 0 1 0 -18 0", "M8 10H26", "M17 1V19", "M11 4Q17 8 23 4", "M11 16Q17 12 23 16");
    b.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 34 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="${lines.join("")}"/></svg>`);
  }
}

// the lens before or after the one in use, around and around; from a lens of your own, the one after
// or before the last one you picked
let lastChip = 0;
function stepLens(by) {
  const chips = [...chipsEl.children], on = chips.findIndex((b) => b.classList.contains("is-on"));
  chips[((on < 0 ? lastChip : on) + by + chips.length) % chips.length].click();
}

function activeAxis() { return state.split ? state.active : "x"; }
function setAxis(ax, v) {
  state[ax] = v;
  if (!state.split) state.y = { ...v };
}
// Picking a lens re-fits the view to the size asked for, or smaller if that lens's sensor would
// otherwise reach into the ground or the rails.
function fitScreen() {
  const H = fitScreenH(state.Hasked, planeRatio(axisFn(state.split ? "y" : "x"), state.D), CLEAR_H);
  if (Math.abs(H - state.H) < 1e-9) return;
  state.H = H;
}
function choosePreset(p) {
  state.sphere = false;
  state.split = false; // every chip but "ortho x, persp y" is one lens for both directions
  setAxis(activeAxis(), { src: p.src, s: p.s ?? null });
  state.D = D0; state.Hasked = CLEAR_H;
  fitScreen();
  clearErrors();
  syncPanel();
  applyLens(true);
}
function clearErrors() {
  for (const a of ["x", "y"]) {
    $(a === "x" ? "fxErr" : "fyErr").textContent = "";
    $(a === "x" ? "fxField" : "fyField").classList.remove("pv-bad");
  }
}

function sameLens(ax, p) {
  const s = effS(ax);
  if (p.s != null && s != null) return Math.abs(s - p.s) < 1e-6;
  return state[ax].src.replace(/\s/g, "") === p.src.replace(/\s/g, "");
}

let shownChip = null;
function syncPanel() {
  const ax = activeAxis();
  for (const a of ["x", "y"]) {
    const st = state[a];
    if (st.s != null) st.src = backPlaneText(st.s, state.D);
    const inp = $(a === "x" ? "fx" : "fy");
    if (document.activeElement !== inp) {
      // a half-typed lens that was never applied goes back to the one in use, error and all
      if (inp.value !== st.src) { inp.value = st.src; clearErrors(); }
    }
  }
  $("fyRow").hidden = !state.split;
  $("fxLabel").textContent = state.split ? "horizontal =" : "f(z) =";
  $("fxField").classList.toggle("pv-active", state.split && ax === "x");
  $("fyField").classList.toggle("pv-active", state.split && ax === "y");
  for (const id of ["fRow", "pRow"]) $(id).hidden = state.sphere;
  // with two lenses the rays' start is different horizontally and vertically: the caption says how
  $("sRow").hidden = state.sphere || state.split;
  $("sphereRows").hidden = !state.sphere || state.fish;
  $("fishRow").hidden = !state.sphere || !state.fish;
  $("fw").value = state.fw; $("fwVal").textContent = state.fw + "°";
  if (state.ahFit) state.ah = undistortedAh();
  $("aw").value = state.aw; $("awVal").textContent = state.aw + "°";
  $("ah").value = state.ah;
  // (past 180° tall it can't be: the height stops at straight up and down)
  $("ahVal").textContent = Math.round(state.ah) + "°" + (state.ahFit && state.aw / camera.aspect <= 180 ? " · undistorted" : "");
  $("ahTick").value = undistortedAh();
  $("angle").hidden = !state.sphere;
  $("angle").textContent = state.fish ? `${state.fw}° wide` : `${state.aw}° × ${Math.round(state.ah)}°`;
  const mixedOn = state.split && sameLens("x", { src: "1", s: 1 }) && sameLens("y", { src: "z", s: 0 });
  for (const b of chipsEl.children) {
    const id = b.dataset.id;
    if (id === "sphere") { b.classList.toggle("is-on", state.sphere && !state.fish); continue; }
    if (id === "fisheye") { b.classList.toggle("is-on", state.sphere && state.fish); continue; }
    if (state.sphere) { b.classList.remove("is-on"); continue; }
    if (id === "mixed") { b.classList.toggle("is-on", mixedOn); continue; }
    const p = PRESETS.find((q) => q.id === id);
    b.classList.toggle("is-on", !mixedOn && sameLens(ax, { src: p.src, s: p.s ?? null }));
  }
  // on small screens the row scrolls: keep the one in use in view
  const on = chipsEl.querySelector(".is-on");
  if (on && on !== shownChip && chipsEl.scrollWidth > chipsEl.clientWidth) chipsEl.scrollTo({ left: on.offsetLeft - (chipsEl.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  shownChip = on;
  if (on) lastChip = [...chipsEl.children].indexOf(on);
  const ss = sensorSpread();
  $("sRow").classList.toggle("pv-na", !ss);
  if (ss) { $("s").value = 2 * ss.A; $("sVal").textContent = ss.A < 1e-9 ? "a point (your eye)" : fmtD(2 * ss.A); }
  else $("sVal").textContent = "rays are curved";
  $("sNote").textContent = ss && ss.A < 1e-9 ? "A point: your eye, a normal camera." : ss && ss.A > A_MAX - 1e-3 ? "As tall as it gets without reaching the ground." : "";
  const phi = ss ? ss.phi : zoomPhi();
  $("p").value = 2 * phi / DEG;
  $("pVal").textContent = Math.round(2 * phi / DEG) + "°";
  $("pNote").textContent = spreadNote(ss);
  updateCaption();
}
// The active lens as a sensor and a spread, when its rays are straight (null when they curve, or
// with two lenses, where the sliders can only zoom). A is the sensor's half height in meters,
// phi the rays' half angle.
function sensorSpread() {
  if (state.split) return null;
  const s = effS("x");
  if (s == null) return null;
  const { A, tanPhi } = lensToSensorSpread(s, state.H, state.D);
  return { A: Math.max(0, A), phi: Math.atan(tanPhi) };
}
// with curved rays (or two lenses) the spread slider zooms: the half angle the view covers at D
const zoomPhi = () => Math.atan(state.H / state.D);
function spreadNote(ss) {
  if (!ss) return `The rays curve, so this is how far they've spread ${fmtD(state.D)} out. It zooms.`;
  if (Math.abs(ss.phi) < 1e-6) return "Parallel rays: nothing shrinks with distance. Orthographic.";
  if (ss.phi < 0) return `The rays come together and cross ${fmtD(ss.A / -Math.tan(ss.phi))} ahead. Far things look bigger, and past the crossing they're upside down.`;
  if (ss.A < 1e-9) return "The rays fan out from your eye: things shrink with distance.";
  return "The rays fan out from the sensor: far things shrink, less than for an eye.";
}
// Set the lens from a sensor and a spread, keeping each in range: rays from a point must fan out,
// and rays that come together must cross at least MIN_CROSS ahead. `moved` is the slider that
// moved; the other one wins when they disagree.
function setSensorSpread(A, phi, moved) {
  A = Math.min(A_MAX, Math.max(0, A));
  const needA = (ph) => (ph >= MIN_HALF ? 0 : Math.max(0.03, MIN_CROSS * Math.max(0, -Math.tan(ph))));
  if (moved === "A") A = Math.max(A, needA(phi));
  else if (A < needA(phi)) phi = A < 0.03 ? MIN_HALF : -Math.atan(A / MIN_CROSS);
  const { D, H, s } = sensorSpreadToLens(A, Math.tan(phi), D0);
  state.D = D; state.H = state.Hasked = H;
  setAxis("x", { src: "", s });
}

function onField(ax) {
  const inp = $(ax === "x" ? "fx" : "fy");
  const err = $(ax === "x" ? "fxErr" : "fyErr");
  const field = $(ax === "x" ? "fxField" : "fyField");
  const r = compileLens(inp.value, D0);
  if (r.error) { err.textContent = r.error; field.classList.add("pv-bad"); return; }
  err.textContent = ""; field.classList.remove("pv-bad");
  if (state.D !== D0) { state.Hasked = state.H * D0 / state.D; state.D = D0; }
  setAxis(ax, { src: inp.value, s: null });
  fitScreen();
  syncPanel();
  applyLens(false);
}
for (const ax of ["x", "y"]) {
  const inp = $(ax === "x" ? "fx" : "fy");
  inp.addEventListener("input", () => onField(ax));
  inp.addEventListener("focus", () => { state.active = ax; syncPanel(); });
  inp.addEventListener("blur", () => syncPanel());
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === "Escape") inp.blur(); });
}

$("s").addEventListener("input", (e) => {
  let A = +e.target.value / 2; // the slider shows the full height
  if (A < 0.04) A = 0;
  const ss = sensorSpread() ?? { A: 0, phi: zoomPhi() };
  setSensorSpread(A, ss.phi, "A");
  clearErrors();
  syncPanel();
  applyLens(false);
});
$("p").addEventListener("input", (e) => {
  let full = +e.target.value;
  for (const snap of [0, 60]) if (Math.abs(full - snap) < 3) full = snap;
  const ss = sensorSpread();
  if (ss) setSensorSpread(ss.A, full / 2 * DEG, "phi");
  else { // curved rays: zoom
    state.Hasked = state.D * Math.tan(Math.max(MIN_HALF, full / 2 * DEG));
    fitScreen();
  }
  syncPanel();
  applyLens(false);
});
// the sphere lens: its angular size, and how far out the curved screen is
// the height at which a degree is as tall as it is wide on screen
const undistortedAh = () => Math.min(180, Math.max(10, state.aw / camera.aspect));
// the fisheye's half width and height in radians: the same degrees per pixel both ways
const fishHalf = () => { const h = THREE.MathUtils.degToRad(state.fw / 2); return [h, h / camera.aspect]; };
const snapTo = (v, pts, r) => { for (const p of pts) if (Math.abs(v - p) <= r) return p; return v; };
$("aw").addEventListener("input", (e) => {
  state.aw = snapTo(+e.target.value, [180, 360], 6);
  if (state.ahFit) state.ah = undistortedAh();
  syncPanel();
});
$("fw").addEventListener("input", (e) => {
  state.fw = snapTo(+e.target.value, [180, 360], 6);
  syncPanel();
});
$("ah").addEventListener("input", (e) => {
  const v = +e.target.value, u = undistortedAh();
  state.ahFit = Math.abs(v - u) <= 5;
  state.ah = state.ahFit ? u : snapTo(v, [180], 5);
  syncPanel();
});

/* ---------------- diagram + caption ---------------- */
const diag = $("diagram");
function updateCaption() {
  const ax = activeAxis();
  const st = state[ax];
  const s = effS(ax);
  let c;
  if (s != null) {
    if (Math.abs(s) < 1e-9) c = "Rays fan out from <b>one point</b> at your eye: a normal camera.";
    else if (s < 0) c = "The sensor is flipped, so the rays cross <b>behind</b> you.";
    else if (s < 1) c = `The rays start on a <b>${fmtD(2 * s * state.H)}</b> sensor and fan out, so far things shrink less.`;
    else if (Math.abs(s - 1) < 1e-9) c = "Rays are <b>parallel</b>, so nothing shrinks. Looking level, the ground is edge-on.";
    else c = `The rays start on a <b>${fmtD(2 * s * state.H)}</b> sensor and come together, crossing <b>${fmtD(convergenceDepth(s, state.D))}</b> ahead. Past that the world is upside down.`;
  } else {
    // what you'll see through it (the function itself is right above); nothing for one you typed
    const p = PRESETS.find((q) => sameLens(ax, { src: q.src, s: q.s ?? null }));
    c = { reverse: "Far things look <b>bigger</b> than near ones.",
      log: "Things shrink with distance, but <b>much more slowly</b> than in a normal camera.",
      sqrt: "Things shrink <b>more slowly</b> with distance than in a normal camera.",
      square: "Things shrink <b>faster</b> with distance than in a normal camera.",
      exp: "Things shrink slowly up close, then <b>faster and faster</b> farther out.",
      wobble: "Sizes <b>swell and shrink in waves</b> as things get farther away." }[p?.id] ?? "";
  }
  if (state.split) {
    const short = (a) => {
      const v = effS(a);
      if (v == null) return `f(z) = ${escapeHtml(state[a].src)}`;
      if (Math.abs(v) < 1e-9) return "rays fan out from your eye, like a camera";
      if (Math.abs(v - 1) < 1e-9) return "rays run parallel, so nothing shrinks";
      return v > 1 ? `rays come together from a ${fmtD(2 * v * state.H)} sensor` : `rays fan out from a ${fmtD(2 * v * state.H)} sensor`;
    };
    c = `<b>Horizontal:</b> ${short("x")}. <b>Vertical:</b> ${short("y")}.`;
  }
  if (state.sphere && state.fish) c = `A <b>${state.fw}° × ${Math.round(Math.min(360, state.fw / camera.aspect))}°</b> fisheye: a thing's distance from the middle of the picture is its angle from straight ahead. More than 180° across or up and down, it sees behind you.`;
  else if (state.sphere) c = `A <b>${state.aw}° × ${Math.round(state.ah)}°</b> latitude-longitude view, like a world map of everything around you: across is the angle left and right, up is the angle up and down.`;
  $("caption").innerHTML = c;
}
const escapeHtml = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));


/* =====================================================================
 * about-modal diagrams (the same drawing code, with lenses that animate on their own)
 * ===================================================================== */
// The About's live pictures (the sensor sweep and the sliders) come from this game's own
// renderer: the About's small scene built in three.js with the same lens shader, drawn by a second
// renderer of its own into a hidden canvas, with its own lens table so the game's isn't touched.
// The About's scene has x right, y up and z ahead; three.js looks down -z, so the scene sits in a
// group flipped along z.
const engineDemo = (() => {
  let r = null, sc, cam, lut, uni;
  function build() {
    const cv = document.createElement("canvas");
    r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    lut = new Float32Array(LUT.N * 4);
    const tex = new THREE.DataTexture(lut, LUT.N, 1, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    uni = {
      lensLUT: { value: tex }, lensHalf: { value: new THREE.Vector2(1, 1) },
      lensRange: { value: lensUniforms.lensRange.value.clone() }, lensC: { value: LUT.C },
      lensOn: { value: 1 }, lensSphere: { value: new THREE.Vector3(0, 1, 1) },
      lensW: { value: new THREE.Vector3(1, 0, 0) }, lensLL: { value: new THREE.Vector2(1, 1) }, lensFE: { value: new THREE.Vector2(1, 1) },
    };
    sc = new THREE.Scene();
    const sky = new THREE.Color(`rgb(${SCENE3.sky})`);
    sc.background = sky; sc.fog = new THREE.FogExp2(sky, 0.022);
    const g = new THREE.Group(); g.scale.z = -1; sc.add(g);
    const mat = (o) => lensify(new THREE.MeshLambertMaterial(o), null, uni);
    // the ground: 1 m checks, like the traced pictures
    const ck = document.createElement("canvas"); ck.width = ck.height = 2;
    const cx = ck.getContext("2d"), gr = SCENE3.grass;
    cx.fillStyle = `rgb(${gr})`; cx.fillRect(0, 0, 2, 2);
    cx.fillStyle = `rgb(${gr.map((v) => v * 0.9)})`; cx.fillRect(1, 0, 1, 1); cx.fillRect(0, 1, 1, 1);
    const gt = new THREE.CanvasTexture(ck); gt.colorSpace = THREE.SRGBColorSpace;
    gt.magFilter = THREE.NearestFilter; gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(150, 150);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300, 120, 120), mat({ map: gt }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = SCENE3.ground; ground.receiveShadow = true;
    g.add(ground);
    for (const b of SCENE3.boxes) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2 * b.half[0], 2 * b.half[1], 2 * b.half[2], 4, 4, 4), mat({ color: b.color }));
      m.position.set(...b.c); m.rotation.y = b.rot; m.castShadow = m.receiveShadow = true; g.add(m);
    }
    for (const [x, y, z, rad, color] of SCENE3.balls) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 48, 32), mat({ color }));
      m.position.set(x, y, z); m.castShadow = true; g.add(m);
    }
    // the sun from the same direction as the traced pictures' (ambient + direct ≈ their 0.5 + 0.55 lit)
    g.add(new THREE.AmbientLight(0xffffff, 0.68));
    const sun = new THREE.DirectionalLight(0xffffff, 2.8);
    const dir = new THREE.Vector3(-0.5, 0.8, -0.35).normalize();
    sun.position.copy(dir.multiplyScalar(30)).add(new THREE.Vector3(0, 0, 5)); sun.target.position.set(0, 0, 5);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 70 });
    g.add(sun, sun.target);
    cam = new THREE.PerspectiveCamera(60, 1, 0.05, 400);
  }
  // the picture `lens` makes, w × w pixels; returns the canvas it's drawn on
  return (lens, w) => {
    if (!r) build();
    if (r.domElement.width !== w) r.setSize(w, w, false);
    const { Ax, tx, Ay, ty } = axes(lens);
    const tmp = new Float32Array(LUT.N * 2);
    sampleLens((z) => Ax + z * tx, (z) => Ay + z * ty, tmp, NEAR);
    for (let i = 0; i < LUT.N; i++) { lut[4 * i] = tmp[2 * i]; lut[4 * i + 1] = tmp[2 * i + 1]; }
    uni.lensLUT.value.needsUpdate = true;
    r.render(sc, cam);
    return r.domElement;
  };
})();
setEngine(engineDemo);

let aboutRAF = 0, aboutOpen = false;
const stores = new WeakMap(); // per canvas, for the 3D demos that keep state
document.addEventListener("cohesion-modal-open", (e) => {
  if (!e.detail.className?.includes("cohesion-about")) return;
  aboutOpen = true; // the world stays still behind the About, and its demos get the time
  const el = e.detail.el;
  const canvases = [...el.querySelectorAll(".pv-about-diagram")];
  const t0 = performance.now();
  const D = 10;
  // the sensor size and spread sliders: their lens, f(z) written out with their numbers
  const play = {};
  const readPlay = () => {
    const S = +el.querySelector("#playS").value, pIn = el.querySelector("#playP");
    if (S < 0.05 && +pIn.value < 5) pIn.value = 5; // an eye needs some spread
    const P = +pIn.value, A = S / 2, tn = Math.tan((P / 2) * Math.PI / 180);
    el.querySelector("#playSv").textContent = `${S.toFixed(2)} m`;
    el.querySelector("#playPv").textContent = `${P}°`;
    const n = (v) => (v < 0 ? "− " : "+ ") + Math.abs(v).toFixed(2);
    play.lens = { A, t: tn };
    play.graph = { label: `f(z) = ${S.toFixed(2)}/2 + z·tan(${P}°/2) = ${A.toFixed(2)} ${n(tn)} z`, f: (z) => A + z * tn };
  };
  if (el.querySelector("#playS")) { readPlay(); el.querySelectorAll(".pv-play input").forEach((i) => i.addEventListener("input", readPlay)); }
  const tick = (now) => {
    const t = Math.max(0, now - t0) / 1000; // the first frame can be stamped before t0
    for (const cv of canvases) {
      const r = cv.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > innerHeight) continue; // only the ones in view
      const dpr = Math.min(devicePixelRatio, 2);
      if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
      const ctx = cv.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const demo = cv.dataset.demo;
      const cap = (txt) => { const c = el.querySelector(`[data-caption="${demo}"]`); if (c && txt !== undefined && c.textContent !== txt) c.textContent = txt; };
      if (demo === "render") drawRenderDemo(ctx, r.width, r.height, t, { lens: EYE_LENS });
      else if (demo === "render-ortho") drawRenderDemo(ctx, r.width, r.height, t, { lens: SENSOR_LENS });
      else if (GRAPHS[demo]) drawGraphDemo(ctx, r.width, r.height, demo, t);
      else if (demo === "graph-sliders") drawGraphDemo(ctx, r.width, r.height, demo, t, play.graph);
      else if (demo === "plane") {
        // the 3D sweep's lens, in its meters (its picture is 2 m ahead), drawn here with that 2 m at D
        const lens = sensorSweep(t), k = 2 / D, f3 = (z) => lens.A + lens.t * z;
        const meet = lens.t < -1e-3 ? lens.A / -lens.t : Infinity;
        drawDiagram(ctx, r.width, r.height, { D, h: D * Math.tan(FOV / 2), gy: (z) => f3(z * k) / 1.1, s: lens.A / 1.1, meet: meet / k });
        const spread = Math.round(2 * Math.atan(lens.t) * 180 / Math.PI);
        cap(lens.A < 0.02 ? `An eye, spreading ${spread}°: a normal camera.`
          : Math.abs(lens.t) < 0.003 ? `A ${fmtD(2 * lens.A)} sensor, spread 0°: parallel rays, orthographic.`
          : lens.t < -0.49 ? `A ${fmtD(2 * lens.A)} sensor, spread ${spread}°: the rays cross ${fmtD(meet)} ahead, so past that the world is upside down.`
          : `A ${fmtD(2 * lens.A)} sensor, spread ${spread}°.`);
      } else if (demo === "functions") {
        // hold each function, then morph to the next the way the lens does
        const k = Math.floor(t / FUNCTION_PERIOD) % FUNCTIONS.length, into = (t % FUNCTION_PERIOD) / 0.9;
        const cur = FUNCTIONS[k], prev = FUNCTIONS[(k + FUNCTIONS.length - 1) % FUNCTIONS.length];
        const ga = normalizedLens(prev.f, D), gb = normalizedLens(cur.f, D);
        const u = Math.min(1, into), ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        drawDiagram(ctx, r.width, r.height, { D, h: D * Math.tan(FOV / 2), gy: (z) => ga(z) + (gb(z) - ga(z)) * ease, s: null });
        cap(`f(z) = ${cur.name}.`);
      } else {
        let st = stores.get(cv); if (!st) { st = {}; stores.set(cv, st); }
        if (demo === "sliders3d") st.lens = play.lens;
        cap(drawAbout3D(demo, ctx, r.width, r.height, dpr, t, st));
      }
    }
    aboutRAF = requestAnimationFrame(tick);
  };
  aboutRAF = requestAnimationFrame(tick);
});
document.addEventListener("cohesion-modal-close", (e) => {
  if (e.detail.className?.includes("cohesion-about")) { cancelAnimationFrame(aboutRAF); aboutOpen = false; }
});

/* =====================================================================
 * the side view: an ordinary camera off to your side, showing where your eye (or back plane) and
 * the screen are in the world, and the rays leaving them. Drawn into a corner of the main canvas
 * with the lens switched off, copied into the panel, then the main view is drawn over it.
 * ===================================================================== */
const INSET = 1; // layer for things only the side view sees
const insetCam = new THREE.PerspectiveCamera(40, 2, 0.1, 3000);
// The side view fades the world into haze past the figure, so the eye, screen and rays stand out.
// The main view keeps the same fog with its range pushed out of reach, so both use one shader.
const insetFog = new THREE.Fog(0xffffff, 1e8, 2e8);
const noFog = { near: 1e8, far: 2e8 };
scene.fog = insetFog;
insetCam.layers.enable(INSET);
const helpers = new THREE.Group();
scene.add(helpers);
// outlines and rays are drawn as thick lines (plain GL lines are 1 px, too thin to read at panel size)
const fatMats = [];
const fat = (color, width) => { const m = new LineMaterial({ color, linewidth: width }); fatMats.push(m); return m; };
const rectGeo = new LineSegmentsGeometry().setPositions(
  [-.5, -.5, 0, .5, -.5, 0, .5, -.5, 0, .5, .5, 0, .5, .5, 0, -.5, .5, 0, -.5, .5, 0, -.5, -.5, 0]);
const flat = (color, opacity) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
const planeFill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat(0x5aa9e6, 0.45));
// When the sensor shrinks to a point, you're drawn as a floating eyeball looking where you look.
const eyeball = new THREE.Group();
{
  const white = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), new THREE.MeshLambertMaterial({ color: 0xf4f1ea }));
  const iris = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), new THREE.MeshBasicMaterial({ color: 0x3d8fd6 }));
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.035, 20), new THREE.MeshBasicMaterial({ color: 0x0d0f12 }));
  iris.position.z = -0.142; iris.rotation.y = Math.PI; pupil.position.z = -0.144; pupil.rotation.y = Math.PI;
  eyeball.add(white, iris, pupil);
}
const planeEdge = new LineSegments2(rectGeo, fat(0x3d9be9, 2.5));
const RAY_U = [-1, 0, 1], RAY_STEPS = 48, N_RAYS = RAY_U.length ** 2;
const rayPos = new Float32Array(N_RAYS * RAY_STEPS * 2 * 3);
const rayGeo = new LineSegmentsGeometry();
const rays = new LineSegments2(rayGeo, fat(0xffd23f, 2.4));
rays.frustumCulled = false;
// the sphere lens's screen: a curved lat-long patch, rebuilt as its angles change
const SPH_U = 48, SPH_V = 24;
const sphereGeo = new THREE.BufferGeometry();
sphereGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((SPH_U + 1) * (SPH_V + 1) * 3), 3));
{
  const idx = [];
  for (let j = 0; j < SPH_V; j++) for (let i = 0; i < SPH_U; i++) {
    const a = j * (SPH_U + 1) + i, b = a + 1, c = a + SPH_U + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  sphereGeo.setIndex(idx);
}
const sphereFill = new THREE.Mesh(sphereGeo, flat(0xe8553d, 0.3));
sphereFill.frustumCulled = false;
const sphereEdgeGeo = new LineSegmentsGeometry();
const sphereEdge = new LineSegments2(sphereEdgeGeo, fat(0xff5a3c, 3));
sphereEdge.frustumCulled = false;
const sphereDir = (lon, lat, out = []) => {
  out[0] = Math.cos(lat) * Math.sin(lon); out[1] = Math.sin(lat); out[2] = -Math.cos(lat) * Math.cos(lon);
  return out;
};
const SIDE_R = 3; // how far out the side view draws the sphere's screen (the picture doesn't depend on it)
// a direction on the patch in the view's frame, u and v from -1 to 1 across and up
// a direction on an angle lens's view in its own frame, u and v from -1 to 1 across and up; sph is
// the lens as the shader gets it (kind: 1 lat-long, 2 fisheye; half width and height in radians)
function patchDir(u, v, d = [], sph = lensUniforms.lensSphere.value) {
  const x = u * sph.y, y = v * sph.z;
  if (sph.x > 1.5) { // the fisheye: (u, v) scaled to angles, leaning that way from straight ahead
    const a = Math.hypot(x, y), k = a < 1e-9 ? 1 : Math.sin(a) / a;
    d[0] = x * k; d[1] = y * k; d[2] = -Math.cos(a);
    return d;
  }
  return sphereDir(x, y, d);
}
let sphereKey = "";
function updateSpherePatch(sph) {
  const key = `${sph.x},${sph.y},${sph.z}`;
  if (key === sphereKey) return;
  sphereKey = key;
  const d = [];
  const at = (u, v) => patchDir(u, v, d, sph).map((c) => c * SIDE_R);
  const pos = sphereGeo.attributes.position;
  for (let j = 0; j <= SPH_V; j++) for (let i = 0; i <= SPH_U; i++) {
    pos.setXYZ(j * (SPH_U + 1) + i, ...at(-1 + 2 * i / SPH_U, -1 + 2 * j / SPH_V));
  }
  pos.needsUpdate = true;
  const edge = [];
  const run = (n, f) => { for (let i = 0; i < n; i++) edge.push(...f(i / n), ...f((i + 1) / n)); };
  run(SPH_U, (t) => at(-1 + 2 * t, -1)); run(SPH_U, (t) => at(-1 + 2 * t, 1));
  run(SPH_V, (t) => at(-1, -1 + 2 * t)); run(SPH_V, (t) => at(1, -1 + 2 * t));
  sphereEdgeGeo.setPositions(edge);
}
helpers.add(planeFill, planeEdge, eyeball, sphereFill, sphereEdge, rays);
helpers.traverse((o) => o.layers.set(INSET));

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();
// Each side of a switch between lenses: its rays (in the side view's segment layout) and where the
// side view's camera sits for it. While switching, both are blended, so the rays slide from the
// old lens's paths to the new one's.
const insetMain = new THREE.Vector3();
// Each kind of lens in a blend: its rays (in the side view's segment layout) and where the side
// view's camera sits for it. While switching, they're mixed in the same amounts as the picture, so
// the rays slide from the old lens's paths to the new one's.
const sides = [0, 1, 2].map(() => ({ rays: new Float32Array(rayPos.length), cam: new THREE.Vector3(), look: new THREE.Vector3(), fog: [0, 0] }));
const _sph = new THREE.Vector3(), _look = new THREE.Vector3();
function updateInset(aspect) {
  const eye = camera.position, q = camera.quaternion;
  const fwd = _w.set(0, 0, -1).applyQuaternion(q).clone();
  const W = lensUniforms.lensW.value.toArray();
  // what's drawn at the eye (sensor, eyeball, curved view) follows the kind most of the picture is
  const main = mainKind();
  kindSph(main, insetMain);
  const angle = main > 0;
  if (angle) updateSpherePatch(insetMain);
  for (const o of [sphereFill, sphereEdge]) { o.visible = angle; o.position.copy(eye); o.quaternion.copy(q); }
  // a wide fisheye's view folds over itself as a surface, so it's drawn as its edge only (Pam)
  sphereFill.visible = main === 1;
  const pl = insetPlane();
  for (const o of [planeFill, planeEdge]) {
    o.visible = !angle && pl.isPlane; o.position.copy(eye); o.quaternion.copy(q); o.scale.set(pl.px || 1, pl.py || 1, 1);
  }
  eyeball.visible = angle || !pl.isPlane; eyeball.position.copy(eye); eyeball.quaternion.copy(q); eyeball.scale.setScalar(2);
  rayPos.fill(0); insetCam.position.set(0, 0, 0); _look.set(0, 0, 0);
  let fogN = 0, fogF = 0, wsum = 0;
  for (let k = 0; k < 3; k++) {
    if (W[k] < 0.001) continue;
    const sd = sides[k], w = W[k];
    insetSide(kindSph(k, _sph), sd, eye, fwd);
    for (let i = 0; i < rayPos.length; i++) rayPos[i] += w * sd.rays[i];
    insetCam.position.addScaledVector(sd.cam, w); _look.addScaledVector(sd.look, w);
    fogN += w * sd.fog[0]; fogF += w * sd.fog[1]; wsum += w;
  }
  if (Math.abs(wsum - 1) > 1e-6) {
    for (let i = 0; i < rayPos.length; i++) rayPos[i] /= wsum;
    insetCam.position.divideScalar(wsum); _look.divideScalar(wsum); fogN /= wsum; fogF /= wsum;
  }
  insetCam.lookAt(_look);
  insetFog.near = fogN; insetFog.far = fogF;
  rayGeo.setPositions(rayPos);
  insetCam.aspect = aspect;
  insetCam.updateProjectionMatrix();
  insetCam.updateMatrixWorld();
}
// the back plane: where an f(z) lens's rays start, read off the lens at the eye (a point for a
// camera; exactly the back-plane size when the lens has one, so a normal camera shows a point)
function insetPlane() {
  const hx = shownH * camera.aspect, hy = shownH;
  const gx = lutFn(shown, 0), gy = lutFn(shown, 1);
  const sx = effS("x"), sy = effS(state.split ? "y" : "x");
  const g0x = !morph && sx != null ? sx : Math.max(0, gx(NEAR)), g0y = !morph && sy != null ? sy : Math.max(0, gy(NEAR));
  const px = Math.min(400, 2 * hx * g0x), py = Math.min(400, 2 * hy * g0y);
  return { px, py, hx, hy, gx, gy, isPlane: px > 0.03 && py > 0.03 };
}
function insetSide(sph, side, eye, fwd) {
  const out = side.rays;
  let k = 0;
  _q.setFromEuler(new THREE.Euler(0, player.yaw, 0, "YXZ"));
  if (sph.x > 0.5) {
    // an angle lens: straight rays out from the eye through the view's corners, edge middles and
    // center, each cut into the same steps as a bent ray so the two can blend point by point
    const len = Math.max(14, 2.5 * SIDE_R), d = [];
    for (const ux of RAY_U) for (const uy of RAY_U) {
      patchDir(ux, uy, d, sph);
      let prev = eye.toArray();
      for (let i = 1; i <= RAY_STEPS; i++) {
        const r = len * Math.pow(i / RAY_STEPS, 1.4);
        const cur = _v.set(d[0] * r, d[1] * r, d[2] * r).applyMatrix4(camera.matrixWorld).toArray();
        out.set(prev, k); out.set(cur, k + 3); k += 6; prev = cur;
      }
    }
    const dist = 3.2 + 2.6 * SIDE_R;
    side.cam.copy(eye).add(_v.set(0.95, 0.55, 0.55).multiplyScalar(dist).applyQuaternion(_q));
    side.look.copy(eye).addScaledVector(fwd, SIDE_R * 0.3);
    side.fog[0] = dist * 0.8; side.fog[1] = dist * 3;
    return;
  }
  // an f(z) lens: the rays through the screen's corners, edge middles and center, as far as they
  // go, long enough to show converging rays crossing and carrying on
  const { py, hx, hy, gx, gy } = insetPlane();
  const sc = effS(state.split ? "y" : "x");
  const zEnd = Math.min(400, Math.max(14, 3.2 * state.D, sc != null && sc > 1 ? 1.8 * convergenceDepth(sc, state.D) : 0));
  for (const ux of RAY_U) for (const uy of RAY_U) {
    let prev = null;
    for (let i = 0; i <= RAY_STEPS; i++) {
      const z = NEAR + (zEnd - NEAR) * Math.pow(i / RAY_STEPS, 1.4);
      const a = gx(z), b = gy(z);
      let cur = null;
      // rays keep going after they cross (g < 0); stop only where they shoot off to infinity
      if (isFinite(a) && isFinite(b) && Math.abs(ux * hx * a) < 300 && Math.abs(uy * hy * b) < 300)
        cur = _v.set(ux * hx * a, uy * hy * b, -z).applyMatrix4(camera.matrixWorld).toArray();
      if (i > 0) {
        const p0 = prev && cur ? prev : [0, 0, 0], p1 = prev && cur ? cur : [0, 0, 0];
        if (!(prev && cur)) { // a gap: a zero-length segment at the eye, hidden in the dot
          eye.toArray(p0); eye.toArray(p1);
        }
        out.set(p0, k); out.set(p1, k + 3); k += 6;
      }
      prev = cur;
    }
  }
  // off to your right, a little above and behind, upright, looking at the space in front of you
  const s0 = Math.max(1, py / (2 * hy));
  // far enough back to fit the screen and the back plane (40° lens: height / 0.73, plus margin)
  const dist = 2.2 + 0.9 * state.D + 2.3 * shownH * Math.min(s0, 3);
  side.cam.copy(eye).add(_v.set(0.95, 0.42, 0.55).multiplyScalar(dist).applyQuaternion(_q));
  side.look.copy(eye).addScaledVector(fwd, state.D * 0.45);
  side.fog[0] = dist * 0.7; side.fog[1] = dist * 2.6;
}
const panelEl = $("hud");
let uiScale = 1;
const dctx = diag.getContext("2d");
const _size = new THREE.Vector2();
const insetSeen = { t: -1e9, key: "" };
const _frustum = new THREE.Frustum(), _pm = new THREE.Matrix4();
// The side view draws the whole place a second time, so it's only drawn when something in it
// changed, at most 30 times a second, and otherwise a few times a second (petals fall, a cat waves).
function renderInset(now) {
  if (isBg) return;
  const key = [world.id, lutVersion, innerWidth, innerHeight, renderer.getPixelRatio(), shownH, ...lensUniforms.lensW.value, state.aw, state.ah, ...camera.matrixWorld.elements].join();
  if (now - insetSeen.t < (key === insetSeen.key ? 200 : 30)) return;
  const r = diag.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const w = Math.round(r.width), h = Math.round(r.height), pr = renderer.getPixelRatio();
  const cw = Math.round(w * pr), ch = Math.round(h * pr);
  if (cw > renderer.domElement.width || ch > renderer.domElement.height) return;
  insetSeen.t = now; insetSeen.key = key;
  updateInset(w / h);
  for (const m of fatMats) m.resolution.set(w, h);
  lensUniforms.lensOn.value = 0; world.sky.visible = world.earth.visible = false;
  insetCam.updateMatrixWorld();
  _frustum.setFromProjectionMatrix(_pm.multiplyMatrices(insetCam.projectionMatrix, insetCam.matrixWorldInverse));
  skipBlocks((b) => b.center.distanceTo(insetCam.position) - b.radius > insetFog.far || !_frustum.intersectsSphere(b)); // lost in the haze, or out of view
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h);
  renderer.render(scene, insetCam);
  if (diag.width !== cw || diag.height !== ch) { diag.width = cw; diag.height = ch; }
  dctx.drawImage(renderer.domElement, 0, renderer.domElement.height - ch, cw, ch, 0, 0, cw, ch);
  // labels, on plates like the rest of the page's text over the scene
  const lp = pr * uiScale; // labels grow with the UI
  dctx.font = `600 ${12 * lp}px 'JetBrains Mono', monospace`; dctx.textBaseline = "middle";
  // labels already placed: a new one that would overlap one moves clear of it (above, or below
  // when there's no room above)
  const placed = [];
  const tag = (txt, p, color, dy) => {
    _v.copy(p).project(insetCam);
    if (_v.z > 1 || Math.abs(_v.x) > 1 || Math.abs(_v.y) > 1) return;
    const x = (_v.x * 0.5 + 0.5) * cw;
    let y = Math.min(ch - 9 * lp, Math.max(9 * lp, (-_v.y * 0.5 + 0.5) * ch + dy * lp));
    const tw = dctx.measureText(txt).width;
    for (const o of placed) {
      if (Math.abs(x - o.x) < (tw + o.tw) / 2 + 8 * lp && Math.abs(y - o.y) < 18 * lp) {
        y = o.y - 18 * lp >= 9 * lp ? o.y - 18 * lp : o.y + 18 * lp;
      }
    }
    placed.push({ x, y, tw });
    dctx.fillStyle = "rgba(17,19,23,0.88)"; dctx.fillRect(x - tw / 2 - 4 * lp, y - 8 * lp, tw + 8 * lp, 16 * lp);
    dctx.fillStyle = color; dctx.fillText(txt, x - tw / 2, y);
  };
  const top = (o, sy) => _w.set(0, 0.5 * sy, 0).applyQuaternion(o.quaternion).multiplyScalar(o.scale.y).add(o.position);
  if (sphereFill.visible) {
    _w.fromArray(patchDir(0, 1, [], insetMain)).multiplyScalar(SIDE_R);
    tag("view", _w.applyMatrix4(camera.matrixWorld), "#ff7a5e", -11);
  }
  tag(planeEdge.visible ? "sensor" : "eye", planeEdge.visible ? top(planeEdge, -1) : camera.position, "#7cc0f2", planeEdge.visible ? 11 : -30);
  insetFog.near = noFog.near; insetFog.far = noFog.far;
  lensUniforms.lensOn.value = 1; world.sky.visible = world.earth.visible = true;
  renderer.setScissorTest(false);
  renderer.getSize(_size); renderer.setViewport(0, 0, _size.x, _size.y);
}

/* =====================================================================
 * the quick way for straight lenses (see lensifyLine)
 * ===================================================================== */
// The lens on screen as g = a + b z, the same across and up, positive all the way out. Else null.
function lineLens() {
  if (morph || lensUniforms.lensW.value.x < 1) return null;
  const g = lutFn(shown, 0), h = lutFn(shown, 1), b = (g(101) - g(1)) / 100, a = g(1) - b;
  if (!(b >= -1e-9) || !(a + b * NEAR > 0)) return null;
  for (const z of [0.2, 1, 3, 10, 40, 200, 1000, 4000]) {
    const v = a + b * z;
    if (!(Math.abs(g(z) - v) < 2e-3 * v) || !(Math.abs(h(z) - v) < 2e-3 * v)) return null;
  }
  return [a, b];
}
// Each surface can be drawn three ways: "full" works for every lens, "line" is the quick way for
// straight ones (lensifyLine), and "plain" is the full one without what only matters near a seam
// (see pickKinds). They're separate materials, so a lens change only swaps them and nothing is
// compiled again.
const twins = new Map();
function twin(mat, kind) {
  let t = twins.get(mat);
  if (!t) twins.set(mat, t = {});
  if (!t[kind]) {
    const m = t[kind] = mat.clone();
    m.onBeforeCompile = mat.onBeforeCompile; m.customProgramCacheKey = mat.customProgramCacheKey;
    m.defines = { ...mat.defines, [kind]: 1 };
  }
  return t[kind];
}
function meshesOf(w) {
  if (w.seen !== w.mats.size) { // (some arrive late, like the train tracks' signs)
    w.seen = w.mats.size; w.meshes = [];
    w.group.traverse((o) => {
      const full = o.userData.full ?? o.material;
      if (w.mats.has(full)) { o.userData.full = full; w.meshes.push(o); }
    });
  }
  return w.meshes;
}
const useKind = (m, kind) => { m.material = kind ? twin(m.userData.full, kind) : m.userData.full; };
let line = null, lineKey = "";
const LINE_NEAR = 0.1;
function pickLine() {
  const key = morph || lensUniforms.lensW.value.x < 1 ? "" : `${lutVersion}`;
  if (!key || key !== lineKey) { line = lineLens(); lineKey = key; }
  if (!line) return;
  const [a, b] = line, n = LINE_NEAR, F = LUT.zMax, wn = a + b * n, wF = a + b * F, k = (wF + wn) / (F - n);
  lensUniforms.lensLine.value.set(a, b, k, -wn - k * n);
}
// Every other lens gets the same help one block at a time. The full shader throws away triangles that
// straddle a seam (straight behind you, right above or below you, where rays cross) and works out
// each pixel's depth. A block well clear of all that has nothing to throw away, and its small
// triangles get the right depth from their corners, so it's drawn without those steps, and the card
// can skip what it hides.
// The lens on screen: 1 lat-long, 2 fisheye, 3 partway to or from one, 0 an f(z), or -1 if its rays cross
let kindNow = -1, kindKey = "";
function lensKind() {
  const W = lensUniforms.lensW.value, key = `${lutVersion},${W.x >= 1},${W.y >= 1},${W.z >= 1}`;
  if (key === kindKey) return;
  kindKey = key;
  kindNow = W.y >= 1 ? 1 : W.z >= 1 ? 2 : W.x >= 1 ? 0 : 3;
  if (kindNow === 0 || kindNow === 3) for (let i = 0; i < LUT.N; i++) if (lutDepth(i) > 1 && !(shown[2 * i] > 0.005 && shown[2 * i + 1] > 0.005)) { kindNow = -1; break; }
}
function pickKinds() {
  pickLine(); lensKind();
  for (const m of meshesOf(world)) {
    const ball = m.userData.ball;
    let plain = !line && kindNow >= 0 && ball && !m.userData.full.transparent;
    if (plain) {
      const { center, radius: r } = ball;
      _c.copy(center).applyMatrix4(camera.matrixWorldInverse);
      const z = -_c.z, side = Math.hypot(_c.x, _c.y), flat = Math.hypot(_c.x, _c.z), far = _c.length() - r;
      plain = kindNow === 0 || kindNow === 3 ? z - r > 12
        : far > 6 && (kindNow === 2 ? z > r || side > r + 2 : (z > r || Math.abs(_c.x) > r + 1) && flat > r + 2);
    }
    useKind(m, line ? "PV_LINE" : plain ? "PV_PLAIN" : "");
  }
}
// is a block outside a lat-long or fisheye picture?
function outOfAngle(ball) {
  _c.copy(ball.center).applyMatrix4(camera.matrixWorldInverse);
  const r = ball.radius + 0.5;
  if (kindNow === 2) {
    const d = _c.length(), { x, y } = lensUniforms.lensFE.value;
    return d > r && Math.atan2(Math.hypot(_c.x, _c.y), -_c.z) - Math.asin(r / d) > Math.hypot(x, y);
  }
  const d = Math.hypot(_c.x, _c.z);
  return d > r && Math.abs(Math.atan2(_c.x, -_c.z)) - Math.asin(r / d) > lensUniforms.lensLL.value.x;
}
// is a block outside the picture? (straight lenses: the picture's edges are flat planes)
const _c = new THREE.Vector3();
function outOfView(ball) {
  _c.copy(ball.center).applyMatrix4(camera.matrixWorldInverse);
  const z = -_c.z, r = ball.radius, { x: hx, y: hy } = lensUniforms.lensHalf.value, [a, b] = line;
  return z < -r || Math.abs(_c.x) - hx * (a + b * z) > r * Math.hypot(1, hx * b) || Math.abs(_c.y) - hy * (a + b * z) > r * Math.hypot(1, hy * b);
}
// near blocks first, so what they hide is skipped
function nearFirst() {
  for (const m of world.blocks) if (!m.material.transparent) {
    const d = m.userData.ball.center.distanceTo(camera.position) - m.userData.ball.radius;
    m.renderOrder = d < 5 ? 0 : Math.min(7, 1 + Math.floor(d / 25));
  }
}

/* =====================================================================
 * main loop
 * ===================================================================== */
function resize() {
  // on a big window the whole UI grows with it
  uiScale = Math.max(1, Math.min(innerWidth / 1440, innerHeight / 860));
  document.documentElement.style.setProperty("--k", uiScale);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
}
addEventListener("resize", resize);
resize();

// ?fps shows how the page keeps up, top right: frames a second, how long a frame takes, how much of
// that is this script and (where the browser tells) the graphics card, and the picture's resolution.
const meter = new URLSearchParams(location.search).has("fps") && (() => {
  const el = document.createElement("output"); el.className = "pv-fps"; document.body.appendChild(el);
  const gl = renderer.getContext(), ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"), waiting = [];
  let n = 0, t0 = performance.now(), js = 0, worst = 0, gpu = 0, gn = 0, began = 0, q = null;
  return {
    begin(ms) {
      began = performance.now(); worst = Math.max(worst, ms);
      if (ext && waiting.length < 4) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
    },
    end() {
      if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); waiting.push(q); q = null; }
      while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
        const w = waiting.shift();
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { gpu += gl.getQueryParameter(w, gl.QUERY_RESULT) / 1e6; gn++; }
        gl.deleteQuery(w);
      }
      const t = performance.now(); js += t - began; n++;
      if (t - t0 < 500) return;
      const f = (v) => v.toFixed(1), size = renderer.domElement;
      el.textContent = `${Math.round(n * 1000 / (t - t0))} fps · ${f((t - t0) / n)} ms, worst ${f(worst)} · script ${f(js / n)}${gn ? ` · gpu ${f(gpu / gn)}` : ""} · ${size.width}×${size.height} (${+renderer.getPixelRatio().toFixed(2)}x)`;
      n = js = worst = gpu = gn = 0; t0 = t;
    },
  };
})();

let last = performance.now();
function frame(now) {
  const rawMs = now - last, dt = Math.min(0.05, rawMs / 1000);
  last = now;
  if (aboutOpen) { requestAnimationFrame(frame); return; }
  pace.frame(rawMs);
  if (meter) meter.begin(rawMs);
  update(dt);
  const morphing = stepMorph(now);
  if (!morph) shownH = state.H;
  lensUniforms.lensHalf.value.set(shownH * camera.aspect, shownH);
  world.follow?.(player.pos, lensWidth); // after the lens is set: the shrine's cat takes its size from it
  // the window's shape changed: keep an undistorted sphere undistorted
  if (state.sphere && state.ahFit && Math.abs(undistortedAh() - state.ah) > 0.01) syncPanel();
  if (state.sphere && state.fish) lensUniforms.lensSphere.value.set(2, ...fishHalf());
  else lensUniforms.lensSphere.value.set(state.sphere ? 1 : 0, THREE.MathUtils.degToRad(state.aw / 2), THREE.MathUtils.degToRad(state.ah / 2));
  stepKindMorph(now);
  camera.updateMatrixWorld();
  updateSky();
  warmUp(); pickKinds(); nearFirst();
  renderInset(now);
  pickBackground();
  const newShadows = placeSun();
  renderer.shadowMap.needsUpdate = newShadows; // for the main view; the side view reuses it
  // the f(z) lenses only see what's in front of you
  const flatOnly = lensUniforms.lensW.value.x >= 1, fwd = _w.set(0, 0, -1).applyQuaternion(camera.quaternion);
  skipBlocks((b) => !newShadows && (line ? outOfView(b) : kindNow === 1 || kindNow === 2 ? outOfAngle(b) : flatOnly && _v.copy(b.center).sub(camera.position).dot(fwd) < -b.radius));
  renderer.render(scene, camera);
  if (meter) meter.end();
  if (swap) swapNow();
  if (!morphing && morph === null && wasMorphing) syncPanel();
  wasMorphing = morphing;
  requestAnimationFrame(frame);
}
const skipBlocks = (skip) => { for (const m of world.blocks) m.visible = !skip(m.userData.ball); };
let wasMorphing = false;
// Switching between kinds of lens (an f(z) lens, lat-long, fisheye) bends from the mix on screen
// to all of the new kind, over the same time the f(z) lenses morph in (see lensProject). Within
// one kind the lens changes as its sliders move.
const kindFrom = new THREE.Vector3(1, 0, 0);
let kindTarget = 0, kindT0 = -1;
function stepKindMorph(now) {
  const W = lensUniforms.lensW.value;
  const target = lensUniforms.lensSphere.value.x;
  lensUniforms.lensLL.value.set(THREE.MathUtils.degToRad(state.aw / 2), THREE.MathUtils.degToRad(state.ah / 2));
  lensUniforms.lensFE.value.set(...fishHalf());
  if (target !== kindTarget) { kindFrom.copy(W); kindTarget = target; kindT0 = now; }
  if (kindT0 < 0) return;
  const u = Math.min(1, (now - kindT0) / MORPH_MS), k = easeInOut(u);
  W.copy(kindFrom).multiplyScalar(1 - k).setComponent(target, W.getComponent(target) + k);
  if (u >= 1) { W.set(0, 0, 0).setComponent(target, 1); kindT0 = -1; }
}
// the kind of lens most of the picture is, and a kind as the shader's angle-lens vector
const mainKind = () => { const W = lensUniforms.lensW.value; return W.x >= W.y && W.x >= W.z ? 0 : W.y >= W.z ? 1 : 2; };
const kindSph = (k, out = new THREE.Vector3()) => k === 0 ? out.set(0, 1, 1)
  : k === 1 ? out.set(1, lensUniforms.lensLL.value.x, lensUniforms.lensLL.value.y)
  : out.set(2, lensUniforms.lensFE.value.x, lensUniforms.lensFE.value.y);

/* =====================================================================
 * going from place to place
 * ===================================================================== */
const built = new Map();
let going = null, swap = null; // the place being loaded, and one that's ready for the next frame
async function ready(id) {
  if (!built.has(id)) {
    const look = await PLACES.find((p) => p.id === id).load();
    if (!built.has(id)) { const t0 = performance.now(); built.set(id, makeWorld(id, look)); performance.measure?.(`build ${id}`, { start: t0 }); };
  }
  const w = built.get(id);
  // compile its shaders before it's shown, so the picture never stalls on it
  if (!w.compiled) { w.compiled = true; await prepare(w, !world || line ? ["PV_LINE"] : ["PV_PLAIN", ""]); }
  return w;
}
// Compile a place's shaders for some of the ways its surfaces are drawn (see twin). The way the lens
// on screen needs is done before the place is shown, the rest while you're already looking around.
async function prepare(w, kinds) {
  for (const kind of kinds) {
    for (const m of meshesOf(w)) useKind(m, kind);
    await renderer.compileAsync(w.group, camera, scene);
    (w.done ??= []).push(kind);
    if (kind !== kinds.at(-1)) continue;
    // the sky's and the earth's other shaders
    for (const o of [w.sky, w.earth]) for (const m of Object.values(o.userData)) if (kinds.length > 1) { o.material = m; await renderer.compileAsync(o, camera, scene); }
  }
}
// Some cards only finish preparing a shader the first time it draws, which showed as a hitch at the
// first change of lens. So each way is drawn once into a single pixel, ahead of the real frame.
function warmUp() {
  if (world.baked !== true) { for (const w of built.values()) w.baked = false; world.baked = true; bakeSky(world); }
  if (!world.shownOnce) {
    world.shownOnce = true;
    const w = world, rest = ["PV_LINE", "PV_PLAIN", ""].filter((k) => !w.done.includes(k));
    w.shownAt = performance.now();
    setTimeout(() => prepare(w, rest), 300);
    return;
  }
  // one shader a frame: the card stops for each new one, so together they'd freeze the picture
  if (world.done.length < 3 || world.warm?.length === 0) return;
  const all = meshesOf(world), { sky, earth } = world;
  if (!world.warm) {
    const by = new Map(); // the meshes each material is on
    for (const m of all) by.set(m.userData.full, [...(by.get(m.userData.full) ?? []), m]);
    world.warm = ["PV_LINE", "", "PV_PLAIN"].flatMap((kind) => [...by.values()].map((list) => () => { for (const m of list) { useKind(m, kind); m.visible = true; } }));
    for (const o of [sky, earth]) for (const mat of Object.values(o.userData)) world.warm.push(() => { o.material = mat; o.visible = true; });
  }
  const was = all.map((m) => m.visible);
  for (const m of all) m.visible = false;
  sky.visible = earth.visible = false;
  world.warm.pop()();
  renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1);
  renderer.render(scene, camera);
  renderer.setScissorTest(false);
  all.forEach((m, i) => { m.visible = was[i]; });
  sky.visible = earth.visible = true;
}
function enter(w) {
  if (world) scene.remove(world.group);
  world = w;
  scene.add(w.group);
  const { look } = w;
  hemi.color.set(look.hemi[0]); hemi.groundColor.set(look.hemi[1]); hemi.intensity = look.hemi[2];
  sun.color.set(look.sun[0]); sun.intensity = look.sun[1];
  renderer.setClearColor(look.fogColor); insetFog.color.set(look.fogColor); rays.material.color.set(look.rayColor);
  document.body.dataset.place = w.id;
  store.set("last", w.id);
  resetPlayer();
  syncPlaces();
  pace.reset();
}
// The old place stays on screen, and keeps running, until the new one is ready. Then its last
// frame is laid over the view and fades out. Your lens and its settings stay as they are.
async function goTo(id) {
  if (id === (going ?? world.id)) return;
  going = id; syncPlaces();
  if (id === world.id) { swap = null; going = null; syncPlaces(); return; } // changed your mind
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); // show the tap first
  try {
    const w = await ready(id);
    if (going === id) swap = w;
  } catch (e) { if (going === id) { going = null; syncPlaces(); } throw e; }
}
const veil = $("veil");
function swapNow() { // right after a frame is drawn, while it can still be copied
  const from = renderer.domElement, w = swap;
  swap = null; going = null;
  veil.width = from.width; veil.height = from.height;
  veil.getContext("2d").drawImage(from, 0, 0);
  veil.style.transition = "none"; veil.style.opacity = 1; veil.hidden = false;
  enter(w);
  requestAnimationFrame(() => requestAnimationFrame(() => { veil.style.transition = ""; veil.style.opacity = 0; }));
}
veil.addEventListener("transitionend", () => { veil.hidden = true; veil.width = veil.height = 1; });

// How this device keeps up. When frames take too long the picture gets coarser, and if that isn't
// enough, the place is left out of the random picks from then on (a link or a tap still opens it).
const pace = {
  n: 0, sum: 0, skip: 15,
  reset() { this.n = this.sum = 0; this.skip = 15; },
  frame(ms) {
    if (document.hidden || going || ms > 400) return;
    // getting a place's shaders ready is slow on any machine, so it doesn't count
    if (world.warm?.length !== 0 && !(performance.now() - world.shownAt > 15000)) return;
    if (this.skip-- > 0) return;
    this.sum += ms;
    if (++this.n < 90 && this.sum < 1200) return; // about a second is enough to tell
    const avg = this.sum / this.n, pr = renderer.getPixelRatio();
    this.n = this.sum = 0;
    if (avg < 21) { if (slowPlaces().includes(world.id)) store.set("slow", slowPlaces().filter((p) => p !== world.id).join()); this.skip = 300; return; } // fine for now: look again in a while
    if (pr > 1) { renderer.setPixelRatio(Math.max(1, pr * 0.75)); resize(); this.skip = 10; }
    else { if (avg > 34 && !slowPlaces().includes(world.id)) store.set("slow", [...slowPlaces(), world.id].join()); this.skip = 1e9; }
  },
};

const placesEl = $("places"), placeBtn = $("placeBtn");
for (const p of PLACES) {
  const b = document.createElement("button");
  b.className = "pv-place"; b.dataset.place = p.id; b.type = "button"; b.setAttribute("role", "option");
  b.innerHTML = `<img src="places/${p.id}.webp" alt="" width="320" height="200" /><span>${p.name}</span>`;
  b.addEventListener("click", () => { goTo(p.id); openPlaces(false); });
  placesEl.appendChild(b);
}
function openPlaces(on = placesEl.hidden) { placesEl.hidden = !on; placeBtn.setAttribute("aria-expanded", on); }
placeBtn.addEventListener("click", () => openPlaces());
addEventListener("pointerdown", (e) => { // a click elsewhere only closes it: it doesn't grab the mouse too
  if (placesEl.hidden || e.target.closest?.("#places, #placeBtn")) return;
  openPlaces(false); e.stopPropagation();
}, true);
addEventListener("keydown", (e) => { if (e.key === "Escape" && !placesEl.hidden) { openPlaces(false); placeBtn.focus(); } });
function syncPlaces() {
  const p = PLACES.find((q) => q.id === (going ?? world.id));
  $("placePic").src = `places/${p.id}.webp`; $("placeName").textContent = p.name;
  placeBtn.classList.toggle("is-loading", !!going);
  for (const b of placesEl.children) { b.classList.toggle("is-on", b.dataset.place === p.id); b.setAttribute("aria-selected", b.dataset.place === p.id); }
}

// on small screens the sliders, the caption and the side view fold away behind this
$("more").addEventListener("click", () => {
  const on = panelEl.classList.toggle("is-open");
  $("more").setAttribute("aria-expanded", on);
});

if (isBg) document.body.classList.add("pv-background");
enter(await ready(first));
resize();
applyLens(false);
syncPanel();
updateModeButton();
updateHint();
requestAnimationFrame((t) => { last = t; frame(t); document.body.classList.add("pv-ready"); });

// for testing from the console / automation
window.pv = { state, player, setMode, applyLens, syncPanel, setSensorSpread, renderer, scene, camera, goTo, get place() { return world.id; }, get going() { return going; }, get world() { return world; } };
