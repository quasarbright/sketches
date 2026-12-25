# Mock: looks for the buttons at the top. Makes a copy of the live game (at REV) with them added.
# ?top=a (labeled keys), ?top=b (lit screens), ?top=c (the level's sign is the button), ?top=now (as the game is)
# &bare hides the switch between them. Everything new is in top.css and top.js, so a pick can be ported from there
import re, pathlib, subprocess
here = pathlib.Path(__file__).resolve().parent
REV = "f757845"
git = lambda *a: subprocess.check_output(["git", *a], cwd=here, text=True)
live = lambda f: re.sub(r"\.(js|css|mjs)\?v=\d+", r".\1", git("show", f"{REV}:time-combinator/{f}"))
files = [f for f in git("ls-tree", "--full-tree", "--name-only", f"{REV}:time-combinator").split() if re.fullmatch(r"(?:.*/)?\w+\.js|(?:.*/)?concepts\.mjs", f)]
t = ""
def sub(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:90])
    t = t.replace(a, b)
for f in files:
    f = f.split("/")[-1]
    if f != "main.js": (here / f).write_text(live(f).replace("`sounds/", "`../../sounds/"))
(here / "style.css").write_text(live("style.css"))
t = live("index.html").replace("../shared/", "../../../shared/").replace('href="favicon', 'href="../../favicon')
sub('<link rel="stylesheet" href="style.css"', '<script>document.documentElement.dataset.top = (new URLSearchParams(location.search).get("top") || "a").toLowerCase();</script>\n  <link rel="stylesheet" href="style.css"')
sub("</head>", '  <link rel="stylesheet" href="top.css" />\n</head>')
sub('<div id="stage">', '<script src="top.js"></script>\n  <div id="stage">')
sub('<script type="module" src="main.js"', '<script>topButtons();</script>\n  <script type="module" src="main.js"')
(here / "index.html").write_text(t)
t = live("main.js")
# an address that works after a refresh: the mock has no page per level
sub("BASE + path + query()", 'BASE + (query() || "?") + (path ? "&go=" + path : "")')
sub("else if (go) openPlace({ level: go });", "else if (go) { const lv = LEVELS.find((l) => slugOf(l) === go); openPlace(lv ? { level: lv.id } : { screen: go }); }")
sub('$("look").dataset.tooltip = bright', 'window.topIcons?.("look", bright ? "moon" : "sun"); $("look").dataset.tooltip = bright')
sub('$("mute").dataset.tooltip = isMuted()', 'window.topIcons?.("mute", isMuted() ? "off" : "on"); $("mute").dataset.tooltip = isMuted()')
sub('$("level-num").textContent = levelNumber(id);', '$("level-num").textContent = levelNumber(id); window.topNumber?.(levelNumber(id));')
(here / "main.js").write_text(t)
