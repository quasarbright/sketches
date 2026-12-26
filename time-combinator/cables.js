import { K, STAND } from "./look.js?v=1798317465";
import { placed } from "./nets.js?v=1798317465";
// Cables between what's pressed or powered and the doors it runs, like the cords in Marble Computer.
// A cable lies dark until its own plate, lock or battery is on; then it fills with light from that end.
// Where two cables join, either one lights the way on from there. Things that all have to be on get a cable and a plug
// each, side by side where they share the way, so you can see which is missing (nets.js works out which is which).
const CORNER = .3, FADE_MS = 170;
const REACH = { cell: .43, plate: .43, socket: .44, lock: .44, door: .47, belt: .47, portal: .47, goal: .47 };

const plans = new WeakMap(), live = new WeakMap();
// the tree of cables (pairs of neighboring tiles, by color) cut into runs, each knowing which way it
// flows and which sources it waits for
function plan(L, segs) {
  if (plans.has(L)) return plans.get(L);
  const runs = [], isPiece = (i) => !["wall", "floor"].includes(L.tiles[i]), colOf = (i) => Math.max(0, L.color[i] ?? 0);
  const touched = [0, 1, 2, 3].map((c) => new Set(segs.filter((s) => s[0] === c).flatMap(([, a, b]) => [a, b])));
  for (const [net, { col, sources, off }] of segs.nets.entries()) {
    const next = new Map(), add = (a, b) => next.set(a, [...(next.get(a) || []), b]);
    for (const [, a, b, n] of segs) if (n === net) { add(a, b); add(b, a); }
    if (!next.size) continue;
    const isSource = (i) => sources.includes(i), isSink = (i) => ["door", "belt", "portal"].includes(L.tiles[i]) && L.color[i] === col || (L.tiles[i] === "door" && colOf(i) === col);
    const end = (i) => isPiece(i) || next.get(i).length !== 2;
    // everything on b's side of the step a → b
    const side = (a, b) => { const seen = new Set([a, b]), q = [b], out = [b]; while (q.length) for (const n of next.get(q.pop())) if (!seen.has(n)) { seen.add(n); q.push(n); out.push(n); } return out; };
    const done = new Set();
    for (const a of next.keys()) if (end(a)) for (const b0 of next.get(a)) {
      const path = [a, b0]; while (!end(path.at(-1))) path.push(next.get(path.at(-1)).find((n) => n !== path.at(-2)));
      const id = [path[0], path[1], path.at(-1), path.at(-2)].sort((x, y) => x - y).join(); if (done.has(id)) continue; done.add(id);
      let up = side(path[1], path[0]), down = side(path[0], path[1]);
      if (!down.some(isSink) || (up.some(isSink) && !up.some(isSource))) { path.reverse(); [up, down] = [down, up]; }
      const waits = up.filter(isSource);
      runs.push({ col, net, path, from: path[0], to: path.at(-1), waits });
    }
    // a color only leaves the middle of the tile where another color's cable shares the way
    const crowded = [...touched[col]].some((i) => touched.some((o, c) => c !== col && o.has(i))), lane = crowded ? (col - 1) * .17 : 0;
    const plain = spots(L, segs.filter((s) => s[0] === col), lane, sources.length > 1 && !off?.size), at = off?.size ? placed(plain, off) : plain; for (const r of runs) if (r.net === net) shape(L, r, at, isPiece, lane);
  }
  // upstream first, so light can carry on from one run into the next within a frame
  const depth = (r, n = 0) => (n > 40 ? n : Math.max(0, ...runs.filter((q) => q.net === r.net && q.to === r.from).map((q) => 1 + depth(q, n + 1))));
  runs.forEach((r) => { r.depth = depth(r); }); runs.sort((a, b) => a.depth - b.depth);
  plans.set(L, runs); return runs;
}
// Where each cable crosses each tile: the middle, except that a stretch along an outer wall keeps to the
// top of the wall. A whole straight stretch moves over together, so cables never wiggle.
export function spots(L, segs, lane, joined = false) {
  const open = (x, y) => x >= 0 && y >= 0 && x < L.w && y < L.h && !["wall", "cell"].includes(L.tiles[y * L.w + x]);
  const up = new Map(), root = (k) => { while (up.has(k)) k = up.get(k); return k; }, join = (a, b) => { a = root(a); b = root(b); if (a !== b) up.set(a, b); };
  const flat = new Set(), LOW = STAND.track - .5; // tiles a cable crosses sideways: it runs on the line the wheels do
  for (const [, a, b] of segs) { const ax = Math.abs(a - b) === 1 ? "y" : "x"; join(ax + a, ax + b); if (ax === "y") flat.add(a).add(b); }
  const wish = new Map(), ask = (k, v) => { k = root(k); wish.set(k, [...(wish.get(k) ?? []), v]); };
  for (const i of new Set(segs.flatMap(([, a, b]) => [a, b]))) {
    const x = i % L.w, y = Math.floor(i / L.w), any = (...at) => at.some(([a, b]) => open(x + a, y + b));
    if (L.tiles[i] === "plate") { ask("x" + i, 0); ask("y" + i, LOW); }
    if (L.tiles[i] !== "wall") continue;
    const r = any([1, -1], [1, 0], [1, 1]), l = any([-1, -1], [-1, 0], [-1, 1]), u = any([-1, -1], [0, -1], [1, -1]), d = any([-1, 1], [0, 1], [1, 1]);
    if (r && !l) ask("x" + i, .32); if (l && !r) ask("x" + i, -.32); if (u && !d) ask("y" + i, -.33);
  }
  const off = (k) => { const none = k[0] === "y" && flat.has(+k.slice(1)) ? LOW : 0, w = wish.get(root(k)) ?? [none]; 
    // cables that join on their way off a plate, and run on along the wall below a room, would hang off its far side: they keep to the wall, and meet the plate a bit higher
    if (joined && k[0] === "y" && w.includes(-.33) && w.every((v) => v === -.33 || v === LOW)) return w.includes(LOW) ? -.25 : -.33;
    return w.every((v) => v === w[0]) ? w[0] : none; };
  return (i) => [i % L.w + .5 + off("x" + i) + lane, Math.floor(i / L.w) + .5 + off("y" + i) + lane];
}
// the run as a fine polyline in tile units, corners rounded, stopping at the edge of what it plugs into
// a cable moved off the middle, to cross another color's, still has to reach what it plugs into (lane)
function shape(L, r, at, isPiece, lane) {
  const P = r.path.map(at), n = P.length;
  // the row or column it lies in may have moved over to hug a wall, so how far it reaches counts from the piece's middle
  const pull = (i, a, b) => {
    if (!isPiece(i)) return; const ax = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? 0 : 1, mid = [i % L.w + .5, Math.floor(i / L.w) + .5][ax];
    a[0] -= lane; a[1] -= lane; if (Math.abs(a[ax] - mid) > .1) a[ax] = mid; 
    const far = L.tiles[i] === "plate" ? a[1 - ax] - [i % L.w + .5, Math.floor(i / L.w) + .5 + STAND.track - .5][1 - ax] : 0, reach = REACH[L.tiles[i]] ?? .42; // a plate is round
    a[ax] += Math.sign(b[ax] - a[ax]) * Math.sqrt(Math.max(.04, reach * reach - far * far));
  };
  const first = [...P[0]], last = [...P[n - 1]]; pull(r.path[0], first, P[1]); pull(r.path.at(-1), last, P[n - 2]);
  const Q = [first, ...P.slice(1, -1), last], pts = [first];
  for (let i = 1; i < n - 1; i++) {
    const [a, b, c] = [Q[i - 1], Q[i], Q[i + 1]], toward = (t) => { const d = Math.hypot(t[0] - b[0], t[1] - b[1]) || 1, k = Math.min(CORNER, t === first || t === last ? d : d / 2) / d; return [b[0] + (t[0] - b[0]) * k, b[1] + (t[1] - b[1]) * k]; };
    const u = toward(a), v = toward(c);
    for (let k = 0; k <= 8; k++) { const t = k / 8, m = 1 - t; pts.push([m * m * u[0] + 2 * m * t * b[0] + t * t * v[0], m * m * u[1] + 2 * m * t * b[1] + t * t * v[1]]); }
  }
  pts.push(last); r.pts = pts; r.at = [0];
  for (let i = 1; i < pts.length; i++) r.at.push(r.at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  r.long = r.at.at(-1); r.plugs = [isPiece(r.path[0]) && 0, isPiece(r.path.at(-1)) && pts.length - 1].filter((x) => x !== false);
}
// the part of a run between two lengths along it
function trace(c, r, a, b) {
  c.beginPath(); let on = false;
  const at = (d) => { let i = 1; while (i < r.at.length - 1 && r.at[i] < d) i++; const k = (d - r.at[i - 1]) / (r.at[i] - r.at[i - 1] || 1); return [r.pts[i - 1][0] + (r.pts[i][0] - r.pts[i - 1][0]) * k, r.pts[i - 1][1] + (r.pts[i][1] - r.pts[i - 1][1]) * k]; };
  c.moveTo(...at(a)); for (let i = 0; i < r.at.length; i++) if (r.at[i] > a && r.at[i] < b) c.lineTo(...r.pts[i]); c.lineTo(...at(b)); return on;
}
// where a cable goes into something. cables() gives back where they are, so one on top of a door can be drawn again over
// the door's box, which covers whoever is under it
export function plug(c, q, S, on) {
  c.fillStyle = K.cable.case; c.beginPath(); c.roundRect(q[0] - .1, q[1] - .1, .2, .2, .05); c.fill();
  c.fillStyle = on ? S.on : S.mid; c.beginPath(); c.roundRect(q[0] - .055, q[1] - .055, .11, .11, .025); c.fill();
}
// the two ends of a snapped cable: bare strands sticking out every way, and the stump left on the portal, burnt black
function frayed(c, r, d, ms, S) {
  const at = (q) => { let i = 1; while (i < r.at.length - 1 && r.at[i] < q) i++; const k = (q - r.at[i - 1]) / (r.at[i] - r.at[i - 1] || 1), [a, b] = [r.pts[i - 1], r.pts[i]]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  ms -= 340; const kick = ms < 420 ? Math.sin(ms / 28) * .35 * (1 - ms / 420) : 0, [x, y, a] = at(d), [u, w, b] = at(r.long - .1);
  c.lineCap = "round"; c.strokeStyle = K.cable.case; c.lineWidth = .15; c.beginPath(); c.moveTo(u, w); c.lineTo(u - Math.cos(b) * .02, w - Math.sin(b) * .02); c.stroke();
  for (const [X, Y, A, n, len] of [[x, y, a + kick, 4, .23], [u, w, b + Math.PI, 3, .13]]) for (let i = 0; i < n; i++) {
    const g = A + (i - (n - 1) / 2) * .55, h = g + (i % 2 ? .5 : -.5), p = [X + Math.cos(g) * len * .55, Y + Math.sin(g) * len * .55], q = [p[0] + Math.cos(h) * len * .5, p[1] + Math.sin(h) * len * .5];
    for (const [col, lw] of [[K.cable.case, .075], [n === 4 ? "#f0a95c" : "#7a6555", .036]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(X, Y); c.lineTo(...p); c.lineTo(...q); c.stroke(); }
  }
}
// isOn(i): is this plate, lock, socket or wall battery on; open(col): are that color's doors open
export function cables(ctx, L, s, segs, sets, isOn, open, fillMs = 60, snap = () => 0) {
  const runs = plan(L, segs); if (!runs.length) return [];
  const now = performance.now(); let st = live.get(L);
  const want = runs.map((r) => (!r.waits.length ? open(r.col) : r.waits.some(isOn)));
  if (!st || now - st.at > 400) live.set(L, st = { at: now, v: want.map((w) => (w ? 1 : 0)), a: want.map((w) => (w ? 1 : 0)) });
  const dt = now - st.at; st.at = now;
  for (const net of segs.nets.keys()) {
    const total = runs.reduce((n, r) => n + (r.net === net ? r.long : 0), 0); if (!total) continue;
    const speed = total / fillMs, left = new Map(); // light still to spend at each joint this frame
    runs.forEach((r, i) => {
      if (r.net !== net) return;
      if (!want[i]) { st.a[i] = Math.max(0, st.a[i] - dt / FADE_MS); if (!st.a[i]) st.v[i] = 0; return; }
      st.a[i] = 1; const fed = runs.map((q, j) => j).filter((j) => runs[j].net === net && runs[j].to === r.from && want[j]);
      if (fed.some((j) => st.v[j] < 1)) return;
      const go = fed.length ? Math.min(...fed.map((j) => left.get(j) ?? dt)) : dt, need = (1 - st.v[i]) * r.long / speed;
      st.v[i] = Math.min(1, st.v[i] + go * speed / r.long); left.set(i, Math.max(0, go - need));
    });
  }
  // a cable that has snapped stops short of the burnt-out portal it ran to: it still lights up as far as the break
  const cut = (r) => (snap(r.to) > 340 ? Math.max(r.long * .35, r.long - .5) : r.long);
  const c = ctx; c.save(); c.scale(s, s); c.lineJoin = "round"; c.setLineDash([]); c.globalAlpha = 1;
  const joints = new Map(), plugs = [];
  for (const pass of [0, 1, 2]) runs.forEach((r, i) => {
    const S = sets[r.col], v = st.v[i], a = st.a[i]; c.lineCap = "round";
    if (pass === 0) { trace(c, r, 0, cut(r)); c.strokeStyle = K.cable.case; c.lineWidth = .17; c.stroke(); }
    if (pass === 1) {
      trace(c, r, 0, cut(r)); c.strokeStyle = S.cable; c.lineWidth = .1; c.stroke();
      if (v > 0 && a > 0) {
        trace(c, r, 0, Math.min(cut(r), r.long * v)); c.strokeStyle = S.on; c.globalAlpha = .28 * a; c.lineWidth = .34; c.stroke(); c.globalAlpha = .3 * a; c.lineWidth = .25; c.stroke();
        c.globalAlpha = a; c.lineWidth = .115; c.stroke(); c.strokeStyle = S.core; c.globalAlpha = .85 * a; c.lineWidth = .035; c.stroke();
        // beads of light keep running toward the door while it's on
        if (v === 1) { c.strokeStyle = S.core; c.lineWidth = .08; c.setLineDash([.001, .55]); c.lineDashOffset = -((now / 700) % 1) * .55; c.stroke(); c.setLineDash([]); }
        c.globalAlpha = 1;
      }
    }
    if (pass === 2) {
      if (cut(r) < r.long) frayed(c, r, cut(r), snap(r.to), S);
      for (const p of r.plugs) { const q = r.pts[p], on = (p ? v === 1 && cut(r) === r.long : v > 0) && a > .5; plug(c, q, S, on); plugs.push({ q, S, on, tile: p ? r.to : r.from }); }
      for (const e of [0, 1]) { const t = e ? r.to : r.from; if (["wall", "floor"].includes(L.tiles[t])) joints.set(r.net + "," + t, [r.pts[e ? r.pts.length - 1 : 0], S, (joints.get(r.net + "," + t)?.[2] ?? false) || (!e && v > 0 && a > .5)]); }
    }
  });
  // where cables join: lit once everything it waits for is on
  for (const [q, S, on] of joints.values()) { c.fillStyle = K.cable.case; c.beginPath(); c.arc(q[0], q[1], .15, 0, 7); c.fill(); c.fillStyle = on ? S.on : S.mid; c.beginPath(); c.arc(q[0], q[1], .085, 0, 7); c.fill(); }
  c.restore();
  return plugs;
}
