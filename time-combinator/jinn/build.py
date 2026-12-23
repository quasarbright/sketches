# Prototype: a locker that holds something out of the future. You can take a battery out of it that nobody has put in
# yet, as long as a later you puts one in at an earlier turn. Makes a copy of the live game (at REV) with that added.
#   python3 build.py, then node test.mjs. The levels are in levels.js, by hand
import re, pathlib, subprocess
here = pathlib.Path(__file__).resolve().parent
REV = "fb0d320"
live = lambda f: subprocess.check_output(["git", "show", f"{REV}:time-combinator/{f}"], cwd=here, text=True)
clean = lambda t: re.sub(r"\.(js|css)\?v=\d+", r".\1", t)
class File:
    def __init__(self, name): self.name, self.t = name, clean(live(name))
    def sub(self, a, b, n=1):
        assert self.t.count(a) == n, (self.name, self.t.count(a), a[:90])
        self.t = self.t.replace(a, b)
    def save(self): (here / self.name).write_text(self.t)
for f in ("look.js", "cables.js", "turns.js"): File(f).save()
s = File("sound.js"); s.sub("`sounds/", "`../sounds/"); s.save()
File("style.css").save()

# ---- the rule ----
e = File("engine.js")
e.sub('//   F  battery door:', '//   J  locker: opened with empty hands, it gives you a battery that never runs out, even if nobody has put one in\n//      yet. Then a later you has to put one in before that turn: finishing without that is a paradox\n//   F  battery door:')
e.sub('else if (c === "P") {', 'else if (c === "J") t = "locker";\n    else if (c === "P") {')
e.sub(': t === "goal" ? "G"', ': t === "locker" ? "J" : t === "goal" ? "G"')
e.sub("constructor(L, arrivals, n) {\n    this.L = L;", "constructor(L, arrivals, n, credit = true) {\n    this.L = L; this.credit = credit;")
e.sub("    this.latched = L.lockN.map(() => false);\n", "    this.latched = L.lockN.map(() => false);\n    // what's in each locker, and every time one was opened with empty hands: { i, k, t, owed } (owed: nobody had put\n    // anything in, so it came on credit). A locker gives something on credit once\n    this.locker = L.tiles.map(() => 0); this.opens = [];\n")
e.sub("w.L = this.L; w.exists", "w.L = this.L; w.credit = this.credit; w.locker = this.locker.slice(); w.opens = this.opens.slice(); w.exists")
e.sub('"sealed", "crates", "queue"]', '"sealed", "crates", "queue", "locker", "opens"]')
e.sub("  pickUp(c) {\n", "  pickUp(c, t = 0) {\n")
e.sub('    if (L.tiles[c.pos] === "socket") {\n', '''    if (L.tiles[c.pos] === "locker") {
      const i = c.pos;
      if (c.batts > 0) { if (!this.locker[i]) { this.locker[i] = c.batts; c.batts = 0; } }
      else if (this.locker[i]) { c.batts = this.locker[i]; this.locker[i] = 0; this.opens.push({ i, k: c.k, t, owed: false }); }
      else if (!this.opens.some((o) => o.i === i)) { this.opens.push({ i, k: c.k, t, owed: true }); if (this.credit) c.batts = FOREVER; }
    }
    if (L.tiles[c.pos] === "socket") {
''')
e.sub("c.emerged = t; this.pickUp(c);", "c.emerged = t; this.pickUp(c, t);")
e.sub("    this.pickUp(c);\n    const p =", "    this.pickUp(c, t + 1);\n    const p =")
e.sub("power: this.power.slice(), latched", "power: this.power.slice(), locker: this.locker.slice(), latched")
e.sub("{ live = -1 } = {}) {\n  const W = new World(L, arrivals, tapes.length)", "{ live = -1, credit = true } = {}) {\n  const W = new World(L, arrivals, tapes.length, credit)")
e.sub("    frames, stuck,\n", "    frames, stuck, opens: W.opens,\n")
e.sub("goalCopy: g.live });\n", """goalCopy: g.live });
    // someone took a battery that nobody ever put in: what really happens is that they find the locker empty
    const owed = s.ok && s.sim.opens.find((o) => o.owed);
    if (owed) return { game, event: { type: "goal", settle: { ...s, ok: false, reason: "debt", copy: owed.k, owed, sim: simulate(L, tapes, s.arrivals, { credit: false }) } } };
""")
e.save()

