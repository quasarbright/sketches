// The levels of the locker prototype. J is the locker; the rest of the map key is in engine.js.
// The locker always fills a doorway that is the only way from your start to the sockets. In an open room your later
// self could shove your past self around it and hand them the battery through a socket, and nobody ever paid it back.
export const LEVELS = [
  {
    id: "borrow",
    chapter: "Lockers",
    name: "Borrow",
    map: `
############
#S.....J..s#
########...#
########PD##
#########G##
############`,
    // walk out with the battery in the socket and you never paid it back. So take it out again and carry it into
    // the portal, and put it in the locker before your past self gets there
    solution: [
      "right right right right right right right right right down up down left left down".split(" "),
      "up up left right right down wait wait down down".split(" "),
    ],
  },
  {
    id: "delivery",
    chapter: "Lockers",
    name: "Delivery",
    map: `
###########
#S....J..t#
#.....#...#
#.p...#...#
####D##v#E#
####....#G#
#####P#####`,
    // whoever stocks the locker comes out behind the teal door, so your past self has to hold that door open for
    // them first, and only then open the locker
    solution: [
      "down down right up up up right right right right right right right down up down down left left down left left down".split(" "),
      "up left up up up up right right right down down right right down down".split(" "),
    ],
  },
  {
    id: "both-ways",
    chapter: "Lockers",
    name: "Both Ways",
    map: `
############
#S..J....DG#
#...#.....##
###c#E##v###
###↓#....###
##q←#s.P####
############`,
    // the battery does two jobs, and yours comes first: from the cellar you power the belt, which carries the crate your past
    // self pushed onto it to the plate, and that lets you out. Then you put the battery in the locker, your past self
    // takes it, and powers the same socket again to open the exit for you
    solution: [
      "right right down down up up wait wait wait wait wait right right right right down right down left left left down up wait wait down up right right down".split(" "),
      "up left left down up down up up up up left right right right right wait wait wait wait wait wait right right".split(" "),
    ],
  },
];
