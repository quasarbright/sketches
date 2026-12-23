# Mock: an exit you can see the robot go through. Makes a copy of the live game (at REV) with that added.
# ?exit=lift (an elevator), ?exit=hatch (a hatch in the floor), ?exit=now (as the game is)
import re, pathlib, subprocess
here = pathlib.Path(__file__).resolve().parent
REV = "b1ffabe"
live = lambda f: subprocess.check_output(["git", "show", f"{REV}:time-combinator/{f}"], cwd=here, text=True)
clean = lambda t: re.sub(r"\.(js|css)\?v=\d+", r".\1", t)
for f in ("engine.js", "sound.js", "levels.js", "look.js", "cables.js", "turns.js", "style.css"): (here / f).write_text(clean(live(f)).replace('"sounds/', '"../../sounds/').replace("./sounds/", "../../sounds/"))
(here / "index.html").write_text(clean(live("index.html")).replace("../shared/", "../../../shared/").replace('href="favicon', 'href="../../favicon').replace("tc:look", "tcx:look"))
t = ""
def sub(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:90])
    t = t.replace(a, b)
t = clean(live("art.js"))
sub('import { digitsOf } from "./turns.js";', 'import { digitsOf } from "./turns.js";\nimport { EXIT, exitBack } from "./exit.js";')
sub('  if (type === "goal") {\n', '  if (type === "goal" && EXIT !== "now") return exitBack(c, { R, P });\n  if (type === "goal") {\n')
# what it holds is pulled in close as it stops in the exit, so the doors can shut on all of it
sub("o.battsIn ?? 1, .87,", "o.battsIn ?? 1, .87 - .21 * (o.tuck ?? 0),")
sub("o.keysIn ?? 1, .11,", "o.keysIn ?? 1, .11 + .21 * (o.tuck ?? 0),")
sub("c.save(); c.translate(x, y); c.scale(k, k); draw(); c.restore(); R(c, .5 + side * .21 - .04, .64, .08, .1, .035, col(-18)); };", "const hand = () => R(c, .5 + side * .21 - .04, .64, .08, .1, .035, col(-18)); if (o.tuck) hand(); c.save(); c.translate(x, y); c.scale(k, k); draw(); c.restore(); if (!o.tuck) hand(); };")
(here / "art.js").write_text(t)
t = clean(live("main.js")).replace('"tc:', '"tcx:')
sub('import { hueOf } from "./turns.js";', 'import { hueOf } from "./turns.js";\nimport { EXIT, exitFront, exitDoors } from "./exit.js";')
# robots never fade: when the replay goes back to t=0 the world may, but they're swapped in solid
i = t.index("    const alpha = (m.fadeIn || m.appear) && !cuts ? ease"); j = t.index(", live = !m.leaving", i)
t = t[:i] + "    if (m.vanish) continue;\n    const alpha = 1" + t[j:]
sub("    else drawCopy(ctx, c, x * s, y * s, s, { alpha, live, age });", "    else drawCopy(ctx, c, x * s, y * s, s, { alpha, live, age, tuck: m.leaving && m.c.done ? Math.max(0, e * 2 - 1) : 0 });")
sub('  L.tiles.forEach((t, i) => { if (t === "goal") drawTile(ctx, "goalsign", (i % L.w) * s, Math.floor(i / L.w) * s, s); });', '''  if (EXIT === "now") L.tiles.forEach((t, i) => { if (t === "goal") drawTile(ctx, "goalsign", (i % L.w) * s, Math.floor(i / L.w) * s, s); });
  else L.tiles.forEach((t, i) => {
    if (t !== "goal") return;
    // the doors shut once whoever is leaving has stopped in the middle, and open again when time goes back
    const out = f.copies.find((c) => c.done), q = exitDoors(L, !!out && !(S.anim && S.anim.moves.some((m) => m.leaving && m.c.done))), X = (i % L.w) * s, Y = Math.floor(i / L.w) * s;
    if (out && !S.anim && q < 1) drawCopy(ctx, out, X, Y, s, { alpha: 1, live: false, age: ageOf(out), tuck: 1 });
    exitFront(ctx, X, Y, s, q);
  });''')
sub("live: o.live, small: o.small, alpha: o.alpha });\n}", "live: o.live, small: o.small, alpha: o.alpha, tuck: o.tuck });\n}")
(here / "main.js").write_text(t)
