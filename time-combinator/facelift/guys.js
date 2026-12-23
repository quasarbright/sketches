// Characters to choose from in the Test Lab: ?look=lab&guy=robot | block | suit | worker.
// Each one is a silhouette (for the "this one is you" outline) and a painting, in tile units.
const R = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const O = (c, x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
const rects = (...rs) => { const p = new Path2D(); for (const r of rs) p.roundRect(...r); return p; };
const DARK = "#2b3444", SKIN = "#f0bf98", FACE = "#141b2c";

export const GUYS = {
  // a little test robot: its face is a screen
  robot: {
    age: [.5, .7, .21], charge: [.485, .7, .44],
    shape: () => { const p = rects([.19, .14, .62, .42, .14], [.27, .5, .46, .33, .1], [.3, .78, .15, .13, .04], [.55, .78, .15, .13, .04], [.175, .56, .11, .2, .05], [.715, .56, .11, .2, .05], [.475, .03, .05, .14, .02]); p.ellipse(.5, .045, .045, .045, 0, 0, 7); return p; },
    paint(c, D, col) {
      R(c, .3, .78, .15, .13, .04, DARK); R(c, .55, .78, .15, .13, .04, DARK); R(c, .175, .56, .11, .2, .05, col(-16)); R(c, .715, .56, .11, .2, .05, col(-16));
      R(c, .27, .5, .46, .33, .1, col(-3)); R(c, .27, .55, .46, .035, 0, col(-18));
      R(c, .475, .05, .05, .12, .02, DARK); O(c, .5, .045, .045, .045, col(12));
      R(c, .19, .14, .62, .42, .14, col(-12)); R(c, .19, .14, .62, .385, .14, col(4));
      if (D[1] < 0) { for (const y of [.27, .335, .4]) R(c, .36, y, .28, .03, .015, col(-18)); return; }
      const dx = D[0] * .045; R(c, .265 + dx, .215, .47, .245, .085, FACE);
      for (const s of [-1, 1]) R(c, .5 + s * .1 + D[0] * .09 - .032, .275 + D[1] * .015, .064, .115, .032, "#eafcff");
    },
  },
  // today's block, given some depth and feet
  block: {
    age: [.5, .705, .22], charge: [.485, .69, .5],
    shape: () => rects([.14, .13, .72, .72, .17], [.27, .8, .17, .11, .045], [.56, .8, .17, .11, .045]),
    paint(c, D, col) {
      R(c, .27, .8, .17, .11, .045, col(-30)); R(c, .56, .8, .17, .11, .045, col(-30));
      R(c, .14, .13, .72, .72, .17, col(-14)); R(c, .14, .13, .72, .64, .17, col(3)); 
      if (D[1] < 0) return;
      for (const s of [-1, 1]) O(c, .5 + s * .125 + D[0] * .08, .39 + (D[1] > 0 ? .03 : 0), .05, .078, "#10162a");
    },
  },
  // a full suit: no face, a dark visor
  suit: {
    age: [.5, .665, .19], charge: [.485, .66, .42],
    shape: () => { const p = rects([.29, .48, .42, .32, .12], [.3, .7, .175, .21, .06], [.525, .7, .175, .21, .06], [.185, .52, .15, .25, .075], [.665, .52, .15, .25, .075]); p.ellipse(.5, .3, .235, .225, 0, 0, 7); return p; },
    paint(c, D, col) {
      for (const x of [.3, .525]) { R(c, x, .7, .175, .21, .06, col(-8)); R(c, x, .83, .175, .08, .035, DARK); }
      for (const x of [.185, .665]) { R(c, x, .52, .15, .25, .075, col(-13)); R(c, x + .01, .69, .13, .08, .04, DARK); }
      R(c, .29, .48, .42, .32, .12, col(0)); O(c, .5, .3, .235, .225, col(6)); R(c, .33, .475, .34, .05, .025, "#fff");
      if (D[1] < 0) { R(c, .345, .53, .31, .25, .06, DARK); R(c, .37, .555, .26, .2, .045, "#c3ccd9"); return; }
      const x = .5 + D[0] * .055; O(c, x, .305, .165, .14, "#fff"); O(c, x, .305, .142, .118, FACE); c.save(); c.translate(x - .06, .255); c.rotate(-.5); O(c, 0, 0, .042, .018, "#dff3ff"); c.restore();
    },
  },
  // a lab worker with real proportions: hair, glasses, a coat in your color
  worker: {
    age: [.5, .62, .19], charge: [.485, .62, .42],
    shape: () => { const p = rects([.32, .42, .36, .36, .09], [.36, .7, .125, .21, .03], [.515, .7, .125, .21, .03], [.225, .445, .125, .29, .06], [.65, .445, .125, .29, .06]); p.ellipse(.5, .255, .175, .185, 0, 0, 7); return p; },
    paint(c, D, col) {
      for (const x of [.36, .515]) { R(c, x, .7, .125, .21, .03, "#3c485c"); R(c, x - .008, .86, .141, .05, .025, "#151c2a"); }
      for (const x of [.225, .65]) { O(c, x + .0625, .715, .05, .045, SKIN); R(c, x, .445, .125, .245, .06, col(-13)); }
      R(c, .32, .42, .36, .37, .09, col(0)); 
      if (D[1] < 0) { c.fillStyle = col(-15); c.fillRect(.493, .62, .014, .17); O(c, .5, .255, .175, .185, "#3a2a2a"); return; }
      c.fillStyle = "#fff"; c.beginPath(); c.moveTo(.41, .42); c.lineTo(.59, .42); c.lineTo(.5, .52); c.fill();
      O(c, .5, .255, .175, .185, "#3a2a2a"); O(c, .5 + D[0] * .035, .295, .145, .135, SKIN);
      c.fillStyle = "#3a2a2a"; c.beginPath(); c.ellipse(.5 + D[0] * .02, .19, .16, .09, D[0] * .15, 0, 7); c.fill();
      for (const s of [-1, 1]) { const x = .5 + s * .068 + D[0] * .055; O(c, x, .305, .055, .052, "#2b3444"); O(c, x, .305, .038, .036, "#fff"); O(c, x + D[0] * .012, .308, .018, .022, "#10162a"); }
    },
  },
};
export function drawGuy(c, g, o, { meter, key, T, ageBadge }) {
  const col = (d, s = 78) => `hsl(${o.hue}, ${s}%, ${65 + d}%)`, D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[o.face] || [0, 1];
  if (!o.noShadow) O(c, .5, .91, .3, .055, "rgba(30,42,62,.25)");
  if (o.live) for (const [w, f] of [[.16, "#111827"], [.07, "#fff"]]) { c.strokeStyle = f; c.lineWidth = w; c.lineJoin = "round"; c.stroke(g.shape()); }
  g.paint(c, D, col);
  if (o.batts > 0) { meter(c, ...g.charge, o.batts, o.max, "#86d95f"); ageBadge(c, o.age); }
  else if (o.age != null) T(c, String(o.age), ...g.age, "#0d1020");
  if (o.keys > 0) key(c, .84, .62, .46, .25);
}
