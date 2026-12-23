// The snake's head: a hinged mouth, eyes that blink, and a forked tongue. It's drawn around the end
// of the neck, looking down -z. pose() moves the parts; move() decides what they do as time passes.
import * as THREE from "three";
import { createHat } from "./hat.mjs";

// Everything is in the game's units. The lips, the jaw and the skull are all cut from one smooth shape:
// rows from nose to neck, each with a half-width, a height above the lips, a depth below them, and how
// high the lips sit. The lips rise at the back, which is the smile.
const SIZE = 1.15;
const ROWS = [
  [-1.16, 0.000, 0.000, 0.000, -0.050],
  [-1.15, 0.180, 0.140, 0.075, -0.050],
  [-1.07, 0.300, 0.245, 0.125, -0.056],  // a blunt, rounded nose
  [-0.92, 0.375, 0.300, 0.175, -0.075],
  [-0.68, 0.520, 0.400, 0.230, -0.100],
  [-0.34, 0.660, 0.495, 0.290, -0.075],  // widest at the back of the jaw
  [0.02, 0.620, 0.470, 0.355, 0.055],   // the corners of the mouth, where the jaws hinge
  [0.26, 0.49, 0.42, 0.40, 0.01],
  [0.44, 0.38, 0.37, 0.37, 0.00],     // from here it's inside the neck, so a sharp turn doesn't show its edge
  [0.62, 0.20, 0.20, 0.20, 0.00],
].map((r) => r.map((x) => x * SIZE));
const LAST = ROWS.length - 1, CORNER = 6 / LAST;
const HINGE = [0, ROWS[6][4], ROWS[6][0]], LIP = ROWS[0][4], NECK = 0.45;
export const NOSE = -ROWS[0][0];    // how far the nose is ahead of the end of the neck
const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const line = (f) => new THREE.CatmullRomCurve3(ROWS.map(f), false, "centripetal");
const above = line((r) => new THREE.Vector3(r[0], r[1], r[2])), below = line((r) => new THREE.Vector3(r[3], r[4], 0));
const rowAt = (t) => { const a = above.getPoint(t), b = below.getPoint(t), up = (x) => Math.max(0, x); return { z: a.x, wide: up(a.y), up: up(a.z), down: up(b.x), lip: b.y }; };

// the first green stretch runs a bit longer on the face, so the eyes sit on green and not on the dark ring
const alongTop = [0];
for (let i = 1; i <= 200; i++) { const a = rowAt((i - 1) / 200), b = rowAt(i / 200); alongTop.push(alongTop[i - 1] + Math.hypot(b.z - a.z, 0.7 * (b.up + b.lip - a.up - a.lip))); }
const at = (t) => { const i = Math.min(199, Math.floor(t * 200)), f = t * 200 - i; return alongTop[i] * (1 - f) + alongTop[i + 1] * f; };
const ringAt = (t) => { const u = at(t) / alongTop[200]; return u - 0.1 * Math.sin(Math.PI * u); };

/** A sheet from row t0 to row t1, arching from the right lip over to the left one. h(row, k, t) is the
 *  height at angle k * PI; negative goes below the lips. The scales keep the size they have on the body. */
