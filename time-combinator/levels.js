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
    hint: "The door opens for good once both locks hold a key, and there's only one key. You hold one key at most: walk onto a key to take it, onto an empty lock to put it in, onto a full lock to take it back out.",
    map: `
##########
#S.......#
#........#
#..1.1..k#
#P......O#
######D###
######G###`,
    // before the portal: wait, cross the left lock empty-handed, fetch the key, go round the locks
    // into the portal. After: you come out with that key. Put it in the right lock, fetch the level's
    // key before your past self gets there, put it in the left lock: the door opens for good. Your
    // past self finds the key gone, takes the key back out of the left lock and carries it into the
    // portal, so you had it. The key in your hands never came from anywhere.
    solution: [
      [...rep("wait", 10), "right", "right", "down", "down", ...rep("right", 5), "down", ...rep("left", 7)],
      ["left", "left", "left", "up", "right", "right", "right", ...rep("left", 5), "down", "right", "right", "right", "down", "down"],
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
    hint: "A battery in the socket opens the doors for 4 turns, then it's used up. The socket is too far from the door to make it in time.",
    // one battery, and the door is 6 steps from the socket: whoever powers the socket can't reach the
    // door in time. So your past self powers it while you wait at the door.
    map: `
############
#S.b......s#
#P....O....#
######D#####
######G#####`,
    solution: [
      [...rep("right", 9), "down", ...rep("left", 9)],
      [...rep("wait", 9), "down", "down"],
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
