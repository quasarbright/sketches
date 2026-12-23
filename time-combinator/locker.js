// The locker: a portal for batteries, so it's the batteries' green (Mike: "batteries are the only thing that can go through
// it"). It's square where a robot's portal is round, and its edge wavers, where a socket's is a flat, still frame with a
// cable to it. What's in it (Mike):
//   offer  the battery nobody has put there yet: see-through and wavering, since it doesn't quite exist
//   full   a battery somebody did put there, as solid as any other
//   when   once it's taken: the turn your first self takes it, written the way a portal says t=0
// offer and full go from 0 to 1 (a picture of one, with nothing said, shows offer), and stood is how far someone covers it.
import { K } from "./look.js?v=1798041892";
const HALF = .365; // from the middle to a side
// round the square, with soft corners: how far out the edge is at angle a
const edge = (a) => HALF / Math.pow(Math.pow(Math.abs(Math.cos(a)), 6) + Math.pow(Math.abs(Math.sin(a)), 6), 1 / 6);
const loop = (c, r) => { c.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, q = r(a); c.lineTo(.5 + Math.cos(a) * q, .5 + Math.sin(a) * q); } c.closePath(); };
export function lockerArt(c, o, { battery, T, faded, px }) {
  const P = K.locker, t = (o.now ?? 0) % 10000, full = o.full ?? 0, offer = o.offer ?? 1, clear = 1 - (o.stood ?? 0);
  c.save(); c.shadowColor = P.rim[1]; c.shadowBlur = px(c) * .16; loop(c, edge); c.fillStyle = P.hole; c.fill(); c.restore();
  // time going by down there: square after square, sinking away
  for (let i = 0; i < 4; i++) { const k = (i / 4 + t * .11) % 1; faded(c, .55 * Math.sin(Math.PI * k), () => { loop(c, (a) => edge(a) * (1 - k * .85)); c.strokeStyle = P.rim[0]; c.lineWidth = .024; c.stroke(); }); }
  // the edge, slowly wavering like a portal's
  const lick = (off, amp, w, col, k, sp) => { loop(c, (a) => edge(a) + off + amp * (Math.sin(a * k + t * .4 * sp) * .6 + Math.sin(a * (k + 4) - t * .56 * sp) * .4)); c.strokeStyle = col; c.lineWidth = w; c.lineJoin = "round"; c.stroke(); };
  lick(.012, .02, .08, P.rim[0], 5, 2.6); lick(.004, .015, .046, P.rim[1], 7, -3.2); lick(-.004, .009, .018, P.rim[2], 6, 3.8);
  faded(c, clear * (1 - Math.max(offer, full)), () => { if (o.when != null) T(c, `t=${o.when}`, .5, .515, o.when > 9 ? .235 : .27, P.text); });
  faded(c, clear * full, () => battery(c, .485, .5, .5, 999, 1));
  // drawn in slices that drift apart sideways, with a fainter one trailing behind
  faded(c, clear * offer, () => {
    const slices = (n, amp, late) => { for (let i = 0; i < n; i++) { const y0 = .3 + i * .4 / n; c.save(); c.beginPath(); c.rect(0, y0, 1, .4 / n + .004); c.clip(); c.translate(amp * Math.sin(t * 2.1 - late + i * .55), 0); battery(c, .485, .5, .5, 999, 1); c.restore(); } };
    faded(c, .25, () => slices(10, .06, 1.3)); faded(c, .62, () => slices(10, .024, 0));
  });
}
