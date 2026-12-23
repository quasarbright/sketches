// What a marble looks like, for every place one shows up.
import * as THREE from "three";
import { RADIUS } from "./motion.js";

export const marbleGeo = new THREE.SphereGeometry(RADIUS, 28, 18);
// Kinds of marbles, after real ones. The looks don't mean anything, but they make one easy to follow.
// Each is painted on a flat map of the ball: x goes around it (and wraps), y from pole to pole.
const W = 512, H = 256;
// ribbons from pole to pole, twisting on the way: [where, width, color], all in turns around the ball
function ribbons(g, twist, list, wavy = 0.04) {
  for (const [at, wide, color] of list) {
    g.fillStyle = color;
    const edge = (side) => Array.from({ length: H / 4 + 1 }, (_, i) => {
      const v = (i * 4) / H, x = at + twist * v + wavy * Math.sin(v * 9 + at * 20), half = wide * (0.7 + 22.5 * wavy * 0.5 * Math.sin(v * 7 + at * 11));
      return [(x + side * half) * W, i * 4];
    });
    const shape = [...edge(-1), ...edge(1).reverse()], xs = shape.map((p) => p[0]);
    for (let k = -Math.ceil(Math.max(...xs) / W); k <= Math.ceil(-Math.min(...xs) / W) + 1; k++) {   // wrapped around
      g.beginPath(); for (const [x, y] of shape) g.lineTo(x + k * W, y); g.fill();
    }
  }
}
const thirds = (at, wide, color, n = 3) => Array.from({ length: n }, (_, k) => [at + k / n, wide, color]);
const LOOKS = [
  // black glass with an electric blue swirl
  ["#0b0d14", (g) => ribbons(g, 0.6, [...thirds(0, 0.075, "#0a4fd8"), ...thirds(0, 0.04, "#38b6ff"), ...thirds(0.15, 0.012, "#bfeaff")])],
  // tiger: black stripes on amber
  ["#f59a14", (g) => ribbons(g, 0.25, [...thirds(0.06, 0.03, "#ffd34d", 6), ...thirds(0, 0.036, "#1a0d05", 6)], 0.05)],
  // galaxy: deep violet with clouds and stars
  ["#0d0820", (g, r) => {
    for (const [c, n] of [["#6a24d8", 9], ["#d22c9c", 6], ["#1f6bff", 6]]) for (let i = 0; i < n; i++) {
      const x = r() * W, y = (0.2 + 0.6 * r()) * H, s = 25 + r() * 45;
      for (const k of [-W, 0, W]) { const f = g.createRadialGradient(x + k, y, 0, x + k, y, s); f.addColorStop(0, c + "bb"); f.addColorStop(1, c + "00"); g.fillStyle = f; g.fillRect(x + k - s, y - s, 2 * s, 2 * s); }
    }
    g.fillStyle = "#fff"; for (let i = 0; i < 130; i++) { const s = 1.5 + r() * r() * 5; g.beginPath(); g.arc(r() * W, r() * H, s / 2 + 0.4, 0, 7); g.fill(); }
  }],
  // corkscrew: two colors wound around each other
  ["#d3152f", (g) => ribbons(g, 1.5, [[0, 0.13, "#15100f"], [0.5, 0.13, "#15100f"]], 0)],
  // cat's eye: pale clear glass with a colored blade inside
  ["#b9e4dc", (g) => { const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, "#8fd0c4"); f.addColorStop(0.5, "#dcf7f0"); f.addColorStop(1, "#8fd0c4"); g.fillStyle = f; g.fillRect(0, 0, W, H); for (const [at, c, d] of [[0.12, "#0b7a3c", "#f4d21f"], [0.62, "#0b7a3c", "#f4d21f"]]) for (const [k, wide] of [[c, 0.12], [d, 0.045]]) { g.fillStyle = k; g.beginPath(); g.ellipse(at * W, H / 2, wide * W, H * 0.46, 0, 0, 7); g.fill(); } }],
  // black with lava cracks
  ["#120a0a", (g) => ribbons(g, -0.7, [...thirds(0, 0.05, "#c42207", 4), ...thirds(0, 0.024, "#ff8a1f", 4), ...thirds(0.12, 0.008, "#ffd257", 4)], 0.05)],
  // the classic: white swirls in cobalt
  ["#1450c8", (g) => ribbons(g, 0.55, [...thirds(0, 0.055, "#ffffff"), ...thirds(0.13, 0.03, "#7fd4ff")])],
  // black and lime
  ["#0c120c", (g) => ribbons(g, 1, [...thirds(0, 0.07, "#8fe31a", 2), ...thirds(0.09, 0.014, "#e9ffb0", 2), ...thirds(0.3, 0.02, "#2c7d17", 2)])],
  // hot pink, purple and black
  ["#f0318f", (g) => ribbons(g, 0.8, [...thirds(0, 0.06, "#23093f"), ...thirds(0.12, 0.03, "#8d35ff")])],
];
const glasses = [];
export const SHARED = new Set();   // nobody throws these away
export function glass(id) {
  const i = (id - 1) % LOOKS.length;
  if (glasses[i]) return glasses[i];
  const [base, paint] = LOOKS[i], c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"); let seed = 11 + i;
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  paint(g, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = 4;
  glasses[i] = new THREE.MeshPhysicalMaterial({ map, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.15 });
  SHARED.add(glasses[i]);
  return glasses[i];
}
