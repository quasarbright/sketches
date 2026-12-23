# Prototype: a locker that holds something out of the future. You can take a battery out of it that nobody has put in
# yet, as long as a later you puts one in at an earlier turn. Makes a copy of the live game (at REV) with that added.
#   python3 build.py, then node test.mjs. The levels are in levels.js, by hand
import re, pathlib, subprocess
here = pathlib.Path(__file__).resolve().parent
REV = "fb0d320"
RULES = "93a7034" # engine.js comes from here: a portal your past self uses is taken from t=0
live = lambda f: subprocess.check_output(["git", "show", f"{RULES if f == 'engine.js' else REV}:time-combinator/{f}"], cwd=here, text=True)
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
e.sub('//   F  battery door:', '//   J  locker: opened with empty hands, it gives you a battery that never runs out, even if nobody has put one in\n//      yet. Then a later you has to put one in before that turn: finishing without that is a paradox. Like a portal,\n//      it works once: after something has been taken out, it stays shut. Whoever put something in never takes it out again\n//   F  battery door:')
e.sub('else if (c === "P") {', 'else if (c === "J") t = "locker";\n    else if (c === "P") {')
e.sub(': t === "goal" ? "G"', ': t === "locker" ? "J" : t === "goal" ? "G"')
e.sub("constructor(L, arrivals, n) {\n    this.L = L;", "constructor(L, arrivals, n, credit = true, lent = {}) {\n    this.L = L; this.credit = credit; this.lent = lent;")
e.sub("    this.latched = L.lockN.map(() => false);\n", "    this.latched = L.lockN.map(() => false);\n    // what's in each locker, and every time one was opened with empty hands: { i, k, t, owed } (owed: nobody had put\n    // anything in, so it came on credit). It works once: after that it takes nothing and gives nothing\n    this.locker = L.tiles.map(() => 0); this.stocked = L.tiles.map(() => -1); this.opens = [];\n")
e.sub("w.L = this.L; w.exists", "w.L = this.L; w.credit = this.credit; w.lent = this.lent; w.locker = this.locker.slice(); w.stocked = this.stocked.slice(); w.opens = this.opens.slice(); w.exists")
e.sub('"sealed", "crates", "queue"]', '"sealed", "crates", "queue", "locker", "stocked", "opens"]')
e.sub("  pickUp(c) {\n", "  pickUp(c, t = 0) {\n")
e.sub('    if (L.tiles[c.pos] === "socket") {\n', '''    if (L.tiles[c.pos] === "locker") {
      const i = c.pos;
      if (this.opens.some((o) => o.i === i)) { /* used up */ }
      else if (c.batts > 0) { if (!this.locker[i]) { this.locker[i] = c.batts; this.stocked[i] = c.k; c.batts = 0; } }
      else if (this.stocked[i] !== c.k && (this.locker[i] || (this.lent[i] ?? c.k) === c.k)) { this.opens.push({ i, k: c.k, t, owed: !this.locker[i] }); if (this.locker[i] || this.credit) c.batts = this.locker[i] || FOREVER; this.locker[i] = 0; }
    }
    if (L.tiles[c.pos] === "socket") {
''')
e.sub("c.emerged = t; this.pickUp(c);", "c.emerged = t; this.pickUp(c, t);")
e.sub("    this.pickUp(c);\n    const p =", "    this.pickUp(c, t + 1);\n    const p =")
e.sub("power: this.power.slice(), latched", "power: this.power.slice(), locker: this.locker.slice(), latched")
e.sub("{ live = -1 } = {}) {\n  const W = new World(L, arrivals, tapes.length)", "{ live = -1, credit = true } = {}) {\n  // a battery on credit is for whoever borrowed it first in your life: to a later you the locker is just empty\n  const lent = {};\n  if (tapes.length > 1 && L.tiles.includes(\"locker\")) for (const o of simulate(L, tapes.slice(0, -1), arrivals.slice(0, tapes.length - 2)).opens) lent[o.i] = o.k;\n  const W = new World(L, arrivals, tapes.length, credit, lent)")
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
    // a steel locker with a portal's purple round its opening. `shut`: nobody has opened it, so its door is closed, with a
    // battery on it. `full`: a battery is in it. `want`: nobody has put it in yet, and this is the last turn that's soon enough
    const P0 = K.portal, M = K.steel, st = soft(o.stood || 0), shut = soft(o.shut || 0), box = (d, r) => { c.beginPath(); c.roundRect(d, d, 1 - 2 * d, 1 - 2 * d, r); };
    R(c, .035, .035, .93, .93, .1, M.side); R(c, .035, .035, .93, .9, .1, M.rim);
    box(.13, .06); c.save(); c.shadowColor = P0.rim[1]; c.shadowBlur = px(c) * .14; c.fillStyle = P0.hole; c.fill(); c.restore();
    c.strokeStyle = P0.rim[0]; c.lineWidth = .07; c.stroke(); c.strokeStyle = P0.rim[1]; c.lineWidth = .035; c.stroke();
    faded(c, 1 - st, () => {
      const full = o.full || 0; faded(c, full, () => battery(c, .485, .5, .5, 999, 1));
      if (o.want != null) faded(c, 1 - full, () => {
        const sm = px(c) / (window.devicePixelRatio || 1) < 40; c.strokeStyle = "#fff"; c.lineWidth = .028; c.setLineDash([.06, .045]); c.beginPath(); c.roundRect(.25, .25, .45, .26 - (sm ? .06 : 0), .05); c.stroke(); c.setLineDash([]); R(c, .715, sm ? .3 : .33, .04, .1, .015, "#fff");
        T(c, sm ? `t=${o.want}` : `by t=${o.want}`, .5, sm ? .66 : .68, sm ? .3 : .175, P0.text); // on a phone there's only room for the turn
      });
    });
    // the door slides up, as every door here does
    if (shut > 0) { c.save(); box(.15, .05); c.clip(); c.translate(0, (shut - 1) * .72); R(c, .15, .15, .7, .7, .03, M.side); R(c, .17, .17, .66, .64, .03, mix(M.side, M.rim, .45)); c.save(); c.translate(-.015, 0); if (!o.done) { battery(c, .485, .42, .42, 999, 1); } c.restore(); R(c, .38, .67, .24, .06, .03, P0.hole); c.restore(); }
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
# where the battery stands: { full, want, shut } for the locker at i, on the frame shown
m.sub("// one tile's art; also used", '''// What a locker shows. The forecast knows who opens it and when, so a battery that is still owed shows from t=0 on
function lockerAt(i, f, sim) {
  const o = sim?.opens.find((q) => q.i === i), full = glide("locker" + i, f?.locker?.[i] ? 1 : 0, 150);
  const paid = !!o && !o.owed && f && f.t >= o.t; // put in and taken out again: it's just empty
  return { full, want: o && !paid ? o.t - 1 : null, shut: glide("shut" + i, (o && !paid) || f?.locker?.[i] ? 0 : 1, 150), done: !!paid };
}
// one tile's art; also used''')
m.sub("  const onTile = new Set(g ?", "  const ofLocker = S.mode === \"play\" && !S.editing ? derived().forecast : sim;\n  const onTile = new Set(g ?")
m.sub("inside: t === \"lock\" ? (g ? g.keys[i] : L.keys[i]) : 0 });\n    if (i === L.start", "inside: t === \"lock\" ? (g ? g.keys[i] : L.keys[i]) : 0, ...(t === \"locker\" ? { ...lockerAt(i, g, ofLocker), stood: glide(\"stood\" + i, onTile.has(i) ? 1 : 0, 170) } : {}) });\n    if (i === L.start")
m.sub('["lock", "socket", "plate"].includes(q[2])', '["lock", "socket", "plate", "locker"].includes(q[2])')
m.sub("icon: true, power: Math.max(0, L.gateT?.[i] ?? 0)", "icon: true, shut: 1, power: Math.max(0, L.gateT?.[i] ?? 0)")
# the timeline: what went in and out of it, and by when something has to be in
m.sub('''[["batts", "batt", "socket"], ["keys", "key", "lock"]]) if (!c.gone) {''', '''[["batts", "batt", type === "locker" ? "locker" : "socket"], ["keys", "key", "lock"]]) if (!c.gone) {''')
m.sub('type === at ? what + "Out" : what, col);', 'type === at ? what + "Out" : what, type === "locker" ? 3 : col);')
m.sub('type === at) add(t, what + "In", col);', 'type === at) add(t, what + "In", type === "locker" ? 3 : col);')
m.sub("function deedText(d, upTo) {\n", '''function deedText(d, upTo) {
  if (d.col === 3) return `t=${d.t}: ${d.kind === "battNeed" ? "a battery has to be in the locker by now" : d.kind === "battIn" ? "put the battery in the locker" : "took the battery out of the locker"}`;
''')
m.sub("  ctx.globalAlpha = 1;\n}\nfunction deedText", '''  // on your own row: the turn an earlier you takes a battery that nobody has put in yet
  if (nowT != null) for (const o of sim.opens) if (o.owed && o.k < S.game.live) {
    const w = z * markWidth("battNeed"), x = X(o.t - 1), y = laneTop + S.game.live * rowH + rowH / 2;
    ctx.globalAlpha = 1; ctx.strokeStyle = K.portal.rim[1]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, laneTop + o.k * rowH + rowH / 2 + z / 2); ctx.lineTo(x, y - z / 2); ctx.stroke();
    mark(ctx, x - w / 2, y - z / 2, z, "battNeed", 3); signs.push({ x0: x - w / 2, x1: x + w / 2, y0: y - rowH / 2, y1: y + rowH / 2, text: deedText({ kind: "battNeed", col: 3, t: o.t - 1 }) });
  }
  ctx.globalAlpha = 1;
}
function deedText''')
# finishing with a battery still owed. The picture is the empty locker: it stops as soon as whoever opened it steps off it
m.sub("  const end = Math.min(last, Math.max(turn + 1, there < 0 ? 0 : there));", """  let end = Math.min(last, Math.max(turn + 1, there < 0 ? 0 : there));
  if (s.owed) { turn = s.owed.t; const off = sim.frames.findIndex((f, t) => t > turn && f.copies[k]?.pos !== s.owed.i); end = off < 0 ? last : off; }""")
