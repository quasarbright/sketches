# Grooved track, holes and turnstiles: what to build

Mocks: open `index.html` (scenes along the bottom). Nothing here touches the live game.
Sizes are in cells. `physics.js` is the mock's own physics, `build.js` the models.

## Settled by Mike

- **Track** is the plain wood one: a marble keeps its own direction. **Boosted track** drives marbles. It's green like the lift.
- **Today's saved track loads as boosted track**, so every saved machine keeps working. Only new pieces can be plain.
- Track is a block with a groove and no walls. Wall is a raised piece of wood. The stopper stays pink. No arrows on ramps. No bloom.
- Still Mike's pick: the whole boosted block green (scene "Counter, new look"), or wood with only the groove and arrows green ("Counter, green groove", or add `&lined` to any scene).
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
| Hole | dips 0.04 below the groove |
| Drain | radius 0.31, goes all the way down |
| Pusher panels | bottom edge at 0.34, so they clear the blocks |

A corner's groove is a quarter circle of radius 0.5. Marbles have to follow that arc, or they cut through the wood.

## Rules

1. **Track (plain):** straight on, guided around corners, straight over crossings. If no groove carries on, it bounces back.
2. **Floor:** exact physics. Head-on bounces both straight back. The blueprint around it stays as wild as today.
3. **Hole:** holds one marble. A shove sends it out of the groove nearest the way it was shoved. A second marble rolling in bumps the first one out and takes its place.
4. **Stopper and hole are both needed.** Two marbles into a stopper, two out, and it's empty again. A hole always keeps the last one.
5. **Turnstile, plus:** a push turns it a quarter turn, then it clicks into place. The next arm shoves a marble waiting at a corner the way that arm was moving. If there's no groove that way, it takes the other one.
6. **Turnstile, minus:** the same, but it only reaches two corners, and after a turn the arms lie along the lane. The way is then open until something turns it back.
7. **Turnstiles turn each other** when their middles are 2 across and 1 over. Neighbors turn opposite ways. Loops are allowed. Two can't share cells.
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
| Another turnstile's arm | They turn each other |
| Wall, pusher, ramp, lift, Flipper, Seesaw, source, stopper | Turns red, can't be placed |

So a turnstile only ever stops for a marble, never against a part.

## Logic gates

`../gates/gates.js` builds NOT, AND, OR, XOR, NAND, NOR, XNOR, a half adder and a full adder from today's parts.
**A marble in the Stopper is a yes.** The Stopper keeps one marble and lets both go when a second comes, so it's full after 1 or 3 marbles and empty after 0 or 2.

- XOR: both jars roll into the Stopper.
- OR: a Flipper sends the first marble to the Stopper and the second down a drain. AND is the same Flipper started the other way.
- NOT, NAND, NOR, XNOR: the same, plus a jar that always sends one marble. A second one takes it away, so yes becomes no.
- Half adder: the Stopper is the sum. The two marbles it lets go make the carry.

`gates.test.mjs` checks every input in the real engine.

- They're right **once per Restart**, because the answer stays in the Stopper. Clicking a bulb restarts the machine.
- A jar that's off drops nothing.
- **A hole and a plus turnstile make a NOT that never needs a restart** (scene "NOT"): a marble waits every round. If A drops one, the wheel sends it left. If not, the next round's marble bumps it out the back. So the answer comes out one round late.
- That one is right for 8 rounds in the mock's physics, not yet in the real engine. AND this way (two holes, two turnstiles) is not tested.

## Checks

`node --test physics.test.mjs` and `node --test ../gates/gates.test.mjs`. Largest overlap between any two things: 0.0005 of a cell.
`node draw.mjs <folder>` draws the two measured pictures.
