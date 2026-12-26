// Shortcut hunter for level design. A breadth-first search over consistent timelines: every copy
// presses a button each turn, in step, and a timeline counts only if every past self goes into a
// portal carrying exactly what the next self came out with. That's a superset of what you can
// reach by playing, so "no solution found" is a safe answer and a found one is worth a look.
//
// It always runs under a time limit, because a search like this can run for a very long time.
//   node time-combinator/tools/solve.mjs <level id> [--copies N] [--secs S] [--strip]
//   --strip: for every object in the level, remove it and check the level gets impossible
//            (an object you don't need is a red herring)
import { parseLevel, sidesOf, World, ACTIONS, FOREVER } from "../engine.js";

export function solve(L, { copies: N = 1, secs = 20, maxDepth = 80, how = {} } = {}) {
  const deadline = Date.now() + secs * 1000;
  const charges = [...(L.batts || []), ...L.tiles.map((t, i) => (t === "socket" ? Math.max(0, L.gateT[i]) : 0))].filter((b) => b > 0);
  // a battery that never runs out always carries the same charge; any other can be anywhere below its start
  const finite = charges.filter((b) => b !== FOREVER), carried = [0, ...Array.from({ length: Math.max(0, ...finite) }, (_, i) => i + 1), ...(finite.length < charges.length || L.tiles.includes("locker") ? [FOREVER] : [])];
  const keysTotal = L.keys.reduce((a, b) => a + b, 0);
  // every way the past selves could go in: which portal (each portal once) and what they carry. With two rooms, each
  // of them is two robots, and each of those goes into a portal on its own side
  const sides = sidesOf(L), left = (i) => (i % L.w < L.w / 2 ? 0 : 1);
  const inv = [];
  for (let k = 0; k <= Math.min(1, keysTotal); k++) for (const b of carried) inv.push({ keys: k, batts: b });
  const orders = [];
  const perm = (used, acc) => {
    if (acc.length === (N - 1) * sides) { orders.push(acc); return; }
    for (let p = 0; p < L.pins.length; p++) if (!used.has(p) && (sides === 1 || left(L.pins[p]) === acc.length % 2)) perm(new Set([...used, p]), [...acc, p]);
  };
  perm(new Set(), []);
  const guesses = [];
  const pick = (order, i, acc) => {
    if (i === order.length) { guesses.push(acc); return; }
    for (const v of inv) pick(order, i + 1, [...acc, { ...v, via: order[i] }]);
  };
  for (const o of orders) pick(o, 0, []);
  const maxGate = Math.max(-1, ...(L.gateT || []).filter((n) => n !== FOREVER));
  let timedOut = false, nodes = 0;
  for (const arr of guesses) {
    const r = bfs(L, arr, N, maxGate, deadline, maxDepth, how);
    nodes += r.nodes;
    if (r.found) return { found: true, arrivals: arr, tapes: r.tapes, turns: r.turns, nodes };
    if (r.timedOut) { timedOut = true; break; }
  }
  return { found: false, timedOut, nodes };
}