m.sub("break: { turn, end, copy: k, ref,", "break: { turn, end, copy: k, ref, locker: s.owed?.i,")
m.sub("  if (!b || turn < b.turn) return null;", "  if (!b || turn < b.turn || b.locker != null) return null;")
m.sub("    const at = S.drawn.find((d) => d.k === b.copy) ??", "    const at = b.locker != null ? { x: b.locker % L.w, y: Math.floor(b.locker / L.w) } : S.drawn.find((d) => d.k === b.copy) ??")
# a portal your past self uses shows them inside from t=0 on, as in the main game
m.sub("const inPortal = (f, p) =>", """const ownerOf = (f, p) => {
  const k = f?.owner?.[p]; if (k == null) return null;
  const sim = S.mode === "play" || S.mode === "fail" ? derived().expected : S.settle?.sim;
  return sim?.frames.find((q) => q.copies[k]?.gone)?.copies[k] ?? null;
};
const inPortal = (f, p) =>""")
m.sub("  const going = (i) =>", "  // on your way in for the first time: you're not in there yet\n  const tripTo = (i) => k < .5 && !!S.anim?.moves.some((m) => m.trip && m.to === i);\n  const going = (i) =>")
m.sub('who: t === "portal" ? inPortal(f, L.pairOf[i]) : null', 'who: t === "portal" ? inPortal(f, L.pairOf[i]) ?? (tripTo(i) ? null : ownerOf(f, L.pairOf[i])) : null')
# the one inside a portal and the same robot still walking around are two drawings, so what each holds and where it looks is kept apart
m.sub("looks(o.who, x, y, s)", 'looks({ ...o.who, slot: "in" + o.who.k }, x, y, s)')
m.sub('thing("batt" + c.k, c.batts || 0), k = thing("key" + c.k, c.keys || 0)', 'thing("batt" + (c.slot ?? c.k), c.batts || 0), k = thing("key" + (c.slot ?? c.k), c.keys || 0)')
m.sub("return { who: c.k, show", "return { who: c.slot ?? c.k, show")
m.sub('"drag to wait"', '""') # Mike has dropped dragging in the main game
m.sub('  const line = s.reason === "nogoal"', '  const line = s.reason === "debt" ? `Nobody had put a battery in the locker by t=${s.owed.t - 1}, so it was empty when ${lifeName(k)} opened it.` : s.reason === "nogoal"')
# putting it in makes the same sound as taking it out
m.sub("  if (after.keys.some((k, i) => L.tiles[i] === \"lock\"", "  if (after.locker.some((k, i) => k && !before.locker[i])) land(sfx.key);\n  if (after.keys.some((k, i) => L.tiles[i] === \"lock\"")
# the editor can place one
m.sub('  ["crate"' if '  ["crate"' in m.t else '["crate", "Crate:', ('["locker", "Locker: open it with empty hands and there is a battery in it. A later you has to have put it there"], ' if '  ["crate"' not in m.t else "") + '["crate", "Crate:')
m.sub('socket: "s", socketB: "t" };', 'socket: "s", socketB: "t", locker: "J" };')
m.sub("n: 1, open: base === \"belt\", icon: true,", "n: 1, open: base === \"belt\", icon: true, shut: 1,")
m.sub('dir: "right", tlabel: base === "portal"', 'dir: "right", shut: 1, tlabel: base === "portal"')
# two levels, straight into the first
m.sub('"<b>Get to the exit</b> before the door shuts."', '"&nbsp;"')
m.sub("if (!next && allDone) {", "if (false) {")
m.sub('else showScreen("title");\n$("t-play")', 'else playLevel(LEVELS[0]);\n$("t-play")')
m.save()
