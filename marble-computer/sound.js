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
  tally: () => tone(880, 860, 0.05, 0.12, "triangle"),
};
// what a beat sounds like: each kind of thing once, however many marbles did it
export function beatSounds(sim) {
  if (muted || !ac || ac.state !== "running") return;
  for (const k of new Set([...sim.passed.map((p) => p.kind), (sim.lawn.clacks || sim.hits) && "clack"])) SOUNDS[k]?.();
}