function bfs(L, arr, N, maxGate, deadline, maxDepth, { unpaid = false, missed = false, torch = L.torch && N > 1 }) {
  // it's your first self who took each locker's battery out of the future, so in the finished loop it only gets what
  // somebody put there. unpaid: look only for ways round that, where it never gets one from some locker. missed: also
  // allow it to have found the locker empty
  // a level whose exit is for your younger self (Y): one of them gets out, and whoever goes into a portal carries what came out
  // of it. torch: false looks for a way out for yourself there instead
  const lent = Object.fromEntries(L.tiles.flatMap((t, i) => (t === "locker" ? [[i, 0]] : [])));
  const lockers = Object.keys(lent).map(Number);
  const W0 = new World(L, arr, N, false, N > 1 ? lent : {});
  W0.emerge(0);
  const keyOf = (W, t) => [Math.min(t, maxGate + 1), W.copies.map((c) => [c.pos, c.keys, c.batts, c.emerged >= 0 ? 1 : 0, c.gone >= 0 ? 1 : 0, c.goal >= 0 ? 1 : 0].join(",")).join(";"),
    W.keys.join(""), W.batts.join(""), W.power.join(""), W.latched.map(Number).join(""), W.sealed.map(Number).join(""), W.crates.join(","), W.broken.map(Number).join(""), W.queue.join(","), W.locker.join(""), W.closed.map(Number).join(""), W.stocked.join(","), W.opens.map((o) => [o.i, o.k, o.owed, o.by].join()).join(";")].join("|");
  const seen = new Set([keyOf(W0, 0)]);
  let layer = [{ W: W0, tapes: Array.from({ length: N }, () => []) }];
  let nodes = 0;
  for (let t = 0; t < maxDepth && layer.length; t++) {
    const next = [];
    for (const node of layer) {
      const present = node.W.copies.filter((c) => node.W.present(c));
      const lives = [...new Set(present.map((c) => c.life))], m = lives.length;
      if (!m) continue;
      const combos = 5 ** m;
      for (let n = 0; n < combos; n++) {
        if ((++nodes & 1023) === 0 && Date.now() > deadline) return { found: false, timedOut: true, nodes };
        const pick = {};
        let x = n;
        for (const k of lives) { pick[k] = ACTIONS[x % 5]; x = Math.floor(x / 5); }
        const W = node.W.clone();
        W.turn(t, (c) => pick[c.life]);
        W.emerge(t + 1);
        if (!missed && W.opens.some((o) => o.owed)) continue;
        if (unpaid && lockers.every((i) => W.opens.some((o) => o.i === i && o.k === 0 && o.by > 0))) continue;
        let bad = false, done = true;
        for (const c of W.copies) {
          if (c.dead >= 0) { bad = true; break; }
          if (torch) {
            if (c.goal >= 0) { if (c.k === N - 1 || W.copies.some((o) => o !== c && o.goal >= 0)) { bad = true; break; } }
            else if (c.gone >= 0) { const a = arr.find((a) => a.via === c.via); if (!a || c.goneKeys !== a.keys || c.goneBatts !== a.batts) { bad = true; break; } } else done = false;
          } else if (c.life < N - 1) {
            if (c.goal >= 0) { bad = true; break; } // a past self that stops at the goal never goes in
            if (c.gone >= 0) {
              const a = arr[c.k];
              if (c.goneKeys !== a.keys || c.goneBatts !== a.batts || c.via !== a.via) { bad = true; break; }
            } else done = false;
          } else {
            if (c.gone >= 0) { bad = true; break; } // the last self has no portal trip left to make
            if (c.goal < 0) done = false;
          }
        }
        if (bad) continue;
        const tapes = node.tapes.map((tp, k) => (pick[k] ? tp.concat([pick[k]]) : tp));
        if (done) return { found: true, tapes, turns: t + 1, nodes };
        const key = keyOf(W, t + 1);
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ W, tapes });
      }
    }
    layer = next;
  }
  return { found: false, timedOut: false, nodes };
}

// every object a level could do without: each portal, key, battery, plate, lock, socket, gate, crate
export function strippable(L) {
  const out = [];
  L.tiles.forEach((t, i) => {
    // obstacles (doors, locks, gates) only make a level harder, so only helpers get stripped
    if (t === "portal") out.push({ i, what: "portal" });
    if (L.keys[i]) out.push({ i, what: "key" });
    if (L.batts[i]) out.push({ i, what: "battery" });
  });
  (L.crates || []).forEach((i) => out.push({ i, what: "crate" }));
  return out;
}
export function without(L, { i, what }) {
  const M = structuredClone(L);
  if (what === "crate") M.crates = M.crates.filter((j) => j !== i);
  else if (what === "key") M.keys[i] = 0;
  else if (what === "battery") M.batts[i] = 0;
  else if (what === "portal") {
    // a removed portal becomes floor; the others keep their order
    const p = M.pairOf[i];
    M.tiles[i] = "floor"; M.pins = M.pins.filter((j) => j !== i); M.pouts = M.pins.slice(); M.portalT = M.pins.map(() => 0);
    M.pairOf = M.tiles.map(() => -1); M.pins.forEach((j, n) => (M.pairOf[j] = n));
  } else if (what === "door") M.tiles[i] = "floor";
  else { M.tiles[i] = "floor"; M.lockN[i] = 0; M.color[i] = -1; M.gateT[i] = -1; }
  return M;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const LEVELS = [...(await import("../levels.js")).LEVELS, ...(await import("../doubles.js")).DOUBLES, ...(await import("../shapes.js")).SHAPES];
  const args = process.argv.slice(2);
  const id = args[0], opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? Number(args[i + 1]) : d; };
  const lv = LEVELS.find((l) => l.id === id);
  const L = parseLevel(lv.map);
  const N = opt("--copies", lv.solution?.length ?? 1), secs = opt("--secs", 20);
  const show = (r) => (r.found ? `SOLVED in ${r.turns} turns: ${r.tapes.map((t) => t.join(" ")).join("  ||  ")}` : r.timedOut ? "timed out" : "impossible");
  for (let n = 1; n <= N; n++) {
    const t0 = Date.now(), r = solve(L, { copies: n, secs });
    console.log(`${n} cop${n === 1 ? "y" : "ies"}: ${show(r)}  (${r.nodes} nodes, ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }
  if (args.includes("--strip")) for (const o of strippable(L)) {
    const r = solve(without(L, o), { copies: N, secs });
    console.log(`without the ${o.what} at ${o.i % L.w},${Math.floor(o.i / L.w)}: ${show(r)}`);
  }
}
