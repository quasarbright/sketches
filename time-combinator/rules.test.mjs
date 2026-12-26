// node --test time-combinator/rules.test.mjs     (under a second)
//
// The rules of the game that have to stay true, one tiny room each. They're here so a change to the engine can't break one
// by accident. If one of these fails, the game's rules changed: only edit the test if that's what Mike decided.
//
// A room is a map (the letters are at the top of engine.js) plus what each self presses, one string per self, oldest
// first: u d l r to move and "." to wait. Every string but the last has to end in a portal. Each rule runs in its room
// turned and mirrored all eight ways, so x and y below are always read off the map as it's written here.
import test from "node:test";
import assert from "node:assert/strict";
import { parseLevel, newGame, press, liveSim, FOREVER } from "./engine.js";

const NAME = { u: "up", d: "down", l: "left", r: "right", ".": "wait" };
const flipped = (s, pairs) => [...s].map((c) => { for (const p of pairs) { const i = p.indexOf(c); if (i >= 0) return p[i ^ 1]; } return c; }).join("");
// what mirroring, flipping and turning a room does to the presses, and to the belts on its map
const MIRROR = { keys: ["lr"], belts: ["<>", "←→", "⇐⇒"] }, FLIP = { keys: ["ud"], belts: ["^v", "↑↓", "⇑⇓"] };
const TURN = { keys: ["lu", "rd"], belts: ["<^", ">v", "←↑", "→↓", "⇐⇑", "⇒⇓"] };

function rule(name, check) {
  test(name, () => {
    for (let way = 0; way < 8; way++) {
      const mirror = way & 1, flip = way & 2, turn = way & 4;
      const room = (map, ...presses) => {
        let rows = map.trim().split("\n").map((r) => r.trim()), charge = "";
        while (/^[@~]/.test(rows.at(-1))) charge = "\n" + rows.pop() + charge;
        const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
        rows = rows.map((r) => r.padEnd(w, "#"));
        const change = (how, newRows) => { rows = newRows.map((r) => flipped(r, how.belts)); presses = presses.map((s) => flipped(s, how.keys)); };
        if (mirror) change(MIRROR, rows.map((r) => [...r].reverse().join("")));
        if (flip) change(FLIP, rows.slice().reverse());
        if (turn) change(TURN, Array.from({ length: w }, (_, x) => rows.map((r) => r[x]).join("")));
        const L = parseLevel(rows.join("\n") + charge);
        const tile = (x, y) => { if (mirror) x = w - 1 - x; if (flip) y = h - 1 - y; return turn ? x * L.w + y : y * L.w + x; };
        const where = (i) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (tile(x, y) === i) return [x, y]; return null; };
        let g = newGame(L), event = null;
        presses.forEach((s, life) => {
          assert.equal(g.live, life, `self ${life} should have gone into a portal first`);
          for (const [i, c] of [...s].entries()) {
            const r = press(L, g, NAME[c]); g = r.game; event = r.event;
            if (event) { assert.equal(i, s.length - 1, `"${s}" ended early: ${event.type}`); break; }
          }
        });
        // everything that happened: the finished timeline, or the one so far
        const sim = event?.type === "loop" && event.settle.ok ? liveSim(L, g) : event?.sim ?? event?.settle?.sim ?? liveSim(L, g), last = sim.frames.at(-1);
        return {
          sim, last, tile, solved: !!g.solved, selves: g.tapes.length,
          crushed: event?.type === "dead" && !sim.copies[g.live].fell && !sim.copies[g.live].boom, fell: event?.type === "dead" && sim.copies[g.live].fell,
          paradox: !!event?.settle && !event.settle.ok, why: event?.settle?.reason, boom: event?.type === "dead" && sim.copies[g.live].boom,
          at: (self, t = sim.frames.length - 1) => where(sim.frames[t].copies[self].pos),
          crate: () => where(last.crates[0]), crateOn: (x, y) => last.crates.includes(tile(x, y)), me: last.copies[g.live],
          // the turns on which color c (0 teal, 1 blue, 2 green) is on
          on: (c) => sim.frames.filter((f) => f.open[c]).map((f) => f.t),
        };
      };
      try { check(room); } catch (e) { e.message = `${e.message} [room ${turn ? "turned" : "not turned"}${mirror ? ", mirrored" : ""}${flip ? ", flipped" : ""}]`; throw e; }
    }
  });
}

