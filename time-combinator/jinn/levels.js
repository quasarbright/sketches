// The two levels of the locker prototype. J is the locker; the rest of the map key is in engine.js.
export const LEVELS = [
  {
    id: "borrow",
    chapter: "Lockers",
    name: "Borrow",
    map: `
############
#S.....J..s#
#..........#
#.....P..D##
#########G##
############`,
    // walk out with the battery in the socket and you never paid it back. So take it out again and carry it into
    // the portal, and put it in the locker before your past self gets there
    solution: [
      "right right right right right right right right right down wait up down left left left left down".split(" "),
      "up up right right down right wait wait wait down down".split(" "),
    ],
  },
  {
    id: "delivery",
    chapter: "Lockers",
    name: "Delivery",
    map: `
###########
#S....J..t#
#.........#
#.p.......#
####D##v#E#
####....#G#
#####P#####`,
    // whoever stocks the locker comes out behind the teal door, so your past self has to hold that door open for
    // them first, and only then open the locker
    solution: [
      "down down right up up up right right right right right right right down up down down left left down left left down".split(" "),
      "up left up up up up right right down down right right right down down".split(" "),
    ],
  },
];
