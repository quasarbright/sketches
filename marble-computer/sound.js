// Small synthesized sounds, one per thing a marble does. The page only makes them after a click or
// key press, which browsers require anyway.
let ac = null, out = null, muted = localStorage.getItem("marble-computer:muted") === "1";
export const isMuted = () => muted;
export function setMuted(m) { muted = m; localStorage.setItem("marble-computer:muted", m ? "1" : "0"); }
for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, () => {
  if (!ac) {
    ac = new AudioContext(); out = ac.createDynamicsCompressor(); out.threshold.value = -18;
    const g = ac.createGain(); g.gain.value = 0.55; out.connect(g); g.connect(ac.destination);
  }
  if (ac.state !== "running") ac.resume().catch(() => {});
}, { capture: true, passive: true });

function tone(f0, f1, dur, vol, type = "sine", at = 0) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}
const SOUNDS = {
  lever: () => tone(520, 340, 0.07, 0.3, "triangle"),
  gate: () => tone(300, 250, 0.05, 0.18, "triangle"),
  trigger: () => tone(1320, 1310, 0.35, 0.16),
  pad: () => tone(190, 560, 0.16, 0.24),
  clack: () => tone(2100, 1500, 0.03, 0.07, "triangle"),
  plate: () => tone(760, 700, 0.05, 0.16, "triangle"),
  bumper: (at) => { tone(170, 75, 0.1, 0.42, "sine", at); tone(620, 380, 0.025, 0.12, "triangle", at); },   // a solid thunk
  stopper: () => tone(420, 380, 0.04, 0.14, "triangle"),
  switch: () => tone(900, 500, 0.04, 0.2, "square"),
  lamp: () => tone(1150, 1170, 0.09, 0.09),
  drain: () => tone(420, 180, 0.12, 0.12),
  blocked: () => tone(150, 105, 0.09, 0.13, "triangle"),
  tally: () => tone(880, 860, 0.05, 0.12, "triangle"),
};
// A note is a wooden bar with a soft mallet: the bar's own tone, and the two above it that a real bar is
// cut to have, which die away much sooner.
export const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export function ring(pitch, at = 0, vol = 1) {
  if (muted || ac?.state !== "running") return;
  const f = 261.626 * 2 ** (pitch / 12), long = 1.3 - pitch * 0.022;
  tone(f, f, long, 0.34 * vol, "sine", at); tone(f * 3.98, f * 3.98, long * 0.28, 0.075 * vol, "sine", at); tone(f * 9.9, f * 9.9, 0.05, 0.03 * vol, "sine", at);
}
// what a beat sounds like: each kind of thing once, however many marbles did it
export function sound(kind) { if (!muted && ac?.state === "running") SOUNDS[kind]?.(); }
let thud = 0;
export function beatSounds(sim, seconds) {   // how long a beat takes
  if (muted || !ac || ac.state !== "running") return;
  const struck = new Map();
  for (const r of sim.rings) if (!r.age) { const p = sim.design.parts.get(r.id); if (p && !struck.has(p.pitch)) struck.set(p.pitch, r.at * seconds); }
  for (const [pitch, at] of [...struck].slice(0, 12)) ring(pitch, at, 1 / Math.sqrt(Math.min(12, struck.size)));   // several at once are a chord
  // a blocked source can go on for as long as the machine runs, so it's quiet and never a rattle
  if (sim.tried.size && ac.currentTime - thud > 0.3) { thud = ac.currentTime; SOUNDS.blocked(); }
  for (const k of new Set([...sim.passed.map((p) => p.kind), ...[...sim.acted].map((id) => sim.design.parts.get(id)?.kind).filter((k) => k === "lamp"), (sim.lawn.clacks || sim.hits) && "clack"])) SOUNDS[k]?.(k === "bumper" ? Math.max(0, sim.shoves.find((s) => !s.age)?.at ?? 0) * seconds : 0);
}