const PLATES = [["p", "D", 0], ["q", "E", 1]], SOCKETS = [["s", "D", 0], ["t", "E", 1], ["r", "F", 2]];

// ---- doors ----

rule("a door only has to be open for one step: go in on the turn it opens, and out on the turn it closes", (room) => {
  for (const [plate, door, color] of PLATES) {
    // your past self steps across the plate, so the door is open on turn 1 only
    const r = room(`
      #####
      #S${plate}P#
      ###${door}#
      ###G#`, "rr", "dd");
    assert.deepEqual(r.on(color), [1]);
    assert.ok(r.solved, door);
  }
  for (const [socket, door, color] of SOCKETS) {
    const r = room(`
      ######
      #Sb${socket}P#
      ####${door}#
      ####G#
      @ 1`, "rrr", ".dd");
    assert.deepEqual(r.on(color), [2]);
    assert.ok(r.solved, door);
  }
});

rule("step off a plate into the door it opens, and the door crushes you", (room) => {
  for (const [plate, door] of PLATES) assert.ok(room(`#S${plate}${door}G#`, "rr").crushed, door);
});

rule("unless something else holds that plate down as you step off", (room) => {
  for (const [plate, door] of PLATES) {
    // your past self steps onto the plate as you step off it
    assert.ok(room(`
      #######
      #S.${plate}${door}G#
      ###P###`, "rrd", "urr").solved, door);
  }
  // a crate you push onto the plate holds it down for good
  assert.ok(room(`
    #######
    #Sc.p.#
    #...D.#
    ####G##`, "rrdrd").solved);
});

rule("step into a door as its battery runs out, and the door crushes you; one more turn of charge gets you through", (room) => {
  for (const [socket, door] of SOCKETS) {
    assert.ok(room(`#Sb${socket}${door}G#\n@ 1`, "rrr").crushed, door);
    assert.ok(room(`#Sb${socket}${door}G#\n@ 2`, "rrrr").solved, door);
  }
  assert.ok(room("#SFG#\n###u#\n@ 1", "r").crushed, "a battery in the wall");
  assert.ok(room("#SFG#\n###u#\n@ 2", "rr").solved, "a battery in the wall");
});

rule("stay in a door a turn too long, and it crushes you", (room) => {
  for (const [plate, door] of PLATES) assert.ok(room(`
    #####
    #S${plate}P#
    ###${door}#
    ###G#`, "rr", "d.").crushed, door);
});

rule("be a turn early for a door and it's a wall, a turn late and it crushes you, two turns late and it's a wall again", (room) => {
  const map = `
    ######
    #S.pP#
    ####D#
    ####G#`;
  let r = room(map, "rrr", "d"); assert.deepEqual(r.at(1), [4, 1]); assert.ok(r.me.failed);
  assert.ok(room(map, "rrr", "..d").crushed);
  r = room(`
    #####
    #Sp.#
    ###D#
    ###G#`, "rrd");
  assert.deepEqual(r.at(0), [3, 1]); assert.ok(r.me.failed);
  assert.ok(room(map, "rrr", ".dd").solved);
});

rule("you can step into a door on the turn it opens, even when the plate you leave shuts another door", (room) => {
  const r = room(`
    #######
    #S.qPD#
    ####p##
    ####E##
    ####G##`, "rrr", "ddd");
  assert.deepEqual([r.on(0), r.on(1)], [[1], [2]]);
  assert.ok(r.solved);
});

