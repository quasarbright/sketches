// Little synthesized sounds, made on the fly with WebAudio (no files). One call per thing that
// happens in a step; main.js works out what happened from the frames before and after.
let ac = null, master = null;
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
  if (!ac) make();
  if (ac && ac.state !== "running" && ac.state !== "closed") ac.resume().catch(() => {});
  return ac;
}

// iPhone (Chrome there is WebKit too): going to the background, a call or another app suspends or
// interrupts the AudioContext, and it only comes back inside a tap. A context that won't come back
// is thrown away and made again.
let wokeAt = 0;
function unlock() {
  if (ac && (ac.state === "closed" || ac.state === "interrupted")) { try { ac.close(); } catch {} ac = null; }
  const a = ctx(); if (!a) return;
  prepare();
  // a silent blip inside the tap, which is what actually unlocks output on iOS
  const b = a.createBuffer(1, 1, 22050), src = a.createBufferSource(); src.buffer = b; src.connect(a.destination); src.start(0);
  // if it still isn't running a moment after a tap, start over with a fresh context on the next one
  const t = (wokeAt = performance.now());
  setTimeout(() => { if (wokeAt === t && ac && ac.state !== "running") { try { ac.close(); } catch {} ac = null; } }, 400);
}
for (const ev of ["pointerdown", "touchend", "click", "keydown"]) window.addEventListener(ev, unlock, { capture: true, passive: true });
// iOS can hand back a context after the page was in the background that says "running" but makes no
// sound, so leaving the page throws it away; the next tap makes a fresh one
document.addEventListener("visibilitychange", () => {
  if (document.hidden && ac) { try { ac.close(); } catch {} ac = null; }
});
window.addEventListener("pagehide", () => { if (ac) { try { ac.close(); } catch {} ac = null; } });
// recorded samples (generated with Seed Audio, see sounds/): the bytes are fetched once and decoded
// for each AudioContext, since iOS makes a fresh context after the page was in the background
const SAMPLES = {};
const decoded = new WeakMap();
function loadSample(name) {
  if (SAMPLES[name]) return;
  SAMPLES[name] = { bytes: null };
  fetch(new URL(`./sounds/${name}.mp3`, import.meta.url)).then((r) => r.arrayBuffer()).then((b) => { SAMPLES[name].bytes = b; prepare(); }).catch(() => {});
}
// decode every fetched sample for the current context, so the first play has no delay
function prepare() {
  if (!ac) return;
  let m = decoded.get(ac); if (!m) decoded.set(ac, (m = {}));
  for (const [name, s] of Object.entries(SAMPLES)) {
    if (!s.bytes || m[name]) continue;
    m[name] = "pending";
    ac.decodeAudioData(s.bytes.slice(0)).then((buf) => { m[name] = buf; }, () => { delete m[name]; });
  }
}
function sample(name, { vol = 1 } = {}) {
  const a = ctx(); if (!a || muted) return;
  prepare();
  const buf = decoded.get(a)?.[name]; if (!buf || buf === "pending") return;
  const src = a.createBufferSource(), g = a.createGain();
  src.buffer = buf; g.gain.value = vol; src.connect(g); g.connect(master); src.start();
}
// which generated door to play: ?door=A, B or C (A by default); ?door=synth plays the old synth one
const DOOR = (new URLSearchParams(location.search).get("door") || "A").toUpperCase();
for (const v of "ABC") for (const k of ["open", "close"]) loadSample(`door-${v}-${k}`);
// every sound below is scaled by this, to sit about as loud as Minesweeper
const LOUD = 3.5;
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
const synthDoor = {
  open: () => { noise(0.22, { freq: 1100, q: 1.5, vol: 0.12 }); tone(330, 660, 0.2, { type: "sine", vol: 0.09 }); },
  close: () => { noise(0.18, { freq: 700, q: 1.5, vol: 0.12 }); tone(400, 160, 0.16, { type: "sine", vol: 0.1 }); },
};
export const sfx = {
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
  // doors: generated samples (Seed Audio); ?door=synth keeps the old synthesized whoosh
  open: () => (DOOR === "SYNTH" ? synthDoor.open() : sample(`door-${DOOR}-open`)),
  close: () => (DOOR === "SYNTH" ? synthDoor.close() : sample(`door-${DOOR}-close`)),
  gate: () => { noise(0.25, { freq: 1800, q: 6, vol: 0.12 }); tone(180, 120, 0.25, { type: "square", vol: 0.06 }); },
  // a portal sealing behind whoever went in: a low clunk that closes the whoosh
  seal: () => { tone(220, 70, 0.22, { type: "triangle", vol: 0.16, at: 0.2 }); noise(0.08, { freq: 300, vol: 0.12, at: 0.2 }); },
  portal: () => { tone(300, 900, 0.3, { type: "sine", vol: 0.12 }); tone(450, 1350, 0.3, { type: "sine", vol: 0.06, at: 0.02 }); },
  back: () => { tone(900, 300, 0.35, { type: "sine", vol: 0.12 }); },
  goal: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.25, { type: "triangle", vol: 0.1, at: i * 0.07 })),
  solved: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.45, { type: "triangle", vol: 0.1, at: 0.15 + i * 0.09 })),
  crush: () => { noise(0.3, { freq: 200, q: 0.7, vol: 0.4 }); tone(90, 40, 0.3, { type: "square", vol: 0.1 }); },
  paradox: () => { tone(330, 311, 0.6, { type: "sawtooth", vol: 0.05 }); tone(349, 370, 0.6, { type: "sawtooth", vol: 0.05 }); },
};
// candidates on the soundboard (sounds.html) for Mike to pick from. The game plays one by ?door=
export const candidates = {
  "Door opens": {
    "A: sci-fi pneumatic": () => sample("door-A-open"),
    "B: steel bolt clunk": () => sample("door-B-open"),
    "C: stone scrape": () => sample("door-C-open"),
    "old synth": () => synthDoor.open(),
  },
  "Door closes": {
    "A: sci-fi pneumatic": () => sample("door-A-close"),
    "B: steel bolt clunk": () => sample("door-B-close"),
    "C: stone scrape": () => sample("door-C-close"),
    "old synth": () => synthDoor.close(),
  },
};
window.__tcSound = () => ({ context: ac?.state ?? "none" });
