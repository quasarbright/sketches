// Little synthesized sounds, made on the fly with WebAudio (only the pickup is a file). One call per thing that
// happens in a step; main.js works out what happened from the frames before and after.
let ac = null, master = null; // none until the first tap or key press
let muted = localStorage.getItem("tc:muted") === "1";
export const isMuted = () => muted;
export function setMuted(m) { muted = m; localStorage.setItem("tc:muted", m ? "1" : "0"); if (master) master.gain.value = m ? 0 : 1; }
function make() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 1;
  // the same squeeze Minesweeper uses, so sounds that land together don't clip
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ac.destination);
  return ac;
}
function ctx() {
  if (ac && ac.state !== "running" && ac.state !== "closed") ac.resume().catch(() => {});
  return ac;
}

// iPhone (Chrome there is WebKit too): leaving the page, a call or another app stops the AudioContext, and one that
// comes back can say "running" with its clock standing still. So a context is only ever made inside a tap or a key press, one from
// before the page was left is never used again, and after every tap its clock is checked: if it isn't moving, the next tap makes another
let stale = false, watch = 0;
const drop = () => { if (ac) { try { ac.close(); } catch {} } ac = master = null; stale = false; };
const GESTURE = (e) => !/^pointer/.test(e.type) || e.pointerType === "mouse"; // on a phone, only lifting the finger counts
function unlock(e) {
  if (!GESTURE(e)) return;
  if (ac && (stale || ac.state === "closed" || ac.state === "interrupted")) drop();
  if (!ac && !make()) return;
  const a = ctx();
  // a silent blip inside the tap, which is what actually unlocks output on iOS
  const b = a.createBuffer(1, 1, 22050), src = a.createBufferSource(); src.buffer = b; src.connect(a.destination); src.start(0);
  clearTimeout(watch); const t0 = a.currentTime;
  watch = setTimeout(() => { if (ac === a && !document.hidden && (a.state !== "running" || a.currentTime <= t0)) stale = true; }, 500);
}
for (const ev of ["pointerdown", "touchend", "click", "keydown"]) window.addEventListener(ev, unlock, { capture: true, passive: true });
const left = () => { clearTimeout(watch); drop(); };
document.addEventListener("visibilitychange", () => { if (document.hidden) left(); });
window.addEventListener("pagehide", left);
window.addEventListener("pageshow", (e) => { if (e.persisted) left(); });
// every sound below is scaled by this, to sit about as loud as Minesweeper
const LOUD = 3.5;
// the generated sounds in sounds/, decoded once and kept (a buffer outlives any one context)
const buffers = {};
function load(id) {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  return (buffers[id] ??= fetch(new URL(`../../sounds/${id}.wav`, import.meta.url)).then((r) => r.arrayBuffer()).then((d) => new Off(1, 1, 44100).decodeAudioData(d)).then((b) => (buffers[id].ready = b)).catch(() => { delete buffers[id]; }));
}
// Mike's picks: a carabiner to pick up, a power cell going in, a pedal's two halves for a plate, a servo for a step
const PICKS = ["chk-e", "battery-in", "plate-on", "plate-off"];
localStorage.removeItem("tc:pickup"); // from when there were five to try
PICKS.forEach(load);
export function sample(id, vol) {
  const play = (b) => { const a = ctx(); if (!a || muted || !b) return; const src = a.createBufferSource(), g = a.createGain(); src.buffer = b; g.gain.value = vol; src.connect(g); g.connect(master); src.start(); };
  const p = load(id); if (p.ready) play(p.ready); else p.then(play);
}
// a tone that slides from f0 to f1 over dur seconds
function tone(f0, f1, dur, { type = "sine", vol = 0.2, at = 0, attack = 0.005 } = {}) {
  const a = ctx(); if (!a || muted) return;
  const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * LOUD, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
// a burst of filtered noise
function noise(dur, { freq = 800, freq1 = 0, q = 1, vol = 0.2, at = 0, type = "bandpass", attack = 0 } = {}) {
  const a = ctx(); if (!a || muted) return;
  const t = a.currentTime + at, n = Math.ceil(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t); if (freq1) f.frequency.exponentialRampToValueAtTime(freq1, t + dur);
  if (attack) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * LOUD, t + attack); } else g.gain.value = vol * LOUD;
  src.connect(f); f.connect(g); g.connect(master); src.start(t);
}
function buzz(f0, f1, dur, { type = "sawtooth", vol = 0.05, at = 0, wobble = 30, cut = 2500, attack = 0.02 } = {}) {
  const a = ctx(); if (!a || muted) return;
  const t = a.currentTime + at, o = a.createOscillator(), lp = a.createBiquadFilter(), g = a.createGain(), am = a.createGain(), lfo = a.createOscillator(), depth = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  lp.type = "lowpass"; lp.frequency.value = cut;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * LOUD, t + attack); g.gain.setValueAtTime(vol * LOUD, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  lfo.frequency.value = wobble; depth.gain.value = 0.5; am.gain.value = 0.5; lfo.connect(depth); depth.connect(am.gain);
  o.connect(lp); lp.connect(am); am.connect(g); g.connect(master);
  o.start(t); lfo.start(t); o.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
}
// FM: a carrier whose pitch is wobbled by a modulator; a decaying index gives a metallic clank
function fm(car, mod, index, dur, { vol = 0.1, at = 0, car1 = 0 } = {}) {
  const a = ctx(); if (!a || muted) return;
  const t = a.currentTime + at, c = a.createOscillator(), m = a.createOscillator(), mg = a.createGain(), g = a.createGain();
  c.frequency.setValueAtTime(car, t); if (car1) c.frequency.exponentialRampToValueAtTime(car1, t + dur);
  m.frequency.value = mod; mg.gain.setValueAtTime(index * mod, t); mg.gain.exponentialRampToValueAtTime(1, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * LOUD, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  m.connect(mg); mg.connect(c.frequency); c.connect(g); g.connect(master);
  c.start(t); m.start(t); c.stop(t + dur + 0.02); m.stop(t + dur + 0.02);
}
// a struck metal plate: a few inharmonic sine partials that die away fast, high ones first
const strike = (f, dur, vol, at = 0) => [[1, 1], [2.76, .5], [5.4, .3], [8.93, .18]].forEach(([r, v], i) => tone(f * r, f * r, dur / (1 + i), { type: "sine", vol: vol * v, at }));
// crumbling floor: a handful of stones letting go, short and dry, and someone going down the pit after them
function crumble() { [[2100, 0, .2], [1500, .035, .17], [2700, .06, .12], [1250, .1, .15], [1900, .15, .1], [1050, .2, .09]].forEach(([freq, at, vol]) => noise(.05, { freq, q: 2.2, vol, at })); }
function fall() { tone(760, 210, .3, { type: "triangle", vol: .06, attack: .01 }); [[900, .3, .16], [1400, .34, .08]].forEach(([freq, at, vol]) => noise(.05, { freq, q: 1.5, vol, at })); }
// blowing up at 100: a dry crack, a blast that sinks fast, and then the pieces coming down. Little bass, or it's an earful (Mike)
function boom() {
  noise(.05, { freq: 3200, type: "highpass", vol: .2 }); noise(.42, { freq: 1500, freq1: 260, q: .5, vol: .4 }); noise(.7, { freq: 620, freq1: 210, q: .7, vol: .22, at: .04 }); tone(260, 95, .22, { type: "triangle", vol: .13, attack: .002 });
  [[1450, .36, .05], [1980, .47, .035], [1220, .55, .04], [2300, .68, .02]].forEach(([f, at, vol]) => strike(f, .16, vol, at));
}
const synthDoor = {
  open: () => { noise(0.22, { freq: 1100, q: 1.5, vol: 0.12 }); tone(330, 660, 0.2, { type: "sine", vol: 0.09 }); },
  close: () => { noise(0.18, { freq: 700, q: 1.5, vol: 0.12 }); tone(400, 160, 0.16, { type: "sine", vol: 0.1 }); },
};
// the mix of sounds the game had before the themes (Mike 12-21: "some are beepy, some scrape-y")
const mixed = {
  step: () => tone(220, 180, 0.05, { type: "triangle", vol: 0.12 }),
  bump: () => tone(110, 70, 0.08, { type: "square", vol: 0.09 }),
  push: () => noise(0.12, { freq: 300, q: 0.8, vol: 0.4 }),
  key: () => { tone(1320, 1320, 0.08, { type: "triangle", vol: 0.1 }); tone(1760, 1760, 0.12, { type: "triangle", vol: 0.08, at: 0.05 }); },
  lock: () => { tone(500, 380, 0.06, { type: "square", vol: 0.07 }); tone(900, 900, 0.1, { type: "triangle", vol: 0.08, at: 0.04 }); },
  // a battery going in: a big electric hum that swells up (Mike: "hum without zap, but bigger")
  battery: () => { buzz(55, 110, 0.6, { type: "square", vol: 0.07, wobble: 50, cut: 1200, attack: 0.06 }); buzz(110, 220, 0.6, { type: "sawtooth", vol: 0.04, wobble: 50, cut: 1600, attack: 0.06 }); },
  // a plate going down or coming back up: a small button click (Mike's pick, "B: button click")
  plateDown: () => { tone(1800, 1800, 0.015, { type: "square", vol: 0.04 }); tone(900, 900, 0.035, { type: "triangle", vol: 0.07, at: 0.01 }); },
  plateUp: () => tone(1300, 1300, 0.015, { type: "square", vol: 0.03 }),
  open: () => synthDoor.open(),
  close: () => synthDoor.close(),
  gate: () => { noise(0.25, { freq: 1800, q: 6, vol: 0.12 }); tone(180, 120, 0.25, { type: "square", vol: 0.06 }); },
  portal: () => { tone(300, 900, 0.3, { type: "sine", vol: 0.12 }); tone(450, 1350, 0.3, { type: "sine", vol: 0.06, at: 0.02 }); },
  back: () => { tone(900, 300, 0.35, { type: "sine", vol: 0.12 }); },
  goal: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.25, { type: "triangle", vol: 0.1, at: i * 0.07 })),
  solved: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.45, { type: "triangle", vol: 0.1, at: 0.15 + i * 0.09 })),
  crush: () => { noise(0.3, { freq: 200, q: 0.7, vol: 0.4 }); tone(90, 40, 0.3, { type: "square", vol: 0.1 }); },
  crumble, fall, boom,
  paradox: () => { tone(330, 311, 0.6, { type: "sawtooth", vol: 0.05 }); tone(349, 370, 0.6, { type: "sawtooth", vol: 0.05 }); },
};

