// Little synthesized sounds, made on the fly with WebAudio (no files). One call per thing that
// happens in a step; main.js works out what happened from the frames before and after.
let ac = null, master = null;
let muted = localStorage.getItem("tc:muted") === "1";
export const isMuted = () => muted;
export function setMuted(m) { muted = m; localStorage.setItem("tc:muted", m ? "1" : "0"); if (master) master.gain.value = m ? 0 : 0.5; if (m) keepAlive?.pause(); }
function make() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  // iOS Safari 16.4+: play through the ringer's silent switch, like a game
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
  return ac;
}
function ctx() {
  if (!ac) make();
  if (ac && ac.state !== "running" && ac.state !== "closed") ac.resume().catch(() => {});
  return ac;
}

// iPhone, and Chrome on iPhone too (it's WebKit underneath), has two ways of going quiet:
// - The ringer's silent switch mutes WebAudio, unless some <audio> element is playing media. Chrome's
//   web view doesn't offer navigator.audioSession, so a looping silent <audio> track keeps the page
//   in "media playback" mode, which isn't muted by the switch.
// - Going to the background, a call or another app suspends or interrupts the AudioContext, and it
//   only comes back inside a tap. A context that won't come back is thrown away and made again.
let keepAlive = null;
function silentTrack() {
  // half a second of 8 kHz mono silence as a WAV file
  const n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf), str = (o, t) => [...t].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, "data"); v.setUint32(40, n, true);
  for (let k = 0; k < n; k++) v.setUint8(44 + k, 128);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let wokeAt = 0;
function unlock() {
  if (IOS && !navigator.audioSession && !muted) {
    if (!keepAlive) { keepAlive = new Audio(silentTrack()); keepAlive.loop = true; keepAlive.setAttribute("playsinline", ""); keepAlive.preload = "auto"; }
    if (keepAlive.paused) keepAlive.play().catch(() => {});
  }
  if (ac && (ac.state === "closed" || ac.state === "interrupted")) { try { ac.close(); } catch {} ac = null; }
  const a = ctx(); if (!a) return;
  // a silent blip inside the tap, which is what actually unlocks output on iOS
  const b = a.createBuffer(1, 1, 22050), src = a.createBufferSource(); src.buffer = b; src.connect(a.destination); src.start(0);
  // if it still isn't running a moment after a tap, start over with a fresh context on the next one
  const t = (wokeAt = performance.now());
  setTimeout(() => { if (wokeAt === t && ac && ac.state !== "running") { try { ac.close(); } catch {} ac = null; } }, 400);
}
for (const ev of ["pointerdown", "touchend", "click", "keydown"]) window.addEventListener(ev, unlock, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { keepAlive?.pause(); return; }
  if (ac && ac.state !== "running") ac.resume().catch(() => {});
});
// a tone that slides from f0 to f1 over dur seconds
function tone(f0, f1, dur, { type = "sine", vol = 0.2, at = 0, attack = 0.005 } = {}) {
  const a = ctx(); if (!a || muted) return;
  const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
// a burst of filtered noise
function noise(dur, { freq = 800, q = 1, vol = 0.2, at = 0, type = "bandpass" } = {}) {
  const a = ctx(); if (!a || muted) return;
  const t = a.currentTime + at, n = Math.ceil(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master); src.start(t);
}
export const sfx = {
  step: () => tone(220, 180, 0.05, { type: "triangle", vol: 0.06 }),
  bump: () => tone(110, 70, 0.08, { type: "square", vol: 0.05 }),
  push: () => noise(0.12, { freq: 300, q: 0.8, vol: 0.25 }),
  key: () => { tone(1320, 1320, 0.08, { type: "triangle", vol: 0.1 }); tone(1760, 1760, 0.12, { type: "triangle", vol: 0.08, at: 0.05 }); },
  lock: () => { tone(500, 380, 0.06, { type: "square", vol: 0.07 }); tone(900, 900, 0.1, { type: "triangle", vol: 0.08, at: 0.04 }); },
  battery: () => { tone(300, 1200, 0.18, { type: "sawtooth", vol: 0.05 }); noise(0.15, { freq: 3000, q: 2, vol: 0.06 }); },
  open: () => tone(260, 520, 0.16, { type: "triangle", vol: 0.1 }),
  close: () => tone(300, 140, 0.14, { type: "triangle", vol: 0.12 }),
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
window.__tcSound = () => ({ context: ac?.state ?? "none", keepAlive: keepAlive ? (keepAlive.paused ? "paused" : "playing") : "none" });
