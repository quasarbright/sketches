import { GUYS, drawGuy } from "./guys.js";
// Three proposed worlds for Time Combinator, drawn in code. Each look supplies colors, the world
// behind the board (floor, walls, whatever is past them), and one drawing per piece.
// Everything is drawn in tile units: a tile is 1 × 1 with its top left at (0, 0).
const rnd = (x, y, k = 0) => { let n = (x * 374761393 + y * 668265263 + k * 982451653) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const R = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const O = (c, x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry ?? rx, 0, 0, 7); c.fill(); };
const P = (c, pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
const line = (c, pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
const ring = (c, x, y, rx, ry, w, col, a = 0, b = Math.PI * 2) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(x, y, rx, ry, 0, a, b); c.stroke(); };
const T = (c, str, x, y, size, col, al = "center") => { c.save(); c.translate(x, y); c.scale(.01, .01); c.fillStyle = col; c.font = `700 ${size * 100}px "Space Grotesk", system-ui, sans-serif`; c.textAlign = al; c.textBaseline = "middle"; c.fillText(str, 0, size * 5); c.restore(); };
const ANG = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

// ---------- pieces every look shares, colored by the look ----------
// a battery on its side: how full it is, and the turns left
function meter(c, x, y, w, n, max, green) {
  const h = w * .54, f = Math.max(0, Math.min(1, n / (max || 1)));
  R(c, x - w / 2 - .025, y - h / 2 - .025, w + .05, h + .05, .07, "#f4f7ee"); R(c, x + w / 2 + .02, y - h * .2, .05, h * .4, .02, "#f4f7ee");
  R(c, x - w / 2, y - h / 2, w, h, .05, "#10160f");
  if (f > 0) R(c, x - w / 2 + .02, y - h / 2 + .02, (w - .04) * f, h - .04, .035, green);
  c.save(); T(c, String(n), x, y, h * .82, "#f4f7ee");
  if (f > 0) { c.beginPath(); c.rect(x - w / 2, y - h / 2, .02 + (w - .04) * f, h); c.clip(); R(c, x - w / 2 + .02, y - h / 2 + .02, (w - .04) * f, h - .04, .035, green); T(c, String(n), x, y, h * .82, "#0d1a0b"); }
  c.restore();
}
function key(c, x, y, u, ang = .5) {
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(u, u);
  const go = (w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.arc(0, -.22, .15, 0, 7); c.moveTo(0, -.06); c.lineTo(0, .38); c.moveTo(0, .36); c.lineTo(.14, .36); c.moveTo(0, .2); c.lineTo(.12, .2); c.stroke(); };
  go(.2, "#7a5210"); go(.11, "#ffcf4d"); c.restore();
}
const hole = (c, x, y, u, f) => { O(c, x, y - u * .2, u * .3, u * .3, f); P(c, [[x - u * .13, y - u * .1], [x + u * .13, y - u * .1], [x + u * .24, y + u * .5], [x - u * .24, y + u * .5]], f); };

// holding a battery covers the age on your body, so the age moves up beside your head
const ageBadge = (c, n) => { if (n == null) return; const w = String(n).length > 1 ? .4 : .28; R(c, 1.0 - w, -.04, w, .27, .1, "#111827"); R(c, 1.03 - w, -.01, w - .06, .21, .08, "#fff"); T(c, String(n), 1.0 - w / 2, .1, .2, "#0d1020"); };

// ---------- you: one body for every look, dressed for the place ----------
function person(c, o, dress) {
  const col = (l, s = 80) => `hsl(${o.hue}, ${s}%, ${l}%)`, D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[o.face] || [0, 1];
  const base = dress.light;
  const body = () => { c.beginPath(); c.moveTo(.5, .44); c.bezierCurveTo(.32, .44, .28, .56, .235, .82); c.quadraticCurveTo(.22, .91, .31, .91); c.lineTo(.69, .91); c.quadraticCurveTo(.78, .91, .765, .82); c.bezierCurveTo(.72, .56, .68, .44, .5, .44); c.closePath(); };
  if (!o.noShadow) O(c, .5, .91, .32, .065, dress.shadow);
  if (o.live) for (const [w, f] of base < 63 ? [[.17, dress.you], [.075, "#fff"]] : [[.095, dress.you]]) { c.strokeStyle = f; c.lineWidth = w; c.lineJoin = "round"; body(); c.stroke(); dress.head(c, D, col, base, w); }
  c.fillStyle = col(base); body(); c.fill();
  // one side a step darker, so it has some shape
  c.save(); body(); c.clip(); P(c, [[.64, .4], [.8, .4], [.8, .95], [.7, .95]], col(base - 11)); dress.body?.(c, D, col, base); c.restore();
  dress.head(c, D, col, base, false);
  if (o.age != null && !(o.batts > 0)) T(c, String(o.age), .5, .74, .24, dress.ink);
  if (o.batts > 0) (K.meter ? K.meter(c, .5, .7, .58, o.batts, o.max) : meter(c, .485, .72, .56, o.batts, o.max, dress.green));
  if (o.batts > 0) ageBadge(c, o.age);
  if (o.keys > 0) key(c, .82, .62, .46, .25);
}
const eyes = (c, D, y = .33, col = "#1b1d2b", gap = .085) => { if (D[1] < 0) return; for (const s of [-1, 1]) O(c, .5 + s * gap + D[0] * .06, y + (D[1] > 0 ? .02 : 0), .027, .04, col); };
const SKIN = "#f3c9a5";

// ---------- walls with height: a top, and a front face wherever there's floor below ----------
const FACE = .52;
function eachTile(L, b, fn) { for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) fn(x, y); }
const wallAt = (L, x, y) => x < 0 || y < 0 || x >= L.w || y >= L.h || ["wall", "cell"].includes(L.tiles[y * L.w + x]);
function build(c, L, b, k) {
  eachTile(L, b, (x, y) => { if (wallAt(L, x, y)) { c.fillStyle = k.top; c.fillRect(x - .005, y - .005, 1.01, 1.01); } });
  k.beyond?.(c, L, b);
  eachTile(L, b, (x, y) => { if (!wallAt(L, x, y)) { c.save(); c.translate(x, y); k.floor(c, x, y); c.restore(); } });
  // the shade walls throw on the floor
  eachTile(L, b, (x, y) => {
    if (wallAt(L, x, y)) return;
    c.fillStyle = k.shade;
    if (wallAt(L, x, y - 1)) c.fillRect(x, y, 1, .16);
    if (wallAt(L, x - 1, y)) c.fillRect(x, y + (wallAt(L, x, y - 1) ? .16 : 0), .09, 1 - (wallAt(L, x, y - 1) ? .16 : 0));
  });
  eachTile(L, b, (x, y) => {
    if (!wallAt(L, x, y)) return;
    const open = { n: !wallAt(L, x, y - 1), s: !wallAt(L, x, y + 1), w: !wallAt(L, x - 1, y), e: !wallAt(L, x + 1, y) };
    if (open.s) { c.save(); c.translate(x, y + 1 - FACE); k.face(c, x, y, L, open); c.restore(); }
    k.edge(c, x, y, open);
  });
}
const trim = (col, w = .06) => (c, x, y, o) => {
  c.fillStyle = col;
  if (o.n) c.fillRect(x - .001, y, 1.002, w);
  if (o.w) c.fillRect(x, y, w, o.s ? 1 - FACE : 1.001);
  if (o.e) c.fillRect(x + 1 - w, y, w, o.s ? 1 - FACE : 1.001);
  if (o.s) c.fillRect(x - .001, y + 1 - FACE - w, 1.002, w);
};

