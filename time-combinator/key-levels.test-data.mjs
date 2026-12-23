// The seven key levels that were in the game until 2026-12-23. Keys still have to work in levels people saved or shared
const rep = (a, n) => Array(n).fill(a);
export const KEY_LEVELS = [
  {
    id: "keepsake",
    chapter: "Heirlooms",
    name: "Keepsake",
    map: `
###########
#S......k##
#.####u####
#.....F1.DG
#P#########
###########
@ 8`,
    // the key is far away and the gate shuts early. Carry the key into the portal: you come out at
    // t=0 still holding it, in time to reach the lock
    solution: [
      [...rep("right", 7), ...rep("left", 7), "down", "down", "down"],
      ["up", ...rep("right", 9)],
    ],
  },
  {
    id: "loan",
    chapter: "Heirlooms",
    name: "Loan",
    map: `
##########
#S.L....P#
#######..#
#GD1.....#
##########`,
    // two locks, one key, and the key is already in one of them. Take it out and carry it back, then put it
    // in the other lock before your past self gets to the first: it has to wait for you
    solution: [
      ["right", ...rep("wait", 7), ...rep("right", 6)],
      ["down", "down", ...rep("left", 7)],
    ],
  },
  {
    id: "hold-the-door",
    chapter: "Heirlooms",
    name: "Hold the Door",
    map: `
#######
#S.Dk2#
#P#####
#pEG###
#######`,
    // the plate is down past the portal, so only you (after the jump back) can hold the teal door.
    // Your past self has to walk into the shut door on faith, fetch the key and latch the exit for you
    solution: [
      ["right", "right", "right", "right", "left", "left", "left", "left", "down"],
      ["down", ...rep("wait", 7), "right", "right"],
    ],
  },
  {
    id: "twin-locks",
    chapter: "Paradoxes",
    name: "Twin Locks",
    map: `
##########
#S.......#
#........#
#..1.1..k#
#P.......#
######D###
######G###`,
    // two locks, one key. Come back out holding the key and put it in one lock while your past self
    // is still fetching that same key for the other: for a moment the one key is in both. Once the
    // door has latched, your past self takes a key back out and carries it into the portal
    solution: [
      [...rep("right", 7), "down", "down", ...rep("left", 4), "right", "down", ...rep("left", 4)],
      ["right", "right", "up", "down", "right", "right", "right", ...rep("wait", 5), "down", "down"],
    ],
  },
  {
    id: "jinn",
    chapter: "Paradoxes",
    name: "Jinn",
    map: `
#############
#S..........#
###########.#
####1.k.1...#
######P#D####
#######uF####
########G####
@ 11`,
    // the locks have to latch early, before the gate shuts, and you're the only one near them in
    // time. So you fill both: the key you came back with, then the level's key before your past self
    // gets to it. Your past self finds the second lock full, takes that key and carries it in, so
    // the key you came back with was never made by anyone
    solution: [
      [...rep("right", 10), "down", "down", ...rep("left", 5), "down"],
      ["up", "left", "left", "right", "right", "right", "right", "down", "down", "down"],
    ],
  },
  {
    id: "ouroboros",
    chapter: "Paradoxes",
    name: "Ouroboros",
    map: `
#############
#S.....k....#
#...........#
#..1..1..1..#
#P.........P#
######D######
######G######`,
    // three locks, one key, two trips back: for a moment the same key is in all three. Each of your
    // past selves takes a key back out once the door has latched, and carries it into its portal
    solution: [
      [...rep("right", 8), "down", "down", "down", "up", "down", ...rep("left", 8)],
      ["up", "right", "right", "up", ...rep("wait", 6), "down", "up", ...rep("right", 8), "down", "down"],
      [...rep("left", 5), "up", ...rep("wait", 4), "down", "down", "down"],
    ],
  },
  {
    id: "courier",
    chapter: "Paradoxes",
    name: "Courier",
    map: `
############
#S.....D..k#
#.#p####.###
#P######.u##
#######P.F2#
##########E#
##########G#
@ 4`,
    // three stretches of you. The first holds the plate so the second can fetch the key and carry it
    // into the far portal; the third comes out of that portal at t=0 holding it, in time to beat the gate
    solution: [
      ["right", "right", "down", ...rep("wait", 6), "up", "left", "left", "down", "down"],
      ["up", "up", ...rep("right", 9), "left", "left", "down", "down", "down", "left"],
      ["right", "right", "right", "down", "down"],
    ],
  },
];
