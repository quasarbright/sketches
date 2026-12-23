// ?tiles=flat: the test lab with no depth at all. Everything is one bold shape seen straight on: no shading, no glow,
// nothing standing up. Tiles are outlines that fill in when they're on, and the robot is a face in the middle.
export function makeFlat({ LAB, labBattery, labKey, digits, DARK, R, O, P, T, line, ring, bolt, infinity, wallAt, ANG }) {
  const F = DARK ? { gap: "#151c28", floor: "#212b3a", wall: "#4a5870", mortar: "#414e65", knock: "#0f141d", ink: "#0b1020", screen: "#0f1624", text: "#e8edf5", dim: "#8c9cb5", belt: "#34415a", crate: "#f59a3c", crateIn: "#a85510", green: "#5fe07a", greenLo: "#2a9a4b", gold: "#ffcf4d", portal: "#a878ff", hole: "#291a52", lamp: "#ffd98f" }
    : { gap: "#d7dee7", floor: "#f5f7fa", wall: "#7f8fa6", mortar: "#748399", knock: "#fff", ink: "#0b1020", screen: "#141c2b", text: "#fff", dim: "#5a6a80", belt: "#c3cedb", crate: "#f08a24", crateIn: "#8f440a", green: "#58d873", greenLo: "#2f9d50", gold: "#f5b81f", portal: "#7c4dea", hole: "#e6dbff", lamp: "#ffab1a" };
  const WALL = .42, IN = .095, BAND = .1, SQ = 1 - IN * 2, Q = .16; // the middle line of a rim, how thick it is, how round
  const rim = (c, f, w = BAND, d = 0) => { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.roundRect(IN + d, IN + d, SQ - d * 2, SQ - d * 2, Math.max(.02, Q - d)); c.stroke(); };
  const mix = (k) => k * k * (3 - 2 * k), spot = (o) => mix(o.stood || 0);
  // an upright battery: how full it is, and the turns left in it
  function battery(c, x, y, h, n, max, level = n, edge = F.knock) {
    const w = h * .68, t = y - h * .43, H = h * .93, r = h * .13, f = n >= 900 ? 1 : Math.max(0, Math.min(1, level / (max || 1)));
    if (edge) { R(c, x - w / 2 - .03, t - .03, w + .06, H + .06, r + .03, edge); R(c, x - w * .22 - .03, t - h * .1 - .03, w * .44 + .06, h * .2, .04, edge); }
    R(c, x - w * .22, t - h * .1, w * .44, h * .16, h * .04, f > .98 ? F.green : F.greenLo); R(c, x - w / 2, t, w, H, r, F.greenLo);
    c.save(); c.beginPath(); c.rect(x - w, t + H * (1 - f), w * 2, H * f + .01); c.clip(); R(c, x - w / 2, t, w, H, r, F.green); c.restore();
    if (n >= 900) infinity(c, x, t + H / 2, w * .36, h * .2, F.ink, h * .085); else T(c, String(n), x, t + H * .52, h * (n > 9 ? .46 : .58), F.ink);
  }
  // where a battery goes: the same shape, empty
  const noBattery = (c, f, on) => { const h = .46, w = h * .68, y = .53 - h * .43; R(c, .5 - w * .24, y - h * .13, w * .48, h * .16, h * .04, f); c.strokeStyle = f; c.lineWidth = .05; c.beginPath(); c.roundRect(.5 - w / 2 + .025, y + .025, w - .05, h * .93 - .05, h * .1); c.stroke(); bolt(c, .5, y + h * .465, .24, on); };
  // a key, bow at the top
  function key(c, x, y, h, a = 0, f = F.gold, edge = F.knock) {
    c.save(); c.translate(x, y); c.rotate(a); c.scale(h, h); c.lineCap = c.lineJoin = "round";
    for (const [col, w] of edge ? [[edge, .27], [f, .15]] : [[f, .15]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(0, -.24, .17, 0, 7); c.moveTo(0, -.07); c.lineTo(0, .42); c.moveTo(0, .4); c.lineTo(.17, .4); c.moveTo(0, .2); c.lineTo(.14, .2); c.stroke(); }
    c.restore();
  }
  const portal = (c, t, o) => {
    O(c, .5, .5, .4, .4, F.hole);
    // rings drift in toward the middle and fade, while it's still open
    if (!o.sealed) for (const k of [0, .5]) { const q = (t * .22 + k) % 1; c.save(); c.globalAlpha *= .5 * Math.sin(q * Math.PI); ring(c, .5, .5, .38 - q * .12, .38 - q * .12, .02, F.portal); c.restore(); }
  };
  const portalRim = (c) => ring(c, .5, .5, .41, .41, BAND, F.portal);

  function tile(c, type, o, S, t) {
    const off = DARK ? S.mid : S.main, dim = DARK ? S.off : S.pale, on = DARK ? S.on : S.main;
    if (type === "plate") {
      // a square button: an outline with a pad in it that grows to fill it
      const k = mix(o.press ?? (o.on ? 1 : 0)), d = .13 * (1 - k); R(c, IN, IN, SQ, SQ, Q, dim);
      R(c, IN + .03 + d, IN + .03 + d, SQ - .06 - d * 2, SQ - .06 - d * 2, .1, S.main); rim(c, k > .5 ? S.on : off); return true;
    }
    if (type === "socket") {
      // the outline is eight dashes that go out one after another as the battery runs down
      const lit = !!o.power, f = !lit ? 0 : o.power >= 900 ? 1 : Math.max(0, Math.min(1, (o.level ?? o.power) / (o.max || 1)));
      R(c, IN, IN, SQ, SQ, Q, dim); const flat = SQ - Q * 2, len = 4 * flat + Math.PI * 2 * Q, seg = len / 8, dash = seg * .66;
      c.lineCap = "butt"; c.lineWidth = BAND;
      const path = () => { const a = IN, b = 1 - IN; c.beginPath(); c.moveTo(.5, a); c.lineTo(b - Q, a); c.arc(b - Q, a + Q, Q, -Math.PI / 2, 0); c.lineTo(b, b - Q); c.arc(b - Q, b - Q, Q, 0, Math.PI / 2); c.lineTo(a + Q, b); c.arc(a + Q, b - Q, Q, Math.PI / 2, Math.PI); c.lineTo(a, a + Q); c.arc(a + Q, a + Q, Q, Math.PI, Math.PI * 1.5); c.lineTo(.5, a); };
      for (let i = 0; i < 8; i++) { const at = i * seg + (seg - dash) / 2, k = Math.max(0, Math.min(1, f * 8 - i)); for (const [n, col] of [[1, lit ? S.dark : off], [k, S.on]]) if (n > 0) { path(); c.setLineDash([dash * n, 9]); c.lineDashOffset = -at; c.strokeStyle = DARK || col !== S.on ? col : S.main; c.stroke(); } }
      c.setLineDash([]); c.lineDashOffset = 0;
      if (lit) battery(c, .5, .53, .46, o.power, o.max, o.level, null); else noBattery(c, off, on); return true;
    }
    if (type === "lock") {
      const lit = !!o.on || !!o.inside; O(c, .5, .5, .41, .41, dim); ring(c, .5, .5, .405, .405, BAND, lit ? on : off);
      if (o.inside) key(c, .47, .5, .5, 0, F.gold, null); else { const f = DARK ? S.on : S.main; O(c, .5, .43, .105, .105, f); P(c, [[.462, .45], [.538, .45], [.59, .67], [.41, .67]], f); } return true;
    }
    if (type === "portal") { portal(c, t, o); if (o.tlabel && !o.sealed) T(c, o.tlabel, .5, .515, .26, DARK ? "#efe6ff" : "#4a22b0"); portalRim(c); return true; }
    if (type === "goal") { R(c, .045, .045, .91, .91, Q + .03, DARK ? "#fff1c9" : "#1d2736"); T(c, "EXIT", .5, .515, .3, DARK ? "#1a2233" : "#fff"); return true; }
    if (type === "belt") {
      const run = !(o.col >= 0) || o.open, ph = run && !o.icon ? (t * 1.2 % 1) * .25 : 0, own = o.col >= 0;
      c.save(); c.translate(.5, .5); c.rotate(ANG[o.dir || "right"]); c.fillStyle = own ? (run ? (DARK ? S.dark : S.main) : dim) : F.belt; c.fillRect(-.5, -.47, 1.003, .94); c.beginPath(); c.rect(-.5, -.5, 1.003, 1); c.clip();
      for (const s of [-1, 1]) for (let i = -3; i < 4; i++) { const x = i * .25 + ph; line(c, [[x - .04, s * .36 - .075], [x + .04, s * .36], [x - .04, s * .36 + .075]], .055, own ? (run ? (DARK ? S.on : "#fff") : off) : F.dim); }
      c.restore(); return true;
    }
    if (type === "door") {
      // three bars that roll up out of the way, between two posts on the sides where the walls are
      const up = o.lift ?? (o.open ? 1 : 0), b = 1 - up;
      if (b > 0) { c.save(); c.beginPath(); c.rect(0, 0, 1, 1); c.clip(); for (let i = 0; i < 3; i++) R(c, .02, i / 3 + .02 - up, .96, .293, .04, DARK ? S.mid : S.main); c.restore(); }
      if (up > 0) { const w = .085 * mix(Math.min(1, up * 2)); c.fillStyle = on; if (o.across) { c.fillRect(0, 0, 1.003, w); c.fillRect(0, 1 - w, 1.003, w); } else { c.fillRect(0, 0, w, 1.003); c.fillRect(1 - w, 0, w, 1.003); } } return true;
    }
    if (type === "doortop") return true;
    if (type === "crate") {
      R(c, .15, .15, .7, .7, .1, F.knock); R(c, .18, .18, .64, .64, .08, F.crateIn); R(c, .245, .245, .51, .51, .03, F.crate);
      line(c, [[.27, .27], [.73, .73]], .075, F.crateIn); line(c, [[.73, .27], [.27, .73]], .075, F.crateIn); c.strokeStyle = F.crate; c.lineWidth = .075; c.beginPath(); c.roundRect(.2175, .2175, .565, .565, .05); c.stroke(); return true;
    }
    if (type === "battery") { battery(c, .5, .51 + (o.bare ? 0 : Math.sin(t * 2.2) * .02), .66, o.power, o.max || o.power); return true; }
    if (type === "key") { key(c, .47, .5 + (o.bare ? 0 : Math.sin(t * 2.2) * .02), .68, 0); return true; }
    if (type === "cell") { R(c, .1, .06, .8, .88, .14, S.dark); battery(c, .5, .51, .66, o.power, o.max, o.level, null); return true; }
    if (type === "start") { for (const a of [0, 1, 2, 3]) { c.save(); c.translate(.5, .5); c.rotate(a * Math.PI / 2); line(c, [[-.38, -.24], [-.38, -.38], [-.24, -.38]], .045, DARK ? "#4c5b75" : "#a9b6c6"); c.restore(); } return true; }
    return false;
  }

  // the robot: a face, its number, and what it holds at its side. The eyes glide to where it's going
  const looks = new Map();
  function robot(c, o) {
    let [ex, ey] = { up: [0, -1], left: [-1, 0], right: [1, 0] }[o.face] || [0, 0]; const now = performance.now();
    if (o.who != null) { const q = looks.get(o.who); if (q && now - q.t < 400) { const k = 1 - Math.exp(-(now - q.t) / 45); q.x += (ex - q.x) * k; q.y += (ey - q.y) * k; q.t = now; ex = q.x; ey = q.y; } else looks.set(o.who, { x: ex, y: ey, t: now }); }
    const sat = DARK ? 88 : 74, col = `hsl(${o.hue}, ${sat}%, ${DARK ? 70 : 62}%)`, low = `hsl(${o.hue}, ${sat - 28}%, ${DARK ? 50 : 44}%)`;
    if (o.crushed) { c.scale(1 / 1.24, 1 / .36); c.translate(.12, -.62); c.translate(-.1, .29); c.scale(1.2, .5); } // (undoes the squash the other look gets)
    if (o.icon) { c.translate(-.09, -.02); c.scale(1.12, 1.12); }
    R(c, .145, .46, .16, .17, .05, low); R(c, .695, .46, .16, .17, .05, low); R(c, .47, .16, .06, .14, .02, low);
    // the light on the antenna is on for the one you control. The same size either way
    if (o.live) O(c, .5, .15, .1, .1, F.lamp + "3d"); O(c, .5, .15, .055, .055, o.live ? F.lamp : low);
    R(c, .215, .255, .57, .555, .14, col); R(c, .275, .32, .45, .2, .08, F.screen);
    for (const s of [-1, 1]) { const x = .5 + s * .095 + ex * .06, y = .42 + ey * .035; if (o.crushed) { c.save(); c.translate(x, y); c.scale(.42, 1); for (const q of [-1, 1]) line(c, [[-.07, -.055 * q], [.07, .055 * q]], .035, "#fff"); c.restore(); } else O(c, x, y, .036, .036, "#fff"); }
    if (o.icon) return;
    if (o.crushed) line(c, [[.3, .67], [.4, .61], [.5, .71], [.6, .61], [.7, .67]], .045, low);
    if (o.show != null && !o.crushed) T(c, String(o.show), .5, .675, .25, F.ink);
    const front = ex < -.5 ? -1 : 1; if (o.batts > 0) battery(c, .5 + front * .36, .66, .36, o.batts, o.max); if (o.keys > 0) key(c, .5 + (o.batts > 0 ? -front : front) * .36, .66, .46, 0);
  }

  // the same robot for the lab as it is (?tiles=new): its light blooms a little, it wears the lit screen the wall clock has,
  // and it holds the lab's own battery and key
  const eyesAt = (o) => {
    let [ex, ey] = { up: [0, -1], left: [-1, 0], right: [1, 0] }[o.face] || [0, 0]; const now = performance.now(); if (o.who == null) return [ex, ey];
    const q = looks.get(o.who); if (!q || now - q.t > 400) { looks.set(o.who, { x: ex, y: ey, t: now }); return [ex, ey]; }
    const k = 1 - Math.exp(-(now - q.t) / 45); q.x += (ex - q.x) * k; q.y += (ey - q.y) * k; q.t = now; return [q.x, q.y];
  };
  function labRobot(c, o) {
    const [ex, ey] = eyesAt(o), col = (d) => `hsl(${o.hue}, 78%, ${65 + d}%)`, X = .5, Y = .145;
    if (o.crushed) { c.scale(1 / 1.24, 1 / .36); c.translate(.12, -.62); c.translate(-.1, .29); c.scale(1.2, .5); }
    if (o.icon) { c.translate(-.09, -.01); c.scale(1.12, 1.12); }
    if (!o.icon) { c.translate(.5, .5); c.scale(.93, .93); c.translate(-.5, -.5); } // so a pressed plate shows all round it
    if (o.live) { const k = .92 + Math.sin(performance.now() / 333) * .08, r = o.icon ? .2 : .25, rgb = DARK ? "255,186,84" : "255,170,30", g = c.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, `rgba(${rgb},${DARK ? .5 : .55})`); g.addColorStop(.45, `rgba(${rgb},.22)`); g.addColorStop(1, `rgba(${rgb},0)`); c.save(); c.globalAlpha *= k; c.fillStyle = g; c.fillRect(X - r, Y - r, r * 2, r * 2); c.restore(); }
    R(c, .15, .46, .14, .17, .05, col(-18)); R(c, .71, .46, .14, .17, .05, col(-18)); R(c, .475, Y, .05, .14, .02, "#5d6c81");
    O(c, X, Y, .05, .05, o.live ? (DARK ? "#ffd98f" : "#ffab1a") : col(10));
    R(c, .215, .235, .57, .575, .13, col(-16)); R(c, .215, .235, .57, .54, .13, col(2));
    R(c, .27, .29, .46, .185, .075, "#0e1624");
    for (const s of [-1, 1]) { const x = X + s * .1 + ex * .055, y = .3825 + ey * .03; if (o.crushed) { c.save(); c.translate(x, y); c.scale(.42, 1); for (const q of [-1, 1]) line(c, [[-.07, -.055 * q], [.07, .055 * q]], .035, "#fff"); c.restore(); } else R(c, x - .032, y - .045, .064, .09, .032, "#fff"); }
    if (o.icon) return;
    R(c, .27, .505, .46, .225, .05, "#0e1624"); if (o.show != null) digits(c, String(o.show), X, .6175, .165, o.crushed ? "#ff7a8c" : "#8df3ff", "#1b2f44");
    // what it holds, out at the side it's facing, in a little hand
    const side = ex < -.5 ? -1 : 1, hand = (sd, fn) => { const x = X + sd * .37; fn(x, sd); R(c, x - sd * .16 - .04, .64, .08, .1, .035, col(-18)); };
    if (o.batts > 0) hand(side, (x, sd) => labBattery(c, x + (sd > 0 ? .05 : -.09), .69, .4, o.batts, o.max));
    if (o.keys > 0) hand(o.batts > 0 ? -side : side, (x, sd) => labKey(c, x + sd * .02, .64, .52, .12 * sd));
  }

  // what's in the socket or lock someone stands on: a tag on the bottom of its outline
  const tags = new Map();
  function badge(c, id, S, n) {
    const now = performance.now(), q = tags.get(id), a = q && now - q.t < 120 ? q.a : now; tags.set(id, { a, t: now }); const k = mix(Math.min(1, (now - a) / 150));
    c.translate(.5, .93); c.scale(k, k); const w = n == null ? .5 : .46;
    R(c, -w / 2 - .03, -.145, w + .06, .29, .1, F.knock); R(c, -w / 2, -.115, w, .23, .08, n == null ? S.dark : F.green);
    if (n == null) return key(c, 0, .02, .36, -Math.PI / 2, F.gold, null);
    bolt(c, -.12, 0, .17, F.ink); if (n >= 900) infinity(c, .065, 0, .11, .1, F.ink, .034); else T(c, String(n), .06, .005, .21, F.ink);
  }

  // the room: one flat shape for the walls, and a tile for every square you can stand on
  function room(c, L, b) {
    c.fillStyle = LAB.page; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    const all = []; for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) all.push([x, y]);
    const isOpen = (x, y) => !wallAt(L, x, y), open = all.filter(([x, y]) => isOpen(x, y));
    const ray = (x, y, dx, dy) => { for (x += dx, y += dy; x >= 0 && y >= 0 && x < L.w && y < L.h; x += dx, y += dy) if (isOpen(x, y)) return true; return false; };
    const solid = all.filter(([x, y]) => !isOpen(x, y) && ((isOpen(x - 1, y) && isOpen(x + 1, y)) || (isOpen(x, y - 1) && isOpen(x, y + 1)) || [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([p, q]) => ray(x, y, p, q))));
    const walls = new Path2D(); for (const [x, y] of open) walls.roundRect(x - WALL, y - WALL, 1 + WALL * 2, 1 + WALL * 2, .16); for (const [x, y] of solid) walls.rect(x - .01, y - .01, 1.02, 1.02);
    for (const g of gaps(isOpen, L)) walls.rect(...g);
    c.fillStyle = F.wall; c.fill(walls);
    // bricks, drawn as plain lines, so a wide wall can't be taken for floor
    c.save(); c.clip(walls); c.strokeStyle = F.mortar; c.lineWidth = .03; c.beginPath();
    for (let j = -4; j <= L.h * 4 + 4; j++) { const y = j / 4 + .125; c.moveTo(-1, y); c.lineTo(L.w + 1, y); for (let i = -2; i <= L.w * 2 + 2; i++) { const x = i / 2 + (j & 1 ? .25 : 0); c.moveTo(x, y); c.lineTo(x, y + .25); } } c.stroke(); c.restore();
    c.fillStyle = F.gap; for (const [x, y] of open) c.fillRect(x - .002, y - .002, 1.004, 1.004);
    for (const [x, y] of open) floor(c, x, y);
  }
  // where two stretches of wall nearly meet, the slit between them is filled in
  function gaps(isOpen, L) {
    const n = 12, W = (L.w + 2) * n, H = (L.h + 2) * n, m = new Uint8Array(W * H), out = [], pad = Math.round(WALL * n), max = n * .6, over = .17;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (isOpen(x, y)) for (let j = (y + 1) * n - pad; j < (y + 2) * n + pad; j++) for (let i = (x + 1) * n - pad; i < (x + 2) * n + pad; i++) m[j * W + i] = 1;
    for (const [A, B, at, box] of [[H, W, (a, b) => a * W + b, (a, b, e) => [b / n - 1 - over, a / n - 1 - .005, (e - b) / n + over * 2, 1 / n + .01]], [W, H, (a, b) => b * W + a, (a, b, e) => [a / n - 1 - .005, b / n - 1 - over, 1 / n + .01, (e - b) / n + over * 2]]])
      for (let a = 0; a < A; a++) { let last = -1; for (let b = 0; b < B; b++) if (m[at(a, b)]) { if (last >= 0 && b - last > 1 && b - last - 1 <= max) out.push(box(a, last + 1, b)); last = b; } }
    return out;
  }
  const floor = (c, x, y) => R(c, x + .02, y + .02, .96, .96, .07, F.floor);
  const extent = (x0, x1, y0, y1) => ({ x0: x0 - WALL - .04, x1: x1 + 1 + WALL + .04, y0: y0 - WALL - .3, y1: y1 + 1 + WALL + .04 });
  // the clock: a tab of the wall with the turn on it
  function clock(c, q, str, back) {
    const w = q.w, y = q.top + .56; R(c, q.x - w / 2 - .09, y - .4, w + .18, .7, .16, F.wall); R(c, q.x - w / 2, y - .31, w, .58, .11, back ? F.hole : F.screen);
    T(c, (w < 1.2 ? "" : "t=") + str, q.x, y - .015, w < 1.2 ? .38 : .44, back && !DARK ? "#4a22b0" : F.text);
  }
  const cable = { edge: F.knock, off: (S) => (DARK ? S.mid : S.main), on: (S) => S.on };
  return { F, tile, robot, labRobot, badge, room, floor, extent, clock, portal, portalRim, cable };
}