# ---- how it looks ----
a = File("art.js")
a.sub('  if (type === "goal") {\n', '''  if (type === "locker") {
    // a square hatch with a portal's edge. `full`: a battery is in it. `want`: nobody has put it in yet, and someone
    // takes it at that turn. `soon`: nobody has opened it: the battery in there is still in the future
    const P0 = K.portal, st = soft(o.stood || 0), q = .1, box = (d, r) => { c.beginPath(); c.roundRect(q + d, q + d, 1 - 2 * (q + d), 1 - 2 * (q + d), r); };
    c.save(); c.shadowColor = P0.rim[1]; c.shadowBlur = px(c) * .16; box(0, .16); c.fillStyle = P0.hole; c.fill(); c.restore();
    box(0, .16); c.fillStyle = P0.hole; c.fill();
    const w = t * .4; for (const [i, wide, k, sp] of [[0, .1, 5, 2.6], [1, .055, 7, -3.2], [2, .02, 6, 3.8]]) {
      c.beginPath(); const h = .5 - q, r = .15;
      for (let n = 0; n <= 120; n++) { const an = n / 120 * Math.PI * 2, cx = Math.cos(an), sy = Math.sin(an), e = 5, m = (Math.abs(cx) ** e + Math.abs(sy) ** e) ** (-1 / e), d = h * m + [.016, .012, .007][i] * (Math.sin(an * k + w * sp) * .6 + Math.sin(an * (k + 4) - w * sp * 1.4) * .4); c.lineTo(.5 + cx * d, .5 + sy * d); }
      c.closePath(); c.strokeStyle = P0.rim[i]; c.lineWidth = wide; c.lineJoin = "round"; c.stroke();
    }
    faded(c, 1 - st, () => {
      const bat = () => battery(c, .485, .5, .46, 999, 1);
      faded(c, o.full || 0, bat);
      if (o.soon) { faded(c, o.soon, bat); faded(c, o.soon * .5, () => { c.fillStyle = P0.hole; c.fillRect(.2, .3, .6, .4); }); }
      if (o.want != null) faded(c, 1 - (o.full || 0), () => {
        c.strokeStyle = "#fff"; c.lineWidth = .026; c.setLineDash([.06, .045]); c.beginPath(); c.roundRect(.25, .27, .44, .25, .05); c.stroke(); c.setLineDash([]); R(c, .715, .345, .04, .1, .015, "#fff");
        T(c, `t=${o.want}`, .5, .68, .2, P0.text);
      });
    });
    return;
  }
  if (type === "goal") {
''')
# the sign for the locker on the timeline, in the portal's purple; `Need` is the same with an empty outline
a.sub("const S = K.sets[col] ?? K.sets[0], what", "const S = col === 3 ? { main: K.portal.rim[1], on: K.portal.rim[1] } : K.sets[col] ?? K.sets[0], need = kind === \"battNeed\"; if (need) kind = \"battIn\"; const what")
a.sub("export const markWidth = (kind) => (/In$|Out$/", "export const markWidth = (kind) => (/In$|Out$|Need$/")
a.sub('    if (what === "batt") {', '    if (need) { R(c, -.5, -.32, .92, .64, .14, K.slot); c.strokeStyle = "#fff"; c.lineWidth = .1; c.setLineDash([.2, .13]); c.strokeRect(-.4, -.22, .72, .44); c.setLineDash([]); R(c, .4, -.12, .1, .24, .03, "#fff"); }\n    else if (what === "batt") {')
a.save()