// ================= 1. the test lab =================
const lab = {
  name: "Test Lab", light: true, ink: "#17212f", muted: "#3c4858", page: "#c3ccd7", accent: "#5b35c9", scrim: "#d6dde6",
  font: "Outfit", cp: "#6d3fe0", goal: "#12894f", danger: "#c9213f", ringOff: .8,
  sets: [
    { main: "#0d9488", mid: "#14a89b", dark: "#0b5f59", pale: "#d3fbf5", on: "#5eead4" },
    { main: "#2f55e6", mid: "#4168f5", dark: "#1c3497", pale: "#dde5ff", on: "#9db5ff" },
    { main: "#3f8f1f", mid: "#55a832", dark: "#28610f", pale: "#e4f8d8", on: "#a6ec7f" },
  ],
  wireOff: 1, green: "#86d95f",
  world: {
    top: "#c3ccd7", shade: "rgba(45,62,88,.17)",
    floor(c, x, y) { c.fillStyle = (x + y) % 2 ? "#f3f5f8" : "#ebeff3"; c.fillRect(0, 0, 1.003, 1.003); c.fillStyle = "#dbe1e8"; c.fillRect(0, .985, 1, .015); c.fillRect(.985, 0, .015, 1); },
    beyond(c, L, b) { eachTile(L, b, (x, y) => { if (!wallAt(L, x, y) || (x & 1) || (y & 1)) return; c.strokeStyle = "rgba(90,108,132,.13)"; c.lineWidth = .02; c.strokeRect(x, y, 2, 2); }); },
    face(c, x, y) {
      c.fillStyle = "#8e9db1"; c.fillRect(0, 0, 1.003, FACE); c.fillStyle = "#7c8ca2"; c.fillRect(0, FACE - .13, 1.003, .13);
      c.fillStyle = "rgba(35,50,72,.25)"; c.fillRect(0, 0, .018, FACE);
    },
    edge: trim("#e6ebf1", .05),
  },
  dress: {
    light: 60, ink: "#0d1020", you: "#111827", shadow: "rgba(30,42,62,.25)", green: "#86d95f",
    body(c, D, col, b) { c.fillStyle = "#fff"; if (D[1] >= 0) P(c, [[.4, .42], [.6, .42], [.5, .56]], "#fff"); },
    // a hard hat in your color
    head(c, D, col, b, out) {
      if (out) { c.lineWidth = out; c.beginPath(); c.ellipse(.5, .31, .2, .21, 0, 0, 7); c.stroke(); c.lineWidth = out * .8; c.beginPath(); c.roundRect(.25 + D[0] * .03, .235, .5, .065, .032); c.stroke(); return; }
      O(c, .5, .33, .185, .18, D[1] < 0 ? "#5b3a26" : SKIN); eyes(c, D, .35);
      c.fillStyle = col(b); c.beginPath(); c.ellipse(.5, .27, .2, .19, 0, Math.PI, 0); c.fill();
      R(c, .455, .075, .09, .19, .04, col(b + 14)); R(c, .25 + D[0] * .03, .235, .5, .065, .032, col(b - 12));
    },
  },
  tile(c, type, o) {
    const S = lab.sets[Math.max(0, o.col ?? 0)], t = o.now;
    if (type === "portal") {
      // a time machine set in the floor
      O(c, .5, .53, .46, .43, "#aab6c5"); O(c, .5, .5, .46, .43, "#dfe5ec"); O(c, .5, .5, .37, .345, o.sealed ? "#8391a4" : "#2a1a63");
      if (o.sealed) { for (const a of [0, 1, 2, 3, 4, 5]) line(c, [[.5, .5], [.5 + Math.cos(a * 1.047) * .35, .5 + Math.sin(a * 1.047) * .325]], .025, "#5d6b7f"); }
      else { [.31, .225, .14].forEach((r, i) => ring(c, .5, .5, r, r * .93, .045, ["#8b5cf6", "#a78bfa", "#ddd6fe"][i], (i % 2 ? -1 : 1) * t * (1 + i * .4), (i % 2 ? -1 : 1) * t * (1 + i * .4) + 4.6)); O(c, .5, .5, .05, .05, "#fff"); }
      for (let a = 0; a < 8; a++) O(c, .5 + Math.cos(a * .785 + .39) * .415, .5 + Math.sin(a * .785 + .39) * .388, .02, .02, o.sealed ? "#8391a4" : "#6d3fe0");
      return;
    }
    if (type === "goal") {
      // the way out: a doorway full of daylight, under an exit sign
      R(c, .04, .03, .92, .94, .06, "#1d2736"); P(c, [[.16, .97], [.16, .34], [.84, .34], [.84, .97]], "#ffe9a8"); P(c, [[.27, .97], [.27, .43], [.73, .43], [.73, .97]], "#fff8dc"); P(c, [[.36, .97], [.36, .52], [.64, .52], [.64, .97]], "#fff");
      T(c, "EXIT", .5, .19, .235, "#fff"); return;
    }
    if (type === "plate") {
      // a big floor button
      O(c, .5, .56, .43, .39, "#9aa8ba"); O(c, .5, .52, .43, .39, "#c9d2dd");
      if (o.on) { O(c, .5, .52, .34, .3, S.dark); O(c, .5, .54, .31, .265, S.on); }
      else { O(c, .5, .52, .34, .3, S.dark); O(c, .5, .44, .34, .3, S.mid); O(c, .5, .415, .24, .19, S.on); } return;
    }
    if (type === "door") {
      // a shutter that rolls up into the box above it: `up` is 0 shut, 1 open
      const up = o.up ?? (o.open ? 1 : 0), b = .97 - .81 * up;
      c.fillStyle = "#c2ccd8"; c.fillRect(0, 0, 1.003, 1); c.fillStyle = "#e9eef4"; c.fillRect(.08, .1, .84, .9);
      c.fillStyle = "rgba(35,50,72,.2)"; c.fillRect(.08, b, .84, Math.min(.12, 1 - b));
      for (const x of [0, .92]) { c.fillStyle = "#5d6c81"; c.fillRect(x, 0, .083, 1); c.fillStyle = "#8a99ad"; c.fillRect(x + .025, 0, .03, 1); }
      c.save(); c.beginPath(); c.rect(.08, .04, .84, b - .04); c.clip(); c.fillStyle = S.mid; c.fillRect(.08, 0, .84, 1);
      for (let y = b - .16; y > -.1; y -= .13) { c.fillStyle = S.dark; c.fillRect(.08, y, .84, .028); c.fillStyle = S.on; c.globalAlpha *= .55; c.fillRect(.08, y + .028, .84, .02); c.globalAlpha /= .55; }
      c.fillStyle = S.dark; c.fillRect(.08, b - .1, .84, .1); R(c, .4, b - .07, .2, .04, .02, S.pale); c.restore();
      lab.tile(c, "doortop", o); return;
    }
    if (type === "doortop") {
      R(c, -.02, -.02, 1.04, .2, .045, S.dark); R(c, 0, -.005, 1, .09, .035, S.main); for (const x of [.1, .9]) O(c, x, .13, .025, .025, o.open ? "#b8ff9c" : S.mid); return;
    }
    if (type === "socket") {
      c.strokeStyle = S.main; c.lineWidth = .045; for (const [x, y, a] of [[.13, .13, 0], [.87, .13, 1], [.87, .87, 2], [.13, .87, 3]]) { c.save(); c.translate(x, y); c.rotate(a * Math.PI / 2); c.lineCap = "round"; c.beginPath(); c.moveTo(0, .15); c.lineTo(0, 0); c.lineTo(.15, 0); c.stroke(); c.restore(); }
      R(c, .19, .32, .6, .36, .07, o.power ? S.on : S.mid); R(c, .79, .43, .055, .14, .02, o.power ? S.on : S.mid);
      if (o.power) meter(c, .485, .5, .5, o.power, o.max, lab.green); else { R(c, .225, .355, .53, .29, .05, "#22304a"); R(c, .225, .355, .53, .06, .03, "#111a2b"); } return;
    }
    if (type === "lock") {
      R(c, .07, .13, .86, .84, .1, "#8796a9"); R(c, .07, .05, .86, .82, .1, "#dfe5ec"); R(c, .14, .12, .72, .68, .07, S.mid);
      if (type === "socket") { if (o.power) meter(c, .485, .46, .54, o.power, o.max, lab.green); else { R(c, .22, .31, .52, .3, .06, "#101a26"); R(c, .74, .4, .06, .12, .02, "#101a26"); } return; }
      O(c, .5, .46, .26, .25, S.dark); if (o.inside) key(c, .5, .43, .62, 0); else hole(c, .5, .44, .42, "#f3f5f8"); return;
    }
    if (type === "crate") {
      // a plastic storage tote
      R(c, .1, .16, .82, .8, .07, "rgba(30,42,62,.22)"); R(c, .08, .06, .84, .86, .08, "#c4601a"); R(c, .08, .06, .84, .56, .08, "#ffa54a"); R(c, .16, .13, .68, .42, .05, "#f0872a");
      R(c, .37, .7, .26, .1, .05, "#7c380a"); for (const x of [.17, .77]) R(c, x, .66, .06, .22, .02, "#a94e12"); return;
    }
    if (type === "belt") {
      const run = !(o.col >= 0) || o.open, ph = run && !o.icon ? (t * 1.2 % 1) * .333 : 0;
      c.save(); c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]); c.fillStyle = o.col >= 0 ? S.main : "#66758a"; c.fillRect(-.5, -.45, 1.003, .9); c.fillStyle = "#39445a"; c.fillRect(-.5, -.36, 1.003, .72);
      c.beginPath(); c.rect(-.5, -.36, 1.003, .72); c.clip(); for (let i = -2; i < 3; i++) { const x = i * .333 + ph; line(c, [[x - .07, -.2], [x + .07, 0], [x - .07, .2]], .075, o.col >= 0 ? (run ? S.on : S.mid) : "#c5cfdb"); } c.restore(); return;
    }
    if (type === "battery") { O(c, .5, .74, .34, .07, "rgba(30,42,62,.22)"); R(c, .14, .3, .7, .42, .08, "#2a4d1c"); meter(c, .485, .5, .6, o.power, o.max || o.power, lab.green); return; }
    if (type === "key") { O(c, .5, .86, .2, .05, "rgba(30,42,62,.22)"); key(c, .5, .47, 1); return; }
    if (type === "cell") { R(c, .1, .24, .8, .58, .08, "#46566c"); meter(c, .485, .53, .58, o.power, o.max, lab.green); return; }
    if (type === "start") { c.setLineDash([.07, .06]); ring(c, .5, .5, .34, .32, .03, "#93a1b4"); c.setLineDash([]); }
  },
};

