# Makes facelift/main.js and index.html from the live game, so the mocks run the real rules and levels.
# It starts from the game as it was at REV, so the live game can move on without breaking the mocks.
import re, pathlib, subprocess
here = pathlib.Path(__file__).resolve().parent
REV = "9499c98"
live = lambda f: subprocess.check_output(["git", "show", f"{REV}:time-combinator/{f}"], cwd=here, text=True)
m = live("main.js")
def sub(a, b, n=1):
    global m
    assert m.count(a) >= 1, a[:80]
    m = m.replace(a, b) if n == 0 else m.replace(a, b, n)
for f in ("engine", "sound", "levels"): m = re.sub(rf'"\./{f}\.js\?v=\d+"', f'"./{f}.js"', m)
# its own copies, so a change to the live game can't break the mocks
sounds = lambda t: t
(here / "sounds").mkdir(exist_ok=True)
for f in subprocess.check_output(["git", "ls-tree", "--full-tree", "-r", "--name-only", f"{REV}:time-combinator/sounds"], cwd=here, text=True).split(): (here / "sounds" / f).write_bytes(subprocess.check_output(["git", "show", f"{REV}:time-combinator/sounds/{f}"], cwd=here))
for f in ("engine.js", "sound.js", "levels.js", "style.css"): (here / f).write_text(sounds(re.sub(r"\.js\?v=\d+", ".js", live(f))))
sub('// ---------- look ----------', 'import { K, LOOK_ID, tile, self, badge, tag, through, world, doorTop, tagged, wallClock, clockOf, extentOf, CHEST_T, STAND, headlight, fate, NEW } from "./skins.js";\nimport { cables } from "./wires.js";\n// ---------- look ----------')
sub('"tc:', '"tcf:', 0)  # its own saved progress, apart from the real game's
sub('const PAL = [', 'const PAL = K ? K.sets : [')
sub('const hueColor = (step, a = 1) => {', '// clothes run from blue through purple and pink toward orange, fastest at first, and never come back round\nconst hueOf = (step) => 200 + 200 * (1 - Math.exp(-step / 20));\nconst hueColor = (step, a = 1) => {')
sub('const x = (step * HUE_STEP) % (2 * HUE_SPAN), h = HUE0 + (x < HUE_SPAN ? x : 2 * HUE_SPAN - x);', 'const h = hueOf(step);')
sub('85%, 66%', '${K.light ? "75%, 50%" : "85%, 74%"}')
sub('// the two colors of things that open doors', 'Object.assign(C, { ...(K.light ? { key: "#6b4300" } : {}), portal: K.cp, goal: K.goal, danger: K.danger, text: K.ink, muted: K.muted });\n// the two colors of things that open doors')
sub('function drawTile(ctx, type, x, y, s, o = {}) {', '''function drawTile(ctx, type, x, y, s, o = {}) {
  if (type === "floor" || type === "wall" || type === "doortop") return;
  if (type === "start" && o.icon) { drawCopy(ctx, { k: 0, local: 0, face: "down", keys: 0, batts: 0 }, x, y, s, { alpha: 1, noAge: true }); return; }
  if (type === "portal" && o.who && through) { through(ctx, x, y, s, { hue: hueOf(lifeOffset(o.who.k) + (o.who.local ?? 0)), face: "down", show: chest(o.who) }); return; }
  if (type !== "gate") { tile(ctx, type, x, y, s, o); if (o.tlabel) tag(ctx, x + s * .02, y + s * .02, s, o.tlabel); return; }''')
sub('function drawCopy(ctx, c, px, py, s, o) {', '''// what the screens on its chest and back say: how many turns it has lived, or with ?chest=t the level's turn
const chest = (c) => (CHEST_T ? Math.round(watch.shown) : lifeOffset(c.k) + (c.local ?? 0));
function drawCopy(ctx, c, px, py, s, o) {
  const Z = STAND.size; // the wheel touches the ground at STAND.at, and the rest of it rises from there
  self(ctx, px + s * (1 - Z) / 2, py + s * (STAND.at - STAND.foot * Z), s * Z, { show: o.noAge ? 0 : chest(c), roll: (px + py) / s, hue: hueOf(lifeOffset(c.k) + (c.local ?? 0)), face: c.face, live: o.live, rec: o.rec, alpha: o.alpha, age: o.noAge ? null : lifeOffset(c.k) + c.local, keys: c.keys, batts: c.batts, max: Math.max(battCap(S.L), c.batts || 0) });
  return;''')
