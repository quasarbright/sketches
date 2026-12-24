// Two rooms side by side, one set of presses for both. Shelved (Mike, 2026-12-23: "maybe come back to them later"), so they
// aren't in the game: add ?doubles to its address to play them, as its last chapter. To bring them back for good, put
// them at the end of LEVELS in levels.js. The rules (engine.js, `sides`), the opening (split.js) and the lights on the
// exits (exit.js, pairLights) are all still in place, and the tests and split.check.cjs still cover them
export const DOUBLES = [
  {
    id: "double-vision",
    chapter: "Doubles",
    name: "Double Vision",
    splits: true,
    map: `
############
#....##..#.#
#..#G##..#G#
#...###....#
#S...##S...#
############`,
    // Two rooms at once (Mike): your presses move a robot in each, and the exits only take you when both of you are on one
    // on the same turn. The rooms are one wall and one gap apart, so a way through one isn't a way through the other:
    // you get out of step by walking into a wall in one of them. Splits in two when it opens (split.js)
    solution: [
      ["up", "right", "right", "right", "up", "left", "up", "up", "right", "right", "down"],
    ],
  },
  {
    id: "next-door",
    chapter: "Doubles",
    name: "Next Door",
    map: `
############
#.G.S##...S#
#....##....#
#....###...#
#p...##GD..#
############`,
    // the plate is in one room and its door in the other. The door has to shut behind the one on the exit, whose walls
    // then hold them there while the other walks over
    solution: [
      ["down", "down", "down", "left", "left", "left", "left", "up", "up", "up", "right"],
    ],
  },
  {
    id: "second-pair",
    chapter: "Doubles",
    name: "Second Pair",
    map: `
############
#..#G##..#G#
#...D##..#E#
#P..S##P.#S#
#p#..##q...#
############`,
    // a portal in each room, and it's the same rule: both of you or neither. On the left the only way to the plate is
    // over the portal, so the other one has to be somewhere else as you cross it. Both stretches need you out of step
    solution: [
      ["down", "left", "up", "left", "left", "up", "down", "down", "down", "up"],
      ["up", "right", "right", "down", "down", "right", "right", "up", "up", "up"],
    ],
  },
  {
    id: "crossed-wires",
    chapter: "Doubles",
    name: "Crossed Wires",
    map: `
############
#G#..##G##.#
#E...##D...#
#p#..##q#..#
#P.S.##P.S.#
############`,
    // each room's plate opens the other room's door, and both stretches need you out of step
    solution: [
      ["up", "up", "up", "down", "down", "left", "left", "up", "left", "left", "down", "down"],
      ["down", "right", "right", "right", "up", "up", "left", "left", "left", "up", "left", "up"],
    ],
  },
];
