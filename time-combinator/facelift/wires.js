// Cables between what's pressed or powered and the doors it runs, like the cords in Marble Computer.
// A cable lies dark until its own plate, lock or battery is on; then it fills with light from that end.
// Where two cables join, the one going on from there waits for both, so you can see what's missing.
import { STAND, FLAT, flatCable } from "./skins.js";
const LOW = STAND.track - .5; // cables on the floor run along the line the wheels do
const SOURCE = ["plate", "lock", "socket", "cell"], CORNER = .3, FADE_MS = 170;
const EDGE = new URLSearchParams(location.search).has("dark") ? "#070b12" : "#17202e";
const REACH = { cell: .43, plate: .43, socket: .44, lock: .44, door: .47, belt: .47, portal: .47, goal: .47 };

const plans = new WeakMap(), live = new WeakMap();
// the tree of cables (pairs of neighboring tiles, by color) cut into runs, each knowing which way it
// flows and which sources it waits for
function plan(L, segs) {
  if (plans.has(L)) return plans.get(L);
  const runs = [], isPiece = (i) => !["wall", "floor"].includes(L.tiles[i]), colOf = (i) => Math.max(0, L.color[i] ?? 0);
  const touched = [0, 1, 2].map((c) => new Set(segs.filter((s) => s[0] === c).flatMap(([, a, b]) => [a, b])));
  for (const col of [0, 1, 2]) {
    const next = new Map(), add = (a, b) => next.set(a, [...(next.get(a) || []), b]);
    for (const [c, a, b] of segs) if (c === col) { add(a, b); add(b, a); }
    if (!next.size) continue;
    const isSource = (i) => SOURCE.includes(L.tiles[i]) && colOf(i) === col, isSink = (i) => (L.tiles[i] === "door" || L.tiles[i] === "belt") && L.color[i] === col || (L.tiles[i] === "door" && colOf(i) === col);
    const all = [...next.keys()].filter(isSource), end = (i) => isPiece(i) || next.get(i).length !== 2;
    // everything on b's side of the step a → b
    const side = (a, b) => { const seen = new Set([a, b]), q = [b], out = [b]; while (q.length) for (const n of next.get(q.pop())) if (!seen.has(n)) { seen.add(n); q.push(n); out.push(n); } return out; };
    const done = new Set();
    for (const a of next.keys()) if (end(a)) for (const b0 of next.get(a)) {
      const path = [a, b0]; while (!end(path.at(-1))) path.push(next.get(path.at(-1)).find((n) => n !== path.at(-2)));
      const id = [path[0], path[1], path.at(-1), path.at(-2)].sort((x, y) => x - y).join(); if (done.has(id)) continue; done.add(id);
      let up = side(path[1], path[0]), down = side(path[0], path[1]);
      if (!down.some(isSink) || (up.some(isSink) && !up.some(isSource))) { path.reverse(); [up, down] = [down, up]; }
      const waits = up.filter(isSource), whole = waits.length === all.length || up.some(isSink);
      runs.push({ col, path, from: path[0], to: path.at(-1), waits, whole });
    }
    // a color only leaves the middle of the tile where another color's cable shares the way
    const crowded = [...touched[col]].some((i) => touched.some((o, c) => c !== col && o.has(i))), lane = crowded ? (col - 1) * .17 : 0;
    const at = spots(L, segs.filter((s) => s[0] === col), lane); for (const r of runs) if (r.col === col) shape(L, r, at, isPiece);
  }
  // upstream first, so light can carry on from one run into the next within a frame
  const depth = (r, n = 0) => (n > 40 ? n : Math.max(0, ...runs.filter((q) => q.col === r.col && q.to === r.from).map((q) => 1 + depth(q, n + 1))));
  runs.forEach((r) => { r.depth = depth(r); }); runs.sort((a, b) => a.depth - b.depth);
  plans.set(L, runs); return runs;
}
// Where each cable crosses each tile: the middle, except that a stretch along an outer wall keeps to the
// top of the wall. A whole straight stretch moves over together, so cables never wiggle.
function spots(L, segs, lane) {
  const open = (x, y) => x >= 0 && y >= 0 && x < L.w && y < L.h && !["wall", "cell"].includes(L.tiles[y * L.w + x]);
  const up = new Map(), root = (k) => { while (up.has(k)) k = up.get(k); return k; }, join = (a, b) => { a = root(a); b = root(b); if (a !== b) up.set(a, b); };
  const flat = new Set(); // tiles a cable crosses sideways
  for (const [, a, b] of segs) { const ax = Math.abs(a - b) === 1 ? "y" : "x"; join(ax + a, ax + b); if (ax === "y") flat.add(a).add(b); }
  const wish = new Map(), ask = (k, v) => { k = root(k); wish.set(k, [...(wish.get(k) ?? []), v]); };
  for (const i of new Set(segs.flatMap(([, a, b]) => [a, b]))) {
    const x = i % L.w, y = Math.floor(i / L.w), any = (...at) => at.some(([a, b]) => open(x + a, y + b));
    if (L.tiles[i] === "plate") { ask("x" + i, 0); ask("y" + i, LOW); }
    if (L.tiles[i] !== "wall") continue;
    const r = any([1, -1], [1, 0], [1, 1]), l = any([-1, -1], [-1, 0], [-1, 1]), u = any([-1, -1], [0, -1], [1, -1]), d = any([-1, 1], [0, 1], [1, 1]);
    if (FLAT) { if (r !== l) ask("x" + i, r ? .29 : -.29); if (u !== d) ask("y" + i, d ? .29 : -.29); continue; } // the middle of the wall's band
    if (r && !l) ask("x" + i, .32); if (l && !r) ask("x" + i, -.32); if (u && !d) ask("y" + i, -.33);
  }
  const off = (k) => { const none = k[0] === "y" && flat.has(+k.slice(1)) ? LOW : 0, w = wish.get(root(k)) ?? [none]; return w.every((v) => v === w[0]) ? w[0] : none; };
  return (i) => [i % L.w + .5 + off("x" + i) + lane, Math.floor(i / L.w) + .5 + off("y" + i) + lane];
}
// the run as a fine polyline in tile units, corners rounded, stopping at the edge of what it plugs into
function shape(L, r, at, isPiece) {
  const P = r.path.map(at), n = P.length;
  const pull = (i, a, b) => { if (!isPiece(i)) return; const d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = (REACH[L.tiles[i]] ?? .42) / d; a[0] += (b[0] - a[0]) * k; a[1] += (b[1] - a[1]) * k; };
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
// isOn(i): is this plate, lock, socket or wall battery on; open(col): are that color's doors open
export function cables(ctx, L, s, segs, sets, isOn, open, fillMs = 60) {
  const runs = plan(L, segs); if (!runs.length) return;
  const now = performance.now(); let st = live.get(L);
  const want = runs.map((r) => (r.whole ? open(r.col) : r.waits.length > 0 && r.waits.every(isOn)));
  if (!st || now - st.at > 400) live.set(L, st = { at: now, v: want.map((w) => (w ? 1 : 0)), a: want.map((w) => (w ? 1 : 0)) });
  const dt = now - st.at; st.at = now;
  for (const col of [0, 1, 2]) {
    const total = runs.reduce((n, r) => n + (r.col === col ? r.long : 0), 0); if (!total) continue;
    const speed = total / fillMs, left = new Map(); // light still to spend at each joint this frame
    runs.forEach((r, i) => {
      if (r.col !== col) return;
      if (!want[i]) { st.a[i] = Math.max(0, st.a[i] - dt / FADE_MS); if (!st.a[i]) st.v[i] = 0; return; }
      st.a[i] = 1; const fed = runs.map((q, j) => j).filter((j) => runs[j].col === col && runs[j].to === r.from && want[j]);
      if (fed.some((j) => st.v[j] < 1)) return;
      const go = fed.length ? Math.min(...fed.map((j) => left.get(j) ?? dt)) : dt, need = (1 - st.v[i]) * r.long / speed;
      st.v[i] = Math.min(1, st.v[i] + go * speed / r.long); left.set(i, Math.max(0, go - need));
    });
  }
  const c = ctx; c.save(); c.scale(s, s); c.lineJoin = "round"; c.setLineDash([]); c.globalAlpha = 1;
  const joints = new Map();
  if (FLAT) {
    // one plain line: dark, then bright from the end that's on, with dots running along it to the door
    for (const pass of [0, 1, 2]) runs.forEach((r, i) => {
      const S = sets[r.col], v = st.v[i], a = st.a[i]; c.lineCap = "butt";
      if (pass === 0) { trace(c, r, 0, r.long); c.strokeStyle = flatCable.edge; c.lineWidth = .19; c.stroke(); }
      if (pass === 1) {
        trace(c, r, 0, r.long); c.strokeStyle = flatCable.off(S); c.lineWidth = .1; c.stroke();
        if (v > 0 && a > 0) { trace(c, r, 0, r.long * v); c.strokeStyle = flatCable.on(S); c.globalAlpha = a; c.lineWidth = .1; c.stroke(); if (v === 1) { c.lineCap = "round"; c.strokeStyle = S.dark; c.lineWidth = .055; c.setLineDash([.001, .4]); c.lineDashOffset = -((now / 700) % 1) * .4; c.stroke(); c.setLineDash([]); } c.globalAlpha = 1; }
      }
      if (pass === 2) for (const e of [0, 1]) { const t = e ? r.to : r.from; if (["wall", "floor"].includes(L.tiles[t])) joints.set(r.col + "," + t, [r.pts[e ? r.pts.length - 1 : 0], S, (joints.get(r.col + "," + t)?.[2] ?? false) || (!e && v > 0 && a > .5)]); }
    });
    for (const [q, S, on] of joints.values()) { c.fillStyle = flatCable.edge; c.beginPath(); c.arc(q[0], q[1], .16, 0, 7); c.fill(); c.fillStyle = on ? flatCable.on(S) : flatCable.off(S); c.beginPath(); c.arc(q[0], q[1], .115, 0, 7); c.fill(); }
    c.restore(); return;
  }
  for (const pass of [0, 1, 2]) runs.forEach((r, i) => {
    const S = sets[r.col], v = st.v[i], a = st.a[i]; c.lineCap = "round";
    if (pass === 0) { trace(c, r, 0, r.long); c.strokeStyle = EDGE; c.lineWidth = .17; c.stroke(); }
    if (pass === 1) {
      trace(c, r, 0, r.long); c.strokeStyle = S.cable ?? S.dark; c.lineWidth = .1; c.stroke();
      if (v > 0 && a > 0) {
        trace(c, r, 0, r.long * v); c.strokeStyle = S.on; c.globalAlpha = .28 * a; c.lineWidth = .34; c.stroke(); c.globalAlpha = .3 * a; c.lineWidth = .25; c.stroke();
        c.globalAlpha = a; c.lineWidth = .115; c.stroke(); c.strokeStyle = "#fff"; c.globalAlpha = .85 * a; c.lineWidth = .035; c.stroke();
        // beads of light keep running toward the door while it's on
        if (v === 1) { c.strokeStyle = "#fff"; c.lineWidth = .08; c.setLineDash([.001, .55]); c.lineDashOffset = -((now / 700) % 1) * .55; c.stroke(); c.setLineDash([]); }
        c.globalAlpha = 1;
      }
    }
    if (pass === 2) {
      for (const p of r.plugs) { const q = r.pts[p]; c.fillStyle = EDGE; c.beginPath(); c.roundRect(q[0] - .1, q[1] - .1, .2, .2, .05); c.fill(); c.fillStyle = (p ? v === 1 : v > 0) && a > .5 ? S.on : S.mid; c.beginPath(); c.roundRect(q[0] - .055, q[1] - .055, .11, .11, .025); c.fill(); }
      for (const e of [0, 1]) { const t = e ? r.to : r.from; if (["wall", "floor"].includes(L.tiles[t])) joints.set(r.col + "," + t, [r.pts[e ? r.pts.length - 1 : 0], S, (joints.get(r.col + "," + t)?.[2] ?? false) || (!e && v > 0 && a > .5)]); }
    }
  });
  // where cables join: lit once everything it waits for is on
  for (const [q, S, on] of joints.values()) { c.fillStyle = EDGE; c.beginPath(); c.arc(q[0], q[1], .15, 0, 7); c.fill(); c.fillStyle = on ? "#fff" : S.mid; c.beginPath(); c.arc(q[0], q[1], .085, 0, 7); c.fill(); }
  c.restore();
}