# cables that fill with light, and stay off the clock on the wall
a = m.index("  // wires run down the middle of a tile; a color only"); z = m.index("// one tile's art; also used for the editor's", a)
m = m[:a] + '''  const held = new Set(f ? [...f.copies.filter((c) => c.here).map((c) => c.pos), ...f.crates] : []);
  const isOn = (i) => { const t = L.tiles[i]; return !!f && (t === "plate" ? held.has(i) : t === "lock" ? f.keys[i] > 0 : f.power?.[i] > 0); };
  cables(ctx, L, s, segs, PAL, isOn, (col) => !!f?.open?.[col], S.beat.fill);
}

''' + m[z:]
sub('const cost = (i) => (nodes', 'const clockAt = new Set(clockOf(L)?.tiles ?? []);\n    const cost = (i) => (clockAt.has(i) ? 9 : nodes')
# where a past self is headed: a thin wavering line of time, running on ahead of it
a = m.index("      ctx.strokeStyle = colorAt(c.k, c.local); ctx.globalAlpha = .4;"); z = m.index("    // knocked off course")
m = m[:a] + '''      const pts = [];
      for (let t = turn; t < d.forecast.frames.length; t++) {
        const fc = d.forecast.frames[t].copies[c.k];
        if (!fc || !(fc.here || fc.gone || fc.done)) break;
        let X = (fc.pos % L.w + .5) * s, Y = (Math.floor(fc.pos / L.w) + STAND.track) * s; const q = pts[pts.length - 1];
        if (!fc.here && q) { X = q[0] + (X - q[0]) * .45; Y = q[1] + (Y - q[1]) * .45; } // up to the edge of the portal
        if (!q || q[0] !== X || q[1] !== Y) pts.push([X, Y]);
        if (!fc.here) break;
      }
      if (pts.length > 1) fate(ctx, s, pts.map(([x, y]) => [x / s, y / s]), colorAt(c.k, c.local), L.tiles.map((t, i) => [i % L.w, Math.floor(i / L.w), t]).filter((q) => ["lock", "socket", "plate"].includes(q[2])));
      ctx.globalAlpha = 1;
    }
''' + m[z:]
# the clock on the wall, under the wires and everyone
sub('  // wires go on top of the tiles', '  if (LOOK_ID === "lab") wallClock(ctx, L, s, Math.round(watch.shown), $("clock").classList.contains("back"));\n  // wires go on top of the tiles')
# doors snap open and take their time closing, so walking in as one opens and out as it closes both look right
# cause before effect, inside one step: whoever moves reaches the plate or socket, the light runs down the cable, the door opens
sub('want = open ? 1 : 0;', 'b = S.beat, want = open ? 1 : 0;')
sub('step = (now - d.at) / 170;', 'from = b.on + (want ? b.fill : 0), step = Math.max(0, now - Math.max(d.at, from)) / (want ? b.open : 260);')
sub('const crateOn = new Set(f ? f.crates', 'const crateOn = new Set(g ? g.crates')
sub('t === "lock" ? f?.latched[i] : false', 't === "lock" ? g?.latched[i] : false')
sub('power: f?.power?.[i] ?? (t === "cell"', 'power: g?.power?.[i] ?? (t === "cell"')
sub('max: t === "cell" ? L.gateT[i] : Math.max(battCap(L), f?.power?.[i] ?? 0)', 'max: t === "cell" ? L.gateT[i] : Math.max(battCap(L), g?.power?.[i] ?? 0)')
sub('(f ? f.keys[i] : L.keys[i]) : 0 });', '(g ? g.keys[i] : L.keys[i]) : 0 });')
sub('const bt = f ? f.batts?.[i]', 'const bt = g ? g.batts?.[i]')
sub('const k = t === "lock" ? 0 : f ? f.keys[i]', 'const k = t === "lock" ? 0 : g ? g.keys[i]')
sub('  drawWires(ctx, L, s, f);\n  // copies', '  drawWires(ctx, L, s, g);\n  // copies')
sub('    const c = m.c, fx = m.from', '    const was = g !== f && !m.fadeIn ? g.copies[m.c.k] : null, c = was?.here ? { ...m.c, batts: was.batts, keys: was.keys } : m.c, fx = m.from')
sub('    let x = fx + (tx - fx) * ease, y = fy + (ty - fy) * ease;', '    // stepping through a door that is opening right now: wait a beat, then roll in under it\n    const e = m.late ? Math.pow(k, S.anim?.rolling ? 3 : 2.2) : ease;\n    let x = fx + (tx - fx) * e, y = fy + (ty - fy) * e;')
sub('  const crates = (after.crates || []).map(', '  const colorAtTile = (i) => Math.max(0, L.color[i] ?? 0);\n  if (!wrap) for (const m of moves) if (m.from !== m.to && L.tiles[m.to] === "door" && after.open?.[colorAtTile(m.to)] && !before.open?.[colorAtTile(m.to)]) m.late = true;\n  const crates = (after.crates || []).map(')
# steps: rolling on without a stop while a key is held or in the replay, easing to a stop otherwise
sub('const STEP_MS = 150;', 'const STEP_MS = 150; let lastAct = 0;\nS.beat = { on: 0, fill: 60, open: 80 };')
sub('  S.anim = { moves, crates, t0: now, dur: STEP_MS };', '  const rolling = !!S.replay || now - lastAct < HOLD_MS * 1.3, dur = S.replay ? REPLAY_TURN : rolling ? HOLD_MS : 210;\n  if (!S.replay) lastAct = now;\n  S.anim = { moves, crates, t0: now, dur, rolling, before: wrap ? null : before };\n  // the light starts as the wheel touches the edge of the plate, and the door is up before the next step\n  const c0 = wrap ? 0 : rolling ? .58 : .38; S.beat = { on: now + dur * c0, fill: dur * (rolling ? .16 : .2), open: dur * (rolling ? .2 : .3) };')
sub('  const at = now + STEP_MS;', '  const at = now + dur;')
sub('  const ease = 1 - (1 - k) * (1 - k);', '  const ease = S.anim?.rolling ? k : 1 - (1 - k) * (1 - k);')
# the floor and walls come from the world behind the board
sub('''    ctx.fillStyle = (x + y) % 2 ? C.floor : C.floorAlt;
    ctx.fillRect(x * s, y * s, s, s);
  }
  const onTile''', '''  }
  drawWorld(L, s);
  const onTile''')
