// The game's sounds: short mp3s, all played through the same small echoing room.
const at = (name) => new URL(`sounds/${name}.mp3`, import.meta.url);
// each sound: its takes (one is picked at random, never the same twice in a row) and how loud it is
const SOUNDS = {
  eat: { takes: ["eat-1", "eat-2", "eat-3"], gain: 1, delay: 0.12 }, // the egg is at the mouth by then: the shell cracks, then a gulp
  wall: { takes: ["wall"], gain: 1.4 },
  tail: { takes: ["bite"], gain: 1.25 },
  best: { takes: ["best"], gain: 0.5 },
  pause: { takes: ["pause"], gain: 0.4 },
  wag: { takes: ["tongue-wave"], gain: 0.12 },
  poke: { takes: ["tongue-poke"], gain: 0.12 },
  slither: { takes: ["slither"], gain: 1.1, loop: [0.1, 1.55] }, // the ends overlap, to hide the silence mp3 adds
};
const LOUD = 0.6;                    // everything, so the loudest crash doesn't clip
const ECHO = 0.16;                   // how much of the room you hear
let ctx = null, master = null, room = null, muted = false, slide = null, close = 0;
const files = new Map(), clips = new Map(), lastTake = {};
for (const { takes } of Object.values(SOUNDS)) for (const t of takes) files.set(t, fetch(at(t)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : LOUD;
    master.connect(ctx.destination);
    // hard walls close by: a short echo that dies away fast
    const long = Math.round(ctx.sampleRate * 0.7), echo = ctx.createBuffer(2, long, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); for (let i = 0; i < long; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-6 * i) / long) * Math.min(1, i / 400); }
    const hall = ctx.createConvolver(), wet = ctx.createGain(), soft = ctx.createBiquadFilter();
    hall.buffer = echo; wet.gain.value = ECHO; soft.type = "lowpass"; soft.frequency.value = 3500;
    room = ctx.createGain();
    room.connect(master);
    room.connect(soft).connect(hall).connect(wet).connect(master);
    for (const [name, file] of files) file.then((data) => data && ctx.decodeAudioData(data)).then((clip) => clip && clips.set(name, clip)).catch(() => {});
  }
  return ctx;
}

/** Browsers only allow sound after a click or a key. */
export function unlockAudio() { return (ensure()?.resume() ?? Promise.resolve()).catch(() => {}); } // rejects if the page is leaving
export function setMuted(m) { muted = m; if (ctx) master.gain.setTargetAtTime(m ? 0 : LOUD, ctx.currentTime, 0.02); }
export const isMuted = () => muted;

function begin(name) {
  if (!ctx || ctx.state !== "running") return null;
  const { takes, gain, delay = 0, loop } = SOUNDS[name];
  const ready = takes.filter((t) => clips.has(t)), fresh = ready.filter((t) => t !== lastTake[name]);
  const take = (fresh.length ? fresh : ready)[Math.floor(Math.random() * (fresh.length || ready.length))];
  if (!take) return null;
  lastTake[name] = take;
  const from = ctx.createBufferSource(), level = ctx.createGain();
  from.buffer = clips.get(take); if (loop) { from.loop = true; [from.loopStart, from.loopEnd] = loop; }
  level.gain.value = loop ? 0 : gain;
  const pan = loop && ctx.createStereoPanner?.();
  if (pan) from.connect(level).connect(pan).connect(room); else from.connect(level).connect(room);
  from.start(ctx.currentTime + delay, loop ? loop[0] + Math.random() * (loop[1] - loop[0]) : 0);
  return { from, level, pan };
}
export function play(name) {
  const s = begin(name);
  if (s) s.from.playbackRate.value = 0.96 + Math.random() * 0.08; // so repeats aren't identical
}

/** Scales sliding past, every frame: near is how close the tail is, 0 (out of earshot) to 1 (touching),
 *  and side is which ear it's by, -1 to 1. It swells as you come up to the tail and fades as you leave. */
export function slither(near, side, dt) {
  if (!slide && near > 0) slide = begin("slither");
  if (!slide) return;
  close += (near - close) * (1 - Math.exp(-dt * (near > close ? 40 : 7)));
  const now = ctx.currentTime;
  slide.level.gain.setTargetAtTime(SOUNDS.slither.gain * close ** 1.3, now, 0.02);
  slide.from.playbackRate.setTargetAtTime(0.9 + 0.25 * close, now, 0.05);
  if (near > 0) slide.pan?.pan.setTargetAtTime(0.7 * side, now, 0.05);
}
