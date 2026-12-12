// Starter levels. Map key: # wall  . floor  S start  G goal  P portal  O portal exit
// k key  p plate (doors open while every plate has someone on it)  D door  2-9 lock (opens doors for good
// once someone stands on it holding that many keys).
const rep = (a, n) => Array(n).fill(a);

export const LEVELS = [
  {
    id: "first",
    name: "First loop",
    hint: "The door is open only while someone stands on the plate. Hold it for yourself.",
    map: `
########
#S....p#
#......#
#P....O#
###D####
###G####`,
    solution: [
      [...rep("right", 5), ...rep("wait", 4), "down", "down", ...rep("left", 5)],
      ["left", "left", "left", "wait", "wait", "down", "down"],
    ],
  },
  {
    id: "jinn",
    name: "Jinn",
    hint: "Stand on the lock holding two keys to open the door for good. There's only one key.",
    map: `
##########
#S.......#
#........#
#...2...k#
#P......O#
######D###
######G###`,
    solution: [
      [...rep("right", 7), "down", "down", "grab", "down", ...rep("left", 7)],
      ["up", "grab", ...rep("left", 4), ...rep("wait", 8), "give", "right", "right", "down", "down", "down"],
    ],
  },
  {
    id: "grandfather",
    name: "Grandfather",
    hint: "Your past self needs this key to open the portal door. Steal it first and see what happens.",
    // the lock opens both doors (the portal's and the goal's). Take the key before your past self
    // gets there and it can never reach the portal, so you never came back to take it. The real way
    // out is to wait for your past self to open the doors.
    map: `
###########
#S...k1.DP#
#####O#####
#####.D.G##
###########`,
    solution: [
      ["right", "right", "right", "right", "grab", "right", "right", "right", "right"],
      [...rep("wait", 5), "down", "right", "right", "right"],
    ],
    paradox: [
      ["right", "right", "right", "right", "grab", "right", "right", "right", "right"],
      ["up", "grab", "down", ...rep("wait", 5), "up", "right", "left", "down", "down", "right", "right", "right"],
    ],
  },
  {
    id: "two-plates",
    name: "Two plates",
    hint: "The door opens only while both plates have someone on them.",
    map: `
##########
#S.p..p..#
#........#
#P......O#
####D#####
####G#####`,
    solution: [
      ["right", "right", ...rep("wait", 5), "down", "down", "left", "left"],
      ["up", "up", "left", "left", ...rep("wait", 3), "down", "down", ...rep("left", 5)],
      [...rep("left", 4), "down", "down"],
    ],
  },
  {
    id: "playground",
    name: "Playground",
    hint: "Everything at once. Push your past selves around and see what still settles.",
    map: `
############
#S...#.....#
#.k..#..p..#
#....D.....#
#..2.#...k.#
#P...#....O#
#####D######
#####G######`,
  },
  {
    id: "blank",
    name: "Blank",
    hint: "An empty room to build in. Open the editor.",
    map: `
##########
#S.......#
#........#
#........#
#........#
#P......O#
#####G####`,
  },
];
