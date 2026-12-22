// The snake's top hat: black, wider at the top, with a silver band. createHat() returns one mesh, placed
// in the head's own coordinates (the end of the neck is the origin, -z is ahead, +y is up). Attach it to
// the part of the head that tips back with the mouth. fitHat() folds it down like an opera hat when
// there's a wall right above it.
import * as THREE from "three";

const AT = { y: 0.51, z: -0.51, tip: -0.2 };  // where the middle of the brim is, and how far the hat leans forward
export const BRIM = 0.54;                      // how wide the brim reaches from the middle
const LOW = 0.315, HIGH = 0.395, TALL = 0.53;  // the crown: its radius at the brim and at the top, and its height
const BAND = 0.105, EDGE = 0.02;               // height of the band, and half the thickness of the brim
const BLACK = "#1a1a1d", LID = "#333337", SILVER = "#c9c9ce", INSIDE = "#101012";

const side = (h) => LOW + (HIGH - LOW) * (Math.max(0, h) / TALL) ** 1.7;
const wall = (from, to, out) => Array.from({ length: 11 }, (_, i) => { const h = from + ((to - from) * i) / 10; return [side(h) + out, h]; });

export function createHat() {
  const rim = Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * Math.PI; return [BRIM - EDGE + Math.cos(a) * EDGE, Math.sin(a) * EDGE]; });
  const lip = side(TALL), top = TALL + 0.012;
  const shapes = [ // [radius, height] outlines, spun around
    [[[0.2, -EDGE], ...rim, [0.2, EDGE]], BLACK],
    [[...wall(0, TALL, 0), [lip - 0.008, top], [lip - 0.022, top]], BLACK],
    [[[lip - 0.022, top], [lip - 0.03, TALL], [0, TALL]], LID],
    [[...wall(EDGE, BAND + EDGE, 0.012), [side(BAND + EDGE) - 0.01, BAND + EDGE]], SILVER],
    [[[0, -0.2], [0.27, -0.2], [0.3, 0]], INSIDE], // goes down into the skull, so no light shows under the hat
  ];
  const pos = [], normal = [], uv = [], color = [], idx = [];
  for (const [outline, tint] of shapes) {
    const g = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 56), c = new THREE.Color(tint), from = pos.length / 3;
    pos.push(...g.attributes.position.array); normal.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    for (let i = 0; i < g.attributes.position.count; i++) color.push(c.r, c.g, c.b);
    for (const i of g.index.array) idx.push(from + i);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a, n] of [["position", pos, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", color, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(idx);
  const hat = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }));
  hat.castShadow = hat.receiveShadow = true;
  hat.position.set(0, AT.y, AT.z);
  hat.rotation.x = AT.tip;
  return hat;
}

/** Squash the hat so its top stays inside a room that goes from -half to half. */
export function fitHat(hat, half) {
  hat.scale.y = 1;
  hat.updateWorldMatrix(true, false);
  const m = hat.matrixWorld.elements;
  let tall = TALL;
  for (let k = 0; k < 3; k++) {
    const rise = Math.abs(m[4 + k]), from = Math.sign(m[4 + k]) * m[12 + k]; // the way up, and where the brim is
    if (rise > 0.3) tall = Math.min(tall, (half - 0.03 - from - HIGH * Math.sqrt(Math.max(0, 1 - rise * rise))) / rise);
  }
  hat.scale.y = Math.max(0.12, tall / TALL);
  hat.updateMatrixWorld(true);
}
