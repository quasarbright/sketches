// Every sound is a small model of the thing that makes it: a knock is a click of contact, and then the
// object ringing at its own few pitches, each dying away at its own rate. Wood dies away in a few
// hundredths of a second, glass is high and thin, and a spring wobbles. They're worked out once each,
// in a few versions, and every knock is played a little differently.
// The page only makes sound after a click or key press, which browsers require anyway.
import { marbleAt, struck } from "./motion.js";
import { SOLID } from "./engine.js";

let ac = null, out = null, muted = localStorage.getItem("marble-computer:muted") === "1";
export const isMuted = () => muted;
export function setMuted(m) { muted = m; localStorage.setItem("marble-computer:muted", m ? "1" : "0"); if (m) rolling(0); }
function plug(ctx) {
  ac = ctx; out = ac.createGain(); out.gain.value = 0.9;
  // anything too loud is rounded off instead of cracking
  const top = ac.createWaveShaper(), n = 2049;
  top.curve = Float32Array.from({ length: n }, (_, i) => { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x) * 3; return Math.sign(x) * (a < 0.5 ? a : 0.5 + 0.45 * Math.tanh((a - 0.5) / 0.45)); });
  const g = ac.createGain(); g.gain.value = 1 / 3; out.connect(g); g.connect(top); top.connect(ac.destination);
  loop = null;
}
for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, () => {
  if (!ac) plug(new AudioContext());
  if (ac.state === "suspended") ac.resume().catch(() => {});
}, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) rolling(0); });
const ready = () => !muted && ac && (ac.state === "running" || ac instanceof OfflineAudioContext);