// ================= 2. the night garden =================
const leaf = (c, x, y, r, f) => O(c, x, y, r, r * .92, f);
const garden = {
  name: "Night Garden", ink: "#f1f5ea", muted: "#b3c4b8", page: "#10302a", accent: "#d9b8ff", scrim: "#0c201b",
  font: "Fredoka", cp: "#c79bff", goal: "#ffb65c", danger: "#ff6b78",
  sets: [
    { main: "#3fd0c0", mid: "#23a497", dark: "#0f5a55", pale: "#cdfaf3", on: "#7ff0e2" },
    { main: "#7c98ff", mid: "#5371e8", dark: "#263a8f", pale: "#dfe6ff", on: "#a9bcff" },
    { main: "#e2f36b", mid: "#a9bb2f", dark: "#55600f", pale: "#f8ffc9", on: "#eeff8a" },
  ],
  green: "#e2f36b",
  world: {
    top: "#143a33", shade: "rgba(8,18,24,.34)",
    floor(c, x, y) {
      c.fillStyle = (x + y) % 2 ? "#91877f" : "#8a8179"; c.fillRect(0, 0, 1.003, 1.003);
      for (let k = 0; k < 7; k++) O(c, .08 + rnd(x, y, k) * .84, .08 + rnd(x, y, k + 9) * .84, .02 + rnd(x, y, k + 20) * .025, .018 + rnd(x, y, k + 20) * .018, k % 2 ? "#a89d93" : "#756c65");
    },
    // past the hedges: more garden, with trees and a few flowers
    beyond(c, L, b) {
      eachTile(L, b, (x, y) => {
        const inside = x > -2 && y > -2 && x < L.w + 1 && y < L.h + 1;
        if (!wallAt(L, x, y)) return;
        for (let k = 0; k < 3; k++) leaf(c, x + rnd(x, y, k), y + rnd(x, y, k + 5), .13 + rnd(x, y, k + 8) * .12, k % 2 ? "#194539" : "#12342d");
        if (inside || rnd(x, y, 40) > .13) return;
        const r = .62 + rnd(x, y, 41) * .35, X = x + .5, Y = y + .5;
        if ((b.keep || []).some((q) => X + r > q.x0 && X - r < q.x1 && Y + r > q.y0 && Y - r < q.y1)) return;
        leaf(c, X + .08, Y + .16, r * 1.04, "#0f2721"); leaf(c, X, Y, r, "#1c4c3f"); leaf(c, X - r * .2, Y - r * .22, r * .62, "#245d4c"); leaf(c, X - r * .32, Y - r * .36, r * .26, "#2d6e59");
      });
    },
    face(c, x, y) {
      c.fillStyle = "#12302a"; c.fillRect(0, 0, 1.003, FACE);
      for (let k = 0; k < 7; k++) leaf(c, .07 + k * .145, .1 + rnd(x, y, k) * .3, .085, k % 2 ? "#194036" : "#153730");
      c.fillStyle = "#0c211d"; c.fillRect(0, FACE - .06, 1.003, .06);
      if (rnd(x, y, 77) < .3) for (const k of [0, 1]) { const fx = .25 + k * .4, fy = .2 + rnd(x, y, k + 3) * .12; for (let a = 0; a < 5; a++) O(c, fx + Math.cos(a * 1.257) * .032, fy + Math.sin(a * 1.257) * .032, .024, .024, "#e9e4f7"); O(c, fx, fy, .017, .017, "#f4c15a"); }
    },
    // a clipped hedge: a bumpy lit rim
    edge(c, x, y, o) {
      const g = "#2f7058", n = 5;
      for (let i = 0; i < n; i++) { const k = (i + .5) / n;
        if (o.n) leaf(c, x + k, y + .06, .12, g); if (o.w) if (!o.s || k < 1 - FACE) leaf(c, x + .06, y + k, .12, g); if (o.e) if (!o.s || k < 1 - FACE) leaf(c, x + .94, y + k, .12, g);
        if (o.s) leaf(c, x + k, y + 1 - FACE - .04, .125, g); }
    },
  },
  dress: {
    light: 68, ink: "#101526", you: "#ffffff", shadow: "rgba(8,14,20,.4)", green: "#e2f36b",
    body(c, D, col, b) { if (D[1] >= 0) for (const y of [.55]) O(c, .5, y, .025, .025, col(b - 34)); },
    // a raincoat with the hood up
    head(c, D, col, b, out) {
      const hood = () => { c.beginPath(); c.moveTo(.5, .05); c.bezierCurveTo(.66, .1, .755, .22, .735, .36); c.bezierCurveTo(.71, .52, .29, .52, .265, .36); c.bezierCurveTo(.245, .22, .34, .1, .5, .05); c.closePath(); };
      if (out) { c.lineWidth = out; hood(); c.stroke(); return; }
      c.fillStyle = col(b + 5); hood(); c.fill();
      if (D[1] < 0) { line(c, [[.5, .09], [.5, .44]], .02, col(b - 16)); return; }
      O(c, .5 + D[0] * .05, .33, .165, .14, col(b - 38)); O(c, .5 + D[0] * .06, .34, .145, .12, SKIN); eyes(c, D, .335, "#1b1d2b", .07);
    },
  },
  tile(c, type, o) {
    const S = garden.sets[Math.max(0, o.col ?? 0)], t = o.now;
    if (type === "portal") {
      // a hole through to another time, inside a ring of mushrooms; filled in once it's used
      if (o.sealed) { O(c, .5, .5, .4, .36, "#6b635c"); O(c, .5, .5, .31, .27, "#7a716a"); }
      else {
        O(c, .5, .5, .4, .36, "#b98cff"); O(c, .5, .5, .355, .315, "#efe0ff"); O(c, .5, .5, .325, .285, "#140b33");
        c.save(); c.beginPath(); c.ellipse(.5, .5, .325, .285, 0, 0, 7); c.clip(); O(c, .5, .56, .27, .23, "#23135a"); O(c, .5, .61, .17, .14, "#3a2190");
        for (let i = 0; i < 3; i++) ring(c, .5, .53, .1 + i * .075, .085 + i * .062, .032, ["#e9d5ff", "#a97bff", "#7345d6"][i], t * (1.4 - i * .35) + i * 2, t * (1.4 - i * .35) + i * 2 + 3.4); c.restore();
      }
      for (let i = 0; i < 10; i++) { const a = i * .6283 + .31, x = .5 + Math.cos(a) * .445, y = .5 + Math.sin(a) * .405; R(c, x - .015, y, .03, .055, .01, o.sealed ? "#a59c92" : "#fbf3e6"); c.fillStyle = o.sealed ? "#7d746c" : "#f0a4c8"; c.beginPath(); c.ellipse(x, y + .01, .052, .05, 0, Math.PI, 0); c.fill(); }
      return;
    }
    if (type === "goal") {
      // home: a cottage with the light on
      O(c, .5, .92, .44, .07, "rgba(8,14,20,.4)"); R(c, .16, .42, .68, .5, .04, "#e9dcc4"); R(c, .66, .08, .11, .24, .02, "#8d6a5b");
      P(c, [[.5, .04], [.98, .47], [.02, .47]], "#b5533c"); P(c, [[.5, .04], [.98, .47], [.88, .47], [.5, .13], [.12, .47], [.02, .47]], "#d06a4c");
      c.fillStyle = "#6b3f24"; c.beginPath(); c.roundRect(.4, .56, .2, .36, [.1, .1, 0, 0]); c.fill(); O(c, .555, .76, .015, .015, "#ffd98a");
      for (const x of [.21, .65]) R(c, x, .58, .14, .15, .02, "#ffc65e"); return;
    }
    if (type === "plate") {
      // a stepping stone with a painted top
      const lift = o.on ? 0 : .07; O(c, .5, .58, .43, .37, "#3a3a3d"); O(c, .5, .54 - lift + .03, .42, .355, "#5c5d63"); O(c, .5, .54 - lift, .42, .355, "#b9bbb8");
      O(c, .5, .54 - lift, .325, .27, o.on ? S.on : S.mid); if (!o.on) O(c, .47, .5 - lift, .2, .13, S.main); if (o.on) ring(c, .5, .54, .37, .31, .035, S.pale); return;
    }
    if (type === "door") {
      // a painted garden gate, swung open against its post
      for (const x of [0, .87]) { R(c, x, 0, .13, .98, .03, "#4d3828"); R(c, x, 0, .13, .12, .03, "#7a5a40"); }
      if (o.open) { P(c, [[.13, .08], [.27, .2], [.27, 1], [.13, .9]], S.mid); P(c, [[.16, .24], [.24, .31], [.24, .4], [.16, .33]], S.dark); P(c, [[.16, .62], [.24, .69], [.24, .78], [.16, .71]], S.dark); return; }
      for (let i = 0; i < 4; i++) { const x = .14 + i * .183; c.fillStyle = S.dark; c.beginPath(); c.roundRect(x, .08, .175, .88, [.09, .09, .01, .01]); c.fill(); c.fillStyle = i % 2 ? S.mid : S.main; c.beginPath(); c.roundRect(x + .012, .06, .151, .85, [.08, .08, .01, .01]); c.fill(); }
      R(c, .13, .27, .74, .09, .02, S.dark); R(c, .13, .66, .74, .09, .02, S.dark); O(c, .76, .51, .04, .04, "#ffe2a0"); return;
    }
    if (type === "lock" || type === "socket") {
      // a stone plinth, painted on top
      R(c, .08, .16, .84, .8, .1, "#3a3a3d"); R(c, .08, .06, .84, .8, .12, "#b9bbb8"); R(c, .15, .12, .7, .66, .09, S.mid);
      if (type === "socket") { if (o.power) jar(c, .5, .45, .8, o.power, o.max, t); else { R(c, .3, .24, .4, .44, .09, "#122427"); R(c, .34, .17, .32, .07, .02, "#122427"); } return; }
      O(c, .5, .45, .25, .24, S.dark); if (o.inside) key(c, .5, .43, .62, 0); else hole(c, .5, .43, .42, S.pale); return;
    }
    if (type === "crate") {
      R(c, .1, .16, .82, .8, .06, "rgba(8,14,20,.4)"); R(c, .08, .08, .84, .84, .06, "#5f3d22"); for (const y of [.12, .39, .66]) R(c, .12, y, .76, .22, .025, "#c08a52");
      R(c, .12, .08, .12, .84, .03, "#8b5c33"); R(c, .76, .08, .12, .84, .03, "#8b5c33"); for (const x of [.18, .82]) for (const y of [.22, .5, .77]) O(c, x, y, .018, .018, "#3b2513"); return;
    }
    if (type === "belt") {
      // a stream: the water carries you
      const run = !(o.col >= 0) || o.open, ph = run && !o.icon ? (t * 1.1 % 1) * .5 : 0;
      c.save(); c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]); c.fillStyle = o.col >= 0 ? S.mid : "#5a5753"; c.fillRect(-.5, -.5, 1.003, 1); c.fillStyle = run ? "#1f5f8c" : "#33505f"; c.fillRect(-.5, -.4, 1.003, .8);
      c.beginPath(); c.rect(-.5, -.4, 1.003, .8); c.clip(); c.fillStyle = run ? "#2c79ab" : "#3d5c6b"; c.fillRect(-.5, -.26, 1.003, .5);
      for (let i = -2; i < 3; i++) for (const [y, d] of [[0, 0]]) { const x = i * .5 + ph + d; line(c, [[x - .1, y - .2], [x + .07, y], [x - .1, y + .2]], .065, run ? "#cdeeff" : "#7e98a4"); }
      c.restore(); return;
    }
    if (type === "battery") { O(c, .5, .84, .24, .055, "rgba(8,14,20,.4)"); jar(c, .5, .5, .95, o.power, o.max || o.power, t); return; }
    if (type === "key") { O(c, .5, .86, .2, .05, "rgba(8,14,20,.4)"); key(c, .5, .47, 1); return; }
    if (type === "cell") { R(c, .2, .1, .6, .82, .1, "#0c211d"); jar(c, .5, .53, .84, o.power, o.max, t); return; }
    if (type === "start") { c.setLineDash([.07, .06]); ring(c, .5, .5, .34, .32, .03, "#b8b4ae"); c.setLineDash([]); }
  },
};
// a jar of fireflies: how bright it is, and the turns of light left
function jar(c, x, y, u, n, max, t) {
  c.save(); c.translate(x, y); c.scale(u, u); const f = Math.max(0, Math.min(1, n / (max || 1))), top = .33 - .5 * f;
  const glass = () => { c.beginPath(); c.moveTo(-.17, -.36); c.lineTo(.17, -.36); c.bezierCurveTo(.17, -.26, .3, -.26, .3, -.12); c.lineTo(.3, .28); c.quadraticCurveTo(.3, .38, .2, .38); c.lineTo(-.2, .38); c.quadraticCurveTo(-.3, .38, -.3, .28); c.lineTo(-.3, -.12); c.bezierCurveTo(-.3, -.26, -.17, -.26, -.17, -.36); c.closePath(); };
  c.fillStyle = "#24403d"; glass(); c.fill();
  c.save(); glass(); c.clip(); c.fillStyle = "#e2f36b"; c.fillRect(-.3, top, .6, .7); O(c, -.12, top - .06, .025, .025, "#f4ffb0"); O(c, .13, top - .1, .02, .02, "#f4ffb0"); c.restore();
  T(c, String(n), 0, .1, .42, "#f8ffd0"); c.save(); c.beginPath(); c.rect(-.3, top, .6, .7); c.clip(); glass(); c.clip(); c.fillStyle = "#e2f36b"; c.fillRect(-.3, top, .6, .7); T(c, String(n), 0, .1, .42, "#1a210a"); c.restore();
  c.strokeStyle = "#eefaf4"; c.lineWidth = .05; c.lineJoin = "round"; glass(); c.stroke(); line(c, [[-.22, -.09], [-.22, .06]], .035, "rgba(255,255,255,.85)");
  R(c, -.21, -.47, .42, .13, .035, "#b0803f"); R(c, -.21, -.47, .42, .05, .025, "#d9a75c"); c.restore();
}
garden.meter = (c, x, y, w, n, max) => jar(c, x, y - .02, w * 1.15, n, max, 0);

