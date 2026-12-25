// A portal or a locker that's used up melts into goo, thick and quite still from then on (Mike: "the table can just melt into
// goo, and so can the portal").
// melt(c, edge, colors, k, seed, under, high, drops):
//   edge(a)  how far out the thing is at angle a, so round ones and square ones both leave their own shape
//   colors   { side, top, light, shine }
//   k        how far it has melted, 0 (not at all) to 1 (all goo)
//   seed     which splat it is
//   under(c) draws the thing as it was, whoever is in it included. It shows through the hole until the goo has closed it
//   drops    how big the loose drops round it are, 0 to 1: none under a crate, where they'd stick out like dirt (Pam)
//   high     a thick lump that stops you, or a flat stain you can walk over
const TAU = Math.PI * 2, rnd = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const ramp = (k, a, b) => { const q = Math.max(0, Math.min(1, (k - a) / (b - a))); return q * q * (3 - 2 * q); };
export function melt(c, edge, colors, k = 1, seed = 0, under, high = true, drops = 1) {
  const p = [0, 1, 2].map((n) => rnd(seed * 7 + n) * TAU), wavy = (a) => .05 * Math.sin(a * 2 + p[2]) + .055 * Math.sin(a * 3 + p[0]) + .04 * Math.sin(a * 5 + p[1]) + .025 * Math.sin(a * 7 + p[2]);
  // its edge goes soft and sags into a puddle, while goo runs in from the rim until the hole has closed
  const soft = ramp(k, 0, .6), sag = ramp(k, .1, .9), shut = ramp(k, .05, .8), thick = high ? ramp(k, .3, 1) : 0;
  const out = (a) => edge(a) * (1.1 - .2 * sag + (wavy(a) + .07 * Math.sin(Math.PI * sag) * Math.sin(a * 5 + p[1])) * soft), hole = (a) => edge(a) * (1 - shut) * (1 + 2.6 * wavy(a + 1) * soft);
  const path = (r, dy, back) => { for (let i = 0; i <= 72; i++) { const a = (back ? 72 - i : i) / 72 * TAU, q = r(a); c[i ? "lineTo" : "moveTo"](.5 + Math.cos(a) * q, .5 + dy + Math.sin(a) * q); } c.closePath(); };
  const dot = (x, y, rx, ry, turn, f) => { if (rx <= 0) return; c.fillStyle = f; c.beginPath(); c.ellipse(.5 + x, .5 + y, rx, ry, turn, 0, TAU); c.fill(); };
  if (k <= 0) return under?.(c);
  if (shut < 1 && under) { const gone = ramp(k, 0, .3); c.save(); c.beginPath(); path((a) => Math.max(out(a) * .97, edge(a) * 1.4 * (1 - gone)), 0); c.clip(); under(c); c.restore(); }
  c.save();
  // drops that run off it
  for (let n = 0; n < 3; n++) { const go = ramp(k, .3 + n * .08, .75 + n * .08), a = p[0] + n * 2.1 + rnd(seed + n) * .8, d = edge(a) * (.8 + .34 * go), r = (.034 + .022 * rnd(seed * 3 + n)) * go * drops, x = Math.cos(a) * d, y = Math.sin(a) * d; if (high) dot(x, y + .018, r, r, 0, colors.side); dot(x, y, r, r * .9, 0, colors.top); }
  const layer = (size, dy, f, inner = hole) => { c.beginPath(); path((a) => out(a) * size, dy); if (shut < 1) path(inner, 0, true); c.fillStyle = f; c.fill(); };
  layer(1.01, .04 * thick, colors.side); layer(.98, -.02 * thick, colors.top);
  // the raised middle, once there is one, and the light on it
  const up = ramp(k, .55, 1), on = ramp(k, .75, 1);
  if (up > 0 && high) { c.beginPath(); path((a) => out(a) * .68 * up, -.045 * thick); c.fillStyle = colors.light; c.fill(); }
  if (high) dot(-.13, -.17, .085 * on, .036 * on, -.5, colors.shine); if (high) dot(-.01, -.215, .022 * on, .017 * on, 0, colors.shine);
  c.restore();
}
