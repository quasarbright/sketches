// Every sound is a small model of the thing that makes it: a knock is a click of contact, and then the
// object ringing at its own few pitches, each dying away at its own rate. Wood dies away in a few
// hundredths of a second, and a spring wobbles. They're worked out once each,
// in a few versions, and every knock is played a little differently.
// The page only makes sound after a click or key press, which browsers require anyway.
import { marbleAt, struck } from "./motion.js";
import { SOLID } from "./engine.js";

let ac = null, out = null, muted = localStorage.getItem("marble-computer:muted") === "1";
export const isMuted = () => muted;
export function setMuted(m) { muted = m; localStorage.setItem("marble-computer:muted", m ? "1" : "0"); if (m) rolling({}); }
function plug(ctx) {
  ac = ctx; out = ac.createGain(); out.gain.value = 0.9;
  // anything too loud is rounded off instead of cracking
  const top = ac.createWaveShaper(), n = 2049;
  top.curve = Float32Array.from({ length: n }, (_, i) => { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x) * 3; return Math.sign(x) * (a < 0.5 ? a : 0.5 + 0.45 * Math.tanh((a - 0.5) / 0.45)); });
  const g = ac.createGain(); g.gain.value = 1 / 3; out.connect(g); g.connect(top); top.connect(ac.destination);
  loops = {}; fetchLatches();
}
for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, () => {
  if (!ac) plug(new AudioContext());
  if (ac.state === "suspended") ac.resume().catch(() => {});
}, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) rolling({}); });
const ready = () => !muted && ac && (ac.state === "running" || ac instanceof OfflineAudioContext);