// ---------- making them ----------
const RATE = 44100;
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, about = (v, k) => v * (1 + (rnd() - 0.5) * 2 * k);
function buffer(sec, at) {
  const n = Math.ceil(sec * RATE), b = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 }), d = b.getChannelData(0);
  at(d, n);
  for (let i = 0, f = Math.min(n, 400); i < f; i++) d[n - 1 - i] *= i / f;
  // all of them equally loud, in their loudest twentieth of a second, so that LOUD below says how loud each is
  let most = 0; const w = RATE / 20;
  for (let i = 0; i < n; i += w / 2) { let q = 0; for (let j = Math.floor(i); j < Math.min(n, i + w); j++) q += d[j] * d[j]; most = Math.max(most, q / w); }
  const k = 0.1 / Math.sqrt(most); for (let i = 0; i < n; i++) d[i] *= k;
  return b;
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
const WOOD = [[410, 0.5, 0.022], [930, 0.42, 0.016], [1720, 0.24, 0.01], [2900, 0.1, 0.006]], GLASS = [[4350, 0.4, 0.016], [6900, 0.25, 0.01], [9800, 0.12, 0.006]];
const pitch = (modes, k, vol = 1, die = 1) => modes.map(([f, a, t]) => [f * k, a * vol, t * die]);
const MAKE = {
  knock: [0.2, (d) => strike(d, 0, [...WOOD, ...pitch(GLASS, 1, 0.3)], 0.4, 0.0005)],                   // a marble dropping onto wood
  joint: [0.07, (d) => strike(d, 0, [...pitch(WOOD, 1.7, 0.6, 0.6), ...pitch(GLASS, 0.9, 0.12)], 0.2, 0.0004)],   // rolling over the gap between two pieces
  floor: [0.25, (d) => strike(d, 0, [[150, 0.7, 0.035], [310, 0.35, 0.022], [720, 0.12, 0.01]], 0.5, 0.0014)],    // dropping onto the mat
  clack: [0.12, (d) => strike(d, 0, GLASS, 0.18, 0.0002)],                                              // glass on glass
  lever: [0.25, (d) => strike(d, 0, [[270, 0.6, 0.03], [640, 0.5, 0.022], [1180, 0.25, 0.013]], 0.6, 0.0009)],    // a wooden flap slapping over
  gate: [0.2, (d) => strike(d, 0, [[560, 0.55, 0.04], [1390, 0.3, 0.02]], 0.25, 0.0008)],               // the V rocking onto its other arm
  plate: [0.25, (d) => strike(d, 0, [[1850, 0.3, 0.04], [3120, 0.22, 0.03], [4700, 0.12, 0.018]], 0.25, 0.0004)], // a small metal plate
  stopper: [0.15, (d) => strike(d, 0, [[1050, 0.4, 0.012], [2350, 0.3, 0.009]], 0.35, 0.0005)],         // a peg dropping
  bumper: [0.4, (d) => { strike(d, 0, [[118, 0.95, 0.045], [265, 0.5, 0.03], [610, 0.18, 0.014]], 0.55, 0.001, 0.35); spring(d, 0.012, 330, 0.07, 0.07); }],
  pad: [0.6, (d) => { strike(d, 0, [[210, 0.3, 0.03]], 0.3, 0.001); spring(d, 0, 176, 0.4, 0.13); }],
  switch: [0.12, (d) => { strike(d, 0, [[1500, 0.25, 0.006], [3300, 0.2, 0.004]], 0.35, 0.0003); strike(d, 0.016, [[950, 0.4, 0.01], [2600, 0.22, 0.006]], 0.5, 0.0004); }],
  lamp: [0.25, (d) => strike(d, 0, [[3350, 0.2, 0.05], [5480, 0.1, 0.03]], 0.06, 0.0002)],               // a tink on the bulb
  lift: [0.12, (d) => strike(d, 0, [[1240, 0.25, 0.012], [2170, 0.2, 0.01], [3900, 0.1, 0.006]], 0.3, 0.0005)],   // a tooth of the chain
  drain: [0.6, (d) => { for (let i = 0, t = 0; i < 5; i++, t += 0.075 * 0.78 ** i) strike(d, t, pitch([[340, 0.6, 0.03], [720, 0.35, 0.02], [1500, 0.12, 0.01]], 1 - i * 0.05, 0.75 ** i), 0.2 * 0.7 ** i, 0.0008); }],   // rattling down a pipe
  blocked: [0.3, (d) => { strike(d, 0, [[185, 0.6, 0.03], [420, 0.3, 0.018]], 0.4, 0.0018); strike(d, 0.09, [[175, 0.4, 0.03], [400, 0.2, 0.018]], 0.3, 0.0018); }],
};
// a coil: overtones that aren't quite in line, all wobbling as it settles
function spring(d, at, f, vol, die) {
  const s = Math.floor(at * RATE), ph = [0, 0, 0, 0, 0];
  for (let i = 0; i < d.length - s; i++) { const u = i / RATE, w = 1 + 0.09 * Math.sin(2 * Math.PI * 23 * u) * Math.exp(-u / die) + 0.25 * Math.exp(-u / 0.03); let v = 0; ph.forEach((_, k) => { ph[k] += (2 * Math.PI * f * (k + 1) * (1 + 0.013 * k * k) * w) / RATE; v += Math.sin(ph[k]) / (k + 1.4); }); d[s + i] += vol * v * 0.45 * Math.exp(-u / die) * Math.min(1, u / 0.002); }
}
const made = new Map();
function sample(kind) {
  if (!made.has(kind)) made.set(kind, Array.from({ length: 5 }, () => buffer(...MAKE[kind])));
  const all = made.get(kind); return all[Math.floor(Math.random() * all.length)];
}
// in decibels
const LOUD = { knock: -20, joint: -31, floor: -21, clack: -29, lever: -22, gate: -24, plate: -30, stopper: -27, bumper: -18, pad: -21, switch: -23, lamp: -33, lift: -32, drain: -23, blocked: -26 };
function play(kind, at = 0, vol = 1) {
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = sample(kind); s.playbackRate.value = 0.94 + Math.random() * 0.12;
  g.gain.value = 10 ** ((LOUD[kind] + 20) / 20) * vol * (0.88 + Math.random() * 0.24);
  s.connect(g); g.connect(out); s.start(ac.currentTime + at);
}
export function sound(kind, vol) { if (ready()) play(kind, 0, vol); }
// for the soundboard: sound on, whatever the machine is set to, as soon as the browser lets it start
export async function wake() { muted = false; if (!ac) plug(new AudioContext()); if (ac.state !== "running") await ac.resume(); }
export const KINDS = Object.keys(LOUD);

