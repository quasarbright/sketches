# Grooved track, holes and turnstiles: what to build

Mocks: open `index.html` (scenes along the bottom). Nothing here touches the live game.
Sizes are in cells. `physics.js` is the mock's own physics, `build.js` the models.

## Settled by Mike

- **Track** is the plain wood one: a marble keeps its own direction. **Boosted track** drives marbles. It's green like the lift.
- **Today's saved track loads as boosted track**, so every saved machine keeps working. Only new pieces can be plain.
- Track is a block with a groove and no walls. Wall is a raised piece of wood. No arrows on ramps. No bloom.
- Boosted track is green all over.
- The hole is a flat piece of floor with a hole in it, no groove.
- Another turnstile is in a turnstile's way. Whatever is in the way pulses: red, back to its own color, red again.
- The Stopper goes if the hole can do its job (see below).
- A drain is a real hole. Nothing passes through anything.

## Sizes

| Thing | Height or size |
|---|---|
| Groove bottom, floor top | 0.18, so a marble's middle stays at 0.40 as today |
| Block top | 0.32 |
| Groove | round, radius 0.24, about 0.44 wide at the top |
| Turnstile arm | 0.35 to 0.47 high, 0.13 thick, reaches 1.4 from the middle |
| Marble top | 0.62 |
| Wall | 0.66 high (a marble that lands on one rests at 0.66, not 1) |
| Hole | flat floor piece, top at 0.18. The dish is 0.08 deep and 0.48 across, lit evenly with a dark middle so it doesn't look like a ball |
| Drain | radius 0.31, goes all the way down |
| Pusher panels | bottom edge at 0.34, so they clear the blocks |

A corner's groove is a quarter circle of radius 0.5. Marbles have to follow that arc, or they cut through the wood.

## Rules

1. **Track (plain):** straight on, guided around corners, straight over crossings. If no groove carries on, it bounces back.
2. **Floor:** exact physics. Head-on bounces both straight back. The blueprint around it stays as wild as today.
3. **Hole:** holds one marble. Anything can roll in from any side. A shove sends it straight out the way it was shoved, if there's something to roll onto there. A second marble rolling in bumps the first one out and takes its place.
4. **No Stopper.** A turnstile empties a hole instead.
5. **Turnstile, plus:** a push turns it a quarter turn, then it clicks into place. The next arm shoves a marble waiting at a corner the way that arm was moving.
6. **Turnstile, minus:** the same, but it only reaches two corners, and after a turn the arms lie along the lane. The way is then open until something turns it back.
7. **Two turnstiles can't share any of their 9 cells.** (2 across and 1 over, they'd turn each other cleanly without overlapping. Mike chose not to allow it.)
8. **Pushed both ways at once:** it holds still, and both marbles wait.
9. **A marble that can't move** (its way out is full) holds the arm, and the pusher waits behind it. Proposed, not tested.
10. Marbles one cell apart go through a turnstile in pairs. Two or more cells apart, each one turns it.

## What an arm does when it meets each part

A turnstile needs the 9 cells around its middle to be low. That makes most of these questions go away.

| In those 9 cells | What happens |
|---|---|
| Track, boosted track, floor, hole, drain, note | The arm passes over it |
| A marble | The arm pushes it, or it pushes the arm |
| Two marbles at once | Same way: both push. Opposite ways: nothing moves |
| Wall, pusher, ramp, lift, Flipper, Seesaw, source, another turnstile | It pulses red (2.4 seconds from red to red), and the turnstile can't be placed |

So a turnstile only ever stops for a marble, never against a part.

## The Adder and logic gates without Stoppers

`../gates/holes.js` builds them from track, floor holes, Flippers and turnstiles. A marble in the hole is a yes.

- OR: one hole. A second marble bumps the first one out, and one always stays.
- AND: two holes in a row. The second only gets a marble if both jars drop one.
- NOT: a marble always waits in the hole, and A's marble rolls past the back of a turnstile, which knocks it out. NOR and NAND are an OR and an AND rolling past the back.
- XOR, XNOR and each column of the Adder: a Flipper sends the first marble into the hole and the second past the back of the turnstile. That empties the hole, and the second marble rolls on as the carry.

`holes.test.mjs` runs every input of every gate (26) and every sum from 0 + 0 to 7 + 7 (64) in the mock's physics. The game's engine has no turnstiles or holes yet.

| | With Stoppers | With holes |
|---|---|---|
| Each digit | 2 cells wide | 5 cells wide |
| 3-digit Adder | 8 wide, 6 deep | 17 wide, 7 deep |

Two marbles can jam it: if the second is right behind the first, one pushes the turnstile each way. B's jar stands 4 cells further back for that reason. 3 is enough.
Everything is right once per Restart, the same as today. The Counter reads its Flippers' colors and never used Stoppers, so it doesn't change.

## Checks

`node --test physics.test.mjs` and `node --test ../gates/holes.test.mjs` (`PART=0/4` runs a quarter of the sums). Largest overlap between any two things: 0.0005 of a cell.
`node draw.mjs <folder>` draws the two measured pictures.
