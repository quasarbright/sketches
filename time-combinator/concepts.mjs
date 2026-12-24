// What each level teaches and what it needs you to know already, so the order never asks for something it hasn't taught.
// Internal: the game never loads this file. SPOILERS: the tricks give solutions away, so don't paste them where Mike sees them.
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
  "timed door": { taught: "head-start", on: has("u") },
  "portal": { taught: "closing-time", on: has("PTUV") },
  "crate": { taught: "paperweight", on: has("cC") },
  "plate": { taught: "paperweight", on: has("pqC") },
  "battery and socket": { taught: "battery", on: has("strAB") },
  "two colors": { taught: "relay", on: has("qEtB⇒⇐⇑⇓U") },
  "belt": { taught: "parcel", on: has("><^v→←↑↓⇒⇐⇑⇓") },
  "powered belt": { taught: "valve", on: has("→←↑↓⇒⇐⇑⇓") },
  "endless battery": { taught: "keepsake-battery", on: ({ meta, map }) => meta.includes("∞") && has("bAB")({ map }) },
  "green socket": { taught: "hand-me-down", on: has("r") },
  "powered portal": { taught: "plug-in", on: has("TUV") },
  "crumbling floor": { taught: "no-way-back", on: has("x") },
  "locker": { taught: "borrow", on: has("J") },
  "two rooms": { taught: "double-vision", on: ({ map }) => map.split("S").length > 2 },
  "three selves": { taught: "two-plates", on: ({ lives }) => lives > 2 },

  // tricks: listed per level in USES
  "a past self holds a plate": { taught: "one-plate" },
  "stay out of your own way": { taught: "threshold" },
  "a past self powers the door": { taught: "battery" },
  "one self does two jobs in a row": { taught: "relay" },
  "a past self has a deadline too": { taught: "last-call" },
  "come back out behind a door": { taught: "airlock" },
  "go through on the turn it opens": { taught: "blink" },
  "a belt makes you faster": { taught: "walkway" },
  "jam a belt": { taught: "logjam" },
  "be the jam yourself": { taught: "brake" },
  "carry a battery back": { taught: "keepsake-battery" },
  "take a battery back out": { taught: "loan-battery" },
  "one battery in two sockets": { taught: "loan-battery" },
  "a past self does something odd for later": { taught: "overcast" },
  "open something for your past self": { taught: "hold-the-door-battery" },
  "stay and wait so your past self can go do something": { taught: "hold-the-door-battery" }, // Mike, 2026-12-24
  "take over from what your past self set up": { taught: "step-aside" },
  "a battery powers the portal it goes into": { taught: "jump-start" },
  "leave the crumbling floor for a past self": { taught: "after-you" },
  "pay the locker back": { taught: "borrow" },
  "a middle self helps the first one, who helps you": { taught: "daisy-chain" },
  "get the two rooms out of step": { taught: "double-vision" },
};

// the tricks each level's solution needs, the ones it teaches included
export const USES = {
  "head-start": [],
  "closing-time": [],
  "paperweight": [],
  "one-plate": ["a past self holds a plate"],
  "stand-in": ["a past self holds a plate"],
  "two-plates": ["a past self holds a plate"],
  "threshold": ["a past self holds a plate", "stay out of your own way"],
  "battery": ["a past self powers the door"],
  "relay": ["a past self holds a plate", "one self does two jobs in a row"],
  "last-call": ["a past self holds a plate", "a past self has a deadline too"],
  "airlock": ["a past self holds a plate", "come back out behind a door"],
  "blink": ["a past self powers the door", "go through on the turn it opens"],
  "low-tide": ["a past self holds a plate", "one self does two jobs in a row", "come back out behind a door"],
  "parcel": [],
  "walkway": ["a belt makes you faster"],
  "logjam": ["jam a belt"],
  "brake": ["jam a belt", "be the jam yourself"],
  "valve": ["a past self holds a plate"],
  "pileup": ["jam a belt", "be the jam yourself"],
  "keepsake-battery": ["carry a battery back"],
  "loan-battery": ["carry a battery back", "take a battery back out", "one battery in two sockets"],
  "handoff": ["a past self powers the door", "one self does two jobs in a row", "take a battery back out"],
  "spare": ["carry a battery back", "take a battery back out", "one battery in two sockets"],
  "jinn-battery": ["carry a battery back", "one battery in two sockets"],
  "overcast": ["a past self has a deadline too", "a past self does something odd for later"],
  "hold-the-door-battery": ["a past self powers the door", "come back out behind a door", "a past self does something odd for later", "open something for your past self", "stay and wait so your past self can go do something"],
  "ballast": ["jam a belt", "be the jam yourself", "carry a battery back"],
  "plug-in": [],
  "step-aside": ["open something for your past self", "stay and wait so your past self can go do something", "take over from what your past self set up"],
  "jump-start": ["carry a battery back", "open something for your past self", "take over from what your past self set up", "a battery powers the portal it goes into"],
  "hand-me-down": ["jam a belt", "be the jam yourself", "carry a battery back", "take a battery back out", "open something for your past self", "take over from what your past self set up", "a battery powers the portal it goes into"],
  "no-way-back": [],
  "after-you": ["leave the crumbling floor for a past self"],
  "load-limit": ["a past self holds a plate", "one self does two jobs in a row", "leave the crumbling floor for a past self"],
  "burned-bridges": ["carry a battery back", "take a battery back out", "one battery in two sockets", "leave the crumbling floor for a past self"],
  "leap-of-faith": ["a past self holds a plate", "a past self does something odd for later", "open something for your past self", "stay and wait so your past self can go do something", "leave the crumbling floor for a past self"],
  "twin-locks-battery": ["carry a battery back", "one battery in two sockets"],
  "ouroboros-battery": ["carry a battery back", "one battery in two sockets"],
  "borrow": ["carry a battery back", "take a battery back out", "pay the locker back"],
  "both-ways": ["take a battery back out", "carry a battery back", "pay the locker back"],
  "all-hands": ["jam a belt", "be the jam yourself", "carry a battery back", "one battery in two sockets"],
  "daisy-chain": ["a past self holds a plate", "a past self does something odd for later", "open something for your past self", "stay and wait so your past self can go do something", "a middle self helps the first one, who helps you"],
  "courier-battery": ["a past self holds a plate", "come back out behind a door", "carry a battery back"],
  "all-hands-locker": ["jam a belt", "be the jam yourself", "carry a battery back", "take a battery back out", "one battery in two sockets", "pay the locker back"],
  "double-vision": ["get the two rooms out of step"],
  "next-door": ["get the two rooms out of step"],
  "second-pair": ["a past self holds a plate", "get the two rooms out of step"],
  "crossed-wires": ["a past self holds a plate", "get the two rooms out of step"],
};

// a level that has to follow one particular level, and why
export const AFTER = {
  "stand-in": { "one-plate": "the same room with a second plate" },
  "two-plates": { "stand-in": "the same room without the crate" },
  "brake": { "logjam": "the same belt with one crate too few" },
  "hand-me-down": { "jump-start": "the same room with one more door" },
  "all-hands": { "ballast": "the same loop of belt and battery, with one more self" },
  "all-hands-locker": { "all-hands": "Mike: the harder one, well after it" },
};

// breaks in today's order that wait on Mike: level, concept. The check fails again once one is fixed, so take it out then
export const OPEN = [
  ["blink", "belt"], // Mike has been asked about moving Blink to right after Parcel (2026-12-24)
];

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