// ---------- making them ----------
const RATE = 44100;
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, about = (v, k) => v * (1 + (rnd() - 0.5) * 2 * k);
// all of them equally loud, in their loudest twentieth of a second, so that LOUD below says how loud each is
function level(b) {
  const d = b.getChannelData(0), n = d.length, w = RATE / 20;
  let most = 0;
  for (let i = 0; i < n; i += w / 2) { let q = 0; for (let j = Math.floor(i); j < Math.min(n, i + w); j++) q += d[j] * d[j]; most = Math.max(most, q / w); }
  const k = 0.1 / Math.sqrt(most); for (let i = 0; i < n; i++) d[i] *= k;
  return b;
}
function buffer(sec, at) {
  const n = Math.ceil(sec * RATE), b = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 }), d = b.getChannelData(0);
  at(d, n);
  for (let i = 0, f = Math.min(n, 400); i < f; i++) d[n - 1 - i] *= i / f;
  return level(b);
}
// add a knock at `t` seconds: `modes` are [pitch, how loud, seconds to die away], `click` is how loud the
// contact is, and `soft` how many seconds it lasts, which takes the top off
function strike(d, t, modes, click = 0.3, soft = 0.0006, bend = 0) {
  const s = Math.floor(t * RATE);
  for (const [f0, vol, die] of modes) {
    const f = about(f0, 0.03), a = about(vol, 0.18) / (1 + (f * soft * 2.2) ** 2), p0 = rnd() * 0.4;
    for (let i = 0, ph = p0, n = Math.min(d.length - s, die * 7 * RATE); i < n; i++) { const u = i / RATE; ph += (2 * Math.PI * f * (1 + bend * Math.exp(-u / 0.02))) / RATE; d[s + i] += a * Math.sin(ph) * Math.exp(-u / die) * Math.min(1, u / 0.0004); }
  }
  let low = 0; const k = 1 - Math.exp(-1 / (soft * RATE));
  for (let i = 0, n = Math.min(d.length - s, soft * 12 * RATE); i < n; i++) { low += (rnd() * 2 - 1 - low) * k; d[s + i] += click * low * Math.exp(-i / RATE / (soft * 2.5)) * 2; }
}
// takes out what's under 250 Hz or so, which booms on headphones
function thin(d) { const k = Math.exp((-2 * Math.PI * 240) / RATE); for (let again = 0; again < 2; again++) for (let i = 0, was = 0, y = 0; i < d.length; i++) { const x = d[i]; y = k * (y + x - was); was = x; d[i] = y; } }
const pitch = (modes, k, vol = 1, die = 1) => modes.map(([f, a, t]) => [f * k, a * vol, t * die]);
const MAKE = {
  knock: [0.2, (d) => strike(d, 0, [[290, 0.6, 0.02], [520, 0.5, 0.015], [910, 0.3, 0.01], [1480, 0.12, 0.006]], 0.5, 0.001)],   // a marble dropping onto wood
joint: [0.12, (d) => strike(d, 0, [[340, 0.6, 0.017], [610, 0.5, 0.013], [1080, 0.26, 0.008], [1750, 0.08, 0.005]], 0.16, 0.0013)],   // rolling over the gap between two pieces of wood
  // dropping onto the floor: a rubber mat, a woven rug, or stone
  mat: [0.2, (d) => { strike(d, 0, [[360, 0.6, 0.016], [640, 0.34, 0.01], [1100, 0.1, 0.006]], 0.5, 0.0013); thin(d); }],
  rug: [0.2, (d) => { strike(d, 0, [[310, 0.6, 0.014], [480, 0.3, 0.009], [760, 0.06, 0.005]], 0.55, 0.0024); thin(d); thin(d); }],
  stone: [0.2, (d) => strike(d, 0, [[420, 0.3, 0.008], [1150, 0.42, 0.009], [1980, 0.3, 0.006], [2900, 0.1, 0.004]], 0.55, 0.0005)],
  clack: [0.1, (d) => strike(d, 0, [[980, 0.35, 0.006], [1720, 0.4, 0.007], [2650, 0.16, 0.004]], 0.45, 0.0005)],   // two marbles, heard through the wood they sit on
  // the lever and the gate are made like the switch: a small click as the catch lets go, then a clunk as it hits its stop
  lever: [0.2, (d) => { strike(d, 0, [[1350, 0.22, 0.005], [2900, 0.14, 0.003]], 0.4, 0.0003); strike(d, 0.034, [[240, 0.36, 0.014], [610, 0.45, 0.011], [1500, 0.34, 0.007], [2500, 0.12, 0.004]], 0.75, 0.0006); strike(d, 0.056, [[540, 0.14, 0.008], [1250, 0.1, 0.005]], 0.2, 0.0005); }],
  gate: [0.18, (d) => { strike(d, 0, [[1050, 0.26, 0.006], [2300, 0.16, 0.004]], 0.4, 0.0004); strike(d, 0.026, [[390, 0.32, 0.012], [860, 0.44, 0.01], [2050, 0.3, 0.006]], 0.6, 0.0005); }],
  plate: [0.14, (d) => { strike(d, 0, [[620, 0.35, 0.01], [1180, 0.3, 0.008], [2100, 0.12, 0.005]], 0.5, 0.0007); strike(d, 0.03, [[760, 0.16, 0.008], [1500, 0.12, 0.005]], 0.22, 0.0006); }], // a sprung metal plate going down and back
  stopper: [0.12, (d) => { strike(d, 0, [[720, 0.4, 0.009], [1650, 0.26, 0.006]], 0.55, 0.0005); strike(d, 0.02, [[420, 0.25, 0.01], [980, 0.16, 0.007]], 0.3, 0.0008); }],         // a peg pulled back
  bumper: [0.4, (d) => { strike(d, 0, [[118, 0.95, 0.045], [265, 0.5, 0.03], [610, 0.18, 0.014]], 0.55, 0.001, 0.35); spring(d, 0.012, 330, 0.07, 0.07); }],
  pad: [0.6, (d) => { strike(d, 0, [[210, 0.3, 0.03]], 0.3, 0.001); spring(d, 0, 176, 0.4, 0.13); }],
  switch: [0.12, (d) => { strike(d, 0, [[1500, 0.25, 0.006], [3300, 0.2, 0.004]], 0.35, 0.0003); strike(d, 0.016, [[950, 0.4, 0.01], [2600, 0.22, 0.006]], 0.5, 0.0004); }],
  lamp: [0.1, (d) => strike(d, 0, [[880, 0.3, 0.007], [1900, 0.22, 0.005], [3000, 0.08, 0.003]], 0.5, 0.0004)],               // the relay that turns it on
  lift: [0.12, (d) => strike(d, 0, [[560, 0.35, 0.01], [1240, 0.28, 0.007], [2300, 0.1, 0.004]], 0.5, 0.0006)],   // a tooth of the chain
  drain: [0.6, (d) => { for (let i = 0, t = 0; i < 5; i++, t += 0.075 * 0.78 ** i) strike(d, t, pitch([[340, 0.6, 0.03], [720, 0.35, 0.02], [1500, 0.12, 0.01]], 1 - i * 0.05, 0.75 ** i), 0.2 * 0.7 ** i, 0.0008); }],   // rattling down a pipe
  blocked: [0.3, (d) => { strike(d, 0, [[340, 0.6, 0.018], [720, 0.3, 0.011]], 0.5, 0.001); strike(d, 0.09, [[320, 0.4, 0.018], [690, 0.2, 0.011]], 0.36, 0.001); thin(d); }],
};
// a coil: overtones that aren't quite in line, all wobbling as it settles
function spring(d, at, f, vol, die) {
  const s = Math.floor(at * RATE), ph = [0, 0, 0, 0, 0];
  for (let i = 0; i < d.length - s; i++) { const u = i / RATE, w = 1 + 0.09 * Math.sin(2 * Math.PI * 23 * u) * Math.exp(-u / die) + 0.25 * Math.exp(-u / 0.03); let v = 0; ph.forEach((_, k) => { ph[k] += (2 * Math.PI * f * (k + 1) * (1 + 0.013 * k * k) * w) / RATE; v += Math.sin(ph[k]) / (k + 1.4); }); d[s + i] += vol * v * 0.45 * Math.exp(-u / die) * Math.min(1, u / 0.002); }
}
const made = new Map();
// The lever, gate and stopper can each be one of three recorded latches, or the one made here.
export const LATCHES = { "latch-1": "Mag Click", "latch-2": "Two-Part Latch", "latch-3": "Metal Snap", made: "Click and Clunk" };
const picks = { lever: "latch-3", gate: "latch-2", stopper: "latch-1" }, latches = {};
for (const k in picks) { const v = localStorage.getItem("marble-computer:latch-" + k); if (Object.hasOwn(LATCHES, v)) picks[k] = v; }
export const latchOf = (kind) => picks[kind];
export function setLatch(kind, v) { picks[kind] = v; localStorage.setItem("marble-computer:latch-" + kind, v); }
const load = (file) => fetch(new URL("./sounds/" + file, import.meta.url)).then((r) => r.arrayBuffer()).then((a) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(a));
let asked = null;
const fetchLatches = () => (asked ??= Promise.all(["latch-1", "latch-2", "latch-3"].map((k) => load(k + ".wav").then((b) => { latches[k] = level(b); }, () => {}))));
function sample(kind) {
  if (latches[picks[kind]]) return latches[picks[kind]];
  if (!made.has(kind)) made.set(kind, Array.from({ length: 5 }, () => buffer(...MAKE[kind])));
  const all = made.get(kind); return all[Math.floor(Math.random() * all.length)];
}
// in decibels
const LOUD = { knock: -20, joint: -31, mat: -21, rug: -23, stone: -24, clack: -29, lever: -22, gate: -24, plate: -30, stopper: -27, bumper: -18, pad: -21, switch: -23, lamp: -33, lift: -32, drain: -23, blocked: -26 };
function play(kind, at = 0, vol = 1) {
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = sample(kind); s.playbackRate.value = 0.94 + Math.random() * 0.12;
  g.gain.value = 10 ** ((LOUD[kind] + 20) / 20) * vol * (0.88 + Math.random() * 0.24);
  s.connect(g); g.connect(out); s.start(ac.currentTime + at);
}
export function sound(kind, vol) { if (ready()) play(kind, 0, vol); }
// for the soundboard: sound on, whatever the machine is set to, as soon as the browser lets it start
export async function wake() { muted = false; if (!ac) plug(new AudioContext()); if (ac.state !== "running") await ac.resume(); await fetchLatches(); }
export const KINDS = Object.keys(LOUD);