rule("a door that crushes your past self is a paradox", (room) => {
  // you take the battery back out just as your past self steps into the door it holds open
  const r = room("#S.DPAG#\n@ ∞", "rrr", ".rr");
  assert.ok(r.paradox);
  // pull it out a turn later and your past self is through
  assert.ok(room("#S.DPAG#\n@ ∞", "rrr", "..rr").solved);
});

rule("a color's doors open only while every plate of that color is held down, or every socket of it is powered", (room) => {
  assert.deepEqual(room("#Sp.p.D#", "r").on(0), []);
  // C is a crate already on a plate
  assert.deepEqual(room("#Sp.C.D#", "r.r").on(0), [1, 2]);
  assert.deepEqual(room("#Sp.D.E#", "r").on(1), [], "teal doesn't open blue");
  // A is a socket with a battery in it: walking onto it takes the battery out
  assert.deepEqual(room("#S.A.A.D#\n@ ∞ ∞", ".rr").on(0), [0, 1, 2]);
});

// ---- batteries ----

rule("a battery opens its doors for exactly as many turns as it has charge, and ∞ never runs out", (room) => {
  for (const [socket, , color] of SOCKETS) {
    for (const n of [1, 3]) assert.equal(room(`#Sb${socket}#\n@ ${n}`, "rr......").on(color).length, n);
    assert.equal(room(`#Sb${socket}#\n@ ∞`, "rr" + ".".repeat(90)).on(color).length, 91);
  }
});

rule("you can take a battery back out of its socket, and its doors close", (room) => {
  const r = room("#Sbs.D#\n@ ∞", "rrrl");
  assert.deepEqual(r.on(0), [2, 3]);
  assert.equal(r.me.batts, FOREVER);
});

rule("you carry one battery at a time", (room) => {
  const r = room("#Sbb.#\n@ 5 5", "rrr");
  assert.equal(r.me.batts, 5);
  assert.equal(r.last.batts[r.tile(3, 0)], 5);
});

// ---- moving: everyone moves at once ----

rule("two selves stepping into one square both bump, and so do two selves trying to swap places", (room) => {
  let r = room("#S.P#", "rr", "l");
  assert.deepEqual([r.at(0), r.at(1)], [[1, 0], [3, 0]], "into one square");
  r = room("#S..P#", "rrr", "ll");
  assert.deepEqual([r.at(0), r.at(1)], [[2, 0], [3, 0]], "swapping");
});

rule("a self and a pushed crate headed for one square both stop", (room) => {
  const map = `
    #######
    #Sc...#
    #..P..#`;
  const r = room(map, "rldrr", "u");
  assert.deepEqual([r.at(0), r.at(1), r.crate()], [[1, 1], [3, 2], [2, 1]]);
  assert.deepEqual(room(map, ".rldrr", "u").at(1), [3, 1], "you get there if nobody pushes it");
});

rule("a crate two selves push at once doesn't move, and shows it", (room) => {
  const map = `
    #######
    #S.c.P#
    #.....#
    #######`;
  const jams = (r) => r.sim.frames.filter((f) => f.jammed.some(Boolean)).map((f) => f.t);
  let r = room(map, "r.rdrru", "l.l");
  assert.deepEqual([jams(r), r.crate(), r.at(0, 3), r.at(1, 3)], [[3], [3, 1], [2, 1], [4, 1]], "from both ends");
  r = room(map, "r.rdrru", "dllu");
  assert.deepEqual([jams(r), r.crate()], [[], [4, 1]], "one after the other is no jam");
  r = room(map, "r..rdrru", "dllu");
  assert.deepEqual([jams(r), r.crate(), r.at(0, 4), r.at(1, 4)], [[4], [3, 1], [2, 1], [3, 2]], "from two sides");
  assert.deepEqual(jams(room("#ScP#", "r")), [], "one pushing on their own, with no room");
});

rule("you can step into a square someone is leaving, so selves and crates in a line all move together", (room) => {
  let r = room("#SP...#", "r", "r");
  assert.deepEqual([r.sim.copies[0].gone, r.at(1)], [1, [3, 0]]);
  r = room(`
    ########
    #S.c...#
    #...P..#`, ".rrldrr", "u.r");
  assert.deepEqual([r.at(0), r.crate(), r.at(1)], [[3, 1], [4, 1], [5, 1]]);
});