# ---- the page ----
h = File("index.html"); h.t = h.t.replace("../shared/", "../../shared/").replace('href="favicon', 'href="../favicon').replace("tc:look", "tcj:look"); h.save()
m = File("main.js"); m.t = m.t.replace('"tc:', '"tcj:')
# where the battery stands: { full, want, soon } for the locker at i, on the frame shown
m.sub("// one tile's art; also used", '''// What a locker shows. The forecast knows who opens it and when, so a battery that is still owed shows from t=0 on
function lockerAt(i, f, sim) {
  const o = sim?.opens.find((q) => q.i === i), full = glide("locker" + i, f?.locker?.[i] ? 1 : 0, 150);
  const paid = !!o && !o.owed && f && f.t >= o.t; // put in and taken out again: it's just empty
  return { full, soon: glide("soon" + i, o || f?.locker?.[i] ? 0 : 1, 150), want: o && !paid ? o.t : null };
}
// one tile's art; also used''')
m.sub("  const onTile = new Set(g ?", "  const ofLocker = S.mode === \"play\" && !S.editing ? derived().forecast : sim;\n  const onTile = new Set(g ?")
m.sub("inside: t === \"lock\" ? (g ? g.keys[i] : L.keys[i]) : 0 });\n    if (i === L.start", "inside: t === \"lock\" ? (g ? g.keys[i] : L.keys[i]) : 0, ...(t === \"locker\" ? { ...lockerAt(i, g, ofLocker), stood: glide(\"stood\" + i, onTile.has(i) ? 1 : 0, 170) } : {}) });\n    if (i === L.start")
m.sub('["lock", "socket", "plate"].includes(q[2])', '["lock", "socket", "plate", "locker"].includes(q[2])')
m.sub("icon: true, power: Math.max(0, L.gateT?.[i] ?? 0)", "icon: true, soon: 1, power: Math.max(0, L.gateT?.[i] ?? 0)")
# the timeline: what went in and out of it, and by when something has to be in
m.sub('''[["batts", "batt", "socket"], ["keys", "key", "lock"]]) if (!c.gone) {''', '''[["batts", "batt", type === "locker" ? "locker" : "socket"], ["keys", "key", "lock"]]) if (!c.gone) {''')
m.sub('type === at ? what + "Out" : what, col);', 'type === at ? what + "Out" : what, type === "locker" ? 3 : col);')
m.sub('type === at) add(t, what + "In", col);', 'type === at) add(t, what + "In", type === "locker" ? 3 : col);')
m.sub("function deedText(d, upTo) {\n", '''function deedText(d, upTo) {
  if (d.col === 3) return `t=${d.t}: ${d.kind === "battNeed" ? "this battery has to be in the locker before now" : d.kind === "battIn" ? "put the battery in the locker" : "took the battery out of the locker"}`;
''')
m.sub("  ctx.globalAlpha = 1;\n}\nfunction deedText", '''  // on your own row: the turn an earlier you takes a battery that nobody has put in yet
  if (nowT != null) for (const o of sim.opens) if (o.owed && o.k < S.game.live) {
    const w = z * markWidth("battNeed"), x = X(o.t), y = laneTop + S.game.live * rowH + rowH / 2;
    ctx.globalAlpha = 1; ctx.strokeStyle = K.portal.rim[1]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, laneTop + o.k * rowH + rowH / 2 + z / 2); ctx.lineTo(x, y - z / 2); ctx.stroke();
    mark(ctx, x - w / 2, y - z / 2, z, "battNeed", 3); signs.push({ x0: x - w / 2, x1: x + w / 2, y0: y - rowH / 2, y1: y + rowH / 2, text: deedText({ kind: "battNeed", col: 3, t: o.t }) });
  }
  ctx.globalAlpha = 1;
}
function deedText''')
# finishing with a battery still owed
m.sub('  const line = s.reason === "nogoal"', '  const line = s.reason === "debt" ? `${who} opened the locker at t=${s.owed.t}, but nobody had put a battery in it.` : s.reason === "nogoal"')
# putting it in makes the same sound as taking it out
m.sub("  if (after.keys.some((k, i) => L.tiles[i] === \"lock\"", "  if (after.locker.some((k, i) => k && !before.locker[i])) land(sfx.key);\n  if (after.keys.some((k, i) => L.tiles[i] === \"lock\"")
# the editor can place one
m.sub('  ["crate"' if '  ["crate"' in m.t else '["crate", "Crate:', ('["locker", "Locker: open it with empty hands and there is a battery in it. A later you has to have put it there"], ' if '  ["crate"' not in m.t else "") + '["crate", "Crate:')
m.sub('socket: "s", socketB: "t" };', 'socket: "s", socketB: "t", locker: "J" };')
m.sub("n: 1, open: base === \"belt\", icon: true,", "n: 1, open: base === \"belt\", icon: true, soon: 1,")
m.sub('dir: "right", tlabel: base === "portal"', 'dir: "right", soon: 1, tlabel: base === "portal"')
# two levels, straight into the first
m.sub('"<b>Get to the exit</b> before the door shuts."', '"&nbsp;"')
m.sub("if (!next && allDone) {", "if (false) {")
m.sub('else showScreen("title");\n$("t-play")', 'else playLevel(LEVELS[0]);\n$("t-play")')
m.save()
