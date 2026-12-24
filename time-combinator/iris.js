// The aperture over a portal that needs power (Mike: "apertures look cool", and a nod to Portal).
const TAU = Math.PI * 2, N = 6;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => { const p = hex(a), q = hex(b); return "#" + p.map((v, i) => Math.round(v * (1 - k) + q[i] * k).toString(16).padStart(2, "0")).join(""); };
// A real iris: six rigid triangles. Shut, their tips all meet in the exact middle. Each one turns on a pin of its own, at a
// corner of the hexagon they make, all by the same angle, so the hole is a hexagon that grows from a point while the
// blades slide away under the ring. At 60 degrees every one of them is out of sight. Nothing is scaled, bent or faded.
const WIDE = TAU / N, pin = (i, R) => [.5 + Math.cos(i * WIDE - Math.PI / 2) * R, .5 + Math.sin(i * WIDE - Math.PI / 2) * R];
const pinsAt = (r) => r / Math.cos(Math.PI / N); // the hexagon goes round the ring, so shut there's no gap at its edge
// a blade: its pin, its tip in the middle, and the corners behind. It goes on under the blades after it, past the
// triangle you see, so no gap opens between them as they turn
const blade = (i, R, turn, wide = true) => { const [px, py] = pin(i, R), C = Math.cos(turn), S = Math.sin(turn); return [[px, py], pin(i + 1, R), ...(wide ? [pin(i + 2, R), pin(i + 3, R)] : [[.5, .5]])].map(([x, y]) => [px + (x - px) * C - (y - py) * S, py + (x - px) * S + (y - py) * C]); };
const trace = (c, pts) => { pts.forEach(([x, y], n) => (n ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
const shade = (i, H) => mix(H.lid, H.lite, [.75, .35, .05, .2, .6, 1][i]); // each plate catches the light by the way it faces
// on: how far open, 0 to 1
export function aperture(c, on, r, H) {
  c.save(); c.lineJoin = "round";
  if (on < 1) {
    const R = pinsAt(r), all = Array.from({ length: N }, (_, i) => blade(i, R, -on * WIDE)); // each tip swings over its own side, away from the middle
    c.beginPath(); c.arc(.5, .5, r, 0, TAU); c.clip();
    all.forEach((pts, i) => {
      // every blade lies over the one before it and under the one after it, all the way round
      c.save(); for (const n of [1, 2]) { c.beginPath(); c.rect(-1, -1, 3, 3); trace(c, all[(i + n) % N]); c.clip("evenodd"); }
      c.beginPath(); trace(c, pts); c.fillStyle = shade(i, H); c.fill(); c.strokeStyle = H.seam; c.lineWidth = .034; c.stroke();
      // the light along the edge that meets the hole
      const a = pts[0], b = pts.at(-1), d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / d * .028, ny = (b[0] - a[0]) / d * .028;
      c.beginPath(); c.moveTo(a[0] - nx, a[1] - ny); c.lineTo(b[0] - nx, b[1] - ny); c.strokeStyle = H.glint; c.lineWidth = .014; c.stroke(); c.restore();
    });
  }
  c.restore(); c.save(); c.strokeStyle = H.seam; c.lineWidth = .075; c.beginPath(); c.arc(.5, .5, r + .012, 0, TAU); c.stroke(); c.strokeStyle = H.rim; c.lineWidth = .045; c.stroke(); c.restore();
}