sub('  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {\n    const i = y * L.w + x, t = L.tiles[i];\n    if (t !== "wall") { ctx.fillStyle = (x + y) % 2 ? C.floor : C.floorAlt; ctx.fillRect(x * s, y * s, s, s); }',
    '  if (LOOK_ID === "lab") { const k = L.h / (L.h + .7); ctx.translate(L.w * s * (1 - k) / 2, 0); ctx.scale(k, k); } // room for the wall under the last row\n  else { ctx.beginPath(); ctx.roundRect(0, 0, L.w * s, L.h * s, 6); ctx.clip(); }\n  world(ctx, L, s, 0, 0, LOOK_ID === "lab" ? { x0: -1, y0: 0, x1: L.w + 1, y1: L.h + 1 } : { x0: 0, y0: 0, x1: L.w, y1: L.h });\n  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {\n    const i = y * L.w + x, t = L.tiles[i];')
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
sub('  let s = Math.max(12, Math.floor(Math.min(r.width / L.w', '  const E = extentOf(L);\n  let s = Math.max(12, Math.floor(Math.min(r.width / L.w')
sub('const ox = r.left + (r.width - s * L.w) / 2, oy = r.top; // the board sits top-center in its box', 'const E = extentOf(L), ox = r.left + (r.width - s * (E.x0 + E.x1)) / 2, oy = r.top + (r.height - s * (E.y0 + E.y1)) / 2;')
# the outer walls run on past the board, so they don't have to fit: bigger tiles
sub('let s = Math.max(12, Math.floor(Math.min(r.width / L.w, r.height / L.h)', 'let s = Math.max(12, Math.floor(S.editing ? Math.min(r.width / L.w, r.height / L.h) : Math.min(r.width / (E.x1 - E.x0), r.height / (E.y1 - E.y0), Math.max(120, innerHeight * .19))')
# centered; when the walls run over, they run over at the sides and the top, never onto the timeline
sub('  geo = { s, dpr };', '  board.style.bottom = (r.height - h) / 2 - (S.editing ? 0 : (L.h - E.y0 - E.y1) / 2 * s) + "px"; board.style.marginLeft = (S.editing ? 0 : (L.w - E.x0 - E.x1) / 2 * s) + "px";\n  geo = { s, dpr };')
# what's in the socket or lock under someone shows on its corner, not over their head like something they carry
a = m.index("    if (t === \"socket\" && f.power[c.pos] > 0) {\n"); z = m.index("  // the first level points at its flag", a)
m = m[:a] + "  }\n" + m[z:]
sub('  // whoever a door crushed stays there', '  for (const c of f.copies) if (c.here && (g.power[c.pos] > 0 || (L.tiles[c.pos] === "lock" && g.keys[c.pos] > 0))) badge(ctx, (c.pos % L.w) * s, Math.floor(c.pos / L.w) * s, s, PAL[Math.max(0, L.color[c.pos])], g.power[c.pos] || null);\n  // whoever a door crushed stays there')
# timeline: little heads, the look's ink
a = m.index('    ctx.fillStyle = col; rr(ctx, 2, y - chip / 2'); b = m.index('    const stop = c.gone >= 0')
m = m[:a] + '    self(ctx, 0, y - rowH * .54, rowH * 1.02, { hue: hueOf(lifeOffset(c.k) + (here?.local ?? 0)), face: "down", live: isLive && S.mode !== "solved", age: null, keys: 0, batts: 0, noShadow: true });\n' + m[b:]
sub('chip = tight ? 11 : 16', 'chip = tight ? 13 : 20')
sub('ctx.fillStyle = "rgba(12,13,24,.55)"; ctx.fillRect(X(nowT) + 1', 'ctx.fillStyle = K.page + "8c"; ctx.fillRect(X(nowT) + 1')
sub('  if (name) startDemo();', '  document.body.classList.toggle("on-title", name === "title"); document.body.classList.toggle("on-levels", name === "levels");\n  if (name) startDemo();')
sub('buildTools();\nconst fromHash', '''document.body.classList.add("look-" + LOOK_ID, K.light ? "light" : "dark");
for (const [k, v] of Object.entries({ "--bg": K.page, "--text": K.ink, "--muted": K.muted, "--accent": K.accent, "--accent-hi": K.accent, "--on-accent": K.page, "--success": K.goal, "--danger": K.danger, "--font-display": `"${K.font}", system-ui, sans-serif`, "--scrim": K.scrim, "--panel": K.page, "--panel-2": K.page, "--border": K.muted })) document.documentElement.style.setProperty(k, v);
buildTools();
const fromHash''')
# the turn a portal leads to is drawn by the look
sub('tlabel: t === "gate"', 'tlabel: t === "portal" ? `t=${L.portalT?.[L.pairOf[i]] ?? 0}` : t === "gate"')
m = re.sub(r"  // each unused portal's .*?\n.*?\n", "", m, count=1)
# the tag stays readable with someone standing on the portal
sub('  // copies still waiting inside the portal', '  if (tagged) for (const c of f.copies) if (c.here && L.tiles[c.pos] === "portal" && !S.anim) tag(ctx, (c.pos % L.w) * s, Math.floor(c.pos / L.w) * s, s, `t=${L.portalT?.[L.pairOf[c.pos]] ?? 0}`);\n  // copies still waiting inside the portal')
sub('if (o.tlabel) tag(ctx, x + s * .02, y + s * .02, s, o.tlabel);', 'if (o.tlabel && tagged) tag(ctx, x, y, s, o.tlabel);')
# an open door's box hangs over whoever stands under it
# and nobody's hair pokes out over the top of the box
a = "    drawCopy(ctx, c, x * s, y * s, s, { alpha, live: !m.leaving && c.k === S.game.live && S.mode !== \"paradox\" && S.mode !== \"solved\" });"
# the tile itself and its cable say it's on, so no ring round whoever stands on it
sub('    if (!on) ctx.setLineDash([s * .07, s * .06]);\n', '    if (LOOK_ID === "lab") ctx.globalAlpha = 0; else if (!on) ctx.setLineDash([s * .07, s * .06]);\n')
sub('if (rows > 1) { ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(px - .75, laneTop, 1.5, rows * rowH); }', 'if (sim.copies.length > 1) { ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(px - .75, laneTop, 1.5, sim.copies.length * rowH); }')
# the timeline's handle in the look's ink
sub('ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(px - .75', 'ctx.fillStyle = K.ink; ctx.fillRect(px - .75')
sub('ctx.fillStyle = "#fff"; ctx.strokeStyle = "#0c0d18"; ctx.lineWidth = 2;\n  ctx.beginPath(); ctx.arc(px, hy', 'ctx.fillStyle = K.ink; ctx.strokeStyle = K.page; ctx.lineWidth = 2;\n  ctx.beginPath(); ctx.arc(px, hy')
sub("px = Math.round(X(turn));", "px = X(turn);")
# the way out here is an exit, not a flag
sub('Get to the flag', 'Get to the exit')
# whoever a door crushed: still them, squashed flat
a = m.index("    const x = (c.pos % L.w) * s, y = Math.floor(c.pos / L.w) * s, w = s * .8, h = s * .24"); z = m.index("  }\n", m.index('ctx.stroke(); ctx.lineCap = "butt";', a))
m = m[:a] + """    ctx.save(); ctx.translate((c.pos % L.w - .12) * s, (Math.floor(c.pos / L.w) + .62) * s); ctx.scale(1.24, .36);
    self(ctx, 0, 0, s, { hue: hueOf(lifeOffset(c.k) + c.local), face: "down", age: null, keys: 0, batts: 0, crushed: true }); ctx.restore();
""" + m[z:]
sub('  const onTile = new Set(f ? f.copies', '  // until the step lands, plates, sockets and hands are as they were\n  const g = S.anim?.before && performance.now() < S.beat.on ? S.anim.before : f;\n  const onTile = new Set(g ? g.copies')
# in the replay, the clock has to be back at 0 before the next turn
sub('back && far > 1 ? Math.min(900', 'back && far > 1 ? S.replay ? 240 : Math.min(900')
# everything that stands up is drawn from the back of the room to the front: a door's box over whoever is still
# behind it, a crate over whoever is behind the crate, a robot over whoever is behind the robot
sub("    drawTile(ctx, \"crate\", x * s, y * s, s);\n  });", "    stands.push([y + .95, () => drawTile(ctx, \"crate\", x * s, y * s, s)]);\n  });\n  if (doorTop) L.tiles.forEach((t, i) => { if (t === \"door\" && f.open?.[Math.max(0, L.color?.[i] ?? 0)]) { const x = i % L.w, y = Math.floor(i / L.w); stands.push([y + .15, () => doorTop(ctx, x * s, y * s, s, { col: L.color?.[i], open: true })]); } });\n  stands.sort((a, b) => a[0] - b[0]);\n  const upTo = (y) => { while (stands.length && stands[0][0] <= y) stands.shift()[1](); };")
sub("  (f.crates || []).forEach((pos, ci) => {", "  const stands = [];\n  (f.crates || []).forEach((pos, ci) => {")
sub("  for (const m of shown) {", "  const rowOf = (m) => Math.floor(m.from / L.w) + (Math.floor(m.to / L.w) - Math.floor(m.from / L.w)) * ease;\n  for (const m of [...shown].sort((a, b) => rowOf(a) - rowOf(b))) {")
sub("    drawCopy(ctx, c, x * s, y * s, s, {", "    upTo(y + STAND.at);\n    drawCopy(ctx, c, x * s, y * s, s, {")
sub("  for (const c of f.copies) if ((c.here || c.dead) && L.tiles[c.pos] === \"door\"", "  upTo(Infinity);\n  for (const c of f.copies) if ((c.here || c.dead) && L.tiles[c.pos] === \"door\"")
# no label peeking out from behind whoever stands on the portal
sub('t === "portal" ? `t=', 't === "portal" ? onTile.has(i) ? "" : `t=')
# the part still to come in each row, easier to see on a dark page
sub('ctx.globalAlpha = .28; ctx.fillRect(xm', 'ctx.globalAlpha = K.light ? .28 : .6; ctx.fillRect(xm')
sub('K.page + "8c"', 'K.page + (K.light ? "8c" : "4d")')
# which robot is yours: its headlight on the floor, and past selves' faces as recordings
sub('live: !m.leaving && c.k === S.game.live && S.mode !== "paradox" && S.mode !== "solved" });', 'live: !m.leaving && c.k === S.game.live && playing, rec: c.k !== S.game.live && playing });')
sub('face: "down", live: isLive && S.mode !== "solved", age', 'face: "down", live: isLive && S.mode !== "solved", rec: !isLive && S.mode !== "solved", age')
sub('  for (const m of [...shown].sort(', '  const playing = S.mode !== "paradox" && S.mode !== "solved";\n  for (const m of [...shown].sort(')
# the headlight lies on the bare floor, under plates, cables and tracks, so it never changes their colors.
# belts, doorways and portals cover the floor, so there it's drawn again on top of them
sub('  drawWorld(L, s);\n', """  drawWorld(L, s);
  const light = (types) => {
    const moves = S.anim ? S.anim.moves : f?.copies.filter((c) => c.here).map((c) => ({ c, from: c.pos, to: c.pos }));
    const m = S.mode !== "paradox" && S.mode !== "solved" && !S.editing && moves?.find((m) => m.c.k === S.game.live && !m.leaving);
    if (!m) return;
    const at = (i, j) => (i < 0 || j < 0 || i >= L.w || j >= L.h ? "wall" : L.tiles[j * L.w + i]), solid = (i, j) => ["wall", "cell"].includes(at(i, j));
    const shut = (i, j) => solid(i, j) || (at(i, j) === "door" && !f.open?.[Math.max(0, L.color[j * L.w + i] ?? 0)]);
    const k = S.anim ? Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur) : 1, e = m.late ? Math.pow(k, S.anim?.rolling ? 3 : 2.2) : S.anim?.rolling ? k : 1 - (1 - k) * (1 - k);
    const tx = m.to % L.w, ty = Math.floor(m.to / L.w), x = m.from % L.w + (tx - m.from % L.w) * e, y = Math.floor(m.from / L.w) + (ty - Math.floor(m.from / L.w)) * e;
    const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1] }[m.c.face] ?? [0, 1], open = [];
    let n = 0; while (n < 3 && !shut(tx + dx * (n + 1), ty + dy * (n + 1)) && !f.crates?.includes((ty + dy * (n + 1)) * L.w + tx + dx * (n + 1))) n++;
    for (let j = ty - 3; j <= ty + 3; j++) for (let i = tx - 3; i <= tx + 3; i++) if (!shut(i, j) && (!types || types.includes(at(i, j)))) open.push([i, j]);
    if (open.length) headlight(ctx, s, x + .5, y + STAND.at, m.c.face, Math.min(2.1, n + (dy < 0 ? 1.1 : .75)), open, types ? null : solid);
  };
  light();
""")
sub('  if (LOOK_ID === "lab") wallClock(', '  light(["belt", "door", "portal"]);\n  if (LOOK_ID === "lab") wallClock(')
# loose keys and batteries lie on top of cables and the line of time
sub('    if (bt > 0) drawTile(ctx, "battery"', '    if (bt > 0 && LOOK_ID !== "lab") drawTile(ctx, "battery"')
sub('    const k = t === "lock" ? 0 : g ? g.keys[i] : L.keys[i];\n    if (k > 0) {', '    const k = t === "lock" ? 0 : g ? g.keys[i] : L.keys[i];\n    if (k > 0 && LOOK_ID !== "lab") {')
sub('  drawWires(ctx, L, s, g);\n', """  drawWires(ctx, L, s, g);
  if (LOOK_ID === "lab") L.tiles.forEach((t, i) => {
    const x = (i % L.w) * s, y = Math.floor(i / L.w) * s, n = (g ?? L).batts?.[i], k = t === "lock" ? 0 : (g ?? L).keys[i];
    if (n > 0) drawTile(ctx, "battery", x, y, s, { power: n });
    if (k > 0) drawTile(ctx, "key", x, y, s);
    if (k > 1) { ctx.fillStyle = C.key; ctx.font = `700 ${Math.round(s * .22)}px "JetBrains Mono"`; ctx.textAlign = "right"; ctx.fillText(k, x + s * .92, y + s * .3); }
  });
""")
# the color of the moment runs smoothly from one turn's to the next
import re as _re
m = m.replace("const colorOf = (k) => colorAt(k, 0);", """const colorOf = (k) => colorAt(k, 0);
const aged = (c) => {
  const b = S.anim?.before?.copies[c.k], now = c.local ?? 0; if (!b?.here || b.local == null) return lifeOffset(c.k) + now;
  return lifeOffset(c.k) + now + (b.local - now) * (1 - Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur));
};""", 1)
for a, z in [("hueOf(lifeOffset(o.who.k) + (o.who.local ?? 0))", "hueOf(aged(o.who))"), ("hue: hueOf(lifeOffset(c.k) + (c.local ?? 0)), face: c.face,", "who: o.leaving ? undefined : c.k, hue: hueOf(aged(c)), face: c.face,"), ("hueOf(lifeOffset(c.k) + (here?.local ?? 0))", "hueOf(here ? aged(here) : lifeOffset(c.k))"), ("const col = colorAt(c.k, here?.local ?? 0);", "const col = here ? hueColor(aged(here)) : colorAt(c.k, 0);"), ("fate(ctx, s, pts.map(([x, y]) => [x / s, y / s]), colorAt(c.k, c.local),", "fate(ctx, s, pts.map(([x, y]) => [x / s, y / s]), hueColor(aged(c)),"), ('batts: 0, noShadow: true });', 'batts: 0, noShadow: true, icon: true });')]:
    sub(a, z)
