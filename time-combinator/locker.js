// The locker: a portal for batteries, so it's the batteries' green (Mike: "batteries are the only thing that can go through
// it"). It's square where a robot's portal is round, and its edge wavers, where a socket's is a flat, still frame with a
// cable to it. What's in it (Mike):
//   offer  the battery nobody has put there yet: see-through, wavy and wobbling, since it doesn't quite exist
//   full   a battery somebody did put there, as solid as any other
//   when   once it's taken: the last turn you can still put one there, as t≤5. A portal's t=0 is where you go, this is a
//          deadline (Mike), and the locker is open for just as long as it's true
//   shut   after that turn nothing you put there could reach them, so it melts into a stain on the floor
//   plain  in a replay: a still, open tray in the same frame, with a battery in it or not
// offer and full are 0 or 1 (a picture of one, with nothing said, shows offer): a battery is in it or it isn't, never
// fading (Mike). stood is how far someone covers it, for the words.
import { K } from "./look.js?v=1798070054";
import { rings } from "./rings.js?v=1798070054";
import { melt } from "./goo.js?v=1798070054";
const HALF = .365; // from the middle to a side
// round the square, with soft corners: how far out the edge is at angle a
const edge = (a) => HALF / Math.pow(Math.pow(Math.abs(Math.cos(a)), 6) + Math.pow(Math.abs(Math.sin(a)), 6), 1 / 6);
const loop = (c, r) => { c.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, q = r(a); c.lineTo(.5 + Math.cos(a) * q, .5 + Math.sin(a) * q); } c.closePath(); };
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
const grown = (c, k, fn) => { c.save(); c.translate(.5, .5); c.scale(k, k); c.translate(-.5, -.5); fn(); c.restore(); };
export function lockerArt(c, o, { battery, T, faded, px }) {
  const P = K.locker, t = (o.now ?? 0) % 10000, full = o.full ?? 0, offer = (o.offer ?? 1) * (1 - (o.plain ?? 0));
  // shut goes from 0 to 1: it melts into goo on the floor (goo.js), which is only something to walk over
  const plain = o.plain ?? 0, s = o.shut ?? 0, live = 1 - s;
  c.save();
  const open = (c) => {
    c.save(); c.shadowColor = P.rim[1]; c.shadowBlur = px(c) * .16 * live; loop(c, edge); c.fillStyle = P.hole; c.fill(); c.restore();
    rings(c, t, edge, P.rim[0]);
    // the edge, slowly wavering like a portal's
    const lick = (off, amp, w, col, k, sp) => { loop(c, (a) => edge(a) + off + amp * (Math.sin(a * k + t * .4 * sp) * .6 + Math.sin(a * (k + 4) - t * .56 * sp) * .4)); c.strokeStyle = col; c.lineWidth = w; c.lineJoin = "round"; c.stroke(); };
    lick(.012, .02, .08, P.rim[0], 5, 2.6); lick(.004, .015, .046, P.rim[1], 7, -3.2); lick(-.004, .009, .018, P.rim[2], 6, 3.8);
  };
  if (plain < 1) {
    // it runs in bright, like the rim it comes from, and goes dull as it settles
    melt(c, edge, { side: mix(P.rim[0], P.goo[1], s), top: mix(P.rim[1], P.goo[0], s) }, s, 3, open, false);
    if (o.when != null && !o.lifted && !Math.max(offer, full)) { const k = s > 0 ? Math.max(0, (s - .5) * 2) : 1; if (k > 0) grown(c, k, () => T(c, `t≤${o.when}`, .5, .515, o.when > 9 ? .235 : .27, P.text)); }
  }
  if (plain > 0) grown(c, plain, () => { loop(c, edge); c.fillStyle = P.tray; c.fill(); loop(c, (a) => edge(a) * .8); c.strokeStyle = P.groove; c.lineWidth = .022; c.stroke(); loop(c, edge); c.strokeStyle = P.still; c.lineWidth = .07; c.stroke(); });
  faded(c, full, () => battery(c, .485, .5, .5, 999, 1));
  // bent like a reflection in moving water, with a fainter one trailing behind
  if (offer > 0) {
    const n = Math.max(24, Math.ceil(px(c)));
    faded(c, offer, () => { faded(c, .1, () => c.drawImage(wobbly(n, battery, t - .55, 1.35), 0, 0, 1, 1)); faded(c, .92, () => c.drawImage(wobbly(n, battery, t, 1), 0, 0, 1, 1)); });
  }
  c.restore();
}
// the deadline in red, over whoever brings a battery too late
export function lateLabel(c, T, when, k) { grown(c, k, () => { c.lineWidth = .09; T(c, `t≤${when}`, .5, .515, when > 9 ? .27 : .31, K.locker.late, "center", K.slot); }); }
// the battery, n pixels to a square, bent twice: each row slides sideways, then each column slides up or down
const sheets = [0, 1, 2].map(() => null);
function sheet(i, n) { const v = (sheets[i] ??= document.createElement("canvas")); v.width = v.height = n; return v.getContext("2d"); }
function wobbly(n, battery, t, amp) {
  const a = sheet(0, n), b = sheet(1, n), d = sheet(2, n);
  a.setTransform(n, 0, 0, n, 0, 0); battery(a, .485, .5, .5, 999, 1);
  for (let y = 0; y < n; y++) b.drawImage(a.canvas, 0, y, n, 1, n * amp * (.024 * Math.sin(y / n * 15 + t * 2.6) + .004 * Math.sin(y / n * 29 - t * 3.7)), y, n, 1);
  for (let x = 0; x < n; x++) d.drawImage(b.canvas, x, 0, 1, n, x, n * amp * (x > n * .72 ? 1 - (x / n - .72) * 1.6 : 1) * (.025 * Math.sin(x / n * 11 - t * 2.1) + .005 * Math.sin(x / n * 21 + t * 3.1)), 1, n);
  return d.canvas;
}
