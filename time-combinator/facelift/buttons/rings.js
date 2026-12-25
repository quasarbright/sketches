// Time going by down in a portal or a locker: ring after ring of its own shape, sinking away and as wavy as its edge (Mike:
// "I like how you have the concentric squares", "wavier, kind of like the outside of the portal"). They're evenly spaced
// and each comes and goes softly at the ends of its way, so the whole never gets brighter or darker: no pulse.
// edge(a) is how far out the shape is at angle a, t is in seconds.
export const RINGS = { on: true }; // portal.check.cjs turns them off to see that nothing else moves
const N = 4;
export function rings(c, t, edge, color, alpha = .55) {
  if (!RINGS.on) return;
  c.save(); const was = c.globalAlpha; c.strokeStyle = color; c.lineJoin = "round";
  for (let i = 0; i < N; i++) {
    const at = i / N + t * .11, k = at % 1, n = Math.floor(at) * N - i, size = 1 - k * .85; // n: which ring it is, so each waves its own way
    const wave = (a) => .026 * (1 - k * .45) * (Math.sin(a * 5 + t * 1.04 + n * 1.9) * .6 + Math.sin(a * 8 - t * 1.4 + n * 2.7) * .4);
    c.globalAlpha = was * alpha * Math.sin(Math.PI * k); c.lineWidth = .024; c.beginPath();
    for (let j = 0; j <= 72; j++) { const a = j / 72 * Math.PI * 2, q = edge(a) * size + wave(a); c.lineTo(.5 + Math.cos(a) * q, .5 + Math.sin(a) * q); }
    c.closePath(); c.stroke();
  }
  c.restore();
}
