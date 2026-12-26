// What each level teaches and what it needs you to know already, so the order never asks for something it hasn't taught.
// Internal: only the ?dev level filters (dev.js) load this file, players never do. SPOILERS: the tricks give solutions away, so don't paste them where Mike sees them.
//
//   node time-combinator/tools/check-concepts.mjs           checks the order (engine.test.mjs runs the same check)
//   node time-combinator/tools/check-concepts.mjs --graph   also prints every level with the levels it needs
//
// Adding, moving or changing a level:
// 1. Give it a line in USES: the tricks from CONCEPTS its solution needs, or [] if none. Machines (portals, belts, sockets...)
//    are read from its map, so leave those out.
// 2. If it's the first level to teach something, add that to CONCEPTS with the level's id as `taught`. For a machine, also
//    say in `on` how to see it in a map.
// 3. If it has to follow one particular level for another reason, put that in AFTER with the reason.
// 4. Run the check. If it fails, move the level or teach the thing earlier. OPEN is only for breaks Mike has been asked about.

const has = (chars) => ({ map }) => [...chars].some((c) => map.includes(c));

export const CONCEPTS = {
  // machines: found in the map
  "timed door": { taught: "closing-time", on: has("u") },
  "portal": { taught: "closing-time", on: has("PTUVW") },
  "crate": { taught: "roadblock", on: has("cC][',") },
  "plate": { taught: "paperweight", on: has("pqC") },
  "battery and socket": { taught: "battery", on: has("strAB") },
  "two colors": { taught: "relay", on: has("qEtB⇒⇐⇑⇓U") },
  "belt": { taught: "walkway", on: has("><^v][',→←↑↓⇒⇐⇑⇓") },
  "powered belt": { taught: "valve", on: has("→←↑↓⇒⇐⇑⇓") },
  "endless battery": { taught: "keepsake-battery", on: ({ meta, map }) => meta.includes("∞") && has("bAB")({ map }) },
  "green socket": { taught: "short-circuit", on: has("r") },
  "powered portal": { taught: "plug-in", on: has("TUVW") },
  "crumbling floor": { taught: "no-way-back", on: has("x") },
  "locker": { taught: "borrow", on: has("J") },
  "two rooms": { taught: "double-vision", on: ({ map }) => map.split("S").length > 2 },
  "three selves": { taught: "two-plates", on: ({ lives }) => lives > 2 },

  // tricks: listed per level in USES
  "wait for your future self": { taught: "one-plate" }, // Mike: hold something until the older you is through
  "stay out of your own way": { taught: "let-it-by" },
  "go before your past self shuts the way": { taught: "loading-bay" }, // a crate they push in, and you were past it already
  "push a crate from both sides": { taught: "broom-closet" }, // your past self from one side, you from the one they can't get to
  "a past self powers the door": { taught: "battery" },
  "plan a sequence ahead": { taught: "relay" }, // Mike: one self does two or more jobs, in order, that a later self counts on
  "a past self has a deadline too": { taught: "last-call" },
  "come back out behind a door": { taught: "airlock" },
  "go through on the turn it opens": { taught: "blink" },
  "a belt makes you faster": { taught: "walkway" },
  "brake a belt": { taught: "logjam" },
  "brake a belt with yourself": { taught: "brake" },
  "step off a plate as your past self steps onto it": { taught: "jailbreak" }, // Mike's trick list: on the same turn, so it stays held and its door stays open
  "power your own door": { taught: "short-fuse" }, // the one who puts the battery in is also the one who goes through, which Battery rules out
  "ride a belt round": { taught: "roundabout" }, // a belt that goes in a circle never jams, so there's no braking it
  "push your past self somewhere": { taught: "shove" }, // they couldn't get there on their own
  "let your past self out": { taught: "old-man-jinnkins" }, // they get out, you go round for good
  "carry a battery back": { taught: "keepsake-battery" },
  "take a battery back out": { taught: "loan-battery" },
  "duplicate a battery": { taught: "loan-battery" }, // Mike's "jinn" trick: the same battery in two sockets at once
  "a past self does something odd for later": { taught: "overcast" },
  "open something for your past self": { taught: "hold-the-door-battery" },
  "wait for your past self": { taught: "hold-the-door-battery" }, // Mike: the older you holds something while the younger one goes to do a job
  "a burnt-out portal blocks the way": { taught: "short-circuit" }, // a powered portal is a wall once someone has gone through
  "take over from what your past self set up": { taught: "step-aside" },
  "a battery powers the portal it goes into": { taught: "jump-start" },
  "leave the crumbling floor for a past self": { taught: "after-you" },
  "pay the locker back": { taught: "borrow" },
  "pay the locker back with a different battery": { taught: "changeling" }, // Mike: "you have to return the regular battery for the locker"
  "a middle self helps the first one, who helps you": { taught: "daisy-chain" },
  "a past self takes the crate's place": { taught: "muscle-memory" },
  "leave a battery for your past self to use": { taught: "sprint" }, // they never had one the first time: they only step onto the empty socket
  "make a pit to get rid of crates": { taught: "thin-ice" },
  "get the two rooms out of step": { taught: "double-vision" },
  "make a loop beside the way out": { taught: "strangers" },
  "go into the portal another of you came out of": { taught: "trade-places" },
};