// ---------- rolling ----------
// A rolling marble is a stream of tiny, uneven knocks. Each one rings what it rolls on, always at the
// same few pitches, so going faster packs the knocks closer together and hits harder, and the wood
// doesn't change its note. It plays all the time, and `rolling` sets how much of it there is.
// Three to pick from until Mike has chosen: 1 is made here, 2 and 3 came from a sound model.
export const ROLLS = 3;
let loop = null, roll = Math.min(ROLLS, +localStorage.getItem("marble-computer:roll") || 1);
export const rollNow = () => roll;
export function setRoll(n) { roll = n; localStorage.setItem("marble-computer:roll", n); if (loop) { const l = loop; loop = null; l.g.gain.setTargetAtTime(0, ac.currentTime, 0.02); l.s.stop(ac.currentTime + 0.15); } }
const RINGS = [[430, 6, 0.8], [790, 8, 0.8], [1240, 9, 0.72], [1880, 9, 0.6], [2680, 9, 0.62], [3550, 8, 0.6], [4700, 6, 0.3]];   // what a strip of hard wood rings at: pitch, how long, how loud
// the end runs into the start
const seam = (d, n, w) => { for (let i = 0; i < w; i++) { const u = i / w; d[i] = d[i] * Math.sqrt(u) + d[n - w + i] * Math.sqrt(1 - u); } };
const even = (b) => { const d = b.getChannelData(0); let q = 0; for (const v of d) q += v * v; const k = 0.05 / Math.sqrt(q / d.length); for (let i = 0; i < d.length; i++) d[i] *= k; return b; };
function knocks() {
  const n = 7 * RATE, b = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 }), d = b.getChannelData(0);
  let sway = 1, aim = 1;
  for (let t = 0; t < n - 40;) {
    if (rnd() < 0.02) aim = 0.55 + 0.9 * rnd();   // smoother and rougher bits of the wood
    sway += (aim - sway) * 0.03;
    const v = sway * (0.12 + 0.3 * rnd() + (rnd() < 0.09 ? 0.9 * rnd() : 0)) * (rnd() < 0.5 ? -1 : 1), w = 5 + Math.floor(rnd() * 6);
    for (let i = 0; i < w; i++) d[t + i] += v * Math.sin((Math.PI * (i + 0.5)) / w) ** 2;
    t += Math.ceil(-Math.log(1 - rnd() * 0.999) * (RATE / 210));
  }
  return even(b);
}
const rolls = {};
function rollSound(k) {
  if (rolls[k]) return rolls[k] === "coming" ? null : rolls[k];
  if (k === 1) return (rolls[1] = knocks());
  rolls[k] = "coming";
  fetch(new URL(`./sounds/roll-${k}.mp3`, import.meta.url)).then((r) => r.arrayBuffer()).then((a) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(a)).then((b) => {
    const n = Math.floor(3.3 * RATE), c = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 }), d = c.getChannelData(0);
    d.set(b.getChannelData(0).subarray(4000, 4000 + n)); seam(d, n, 9000); rolls[k] = even(c);
  }).catch(() => { delete rolls[k]; });
  return null;
}
export function rolling(amount, pace = 1, at = 0) {
  if (!ac || (!loop && (!amount || !ready()))) return;
  if (!loop) {
    const b = rollSound(roll); if (!b) return;
    const s = ac.createBufferSource(), g = ac.createGain(), soft = ac.createBiquadFilter();
    s.buffer = b; s.loop = true; if (roll > 1) s.loopEnd = b.duration - 9000 / RATE;
    soft.type = "lowpass"; soft.Q.value = 0.3; g.gain.value = 0;
    if (roll === 1) for (const [f, q, vol] of RINGS) { const r = ac.createBiquadFilter(), v = ac.createGain(); r.type = "bandpass"; r.frequency.value = f; r.Q.value = q; v.gain.value = vol * 3; s.connect(r); r.connect(v); v.connect(soft); }
    else s.connect(soft);
    soft.connect(g); g.connect(out); s.start();
    loop = { s, soft, g };
  }
  const t = ac.currentTime + at, v = Math.min(3, pace);
  loop.g.gain.setTargetAtTime(muted ? 0 : LEVEL[roll] * Math.min(1.6, amount) * (0.55 + 0.45 * Math.min(2, v)), t, 0.035);
  loop.s.playbackRate.setTargetAtTime(roll === 1 ? 0.3 + 0.7 * v : 0.8 + 0.2 * v, t, 0.06);
  loop.soft.frequency.setTargetAtTime(2200 + 3300 * v, t, 0.06);
}
const LEVEL = [0, 0.5, 0.5, 0.5];
// how much is rolling in this beat
export const rollers = (sim) => Math.sqrt(sim.marbles.filter((m) => m.seg.kind === "roll" && m.seg.to[1] <= m.seg.from[1]).length * 0.32 + sim.lawn.balls.reduce((n, b) => n + (b.y || b.fade ? 0 : 0.25 * Math.min(1, Math.hypot(b.vx, b.vz))), 0));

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
    if (v > 0.3) hit("floor", i / n, Math.min(1, 0.2 + v / 7));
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
  const was = [ac, out, loop], ctx = new OfflineAudioContext(1, sec * RATE, RATE);
  plug(ctx); fn();
  const b = await ctx.startRendering();
  [ac, out, loop] = was;
  return b.getChannelData(0);
}