sub("power: g?.power?.[i]", 'across: t === "door" && ["wall", "cell"].includes(L.tiles[i - L.w]) && ["wall", "cell"].includes(L.tiles[i + L.w]), power: g?.power?.[i]')  # the way through runs left to right
sub("power: g?.power?.[i]", "stood: onTile.has(i) || crateOn.has(i), power: g?.power?.[i]")
# ?view=tilt or iso: the look test in 3D (view3d.js). What stands up is left out of the flat board and handed over instead
sub('const board = $("board"), bctx = board.getContext("2d");', """const board = $("board"), bctx = board.getContext("2d");
let view3 = null, up3 = null; // up3: what stands up this frame, while the 3D view is on
if (["tilt", "iso"].includes(new URLSearchParams(location.search).get("view"))) import("./view3d.js").then((m) => { view3 = m.make(board); window.__view3 = view3; });""")
sub('function drawTile(ctx, type, x, y, s, o = {}) {\n', """function drawTile(ctx, type, x, y, s, o = {}) {
  if (up3 && ctx === bctx) {
    if (["door", "doortop", "crate", "goal", "plate"].includes(type)) return;
    if (type === "battery" || type === "key") { up3.loose.push({ x: x / s, y: y / s, type, n: o.power, max: battCap(S.L) }); return; }
    if (type === "portal" && o.who) { up3.robots.push({ k: "in" + o.who.k, x: x / s, y: y / s, face: "down", show: chest(o.who), hue: hueOf(aged(o.who)), dim: true }); o = { ...o, who: null }; }
  }
""")
sub('  const Z = STAND.size;', """  if (up3 && ctx === bctx) { up3.robots.push({ k: c.k + (o.leaving ? "out" : ""), x: px / s, y: py / s, face: c.face, show: chest(c), hue: hueOf(aged(c)), live: o.live, alpha: o.alpha, keys: c.keys, batts: c.batts, max: Math.max(battCap(S.L), c.batts || 0) }); return; }
  const Z = STAND.size;""")
