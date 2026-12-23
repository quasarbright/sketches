# Prototype: All Hands, the harder version of the level now called Most Hands. Makes a copy of the live game (at REV) with
# a third color of socket (green, map key r) that opens the green doors.
#   python3 build.py, then node --test test.mjs. The level is in levels.js, by hand
import re, pathlib, subprocess
here = pathlib.Path(__file__).resolve().parent
REV = "0bfe611"
live = lambda f: subprocess.check_output(["git", "show", f"{REV}:time-combinator/{f}"], cwd=here, text=True)
clean = lambda t: re.sub(r"\.(js|css)\?v=\d+", r".\1", t)
class File:
    def __init__(self, name): self.name, self.t = name, clean(live(name))
    def sub(self, a, b, n=1):
        assert self.t.count(a) == n, (self.name, self.t.count(a), a[:90])
        self.t = self.t.replace(a, b)
    def save(self): (here / self.name).write_text(self.t)
for f in ("look.js", "turns.js", "art.js", "style.css"): File(f).save()
s = File("sound.js"); s.sub("`sounds/", "`../sounds/"); s.save()

# ---- the green socket: these are the changes the live game needs ----
e = File("engine.js")
e.sub('t: ["socket", 1],', 't: ["socket", 1], r: ["socket", 2],')
e.sub('socket: "st"', 'socket: "str"')
e.sub("//   F  battery door: open while a battery cell (u) has charge", "//   r  green socket: like s and t, for the battery doors (F)\n//   F  battery door: open while a battery cell (u) has charge, or while the green sockets (r) are powered")
e.save()
# a cable moved off the middle, to cross another color's, still has to reach what it plugs into
c = File("cables.js")
c.sub("shape(L, r, at, isPiece);", "shape(L, r, at, isPiece, lane);")
c.sub("function shape(L, r, at, isPiece) {", "function shape(L, r, at, isPiece, lane) {")
c.sub("a[1] += (b[1] - a[1]) * k; };", "a[1] += (b[1] - a[1]) * k; a[Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? 0 : 1] -= lane; };")
c.save()
m = File("main.js"); m.t = m.t.replace('"tc:', '"tcah:')
m.sub('["teal", "blue"][d.col]', '["teal", "blue", "green"][d.col]')
m.sub('["socketB", "Socket, blue"],', '["socketB", "Socket, blue"], ["socketC", "Socket, green: opens battery doors"],')
m.sub('socketB: "t" };', 'socketB: "t", socketC: "r" };')

# ---- only for this page: one level, straight into it ----
m.sub('"<b>Get to the exit</b> before the door shuts."', '"&nbsp;"')
m.sub("if (!next && allDone) {", "if (false) {")
m.sub('else showScreen("title");\n$("t-play")', 'else playLevel(LEVELS[0]);\n$("t-play")')
m.save()
h = File("index.html"); h.t = h.t.replace("../shared/", "../../shared/").replace('href="favicon', 'href="../favicon').replace("tc:look", "tcah:look"); h.save()
