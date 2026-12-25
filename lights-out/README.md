# Lights Out

First-person stealth prototype. Cut the power, then steal the case by sound and flashlight glow.

- `rules.mjs` the game with no drawing in it, every number in `R`. `level.mjs` the room as a text map.
- `view.mjs`, `world.mjs`, `audio.mjs`, `main.mjs` drawing, models, sound, controls.
- `node --test` checks the rules. `node tools/explore.mjs` searches for ways to win.
- Serve the sketches folder and open `lights-out/`. Links that jump to a moment: `#lights #dark #forgot #steps #tap #beam #chase #shot #backup #down #close #middle #far #crate #case #caught #won`. `node tools/check-moments.cjs` opens each one and checks it shows what it says. Drag looks around when the mouse is not captured.
- `TODO.md` is the ideas list, `TRICKS.md` the tricks, `sounds.html` plays every sound.