// the tricks each level's solution needs, the ones it teaches included
export const USES = {
  "head-start": [],
  "closing-time": [],
  "roadblock": [],
  "let-it-by": ["stay out of your own way"],
  "paperweight": [],
  "one-plate": ["wait for your future self"],
  "stand-in": ["wait for your future self"],
  "loading-bay": ["go before your past self shuts the way"],
  "tight-squeeze": ["wait for your future self", "stay out of your own way"],
  "back-room": ["wait for your future self", "stay out of your own way"],
  "broom-closet": ["stay out of your own way", "push a crate from both sides"],
  "overtime": ["wait for your future self", "go before your past self shuts the way", "push a crate from both sides"],
  "two-plates": ["wait for your future self"],
  "threshold": ["wait for your future self", "stay out of your own way"],
  "battery": ["a past self powers the door"],
  "relay": ["wait for your future self", "plan a sequence ahead"],
  "last-call": ["wait for your future self", "a past self has a deadline too"],
  "airlock": ["wait for your future self", "come back out behind a door"],
  "low-tide": ["wait for your future self", "plan a sequence ahead", "come back out behind a door"],
  "shut-in": [],
  "parcel": [],
  "blink": ["a past self powers the door", "go through on the turn it opens"],
  "walkway": ["a belt makes you faster"],
  "logjam": ["brake a belt"],
  "brake": ["brake a belt", "brake a belt with yourself", "wait for your future self"],
  "valve": ["wait for your future self", "plan a sequence ahead"],
  "day-pass": ["wait for your future self", "plan a sequence ahead"],
  "jailbreak": ["step off a plate as your past self steps onto it"],
  "pileup": ["brake a belt", "brake a belt with yourself", "wait for your future self"],
  "roundabout": ["ride a belt round"],
  "short-fuse": ["brake a belt", "brake a belt with yourself", "a belt makes you faster", "wait for your future self", "plan a sequence ahead", "power your own door"],
  "shove": ["wait for your past self", "a past self does something odd for later", "step off a plate as your past self steps onto it", "push your past self somewhere"],
  "keepsake-battery": ["carry a battery back"],
  "loan-battery": ["carry a battery back", "take a battery back out", "duplicate a battery", "wait for your future self"],
  "handoff": ["a past self powers the door", "plan a sequence ahead", "take a battery back out", "wait for your future self"],
  "spare": ["carry a battery back", "take a battery back out", "duplicate a battery"],
  "eco-mode": ["carry a battery back", "take a battery back out", "duplicate a battery", "power your own door"],
  "jinn-battery": ["carry a battery back", "duplicate a battery"],
  "overcast": ["a past self has a deadline too", "a past self does something odd for later"],
  "hold-the-door-battery": ["a past self powers the door", "come back out behind a door", "a past self does something odd for later", "open something for your past self", "wait for your past self"],
  "old-man-jinnkins": ["open something for your past self", "wait for your past self", "a past self does something odd for later", "let your past self out"],
  "sprint": ["a past self powers the door", "take a battery back out", "a past self does something odd for later", "leave a battery for your past self to use"],
  "ballast": ["brake a belt", "brake a belt with yourself", "carry a battery back", "wait for your future self", "plan a sequence ahead"],
  "plug-in": [],
  "short-circuit": ["carry a battery back", "a burnt-out portal blocks the way"],
  "step-aside": ["open something for your past self", "wait for your past self", "take over from what your past self set up"],
  "jump-start": ["carry a battery back", "open something for your past self", "take over from what your past self set up", "a battery powers the portal it goes into"],
  "hand-me-down": ["a burnt-out portal blocks the way", "brake a belt", "brake a belt with yourself", "carry a battery back", "take a battery back out", "open something for your past self", "take over from what your past self set up", "a battery powers the portal it goes into", "plan a sequence ahead"],
  "no-way-back": [],
  "thin-ice": ["make a pit to get rid of crates"],
  "storeroom": ["make a pit to get rid of crates"],
  "after-you": ["leave the crumbling floor for a past self"],
  "load-limit": ["wait for your future self", "plan a sequence ahead", "leave the crumbling floor for a past self"],
  "burned-bridges": ["carry a battery back", "take a battery back out", "duplicate a battery", "leave the crumbling floor for a past self"],
  "leap-of-faith": ["wait for your future self", "a past self does something odd for later", "open something for your past self", "wait for your past self", "leave the crumbling floor for a past self"],
  "twin-locks-battery": ["carry a battery back", "duplicate a battery"],
  "ouroboros-battery": ["carry a battery back", "duplicate a battery"],
  "borrow": ["carry a battery back", "take a battery back out", "pay the locker back"],
  "both-ways": ["take a battery back out", "carry a battery back", "pay the locker back", "plan a sequence ahead"],
  "changeling": ["carry a battery back", "take a battery back out", "pay the locker back", "pay the locker back with a different battery"],
  "jinn-twins": ["carry a battery back", "take a battery back out", "pay the locker back", "pay the locker back with a different battery", "wait for your future self", "plan a sequence ahead"],
  "all-hands": ["a burnt-out portal blocks the way", "brake a belt", "brake a belt with yourself", "carry a battery back", "duplicate a battery", "wait for your future self", "plan a sequence ahead"],
  "daisy-chain": ["a burnt-out portal blocks the way", "wait for your future self", "a past self does something odd for later", "open something for your past self", "wait for your past self", "a middle self helps the first one, who helps you"],
  "passing-the-torch": ["a past self does something odd for later", "step off a plate as your past self steps onto it", "push your past self somewhere", "let your past self out"],
  "muscle-memory": ["wait for your future self", "a past self does something odd for later", "take over from what your past self set up", "a past self takes the crate's place"],
  "courier-battery": ["wait for your future self", "come back out behind a door", "carry a battery back"],
  "all-hands-locker": ["a burnt-out portal blocks the way", "brake a belt", "brake a belt with yourself", "carry a battery back", "take a battery back out", "duplicate a battery", "pay the locker back", "wait for your future self", "plan a sequence ahead"],
  "double-vision": ["get the two rooms out of step"],
  "next-door": ["get the two rooms out of step"],
  "second-pair": ["wait for your future self", "get the two rooms out of step"],
  "crossed-wires": ["wait for your future self", "get the two rooms out of step"],
  "strangers": ["make a loop beside the way out"],
  "trade-places": ["make a loop beside the way out", "go into the portal another of you came out of"],
  "third-wheel": ["make a loop beside the way out"],
  "same-room-one-line": [],
  "same-room-one-loop": ["make a loop beside the way out"],
  "same-room-two-loops": ["make a loop beside the way out"],
  "same-room-big-loop": ["make a loop beside the way out", "go into the portal another of you came out of"],
};