rule("walk into someone standing still and you push them one square, unless there's a wall behind them", (room) => {
  let r = room(`
    ######
    #.S..#
    #P...#`, "..ld", "ur");
  assert.deepEqual([r.at(0), r.at(1)], [[3, 1], [2, 1]]);
  r = room(`
    #####
    #.S##
    #P..#`, "..ld", "ur");
  assert.deepEqual([r.at(0), r.at(1)], [[2, 1], [1, 1]], "held by the wall");
});

rule("a crate slides one square, and only onto floor, plates, belts and crumbling floor", (room) => {
  for (const to of [".", "p", "q", "x", "^"]) { const r = room(`#Sc${to}..#`, "r"); assert.deepEqual([r.at(0), r.crate()], [[2, 0], [3, 0]], to); }
  for (const to of ["#", "P", "T", "D", "G", "s", "J", "c", "b"]) { const r = room(`#Sc${to}..#`, "r"); assert.deepEqual([r.at(0), r.crateOn(2, 0)], [[1, 0], true], to); }
});

// ---- portals ----

rule("a portal takes you back to t=0 on its own square, with what you're carrying", (room) => {
  const r = room("#Sb..P.#\n@ ∞", "rrrr", ".");
  assert.deepEqual(r.at(1, 0), [5, 0]);
  assert.equal(r.sim.frames[0].copies[1].batts, FOREVER);
  assert.deepEqual(r.at(0, 0), [1, 0], "and your past self starts over");
});

rule("a portal works once: after your past self has gone in, it doesn't take you", (room) => {
  const r = room("#S.P..#", "rr", "r..l");
  assert.ok(r.sim.copies[0].gone === 2 && r.sim.copies[1].gone < 0);
  assert.equal(r.selves, 2);
});

rule("a used portal is only goo on the floor that anyone can walk over, but one that ran on power is burnt out and in the way for good", (room) => {
  assert.deepEqual(room("#S.P..#", "rr", "r..ll").at(1), [2, 0]);
  assert.deepEqual(room("####w###\n#S..W..#", "rrr", "r..ll").at(1), [5, 1]);
});

rule("getting in your past self's way is fine if they still make it into their portal, and a paradox if they don't", (room) => {
  const map = `
    #####
    ##.G#
    #S..#
    ###P#`;
  // you block their second step. With a press to spare they get there a turn late
  const r = room(map, "rrrd", "u.u");
  assert.ok(r.sim.frames[2].copies[0].failed);
  assert.ok(r.solved);
  assert.ok(room(map, "rrd", "u.u").paradox);
});

rule("you can't go into a powered portal without power, but on the turn it comes on you can", (room) => {
  for (const [portal, plate] of [["T", "p"], ["U", "q"]]) {
    const map = `
      ######
      #S.${plate}P#
      ####${portal}#`;
    assert.equal(room(map, "rrr", "d").selves, 2, "off");
    assert.equal(room(map, "rrr", ".d").selves, 3, "comes on this turn");
  }
  assert.equal(room("#Sbr.V#\n@ ∞", "rrrr").selves, 2, "green");
  assert.equal(room("#S.V#", "rr").selves, 1, "green, off");
});

rule("coming back out of a powered portal takes no power", (room) => {
  const r = room("#Sbs.T#\n@ ∞", "rrrr", ".");
  assert.deepEqual([r.sim.frames[0].open[0], r.sim.copies[1].emerged, r.at(1, 0)], [false, 0, [5, 0]]);
});

rule("step off a plate into the powered portal it powers, and the aperture crushes you", (room) => {
  for (const [portal, plate] of [["T", "p"], ["U", "q"]]) { const r = room(`#S${plate}${portal}G#`, "rr"); assert.ok(r.crushed && r.sim.copies[0].gone < 0, portal); }
});

