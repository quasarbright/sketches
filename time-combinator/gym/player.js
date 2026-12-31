// One scene, playing in the real game: the game's own page in a frame, with four things put in before it starts.
// - its clock is ours, so it can be paused, slowed down and stepped; it stands still while `held`
// - its storage is a copy that's thrown away, so nothing here touches your solves or edits
// - everything but the room is hidden (and, in the big view, the words and the timeline)
// - its sounds can be listened in on
// The game doesn't know about any of it, so a version of it that isn't live yet plays here just as well (next/).
const pages = new Map(), page = (dir) => { if (!pages.has(dir)) pages.set(dir, fetch(dir + (dir.includes("/next/") ? "page.txt" : "index.html"), { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(`${dir}: ${r.status}`); return r.text(); }).catch((e) => { pages.delete(dir); throw e; })); return pages.get(dir); };
const PRESS = { U: "up", D: "down", L: "left", R: "right", W: "wait", Z: "undo", Y: "redo" }; // anything else is a moment with no press
export const EVERY = 320, HOLD = 1700;

// runs inside the frame, before the game does
function inside(kept) {
  const store = (from) => { const m = new Map(Object.entries(from)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), clear: () => m.clear() }; };
  for (const [name, from] of [["localStorage", kept], ["sessionStorage", {}]]) Object.defineProperty(window, name, { value: store(from) });
  history.replaceState = history.pushState = () => {};
  const raf = window.requestAnimationFrame.bind(window);
  let now = 1000, last = 0, frames = [], timers = [], ids = 0;
  const G = (window.gym = { rate: 1, held: false, paused: false, each: null, now: () => now, load: (url) => import(url) });
  performance.now = () => now;
  window.requestAnimationFrame = (f) => { frames.push(f); return ++ids; };
  window.setTimeout = (f, ms = 0, ...a) => { timers.push({ id: ++ids, at: now + ms, f: () => f(...a) }); return ids; };
  window.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); };
  G.tick = (ms) => {
    if (!innerWidth) return; // its card is hidden by the search: the game can't draw in no room at all
    now += ms;
    const due = timers.filter((t) => t.at <= now); timers = timers.filter((t) => t.at > now); for (const t of due.sort((a, b) => a.at - b.at)) t.f();
    G.each?.(); const run = frames; frames = []; for (const f of run) f(now);
  };
  const loop = (t) => { raf(loop); const ms = Math.min(50, t - last); last = t; if (!G.held && !G.paused) G.tick(ms * G.rate); };
  raf(loop);
}
const HIDE = `mike-footer, .tc-head button, .tc-title, .tc-bar, .tc-edbar, .tc-rail, control-panel, .tc-screen, .tc-sign { display: none !important; }
  html, body { overflow: hidden; } #hint { text-align: center; } #stage { padding: 10px 16px 12px !important; }`;
// (the timeline keeps a width: the game can't draw one that has none)
const BARE = `.tc-head { display: none !important; } #timeline-wrap { position: absolute !important; left: -2000px; width: 600px; visibility: hidden; } #stage { display: block !important; padding: 10px !important; } #board-wrap { height: 100%; }`;

// opts: { bare: only the room, muted, look, onSound(name) }
export class Player {
  constructor(box, opts) { this.box = box; this.opts = opts; this.gone = false; this.laps = 0; this.log = null; }
  async open(next) {
    const dir = new URL(next ? `next/${next}/` : "../", import.meta.url).href, html = await page(dir);
    if (this.gone) return;
    const f = (this.frame = document.createElement("iframe")), { bare, muted, look } = this.opts, kept = { "tc:look": look, "tc:muted": muted ? "1" : "0" };
    f.tabIndex = -1; f.title = "The game, playing a scene"; f.setAttribute("scrolling", "no");
    f.srcdoc = html.replace(/<script[^>]*cohesion\.js[^>]*><\/script>/, "").replace("<head>", `<head><base href="${dir}"><script>(${inside})(${JSON.stringify(kept)})</` + "script>").replace("</head>", `<style>${HIDE}${bare ? BARE : ""}</style></head>`);
    this.box.append(f);
    const w = (this.w = f.contentWindow), t0 = Date.now();
    while (!w.__tc) { if (this.gone) return; if (Date.now() - t0 > 20000) throw new Error("the game didn't start"); await new Promise((r) => setTimeout(r, 25)); }
    w.gym.held = !!this.held; w.gym.rate = this.rate ?? 1; w.gym.paused = !!this.paused;
    const url = w.performance.getEntriesByType("resource").map((e) => e.name).find((n) => /\/sound\.js/.test(n)), heard = (n) => { this.log?.sounds.add(n); this.opts.onSound?.(n); };
    if (url) { const { sfx } = await w.gym.load(url); this.sfx = { ...sfx }; for (const n of Object.keys(sfx)) sfx[n] = (...a) => { heard(n); this.sfx[n](...a); }; }
    if (this.gone) return;
    this.setLook(this.opts.look); w.__tc.showScreen(null); w.gym.each = () => this.step(); this.ready = true;
    if (this.scene) this.play(this.scene);
  }
  play(scene) { this.scene = scene; this.laps = 0; if (this.ready) this.start(); }
  start() {
    const { __tc: tc, gym } = this.w, s = this.scene;
    for (const k of Object.keys(tc.BEST)) delete tc.BEST[k]; // each time round is the first
    tc.loadLevel("gym", s.map, s.name); tc.S.playable = true; this.w.dispatchEvent(new this.w.Event("resize"));
    this.moves = [...s.moves.replace(/[-+]/g, "")]; this.at = 0; this.next = gym.now() + 500; this.end = Infinity;
    while (this.at < (s.skip ?? 0)) tc.act(PRESS[this.moves[this.at++]]);
    tc.S.anim = null;
    this.frame.classList.add("on");
  }
  // once a frame of the game
  step() {
    if (!this.moves) return;
    const { __tc: tc, gym } = this.w, S = tc.S, now = gym.now(), s = this.scene;
    if (this.at < this.moves.length) {
      if (now < this.next || S.anim?.trip) return;
      const press = PRESS[this.moves[this.at++]]; if (press) tc.act(press); this.next = now + (s.every ?? EVERY); this.end = now + (s.hold ?? HOLD);
      return;
    }
    // what ends in a replay goes on till it has been round once
    if (["paradox", "solved"].includes(S.mode) ? S.replay?.laps >= (this.scene.laps ?? 1) : now >= this.end) { this.laps++; this.start(); }
  }
  setLook(look) { this.opts.look = look; const d = this.w?.document; if (this.w?.__tc && d.documentElement.dataset.look !== look) d.getElementById("look").click(); }
  setMuted(m) { this.opts.muted = m; if (this.w?.__tc && (this.w.localStorage.getItem("tc:muted") === "1") !== m) this.w.document.getElementById("mute").click(); }
  setRate(r) { this.rate = r; if (this.w?.gym) this.w.gym.rate = r; }
  setPaused(p) { this.paused = p; if (this.w?.gym) this.w.gym.paused = p; }
  setHeld(h) { this.held = h; if (this.w?.gym) this.w.gym.held = h; }
  // call it inside a click or a key press: that's when a browser lets a page start making sound
  wakeSound() { if (this.ready) this.w.dispatchEvent(new this.w.Event("click")); }
  close() { this.gone = true; this.ready = false; this.frame?.remove(); }
}