// ---------- rolling ----------
// A steady bed of a marble rolling, with no bumps in it, that loops without a seam: made with a sound
// model, then cut into short pieces and laid over each other in a random order. There's one for each
// thing marbles roll on. Every marble has a copy of its own, started at a different place and a touch
// faster or slower, so several sound like several.
export const ROLLS = { wood: 0.36, metal: 0.2, mat: 0.34, rug: 0.4, stone: 0.26 };   // and how loud
const COPIES = 6, SPARE = 0.1, OWN = [1, 1.05, 0.95, 1.09, 0.92, 1.025], rolls = {};
let loops = {}, floor = "mat";
export const setFloor = (f) => { floor = f; };
function rollSound(k) {
  if (rolls[k]) return rolls[k] === "coming" ? null : rolls[k];
  rolls[k] = "coming";
  load(k + ".mp3").then((b) => {
    const x = b.getChannelData(0), from = Math.floor(SPARE * 0.8 * RATE), over = Math.floor(0.05 * RATE), n = b.length - 2 * from - over;
    const c = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 }), d = c.getChannelData(0);
    // the end runs into the start, and it's always equally loud
    for (let i = 0; i < n; i++) { const u = i / over; d[i] = u < 1 ? x[from + i] * Math.sqrt(u) + x[from + n + i] * Math.sqrt(1 - u) : x[from + i]; }
    let q = 0; for (const v of d) q += v * v; const lift = 0.05 / Math.sqrt(q / n); for (let i = 0; i < n; i++) d[i] *= lift;
    rolls[k] = c;
  }).catch(() => { delete rolls[k]; });
  return null;
}
function start(k) {
  const b = rollSound(k); if (!b) return null;
  const first = Math.random();
  return (loops[k] = OWN.map((own, i) => {
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(out);
    s.start(0, ((first + i / COPIES + Math.random() * 0.1) % 1) * b.duration);
    return { s, g, own };
  }));
}
// `many` is how many marbles are rolling on each thing, like { wood: 3, floor: 1 }, `pace` how fast (1 is
// the usual speed), and `near` how close they are, up to 1
export function rolling(many, pace = 1, near = 1, at = 0) {
  if (!ac) return;
  const n = { ...many }, v = Math.min(3, pace), t = ac.currentTime + at;
  if (n.floor) n[floor] = (n[floor] ?? 0) + n.floor;
  for (const k in ROLLS) {
    const on = n[k] && !muted ? n[k] : 0, copies = loops[k] ?? (on && ready() ? start(k) : null); if (!copies) continue;
    const loud = ROLLS[k] * near * (0.6 + 0.4 * Math.min(2, v));
    copies.forEach(({ s, g, own }, i) => {
      g.gain.setTargetAtTime(loud * Math.max(0, Math.min(1, on - i)), t, 0.05);
      s.playbackRate.setTargetAtTime(own * (0.86 + 0.14 * v), t, 0.08);
    });
  }
}
// how many are rolling in this beat, and on what. The slow ones on the floor count for less than one.
export function rollers(sim) {
  const n = { wood: 0, metal: 0, floor: 0 };
  for (const m of sim.marbles) if (m.seg.kind === "roll" && m.seg.to[1] <= m.seg.from[1]) n[sim.design.at(...m.seg.to)?.kind === "plate" ? "metal" : "wood"]++;
  for (const b of sim.lawn.balls) if (!b.y && !b.fade) n.floor += 0.8 * Math.min(1, Math.hypot(b.vx, b.vz));
  return n;
}