sub('  drawWorld(L, s);\n', """  up3 = view3 && !S.editing ? { loose: [], robots: [], tags: [], crates: [] } : null; view3?.show(!!up3);
  if (up3) { if (worldKey !== "3d") { worldKey = "3d"; const w = $("world"); w.width = w.height = 1; document.body.style.background = K.page; } } else drawWorld(L, s);
""")
sub('  light();\n', '  if (!up3) light();\n'); sub('  light(["belt", "door", "portal"]);\n  if (LOOK_ID === "lab") wallClock(', '  if (!up3) light(["belt", "door", "portal"]);\n  if (LOOK_ID === "lab" && !up3) wallClock(')
sub('stands.push([y + .95, () => drawTile(ctx, "crate"', 'if (up3) up3.crates.push([x, y]); else stands.push([y + .95, () => drawTile(ctx, "crate"')
sub('L.tiles[c.pos] === "lock" && g.keys[c.pos] > 0))) badge(', 'L.tiles[c.pos] === "lock" && g.keys[c.pos] > 0))) if (up3) up3.tags.push({ x: c.pos % L.w, y: Math.floor(c.pos / L.w), col: Math.max(0, L.color[c.pos]), n: g.power[c.pos] || null }); else badge(')
sub('  if (doorTop) L.tiles.forEach(', '  if (doorTop && !up3) L.tiles.forEach(')
sub('  // the editor: a see-through ghost of the tool', '  if (up3) view3.draw({ L, wires: wiresOf(L), ...up3, pressed: (i) => onTile.has(i) || crateOn.has(i), lift: (i) => lifts.v[i]?.k ?? 0, clock: Math.round(watch.shown), back: $("clock").classList.contains("back") });\n  // the editor: a see-through ghost of the tool')
# what slid to a socket's corner, and the exit's sign, over whatever is next to them
sub("  // whoever a door crushed stays there", "  if (NEW) L.tiles.forEach((t, i) => { if (t === 'goal') drawTile(ctx, 'goalsign', (i % L.w) * s, Math.floor(i / L.w) * s, s); });\n  // whoever a door crushed stays there")
# the line of what's to come: from where the robot is this moment, each part in the color it will have there
sub('      const pts = [];\n      for (let t = turn; t < d.forecast', """      const pts = [], from = NEW && whereNow(c);
      if (from?.[2]) pts.push([from[0] * s, from[1] * s, aged(c)]);
      for (let t = turn; t < d.forecast""")
