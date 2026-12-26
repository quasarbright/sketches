// Which cables a color needs, and where each runs. The look says how the pieces work together (Mike): cables that JOIN
// into one mean any of them is enough, and a plug each on the thing they run means it takes all of them.
// Nothing here draws. Pieces of one kind work together (every plate, or every socket) and the kinds are alternatives.
import { spots } from "./cables.js?v=1798316328";
const KINDS = [["plate"], ["socket", "cell"], ["lock"]], MOST = 6, GAP = .3;
export const groupsOf = (L, sources) => KINDS.map((k) => sources.filter((i) => k.includes(L.tiles[i]))).filter((g) => g.length);
// one net per plug, each a list of pieces any of which lights it: (a and b) or c is (a or c) and (b or c)
export function netsOf(L, sources) {
  const all = groupsOf(L, sources).reduce((out, g) => out.flatMap((n) => g.map((i) => [...n, i])), [[]]);
  return all.length > MOST ? [sources] : all;
}
const orders = (a) => (a.length < 2 ? [a] : a.length > 4 ? [a, [...a].reverse()] : a.flatMap((x, i) => orders([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])));

// cheapest way from any of `from` (tile → what starting there costs) to one of `goals`
function reach(L, from, goals, step) {
  const dist = new Map(from), prev = new Map(), q = [...from].map(([i, d]) => [d, i]), done = new Set();
  while (q.length) {
    q.sort((a, b) => a[0] - b[0]); const [d, i] = q.shift(); if (done.has(i)) continue; done.add(i);
    if (goals.has(i)) { const path = [i]; while (prev.has(path[0])) path.unshift(prev.get(path[0])); return { path, d }; }
    const x = i % L.w, y = Math.floor(i / L.w);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy, j = Y * L.w + X; if (X < 0 || Y < 0 || X >= L.w || Y >= L.h) continue;
      const nd = d + step(i, j); if (nd < (dist.get(j) ?? Infinity)) { dist.set(j, nd); prev.set(j, i); q.push([nd, j]); }
    }
  }
  return null;
}
const beside = (L, i, j) => Math.abs(i % L.w - j % L.w) + Math.abs(Math.floor(i / L.w) - Math.floor(j / L.w)) === 1;

// one net: the things it runs, then each source, all meeting on the way and never at the thing itself, or it'd be two plugs.
// Every edge points the way the light goes
function grow(L, net, sinks, step, share) {
  const edges = [], tree = new Set(), ends = new Set([...net, ...sinks]); let cost = 0;
  const go = (i, j) => (net.includes(i) && sinks.includes(j) && net.length > 1 ? Infinity : step(i, j) + (ends.has(j) ? 0 : share(j)));
  for (const [n, s] of net.entries()) {
    const goals = n ? new Set([...tree].filter((i) => !ends.has(i))) : new Set([sinks[0]]);
    const r = reach(L, new Map([[s, 0]]), goals, (i, j) => go(i, j) + (n && sinks.includes(j) ? Infinity : 0) + (n && goals.has(j) && sinks.some((k) => beside(L, j, k)) ? .6 : 0)); if (!r) return null;
    r.path.forEach((t, k) => { tree.add(t); if (k) edges.push([r.path[k - 1], t]); }); cost += r.d;
    if (!n) for (const k of sinks.slice(1)) { // the rest of what it runs goes on from there
      if (tree.has(k)) continue; const q = reach(L, new Map([...tree].filter((i) => i !== s).map((i) => [i, 0])), new Set([k]), go); if (!q) return null;
      q.path.forEach((t, m) => { tree.add(t); if (m) edges.push([q.path[m - 1], t]); }); cost += q.d;
    }
  }
  return { edges, tree, cost };
}

