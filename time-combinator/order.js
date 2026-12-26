// A new order for the levels, waiting for Mike (from Ryan's playtest, 2026-12-26): ?order=new shows the level list and the numbers
// this way, everyone else still gets levels.js. Once Mike has settled it, put levels.js in this order and delete this file.
// engine.test.mjs checks it. No tricks in the words here, Mike hasn't solved every level.
export const NEW_ORDER = [
  ["Echoes", "one trip back, one idea at a time", ["head-start", "closing-time", "roadblock", "let-it-by", "paperweight", "one-plate", "stand-in", "threshold", "battery", "jailbreak"]],
  ["Helpers", "a younger self with more to do, or more than one of them", ["low-tide", "two-plates", "last-call", "relay", "tight-squeeze", "airlock", "back-room"]],
  ["Currents", "belts", ["walkway", "parcel", "logjam", "brake", "valve", "blink", "pileup", "roundabout"]],
  ["Heavy Lifting", "new: the crate puzzles together", ["shut-in", "broom-closet", "overcast", "overtime"]],
  ["Heirlooms", "carrying batteries back in time", ["keepsake-battery", "loan-battery", "handoff", "spare", "eco-mode", "jinn-battery", "short-fuse", "ballast", "hold-the-door-battery", "old-man-jinnkins"]],
  ["Live Wires", "portals that need power, same as now", ["plug-in", "short-circuit", "step-aside", "jump-start", "hand-me-down"]],
  ["Cracks", "crumbling floor, same as now", ["no-way-back", "thin-ice", "after-you", "load-limit", "storeroom", "burned-bridges", "leap-of-faith"]],
  ["Paradoxes", "the hardest ones", ["twin-locks-battery", "ouroboros-battery", "borrow", "both-ways", "changeling", "jinn-twins", "courier-battery", "all-hands", "daisy-chain", "muscle-memory", "sprint", "shove", "passing-the-torch", "all-hands-locker"]],
];
// levels that would go
export const CUT = ["loading-bay", "day-pass"];
// what another level teaches first, in this order
export const NEW_TEACHERS = { "two colors": "low-tide", "plan a sequence ahead": "low-tide", "come back out behind a door": "low-tide", "go before your past self shuts the way": "overtime", "power your own door": "eco-mode" };

export const reordered = (levels) => {
  const where = {}, seen = {};
  const chapters = [...new Set(levels.map((l) => l.chapter))];
  for (const l of levels) where[l.id] = `${chapters.indexOf(l.chapter) + 1}-${(seen[l.chapter] = (seen[l.chapter] ?? 0) + 1)}`;
  return NEW_ORDER.flatMap(([chapter, about, ids]) => ids.map((id) => ({ ...levels.find((l) => l.id === id), chapter, about, was: where[id] })));
};