// a level that has to follow one particular level, and why
export const AFTER = {
  "stand-in": { "one-plate": "the same room with a second plate" },
  "two-plates": { "stand-in": "the same room without the crate" },
  "brake": { "logjam": "the same belt with one crate too few" },
  "jailbreak": { "threshold": "the same hall with the plate on the way out: waiting there is what fails here" },
  "short-fuse": { "battery": "the door is as far from the socket, and what fails there is what works here" },
  "eco-mode": { "spare": "the same battery trick with less charge" },
  "roundabout": { "logjam": "it looks like one, and what works there doesn't here" },
  "passing-the-torch": { "shove": "the same room with one spot less", "old-man-jinnkins": "the same kind of ending" },
  "hand-me-down": { "jump-start": "the same room with one more door" },
  "storeroom": { "thin-ice": "the same trick, with more crates" },
  "muscle-memory": { "daisy-chain": "Mike: it uses the Daisy Chain trick" },
  "changeling": { "both-ways": "Mike: lockers come first, then paying one back with another battery" },
  "jinn-twins": { "changeling": "Mike: the easier one, with one locker, first" },
  "all-hands": { "ballast": "the same loop of belt and battery, with one more self" },
  "all-hands-locker": { "all-hands": "Mike: the harder one, well after it" },
};

