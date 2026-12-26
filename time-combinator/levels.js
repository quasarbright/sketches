// The levels, in order. Map key (engine.js parseLevel has the full list):
//   # wall  . floor  S start  G goal  P portal (back to t=0 on the same tile, once)
//   Y exit for your younger self: they get out, and you go back into the portal
//   T/U/V portal that needs teal/blue/green power to go in
//   b battery  c crate  C crate on a plate  g gate (shut turns on the "@" line)
//   x crumbling floor (holds one self or crate, once)   ] [ ' , a belt (> < ^ v) with a crate already on it
//   p/q plate  D/E door  s/t socket (teal/blue: each opens only doors of its own color)
// Keys and locks (k, 1, 2) are out of the game (Mike, 2026-12-23: batteries that never run out do the same), but the engine
// still plays them, for levels people saved or shared before. Those seven levels were the versions before the ones with
// -battery in their id, which keep that id so solves stay with them.
// Every level has an intended solution, one tape per stretch of your life. tools/check-levels.mjs
// checks it works, that one fewer trip back can't do it, and that every helper is needed.
const rep = (a, n) => Array(n).fill(a);

export const LEVELS = [
  {
    id: "head-start",
    chapter: "Echoes",
    name: "Head Start",
    map: `
##############
#......S....G#
#########.####
#########.####
##############`,
    // just a walk to the exit (Mike): Closing Time's room, starting halfway, with no door yet. The empty side branch is where
    // the portal goes in the next level
    solution: [
      [...rep("right", 5)],
    ],
  },
  {
    id: "closing-time",
    chapter: "Echoes",
    name: "Closing Time",
    map: `
###########u##
#S.........FG#
#########.####
#########P####
##############
@ 8`,
    // the gate shuts at t=8, before you can walk there, with three turns to spare for whoever comes out of the portal. The portal down the side branch sends you
    // back to t=0 close enough to make it
    solution: [
      [...rep("right", 8), "down", "down"],
      ["up", "up", "right", "right", "right"],
    ],
  },
  {
    id: "roadblock",
    chapter: "Echoes",
    name: "Roadblock",
    map: `
#############
#........####
#.######.#u##
#.#####..cF.#
#.#####.#G#.#
#S#####.###.#
#######....P#
#############
@ 8`,
    // what a paradox is (Mike): there's no way to do this one without it, and you get to the exit. Mike: "make it more forced, fewer
    // decisions to be made". So it's one hall to the portal and one way on from there. The only way out is to push the crate into the
    // hall. The door behind the crate has shut long before anyone can come by on the other side, so there's nothing to try there, nor
    // can you wait for your past self. A level with `paradox` instead of `solution` is done once you've got to the exit that way
    paradox: [
      [...rep("up", 4), ...rep("right", 7), "down", "down", "left", ...rep("down", 3), ...rep("right", 4)],
      [...rep("up", 3), "left", "left", "down"],
    ],
  },
  {
    id: "let-it-by",
    chapter: "Echoes",
    name: "Detour",
    map: `
#############
#........####
#.#####..#u##
#.#####..cF.#
#.#####.#G#.#
#S#####.###.#
#######....P#
#############
@ 8`,
    // Roadblock with one piece of wall gone (Mike: "in the next level, you can add something that makes it possible and tell them how
    // to avoid it"), so your past self can go around the spot where the crate ends up. The walk and the trip after the portal stay the
    // same: with a second hall along the bottom it felt "like a totally different level" (Mike)
    solution: [
      [...rep("up", 4), ...rep("right", 6), ...rep("down", 5), ...rep("right", 4)],
      [...rep("up", 3), "left", "left", "down"],
    ],
  },
  {
    id: "paperweight",
    chapter: "Echoes",
    name: "Paperweight",
    map: `
##########
#S.pc....#
#........#
#........#
####D#####
####G#####`,
    // the room of the next three levels, with no portal yet (Mike): the plate only opens the door
    // while something's on it, so go round the crate and push it left onto the plate
    solution: [
      ["down", ...rep("right", 4), "up", "left", ...rep("down", 4)],
    ],
  },
  {
    id: "one-plate",
    chapter: "Echoes",
    name: "One Plate",
    // the room of Stand-in and Two Plates, with one plate and one portal (Mike): your past self holds
    // the plate long enough for you to walk out, then goes back into the portal
    map: `
##########
#S.p.....#
#........#
#P.......#
####D#####
####G#####`,
    solution: [
      ["right", "right", ...rep("wait", 4), "down", "down", "left", "left"],
      [...rep("right", 3), "down", "down"],
    ],
  },
  {
    id: "stand-in",
    chapter: "Echoes",
    name: "Stand-in",
    map: `
##########
#S.pc.p..#
#........#
#P.......#
####D#####
####G#####`,
    // two plates and only one trip back, with the crate where Paperweight has it (Mike): it holds one
    // plate, your past self holds the other
    solution: [
      [...rep("right", 4), "left", "left", "wait", "wait", "down", "down", "left", "left"],
      [...rep("right", 3), ...rep("wait", 3), "down", "down"],
    ],
  },
  {
    id: "loading-bay",
    chapter: "Echoes",
    name: "Loading Bay",
    map: `
########
#GD...##
####.c##
#..c.p##
#.##Pp##
#.######
#....S##
########`,
    // both crates go down the same shaft. You can only get in by pushing the near one into it, which shuts the far one out. But
    // you come out of the portal before that: load the far crate first, then get out and let your past self bring the near one
    solution: [
      ["up", ...rep("left", 4), ...rep("up", 3), ...rep("right", 3), "down"],
      [...rep("up", 3), "right", "down", "down", "up", "up", "left", "left", "wait", "left", "left"],
    ],
  },
  {
    id: "tight-squeeze",
    chapter: "Echoes",
    name: "Tight Squeeze",
    map: `
########
#S#.####
#.p...P#
#D######
#G######
########`,
    // one plate, and it's in the only way out. The older you has to get past first: step into the bay, let yourself by, go back
    // onto the plate, then to the portal. No crate
    solution: [
      ["down", "right", "right", "up", "wait", "down", "left", ...rep("right", 4)],
      ["wait", ...rep("left", 5), "down", "down"],
    ],
  },
  {
    id: "back-room",
    chapter: "Echoes",
    name: "Corner Office",
    map: `
########
##S#...#
##.pc..#
##D#...#
##G#p###
####P###
########`,
    // the crate has to be pushed onto the plate in the doorway from inside, which shuts you in, and the other plate is inside too.
    // The older you slips out between your past self pushing the crate in and pushing it back
    solution: [
      ["down", "right", "right", "up", "right", "right", "down", "left", "left", "down", "down", "wait", "down"],
      ["up", "up", "wait", "up", "left", "left", ...rep("wait", 5), "down", "down"],
    ],
  },
  {
    id: "broom-closet",
    chapter: "Echoes",
    name: "Broom Closet",
    map: `
######
##.###
#G.c.#
##.cS#
###P##
######`,
    // no plates. The left crate has to go up into the nook, from below, and you can only get below it from the portal's side, once
    // your past self has pushed it there and gone out of the way
    solution: [
      ["up", "left", "right", "down", "left", "down"],
      ["wait", "wait", "up", "left", "up", "left"],
    ],
  },
  {
    id: "overtime",
    chapter: "Echoes",
    name: "Overtime",
    map: `
##########
#####p####
###....DG#
#S##..####
#.##c.pP##
#......###
##########`,
    // your past self has to hold the plate next to the portal, so the crate has to go on the top one. That takes a push from below (your
    // past self, who shuts the way up with it), one from the left (the older you, who went up there first), and one more from below
    solution: [
      ["down", "down", ...rep("right", 3), "up", "up", "right", "down", "right", ...rep("wait", 3), "right"],
      ["left", "left", "up", "up", "left", "left", "wait", "right", "down", "right", "up", ...rep("right", 3)],
    ],
  },
  {
    id: "two-plates",
    chapter: "Echoes",
    name: "Two Plates",
    // three stretches of you: one per plate, one to walk through. Portals are single use, so it takes two
    map: `
##########
#S.p..p..#
#........#
#P...P...#
####D#####
####G#####`,
    solution: [
      ["right", "right", "wait", "wait", "down", "down", "right", "right"],
      ["up", "up", "right", "wait", ...rep("left", 5), "down", "down"],
      ["right", "right", "right", "down", "down"],
    ],
  },
  {
    id: "threshold",
    chapter: "Echoes",
    name: "Threshold",
    map: `
############
#.....S..DG#
#P#####p####
############`,
    // the plate is by the door and the portal is down a long hallway, one tile wide. Your past self has
    // to hold the plate until you've walked the whole hallway: leave any sooner and the two of you
    // meet in the middle, and neither can get by
    solution: [
      ["right", "down", ...rep("wait", 7), "up", ...rep("left", 6), "down"],
      ["up", ...rep("right", 9)],
    ],
  },
  {
    id: "battery",
    chapter: "Echoes",
    name: "Battery",
    // one battery, and the door is 4 steps from the socket: whoever powers it reaches the doorway just
    // as the door shuts and is crushed. So your past self powers it and you, already back near the
    // door, walk through
    map: `
########
#Sbs...#
#......#
#####DP#
#####G##`,
    solution: [
      [...rep("right", 5), "down", "down"],
      ["up", "left", "down", "down"],
    ],
  },
  {
    id: "relay",
    chapter: "Helpers",
    name: "Relay",
    map: `
##########
#S.p...q.#
#........#
#P########
#.D.E.G###
##########`,
    // one past self holds the teal plate while you go through the teal door, then walks over and
    // holds the blue plate for the blue door
    solution: [
      ["right", "right", ...rep("wait", 3), "right", "right", "right", "right", ...rep("wait", 3), "down", ...rep("left", 6), "down"],
      ["down", "wait", "right", "right", ...rep("wait", 3), "right", "right", "right", "right"],
    ],
  },
  {
    id: "last-call",
    chapter: "Helpers",
    name: "Last Call",
    map: `
#######u##
#S.p...F.#
########.#
#G..D...P#
##########
@ 13`,
    // your past self holds the plate, but has to be through the gate by t=13 to reach the portal. So
    // you go for the door straight away, and your past self leaves the plate once you're through. They can
    // wait there for two to six turns (Mike: less tight. At t=10 it was two or three)
    solution: [
      ["right", "right", "wait", "wait", ...rep("right", 5), "down", "down"],
      [...rep("left", 7)],
    ],
  },
  {
    id: "airlock",
    chapter: "Helpers",
    name: "Airlock",
    map: `
###########
#S.p......#
#.........#
#P###D#####
####...q###
####P#E####
######G####`,
    // three stretches of you. The first holds the teal plate so the second can get into the airlock;
    // the second holds the blue plate inside it, then takes the inner portal; the third comes out
    // of that portal inside the airlock at t=0 and leaves through the blue door
    solution: [
      ["right", "right", ...rep("wait", 5), "left", "left", "down", "down"],
      ["up", ...rep("right", 4), "down", "down", "right", "right", ...rep("wait", 4), "left", "left", "left", "down"],
      ["up", ...rep("wait", 8), "right", "right", "down", "down"],
    ],
  },
  {
    id: "low-tide",
    chapter: "Helpers",
    name: "Low Tide",
    map: `
########
#PE.D.G#
###E####
###.Cq##
###..S##
########`,
    // Mark's level, at the end of Helpers because Mike found it easy: one portal, a crate and two doors
    solution: [
      ["up", "wait", "down", "left", "left", "up", "right", "left", "up", "up", "left", "left"],
      ["wait", ...rep("right", 5)],
    ],
  },
  {
    id: "shut-in",
    chapter: "Helpers",
    name: "Shut In",
    map: `
#########
#..###GD#
#.c####S#
#..#....#
#..p...##
#########`,
    // the crate that opens the door also walls you in. So push it right over the plate and out the other side, follow it,
    // and push it back in from outside. It had a portal, which only stood in the way (Mike). Complete search: the shortest
    // way is these 32 moves, and without the last floor tile on the right, where the crate turns around, there's none
    solution: [
      "down left down left left left left up left up up right down down left down right right right up right right down left left up right right right up up left".split(" "),
    ],
  },
  {
    id: "walkway",
    chapter: "Currents",
    name: "Walkway",
    map: `
##########u##
#S........FG#
#.########.##
#>>>>>>>>>^##
#############
#]>>>>>>>>v##
#^<<<<<<<<<##
#############
@ 9`,
    // the straight path reaches the gate a turn late. Walking along the belt moves you two tiles a
    // turn, so the longer way round is faster. The first level with a belt (Mike), so a crate you can't get to rides
    // round below, to show what one does
    solution: [
      ["down", "down", ...rep("right", 4), "up", "up", "right"],
    ],
  },
  {
    id: "parcel",
    chapter: "Currents",
    name: "Parcel",
    map: `
######
#S.cv#
#.##v#
#D##p#
#G####
######`,
    // no portal: push the crate onto the belt and it carries it down onto the plate, where you could never
    // push it yourself. Ride the belt yourself and you're stuck on the plate. Just the two belts (Mike)
    solution: [
      "right right left left down down down".split(" "),
    ],
  },
  {
    id: "blink",
    chapter: "Currents",
    name: "Blink",
    map: `
##########
#S.c.q..s#
#........#
##v####E##
##P.DG#b##
##########
@ 1`,
    // the battery lasts one turn, so the door is open for a single moment: walk into it on the very turn
    // your past self powers it. The crate holds the blue door while you fetch the battery (the belt is
    // one way, so you can't come back up to hold it yourself)
    solution: [
      [...rep("right", 3), "down", ...rep("right", 3), "down", "down", ...rep("up", 3), "right", "down", ...rep("left", 6), "down", "down"],
      ["right", ...rep("wait", 11), "right", "right"],
    ],
  },
  {
    id: "logjam",
    chapter: "Currents",
    name: "Logjam",
    map: `
#########
#S......#
##cc#####
#<<<G####
#########`,
    // the belt carries you away from the flag unless both tiles behind you are jammed, so both crates have
    // to go on it. Brake is the same belt with one crate too few
    solution: [
      ["right", "right", "down", "up", "left", "down", "wait", "up", "right", "down", "down", "right"],
    ],
  },
  {
    id: "brake",
    chapter: "Currents",
    name: "Brake",
    map: `
#########
#S.....P#
##.c#####
#<<<G####
#########`,
    // walking up a belt goes nowhere unless the tile behind you is jammed. The crate jams the end,
    // your past self jams the next tile, and you walk over them to the flag
    solution: [
      ["right", "right", "down", "left", "down", "wait", "wait", "up", "up", ...rep("right", 5)],
      [...rep("left", 4), "down", "down", "right"],
    ],
  },
  {
    id: "valve",
    chapter: "Currents",
    name: "Valve",
    map: `
########
#Sp...P#
###D####
###↑####
###↑####
###D####
###G####`,
    // one teal plate opens both doors and runs the belt between them, which carries you back up.
    // Your past self holds the plate, lets go while you walk down the belt, then steps back on
    solution: [
      ["right", "wait", "wait", "wait", "right", "wait", "left", ...rep("right", 4)],
      [...rep("left", 3), "down", "down", "down", "down", "down"],
    ],
  },
  {
    id: "day-pass",
    chapter: "Currents",
    name: "Day Pass",
    map: `
##########
##.#...###
##...#..p#
#DS####D##
#.v####G##
#P########
##########`,
    // the first of a pair with Jailbreak: one plate opens your cell and the exit. Here the plate is in a nook past the exit, so your past
    // self can stand on it while you walk by, and whoever steps off it to leave is too late for the door. A complete search
    // (tools/play-search.cpp, HOLD=must) found no way for the one on the plate to get out
    solution: [
      "up right right up right right down right right wait wait wait wait wait wait wait wait wait wait left left up left left down left left down down left down".split(" "),
      "up wait wait wait wait wait wait wait up right up right right up right right down right down down".split(" "),
    ],
  },
  {
    id: "jailbreak",
    chapter: "Currents",
    name: "Jailbreak",
    map: `
###########
#S.....pDG#
####P######
###########`,
    // the plate is on the only way out, so nobody can hold it while you walk past. You step off the plate into the door
    // yourself, and your past self, right behind you, steps onto it that same turn. Or you stand still and let them
    // push you in. Mike: it needs no belt or cell, just a hall with the door and the portal. Complete search
    // (tools/play-search.cpp, HOLD=never): no other way
    solution: [
      "right right right right right right left left left down".split(" "),
      "up right right right wait wait right".split(" "),
    ],
  },
  {
    id: "pileup",
    chapter: "Currents",
    name: "Pileup",
    map: `
#######
#PSP.P#
#....##
#<<<<G#
#######`,
    // the flag sits at the top of a belt four tiles long: you can only step onto the last tile
    // and off to the flag if the three below you are jammed, and all three are you (Mike: three portals, no crates).
    // Complete search: no way with three selves
    solution: [
      "down left down wait wait wait wait wait up up".split(" "),
      "wait wait down right down wait wait wait up up right".split(" "),
      "wait wait wait down down wait wait wait up right up right".split(" "),
      "wait wait wait left down down wait right".split(" "),
    ],
  },
  {
    id: "roundabout",
    chapter: "Currents",
    name: "Roundabout",
    map: `
#########
####G####
####D####
##>>v####
#p^.vc.S#
##^<<c.p#
#########`,
    // two crates, and a door one step up a belt: it looks like Logjam (Mike: "a puzzle that looks like it needs braking but it doesn't").
    // But the belt goes round, so nothing on it ever jams. Ride along instead, and use the middle to push a crate off as it
    // comes by. Complete search (MUST=brake): nobody is ever braked in a solution
    solution: [
      "left left up up up up left right right left left up left right up up".split(" "),
    ],
  },
  {
    id: "short-fuse",
    chapter: "Currents",
    name: "Short Fuse",
    map: `
############
#####b##.q##
#PS.#v...###
###.s.>.DEG#
############`,
    // the second of a pair with Battery: the door is 4 steps from the socket again, where whoever powers it gets crushed. Here
    // your past self can't do it for you: they're busy jamming the belt while you climb it to the battery, then holding the blue
    // door. So you power it yourself, and the one tile of belt makes up the missing step. Complete search
    // (tools/play-search.cpp, POWER=never): no other way, and none without the belt tile
    solution: [
      "right down right right right up left left wait right up right up right wait wait left down left left left left left up left left".split(" "),
      "right right down right right right up left left up down left right right right right right".split(" "),
    ],
  },
  {
    id: "keepsake-battery",
    chapter: "Heirlooms",
    name: "Keepsake",
    map: `
###########
#S......b##
#.####u####
#.....Fs.DG
#P#########
###########
@ ∞ 8`,
    // the battery is far away and the gate shuts early. Carry it into the portal: you come out at t=0 still
    // holding it, in time to reach the socket
    solution: [
      [...rep("right", 7), ...rep("left", 7), "down", "down", "down"],
      ["up", ...rep("right", 9)],
    ],
  },
  {
    id: "loan-battery",
    chapter: "Heirlooms",
    name: "Infinite Electricity Glitch?",
    map: `
##########
#S.A....P#
#######..#
#GDs.....#
##########
@ ∞`,
    // two sockets, one battery, and it's already in one of them. Take it out and carry it back, then put it in the other
    // socket before your past self gets to the first.
    // The door is only open while both are in, so your past self also has to wait until you're through
    solution: [
      ["right", ...rep("wait", 8), ...rep("right", 6)],
      ["down", "down", ...rep("left", 7)],
    ],
  },
  {
    id: "handoff",
    chapter: "Heirlooms",
    name: "Handoff",
    map: `
##########
#Sbs..t..#
#....P...#
#...#D#..#
#...#.#..#
#...#E#..#
#####G####`,
    // one battery, two sockets, and the doors only open from the portal. Your past self powers teal
    // while you step into the first door, takes the battery back out and carries it to blue while
    // you wait between the doors
    solution: [
      ["right", "right", "right", "left", "right", "right", "right", "down", "left"],
      ["wait", "down", "down", "wait", "wait", "wait", "wait", "down", "down"],
    ],
  },
  {
    id: "spare",
    chapter: "Heirlooms",
    name: "Spare",
    map: `
##########
#Sbs.....#
#.....tP.#
#...#D#..#
#...#E#..#
#...#.#..#
#####G####
@ 6`,
    // the doors are back to back, so teal and blue must be on at the same time, and there's one
    // battery. Your past self powers teal, takes the battery back out and carries it into the
    // portal; you come out holding it and power blue, so the one battery is in both sockets at once
    solution: [
      ["right", "right", "down", "up", "right", "right", "right", "right", "down"],
      ["left", "left", "down", "down", "down", "down"],
    ],
  },
  {
    id: "eco-mode",
    chapter: "Heirlooms",
    name: "Eco Mode",
    map: `
##########
#Sbt.....#
#....s.P.#
#####D####
#####E####
#####G####
@ 4`,
    // Spare with less charge, and the first door's socket right at the door (Mike). Spare's way round leaves too little: now your past
    // self powers the second door, and only for two turns, and you power your own way into the first. Mike said a charge of 3, but
    // taking a battery back out costs two turns, and what's left has to last you two: complete searches found nothing with 3
    solution: [
      "wait right right down up right right right down right".split(" "),
      "left left down down down".split(" "),
    ],
  },
  {
    id: "jinn-battery",
    chapter: "Heirlooms",
    name: "Regift",
    map: `
#############
#S..........#
###########.#
####s.b.s...#
######P#D####
#######uF####
########G####
@ ∞ 11`,
    // the door has to open early, before the gate shuts, and you're the only one near the sockets in time. So you fill
    // both: the battery you came back with, then the level's own before your past self gets to it. Your past self finds the
    // second socket full, takes that one and carries it in, so it's the level's one battery in both sockets. Searched every
    // timeline: this is forced. But your past self needn't know, the walk to the portal picks it up by itself
    solution: [
      [...rep("right", 10), "down", "down", ...rep("left", 5), "down"],
      ["up", "up", "left", "left", ...rep("right", 4), "down", "down", "down"],
    ],
  },
  {
    id: "overcast",
    chapter: "Heirlooms",
    name: "Overcast",
    map: `
#######
#....##
#.#Sq##
#Pc.###
##Dp###
##E####
#uF####
##G####
#######
@ 7`,
    // Mark's late level: existing pieces in a new combination (check-levels verifies the solution)
    solution: [
      ["wait", "down", "up", "right", "wait", "up", ...rep("left", 3), "down", "down"],
      ["right", "wait", "down", "wait", "down", "down", "down"],
    ],
  },
  {
    id: "hold-the-door-battery",
    chapter: "Heirlooms",
    name: "Hold the Door",
    map: `
#######
#S.Dbt#
#P#####
#pEG###
#######
@ ∞`,
    // the plate is down past the portal, so only you (after the jump back) can hold the teal door. Your past self has to
    // walk into the shut door on faith, fetch the battery and put it in for you
    solution: [
      ["right", "right", "right", "right", "left", "left", "left", "left", "down"],
      ["down", ...rep("wait", 7), "right", "right"],
    ],
  },
  {
    id: "old-man-jinnkins",
    chapter: "Heirlooms",
    name: "Old Man Jinnkins",
    map: `
#######
#S..Pp#
##D####
##Y####
#######`,
    // your past self gets out and you don't (Mike). Only you can hold the plate, so they walk into the shut door on faith, and once
    // they're out you go back into the portal, which is where you came from. Complete search (TORCH=0): you can't get out yourself
    solution: [
      "right down down right right".split(" "),
      "right wait wait wait left".split(" "),
    ],
  },
  {
    id: "sprint",
    chapter: "Heirlooms",
    name: "Sprint",
    map: `
#########
#S.....D#
#..s.##.#
#P>>.##G#
#b.######
#########
@ 3`,
    // like Battery, the door is too far from the socket for whoever powers it. But only you, back out of the portal, can get to the
    // battery, and your past self never sees it. So they step onto the empty socket, off and on again for no reason they can see, and
    // you leave the battery in it just before: they take it out and put it back in when you're by the door. Complete search
    // (COUR=1 NEVER=cour): no other way
    solution: [
      "up up down right right up up down left left down".split(" "),
      "down right up up up right right right right down down".split(" "),
    ],
  },
  {
    id: "ballast",
    chapter: "Heirlooms",
    name: "Ballast",
    map: `
#########
#S..s..P#
##.####.#
#<<DG##.#
#.#####.#
#b......#
#########
@ ∞`,
    // your past self jams the belt for you, and can only get to the battery after that. So the battery that
    // opens your door is one it hasn't picked up yet
    solution: [
      ["right", "down", "down", ...rep("wait", 8), "down", "down", ...rep("right", 6), ...rep("up", 4)],
      [...rep("left", 5), "wait", "down", "down", "right", "right"],
    ],
  },
  {
    id: "plug-in",
    chapter: "Live Wires",
    name: "Plug In",
    map: `
###########u##
#S..b......FG#
#######.#.####
#######s#T####
##############
@ 8 ∞`,
    // the first portal that needs power: until the battery is in the socket its hatch is shut. After that it's Closing Time again
    solution: [
      "right right right right right right down down up up right right down down".split(" "),
      "wait wait wait up up right right right".split(" "),
    ],
  },
  {
    id: "short-circuit",
    chapter: "Live Wires",
    name: "Short Circuit",
    map: `
########w####
#....S.W.rFG#
#.###########
#b###########
#############
@ ∞`,
    // the portal is right there and it's the only way through, and it burns out behind your past self. Go in without the
    // battery and the wreck stands between you and it. So your past self has to fetch it first
    solution: [
      "left left left left down down up up right right right right right right".split(" "),
      "right right right right".split(" "),
    ],
  },
  {
    id: "step-aside",
    chapter: "Live Wires",
    name: "Patience",
    map: `
#######
##.####
#.c.pG#
#.T####
#.#####
#S#####
#######`,
    // the crate that powers your portal is also what blocks the exit. So once you're back, shove it into the nook before your past self
    // gets to it, and hold the plate for them yourself. They push at nothing and never know the difference
    solution: [
      "up up up right right left down".split(" "),
      "wait wait up wait wait wait wait right".split(" "),
    ],
  },
  {
    id: "jump-start",
    chapter: "Live Wires",
    name: "Jump Start",
    map: `
############
#####q######
#####^######
#Sb..c>p####
#####.######
##GE...T.s##
######^..###
############
@ ∞`,
    // you need the crate for the door, but it's what powered your portal. So the battery you came back with has to do that instead:
    // the portal your past self carries it into runs on that very battery. Only someone who came out of the portal can reach the socket
    solution: [
      "wait wait wait wait wait wait right right right right down down right right".split(" "),
      "right right left down left left left up up down wait left left left".split(" "),
    ],
  },
  {
    id: "hand-me-down",
    chapter: "Live Wires",
    name: "Hand-Me-Down",
    map: `
############
#####q######
#####^######
#Sb..c>p####
#####.######
#GFrU..T.s##
######^..###
############
@ ∞`,
    // Jump Start, but the exit needs the battery too. So the middle one has to get back to the socket, up a belt that only holds still
    // while your first self is in its way, and come out again with the battery once that self has gone in
    solution: [
      "wait right right right right down down right wait wait wait wait wait right".split(" "),
      "left left up up down wait right down right right wait up right left right left down left left left left".split(" "),
      "wait wait wait wait wait wait wait wait wait wait wait wait wait wait wait wait wait wait left left left".split(" "),
    ],
  },
  {
    id: "no-way-back",
    chapter: "Cracks",
    name: "No Way Back",
    map: `
#########
#S..x...#
#...#.b.#
#...x...#
#.s.#####
##D######
##G######
@ ∞`,
    // the crumbling floor by itself, no portal: it holds you once, so go over by one and come back by the other
    solution: [
      [...rep("right", 4), "down", "right", "down", ...rep("left", 3), "down", "left", "down", "down"],
    ],
  },
  {
    id: "thin-ice",
    chapter: "Cracks",
    name: "Thin Ice",
    map: `
########
#..S####
#.#c..##
#..xcc##
####G.##
########`,
    // a crate that sits on the cracks is in the way, and so is one next to it. But a pit swallows as many as you like: walk onto the
    // cracks and back off first, then push both crates in. Complete search (PIT2=1 NEVER=pit): no other way
    solution: [
      "left left down down right right left left up up right right down right right down left down".split(" "),
    ],
  },
  {
    id: "after-you",
    chapter: "Cracks",
    name: "After You",
    map: `
############
#..........#
#.########.#
#S.....x.P.#
######F#####
######Gu####
@ 5`,
    // the door shuts a turn before you can walk there, and the portal is just past the crumbling floor. But you need that
    // floor on the way back, and you're on it first, so your past self has to take the long way round
    solution: [
      ["up", "up", ...rep("right", 9), "down", "down", "left"],
      ["left", "left", "left", "down", "down"],
    ],
  },
  {
    id: "load-limit",
    chapter: "Cracks",
    name: "Load Limit",
    map: `
#########
#S......#
#p###...#
#####..q#
#P..D...#
#...x...#
######E##
######G##`,
    // the crumbling floor by the portal is your past self's way back, so you can't take it. They hold the teal door for you
    // first, then go round and hold the blue one
    solution: [
      "down wait wait wait wait up right right right right right right down down wait wait wait down down left left left left left left up".split(" "),
      "right right right right right wait wait wait wait wait wait wait wait down down down".split(" "),
    ],
  },
  {
    id: "storeroom",
    chapter: "Cracks",
    name: "Storeroom",
    map: `
#########
#...#p###
#.cc..###
#..xcc###
#.##D...#
#...S#G##
#########`,
    // Thin Ice's trick with more to sort out: two crates have to go down the pit, one onto the plate, and one just out of the way.
    // Complete search (PIT2=1 NEVER=pit): no other way
    solution: [
      "left left left up up right right left left up up right right down right right down left up left up left left down right right right down right up down left down right right down".split(" "),
    ],
  },
  {
    id: "burned-bridges",
    chapter: "Cracks",
    name: "Burned Bridges",
    map: `
#######
###DG##
#.b.###
#SPxxs#
#...#x#
###..s#
#######
@ ∞`,
    // both sockets need a battery at once. You can put yours in the lower one but not leave it there: the way out goes over
    // the upper one, and it only holds one crossing, so your past self must stay off it
    solution: [
      "up up up right left down down right right down right right left right left left up left up".split(" "),
      "down right down right right left right up up left left up up right".split(" "),
    ],
  },
  {
    id: "leap-of-faith",
    chapter: "Cracks",
    name: "Leap of Faith",
    map: `
########
#S..x.q#
#...#..#
#p..D..#
#P..#..#
##E#####
##G#####`,
    // there's one crumbling floor, and your past self has to come back over it, so they can't go in that way: they walk into
    // the shut door, which you hold open for them later
    solution: [
      "down right down right right right right up up wait wait wait left left left left left down down down".split(" "),
      "up wait wait wait wait wait wait wait wait right down down down".split(" "),
    ],
  },
  {
    id: "twin-locks-battery",
    chapter: "Paradoxes",
    name: "Twin Locks",
    map: `
##########
#S.......#
#........#
#..s.s..b#
#P.......#
######D###
######G###
@ ∞`,
    // two sockets, one battery. Come back out holding it and put it in one socket while your past self is still fetching
    // that same battery for the other: for a moment the one battery is in both
    solution: [
      [...rep("right", 7), "down", "down", "left", "left", "left", "wait", "right", "left", "down", ...rep("left", 4)],
      ["up", "right", "right", "down", ...rep("right", 3), ...rep("wait", 5), "down", "down"],
    ],
  },
  {
    id: "ouroboros-battery",
    chapter: "Paradoxes",
    name: "Ouroboros",
    map: `
#############
#S.....b....#
#...........#
#..s..s..s..#
#P.........P#
######D######
######G######
@ ∞`,
    // three sockets, one battery, two trips back: for a moment the same battery is in all three
    solution: [
      [...rep("right", 8), "down", "down", "down", "up", "down", ...rep("left", 8)],
      ["up", "right", "right", "up", ...rep("wait", 6), "down", "up", ...rep("right", 8), "down", "down"],
      [...rep("left", 5), "up", "wait", "wait", "down", "down", "down"],
    ],
  },
  {
    id: "borrow",
    chapter: "Paradoxes",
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
    id: "both-ways",
    chapter: "Paradoxes",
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
  {
    id: "changeling",
    chapter: "Paradoxes",
    name: "Changeling",
    map: `
#############
#...J...P<<.#
#.####v####b#
#.##t<s####.#
#S##E#D>>...#
####G########
#############
@ ∞`,
    // the locker's own battery has to stay in the socket to let you through the door, so it can't be the one you take
    // back in time. The other battery can: it goes in the locker, and the locker's opens the exit. A complete search
    // (tools/swap-search.cpp) found no win with the locker's own battery, also if used portals can be walked over
    solution: [
      "up up up right right right right right down down right wait right right up up up left left".split(" "),
      "left left left left right right right wait wait wait wait left down left down down".split(" "),
    ],
  },
  {
    id: "jinn-twins",
    chapter: "Paradoxes",
    name: "Jinn Twins",
    map: `
#############
#....J...<<.#
#.#####v###P#
#.#####sD>>.#
#S#######.pJ#
#########G###
#############`,
    // the second locker's battery is the only one that gets to the portal, and it comes out by the first locker. That
    // one's battery is left in the socket, and gets to the second locker only while your past self holds the plate. So
    // the two swap. A complete search (tools/swap-search.cpp) found no win where either goes back where it came from
    solution: [
      "up up up right right right right right right down right right down up wait wait down up up".split(" "),
      "up left wait left left left wait wait wait wait left down right right down right left left down".split(" "),
    ],
  },
  {
    id: "all-hands",
    chapter: "Paradoxes",
    name: "Most Hands",
    map: `
##w####w##
#W.S...sW#
##.###t#.#
#<<DEG##.#
#.######.#
#b.......#
##########
@ ∞`,
    // all at once: one of you jams the belt, one keeps teal powered, and you power blue, with the same battery
    // in both sockets while the first of you hasn't even reached it
    solution: [
      ["left", "down", "down", ...rep("wait", 14), "down", "down", ...rep("right", 7), ...rep("up", 4)],
      ["left", ...rep("wait", 14), "left", "right", ...rep("left", 6)],
      ["wait", "wait", ...rep("right", 5), "down", "up", ...rep("left", 4), "down", "down", "right", "right", "right"],
    ],
  },
  {
    id: "daisy-chain",
    chapter: "Paradoxes",
    name: "Daisy Chain",
    map: `
##w####
#S.Dq##
#W#w###
#.p.W##
###E###
###G###`,
    // the loops chain backwards: your middle self holds the teal door open for your first self, on
    // the way in and back, so your first self can hold the blue plate that opens the exit for you
    solution: [
      [...rep("right", 6), ...rep("left", 3), "down"],
      ["down", "right", ...rep("wait", 9), "right", "right"],
      ["left", ...rep("wait", 3), "down", "down"],
    ],
  },
  {
    id: "shove",
    chapter: "Paradoxes",
    name: "Shove",
    map: `
#######
##G####
##D####
#.pc..#
##PS###
#######`,
    // you have to push yourself (Mike). Your past self is boxed in and can only go into the portal, so they never get near the plate
    // on their own. Complete search (NEVER=nudge): no other way. Passing the Torch is this room without the spot left of the plate
    solution: [
      "up down up up wait right down left".split(" "),
      "up right right left left up up".split(" "),
    ],
  },
  {
    id: "passing-the-torch",
    chapter: "Paradoxes",
    name: "Passing the Torch",
    map: `
#######
##Y####
##D####
##pc..#
##PS###
#######`,
    // Shove without the spot left of the plate, so you can't get past yourself any more. Your past self can only push at the crate and
    // go into the portal. You shove them onto the plate, and step onto it as they go through the door. Complete searches: no way
    // without the shove (NEVER=nudge), none where you get out (TORCH=0)
    solution: [
      "wait wait up up up up left".split(" "),
      "up right right left left down".split(" "),
    ],
  },
  {
    id: "muscle-memory",
    chapter: "Paradoxes",
    name: "Muscle Memory",
    map: `
########
##q#####
##^#.DG#
#Sc.p###
##^DE###
##..P###
########`,
    // Mike's idea (from playing Patience): your past self can only push the crate onto the teal plate, and one more push does nothing.
    // Later you need that crate on the blue plate, so you take it away first, and the same push puts your past self on the teal plate
    // instead, one tile further on. So the same steps down take them through the blue door, not the teal one. The belts are one way:
    // the upper one keeps selves off the blue plate, the lower one makes the first way down go through the teal door. A complete
    // search found no way without your past self on the teal plate, whether or not a used portal blocks the way
    solution: [
      [...rep("wait", 5), ...rep("right", 3), "down", "down", "right"],
      ["left", "left", "up", "up", "right", "right", "up", "right", "right"],
    ],
  },
  {
    id: "courier-battery",
    chapter: "Paradoxes",
    name: "Courier",
    map: `
############
#S.....D..b#
#.#p####.###
#P######.u##
#######P.Ft#
##########E#
##########G#
@ ∞ 4`,
    // three stretches of you. The first holds the plate so the second can fetch the battery and carry it into the far
    // portal; the third comes out of that portal at t=0 holding it, in time to beat the gate
    solution: [
      ["right", "right", "down", ...rep("wait", 6), "up", "left", "left", "down", "down"],
      ["up", "up", ...rep("right", 9), "left", "left", "down", "down", "down", "left"],
      ["right", "right", "right", "down", "down"],
    ],
  },
  {
    id: "all-hands-locker",
    chapter: "Paradoxes",
    name: "All Hands",
    map: `
###w###w###
#W......tW#
##v####s#.#
##v######.#
#<<DFEG##.#
#..######.#
#SJ>r.....#
###########`,
    // The Most Hands plan leaves the green door shut: the battery down here comes from a locker, and only the last of
    // you can put it back. So you drop in, pay the locker, and climb back up past the first of you, who is the brake
    // before ever opening it. That leaves two batteries for three doors: the middle one moves teal's to blue while you
    // stand in the green door. A complete search (tools/search.cpp) found no way with two selves, or with anyone else paying
    solution: [
      [...rep("up", 2), ...rep("wait", 7), ...rep("down", 2), "right", "right", ...rep("wait", 8), "right", "left", ...rep("right", 5), ...rep("up", 5)],
      ["left", "left", "right", "left", "down", ...rep("wait", 11), "up", "down", "up", "right", "wait", "left", "right", ...rep("left", 7)],
      ["right", ...rep("down", 4), "up", "up", "right", ...rep("wait", 5), "right", ...rep("wait", 5), "right", "right"],
    ],
  },
];