// ================= 3. the clock house =================
const house = {
  name: "Clock House", ink: "#fbf1e2", muted: "#cbb5a4", page: "#2c1d26", accent: "#ffc489", scrim: "#261921",
  font: "Bricolage Grotesque", cp: "#cda4ff", goal: "#7fd08a", danger: "#ff6f6f",
  sets: [
    { main: "#2fbcae", mid: "#1f978c", dark: "#0c504b", pale: "#cdf8f1", on: "#74ecdd" },
    { main: "#5e80f5", mid: "#4664dd", dark: "#213285", pale: "#dee6ff", on: "#a5b9ff" },
    { main: "#8bcb52", mid: "#64a332", dark: "#2f5a11", pale: "#e8f9d6", on: "#bdf18a" },
  ],
  green: "#9be36b",
  world: {
    top: "#2c1d26", shade: "rgba(40,16,12,.3)",
    // floorboards
    floor(c, x, y) {
      for (let k = 0; k < 3; k++) { const v = rnd(x >> 1, y, k); c.fillStyle = v < .33 ? "#b27a4c" : v < .66 ? "#a97246" : "#ba8354"; c.fillRect(0, k / 3, 1.003, .337); }
      c.fillStyle = "rgba(86,46,24,.42)"; for (let k = 0; k < 3; k++) { c.fillRect(0, k / 3, 1.003, .014); if ((x + k + y) % 3 === 0) c.fillRect(.3 + k * .2, k / 3, .014, .333); }
    },
    // wallpaper over a white baseboard, with the odd picture or window
    face(c, x, y, L) {
      c.fillStyle = "#5d6f86"; c.fillRect(0, 0, 1.003, FACE); c.fillStyle = "#677a92"; for (let k = 0; k < 3; k++) c.fillRect(k / 3 + .08, 0, .14, FACE);
      c.fillStyle = "#efe2cf"; c.fillRect(0, FACE - .12, 1.003, .12); c.fillStyle = "#cdbca6"; c.fillRect(0, FACE - .12, 1.003, .02);
      if (y >= 0 && y < L.h && L.tiles[y * L.w + x] === "wall" && rnd(x, y, 5) < .3) {
        if (rnd(x, y, 6) < .55) { R(c, .3, .055, .4, .3, .02, "#6b4024"); R(c, .335, .09, .33, .23, .01, "#e8d9b8"); P(c, [[.335, .32], [.45, .17], [.53, .25], [.58, .2], [.665, .32]], "#7f9a78"); }
        else { R(c, .3, .04, .4, .33, .02, "#efe2cf"); R(c, .335, .075, .33, .26, .01, "#1f2a4d"); O(c, .56, .15, .045, .045, "#f7f0d0"); c.fillStyle = "#efe2cf"; c.fillRect(.487, .06, .026, .29); c.fillRect(.32, .2, .36, .02); }
      }
    },
    // outside: the roof, in rows of shingles
    beyond(c, L, b) { eachTile(L, b, (x, y) => { if (!wallAt(L, x, y)) return; for (const r of [0, .5]) for (const k of [0, .5]) ring(c, x + k + (r ? .5 : .25), y + r, .25, .4, .022, "#3a2833", 0, Math.PI); }); },
    edge: trim("#5a3f4c", .07),
  },
  dress: {
    light: 66, ink: "#141226", you: "#ffffff", shadow: "rgba(50,20,12,.4)", green: "#9be36b",
    body(c, D, col, b) { c.fillStyle = col(b + 16); c.fillRect(.2, .855, .6, .07); },
    // pajamas and a nightcap
    head(c, D, col, b, out) {
      const k = D[0] < 0 ? -1 : 1, m = (x) => .5 + (x - .5) * k; // the cap hangs behind you
      const cap = () => { c.beginPath(); c.moveTo(m(.72), .27); c.bezierCurveTo(m(.7), .04, m(.46), -.01, m(.27), .12); c.bezierCurveTo(m(.13), .22, m(.1), .36, m(.115), .52); c.bezierCurveTo(m(.17), .4, m(.21), .33, m(.285), .28); c.closePath(); };
      const tip = () => { c.beginPath(); c.ellipse(m(.115), .55, .055, .055, 0, 0, 7); };
      if (out) { c.lineWidth = out; c.beginPath(); c.ellipse(.5, .33, .2, .185, 0, 0, 7); c.stroke(); cap(); c.stroke(); tip(); c.stroke(); return; }
      O(c, .5, .335, .2, .18, D[1] < 0 ? "#6e4630" : SKIN); eyes(c, D, .36);
      c.fillStyle = col(b - 14); cap(); c.fill(); c.save(); cap(); c.clip();
      for (const x of [.6, .42, .26, .14]) line(c, [[m(x), -.05], [m(x - .05), .5]], .06, col(b + 12)); c.restore();
      c.fillStyle = col(b + 16); tip(); c.fill();
    },
  },
  tile(c, type, o) {
    const S = house.sets[Math.max(0, o.col ?? 0)], t = o.now;
    if (type === "portal") {
      // a grandfather clock you step into, its hands running backward; stopped and dark once used
      O(c, .5, .94, .36, .06, "rgba(50,20,12,.4)"); const w = o.sealed ? "#5b4438" : "#7a3f22", w2 = o.sealed ? "#6d5548" : "#99542f";
      R(c, .17, .84, .66, .12, .03, w); R(c, .23, .34, .54, .54, .02, w2); P(c, [[.5, -.24], [.84, -.03], [.16, -.03]], w); R(c, .17, -.06, .66, .46, .05, w); 
      R(c, .3, .42, .4, .44, .03, o.sealed ? "#33262a" : "#3a1f7a");
      if (!o.sealed) { c.save(); c.beginPath(); c.roundRect(.3, .42, .4, .44, .03); c.clip(); for (const [r, k] of [[.24, "#6b46c9"], [.16, "#9b78f0"], [.08, "#e4d6ff"]]) O(c, .5 + Math.cos(-t * 1.5 + r * 9) * .025, .65 + Math.sin(-t * 1.5 + r * 9) * .025, r, r * 1.05, k); c.restore(); }
      O(c, .5, .16, .19, .19, "#e8b04a"); O(c, .5, .16, .155, .155, o.sealed ? "#b9aea2" : "#fff6e6"); const a = o.sealed ? -Math.PI / 2 : -t * 2;
      line(c, [[.5, .16], [.5 + Math.cos(a) * .115, .16 + Math.sin(a) * .115]], .025, "#33202a"); line(c, [[.5, .16], [.5 + Math.cos(a / 12 - 1) * .07, .16 + Math.sin(a / 12 - 1) * .07]], .035, "#33202a"); return;
    }
    if (type === "goal") {
      // bed
      R(c, .12, .1, .8, .86, .07, "rgba(50,20,12,.35)"); R(c, .1, .02, .8, .9, .07, "#6b3a20"); R(c, .15, .1, .7, .78, .05, "#fbf4e8"); R(c, .23, .14, .54, .2, .07, "#fff"); ring(c, .5, .24, .0, .0, 0, "#fff");
      R(c, .23, .31, .54, .03, .015, "#dccdb8"); R(c, .13, .42, .74, .47, .05, "#4fae63"); R(c, .13, .42, .74, .11, .04, "#a7e0ae"); c.fillStyle = "#3f9854"; c.fillRect(.36, .53, .04, .36); c.fillRect(.6, .53, .04, .36); c.fillRect(.13, .69, .74, .04); return;
    }
    if (type === "plate") {
      // a brass-rimmed floor button
      const l = o.on ? 0 : .08; O(c, .5, .57, .43, .37, "#6b4313"); O(c, .5, .53, .43, .37, "#e2aa45"); O(c, .5, .53, .345, .29, "#5a3510");
      O(c, .5, .55, .33, .275, S.dark); O(c, .5, .55 - l, .33, .275, o.on ? S.on : S.mid); if (!o.on) O(c, .5, .45, .21, .13, S.main); return;
    }
    if (type === "door") {
      R(c, 0, 0, 1, 1, 0, "#5b3a29");
      if (o.open) { c.fillStyle = "#d49a63"; c.fillRect(.08, .05, .84, .95); P(c, [[.08, .05], [.26, .15], [.26, 1], [.08, 1]], S.mid); P(c, [[.115, .19], [.225, .25], [.225, .52], [.115, .5]], S.dark); P(c, [[.115, .6], [.225, .61], [.225, .88], [.115, .88]], S.dark); return; }
      R(c, .08, .05, .84, .95, .02, S.dark); R(c, .1, .05, .8, .9, .02, S.mid);
      for (const x of [.18, .54]) { R(c, x, .13, .28, .32, .03, S.dark); R(c, x + .02, .155, .24, .28, .02, S.main); R(c, x, .54, .28, .32, .03, S.dark); R(c, x + .02, .565, .24, .28, .02, S.main); }
      O(c, .83, .5, .055, .055, "#7a5210"); O(c, .83, .49, .045, .045, "#ffd166"); return;
    }
    if (type === "lock" || type === "socket") {
      // a painted cabinet
      R(c, .08, .14, .84, .82, .07, "#4a2816"); R(c, .08, .05, .84, .82, .07, "#8a5230"); R(c, .15, .12, .7, .68, .05, S.mid);
      if (type === "socket") { if (o.power) meter(c, .485, .46, .54, o.power, o.max, house.green); else { R(c, .22, .31, .52, .3, .06, "#1d1218"); R(c, .74, .4, .06, .12, .02, "#1d1218"); } return; }
      O(c, .5, .46, .26, .25, "#e2aa45"); O(c, .5, .46, .215, .205, S.dark); if (o.inside) key(c, .5, .43, .62, 0); else hole(c, .5, .44, .38, "#fff1c9"); return;
    }
    if (type === "crate") {
      // a taped-up moving box
      R(c, .1, .16, .84, .8, .04, "rgba(50,20,12,.4)"); R(c, .07, .05, .86, .87, .04, "#8f6a3e"); R(c, .07, .05, .86, .5, .04, "#ecc48b"); R(c, .07, .55, .86, .37, .03, "#d3a566");
      c.fillStyle = "#fbe9c4"; c.fillRect(.42, .05, .16, .62); c.fillStyle = "rgba(110,72,32,.6)"; c.fillRect(.07, .285, .35, .02); c.fillRect(.58, .285, .35, .02); line(c, [[.7, .84], [.7, .68]], .03, "#7a5427"); line(c, [[.65, .73], [.7, .67], [.75, .73]], .03, "#7a5427"); return;
    }
    if (type === "belt") {
      // a carpet runner that runs
      const run = !(o.col >= 0) || o.open, ph = run && !o.icon ? (t * 1.2 % 1) * .333 : 0, m = o.col >= 0 ? S.dark : "#6d2438", e = o.col >= 0 ? S.main : "#e2aa45";
      c.save(); c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]); c.fillStyle = m; c.fillRect(-.5, -.44, 1.003, .88); c.fillStyle = e; c.fillRect(-.5, -.39, 1.003, .045); c.fillRect(-.5, .345, 1.003, .045);
      c.beginPath(); c.rect(-.5, -.33, 1.003, .66); c.clip(); for (let i = -2; i < 3; i++) { const x = i * .333 + ph; line(c, [[x - .07, -.2], [x + .07, 0], [x - .07, .2]], .075, o.col >= 0 ? (run ? S.on : S.mid) : "#f0c879"); } c.restore(); return;
    }
    if (type === "battery") { O(c, .5, .76, .34, .06, "rgba(50,20,12,.4)"); R(c, .14, .3, .7, .43, .08, "#2f5a11"); meter(c, .485, .5, .6, o.power, o.max || o.power, house.green); return; }
    if (type === "key") { O(c, .5, .86, .2, .05, "rgba(50,20,12,.4)"); key(c, .5, .47, 1); return; }
    if (type === "cell") { R(c, .1, .24, .8, .58, .06, "#6b4024"); meter(c, .485, .53, .58, o.power, o.max, house.green); return; }
    if (type === "start") { c.setLineDash([.07, .06]); ring(c, .5, .5, .34, .32, .03, "#f0cfa2"); c.setLineDash([]); }
  },
};