sub('(Math.floor(fc.pos / L.w) + STAND.track) * s; const q', '(Math.floor(fc.pos / L.w) + (NEW ? .52 : STAND.track)) * s; const q')
sub('pts.push([X, Y]);\n        if (!fc.here) break;', 'pts.push([X, Y, lifeOffset(c.k) + (fc.local ?? 0)]);\n        if (!fc.here) break;')
sub('fate(ctx, s, pts.map(([x, y]) => [x / s, y / s]), hueColor(aged(c)), L.tiles.map((t, i) => [i % L.w, Math.floor(i / L.w), t]).filter((q) => ["lock", "socket", "plate"].includes(q[2])));', 'fate(ctx, s, pts.map(([x, y, a]) => [x / s, y / s, a]), hueColor(aged(c)), L.tiles.map((t, i) => [i % L.w, Math.floor(i / L.w), t]).filter((q) => ["lock", "socket", "plate"].includes(q[2])), hueColor);')
# over the cables, under the robots. Its own robot's tile doesn't cut it, so it runs all the way in
sub("      if (pts.length > 1) fate(ctx, s, pts.map(", "      if (pts.length > 1) lines.push(() => fate(ctx, s, pts.map(")
sub('.includes(q[2])), hueColor);', '.includes(q[2]) && q[1] * L.w + q[0] !== c.pos), hueColor, f.copies.filter((q) => q !== c && q.here).map(whereNow)));')
sub("  // where the ghosts are headed if you wait\n", """  // where the ghosts are headed if you wait\n  const lines = [];
  // the middle of a robot this moment, in squares, and whether it's on its way somewhere
  const whereNow = (c) => {
    const at = (i) => [i % L.w + .5, Math.floor(i / L.w) + .52], mv = S.anim?.moves.find((m) => m.c.k === c.k && !m.leaving);
    if (!mv || mv.from === mv.to || mv.fadeIn) return [...at(c.pos), false];
    const q = Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur), e = mv.late ? Math.pow(q, S.anim.rolling ? 3 : 2.2) : S.anim.rolling ? q : 1 - (1 - q) * (1 - q), [a, b] = [at(mv.from), at(mv.to)];
    return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, true];
  };\n""")