// ---------- notes ----------
// A note is a wooden bar with a soft mallet: the bar's own tone, and the two above it that a real bar is
// cut to have, which die away much sooner. Low ones need more of those, or a small speaker plays nothing.
export const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export const noteName = (p) => NAMES[((p % 12) + 12) % 12] + (4 + Math.floor(p / 12));   // 0 is the C in the middle of a piano
function tone(f, dur, vol, at) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}
export function ring(p, at = 0, vol = 1) {
  if (!ready()) return;
  const f = 261.626 * 2 ** (p / 12), long = Math.min(2.2, Math.max(0.35, 1.3 * 2 ** (-p / 30))), low = Math.max(0, -p / 12), high = Math.max(0, (p - 12) / 12);
  tone(f, long, 0.28 * vol / (1 + high * 0.35), at); tone(f * 3.98, long * (0.28 + 0.12 * low), 0.06 * vol * (1 + 1.1 * low), at); if (low) tone(f * 2, long * 0.5, 0.09 * low * vol, at);
  if (f * 9.9 < 14000) tone(f * 9.9, 0.05, 0.03 * vol, at);
}

// ---------- a beat ----------
let thud = -1;
// when in the beat a falling marble lands, and how hard
function landing(sim, m) {
  const s = m.seg, end = marbleAt(sim, m, 1)[1];
  for (let t = 0; t <= 1; t += 1 / 16) if (marbleAt(sim, m, t)[1] <= end + 0.02) return { at: t, hard: Math.min(1, 0.35 + 0.16 * ((s.speed ?? 3) + 2 * t)) };
  return { at: 1, hard: 0.6 };
}
// what the beat that was just stepped sounds like: each kind of thing once, however many marbles did it.
// `seconds` is how long the beat takes, and `from` when it starts.
export function beatSounds(sim, seconds, from = 0) {
  if (!ready()) return;
  const d = sim.design, hits = new Map(), hit = (kind, at, vol = 1) => { const h = hits.get(kind); if (!h || vol > h.vol) hits.set(kind, { at, vol }); };
  const notes = new Map();
  for (const r of sim.rings) if (!r.age) { const p = d.parts.get(r.id); if (p && !notes.has(p.pitch)) notes.set(p.pitch, r.at); }
  for (const [p, at] of [...notes].slice(0, 12)) ring(p, from + at * seconds, 1 / Math.sqrt(Math.min(12, notes.size)));   // several at once are a chord
  let rolled = 0;
  for (const m of sim.marbles) {
    const s = m.seg, on = d.at(...s.to)?.kind;
    if ((s.kind === "fall" || s.kind === "land") && (SOLID.has(on) || (!on && s.to[1] > 0 && s.top)) && on !== "note") { const h = landing(sim, m); hit("knock", h.at, h.hard); }
    if (s.kind === "roll" && on !== "note") { if (s.to[1] > s.from[1]) hit("lift", 0.1); else rolled++; }
  }
  if (rolled) hit("joint", 0.5, Math.min(1.8, Math.sqrt(rolled)));
  // coming down onto the mat
  for (const b of sim.lawn.balls) for (let i = 1; i * 3 + 1 < b.path.length; i++) if (b.path[i * 3 + 1] <= 0 && b.path[i * 3 - 2] > 0) {
    const n = b.path.length / 3 - 1, v = (i > 1 ? b.path[i * 3 - 5] - b.path[i * 3 - 2] : b.path[i * 3 - 2]) * n;
    if (v > 0.3) hit(floor, i / n, Math.min(1, 0.2 + v / 7));
  }
  if (sim.lawn.clacks || sim.hits) hit("clack", 0.4);
  for (const p of sim.passed) if (p && p.kind in MAKE && p.kind !== "lift") hit(p.kind, p.kind === "bumper" ? Math.max(0, sim.shoves.find((s) => !s.age)?.at ?? 0) : p.kind === "lever" ? 0.25 : 0);
  for (const id of sim.acted) { const k = d.parts.get(id)?.kind; if (k === "lamp") hit("lamp", 0.1); else if (k === "lever" || k === "gate") hit(k, 0.6); }
  // a blocked source can go on for as long as the machine runs, so it's quiet and never a rattle
  if (sim.tried.size && Math.abs(ac.currentTime + from - thud) > 0.3) { thud = ac.currentTime + from; hit("blocked", 0); }
  for (const [kind, { at, vol }] of hits) play(kind, from + at * seconds, vol);
}
// for clips: whatever `fn` plays, as samples
export async function record(sec, fn) {
  const was = [ac, out, loops], ctx = new OfflineAudioContext(1, sec * RATE, RATE);
  plug(ctx); fn();
  const b = await ctx.startRendering();
  [ac, out, loops] = was;
  return b.getChannelData(0);
}