const LOOKS = { lab, garden, house };
const pick = new URLSearchParams(location.search).get("look");
export const LOOK_ID = LOOKS[pick] ? pick : "lab";
export const K = LOOKS[LOOK_ID];
const GUY = LOOK_ID === "lab" ? GUYS[new URLSearchParams(location.search).get("guy")] : null;
K.sets.forEach((s) => Object.assign(s, { lit: s.on, shadow: s.dark, hi: s.on, paleHi: "#fff" }));

const unit = (ctx, x, y, s, fn) => { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); fn(ctx); ctx.restore(); };
// doors take a moment to roll up or down; one not drawn lately (another level) starts where it should be
const lifts = new Map();
const lift = (ctx, x, y, open) => {
  const id = ctx.canvas.id + "," + Math.round(x) + "," + Math.round(y), t = performance.now(), to = open ? 1 : 0, q = lifts.get(id);
  if (!q || t - q.t > 400) { lifts.set(id, { up: to, t }); return to; }
  const d = (t - q.t) / 220; q.up = to > q.up ? Math.min(to, q.up + d) : Math.max(to, q.up - d * 1.6); q.t = t; return q.up;
};
export const tile = (ctx, type, x, y, s, o = {}) => unit(ctx, x, y, s, (c) => K.tile(c, type, { ...o, now: performance.now() / 1000, up: type === "door" && ctx.canvas.id === "board" ? lift(ctx, x, y, o.open) : undefined }));
// the box a door rolls up into, drawn again over anyone standing under it
export const doorTop = LOOK_ID === "lab" ? (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => K.tile(c, "doortop", o)) : null;

