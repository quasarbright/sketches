// Every device and effect in Time Combinator, each in a small room of its own. The gym (index.html here) plays these in the
// real game, so nothing in it is drawn twice. Rooms only show how things behave: no level's solution belongs here.
//
// Adding one: put it in its group.
//   id     goes in the address, gym/#id, so you can link to it
//   name   what you see happen, in a few words; note: one line on what to look for
//   map    as in levels.js (engine.js parseLevel lists every character). It needs no exit
//   moves  U D L R, W waits, Z undoes, Y redoes, and . is a moment with no press. A - after each time through a portal, and a
//          + after undoing back out of one
//   ends   how it ends, if it does: "solved", or the red words, "Crushed: ..." or "Paradox: ..."
//   every  ms between two presses (320); hold: ms it stays on the last one (1700)
//   skip   how many of the moves are already made when it starts
//   next   for something that isn't in the live game yet: the folder in next/ with that version of it (snapshot.sh makes it).
//          Once it's live, take `next` off, and the folder away with its last scene
// Then run  node time-combinator/gym.check.cjs <url> --write  which plays them all and lists their sounds in sounds.js. It fails when a device, a sound or something that can happen to a
// person has no scene.
export const GROUPS = [
  { name: "Astronaut", scenes: [
    { id: "walk", name: "Walking", note: "His feet, his head turning, and the color changing a little with every step", map: "#####\n#S..#\n#...#\n#####", moves: "RRDLLU", hold: 330 },
    { id: "rainbow", name: "Growing old", note: "Ninety-nine turns, from a baby to an old man. The color goes almost once round the rainbow", map: "#####\n#S..#\n#...#\n#####", moves: "RRDLLU".repeat(17).slice(0, 99), every: 110 },
    { id: "explode", name: "Dying of old age", note: "You blow up and leave your skeleton on the turn your age gets there, over all your trips back", map: "#######\n#S....#\n#.....#\n#..P..#\n#######", moves: "W".repeat(90) + "RRDD-RUULDW", skip: 90, ends: "Died of old age: you turned 100", hold: 2600 },
    { id: "wait", name: "Waiting", note: "His eyes shut and two Zs come up over his helmet. On the timeline each turn he waits is a Z", map: "#####\n#S..#\n#####", moves: "RWWWWR" },
    { id: "wait-old", name: "Waiting as an old man", map: "#####\n#S..#\n#####", moves: "W".repeat(80) + "RWWWWR", skip: 80 },
    { id: "crushed-old", name: "Crushed as an old man", note: "Flat, with his beard and a cracked helmet", map: "########\n#S.pT..#\n########", moves: "W".repeat(80) + "RRWR", skip: 80, ends: "Crushed: the portal closed on you", hold: 2400 },
    { id: "bump", name: "Bumping into a wall", map: "#####\n#S..#\n#####", moves: "LLWU" },
    { id: "clash", name: "Two going for the same square", note: "They meet in the middle and both bounce back", map: "########\n#.P.S..#\n########", moves: "LL-RWW" },
    { id: "shove", name: "Pushing your younger self", note: "Their trail turns red from where you knock them off course", map: "########\n#P.S...#\n########", moves: "WWWWLL-RRWWW" },
    { id: "crowd", name: "Three of you walking", note: "Each one has its own pitch", map: "########\n#P....P#\n#..S...#\n########", moves: "RRUR-LLLLL-DRRRLL" },
  ] },
  { name: "Portal", scenes: [
    { id: "portal", name: "Through a portal", note: "In, back to t=0, and your younger self goes in after you", map: "#######\n#S..P.#\n#######", moves: "RRR-RWWW" },
    { id: "portal-battery", name: "Through a portal with a battery", map: "########\n#S.b.P.#\n########\n@ ∞", moves: "RRRR-RWWWW" },
    { id: "goo", name: "A used portal melts into goo", note: "It melts once your younger self has gone in", map: "#######\n#S..P.#\n#######", moves: "RRR-RWWWWW" },
    { id: "goo-walk", name: "Walking over the goo", note: "It's flat, so it never blocks you", map: "#######\n#S..P.#\n#######", moves: "RRR-RWWWWLLL" },
    { id: "goo-blocker", name: "Using your younger self's portal", note: "You get there first, so there's nothing left for them to go into", map: "########\n#S...P.#\n########", moves: "RRRR-RL", ends: "Paradox: you already used your younger self's portal" },
    { id: "shift", name: "The timeline shifts", note: "You take the battery your younger self was going to carry, and it still holds together", map: "##############\n#S.......b.P##\n#########.#sP#\n#########...##\n##############\n@ ∞", moves: "RRRRRRRRRR-DDLLUUDDRRUR-WWW", every: 260 },
  ] },
  { name: "Powered portal", scenes: [
    { id: "aperture", name: "Power on and off", note: "The light runs down the cable, then the blades turn", map: "#########\n#S.p...T#\n#########", moves: "RRWWWWRWWWW" },
    { id: "powered-in", name: "Through a powered portal", map: "###########\n#S.b.s..T.#\n###########\n@ ∞", moves: "RRRRRRR-RWWWWWWW" },
    { id: "burnout", name: "It burns out once it's used", note: "The blades wreck, the cable snaps, and it blocks for good", map: "###########\n#S.b.s..T.#\n###########\n@ ∞", moves: "RRRRRRR-RWWWWWWWLL" },
    { id: "wall-battery", name: "A battery in the wall that never runs out", note: "Its white cable runs down to the portal, and snaps when the portal burns out", map: "###w#####\n#S....W.#\n#########", moves: "RRRRR-RWWWWWLL" },
    { id: "powered-crushed", name: "Crushed by a closing portal", note: "It shuts the moment you step off the plate, like a door", map: "########\n#S.pT..#\n########", moves: "WRRWR", ends: "Crushed: the portal closed on you", hold: 2400 },
    { id: "powered-off", name: "Bumping into one that's off", map: "#######\n#pS..T#\n#######", moves: "RRRR" },
    { id: "powered-blue", name: "A blue one", map: "#########\n#S.q...U#\n#########", moves: "RRWWWWRWWW" },
    { id: "powered-green", name: "A green one, running out", map: "###u####\n#S....V#\n########\n@ 5", moves: "WWWWWWWWW" },
  ] },
  { name: "Doors and plates", scenes: [
    { id: "plate", name: "On and off a plate", map: "########\n#S.p..D#\n########", moves: "RRWRWLWR" },
    { id: "plate-blue", name: "A blue plate and door", map: "########\n#S.q..E#\n########", moves: "RRWRWLWR" },
    { id: "plates-both", name: "Every plate at once", note: "A plug each on the door: the crate holds one plate, and the door waits for the other", map: "#########\n#C..S.pD#\n#########", moves: "RRWLR" },
    { id: "either", name: "A plate or a battery, either one", note: "Their cables join into one plug, so one of them is enough", map: "###########\n#S.b.p.s.D#\n###########\n@ ∞", moves: "RRRRWWRWRWW" },
    { id: "door-through", name: "Through as it opens", note: "Your younger self steps on the plate on the same turn", map: "########\n#S..p.P#\n#####.D#\n######.#\n########", moves: "RRRWWRR-WWDDW" },
    { id: "timed", name: "A door on a timer", map: "###u####\n#S..F..#\n########\n@ 5", moves: "WRRRRW" },
    { id: "crushed", name: "Crushed by a door", map: "##u####\n#S.F..#\n#######\n@ 3", moves: "RRW", ends: "Crushed: the door closed on you", hold: 2400 },
  ] },
  { name: "Batteries", scenes: [
    { id: "battery-in", name: "In a socket, till it runs out", map: "#########\n#S.b.s.D#\n#########\n@ 4", moves: "RRRRWWWWW" },
    { id: "battery-endless", name: "One that never runs out", map: "#########\n#S.b.t.E#\n#########\n@ ∞", moves: "RRRRWWWW" },
    { id: "battery-out", name: "Taking it back out", map: "########\n#S.A..D#\n########\n@ 9", moves: "RRRWW" },
    { id: "battery-out-blue", name: "Taking a blue one out", map: "########\n#S.B..E#\n########\n@ ∞", moves: "RRRWW" },
    { id: "battery-green", name: "A green socket", map: "#########\n#S.b.r.F#\n#########\n@ 5", moves: "RRRRWWWWWW" },
  ] },
  { name: "Crates", scenes: [
    { id: "crate", name: "Pushing a crate", note: "Until it won't go any further", map: "#######\n#S.c..#\n#######", moves: "RRRR" },
    { id: "crate-plate", name: "A crate onto a plate", map: "########\n#S.c.pD#\n########", moves: "RRRWW" },
    { id: "crate-jam", name: "Two pushing one crate", note: "It flashes red, rocks a little and goes nowhere. Then your younger self walks off, and you can push it", map: "########\n#S.c..P#\n#......#\n########", moves: "RWWWRRDRRU-LLWWLLWLWW" },
  ] },
  { name: "Belts", scenes: [
    { id: "belt", name: "Round on a belt", map: "#####\n#>>v#\n#^Sv#\n#^<<#\n#####", moves: "UWWWWWWWW" },
    { id: "belt-crate", name: "A crate on a belt", map: "#########\n#Sc>>>..#\n#########", moves: "RWWWW" },
    { id: "belt-loop", name: "Crates going round by themselves", map: "#######\n#S....#\n#######\n#]>,###\n#^#v###\n#'<[###\n#######", moves: "WWWWWWWWW" },
    { id: "belt-with", name: "Walking along with it", note: "Two squares a turn", map: "#########\n#S>>>>>.#\n#########", moves: "RRRW" },
    { id: "belt-against", name: "Walking against it", map: "#######\n#S.<<<#\n#######", moves: "RRRRRW" },
    { id: "belt-socket", name: "Pushed onto a socket and stepping back", note: "The push takes the battery, your step brings you back", map: "#######\n#S>>A.#\n#######\n@ ∞", moves: "RRLWL" },
    { id: "belt-held", name: "Held against a wall", note: "It won't let you walk off the other way", map: "######\n#S>>>#\n######", moves: "RWWLLW" },
    { id: "belt-powered", name: "A belt starting and stopping", map: "##########\n#Sb.s→→→.#\n##########\n@ 3", moves: "RRRRWWWW" },
    { id: "belt-teal", name: "Round on teal belts", map: "#######\n#→→↓#A#\n#↑S↓###\n#↑←←###\n#######\n@ 14", moves: "WUWWWWWWWWWWWWWW" },
    { id: "belt-blue", name: "Round on blue belts", map: "#######\n#⇒⇒⇓#B#\n#⇑S⇓###\n#⇑⇐⇐###\n#######\n@ 14", moves: "WUWWWWWWWWWWWWWW" },
  ] },
  { name: "Crumbling floor", scenes: [
    { id: "crumble", name: "Leaving it", note: "It sags while you stand on it, and drops as you go", map: "#######\n#S.x..#\n#######", moves: "RRWRR" },
    { id: "crumble-fall", name: "Falling in", map: "#######\n#S.x..#\n#######", moves: "RRRLW", ends: "Fell: the floor was gone", hold: 2400 },
    { id: "crumble-crate", name: "A crate falling in", map: "#######\n#Sc.x.#\n#.....#\n#######", moves: "DRRRULDLLURRW", every: 260 },
    { id: "crumble-crates", name: "Two crates in one pit", note: "They lie side by side, and it is still a pit", map: "########\n#......#\n#..c...#\n#S.x.c.#\n#......#\n########", moves: "RRDRRRULLUULDWW", every: 260 },
    { id: "crumble-past", name: "Your younger self falling", map: "###########\n#S...x.P.G#\n######...##\n###########", moves: "RRRRRR-LLRDRRUR", ends: "Paradox: your younger self fell through the floor" },
  ] },
  { name: "Locker", scenes: [
    { id: "locker", name: "Taking a battery from the future", note: "The spot it came from melts behind you", map: "##########\n#S.J.s.D.#\n##########", moves: "RRRRWWW" },
    { id: "locker-paid", name: "Putting it back in time", note: "It's a plain table now, and it melts once your younger self has come for it", map: "#########\n#S..J.P.#\n####...##\n#########", moves: "RRRRR-LLDRRWW" },
    { id: "locker-late", name: "Putting it back too late", note: "The battery springs back, with the words in red over it", map: "#########\n#S..J.P.#\n####...##\n#########", moves: "RRRRR-DLLWUWW" },
    { id: "locker-owed", name: "Taken before you've put it back", note: "With a portal still to go you can put it back later, so the portal it came from opens on the table again", map: "##########\n#S...J.P.#\n####....P#\n##########", moves: "RRRRRR-RWWWWWWW" },
    { id: "locker-replay", name: "A locker in a replay", note: "Only a table: no wobble and no words, since it has all happened by then", map: "#########\n#S..J.P.#\n####...G#\n#########", moves: "RRRRR-LLDRRR", ends: "solved" },
    { id: "locker-empty", name: "Never putting one there", map: "##########\n#S.J.s.DG#\n##########", moves: "RRRRRRR", ends: "Paradox: nobody returned the battery before t=" },
  ] },
  { name: "Undo and redo", scenes: [
    { id: "undo", name: "Undoing and redoing steps", note: "The clock and the color go back with you", map: "#####\n#S..#\n#...#\n#####", moves: "RRDL.ZZZZ.YYYY" },
    { id: "undo-crate", name: "Undoing a push", map: "########\n#S.c.pD#\n########", moves: "RRRW.ZZZZ.YYYY" },
    { id: "undo-battery", name: "Undoing a battery", note: "Out of the socket, back into the hand, back onto the floor", map: "#########\n#S.b.s.D#\n#########\n@ ∞", moves: "RRRRW.ZZZZ.YYYY" },
    { id: "undo-portal", name: "Undoing a trip through a portal", note: "You walk back out of it, and redoing takes you in again", map: "#######\n#S..P.#\n#######", moves: "RRR-RW.ZZZ+Z..YY-Y" },
    { id: "undo-crushed", name: "Undoing a crush", map: "##u####\n#S.F..#\n#######\n@ 3", moves: "RRW....ZLW" },
    { id: "undo-paradox", name: "Undoing a paradox", note: "The replay stops, and you're back before the step that caused it", map: "########\n#S...P.#\n########", moves: "RRRR-RL..........ZW" },
  ] },
  { name: "Endings", scenes: [
    { id: "exit", name: "The exit", map: "#######\n#S...G#\n#######", moves: "RRRR", ends: "solved" },
    { id: "exit-battery", name: "The exit, holding a battery", map: "#######\n#S.b.G#\n#######\n@ ∞", moves: "RRRR", ends: "solved" },
    { id: "exit-younger", name: "Your younger self gets out", note: "In a level whose exit is for them. From the second time round, the older you only goes round: a black visor, and ?? for an age", map: "#######\n#....P#\n#S...Y#\n#######", moves: "RRRUR-LWWWWR", laps: 2, ends: "solved" },
    { id: "stuck", name: "Your younger self gets out of an ordinary level", note: "You go back into the portal you came from, and that's all you ever do", map: "#######\n#....P#\n#S...G#\n#######", moves: "RRRUR-LWWWWR", ends: "Stuck: your younger self got out, but you can't leave this loop" },
    { id: "shape", name: "A level that asks for a shape", note: "The graph it asks for, and yours", map: "######\n###S##\n#GDP##\n##pP##\n######\n~ 1 1", moves: "UD-LL-LR", laps: 2, ends: "solved" },
    { id: "wrong-shape", name: "The wrong shape", note: "It holds, but the level asks for another one", map: "######\n#G####\n#DS###\n##PPp#\n######\n~ 0 2", moves: "LUD-UDR-RUL", ends: "Wrong shape: this timeline is consistent, but it isn't the one you need" },
    { id: "exit-loop", name: "Solved with a younger self", note: "The replay goes round with both of you", map: "#######\n#S.p.P#\n#....##\n#D#####\n#G#####\n#######", moves: "RRWWWWWRR-LDLLLDD", ends: "solved" },
  ] },
  { name: "Paradoxes", scenes: [
    { id: "paradox-miss", name: "Younger self never makes it to the portal", map: "#########\n#S..P.G.#\n###...###\n#########", moves: "RRR-LLLDRRUR", ends: "Paradox: you got in your younger self's way" },
    { id: "paradox-off", name: "Younger self finds the portal off", map: "###########\n#S....T.AG#\n###########\n@ ∞", moves: "RRRRR-RRR", ends: "Paradox: the portal was off when your younger self got there" },
    { id: "paradox-door", name: "A door closes on your younger self", map: "############\n#S..D..P.AG#\n############\n@ ∞", moves: "RRRRRR-RWRR", ends: "Paradox: your younger self got crushed by a door" },
    { id: "paradox-portal", name: "A portal closes on your younger self", map: "############\n#S....T.AG##\n############\n@ ∞", moves: "RRRRR-RWWWRR", ends: "Paradox: your younger self got crushed by a portal" },
    { id: "paradox-empty", name: "Younger self comes back empty-handed", map: "############\n#S......b.P#\n########D#s#\n#######G...#\n############\n@ ∞", moves: "RRRRRRRRR-DDLLUUDDL", every: 260, ends: "Paradox: your younger self went into the portal empty-handed" },
    { id: "paradox-exit", name: "You don't reach the exit next time", map: "#############\n#S.......b.P#\n#########.#s#\n#####GD.....#\n#############\n@ ∞", moves: "RRRRRRRRRR-DDLLUUDDLLLL", every: 260, ends: "Paradox: there was no battery for you to pick up" },
  ] },
];
export const SCENES = GROUPS.flatMap((g) => g.scenes.map((s) => ({ ...s, group: g.name })));
// what the check doesn't ask a scene for, and why
export const LEFT_OUT = {
  devices: { k: "keys are out of the game", L: "keys are out of the game", M: "keys are out of the game", 1: "keys are out of the game", 2: "keys are out of the game", 3: "keys are out of the game", 4: "keys are out of the game", 5: "keys are out of the game", 6: "keys are out of the game", 7: "keys are out of the game", 8: "keys are out of the game", 9: "keys are out of the game", g: "gates are out of the game" },
  sounds: { lock: "keys are out of the game" },
  happens: { waiting: "nobody can stand in a portal's way out at t=0 any more", keys: "keys are out of the game", latched: "keys are out of the game" },
};