sub("  drawWires(ctx, L, s, g);\n", "  drawWires(ctx, L, s, g);\n  for (const line of lines) line();\n")
# no rings pulsing on the exit
sub("  if (S.levelId === LEVELS[0].id && S.mode", "  if (!NEW && S.levelId === LEVELS[0].id && S.mode")
# once round the rainbow every 100 turns, like the two digits on the screens
sub("const hueOf = (step) => 200 + 200 * (1 - Math.exp(-step / 20));", "const hueOf = (step) => NEW ? 200 + step * 3.6 : 200 + 200 * (1 - Math.exp(-step / 20));")
# the clock cuts to the turn, both ways
sub("  watch.shown = watch.from + (watch.to - watch.from) * ease;", "  watch.shown = NEW ? watch.to : watch.from + (watch.to - watch.from) * ease;")
# the timeline: the color of every turn, not only this one
sub('      ctx.fillStyle = col; ctx.fillRect(x0 - th, y - th, xm - x0 + th, th * 2);', """      if (NEW) { const g = ctx.createLinearGradient(x0, 0, x1, 0), n = Math.max(1, Math.min(60, to - from)); for (let i = 0; i <= n; i++) g.addColorStop(i / n, hueColor(lifeOffset(c.k) + (to - from) * i / n)); ctx.fillStyle = g; } else ctx.fillStyle = col;
      ctx.fillRect(x0 - th, y - th, xm - x0 + th, th * 2);""")