// a pocketwatch: one hand going round once every 12 turns, and the turn in figures below
export function pocketwatch(c, turn, label) {
  const TAU = Math.PI * 2, x = .5, y = .56;
  ring(c, x, .085, .06, .06, .035, "#c98f2b"); R(c, x - .05, .11, .1, .09, .02, "#a87319");
  O(c, x, y + .015, .415, .415, "#a87319"); O(c, x, y, .41, .41, "#f0bd55"); O(c, x, y, .345, .345, "#fffdf6");
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = i % 3 ? .3 : .275; line(c, [[x + Math.sin(a) * .315, y - Math.cos(a) * .315], [x + Math.sin(a) * r, y - Math.cos(a) * r]], i % 3 ? .016 : .028, "#46536a"); }
  const a = turn / 12 * TAU; line(c, [[x - Math.sin(a) * .05, y + Math.cos(a) * .05], [x + Math.sin(a) * .26, y - Math.cos(a) * .26]], .038, K.cp); O(c, x, y, .04, .04, K.cp);
  T(c, label, x, 1.12, .27, K.ink);
}
export const self = (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => { c.globalAlpha = o.alpha ?? 1; GUY ? drawGuy(c, GUY, o, { meter, key, T, ageBadge }) : person(c, o, K.dress); });
export const charge = (ctx, x, y, s, n, max) => unit(ctx, x, y, s, (c) => (K.meter ? K.meter(c, 0, 0, .54, n, max) : meter(c, 0, 0, .54, n, max, K.green)));
export const tag = (ctx, x, y, s, str) => unit(ctx, x, y, s, (c) => { R(c, .25, .79, .5, .25, .06, K.light ? "#fff" : "rgba(20,14,34,.9)"); T(c, str, .5, .915, .22, K.cp); });
// the world: the level's floor and walls, carried on past the board to the edges of `b` (in tiles)
export function world(ctx, L, s, ox, oy, b) { unit(ctx, ox, oy, s, (c) => build(c, L, b, K.world)); }

