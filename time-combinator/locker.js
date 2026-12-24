// The locker: a portal for batteries, so it's the batteries' green (Mike: "batteries are the only thing that can go through
// it"). It's square where a robot's portal is round, and its edge wavers, where a socket's is a flat, still frame with a
// cable to it. What's in it (Mike):
//   offer  the battery nobody has put there yet: see-through, wavy and wobbling, since it doesn't quite exist
//   full   a battery somebody did put there, as solid as any other
//   table  once you've taken it and gone back, and in a replay: a still, plain table, with a battery on it or not
//   gate   on that table, the portal opening again, from 0 to 1, for a past self whose battery nobody has put back yet
//   when   once it's taken: the turn your past self comes for it, as "return before t=6" (Mike's words)
//   shut   from that turn on nothing you put there could reach them, so it melts into a stain on the floor
//   over   "too late" on that stain in red: it wasn't put back and there's no portal left to try again
// offer and full are 0 or 1 (a picture of one, with nothing said, shows offer): a battery is in it or it isn't, never
// fading (Mike).
import { K } from "./look.js?v=1798077385";
import { rings } from "./rings.js?v=1798077385";
import { melt } from "./goo.js?v=1798077385";
const HALF = .365, ROOM = 1.22; // from the middle to a side, and how much bigger the table is
// round the square, with soft corners: how far out the edge is at angle a
const edge = (a) => HALF / Math.pow(Math.pow(Math.abs(Math.cos(a)), 6) + Math.pow(Math.abs(Math.sin(a)), 6), 1 / 6);
const loop = (c, r) => { c.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, q = r(a); c.lineTo(.5 + Math.cos(a) * q, .5 + Math.sin(a) * q); } c.closePath(); };
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
const grown = (c, k, fn) => { c.save(); c.translate(.5, .5); c.scale(k, k); c.translate(-.5, -.5); fn(); c.restore(); };
export function lockerArt(c, o, { battery, T, faded, px }) {
  const P = K.locker, t = (o.now ?? 0) % 10000, full = o.full ?? 0, gate = o.gate ?? 0, offer = o.table && !gate ? 0 : o.offer ?? 1;
  // shut goes from 0 to 1: it melts into goo on the floor (goo.js), which is only something to walk over
  const s = o.shut ?? 0, live = 1 - s, from = o.table ? [P.still, P.still] : P.rim;
  c.save();
  const open = (c, table = o.table) => {
    if (table) { loop(c, edge); c.fillStyle = P.tray; c.fill(); loop(c, (a) => edge(a) * .8); c.strokeStyle = P.groove; c.lineWidth = .022; c.stroke(); loop(c, edge); c.strokeStyle = P.still; c.lineWidth = .07; c.stroke(); if (gate > 0) grown(c, gate / ROOM, () => open(c, false)); return; }
    c.save(); c.shadowColor = P.rim[1]; c.shadowBlur = px(c) * .16 * live; loop(c, edge); c.fillStyle = P.hole; c.fill(); c.restore();
    rings(c, t, edge, P.rim[0]);
    // the edge, slowly wavering like a portal's
    const lick = (off, amp, w, col, k, sp) => { loop(c, (a) => edge(a) + off + amp * (Math.sin(a * k + t * .4 * sp) * .6 + Math.sin(a * (k + 4) - t * .56 * sp) * .4)); c.strokeStyle = col; c.lineWidth = w; c.lineJoin = "round"; c.stroke(); };
    lick(.012, .02, .08, P.rim[0], 5, 2.6); lick(.004, .015, .046, P.rim[1], 7, -3.2); lick(-.004, .009, .018, P.rim[2], 6, 3.8);
  };
  // it runs in bright, like the rim it comes from, and goes dull as it settles
  // the table is wide enough for the words, and so is the goo: it spreads as it melts
  grown(c, o.table ? ROOM : 1 + (ROOM - 1) * s, () => melt(c, edge, { side: mix(from[0], P.goo[1], s), top: mix(from[1], P.goo[0], s) }, s, 3, (c) => open(c), false));
  if (o.when != null && !o.lifted && !Math.max(offer, full)) { const k = s > 0 ? Math.max(0, (s - .5) * 2) : 1; if (k > 0) grown(c, k, () => (o.over ? tooLate(c, T) : words(c, T, o.when, s > 0 && P.goo[0]))); }
  faded(c, full, () => battery(c, .485, .5, .5, 999, 1));
  // bent like a reflection in moving water, with a fainter one trailing behind
  if (offer > 0) {
    const n = Math.max(24, Math.ceil(px(c)));
    if (o.table && gate < 1) { loop(c, (a) => edge(a) * gate); c.clip(); } // whole from the start, behind the portal's edge
    faded(c, offer, () => { faded(c, .1, () => c.drawImage(wobbly(n, battery, t - .55, 1.35), 0, 0, 1, 1)); faded(c, .92, () => c.drawImage(wobbly(n, battery, t, 1), 0, 0, 1, 1)); });
  }
  c.restore();
}
// three short lines, as big as they go in one square; on goo they sit on a rim of more goo, where its edge dips in
const words = (c, T, when, edge) => { const say = (s, y, size) => T(c, s, .5, y, size, K.locker.text, "center", edge); say("return", .285, .215); say("before", .475, .215); say(`t=${when}`, .725, when > 9 ? .29 : .32); };
const tooLate = (c, T) => { const P = K.locker; T(c, "too", .5, .36, .33, P.late, "center", K.slot); T(c, "late", .5, .66, .33, P.late, "center", K.slot); };
// over whoever brings a battery too late
export function lateLabel(c, T, k) { grown(c, k, () => T(c, "too late", .5, .515, .31, K.locker.late, "center", K.slot)); }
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
