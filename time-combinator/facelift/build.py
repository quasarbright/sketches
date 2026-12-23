# Makes facelift/main.js and index.html from the live game, so the mocks run the real rules and levels.
# It starts from the game as it was at REV, so the live game can move on without breaking the mocks.
import re, pathlib, subprocess
here = pathlib.Path(__file__).resolve().parent
REV = "4926189"
live = lambda f: subprocess.check_output(["git", "show", f"{REV}:time-combinator/{f}"], cwd=here, text=True)
m = live("main.js")
def sub(a, b, n=1):
    global m
    assert m.count(a) >= 1, a[:80]
    m = m.replace(a, b) if n == 0 else m.replace(a, b, n)
for f in ("engine", "sound", "levels"): m = re.sub(rf'"\./{f}\.js\?v=\d+"', f'"./{f}.js"', m)
# its own copies, so a change to the live game can't break the mocks
for f in ("engine.js", "sound.js", "levels.js", "style.css"): (here / f).write_text(re.sub(r"\.js\?v=\d+", ".js", live(f)))
sub('// ---------- look ----------', 'import { K, LOOK_ID, tile, self, charge, tag, through, world, doorTop, pocketwatch } from "./skins.js";\n// ---------- look ----------')
sub('"tc:', '"tcf:', 0)  # its own saved progress, apart from the real game's
sub('const PAL = [', 'const PAL = K ? K.sets : [')
sub('const hueColor = (step, a = 1) => {', 'const hueOf = (step) => { const x = (step * HUE_STEP) % (2 * HUE_SPAN); return HUE0 + (x < HUE_SPAN ? x : 2 * HUE_SPAN - x); };\nconst hueColor = (step, a = 1) => {')
sub('85%, 66%', '${K.light ? "75%, 50%" : "85%, 74%"}')
sub('// the two colors of things that open doors', 'Object.assign(C, { portal: K.cp, goal: K.goal, danger: K.danger, text: K.ink, muted: K.muted });\n// the two colors of things that open doors')
sub('function drawTile(ctx, type, x, y, s, o = {}) {', '''function drawTile(ctx, type, x, y, s, o = {}) {
  if (type === "floor" || type === "wall") return;
  if (type === "start" && o.icon) { drawCopy(ctx, { k: 0, local: 0, face: "down", keys: 0, batts: 0 }, x, y, s, { alpha: 1, noAge: true }); return; }
  if (type !== "gate") { tile(ctx, type, x, y, s, o); if (o.tlabel) tag(ctx, x + s * .02, y + s * .02, s, o.tlabel); return; }''')
sub('function drawCopy(ctx, c, px, py, s, o) {', '''function drawCopy(ctx, c, px, py, s, o) {
  self(ctx, px, py, s, { hue: hueOf(lifeOffset(c.k) + (c.local ?? 0)), face: c.face, live: o.live, alpha: o.alpha, age: o.noAge ? null : lifeOffset(c.k) + c.local, keys: c.keys, batts: c.batts, max: Math.max(battCap(S.L), c.batts || 0) });
  return;''')
sub('ctx.strokeStyle = on ? P.pale : P.main; ctx.globalAlpha = 1;', 'ctx.strokeStyle = K.light ? (on ? P.main : P.mid) : on ? P.pale : P.main; ctx.globalAlpha = 1;')
sub('({ cell: .18, plate: .3 }','({ cell: .42, plate: .4 }')
# where a past self is headed: faint footprints, so only wires are dotted lines
a = m.index("      ctx.strokeStyle = colorAt(c.k, c.local); ctx.globalAlpha = .4;"); z = m.index("    // knocked off course")
m = m[:a] + """      const pts = [];
      for (let t = turn; t < d.forecast.frames.length; t++) {
        const fc = d.forecast.frames[t].copies[c.k];
        if (!fc || !fc.here) break;
        const X = (fc.pos % L.w + .5) * s, Y = (Math.floor(fc.pos / L.w) + .62) * s, q = pts[pts.length - 1];
        if (!q || q[0] !== X || q[1] !== Y) pts.push([X, Y]);
      }
      ctx.fillStyle = colorAt(c.k, c.local); ctx.globalAlpha = .5;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.hypot(bx - ax, by - ay) / s, ux = (bx - ax) / s / n, uy = (by - ay) / s / n;
        for (let j = 1; j <= Math.round(n * 3); j++) {
          const k = (j - .5) / Math.round(n * 3), side = (i * 3 + j) % 2 ? 1 : -1;
          ctx.save(); ctx.translate(ax + (bx - ax) * k - uy * side * s * .075, ay + (by - ay) * k + ux * side * s * .075); ctx.rotate(Math.atan2(uy, ux));
          ctx.beginPath(); ctx.ellipse(s * .025, 0, s * .055, s * .036, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(-s * .06, 0, s * .026, s * .028, 0, 0, 7); ctx.fill(); ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    }
""" + m[z:]
sub('ctx.setLineDash([s * .02, s * .12]);', 'ctx.setLineDash(on ? [] : [s * .02, s * .13]);')
# the floor and walls come from the world behind the board
sub('''    ctx.fillStyle = (x + y) % 2 ? C.floor : C.floorAlt;
    ctx.fillRect(x * s, y * s, s, s);
  }
  const onTile''', '''  }
  drawWorld(L, s);
  const onTile''')
