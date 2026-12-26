// Levels that ask for a timeline of another shape (Mike, 2026-12-26: "spawn maps to exit and portal maps to portal ... we can also
// imagine different topologies where there could be larger cycles"). Every life starts at the start or comes out of a portal, and ends
// at the exit or in a portal. An ordinary solve is one chain; here some of you only ever go round. The "~" line says which shape
// counts, see shapeOf in engine.js. They're not in the game yet: ?shapes in the address adds them as its last chapter, and so does
// opening one of them by its own address
export const SHAPES = [
  {
    id: "strangers",
    chapter: "Shapes",
    name: "Strangers",
    map: `
######
#G####
#DS###
##PPp#
######
~ 0 1 1`,
    // three of you, and none is ever another one. There's no ordinary way out of this room at all (searched)
    solution: ["LUD", "UDR", "RUL"],
  },
  {
    id: "trade-places",
    chapter: "Shapes",
    name: "Trade Places",
    map: `
######
#G####
#DS###
##PPp#
######
~ 0 2`,
    solution: ["LUD", "R", "ULL"],
  },
  {
    id: "third-wheel",
    chapter: "Shapes",
    name: "Third Wheel",
    map: `
######
###S##
#GDP##
##pP##
######
~ 1 1`,
    solution: ["UD", "LL", "LR"],
  },
  {
    id: "same-room-one-line",
    chapter: "Shapes",
    name: "Same Room, One Line",
    map: `
######
###DG#
#PPp##
##.S##
######
~ 2`,
    // the same room for every shape there is with two portals, this one is the ordinary one
    solution: ["UL", "UDDURLL", "UURRUR"],
  },
  {
    id: "same-room-one-loop",
    chapter: "Shapes",
    name: "Same Room, One Loop",
    map: `
######
###DG#
#PPp##
##.S##
######
~ 1 1`,
    solution: ["UL", "UDUUURLL", "UUURRLUL"],
  },
  {
    id: "same-room-big-loop",
    chapter: "Shapes",
    name: "Same Room, Big Loop",
    map: `
######
###DG#
#PPp##
##.S##
######
~ 0 2`,
    solution: ["UDLRURL", "DRDRULL", "UURUR"],
  },
  {
    id: "same-room-two-loops",
    chapter: "Shapes",
    name: "Same Room, Two Loops",
    map: `
######
###DG#
#PPp##
##.S##
######
~ 0 1 1`,
    solution: ["UDLLRUL", "DRRULUL", "UURRURL"],
  },
];
const PRESS = { U: "up", D: "down", L: "left", R: "right", W: "wait" };
for (const l of SHAPES) l.solution = l.solution.map((t) => [...t].map((a) => PRESS[a]));
