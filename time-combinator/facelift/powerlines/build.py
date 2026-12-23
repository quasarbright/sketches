# Mock: when each color is powered, on the timeline. Makes a copy of the live game (at REV) with that added.
# A hairline per color. ?lines=a (thicker when open), ?lines=b (all as thin), ?lines=now (as the game is)
import re, pathlib, subprocess
here = pathlib.Path(__file__).resolve().parent
REV = "eee8e78"
live = lambda f: subprocess.check_output(["git", "show", f"{REV}:time-combinator/{f}"], cwd=here, text=True)
clean = lambda t: re.sub(r"\.(js|css)\?v=\d+", r".\1", t)
for f in ("engine.js", "sound.js", "levels.js", "look.js", "art.js", "cables.js", "turns.js", "style.css"): (here / f).write_text(clean(live(f)).replace('"sounds/', '"../../sounds/').replace("./sounds/", "../../sounds/"))
(here / "index.html").write_text(clean(live("index.html")).replace("../shared/", "../../../shared/").replace('href="favicon', 'href="../../favicon').replace("tc:look", "tct:look"))
m = clean(live("main.js")).replace('"tc:', '"tct:')
def sub(a, b):
    global m
    assert m.count(a) == 1, (m.count(a), a[:90])
    m = m.replace(a, b)
sub('import { hueOf } from "./turns.js";', 'import { hueOf } from "./turns.js";\nimport { WAY, linesOf, linesHeight, drawLines, pointed, showPointed } from "./lines.js";')
sub("top = 4, bottom = 4;", "top = 4 + linesHeight(S.L), bottom = 4;")
sub("  for (const c of sim.copies) {\n    const y = laneTop + c.k * rowH + rowH / 2, isLive", "  const lineSigns = drawLines(ctx, S.L, sim, { X, W, end, px, laneTop, laneBot: laneTop + rows * rowH, tight, turn, rightPad });\n  for (const c of sim.copies) {\n    const y = laneTop + c.k * rowH + rowH / 2, isLive")
sub("end, tight });\n  if (S.mode === \"paradox\")", "end, tight });\n  signs.push(...lineSigns);\n  if (S.mode === \"paradox\")")
sub("ctx.fillRect(x, laneTop, X(end) - x, rows * rowH); ctx.fillStyle = C.danger; ctx.fillRect(x - 1, laneTop, 3, rows * rowH);", "ctx.fillRect(x, 1, X(end) - x, laneTop - 1 + rows * rowH); ctx.fillStyle = C.danger; ctx.fillRect(x - 1, 1, 3, laneTop - 1 + rows * rowH);")
sub("if (sim.copies.length > 1) { ctx.fillStyle = C.text; ctx.fillRect(px - .75, laneTop, 1.5, sim.copies.length * rowH); }", "if (sim.copies.length > 1 || linesHeight(S.L)) { ctx.fillStyle = C.text; ctx.fillRect(px - .75, 1, 1.5, laneTop - 1 + sim.copies.length * rowH); }")
# the robots' rows keep what the robot did itself: standing on a plate is on the color's line now
sub("let list = all[c.k].filter((d) => d.t <= upTo), xs;", 'let list = all[c.k].filter((d) => d.t <= upTo && (WAY === "now" || d.kind !== "plate")), xs;')
sub("  clearTimeout(signTimer);\n", "  clearTimeout(signTimer);\n  pointed.col = s?.col ?? null;\n")
sub("  for (const line of lines) line();\n", "  for (const line of lines) line();\n  showPointed(ctx, L, s, g);\n")
# no scrubbing while you play (Mike): no handle, no hint, and a press only says what's under it. The line for now stays
sub("  drawAhead(ctx, sim, nowT,", "  if (S.mode !== \"play\") drawAhead(ctx, sim, nowT,")
sub("  ctx.beginPath(); ctx.arc(px, hy, hr, 0, 7); ctx.fill(); ctx.stroke();\n}", "  if (S.mode !== \"play\") { ctx.beginPath(); ctx.arc(px, hy, hr, 0, 7); ctx.fill(); ctx.stroke(); }\n}")
sub('tl.addEventListener("pointerdown", (e) => {\n', 'tl.addEventListener("pointerdown", (e) => {\n  if (S.mode === "play") { if (!S.editing && tgeo) pointAtSign(e, true); return; }\n')
(here / "main.js").write_text(m)