// a portal someone went into: open, with that self part way through it, dimmed, and the light
// closing over their legs
export const through = LOOK_ID !== "lab" ? null : (ctx, x, y, s, o) => unit(ctx, x, y, s, (c) => {
  const t = performance.now() / 1000;
  O(c, .5, .53, .46, .43, "#aab6c5"); O(c, .5, .5, .46, .43, "#dfe5ec"); O(c, .5, .5, .4, .37, "#7c4df0"); O(c, .5, .5, .355, .328, "#4a30a8");
  // inside the circle, and free to stick out over the top of it
  c.save(); c.beginPath(); c.ellipse(.5, .5, .355, .328, 0, 0, Math.PI); c.lineTo(.145, -.3); c.lineTo(.855, -.3); c.lineTo(.855, .5); c.clip();
  c.save(); c.translate(.09, -.03); c.scale(.82, .82); c.globalAlpha = .72; const p = { ...o, live: false, age: null, keys: 0, batts: 0, noShadow: true }; GUY ? drawGuy(c, GUY, p, { meter, key, T, ageBadge }) : person(c, p, K.dress); c.restore();
  c.beginPath(); c.moveTo(.1, .62); for (let i = 0; i <= 16; i++) c.lineTo(.1 + i * .05, .6 + Math.sin(i * .9 + t * 3) * .018); c.lineTo(.9, 1); c.lineTo(.1, 1); c.closePath(); c.fillStyle = "#7c4df0"; c.fill();
  c.beginPath(); c.ellipse(.5, .5, .355, .328, 0, 0, Math.PI); c.clip(); for (const [r, w] of [[.3, 0], [.2, 2]]) ring(c, .5, .7, r, r * .34, .028, "#d8c8ff", t * 1.3 + w, t * 1.3 + w + 3.6); c.restore();
  ring(c, .5, .5, .378, .35, .045, "#b79cff", 0, Math.PI);
});
