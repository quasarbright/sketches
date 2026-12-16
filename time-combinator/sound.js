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
  battery: () => { tone(300, 1200, 0.18, { type: "sawtooth", vol: 0.05 }); noise(0.15, { freq: 3000, q: 2, vol: 0.06 }); },
  // a plate going down or coming back up: a sharp mechanical click, nothing like a footstep
  plateDown: () => { noise(0.035, { freq: 2600, q: 3, vol: 0.3 }); tone(150, 90, 0.07, { type: "square", vol: 0.07 }); },
  plateUp: () => { noise(0.03, { freq: 3800, q: 3, vol: 0.18 }); tone(210, 280, 0.05, { type: "square", vol: 0.05 }); },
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
  "Plate, pressed": {
    "A: soft thunk": () => { tone(180, 110, 0.1, { type: "sine", vol: 0.16 }); noise(0.05, { freq: 500, type: "lowpass", vol: 0.08 }); },
    "B: button click": () => { tone(1800, 1800, 0.015, { type: "square", vol: 0.04 }); tone(900, 900, 0.035, { type: "triangle", vol: 0.07, at: 0.01 }); },
    "C: stone slab": () => { noise(0.12, { freq: 250, q: 0.7, vol: 0.22 }); tone(90, 55, 0.13, { type: "sine", vol: 0.14 }); },
    "D: two-note chime": () => { tone(660, 660, 0.07, { type: "triangle", vol: 0.1 }); tone(990, 990, 0.1, { type: "triangle", vol: 0.08, at: 0.05 }); },
    "current": () => sfx.plateDown(),
  },
  "Plate, released": {
    "A: soft thunk": () => tone(130, 190, 0.08, { type: "sine", vol: 0.1 }),
    "B: button click": () => tone(1300, 1300, 0.015, { type: "square", vol: 0.03 }),
    "C: stone slab": () => noise(0.09, { freq: 420, q: 0.8, vol: 0.12 }),
    "D: two-note chime": () => { tone(990, 990, 0.07, { type: "triangle", vol: 0.08 }); tone(660, 660, 0.1, { type: "triangle", vol: 0.07, at: 0.05 }); },
    "current": () => sfx.plateUp(),
  },
  "Battery in": {
    "A: charging whine": () => { buzz(180, 1400, 0.4, { vol: 0.06, wobble: 28, cut: 3000 }); noise(0.05, { freq: 5000, q: 1, vol: 0.06, at: 0.36 }); },
    "B: zap, then hum": () => { noise(0.05, { freq: 4500, q: 0.8, vol: 0.16 }); buzz(60, 120, 0.35, { type: "square", vol: 0.04, wobble: 50, cut: 900, at: 0.03 }); },
    "C: power-up with sparks": () => { tone(300, 1500, 0.32, { type: "sine", vol: 0.08 }); for (let i = 0; i < 6; i++) noise(0.012, { freq: 6000, q: 2, vol: 0.12, at: 0.03 + i * 0.05 + Math.random() * 0.02 }); },
    "D: capacitor fill": () => { buzz(90, 600, 0.5, { vol: 0.05, wobble: 18, cut: 1800 }); tone(1200, 1200, 0.12, { type: "sine", vol: 0.06, at: 0.45 }); },
    "current": () => sfx.battery(),
  },
  "Door opens": {
    "A: sliding metal door": () => { noise(0.32, { freq: 400, freq1: 1500, q: 1.2, vol: 0.16, attack: 0.04 }); tone(130, 80, 0.09, { type: "square", vol: 0.06, at: 0.3 }); },
    "B: heavy stone door": () => { noise(0.5, { freq: 220, type: "lowpass", vol: 0.3, attack: 0.08 }); tone(65, 50, 0.5, { type: "sine", vol: 0.12 }); },
    "C: pneumatic hiss": () => { tone(160, 90, 0.06, { type: "square", vol: 0.06 }); noise(0.3, { freq: 3500, freq1: 1500, type: "highpass", vol: 0.1, at: 0.04 }); },
    "D: latch, then slide": () => { tone(900, 700, 0.03, { type: "square", vol: 0.05 }); noise(0.25, { freq: 700, freq1: 1200, q: 1.5, vol: 0.13, at: 0.06, attack: 0.03 }); },
    "current": () => sfx.open(),
  },
  "Door closes": {
    "A: sliding metal door": () => { noise(0.26, { freq: 1500, freq1: 400, q: 1.2, vol: 0.16, attack: 0.03 }); tone(120, 60, 0.12, { type: "square", vol: 0.09, at: 0.24 }); noise(0.06, { freq: 300, vol: 0.2, at: 0.24 }); },
    "B: heavy stone door": () => { noise(0.35, { freq: 260, type: "lowpass", vol: 0.28, attack: 0.05 }); tone(70, 40, 0.2, { type: "sine", vol: 0.18, at: 0.3 }); noise(0.1, { freq: 180, vol: 0.3, at: 0.3 }); },
    "C: pneumatic hiss": () => { noise(0.22, { freq: 1500, freq1: 3500, type: "highpass", vol: 0.1 }); tone(140, 70, 0.08, { type: "square", vol: 0.08, at: 0.2 }); },
    "D: slide, then latch": () => { noise(0.22, { freq: 1200, freq1: 600, q: 1.5, vol: 0.13, attack: 0.03 }); tone(700, 500, 0.04, { type: "square", vol: 0.06, at: 0.22 }); },
    "current": () => sfx.close(),
  },
  "Push": {
    "A: same, a third as loud": () => noise(0.12, { freq: 300, q: 0.8, vol: 0.14 }),
    "B: soft shove": () => { noise(0.1, { freq: 600, q: 1, vol: 0.1 }); tone(120, 90, 0.08, { type: "sine", vol: 0.05 }); },
    "C: light scrape": () => noise(0.18, { freq: 1200, q: 4, vol: 0.08 }),
    "current": () => sfx.push(),
  },
};
window.__tcSound = () => ({ context: ac?.state ?? "none" });