// Every net of a color. step(i, j): what going from tile i to its neighbor j costs, without the nets of the same color
export function route(L, nets, sinks, step) {
  let best = null; const pieces = new Set([...nets.flat(), ...sinks]);
  for (const share of nets.length > 1 ? [.4, 2, 8, 60] : [0]) for (const order of orders(nets)) for (const inside of nets.length > 1 ? [order] : orders(nets[0]).map((n) => [n])) {
    const used = new Map(), grown = [];
    for (const net of inside) { const g = grow(L, net, sinks, step, (i) => (used.get(i) ?? 0) * share); if (!g) break; grown.push(g); for (const i of g.tree) if (!pieces.has(i)) used.set(i, (used.get(i) ?? 0) + 1); }
    if (grown.length < nets.length) continue;
    const real = grown.reduce((n, g) => n + g.edges.length, 0), at = nets.length > 1 ? spots(L, grown.flatMap((g) => g.edges.map((e) => [0, ...e])), 0) : null;
    for (const lanes of nets.length > 1 ? orders(grown.map((_, i) => i)) : [[0]]) for (const plain of nets.length > 1 && sinks.length > 1 ? [false, true] : [false]) {
      const offs = grown.map((g, n) => (at ? shift(L, g, lanes[n] - (grown.length - 1) / 2, (i) => (used.get(i) ?? 0) > 1, at, plain) : new Map()));
      const score = real + grown.reduce((n, g) => n + g.cost, 0) * .5 + (at ? crossings(grown, offs, at) * 40 : 0);
      if (!best || score < best.score - 1e-6) best = { score, nets: grown.map((g, n) => ({ sources: inside[n], edges: g.edges, off: offs[n], at })) };
    }
  }
  return best?.nets ?? null;
}
// Where cables share the way they run side by side: each straight stretch moves over to its own side of the way it's
// going, so they never swap places at a corner. (plain: always the same side, for two going opposite ways between
// two doors.) Tile and axis → how far
function shift(L, g, lane, shared, at, plain) {
  const up = new Map(), root = (k) => { while (up.has(k)) k = up.get(k); return k; }, dir = new Map(), tight = new Set(), off = new Map(), axis = (a, b) => (Math.abs(a - b) === 1 ? "y" : "x");
  for (const [a, b] of g.edges) { const ax = axis(a, b), p = root(ax + a), q = root(ax + b); if (p !== q) up.set(p, q); }
  for (const [a, b] of g.edges) { const ax = axis(a, b), r = root(ax + a); if (!dir.has(r)) dir.set(r, ax === "y" ? -(b - a) : Math.sign(b - a)); if (shared(a) || shared(b) || plain) tight.add(r); }
  for (const [a, b] of g.edges) for (const i of [a, b]) {
    const ax = axis(a, b), r = root(ax + i); if (!tight.has(r)) continue;
    // two side by side don't fit as close to a wall's edge as one does
    const base = at(i)[ax === "x" ? 0 : 1] - (ax === "x" ? i % L.w : Math.floor(i / L.w)) - .5;
    off.set(ax + i, Math.max(-.2, Math.min(.2, base)) - base + (plain ? 1 : dir.get(r)) * lane * GAP);
  }
  return off;
}
export const placed = (at, off) => (i) => { const [x, y] = at(i); return [x + (off.get("x" + i) ?? 0), y + (off.get("y" + i) ?? 0)]; };
function crossings(grown, offs, at) { // how often cables of one color cross or lie on each other, which would look like a join
  const lines = grown.map((g, n) => { const p = placed(at, offs[n]); return g.edges.map(([a, b]) => [p(a), p(b)]); }); let hits = 0;
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < lines.length; i++) for (let j = 0; j < i; j++) for (const [a, b] of lines[i]) for (const [c, d] of lines[j]) if (turn(a, b, c) * turn(a, b, d) < -1e-9 && turn(c, d, a) * turn(c, d, b) < -1e-9) hits++; else for (const k of [0, 1]) { // the same way along the same line
    const o = 1 - k; if (Math.abs(a[k] - b[k]) < .01 && Math.abs(c[k] - d[k]) < .01 && Math.abs(a[k] - c[k]) < .2 && Math.min(Math.max(a[o], b[o]), Math.max(c[o], d[o])) - Math.max(Math.min(a[o], b[o]), Math.min(c[o], d[o])) > .3) hits++;
  }
  return hits;
}
