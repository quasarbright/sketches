// The aperture over a portal that needs power (Mike: "apertures look cool", and a nod to Portal), and what's left of it
// once someone has gone through: it slams shut, shorts out and stays there as a wreck you can't get past.
const TAU = Math.PI * 2, N = 6;
const rnd = (n) => { const v = Math.sin(n * 91.7 + 4.3) * 43758.5453; return v - Math.floor(v); };
const clamp = (k) => Math.max(0, Math.min(1, k)), ramp = (k, a, b) => { const q = clamp((k - a) / (b - a)); return q * q * (3 - 2 * q); };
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

// ---------- the wreck ----------
export const SLAM_MS = 340, BURN_MS = 1300; // the blades slam, then it burns
const ring = (c, q, w, f) => { c.beginPath(); c.arc(.5, .5, q, 0, TAU); c.lineWidth = w; c.strokeStyle = f; c.stroke(); };
const poly = (c, pts, f, edgeCol, w = .018) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = f; c.fill(); if (edgeCol) { c.strokeStyle = edgeCol; c.lineWidth = w; c.lineJoin = "round"; c.stroke(); } };
const soot = (c, seed, f, R) => { c.beginPath(); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, q = R * (.86 + .14 * Math.sin(a * 3 + seed) + (i % 2 ? .1 * rnd(seed + i) : -.05)); c.lineTo(.5 + Math.cos(a) * q, .5 + Math.sin(a) * q); } c.closePath(); c.fillStyle = f; c.fill(); };
// ms: how long ago whoever it was went in (Infinity: long ago). W: its colors
export function wreck(c, ms, seed, W, r, kind = 1) {
  const t = Math.max(0, ms - SLAM_MS), heat = 1 - ramp(t, 120, BURN_MS - SLAM_MS), hit = t < 160 ? Math.sin(t / 160 * Math.PI) : 0;
  const hot = (col, k = 1) => (heat > 0 ? mix(col, heat > .7 ? "#ffd27a" : "#ff7a1f", Math.min(1, heat * k)) : col);
  c.save(); c.lineJoin = c.lineCap = "round";
  soot(c, seed, W.soot, .56);
  // the seat, dead: no color left in it, cracked open at two corners
  c.save(); c.beginPath(); c.roundRect(.075, .075, .85, .85, .15); c.fillStyle = W.pit; c.fill(); c.lineWidth = .115; c.strokeStyle = W.frame; c.stroke(); c.lineWidth = .022; c.strokeStyle = W.frameLight; c.beginPath(); c.roundRect(.03, .03, .94, .94, .18); c.stroke(); c.restore();
  for (const [x, y, s] of [[.9, .1, 1], [.08, .8, 2]]) poly(c, [[x - .09, y - .02], [x, y + .03], [x + .06, y - .07], [x + .1, y + .02], [x + .01, y + .1], [x - .05, y + .07]].map(([a, b], i) => [a + .03 * (rnd(seed + s + i) - .5), b]), W.crack);
  c.translate(.5, .5); c.scale(1 + .1 * hit, 1 + .1 * hit); c.translate(-.5, -.5);
  c.beginPath(); c.arc(.5, .5, r, 0, TAU); c.fillStyle = W.pit; c.fill();
  const R = pinsAt(r * .99), order = [2, 5, 1, 4, 0, 3];
  if (kind === 1) {
    // jammed: the same six blades, each stuck at an angle of its own and a little out of place, so they no longer meet
    // they lie in what's left of the ring, which has cracked in three places and come apart
    for (const [w, f] of [[.125, W.side], [.085, W.ring]]) for (const [a0, a1, x, y] of [[.25, 2.2, .012, .02], [2.45, 3.95, -.022, .004], [4.2, 6.2, .01, -.016]]) { c.beginPath(); c.arc(.5 + x, .5 + y, r + .012, a0, a1); c.lineCap = "butt"; c.lineWidth = w; c.strokeStyle = f; c.stroke(); }
    for (const i of order) {
      const k = (n) => rnd(seed * 5 + i * 3 + n), P = blade(i, r * .93, -(.04 + .3 * k(0)), false).map(([x, y]) => [x + .06 * (k(1) - .5), y + .06 * (k(2) - .5) - .01]);
      // a little smaller than they were, so there are gaps between them you can see the hole through
      const m = [0, 1].map((n) => (P[0][n] + P[1][n] + P[2][n]) / 3), Q = P.map(([x, y]) => [m[0] + (x - m[0]) * .86, m[1] + (y - m[1]) * .86]);
      poly(c, Q.map(([x, y]) => [x, y + .035]), W.side); poly(c, Q, mix(W.blade, W.bladeLight, [.7, .3, .1, .2, .5, .95][i]), hot(W.edge), .022);
    }
  } else {
    // burst: the blades have been blown up out of the ring and folded back over it, points outward
    ring(c, r + .005, .07, W.frame); ring(c, r + .035, .014, W.frameLight);
    for (const i of order) {
      const k = (n) => rnd(seed * 5 + i * 3 + n), a = (i + .5) * WIDE - Math.PI / 2, at = (q, b, dy = 0) => [.5 + Math.cos(b) * q, .5 + Math.sin(b) * q + dy], far = .5 + .1 * k(0), lean = (k(1) - .5) * .5;
      const pts = [at(r * .68, a - WIDE * .46), at(far, a + lean, -.05), at(r * .68, a + WIDE * .46)];
      poly(c, pts.map(([x, y]) => [x + .01, y + .05]), W.side); poly(c, pts, mix(W.blade, W.bladeLight, [.7, .3, 0, .15, .5, .9][i]), hot(W.edge), .026);
    }
    poly(c, Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU, q = .2 + .05 * rnd(seed + i * 2); return [.5 + Math.cos(a) * q, .5 + Math.sin(a) * q]; }), hot(W.pit));
    for (const i of [0, 1, 2]) { const k = (n) => rnd(seed * 9 + i * 4 + n), a = i * 2.1 + k(0), x = .5 + .08 * Math.cos(a), y = .5 + .08 * Math.sin(a); poly(c, [[x - .12, y + .05], [x + .05 * k(1), y - .13], [x + .11, y + .06 * k(2)]], mix(W.blade, W.bladeLight, .3 + .3 * i), hot(W.edge)); }
  }
  c.restore();
}
// the flash and the sparks, over everything round it
export function sparks(c, ms, seed) {
  const t = ms - SLAM_MS; if (t < 0 || t > 720) return;
  c.save(); c.lineCap = "round";
  if (t < 90) { const g = c.createRadialGradient(.5, .5, 0, .5, .5, .95); g.addColorStop(0, "rgba(255,250,225,.95)"); g.addColorStop(.35, "rgba(255,205,110,.6)"); g.addColorStop(1, "rgba(255,150,40,0)"); c.globalAlpha = 1 - t / 90 * .6; c.fillStyle = g; c.fillRect(-.6, -.6, 2.2, 2.2); c.globalAlpha = 1; }
  for (let i = 0; i < 26; i++) {
    const late = i < 16 ? 0 : 170 + 130 * rnd(seed + i), life = 260 + 260 * rnd(seed * 2 + i), q = (t - late) / life; if (q <= 0 || q >= 1) continue;
    const a = rnd(seed * 3 + i) * TAU, v = .55 + .75 * rnd(seed * 4 + i), at = (k) => { const d = .15 + v * (1 - (1 - k) ** 2); return [.5 + Math.cos(a) * d, .5 + Math.sin(a) * d * .85 + .35 * k * k]; }, [x, y] = at(q), [u, w] = at(Math.max(0, q - .12));
    c.beginPath(); c.moveTo(u, w); c.lineTo(x, y); c.strokeStyle = i % 3 ? "#ffb52e" : "#fff3c9"; c.lineWidth = .045 * (1 - q * .75); c.stroke();
  }
  c.restore();
}
