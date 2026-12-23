// Characters to choose from in the Test Lab: ?look=lab&guy=prof | kid | intern | drifter, and from
// the first round robot | block | suit | worker. The second round are people: skin, hair and face
// never change, and only their clothes take the color of the moment.
// Each one is a silhouette (for the "this one is you" outline) and a painting, in tile units.
const R = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const O = (c, x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
const P = (c, pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach((p, i) => c[i ? "lineTo" : "moveTo"](...p)); c.closePath(); c.fill(); };
const rects = (...rs) => { const p = new Path2D(); for (const r of rs) p.roundRect(...r); return p; };
const DARK = "#2b3444", SKIN = "#f0bf98", FACE = "#141b2c";

// digits in lit bars, for the clock on the wall and the ones the robot wears. (x, y) is the middle
const BARS = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", t: "fged", "=": "" };
export function digits(c, str, x, y, h, on, off) {
  const w = h * .52, gap = h * .27, tw = h * .155, W = str.length * w + (str.length - 1) * gap; c.lineCap = "round"; c.lineWidth = tw;
  const i = tw * .55, at = { a: [i, 0, w - i, 0], b: [w, i, w, h / 2 - i], c: [w, h / 2 + i, w, h - i], d: [i, h, w - i, h], e: [0, h / 2 + i, 0, h - i], f: [0, i, 0, h / 2 - i], g: [i, h / 2, w - i, h / 2] };
  [...str].forEach((ch, n) => { const X = x - W / 2 + n * (w + gap), Y = y - h / 2; if (ch === "=") { c.strokeStyle = on; for (const k of [.36, .68]) { c.beginPath(); c.moveTo(X + i, Y + h * k); c.lineTo(X + w - i, Y + h * k); c.stroke(); } return; } for (const pass of off && !/[t=]/.test(ch) ? [0, 1] : [1]) for (const k of "abcdefg") { const lit = BARS[ch]?.includes(k); if (!!pass !== !!lit) continue; const [p, q, u, v] = at[k]; c.strokeStyle = pass ? on : off; c.beginPath(); c.moveTo(X + p, Y + q); c.lineTo(X + u, Y + v); c.stroke(); } });
}
// how you tell which robot is yours: ?you= any of beam, face, lamp, arrow (joined by commas), or outline
export const YOU = new Set((new URLSearchParams(location.search).get("you") || "beam").split(","));
const NIGHT = new URLSearchParams(location.search).has("dark");
// what the robot you control has on its antenna
function antenna(c, o, behind, X = .5, y = -.035, z = 1) {
  const t = performance.now() / 1000;
  if (YOU.has("lamp") && o.noShadow && !o.big && X === .5 && y === -.035) { if (behind) return; O(c, .5, -.005, .045, .045, NIGHT ? "#ffd486" : "#ffb020"); return; } // the little one beside the timeline
  if (YOU.has("lamp") && behind) { // the bloom goes behind the head, so the face stays clear
    // a small warm bulb with just a breath of bloom around it
    const k = .92 + Math.sin(t * 3) * .08, r = .27 * z, a = NIGHT ? .42 : .5, f = NIGHT ? "255,186,84" : "255,170,30", w = c.createRadialGradient(X, y, 0, X, y, r);
    w.addColorStop(0, `rgba(${f},${a})`); w.addColorStop(.45, `rgba(${f},${a * .5})`); w.addColorStop(1, `rgba(${f},0)`); c.save(); c.globalAlpha *= k; c.fillStyle = w; c.fillRect(X - r, y - r, r * 2, r * 2); c.restore();
    return;
  }
  if (YOU.has("lamp")) {
    const r = X === .5 && y === -.035 ? .045 : .046; O(c, X, r === .045 ? -.005 : y, r, r, NIGHT ? "#ffd98f" : "#ffab1a"); // the same size as when it's off: only the light changes
  }
  if (YOU.has("arrow") && !behind) {
    const b = Math.sin(t * 4.5) * .035, Y = -.17 + b; c.lineJoin = "round";
    for (const [w, f] of [[.17, "#141b2c"], [.05, "#fff"]]) { c.strokeStyle = c.fillStyle = f; c.lineWidth = w; c.beginPath(); c.moveTo(.34, Y - .16); c.lineTo(.66, Y - .16); c.lineTo(.5, Y + .02); c.closePath(); c.stroke(); c.fill(); }
  }
}
const LIT = "#8df3ff", UNLIT = "#1b2f44";

export const GUYS = {
  // round three: the robot on one wheel, wearing its own clock front and back
  bot: {
    screen: true, held: [.485, -.055, .56],
    shape: () => { const p = rects([.17, .07, .66, .33, .13], [.2, .4, .6, .33, .1], [.105, .45, .13, .2, .055], [.765, .45, .13, .2, .055], [.35, .69, .3, .26, .1], [.42, .37, .16, .08, .02], [.475, -.01, .05, .1, .02]); p.moveTo(.545, -.005); p.ellipse(.5, -.005, .045, .045, 0, 0, 7); return p; },
    paint(c, D, col, o) {
      const side = D[0] !== 0, a = (o.roll || 0) * 6;
      // the wheel: side on, spokes turn; head on, the tread runs
      if (o.noWheel); else if (side) {
        O(c, .5, .81, .145, .145, this.tire); O(c, .5, .81, .092, .092, "#c5cfdb"); c.strokeStyle = "#3d4a5f"; c.lineWidth = .028;
        for (const k of [0, 1, 2]) { const q = a + k * 1.047; c.beginPath(); c.moveTo(.5 - Math.cos(q) * .088, .81 - Math.sin(q) * .088); c.lineTo(.5 + Math.cos(q) * .088, .81 + Math.sin(q) * .088); c.stroke(); } O(c, .5, .81, .03, .03, "#1c2432");
      } else {
        c.save(); c.beginPath(); c.roundRect(.395, .68, .21, .275, .085); c.clip(); c.fillStyle = this.tire; c.fillRect(.38, .66, .24, .31); c.fillStyle = this.tread; const f = ((((o.roll || 0) * 12 * D[1]) % 1) + 1) % 1; for (let k = -1; k < 5; k++) c.fillRect(.425, .69 + (k + f) * .066, .15, .026); c.restore();
      }
      R(c, .105, .45, .13, .2, .055, col(-16)); R(c, .765, .45, .13, .2, .055, col(-16)); R(c, .42, .37, .16, .08, .02, "#3d4a5f");
      R(c, .2, .4, .6, .33, .1, col(-14)); R(c, .2, .4, .6, .3, .1, col(0));
      R(c, .24, .44, .52, .235, .05, "#0e1624"); if (o.show != null) digits(c, String(o.show), .5, .5575, .158, o.showColor || LIT, UNLIT);
      R(c, .475, .01, .05, .09, .02, "#3d4a5f"); O(c, .5, -.005, .045, .045, col(12));
      R(c, .17, .07, .66, .33, .13, col(-12)); R(c, .17, .07, .66, .295, .13, col(4));
      if (D[1] < 0) { for (const y of [.155, .215, .275]) R(c, .36, y, .28, .028, .014, col(-18)); return; }
      const dx = D[0] * .045; R(c, .245 + dx, .125, .51, .2, .075, FACE);
      if (o.crushed) { for (const s of [-1, 1]) for (const k of [-1, 1]) { c.strokeStyle = "#eafcff"; c.lineWidth = .03; c.beginPath(); c.moveTo(.5 + s * .11 - .035 * k, .185); c.lineTo(.5 + s * .11 + .035 * k, .265); c.stroke(); } return; }
      if (YOU.has("face") && o.rec) {
        // someone you were: a recording, played back on the screen
        for (const s of [-1, 1]) R(c, .5 + s * .105 + D[0] * .06 - .04, .19, .08, .065, .012, "#b9d3e6");
        c.save(); c.beginPath(); c.roundRect(.245 + dx, .125, .51, .2, .075); c.clip(); c.fillStyle = "rgba(141,190,220,.28)"; const f = (performance.now() / 1400) % 1; for (let k = -1; k < 5; k++) c.fillRect(.2, .125 + (k + f) * .05, .62, .018);
        P(c, [[.29 + dx, .15], [.29 + dx, .215], [.345 + dx, .1825]], "#ff8f9d"); c.restore(); return;
      }
      if (YOU.has("face") && o.live) {
        const shut = performance.now() % 3100 < 130, X = .5 + D[0] * .095; for (const s of [-1, 1]) { if (shut) R(c, X + s * .115 - .045, .2, .09, .022, .01, "#fff"); else { R(c, X + s * .115 - .043, .143, .086, .115, .042, "#fff"); } }
        c.strokeStyle = "#fff"; c.lineWidth = .026; c.lineCap = "round"; c.beginPath(); c.arc(X, .245, .055, .35, Math.PI - .35); c.stroke(); return;
      }
      const blink = performance.now() % 3900 < 130; for (const s of [-1, 1]) R(c, .5 + s * .105 + D[0] * .095 - .034, blink ? .215 : .173 + D[1] * .012, .068, blink ? .02 : .105, .03, "#eafcff");
    },
  },
  // ---------- round eight: three ways not to cover what's on the tile ----------
  // all of it inside the tile, with room around it: face and clock in one small body
  mid: {
    screen: true, lamp: () => [.5, .1, .8], icon: [-.2, -.13, 1.4], hold: { x: .4, bx: .345, y: .5, w: .32, hand: .24, key: .56 },
    shape: () => rects([.255, .15, .49, .515, .14], [.42, .62, .16, .18, .06]),
    paint(c, D, col, o) {
      const a = (o.roll || 0) * 8, W = .705, r = .105;
      if (D[0]) { O(c, .5, W, r, r, this.tire); O(c, .5, W, r * .62, r * .62, "#c5cfdb"); c.strokeStyle = "#3d4a5f"; c.lineWidth = .022; for (const k of [0, 1, 2]) { const q = a + k * 1.047; c.beginPath(); c.moveTo(.5 - Math.cos(q) * r * .6, W - Math.sin(q) * r * .6); c.lineTo(.5 + Math.cos(q) * r * .6, W + Math.sin(q) * r * .6); c.stroke(); } }
      else { c.save(); c.beginPath(); c.roundRect(.42, .6, .16, .21, .06); c.clip(); c.fillStyle = this.tire; c.fillRect(.4, .58, .2, .25); c.fillStyle = this.tread; const f = ((((o.roll || 0) * 12 * D[1]) % 1) + 1) % 1; for (let k = -1; k < 5; k++) c.fillRect(.445, .6 + (k + f) * .055, .11, .02); c.restore(); }
      R(c, .205, .4, .07, .15, .03, col(-20)); R(c, .725, .4, .07, .15, .03, col(-20)); R(c, .48, .1, .04, .09, .015, "#3d4a5f"); O(c, .5, .1, .046, .046, col(12));
      R(c, .255, .15, .49, .515, .14, col(-14, 88)); R(c, .255, .15, .49, .475, .14, col(2, 88));
      R(c, .335, .385, .33, .18, .04, "#0e1624"); if (o.show != null) digits(c, String(o.show), .5, .475, .135, o.showColor || LIT, UNLIT);
      if (D[1] < 0) { for (const y of [.225, .275, .325]) R(c, .39, y, .22, .024, .012, col(-18)); return; }
      const dx = D[0] * .025; R(c, .335 + dx, .205, .33, .13, .055, FACE); const blink = o.crushed || performance.now() % 3900 < 130; for (const s of [-1, 1]) R(c, .5 + s * .08 + D[0] * .055 - .026, blink ? .262 : .229 + D[1] * .008, .052, blink ? .018 : .078, .024, "#eafcff");
    },
  },
  // seen from straight above, like the plates and sockets are: it turns to face the way it goes
  top: {
    screen: true, lamp: (o) => { const a = o.turn ?? Math.PI / 2; return [.5 - Math.cos(a) * .25, .5 - Math.sin(a) * .25, .72]; }, icon: [-.2, -.2, 1.4], hold: { x: .4, bx: .345, y: .5, w: .32, hand: .24, key: .56 },
    shape: () => { const p = new Path2D(); p.ellipse(.5, .5, .29, .29, 0, 0, 7); return p; },
    paint(c, D, col, o) {
      const a = o.turn ?? Math.atan2(D[1], D[0]), dx = Math.cos(a), dy = Math.sin(a);
      c.save(); c.translate(.5, .5); c.rotate(a);
      // its one wheel, sticking out front and back under the shell
      c.save(); c.beginPath(); c.roundRect(-.37, -.085, .74, .17, .06); c.clip(); c.fillStyle = this.tire; c.fillRect(-.4, -.1, .8, .2); c.fillStyle = this.tread; const f = ((((o.roll || 0) * 12 * (dx + dy)) % 1) + 1) % 1; for (let k = -1; k < 13; k++) c.fillRect(-.38 + (k + f) * .062, -.055, .022, .11); c.restore();
      for (const s of [-1, 1]) R(c, -.09, s * .285 - .035, .18, .07, .03, col(-20));
      O(c, 0, 0, .295, .295, col(-16)); O(c, 0, 0, .27, .27, col(3));
      if (!o.live) O(c, -.25, 0, .046, .046, col(14));
      // the visor wraps round the front
      c.beginPath(); c.arc(0, 0, .245, -.95, .95); c.arc(0, 0, .125, .8, -.8, true); c.closePath(); c.fillStyle = FACE; c.fill();
      const blink = o.crushed || performance.now() % 3900 < 130; for (const s of [-1, 1]) R(c, .15, s * .08 - .026, blink ? .02 : .07, .052, .022, "#eafcff"); c.restore();
      R(c, .5 - dx * .07 - .17, .5 - dy * .085 - .095, .34, .19, .045, "#0e1624"); if (o.show != null) digits(c, String(o.show), .5 - dx * .07, .5 - dy * .085, .135, o.showColor || LIT, UNLIT);
    },
  },
  // up on a pole: only a wheel and a thin pole on its own tile
  tall: {
    screen: true, up: [.1, -.5, .8], lamp: () => [.5, -.504, .8],
    shape: () => new Path2D(),
    paint(c, D, col, o) {
      const a = (o.roll || 0) * 8, W = .52, r = .105; R(c, .468, .02, .064, .5, .02, "#3d4a5f"); R(c, .478, .02, .02, .48, .01, "#7f90ad");
      if (D[0]) { O(c, .5, W, r, r, this.tire); O(c, .5, W, r * .62, r * .62, "#c5cfdb"); c.strokeStyle = "#3d4a5f"; c.lineWidth = .022; for (const k of [0, 1, 2]) { const q = a + k * 1.047; c.beginPath(); c.moveTo(.5 - Math.cos(q) * r * .6, W - Math.sin(q) * r * .6); c.lineTo(.5 + Math.cos(q) * r * .6, W + Math.sin(q) * r * .6); c.stroke(); } }
      else { c.save(); c.beginPath(); c.roundRect(.42, .415, .16, .21, .06); c.clip(); c.fillStyle = this.tire; c.fillRect(.4, .4, .2, .25); c.fillStyle = this.tread; const f = ((((o.roll || 0) * 12 * D[1]) % 1) + 1) % 1; for (let k = -1; k < 5; k++) c.fillRect(.445, .415 + (k + f) * .055, .11, .02); c.restore(); }
      c.save(); c.translate(...this.up); c.scale(this.up[2], this.up[2]); GUYS.bot.paint(c, D, col, { ...o, noWheel: true }); c.restore();
    },
  },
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

// ---------- round two: the same person all along, in differently colored clothes ----------
const blob = (p, ...cs) => { for (const [x, y, rx, ry = rx] of cs) { p.moveTo(x + rx, y); p.ellipse(x, y, rx, ry, 0, 0, 7); } return p; };
const now = () => performance.now() / 1000;
const shut = () => now() % 3.7 < .13; // a blink
const curve = (c, a, q, b, w, f) => { c.strokeStyle = f; c.lineWidth = w; c.lineCap = "round"; c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(...q, ...b); c.stroke(); };
let crushed = false; // x eyes
const look = (c, D, y, gap, r, f = "#1a1c2b") => { for (const s of [-1, 1]) { const x = .5 + s * gap + D[0] * .055; if (crushed) { curve(c, [x - .04, y - .05], [x, y], [x + .04, y + .05], .028, f); curve(c, [x + .04, y - .05], [x, y], [x - .04, y + .05], .028, f); } else if (shut()) curve(c, [x - r, y], [x, y + .012], [x + r, y], .02, f); else { O(c, x, y, r, r * 1.35, f); O(c, x + r * .3, y - r * .5, r * .34, r * .34, "#fff"); } } };
const coat = (top, w0, w1, bot) => { const p = new Path2D(); p.moveTo(.5 - w0, top); p.lineTo(.5 + w0, top); p.quadraticCurveTo(.5 + w0 + .04, top + .02, .5 + w1, bot - .03); p.quadraticCurveTo(.5 + w1, bot, .5 + w1 - .04, bot); p.lineTo(.5 - w1 + .04, bot); p.quadraticCurveTo(.5 - w1, bot, .5 - w1, bot - .03); p.quadraticCurveTo(.5 - w0 - .04, top + .02, .5 - w0, top); p.closePath(); return p; };
const fillP = (c, p, f) => { c.fillStyle = f; c.fill(p); };
const shoes = (c, f) => { R(c, .33, .85, .15, .075, .035, f); R(c, .52, .85, .15, .075, .035, f); };
const shoeP = (p) => { p.roundRect(.33, .85, .15, .075, .035); p.roundRect(.52, .85, .15, .075, .035); return p; };
const PEOPLE = {
  // a wild-haired old professor
  prof: {
    age: [.5, .73, .2], charge: [.485, .72, .42],
    puffs: [[.235, .3, .12], [.765, .3, .12], [.185, .42, .1], [.815, .42, .1], [.29, .19, .09], [.71, .19, .09], [.27, .47, .07], [.73, .47, .07]],
    shape() { const p = shoeP(new Path2D()); p.addPath(coat(.52, .17, .28, .87)); p.addPath(coat(.55, .24, .3, .83)); return blob(p, ...this.puffs, [.5, .32, .22, .235]); },
    paint(c, D, col) {
      const W = "#f6f4ee", W2 = "#cfd3da", S = "#f3bf9c";
      shoes(c, "#3a2c28"); fillP(c, coat(.52, .17, .28, .87), col(-2));
      for (const s of [-1, 1]) { R(c, .5 + s * .235 - .06, .57, .12, .2, .055, col(-14)); O(c, .5 + s * .24, .785, .045, .042, S); }
      for (const [x, y, r] of this.puffs) O(c, x, y, r + .018, r + .018, "#8f99a9"); for (const [x, y, r] of this.puffs) O(c, x, y + .015, r, r, W2); for (const [x, y, r] of this.puffs) O(c, x, y - .005, r * .93, r * .93, W);
      if (D[1] < 0) { O(c, .5, .34, .22, .22, W); O(c, .5, .2, .15, .1, S); return; }
      O(c, .5, .32, .215, .235, S); O(c, .43 , .15, .05, .022, "#fbdcc4");
      const x = .5 + D[0] * .055; O(c, x, .39, .05, .045, "#e59f7c");
      for (const s of [-1, 1]) { O(c, x + s * .092, .315, .083, .083, "#39414f"); O(c, x + s * .092, .315, .063, .063, "#e9fbff"); } look(c, D, .32, .088, .025);
      const up = Math.sin(now() * 1.3) > .93 ? .025 : 0;
      for (const s of [-1, 1]) curve(c, [x + s * .035, .215 - up], [x + s * .1, .165 - up], [x + s * .17, .215 - up], .045, W);
      c.fillStyle = W; c.beginPath(); c.moveTo(x, .42); c.bezierCurveTo(x + .07, .39, x + .16, .43, x + .19, .5); c.bezierCurveTo(x + .1, .535, x + .04, .52, x, .49); c.bezierCurveTo(x - .04, .52, x - .1, .535, x - .19, .5); c.bezierCurveTo(x - .16, .43, x - .07, .39, x, .42); c.strokeStyle = "#a9b0bd"; c.lineWidth = .028; c.lineJoin = "round"; c.stroke(); c.fill();
      for (const s of [-1, 1]) { c.fillStyle = col(-32); c.beginPath(); c.moveTo(.5, .575); c.lineTo(.5 + s * .1, .53); c.lineTo(.5 + s * .1, .62); c.fill(); }
    },
  },
  // a kid in a coat several sizes too big
  kid: {
    age: [.5, .745, .2], charge: [.485, .73, .42],
    buns: [[.235, .135, .115], [.765, .135, .115]],
    shape() { const p = shoeP(new Path2D()); p.addPath(coat(.55, .16, .31, .89)); p.addPath(coat(.58, .27, .39, .885)); return blob(p, ...this.buns, [.5, .35, .285, .255]); },
    paint(c, D, col) {
      const H = "#2b1d2e", H2 = "#46304a", S = "#a9693f";
      shoes(c, "#e9edf3"); fillP(c, coat(.55, .16, .31, .89), col(-2)); R(c, .485, .84, .03, .05, 0, col(-26));
      for (const [x, y, r] of this.buns) { O(c, x, y, r, r, H); O(c, x - .025, y - .03, r * .5, r * .42, H2); }
      for (const s of [-1, 1]) O(c, .5 + s * .2, .195, .045, .04, col(-6));
      O(c, .5, .35, .285, .255, H);
      const sleeves = () => { for (const s of [-1, 1]) { c.save(); c.translate(.5 + s * .24, .6); c.rotate(-s * (.12 + Math.sin(now() * 2.2) * .03)); R(c, -.075, 0, .15, .27, .065, col(-13)); R(c, -.075, .21, .15, .06, .03, col(9)); c.restore(); } };
      if (D[1] < 0) { c.strokeStyle = "#5b6678"; c.lineWidth = .05; c.beginPath(); c.moveTo(.225, .27); c.quadraticCurveTo(.5, .33, .775, .27); c.stroke(); sleeves(); return; }
      const x = .5 + D[0] * .05; O(c, x, .41, .225, .185, S);
      c.fillStyle = H; c.beginPath(); c.ellipse(x, .27, .235, .09, 0, 0, 7); c.fill();
      R(c, .22, .205, .56, .05, .02, "#5b6678");
      for (const s of [-1, 1]) { O(c, x + s * .105, .225, .105, .092, "#39414f"); O(c, x + s * .105, .225, .078, .066, "#ffcf4d"); O(c, x + s * .105 - .025, .2, .026, .018, "#fff4cf"); }
      look(c, D, .415, .1, .036); for (const s of [-1, 1]) O(c, x + s * .155, .48, .035, .022, "#c97b58");
      c.fillStyle = "#5e1f28"; c.beginPath(); c.arc(x + D[0] * .01, .485, .05, 0, Math.PI); c.fill(); R(c, x - .025 + D[0] * .01, .485, .05, .018, .004, "#fff");
      sleeves();
    },
  },
  // an intern who lives in a hoodie and headphones
  intern: {
    age: [.5, .7, .2], charge: [.485, .71, .42],
    curls: [[.3, .18, .11], [.44, .12, .11], [.59, .125, .115], [.71, .2, .1], [.255, .29, .09], [.745, .3, .085]],
    shape() { const p = shoeP(new Path2D()); p.addPath(coat(.53, .18, .25, .86)); p.roundRect(.185, .57, .13, .24, .06); p.roundRect(.685, .57, .13, .24, .06); p.roundRect(.17, .26, .11, .19, .05); p.roundRect(.72, .26, .11, .19, .05); return blob(p, ...this.curls, [.5, .33, .235, .22]); },
    paint(c, D, col) {
      const H = "#d8622a", H2 = "#f08a45", S = "#fbd3b4";
      shoes(c, "#fff"); R(c, .33, .845, .15, .03, .01, "#37435a"); R(c, .52, .845, .15, .03, .01, "#37435a");
      for (const x of [.185, .685]) { O(c, x + .065, .8, .045, .042, S); R(c, x, .57, .13, .215, .06, col(-13)); }
      R(c, .27, .47, .46, .13, .065, col(-20)); fillP(c, coat(.53, .18, .25, .86), col(0));
      O(c, .5, .3, .235, .2, H);
      const cur = () => { for (const [x, y, r] of this.curls) { O(c, x, y, r, r, H); O(c, x - .015, y - .025, r * .62, r * .55, H2); } };
      const phones = () => { c.strokeStyle = "#263143"; c.lineWidth = .045; c.beginPath(); c.ellipse(.5, .33, .265, .285, 0, Math.PI * 1.02, -.06); c.stroke(); for (const x of [.17, .72]) { R(c, x, .26, .11, .19, .05, "#263143"); R(c, x + (x < .5 ? 0 : .055), .285, .055, .14, .025, col(4)); } };
      if (D[1] < 0) { O(c, .5, .36, .225, .185, H); cur(); phones(); R(c, .36, .53, .28, .12, .06, col(-12)); return; }
      const x = .5 + D[0] * .05; O(c, .5 + D[0] * .025, .365, .205, .185, S); cur(); phones();
      look(c, D, .365, .085, .032); for (const s of [-1, 1]) { curve(c, [x + s * .05, .295], [x + s * .09, .275], [x + s * .13, .295], .022, "#a9451a"); for (const [a, b] of [[.1, .43], [.14, .42], [.125, .452]]) O(c, x + s * a, b, .009, .009, "#d98a5c"); }
      curve(c, [x - .055, .455], [x + .01, .505], [x + .075, .445], .022, "#8a3b2a");
      for (const s of [-1, 1]) curve(c, [.5 + s * .06, .545], [.5 + s * .065, .57], [.5 + s * .06, .6], .018, "#fff");
    },
  },
  // a seasoned time traveler: long coat, long scarf
  drifter: {
    age: [.5, .75, .2], charge: [.485, .74, .42],
    tail(D) { const s = D[0] > 0 ? -1 : 1, t = now() * 3, p = new Path2D(), w = (k) => Math.sin(t - k * 2.6) * .035 * k; const at = (k) => [.5 + s * (.12 + k * .36), .53 + w(k) - k * .03];
      const a = [], b = []; for (let i = 0; i <= 8; i++) { const k = i / 8, [x, y] = at(k); a.push([x, y - .05 - k * .012]); b.push([x, y + .05 + k * .012]); } a.concat(b.reverse()).forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q))); p.closePath(); return p; },
    hair(D) { const k = D[0] < 0 ? -1 : 1, m = (x) => .5 + (x - .5) * k, p = new Path2D(); p.moveTo(m(.27), .4); p.bezierCurveTo(m(.2), .2, m(.3), .08, m(.45), .09); p.bezierCurveTo(m(.55), -.03, m(.75), -.02, m(.86), .1); p.bezierCurveTo(m(.8), .1, m(.78), .12, m(.77), .16); p.bezierCurveTo(m(.79), .25, m(.76), .33, m(.73), .4); p.closePath(); return p; },
    shape(D) { const p = shoeP(new Path2D()); p.addPath(coat(.5, .18, .3, .89)); p.addPath(coat(.55, .25, .3, .835)); p.addPath(this.tail(D)); p.addPath(this.hair(D)); p.roundRect(.3, .47, .4, .13, .06); return blob(p, [.5, .34, .22, .2]); },
    paint(c, D, col) {
      const H = "#26303f", S = "#dca073";
      fillP(c, this.tail(D), col(-20)); shoes(c, "#4a3224"); fillP(c, coat(.5, .18, .3, .89), col(0));
      for (const s of [-1, 1]) { R(c, .5 + s * .24 - .06, .56, .12, .22, .055, col(-12)); O(c, .5 + s * .245, .79, .044, .042, S); }
      if (D[1] < 0) { O(c, .5, .34, .22, .2, H); fillP(c, this.hair(D), H); R(c, .3, .47, .4, .13, .06, col(-20)); return; }
      O(c, .5, .34, .22, .2, S); fillP(c, this.hair(D), H); const x = .5 + D[0] * .045, k = D[0] < 0 ? -1 : 1, m = (v) => .5 + (v - .5) * k;
      O(c, x, .385, .185, .15, S); c.fillStyle = H; c.beginPath(); c.moveTo(m(.29), .36); c.quadraticCurveTo(m(.36), .22, m(.74), .27); c.quadraticCurveTo(m(.66), .13, m(.45), .14); c.quadraticCurveTo(m(.27), .18, m(.29), .36); c.fill();
      curve(c, [m(.49), .115], [m(.62), .05], [m(.78), .075], .035, "#e8edf4");
      look(c, D, .385, .082, .03); curve(c, [x - k * .13, .325], [x - k * .09, .31], [x - k * .045, .33], .026, H); curve(c, [x + k * .045, .315], [x + k * .09, .275], [x + k * .135, .305], .026, H);
      curve(c, [x - k * .03, .45], [x + k * .03, .462], [x + k * .075, .43], .02, "#7c3f2a");
      R(c, .3, .47, .4, .13, .06, col(-20)); R(c, .33, .485, .34, .03, .015, col(-8));
    },
  },
};
Object.assign(GUYS, PEOPLE);
// ?sit= where the robot is on its tile: now (over its top half), mid, top or tall
export const SIT = new URLSearchParams(location.search).get("sit") || "now";
export function drawGuy(c, g, o, { meter, key, T, ageBadge }) {
  const col = (d, s = 78) => `hsl(${o.hue}, ${s}%, ${65 + d}%)`, D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[o.face] || [0, 1];
  crushed = !!o.crushed;
  // beside the timeline there's only room for the robot itself, and up on a pole it wouldn't fit
  if (o.icon && g === GUYS.tall) g = GUYS.bot;
  if (o.icon && g.icon) { c.translate(g.icon[0], g.icon[1]); c.scale(g.icon[2], g.icon[2]); }
  const lamp = g.lamp?.(o) ?? []; if (g.lamp) o = { ...o, noShadow: true, big: !o.noShadow };
  if (!o.noShadow) O(c, .5, .91, .3, .055, "rgba(30,42,62,.25)");
  if (o.live && (YOU.has("outline") || !g.screen)) for (const [w, f] of [[.16, "#111827"], [.07, "#fff"]]) { c.strokeStyle = f; c.lineWidth = w; c.lineJoin = "round"; c.stroke(g.shape(D)); }
  if (g.lamp && o.big) g === GUYS.top ? O(c, .5, .55, .31, .3, "rgba(0,0,0,.28)") : O(c, .5, g === GUYS.tall ? .64 : .81, .2, .045, "rgba(0,0,0,.35)");
  if (g.screen && o.live) antenna(c, o, true, ...lamp);
  g.paint(c, D, col, o);
  if (g.screen) {
    // what it carries is in its hand, out at the side it faces: battery in the front hand, a key too, or in the
    // other hand when it has both. Facing away it's held on the right, where you can still see it
    const hand = (side, hold) => { const x = .5 + side * .33; R(c, Math.min(x, x + side * .13), .5, .13, .11, .03, col(-22)); hold(x + side * .1); };
    const grip = (x, y0, y1) => { R(c, x - .035, y0 - .035, .07, .085, .025, "#8fa0b8"); R(c, x - .035, y1 - .05, .07, .085, .025, "#8fa0b8"); };
    const front = D[0] < 0 ? -1 : 1, H = g.hold;
    if (H) {
      // the same, for the small ones
      const at = (sd, f) => { R(c, .5 + sd * (H.hand + .035) - .055, H.y - .045, .11, .09, .03, col(-22)); f(.5 + sd * H.x, sd); };
      if (o.batts > 0) at(front, (x, sd) => { x = .5 + sd * (H.bx - (sd > 0 ? .02 : 0)); meter(c, x, H.y, H.w, o.batts, o.max); for (const y of [H.y - .125, H.y + .07]) R(c, x - sd * H.w * .34 - .028, y, .056, .055, .02, "#8fa0b8"); });
      if (o.keys > 0) at(o.batts > 0 ? -front : front, (x, sd) => { key(c, x - sd * .03, H.y - .02, H.key, .2 * sd); R(c, x - sd * .03 - .05, H.y, .1, .07, .025, "#8fa0b8"); });
      if (o.live) antenna(c, o, false, ...lamp); return;
    }
    if (g.up) { c.save(); c.translate(...g.up); c.scale(g.up[2], g.up[2]); }
    if (o.batts > 0) hand(front, (x) => { const X = .5 + front * .435; meter(c, X, .565, .42, o.batts, o.max); grip(X - front * .13, .565 - .113, .565 + .113); });
    if (o.keys > 0) hand(o.batts > 0 ? -front : front, (x) => { const sd = o.batts > 0 ? -front : front; key(c, x - sd * .01, .53, .64, .2 * sd); R(c, x - sd * .02 - .06, .555, .12, .08, .025, "#8fa0b8"); });
    if (g.up) c.restore(); if (o.live) antenna(c, o, false, ...lamp); return;
  }
  if (o.batts > 0) { meter(c, ...g.charge, o.batts, o.max, "#86d95f"); ageBadge(c, o.age); }
  else if (o.age != null) T(c, String(o.age), ...g.age, "#0d1020");
  if (o.keys > 0) key(c, .84, .62, .46, .25);
}
