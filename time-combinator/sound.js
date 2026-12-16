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
  // doors slide: an airy whoosh with a rising (opening) or falling (closing) hum
  open: () => { noise(0.22, { freq: 1100, q: 1.5, vol: 0.12 }); tone(330, 660, 0.2, { type: "sine", vol: 0.09 }); },
  close: () => { noise(0.18, { freq: 700, q: 1.5, vol: 0.12 }); tone(400, 160, 0.16, { type: "sine", vol: 0.1 }); },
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
// candidates on the soundboard (sounds.html) for Mike to pick from; not used by the game
export const candidates = {
  "Door opens": {
    "E: wooden door creak": () => { buzz(170, 260, 0.4, { type: "sawtooth", vol: 0.035, wobble: 11, cut: 1400 }); tone(90, 60, 0.1, { type: "sine", vol: 0.12, at: 0.36 }); },
    "F: elevator ding, then slide": () => { tone(1046, 1046, 0.35, { type: "sine", vol: 0.08 }); noise(0.28, { freq: 500, freq1: 900, q: 0.8, vol: 0.08, at: 0.12, attack: 0.05 }); },
    "G: portcullis chain": () => { for (let i = 0; i < 12; i++) noise(0.02, { freq: 2800, q: 8, vol: 0.14, at: i * 0.032 }); tone(110, 80, 0.12, { type: "square", vol: 0.05, at: 0.4 }); },
    "H: bolt, ka-chunk": () => { tone(220, 130, 0.05, { type: "square", vol: 0.07 }); noise(0.05, { freq: 350, vol: 0.2 }); tone(180, 100, 0.07, { type: "square", vol: 0.08, at: 0.1 }); noise(0.07, { freq: 260, vol: 0.24, at: 0.1 }); },
    "I: garage roll-up": () => { buzz(38, 46, 0.55, { type: "square", vol: 0.06, wobble: 24, cut: 700, attack: 0.05 }); noise(0.55, { freq: 400, type: "lowpass", vol: 0.12, attack: 0.05 }); },
    "current": () => sfx.open(),
  },
  "Door closes": {
    "E: wooden door creak": () => { buzz(260, 170, 0.3, { type: "sawtooth", vol: 0.035, wobble: 11, cut: 1400 }); tone(85, 45, 0.16, { type: "sine", vol: 0.2, at: 0.28 }); noise(0.08, { freq: 200, type: "lowpass", vol: 0.25, at: 0.28 }); },
    "F: elevator slide, then ding": () => { noise(0.25, { freq: 900, freq1: 500, q: 0.8, vol: 0.08, attack: 0.04 }); tone(784, 784, 0.35, { type: "sine", vol: 0.08, at: 0.22 }); },
    "G: portcullis drop": () => { for (let i = 0; i < 8; i++) noise(0.02, { freq: 2800, q: 8, vol: 0.12, at: i * 0.022 }); tone(90, 45, 0.2, { type: "square", vol: 0.08, at: 0.18 }); noise(0.1, { freq: 200, vol: 0.3, at: 0.18 }); },
    "H: bolt, chunk-ka": () => { tone(180, 100, 0.07, { type: "square", vol: 0.08 }); noise(0.07, { freq: 260, vol: 0.24 }); tone(240, 160, 0.04, { type: "square", vol: 0.06, at: 0.1 }); noise(0.04, { freq: 450, vol: 0.16, at: 0.1 }); },
    "I: garage roll-down": () => { buzz(46, 36, 0.5, { type: "square", vol: 0.06, wobble: 24, cut: 700 }); noise(0.5, { freq: 400, type: "lowpass", vol: 0.12 }); tone(70, 40, 0.15, { type: "sine", vol: 0.15, at: 0.48 }); },
    "current": () => sfx.close(),
  },
};
window.__tcSound = () => ({ context: ac?.state ?? "none" });
