// The harder All Hands. `r` is the green socket; the rest of the map key is in engine.js.
const rep = (a, n) => Array(n).fill(a);
export const LEVELS = [
  {
    id: "all-hands-3",
    chapter: "Paradoxes",
    name: "All Hands",
    map: `
###########
#P.S....sP#
##.####t#.#
#<<DEFG##.#
#.#######.#
#b>>.r....#
###########
@ ∞`,
    // Most Hands with a third door. The first of you still jams the belt, but the new belt along the bottom is one way,
    // so the battery can't go in the green socket until after that: the last of you waits between the doors for it.
    // A complete search found no way with two selves, and none with green powered before you're in the first door
    solution: [
      ["left", "down", "down", ...rep("wait", 15), "down", "down", ...rep("right", 3), "wait", "wait", "wait", "left", ...rep("right", 5), ...rep("up", 4)],
      ["left", ...rep("wait", 16), "left", "right", ...rep("left", 7)],
      ["wait", "wait", ...rep("right", 6), "down", "up", ...rep("left", 5), "down", "down", "right", "right", ...rep("wait", 5), "right", "right"],
    ],
  },
];