function sheet(t0, t1, rings, sides, h, facesDown, narrow = 1) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const u = i / rings, t = t0 + (t1 - t0) * (t0 ? u : u ** 1.5), r = rowAt(t); // finer rings at the round nose
    const girth = Math.hypot(r.wide, h(r, 0.5, 1)) / Math.SQRT2 / NECK / 2, belly = h(r, 0.5, 1) < 0;
    for (let j = 0; j <= sides; j++) {
      const k = j / sides;
      pos.push(Math.cos(k * Math.PI) * r.wide * narrow, r.lip + h(r, k, t) * narrow, r.z + (narrow < 0.96 ? 0.05 * (1 - t / CORNER) : 0)); // the lining sits just inside the lips
      uv.push(belly ? (0.5 - k) * girth : 0.5 + (k - 0.5) * girth, 1 - ringAt(t));
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    idx.push(...(facesDown ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const arc = (k) => Math.abs(Math.sin(k * Math.PI));
const DOME = (r, k) => arc(k) * r.up, CHIN = (r, k) => -arc(k) * r.down;
const ROOF = (r, k, t) => 0.34 * r.up * arc(k) ** 5 * Math.min(1, t * 5); // hollow, so an egg fits
const FLOOR = (r, k, t) => -0.72 * r.down * arc(k) ** 0.8 * Math.min(1, t * 5);

/** Several colored shapes as one, so each reflection of the head is only a few things to draw. */
function join(parts) {
  const pos = [], normal = [], uv = [], color = [], idx = [];
  for (const [g, tint] of parts) {
    const c = new THREE.Color(tint), from = pos.length / 3, n = g.attributes.position.count;
    pos.push(...g.attributes.position.array); normal.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    for (let i = 0; i < n; i++) color.push(c.r, c.g, c.b);
    for (const i of g.index.array) idx.push(from + i);
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [["position", pos, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", color, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(idx);
  return g;
}

const EYE = { x: 0.452, y: 0.125, z: -0.80, r: 0.165, out: 1.0, up: 0.3 }; // small shiny beads, wide on the sides
const TONGUE = { long: 0.95, fork: 0.62, rows: 22, sides: 6 };

/** Flatten whatever part of a shape hangs into the mouth. */
function aboveLips(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), r = Math.max(1, ROWS.findIndex((row) => row[0] > z)), a = ROWS[r - 1], b = ROWS[r];
    p.setY(i, Math.max(p.getY(i), a[4] + ((b[4] - a[4]) * (z - a[0])) / (b[0] - a[0]) + 0.09));
  }
  return g;
}

export function createHead() {
  const group = new THREE.Group(), top = new THREE.Group(), jaw = new THREE.Group();
  group.add(top, jaw);
  for (const g of [top, jaw]) g.position.set(...HINGE);
  const parts = [];
  const part = (parent, geometry, material) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = m.receiveShadow = true;
    if (parent !== group) m.position.set(...HINGE).negate(); // everything is measured from the end of the neck
    parent.add(m); parts.push(m);
    return m;
  };
  const scalp = new THREE.MeshStandardMaterial({ color: "#2f9d57", roughness: 0.45 });
  const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide });

  // the top: skull, roof of the mouth, throat, eyes, nostrils, cheeks
  const skull = sheet(0, 1, 56, 48, DOME), rest0 = skull.attributes.position.clone(), normal0 = skull.attributes.normal.clone();
  part(group, skull, scalp);
  let tipped = 0;
  /** Tip the skull back with the top of the mouth, but bend it at the back so it stays joined to the neck. */
  function tipSkull(angle) {
    if (angle === tipped) return;
    tipped = angle;
    const { position: P, normal: N } = skull.attributes;
    for (let i = 0; i < P.count; i++) {
      const y = rest0.getY(i) - HINGE[1], z = rest0.getZ(i) - HINGE[2], a = angle * (1 - ease(-0.3, 0.4, z)), c = Math.cos(a), s = Math.sin(a);
      P.setY(i, HINGE[1] + y * c - z * s); P.setZ(i, HINGE[2] + y * s + z * c);
      N.setY(i, normal0.getY(i) * c - normal0.getZ(i) * s); N.setZ(i, normal0.getY(i) * s + normal0.getZ(i) * c);
    }
    P.needsUpdate = N.needsUpdate = true;
  }
  part(group, sheet(CORNER, 1, 16, 36, CHIN, true), scalp); // under the neck: stays put when the mouth opens
  const ball = (x, y, z, r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 24, 16).scale(sx, sy, sz).translate(x, y, z);
  // little fangs, whose tips show over the lower lip even when the mouth is shut
  const fang = (s) => {
    const g = new THREE.ConeGeometry(0.046, 0.2, 16, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = 0.5 + p.getY(i) / 0.2; p.setZ(i, p.getZ(i) + 0.05 * t * t); } // curved back toward the tip
    g.rotateZ(Math.PI); g.computeVertexNormals();
    // rooted in the edge of the upper lip, just outside the lower one, so nothing covers the join
    let t = 0; while (rowAt(t).z < -1.165) t += 0.001;
    const lip = rowAt(t);
    return g.translate(s * (lip.wide - 0.026), lip.lip + 0.003 - 0.1, lip.z);
  };
  const face = [[sheet(0, CORNER, 40, 28, ROOF, true, 0.95), "#ff8fa0"], [ball(0, 0.035, -0.115, 1, 0.575, 0.345, 0.138), "#a8324a"]];
  for (const s of [-1, 1]) {
    // each eye is a black bead with one bright shine
    const cap = (size, angle, right = 0, high = 0) => new THREE.SphereGeometry(EYE.r * size, 28, 14, 0, Math.PI * 2, 0, angle)
      .rotateX(-Math.PI / 2 + high).rotateY(-s * right).rotateX(EYE.up).rotateY(-s * EYE.out).translate(s * EYE.x, EYE.y, EYE.z);
    face.push([ball(s * EYE.x, EYE.y, EYE.z, EYE.r), "#0a0d0b"], [cap(1.03, 0.28, -0.3, 0.42), "#ffffff"],
      [ball(s * 0.12, 0.09, -1.312, 0.03, 1, 0.8, 0.8), "#0a0d0b"], [fang(s), new THREE.Color(2.1, 2.05, 1.9)]);
  }
  part(top, join(face), painted);

  // the jaw: a pale chin and the floor of the mouth
  part(jaw, join([[sheet(0, CORNER, 44, 36, CHIN, true, 0.965), "#b4e59a"], [sheet(0, CORNER, 40, 28, FLOOR, false, 0.95), "#ff8fa0"]]), painted);

  // eyelids: shells that roll forward over the eyes
  const lids = part(top, join([-1, 1].map((s) => [new THREE.SphereGeometry(EYE.r * 1.07, 32, 18, 0, Math.PI * 2, 0, 1.9).translate(s * EYE.x, 0, 0), "#3fc27a"])), painted);
  lids.position.add(new THREE.Vector3(0, EYE.y, EYE.z));

  const hat = createHat();
  hat.position.sub(top.position); // like the other parts, it's measured from the end of the neck
  top.add(hat); parts.push(hat);

  // the tongue: a flat strip that splits in two, rebuilt whenever it moves
  const ROWS = TONGUE.rows + 1, tongueGeo = new THREE.BufferGeometry();
  {
    const idx = [], n = TONGUE.sides;
    for (let f = 0; f < 2; f++) for (let r = 0; r < TONGUE.rows; r++) for (let k = 0; k < n; k++) {
      const a = (f * ROWS + r) * n + k, b = (f * ROWS + r) * n + ((k + 1) % n);
      idx.push(a, a + n, b, b, a + n, b + n);
    }
    tongueGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(2 * ROWS * n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    tongueGeo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(2 * ROWS * n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    tongueGeo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(2 * ROWS * n * 2), 2));
    tongueGeo.setIndex(idx);
  }
  const tongue = part(group, tongueGeo, new THREE.MeshStandardMaterial({ color: "#ff4d68", roughness: 0.4, side: THREE.DoubleSide }));
  tongue.frustumCulled = false;
  function bendTongue({ out, bend, wave, phase, side }) {
    tongue.userData.on = tongue.visible = out > 0.02;
    if (!tongue.visible) return;
    const n = TONGUE.sides, P = tongueGeo.attributes.position, step = TONGUE.long / TONGUE.rows;
    let y = LIP - 0.03, z = -NOSE + 0.09 + TONGUE.long * (1 - out), x = 0;
    for (let r = 0; r < ROWS; r++) {
      const t = r / TONGUE.rows, free = clamp((-NOSE + 0.1 - z) / 0.5); // only the part outside the lips bends
      const pitch = free * (bend + wave * Math.sin(phase - t * 3.2)), yaw = free * side;
      const split = clamp((t - TONGUE.fork) / (1 - TONGUE.fork)), thin = 1 - 0.75 * split;
      for (let f = 0; f < 2; f++) for (let k = 0; k < n; k++) {
        const a = (k / n) * 2 * Math.PI, s = f ? 1 : -1;
        P.setXYZ((f * ROWS + r) * n + k,
          x + s * (0.03 + 0.17 * split ** 1.3) + Math.cos(a) * 0.052 * thin,
          y + Math.sin(a) * 0.028 * thin * Math.cos(pitch) + 0.05 * split * split,
          z + Math.sin(a) * 0.028 * thin * Math.sin(pitch));
      }
      y += Math.sin(pitch) * step; z -= Math.cos(pitch) * Math.cos(yaw) * step; x += Math.sin(yaw) * step;
    }
    P.needsUpdate = true;
    tongueGeo.computeVertexNormals();
  }

  /** mouth and shut (the eyelids) go from 0 to 1. The tongue: how far out, which way it bends (up is
   *  positive, side is to its right), and how big a wave is running along it. */
  function pose({ mouth = 0, shut = 0, tongue: t = 0, bend = 0, side = 0, wave = 0, phase = 0 } = {}) {
    top.rotation.x = 0.26 * mouth;
    tipSkull(top.rotation.x);
    jaw.rotation.x = -0.96 * mouth;
    lids.userData.on = lids.visible = shut > 0.02; // open eyes show no lids: with them it looks like a frog
    lids.rotation.x = 0.35 - 1.8 * shut;
    bendTongue({ out: t, bend, side, wave, phase });
  }

  // ---------- what it does by itself ----------
  // Now and then the tongue comes out: usually it waves up and down like a real snake's, sometimes it
  // does that twice, and sometimes it just pokes out for a moment.
  const now = { mouth: 0, tongue: 0, bend: 0, side: 0, wave: 0, phase: 0, shut: 0 };
  let act = null, rest = 3, blink = 2, happy = 9;
  const ACTS = { wag: 0.95, double: 1.5, poke: 1.1 };
  /** Stick the tongue out: "wag", "double" or "poke". */
  function stick(is, side = 0) { rest = 8 + Math.random() * 10; act = { is, t: 0, side }; head.onTongue?.(is); }
  /** want: how open the mouth should be. dead: stop fidgeting ("wall" leaves the tongue hanging out). */
  function move(dt, { want = 0, dead = null } = {}) {
    const toward = (k, v, rate) => { now[k] += (v - now[k]) * (1 - Math.exp(-dt * rate)); };
    toward("mouth", want, 20);
    happy += dt;
    blink -= dt;
    if (blink < -0.16) blink = 1.6 + Math.random() * 3;
    now.shut = Math.max(blink < 0 ? Math.sin((-blink / 0.16) * Math.PI) : 0, happy < 0.5 ? ease(0, 0.08, happy) * ease(0.5, 0.36, happy) : 0);
    // the tongue keeps its own time. If that comes around an egg, it skips a turn, so it's never a habit after eating
    rest -= dt;
    const busy = dead || want > 0.05;
    if (busy) act = null;
    if (rest < 0 && (busy || happy < 1.5)) rest = 3 + Math.random() * 6;
    if (act) { act.t += dt; if (act.t > ACTS[act.is]) act = null; }
    else if (rest < 0) { const r = Math.random(); stick(r < 0.5 ? "wag" : r < 0.68 ? "double" : "poke", (Math.random() - 0.5) * 0.7); }
    if (dead === "wall") { toward("tongue", 0.5, 7); toward("bend", -2, 7); toward("side", 0.75, 7); toward("wave", 0, 9); return; }
    if (!act) { toward("tongue", 0, 26); toward("wave", 0, 20); return; }
    const { is, t } = act, long = ACTS[is];
    const dip = is === "double" ? 1 - 0.8 * ease(0.6, 0.7, t) * ease(0.9, 0.78, t) : 1;
    now.tongue = ease(0, 0.13, t) * ease(long, long - 0.15, t) * dip;
    now.side = act.side;
    now.phase = t * 27;
    now.wave = is === "poke" ? 0.06 : 1.05 * ease(0.08, 0.2, t);
    now.bend = is === "poke" ? -0.45 * ease(0.1, 0.5, t) : -0.1;
  }

  pose();
  const head = { group, parts, hat, scalp, pose, move, now, gulp() { happy = 0; }, stick, onTongue: null };
  return head;
}