sub('ctx.globalAlpha = K.light ? .28 : .6; ctx.fillRect(xm', 'ctx.globalAlpha = K.light ? .28 : NEW ? .42 : .6; ctx.fillRect(xm')
# ?level=<id> opens that level
m += '\n{ const lv = LEVELS.find((l) => l.id === new URLSearchParams(location.search).get("level")); if (lv) playLevel(lv); }\n'
(here / "main.js").write_text("// made by build.py from ../main.js; don't edit by hand\n" + m)
h = live("index.html")
h = re.sub(r'\?v=\d+', '', h)
h = h.replace('href="favicon', 'href="../favicon').replace('../shared/', '../../shared/').replace('href="style.css"', 'href="style.css" />\n  <link rel="stylesheet" href="look.css"')
h = h.replace('family=Space+Grotesk:wght@400;600;700&', 'family=Space+Grotesk:wght@400;600;700&family=Outfit:wght@400;600;700;800&family=Fredoka:wght@400;500;600;700&family=Bricolage+Grotesque:wght@400;600;700;800&')
h = h.replace('<body>', '<body>\n  <canvas id="world" aria-hidden="true"></canvas>').replace('<title>Time Combinator</title>', '<title>Time Combinator facelift mock</title>\n  <meta name="robots" content="noindex" />')
h = h.replace('<meta charset="utf-8" />', '<meta charset="utf-8" />\n  <script type="importmap">{ "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/" } }</script>', 1)
(here / "index.html").write_text(h)