// Sound themes (Mike 12-21: one consistent theme, every sound short and quick). Every theme plays
// the same score below; a theme only says what its three voices sound like:
//   tick(v, at)     a tiny accent (steps, plates)
//   thud(f, at, v)  a short low body (bumps, pushes, doors, crushes)
//   note(f, at, v)  a short pitched note (keys, portals, the goal, solving)
const score = (V) => ({
  step: (who = [0]) => who.forEach((_, i) => V.tick(0.9, i * 0.05)),
  bump: () => V.thud(110, 0, 0.8),
  push: () => { V.thud(200, 0, 0.8); V.thud(160, 0.045, 0.7); },
  key: () => { V.note(1047, 0, 0.8); V.note(1568, 0.05, 0.7); },
  lock: () => { V.tick(1); V.note(784, 0.03, 0.8); },
  battery: () => { V.note(392, 0, 0.8); V.note(523, 0.04, 0.8); V.note(784, 0.08, 0.8); },
  plateDown: () => { V.tick(1); V.thud(420, 0.01, 0.5); },
  plateUp: () => V.tick(0.6),
  open: () => { V.thud(260, 0, 1); V.thud(390, 0.05, 0.9); },
  close: () => { V.thud(390, 0, 1); V.thud(240, 0.05, 1); },
  gate: () => { V.thud(160, 0, 1); V.thud(120, 0.06, 1); },
  portal: () => [523, 659, 784, 1047].forEach((f, i) => V.note(f, i * 0.03, 0.7)),
  back: () => [1047, 784, 659, 523].forEach((f, i) => V.note(f, i * 0.03, 0.7)),
  goal: () => { V.note(784, 0, 0.9); V.note(1175, 0.06, 0.9); },
  solved: () => [523, 659, 784, 1047].forEach((f, i) => V.note(f, 0.15 + i * 0.09, 1)),
  crush: () => { V.thud(90, 0, 1.6); V.thud(60, 0.05, 1.6); },
  crumble, fall, boom,
  paradox: () => { V.note(466, 0, 0.8); V.note(494, 0, 0.8); V.note(466, 0.12, 0.8); V.note(494, 0.12, 0.8); },
});
const voices = {
  // marimba and woodblocks: struck wood with a fast decay
  wood: {
    tick: (v, at = 0) => { tone(1900, 1900, 0.018, { vol: 0.06 * v, at, attack: 0.001 }); tone(5200, 5200, 0.008, { vol: 0.02 * v, at, attack: 0.001 }); },
    thud: (f, at = 0, v = 1) => { tone(f, f * 0.94, 0.07, { vol: 0.13 * v, at, attack: 0.001 }); tone(f * 2.7, f * 2.6, 0.03, { type: "triangle", vol: 0.05 * v, at, attack: 0.001 }); },
    note: (f, at = 0, v = 1) => { tone(f, f, 0.22, { vol: 0.08 * v, at, attack: 0.002 }); tone(f * 4, f * 4, 0.04, { vol: 0.03 * v, at, attack: 0.001 }); },
  },
  // soft and toylike, in the spirit of cozy rule-pushing puzzle games: little pops and plucks
  pop: {
    tick: (v, at = 0) => tone(900, 380, 0.025, { vol: 0.09 * v, at, attack: 0.001 }),
    thud: (f, at = 0, v = 1) => tone(f * 1.6, f * 0.8, 0.07, { vol: 0.16 * v, at, attack: 0.002 }),
    note: (f, at = 0, v = 1) => { tone(f * 1.02, f, 0.12, { type: "triangle", vol: 0.09 * v, at, attack: 0.001 }); tone(f * 2, f * 2, 0.03, { vol: 0.02 * v, at, attack: 0.001 }); },
  },
  // clean test-lab machinery, in the spirit of sci-fi portal puzzles: servo clicks, air-piston thunks
  // and smooth synth tones
  lab: {
    tick: (v, at = 0) => { tone(2600, 2600, 0.006, { type: "square", vol: 0.02 * v, at, attack: 0.0005 }); noise(0.006, { freq: 5000, type: "highpass", vol: 0.12 * v, at }); },
    thud: (f, at = 0, v = 1) => { tone(f * 1.3, f * 0.6, 0.07, { vol: 0.15 * v, at, attack: 0.001 }); noise(0.04, { freq: 1600, freq1: 500, q: 1.2, vol: 0.12 * v, at }); },
    note: (f, at = 0, v = 1) => { tone(f, f, 0.1, { vol: 0.06 * v, at, attack: 0.004 }); tone(f * 1.006, f * 1.006, 0.1, { type: "triangle", vol: 0.03 * v, at, attack: 0.004 }); },
  },
  // beeps: clean square and sine blips, like the old sounds but all from one kit
  beep: {
    tick: (v, at = 0) => tone(2000, 2000, 0.012, { type: "square", vol: 0.07 * v, at, attack: 0.001 }),
    thud: (f, at = 0, v = 1) => tone(f, f * 0.7, 0.05, { type: "square", vol: 0.15 * v, at, attack: 0.001 }),
    note: (f, at = 0, v = 1) => tone(f, f, 0.07, { type: "square", vol: 0.1 * v, at, attack: 0.002 }),
  },
  // glass and bells: FM chimes, soft and bright
  glass: {
    tick: (v, at = 0) => tone(3100, 3100, 0.015, { vol: 0.05 * v, at, attack: 0.001 }),
    thud: (f, at = 0, v = 1) => fm(f, f * 1.41, 1.5, 0.09, { vol: 0.12 * v, at }),
    note: (f, at = 0, v = 1) => fm(f, f * 3.5, 1.2, 0.3, { vol: 0.07 * v, at }),
  },
};
export const themes = { ...Object.fromEntries(Object.entries(voices).map(([k, v]) => [k, score(v)])), mixed };
// a slow-ish run of detuned glass notes, each with a quiet echo; bend < 1 lets every note sag down
function mystic(fs, at, bend = 1) {
  fs.forEach((f, i) => {
    const t = at + i * 0.045;
    for (const [d, v] of [[1, 0.05], [1.007, 0.035]]) {
      fm(f * d, f * d * 2.01, 0.8, 0.32, { vol: v, at: t, car1: bend < 1 ? f * d * bend : 0 });
      fm(f * d, f * d * 2.01, 0.8, 0.28, { vol: v * 0.3, at: t + 0.13, car1: bend < 1 ? f * d * bend : 0 });
    }
  });
}
// Glass's own versions of a few sounds (Mike 12-21: "battery in should sound more electric, plate
// noises don't sound right, bump could be a little bigger")
Object.assign(themes.glass, {
  battery: () => sample("battery-in", 0.45),
  // it plays on every move, so it stays quiet
  // one soft brush stroke with a little weight under it (Mike: "more brushy")
  push: () => { noise(0.13, { freq: 1300, freq1: 700, q: 0.5, vol: 0.14, attack: 0.025 }); tone(150, 110, 0.08, { vol: 0.07, attack: 0.01 }); },
  plateDown: () => sample("plate-on", 0.6),
  plateUp: () => sample("plate-off", 0.45),
  // a fuller knock: a deeper glass thud with a low body under it
  // portals (Mike: "more mysterious"): an augmented, whole-tone shimmer of detuned glass with a faint
  // echo, rising going in and falling coming back out at t=0
  portal: () => mystic([523, 659, 831, 1047], 0),
  back: () => mystic([1047, 831, 659, 523], 0, 0.97),
  // picking something up: one short, dry "chk". Two made by hand sounded wrong to Mike (the second
  // "like a compressed airburst"), so this one is generated and trimmed
  key: () => sample("chk-e", 0.8),
  step: (who) => walk(steps[STEP], who),
  bump: () => { fm(140, 197, 2.5, 0.14, { vol: 0.13 }); tone(95, 60, 0.11, { vol: 0.1, attack: 0.001 }); },
});
// Steps (Mike: "just a little whoop sound, kinda like Baba Is You"): short, soft and rising. Every other one is a touch
// lower, like two feet. The others are to compare, on the soundboard
let foot = 0;
const whoop = (f0, f1, dur, { at = 0, by = 1, vol, ...o }) => tone(f0 * by, f1 * by, dur, { attack: 0.014, at, vol, ...o });
export const steps = {
  a: (o) => whoop(300, 560, 0.085, { ...o, vol: 0.07 * o.vol }),
  b: (o) => whoop(420, 760, 0.06, { ...o, vol: 0.055 * o.vol }),
  c: (o) => whoop(260, 430, 0.1, { type: "triangle", ...o, vol: 0.075 * o.vol }),
  d: (o) => { whoop(300, 520, 0.08, { ...o, vol: 0.055 * o.vol }); noise(0.06, { freq: 700 * o.by, freq1: 1500 * o.by, q: 1.2, vol: 0.05 * o.vol, attack: 0.02, at: o.at }); },
};
// When several of you walk at once, each one is heard: one after the other, close together, everyone at their own pitch (Mike)
const PITCH = [1, 1.19, .84, 1.41, 1.06, 1.26];
export const walk = (one, who = [0]) => { const by = (foot ^= 1) ? 1 : .92; who.forEach((k, i) => one({ at: i * 0.05, by: by * PITCH[k % PITCH.length], vol: 1 / Math.sqrt(1 + (who.length - 1) / 2) })); };
export const STEP = "a";
export const THEME_NAMES = { pop: "Pop", lab: "Lab", beep: "Beep", wood: "Wood", glass: "Glass", mixed: "Old mix" };
// the theme: ?theme= wins, then the last one picked on the soundboard
let theme = new URLSearchParams(location.search).get("theme") || localStorage.getItem("tc:theme") || "glass";
if (!themes[theme]) theme = "glass";
export const getTheme = () => theme;
export function setTheme(t) { if (themes[t]) { theme = t; localStorage.setItem("tc:theme", t); } }
// what main.js calls: each name plays the current theme's version
export const sfx = Object.fromEntries(Object.keys(mixed).map((k) => [k, (...a) => themes[theme][k](...a)]));
// render one sound of a theme offline (for measuring loudness and length in tests)
export async function renderOffline(t, name, secs = 1) {
  const keep = [ac, master, muted, theme];
  const off = new OfflineAudioContext(1, Math.ceil(44100 * secs), 44100);
  ac = off; master = off.createGain(); muted = false;
  const comp = off.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(off.destination);
  try { themes[t][name](); } finally { [ac, master, muted, theme] = keep; }
  return off.startRendering();
}
window.__tcSound = () => ({ context: ac?.state ?? "none" });