rule("an aperture that crushes your past self is a paradox", (room) => {
  // you take the battery out just as your past self steps in
  assert.ok(room("#S.T.AG#\n@ ∞", "rr", "rrr").paradox);
  assert.ok(room("#S.T.AG#\n@ ∞", "rr", "r.rr").solved, "a turn later and they're through");
});

rule("a portal powered by a battery in the wall that never runs out is always on", (room) => {
  assert.equal(room("###w#\n#S.W#", ".".repeat(60) + "rr").selves, 2);
});

// ---- belts ----

rule("a belt moves you before you step: two squares walking with it, none walking against it", (room) => {
  assert.deepEqual(room("#S>>>..#", "r.").at(0), [3, 0]);
  assert.deepEqual(room("#S>>>..#", "rr").at(0), [4, 0]);
  assert.deepEqual(room("#S>>>..#", "rl").at(0), [2, 0]);
});

rule("held against a wall by a belt, you can't step off against it; held by a crate, you can", (room) => {
  assert.deepEqual(room("#.S>>#", "rr.l").at(0), [4, 0]);
  const jam = room(`
    ########
    #.S.c>>#`, "rrr.l");
  assert.deepEqual([jam.crate(), jam.at(0)], [[6, 1], [4, 1]]);
});

rule("a powered belt runs on turns that start with its color on", (room) => {
  for (const [plate, belt] of [["p", "→"], ["q", "⇒"]]) {
    // your past self holds the plate from turn 1, so the belt first runs on turn 2
    const map = `
      ########
      #S${plate}P####
      ###${belt}...#`;
    const r = room(map, "r.r", "d..");
    assert.deepEqual([r.at(1, 1), r.at(1, 2), r.at(1, 3)], [[3, 2], [4, 2], [4, 2]]);
    assert.deepEqual(room(map, ".rr", "d.").at(1), [3, 2], "off as the turn starts");
  }
});

// ---- lockers ----

const LOCKER = `
  ########
  #....G.#
  #S..JP.#`;

rule("a battery from a locker has to be put there by an older you, or it's a paradox", (room) => {
  assert.ok(room(LOCKER, "rrrr", "lur").solved);
  const r = room(LOCKER, "rrrr", "u");
  assert.ok(r.paradox); assert.equal(r.why, "empty");
});

rule("a shut locker is never a wall: you walk over it and keep your battery", (room) => {
  const r = room("#SJ..#", "rrl");
  assert.deepEqual([r.at(0), r.me.batts, r.me.refused], [[2, 0], FOREVER, true]);
});

// ---- crumbling floor ----

rule("crumbling floor holds you for as long as you stay, and is a pit once you've left", (room) => {
  let r = room("#Sx..#", "r....."); assert.deepEqual([r.fell, r.last.broken[r.tile(2, 0)]], [false, false]);
  r = room("#Sx..#", "rr"); assert.deepEqual([r.fell, r.last.broken[r.tile(2, 0)]], [false, true]);
  assert.ok(room("#Sx..#", "rrl").fell);
});

rule("follow someone onto crumbling floor on the turn they leave it, and you fall", (room) => {
  assert.ok(room(`
    ######
    #S.x.#
    ##P..#`, "rrdl", ".ur").fell);
});

rule("cross crumbling floor before your past self does, and they fall: a paradox", (room) => {
  const map = `
    ##G#####
    #S.x.P.#
    ########`;
  assert.ok(room(map, "...rrrr", "lllu").paradox);
});

rule("a crate breaks crumbling floor too, and falls into a pit without filling it", (room) => {
  assert.ok(room("#Scx..#", "rr").fell, "you push it off and take its place");
  const map = `
    #######
    #S.cx.#
    #.....#
    #######`;
  // step on and off the crumbling floor, then go round and push the crate into the pit
  const over = "drrrruldllur";
  const r = room(map, over);
  assert.deepEqual([r.last.crates[0], r.last.broken[r.tile(4, 1)], r.fell], [-1, true, false]);
  assert.ok(room(map, over + "r").fell);
});

// ---- your younger self gets out ----

