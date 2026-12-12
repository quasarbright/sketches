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
    hint: "Stand on the lock holding two keys to open the door for good. There's only one key. Walk onto keys to pick them up; drop puts one down.",
    map: `
##########
#S.......#
#........#
#...2...k#
#P......O#
######D###
######G###`,
    solution: [
      [...rep("right", 7), "down", "down", "down", ...rep("left", 7)],
      ["up", ...rep("left", 4), "down", "drop", "right", "right", "down", "down"],
    ],
  },
  {
    id: "two-plates",
    name: "Two plates",
    hint: "The door opens only while both plates have someone on them. Each portal works once, and its number shows which exit it leads to.",
    // three stretches of you: one per plate, one to walk through. Portals are single use, so it takes two
    map: `
##########
#S.p..p.P#
#........#
#P.O..O..#
####D#####
####G#####`,
    solution: [
      ["right", "right", ...rep("wait", 10), ...rep("right", 5)],
      ["up", "right", "right", "right", "up", ...rep("wait", 6), "down", "down", ...rep("left", 5)],
      ["left", "left", "wait", "wait", "wait", "down", "down"],
    ],
  },
  {
    id: "battery",
    name: "Battery",
    hint: "A battery in the socket opens the doors for a few turns, then it's used up. The battery and the socket are in different rooms.",
    // carry the battery back through the portal and burn it in the socket. Your past self still
    // picks up the original, which is the one you're holding.
    map: `
###########
#S....#...#
#.....#.s.#
#b...P#O..#
#######D###
#######G###`,
    solution: [
      ["down", "down", "right", "right", "right", "right"],
      ["up", "right", "left", "down", "down", "down"],
    ],
  },
  {
    id: "shove",
    name: "Shove",
    hint: "Your past self walks right past the plate. Give it a shove. Bumping a wall wastes a press, which can put it back on its way.",
    // push your past self onto the plate from the side. Its next presses bump the pocket's wall, so it
    // holds the plate while you reach the door, then its "left" (a bump the first time round) puts it
    // back in the corridor, and the extra "down"s it pressed into the floor make up the difference
    map: `
########
####S###
####.###
##O..p##
####.###
####.DG#
#P...###
########`,
    solution: [
      [...rep("down", 4), "left", ...rep("down", 3), ...rep("left", 3)],
      ["right", "right", "down", "down", "right", "right"],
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