// Tricks the rules allow that no level needs yet (found 2026-12-24 with tools/mine.cpp), so not in CONCEPTS:
// - with a battery in your hands you walk over a full socket without taking its battery (map: #b..S.xADG#). A playtester found that
//   too easy to win by accident: it wants a room where grabbing the spare battery isn't what you'd do anyway
// - a battery lying on the floor stops a crate on a belt, until somebody picks it up. Easy to force, but players may never notice it
// - power a belt so it carries your past self somewhere else than the first time (Muscle Memory does it with a crate)
// - stand on a belt to hold a crate back
// - a used portal is floor, also for a crate, which can't go over one before (Shut In needed that until its portal went)
// Pairs of machines no level puts together yet: belts with crumbling floor, and a locker, powered portal, powered belt or
// green socket with crumbling floor

// breaks in today's order that wait on Mike: level, concept. The check fails again once one is fixed, so take it out then
export const OPEN = [];

// every problem with an order of levels, as sentences. An empty list is good
export function problems(levels, { concepts = CONCEPTS, uses = USES, after = AFTER, open = OPEN } = {}) {
  const at = new Map(levels.map((l, i) => [l.id, i])), out = [], name = (id) => levels[at.get(id)].name, hit = new Set();
  for (const [c, { taught }] of Object.entries(concepts)) if (!at.has(taught)) out.push(`"${c}" is taught by "${taught}", which isn't a level`);
  for (const id of [...Object.keys(uses), ...Object.keys(after)]) if (!at.has(id)) out.push(`"${id}" has an entry but isn't a level`);
  for (const l of levels) {
    if (!uses[l.id]) { out.push(`${l.name} ("${l.id}") has no entry in USES`); continue; }
    const needs = conceptsOf(l, { concepts, uses });
    for (const c of needs) {
      const k = concepts[c];
      if (!k) { out.push(`${l.name} uses "${c}", which isn't in CONCEPTS`); continue; }
      if (!at.has(k.taught) || at.get(k.taught) <= at.get(l.id)) continue;
      if (open.some(([a, b]) => a === l.id && b === c)) hit.add(l.id + c);
      else out.push(`${l.name} needs "${c}", but ${name(k.taught)} teaches it later`);
    }
    for (const u of uses[l.id]) if (concepts[u]?.on) out.push(`${l.name} lists "${u}", which is read from the map: leave it out`);
    for (const [c, k] of Object.entries(concepts)) if (k.taught === l.id && !needs.includes(c)) out.push(`${l.name} is down as teaching "${c}" but doesn't use it`);
    for (const [b, why] of Object.entries(after[l.id] ?? {})) {
      if (!at.has(b)) out.push(`${l.name} has to follow "${b}", which isn't a level`);
      else if (at.get(b) > at.get(l.id)) out.push(`${l.name} has to follow ${name(b)} (${why})`);
    }
  }
  for (const [id, c] of open) if (!hit.has(id + c)) out.push(`OPEN lists "${id}" needing "${c}" too early, but that's fixed: take it out`);
  return out;
}

// a device is a thing in the room; the rest are about how you think
export const isDevice = (c) => !!CONCEPTS[c]?.on && c !== "three selves" && c !== "two colors";

export function conceptsOf(l, { concepts = CONCEPTS, uses = USES } = {}) {
  const rows = l.map.split("\n"), look = { map: rows.filter((r) => !r.startsWith("@")).join("\n"), meta: rows.filter((r) => r.startsWith("@")).join(" "), lives: l.solution?.length ?? 1 };
  return [...Object.keys(concepts).filter((c) => concepts[c].on?.(look)), ...(uses[l.id] ?? [])];
}

// the graph: for each level, the levels it needs and what for
export function graph(levels) {
  return levels.map((l) => {
    const needs = {};
    for (const c of conceptsOf(l)) if (CONCEPTS[c] && CONCEPTS[c].taught !== l.id) (needs[CONCEPTS[c].taught] ??= []).push(c);
    for (const [b, why] of Object.entries(AFTER[l.id] ?? {})) (needs[b] ??= []).push(why);
    return { id: l.id, name: l.name, chapter: l.chapter, teaches: Object.keys(CONCEPTS).filter((c) => CONCEPTS[c].taught === l.id), needs };
  });
}