// only the older you can get to the plate, and it's the younger one who's by the door
const LET_OUT = (exit) => `
    #######
    #S..Pp#
    ##D####
    ##${exit}####
    #######`;
rule("an exit for your younger self: they get out, you go back into the portal you came from, and it's solved", (room) => {
  const r = room(LET_OUT("Y"), "rddrr", "r...l");
  assert.deepEqual([r.solved, r.last.copies[0].done, r.me.gone], [true, true, true]);
  // but not before they've really got out
  assert.deepEqual([room(LET_OUT("Y"), "rddrr", "rl").solved, room(LET_OUT("Y"), "rrr", "r...l").solved], [false, false]);
});

rule("with an ordinary exit that holds together too, but you never get out, so it isn't solved", (room) => {
  const r = room(LET_OUT("G"), "rddrr", "r...l");
  assert.deepEqual([r.solved, r.why], [false, "stuck"]);
});

// ---- a level that asks for a shape ("~") ----

const SHAPED = (shape) => `
    ######
    ###DG#
    #PPp##
    ##.S##
    ######
    ~ ${shape}`;
rule("a level that asks for a shape is solved by any timeline of that shape, and by no other", (room) => {
  const ways = [
    ["2", "ul", "uddurll", "uurrur"], // start > portal > portal > exit
    ["1 1", "ul", "uduuurll", "uuurrlul"], // start > portal > exit, and the last of you goes round
    ["1 1", "udlrrudlrllu", "drduuuuuuuul", "uururrduur"], // the same, and the second goes round
    ["0 1 1", "udllrul", "drrulul", "uurrurl"], // start > exit, and two of you each go round
    ["0 2", "udlrurl", "drdrull", "uurur"], // start > exit, and two of you go round together
  ];
  for (const [is, ...moves] of ways) for (const asked of ["2", "1 1", "0 1 1", "0 2"]) {
    const r = room(SHAPED(asked), ...moves);
    assert.deepEqual([asked, r.solved, r.why], [asked, asked === is, asked === is ? r.why : "shape"], moves.join(" "));
  }
});

rule("going back in, you have to carry what you came out with", (room) => {
  const map = `
    ########
    #S..PpB#
    ##D#####
    ##Y#####
    ########
    @ 5`;
  assert.ok(room(map, "rddrr", "r...l").solved);
  const r = room(map, "rddrr", "rr.ll");
  assert.equal(r.solved, false);
});

// ---- old age ----

rule("you explode on the turn your age hits 100, not one before", (room) => {
  const map = `
    ####
    #S.#
    ####`;
  assert.ok(!room(map, ".".repeat(99)).boom);
  const r = room(map, ".".repeat(100));
  assert.deepEqual([r.boom, r.crushed, r.fell, r.me.here], [true, false, false, false]);
  assert.ok(room(map, "l".repeat(100)).boom, "a press that does nothing is a turn too");
});

rule("your age counts every turn you've lived, over all your trips back", (room) => {
  const map = `
    ######
    #S.P.#
    ######`;
  assert.ok(!room(map, ".".repeat(58) + "rr", "r" + ".".repeat(38)).boom, "60 and 39");
  const r = room(map, ".".repeat(58) + "rr", "r" + ".".repeat(39));
  assert.equal(r.boom, true, "60 and 40, at t=40");
  assert.equal(r.last.t, 40);
});

rule("reach the exit or a portal on the turn you turn 100, and you explode all the same; a turn sooner and you're through", (room) => {
  const exit = "#S.G#", portal = "#S.P#";
  assert.ok(room(exit, ".".repeat(97) + "rr").solved);
  const r = room(exit, ".".repeat(98) + "rr");
  assert.deepEqual([r.boom, r.solved], [true, false]);
  assert.equal(room(portal, ".".repeat(97) + "rr").selves, 2);
  const p = room(portal, ".".repeat(98) + "rr");
  assert.deepEqual([p.boom, p.selves, p.last.sealed[0]], [true, 1, false], "the portal is still there to use");
});
