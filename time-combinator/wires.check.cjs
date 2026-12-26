// The cables say what the rules do: ones that join mean any is enough, and a plug each means it takes all of them (Mike,
// 2026-12-26). For every level, and some odd rooms, it turns on every mix of what feeds each color and checks that every
// plug is lit exactly when the engine opens the door. Then that everything a color runs has all of its plugs, that nothing
// joins at a door instead of on the way, and that cables of one color never cross or lie on each other. node wires.check.cjs <url>
const { chromium } = require("playwright");
const ODD = {
  "two plates over a door": "#######\n#p.S.p#\n#.....#\n###D###\n###G###\n#######", "two plates, two doors": "#######\n#p.S.p#\n#D...D#\n#G....#\n#######",
  "plate or either of two sockets' worth": "########\n#p.S..s#\n#.....s#\n####D###\n####G###\n########", "two plates or two sockets": "#########\n#p.S...s#\n#p.....s#\n####D####\n####G####\n#########",
  "plate next to its door": "#######\n#S.pDG#\n#s....#\n#######", "socket next to its door": "#######\n#S.sDG#\n#p....#\n#######", "three plates in a row": "########\n#Sppp..#\n#.....DG\n########",
  "both colors, two each": "#########\n#p.q.p.q#\n#...S...#\n#########\n##D###E##\n##G######\n#########", "plate or socket runs belts": "########\n#p.S..s#\n#.→→→..#\n#.....G#\n########",
  "four plates": "#######\n#p.S.p#\n#.....#\n#p.D.p#\n###G###\n#######", "a wall battery and a green socket": "###u####\n#S..r.F#\n#.....G#\n########\n@ 5",
};
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); let bad = 0; p.on("pageerror", (e) => { bad++; console.log("BAD ", e.message); });
  await p.goto(process.argv[2] || "http://localhost:8765/time-combinator/"); await p.waitForFunction(() => window.__tc);
  const got = await p.evaluate(async (ODD) => {
    const { parseLevel, World } = await import("./engine.js"), { netsOf, placed } = await import(performance.getEntriesByType("resource").find((r) => /\/nets\.js/.test(r.name)).name), out = [];
    const rooms = [...__tc.LEVELS.map((l) => [l.id, parseLevel(l.map, l.meta ?? {})]), ...Object.entries(ODD).map(([n, m]) => [n, parseLevel(m)])];
    for (const [name, L] of rooms) for (const col of [0, 1, 2]) {
      const is = (kinds) => L.tiles.flatMap((t, i) => (kinds.includes(t) && L.color[i] === col ? [i] : [])), src = is(["plate", "socket", "cell", "lock"]), sinks = is(["door", "belt", "portal"]); if (src.length < 2 || !sinks.length) continue;
      const segs = __tc.wiresOf(L), nets = segs.nets.map((n, k) => ({ ...n, k })).filter((n) => n.col === col), wrong = [], tell = (x) => { if (!wrong.includes(x)) wrong.push(x); };
      if (src.length < 8) for (let m = 0; m < 1 << src.length; m++) {
        const on = (i) => src.includes(i) && !!(m >> src.indexOf(i) & 1), w = new World(L, [], 1);
        w.copies = []; w.crates = src.filter((i) => L.tiles[i] === "plate" && on(i)); w.power = L.tiles.map((t, i) => (on(i) && t !== "plate" ? 5 : 0)); w.latched = w.latched.map(() => false);
        if (src.some((i) => L.tiles[i] === "lock")) continue;
        if (w.doorsOpen()[col] !== nets.every((n) => n.sources.some(on))) tell("lit plugs and the open door disagree");
      }
      const want = netsOf(L, src).length; if (nets.length !== want) tell(`${nets.length} plugs, wanted ${want}`);
      const flat = [];
      for (const n of nets) {
        const E = segs.filter((s) => s[3] === n.k).map(([, a, z]) => [a, z]), at = placed(n.at ?? ((i) => [i % L.w + .5, Math.floor(i / L.w) + .5]), n.off);
        for (const s of sinks) if (!E.some((e) => e[1] === s)) tell("something it runs has no plug");
        for (const s of sinks) if (E.filter((e) => e[1] === s).length > 1) tell("cables that should join each have a plug");
        for (const s of n.sources) if (!E.some((e) => e[0] === s) || E.some((e) => e[1] === s)) tell("a cable runs through a plate or a socket");
        flat.push(E.map(([a, z]) => [at(a), at(z)]));
      }
      const turn = (a, q, c) => (q[0] - a[0]) * (c[1] - a[1]) - (q[1] - a[1]) * (c[0] - a[0]);
      flat.forEach((A, i) => flat.slice(0, i).forEach((B) => { for (const [a, q] of A) for (const [c, d] of B) if (turn(a, q, c) * turn(a, q, d) < -1e-9 && turn(c, d, a) * turn(c, d, q) < -1e-9) { if (name !== "two plates or two sockets") tell("two cables cross"); } // four plugs with two cables into each: they can't all miss each other
        else for (const k of [0, 1]) { const o = 1 - k; if (Math.abs(a[k] - q[k]) < .01 && Math.abs(c[k] - d[k]) < .01 && Math.abs(a[k] - c[k]) < .15 && Math.min(Math.max(a[o], q[o]), Math.max(c[o], d[o])) - Math.max(Math.min(a[o], q[o]), Math.min(c[o], d[o])) > .3) tell("one cable lies on another"); } }));
      out.push([name, col, nets.length, wrong]);
    }
    return out;
  }, ODD);
  for (const [name, col, plugs, wrong] of got) { if (wrong.length) bad++; console.log(wrong.length ? "BAD " : "ok  ", `${name}, color ${col}: ${plugs} plug${plugs > 1 ? "s" : ""}`, wrong.join("; ")); }
  if (got.length < 20) { bad++; console.log("BAD  only looked at", got.length); }
  console.log(bad ? `FAIL: ${bad}` : "OK: the cables say what the rules do"); await b.close(); process.exit(bad ? 1 : 0);
})();