sub('  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {\n    const i = y * L.w + x, t = L.tiles[i];\n    if (t !== "wall") { ctx.fillStyle = (x + y) % 2 ? C.floor : C.floorAlt; ctx.fillRect(x * s, y * s, s, s); }',
    '  ctx.beginPath(); ctx.roundRect(0, 0, L.w * s, L.h * s, 6); ctx.clip(); world(ctx, L, s, 0, 0, { x0: 0, y0: 0, x1: L.w, y1: L.h });\n  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {\n    const i = y * L.w + x, t = L.tiles[i];')
sub('// ---------- timeline: a row', '''// the whole window is the world: the level's walls carry on to the edges
let worldKey = null;
function drawWorld(L, s) {
  const cv = $("world"), r = board.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  const key = [r.left, r.top, s, W, H, dpr, L.tiles.join(""), S.screen, $("timeline-wrap").offsetHeight].join();
  if (key === worldKey) return; worldKey = key;
  cv.width = W * dpr; cv.height = H * dpr; const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  // the parts of the window with words or buttons on them, in tiles
  const pad = 6, keep = [".tc-head > *", "#timeline-wrap", ".tc-acts .btn", ".tc-pad .btn", ".tc-logo", ".tc-menu-list .btn", "mike-footer"].flatMap((q) => [...document.querySelectorAll(q)]).map((e) => e.getBoundingClientRect()).filter((e) => e.width)
    .map((e) => ({ x0: (e.left - pad - r.left) / s, x1: (e.right + pad - r.left) / s, y0: (e.top - pad - r.top) / s, y1: (e.bottom + pad - r.top) / s }));
  world(c, L, s, r.left, r.top, { keep, x0: Math.floor(-r.left / s) - 1, y0: Math.floor(-r.top / s) - 1, x1: Math.ceil((W - r.left) / s) + 1, y1: Math.ceil((H - r.top) / s) + 1 });
}

// ---------- timeline: a row''')
# the outer walls run on past the board, so they don't have to fit: bigger tiles
sub('Math.min(r.width / L.w, r.height / L.h, 112)', 'S.editing ? Math.min(r.width / L.w, r.height / L.h, 112) : Math.min(r.width / (L.w - 1.3), r.height / (L.h - .45), Math.max(120, innerHeight * .19))')
# centered; when the walls run over, they run over at the sides and the top, never onto the timeline
sub('  geo = { s, dpr };', '  board.style.bottom = Math.max(0, (r.height - h) / 2) + "px";\n  geo = { s, dpr };')
# charge shown above a socket someone stands on
m = re.sub(r'ctx\.fillStyle = "rgba\(12,13,24,\.82\)"; rr\(ctx, x \* s \+ s \* \.5 - s \* \.38.*?\n\s*battMeter\(.*?\n', 'charge(ctx, x * s + s * .5, y * s - s * .12, s * .9, f.power[c.pos], Math.max(battCap(L), f.power[c.pos]));\n', m, flags=re.S)
# timeline: little heads, the look's ink
a = m.index('    ctx.fillStyle = col; rr(ctx, 2, y - chip / 2'); b = m.index('    const stop = c.gone >= 0')
m = m[:a] + '    self(ctx, 0, y - rowH * .54, rowH * 1.02, { hue: hueOf(lifeOffset(c.k) + (here?.local ?? 0)), face: "down", live: isLive && S.mode !== "solved", age: null, keys: 0, batts: 0, noShadow: true });\n' + m[b:]
sub('chip = tight ? 11 : 16', 'chip = tight ? 13 : 20')
sub('ctx.fillStyle = "rgba(42,47,85,.6)";', 'ctx.fillStyle = K.ink; ctx.globalAlpha = .16;')
sub('ctx.fillRect(Math.round(X(t)), laneTop, 1, rows * rowH);', 'ctx.fillRect(Math.round(X(t)), laneTop, 1, rows * rowH);\n  ctx.globalAlpha = 1;')
sub('ctx.fillStyle = "rgba(12,13,24,.55)"; ctx.fillRect(X(nowT) + 1', 'ctx.fillStyle = K.page + "8c"; ctx.fillRect(X(nowT) + 1')
sub('  ctx.fillStyle = "#fff";\n  ctx.fillRect(px - 1.5', '  ctx.fillStyle = K.ink;\n  ctx.fillRect(px - 1.5')
sub('ctx.fillStyle = "#0c0d18"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(`t=${turn}`', 'ctx.fillStyle = K.page; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(`t=${turn}`')
sub('  if (name) startDemo();', '  document.body.classList.toggle("on-title", name === "title"); document.body.classList.toggle("on-levels", name === "levels");\n  if (name) startDemo();')
sub('buildTools();\nconst fromHash', '''document.body.classList.add("look-" + LOOK_ID, K.light ? "light" : "dark");
for (const [k, v] of Object.entries({ "--bg": K.page, "--text": K.ink, "--muted": K.muted, "--accent": K.accent, "--accent-hi": K.accent, "--on-accent": K.page, "--success": K.goal, "--danger": K.danger, "--font-display": `"${K.font}", system-ui, sans-serif`, "--scrim": K.scrim, "--panel": K.page, "--panel-2": K.page, "--border": K.muted })) document.documentElement.style.setProperty(k, v);
buildTools();
const fromHash''')
# a used portal keeps the self that went into it, part way through
sub('  S.drawn = []; //', '  if (through) for (const c of f.copies) if (c.gone && L.pins[c.via] != null && !(S.anim?.moves || []).some((m) => m.leaving && m.c.k === c.k)) { const p = L.pins[c.via], X = (p % L.w) * s, Y = Math.floor(p / L.w) * s; through(ctx, X, Y, s, { hue: hueOf(lifeOffset(c.k) + (c.local ?? 0)), face: "down" }); tag(ctx, X, Y, s, `t=${L.portalT?.[c.via] ?? 0}`); }\n  S.drawn = []; //')
# the tag stays readable with someone standing on the portal
sub('  // copies still waiting inside the portal', '  for (const c of f.copies) if (c.here && L.tiles[c.pos] === "portal" && !S.anim) tag(ctx, (c.pos % L.w) * s, Math.floor(c.pos / L.w) * s, s, `t=${L.portalT?.[L.pairOf[c.pos]] ?? 0}`);\n  // copies still waiting inside the portal')
sub('if (o.tlabel) tag(ctx, x + s * .02, y + s * .02, s, o.tlabel);', 'if (o.tlabel) tag(ctx, x, y, s, o.tlabel);')
# big screens: the timeline grows with everything else
sub('const W = Math.floor(wrap.getBoundingClientRect().width), H', 'const Z = bigUI(), W = Math.floor(wrap.getBoundingClientRect().width / Z), H')
sub('if (tl.width !== W * dpr || tl.height !== H * dpr) { tl.width = W * dpr; tl.height = H * dpr; tl.style.height = H + "px"; }', 'const pw = Math.round(W * dpr * Z), ph = Math.round(H * dpr * Z); if (tl.width !== pw || tl.height !== ph) { tl.width = pw; tl.height = ph; tl.style.height = H * Z + "px"; }')
i = m.index("function drawTimeline"); m = m[:i] + m[i:].replace("ctx.setTransform(dpr, 0, 0, dpr, 0, 0);", "ctx.setTransform(dpr * Z, 0, 0, dpr * Z, 0, 0);", 1)
sub('x = ev.clientX - r.left;\n  if (!tgeo)', 'x = (ev.clientX - r.left) / bigUI();\n  if (!tgeo)')
sub('// the whole window is the world', 'const bigUI = () => (innerWidth >= 1800 && innerHeight >= 950 ? Math.min(innerWidth / 1500, innerHeight / 860) : 1);\n// the whole window is the world')
sub('function sizeBoard() {', 'function sizeBoard() {\n  document.documentElement.style.setProperty("--z", bigUI());')
# an open door's box hangs over whoever stands under it
sub('  // copies still waiting inside the portal', '  if (doorTop) for (const c of f.copies) if (c.here && L.tiles[c.pos] === "door" && f.open?.[Math.max(0, L.color?.[c.pos] ?? 0)]) doorTop(ctx, (c.pos % L.w) * s, Math.floor(c.pos / L.w) * s, s, { col: L.color?.[c.pos], open: true });\n  // copies still waiting inside the portal')
# and nobody's hair pokes out over the top of the box
a = "    drawCopy(ctx, c, x * s, y * s, s, { alpha, live: !m.leaving && c.k === S.game.live && S.mode !== \"paradox\" && S.mode !== \"solved\" });"
sub(a, "    const under = doorTop && L.tiles[Math.round(y) * L.w + Math.round(x)] === \"door\" && Math.abs(y - Math.round(y)) + Math.abs(x - Math.round(x)) < .02;\n    ctx.save(); if (under) { ctx.beginPath(); ctx.rect((x - 1) * s, (y + .04) * s, 3 * s, 2 * s); ctx.clip(); }\n" + a + "\n    ctx.restore();")
# the pocketwatch at the bottom middle: its hand follows the turn, and spins back when you go through a portal
sub('function drawTimeline', """const watch = { at: 0, from: 0, to: 0, t0: 0, ms: 1 };
function drawWatch(turn) {
  const cv = $("watch"), w = cv.clientWidth; if (!w) return;
  const t = performance.now();
  if (turn !== watch.to) Object.assign(watch, { from: watch.at, to: turn, t0: t, ms: turn < watch.at - 1 ? Math.min(1100, 450 + 40 * (watch.at - turn)) : 160 });
  const k = Math.min(1, (t - watch.t0) / watch.ms), e = k < .5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
  watch.at = watch.from + (watch.to - watch.from) * e;
  const px = Math.round(w * bigUI() * (window.devicePixelRatio || 1)); if (cv.width !== px) { cv.width = px; cv.height = Math.round(px * 1.25); }
  const c = cv.getContext("2d"); c.setTransform(px, 0, 0, px, 0, 0); c.clearRect(0, 0, 1, 1.25); pocketwatch(c, watch.at, `t=${Math.round(watch.at)}`);
}
function drawTimeline""")
sub('ctx.fillText(`t=${turn}`', 'drawWatch(turn); ctx.fillText(`t=${turn}`')
# this copy of the game warned about the past self during correct play; the live game no longer does
m, n = re.subn(r"    if \(was != null && now == null\) return `<b style.*?\n", "", m); assert n == 1
(here / "main.js").write_text("// made by build.py from ../main.js; don't edit by hand\n" + m)
h = live("index.html")
h = re.sub(r'\?v=\d+', '', h)
h = h.replace('href="favicon', 'href="../favicon').replace('../shared/', '../../shared/').replace('href="style.css"', 'href="style.css" />\n  <link rel="stylesheet" href="look.css"')
h = h.replace('family=Space+Grotesk:wght@400;600;700&', 'family=Space+Grotesk:wght@400;600;700&family=Outfit:wght@400;600;700;800&family=Fredoka:wght@400;500;600;700&family=Bricolage+Grotesque:wght@400;600;700;800&')
h = h.replace('<body>', '<body>\n  <canvas id="world" aria-hidden="true"></canvas>').replace('<title>Time Combinator</title>', '<title>Time Combinator facelift mock</title>\n  <meta name="robots" content="noindex" />')
h = h.replace('        <button class="btn" data-act="restart"', '        <canvas id="watch" role="img" aria-label="Pocketwatch showing the turn"></canvas>\n        <button class="btn" data-act="restart"')
(here / "index.html").write_text(h)
