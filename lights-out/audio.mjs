// Every sound is made here in code, and placed where it happened so headphones help.
let ctx, out, noiseBuf, hum;
export const muted = () => out && out.gain.value === 0;
export function startAudio() {
  if (ctx) return ctx.resume();
  try { ctx = new AudioContext(); } catch { return; }
  const c = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = .8; out.connect(c).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export const setMuted = m => { if (out) out.gain.value = m ? 0 : .8; };
export function listen(p) {
  if (!ctx) return; const l = ctx.listener, f = [-Math.sin(p.yaw), 0, -Math.cos(p.yaw)], t = ctx.currentTime;
  if (l.positionX) { [l.positionX, l.positionY, l.positionZ].forEach((a, i) => a.setValueAtTime([p.x, p.y + p.eye, p.z][i], t)); [l.forwardX, l.forwardY, l.forwardZ].forEach((a, i) => a.setValueAtTime(f[i], t)); }
  else { l.setPosition(p.x, p.y + p.eye, p.z); l.setOrientation(...f, 0, 1, 0); }
}
// Far or quiet sounds are also muffled: only their low end gets to you.
const place = (at, loud = 1) => { if (!at) return out; const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2; p.rolloffFactor = .9; p.positionX ? (p.positionX.value = at.x, p.positionY.value = 1, p.positionZ.value = at.z) : p.setPosition(at.x, 1, at.z); const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = 350 * 40 ** loud; g.gain.value = .12 + .88 * loud; p.connect(f).connect(g).connect(out); return p; };
function burst(to, { f, q = 1, type = 'bandpass', gain, len, at = 0 }) { const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + len); }
// noise that rises and falls while its pitch glides, for breath
function swell(to, { f, to: f2, gain, up, down, at = 0 }) { const t = ctx.currentTime + at, end = t + up + down, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; b.type = 'bandpass'; b.Q.value = .8; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, end); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + up); g.gain.exponentialRampToValueAtTime(.0001, end); s.connect(b).connect(g).connect(to); s.start(t, Math.random() * .5); s.stop(end); }
function tone(to, { f, to: f2 = f, type = 'sine', gain, len, at = 0 }) { const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(to); o.start(t); o.stop(t + len); }
// Talking, as made-up syllables: a buzzing throat through two moving mouth shapes, with hisses and pops between. Each
// guard has their own pitch. The words on screen set how many syllables, and whether it ends up (a question) or down.
const MOUTHS = [[730, 1190], [570, 840], [440, 1020], [530, 1840], [390, 1990], [300, 870], [660, 1720], [490, 1350]];
function chatter(to, e, { f0 = [116, 132, 98][(e.by ?? 0) % 3], gain = 1, pace = .15 } = {}) {
  const words = (e.text ?? 'Well what was that').replace(/[^\w\s’]/g, '').split(/\s+/), asks = /\?$/.test(e.text ?? ''), t0 = ctx.currentTime + .02, beats = []; let t = 0;
  if (e.scared) { f0 *= 1.3; pace *= .82; }
  for (const w of words) { const n = Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) ?? []).length - (/[^l]e$/.test(w) ? 1 : 0)); for (let i = 0; i < n; i++) { const len = pace * (.8 + .5 * ((w.length * 7 + i * 5) % 6) / 6); beats.push({ t, len, w, i }); t += len; } t += pace * .22; }
  const o = ctx.createOscillator(), loud = ctx.createGain(), out2 = ctx.createGain(), mouths = [[3.5, 1], [6, .7], [9, .25]].map(([q, k]) => { const b = ctx.createBiquadFilter(), g = ctx.createGain(); b.type = 'bandpass'; b.Q.value = q; g.gain.value = k; loud.connect(b).connect(g).connect(out2); return b; }), chest = ctx.createBiquadFilter(), low = ctx.createGain();
  chest.type = 'lowpass'; chest.frequency.value = 260; low.gain.value = .5; loud.connect(chest).connect(low).connect(out2); out2.gain.value = 1.8 * gain; out2.connect(to); o.type = 'sawtooth'; o.connect(loud); loud.gain.setValueAtTime(.0001, t0); mouths[2].frequency.value = 2500;
  beats.forEach((b, i) => {
    const at = t0 + b.t, k = i / Math.max(1, beats.length - 1), code = b.w.charCodeAt(b.i % b.w.length) + b.i * 3, [m1, m2] = MOUTHS[code % MOUTHS.length], f = f0 * (1.14 - .26 * k + .09 * Math.sin(code) + (asks && i === beats.length - 1 ? .5 : 0));
    o.frequency.setTargetAtTime(f, at, .03); if (i === beats.length - 1) o.frequency.setTargetAtTime(f * (asks ? 1.2 : .8), at + b.len * .4, .06);
    mouths[0].frequency.setTargetAtTime(m1, at, .022); mouths[1].frequency.setTargetAtTime(m2, at, .028);
    loud.gain.setTargetAtTime(b.i ? .75 : 1, at, .012); loud.gain.setTargetAtTime(.04, at + b.len * .68, .018);
    if (!b.i && 'stfhkpc'.includes(b.w[0].toLowerCase())) burst(out2, { f: 'sfth'.includes(b.w[0].toLowerCase()) ? 4200 : 1900, gain: .16, len: 'sf'.includes(b.w[0].toLowerCase()) ? .08 : .03, at: .02 + b.t - .02 });
  });
  loud.gain.setTargetAtTime(.0001, t0 + t, .02); o.start(t0); o.stop(t0 + t + .2);
}
const make = {
  creep: to => burst(to, { f: 500, gain: .07, len: .07 }),
  step: (to, e) => { const k = e.by == null ? .5 : 1.3; tone(to, { f: 110, to: 55, gain: .35 * k, len: .09 }); burst(to, { f: e.by == null ? 900 : 1300, gain: .28 * k, len: .06 }); },
  // in, then out, a little different every time
  breath: to => { const v = .88 + Math.random() * .24; swell(to, { f: 500 * v, to: 900 * v, gain: .3, up: .35 * v, down: .15 }); swell(to, { f: 700 * v, to: 350 * v, gain: .22, up: .1, down: .8 * v, at: .5 * v + .15 }); },
  tap: to => { for (const [at, k] of [[0, 1], [.07, .45]]) { tone(to, { f: 1500, to: 1100, type: 'triangle', gain: .4 * k, len: .09, at }); burst(to, { f: 2600, q: 2, gain: .5 * k, len: .05, at }); } },
  case: to => { for (const [f, l] of [[520, .7], [787, .5], [1310, .35]]) tone(to, { f, type: 'triangle', gain: .22, len: l }); burst(to, { f: 1800, gain: .6, len: .12 }); },
  shot: (to, e) => {
    // yours is a coil gun: a hard electric crack, a falling whine, and the thump of it
    if (e.by == null) { burst(to, { f: 6500, type: 'highpass', gain: 1.6, len: .05 }); burst(to, { f: 2600, q: .7, gain: 1.8, len: .22 }); tone(to, { f: 2400, to: 90, type: 'sawtooth', gain: .55, len: .32 }); tone(to, { f: 130, to: 34, gain: 1.3, len: .4 }); burst(to, { f: 420, type: 'lowpass', gain: 1.2, len: .9 }); return; }
    burst(to, { f: 5000, type: 'lowpass', gain: 2.2, len: .3 }); burst(to, { f: 500, type: 'lowpass', gain: 1.6, len: 1.2 }); tone(to, { f: 160, to: 38, gain: 1.2, len: .35 }); },
  impact: to => { burst(to, { f: 3200, gain: .5, len: .12, at: .04 }); },
  thud: to => { tone(to, { f: 85, to: 40, gain: .9, len: .25, at: .35 }); burst(to, { f: 300, gain: .5, len: .2, at: .35 }); },
  door: to => { burst(to, { f: 220, type: 'lowpass', gain: 2.4, len: .35 }); tone(to, { f: 95, to: 50, gain: 1, len: .3 }); burst(to, { f: 2400, q: 3, gain: .6, len: .1, at: .03 }); },
  flick: to => { tone(to, { f: 3800, gain: .16, len: .22 }); swell(to, { f: 700, to: 1500, gain: .2, up: .04, down: .12 }); },
  // metal on concrete: a hard hit that rings, and duller the second time
  coin: (to, e) => { const k = e.again ? .5 : 1; tone(to, { f: 3300, type: 'triangle', gain: .5 * k, len: .16 }); tone(to, { f: 5150, gain: .3 * k, len: e.again ? .12 : .3 }); burst(to, { f: 2400, gain: .8 * k, len: .03 }); if (e.again) for (const [at, v] of [[.07, .5], [.12, .3], [.155, .2]]) tone(to, { f: 3500 + at * 2000, type: 'triangle', gain: .3 * v, len: .06, at }); },
  cock: to => { burst(to, { f: 2600, q: 3, gain: 1.2, len: .035 }); burst(to, { f: 1900, q: 3, gain: 1.4, len: .05, at: .09 }); tone(to, { f: 1250, gain: .12, len: .06, at: .09 }); },
  // the butt of the gun lands: a dull knock, then someone going down softly
  stab: (to, e) => { tone(to, { f: 210, to: 90, type: 'triangle', gain: .7, len: .1 }); burst(to, { f: 700, gain: .7, len: .05 }); 
    // the body lands, or they're left seeing stars
    if (e.stun) for (const [f, at] of [[1480, .08], [1170, .3], [1390, .52], [1100, .74]]) tone(to, { f, to: f * .97, gain: .09, len: .3, at });
    else { tone(to, { f: 90, to: 45, gain: .4, len: .2, at: .47 }); burst(to, { f: 400, gain: .3, len: .16, at: .47 }); } },
};
// how each kind of line is said
const VOICES = { talk: {}, huh: { f0: 135, gain: 1.2 }, where: { gain: 1.3 }, calm: { gain: 1.1, pace: .17 }, found: { f0: 185, gain: 2.2, pace: .14 }, shout: { f0: 215, gain: 2.8, pace: .19 } };
const lines = {};   // what each guard is saying, to cut it short
export function play(e) {
  if (!ctx) return;
  if (e.type === 'sound' && VOICES[e.kind]) { const v = ctx.createGain(); v.connect(place(e, Math.min(1, .25 + e.loud))); lines[e.by] = v; chatter(v, e, VOICES[e.kind]); return; }
  if (e.type === 'cutoff') { lines[e.id]?.gain.setTargetAtTime(0, ctx.currentTime, .015); return; }
  if (e.type === 'sound') make[e.kind]?.(place(e.by == null && !['impact', 'thud', 'coin'].includes(e.kind) ? null : e, e.loud), e);
  if (e.type === 'hurt') { tone(out, { f: 120, to: 48, gain: 1, len: .3 }); burst(out, { f: 700, type: 'lowpass', gain: 1.2, len: .16 }); }
  if (e.type === 'ready') { tone(out, { f: 1250, gain: .1, len: .07 }); tone(out, { f: 1870, gain: .12, len: .16, at: .06 }); }
  if (e.type === 'swing') swell(out, { f: 500, to: 1100, gain: .3, up: .24, down: .12 });
  if (e.type === 'heart') for (const [at, k] of [[0, 1], [.2, .7]]) tone(out, { f: 62, to: 42, gain: .55 * k, len: .13, at });
  if (e.type === 'healing') { tone(out, { f: 330, to: 440, gain: .08, len: .35 }); }
  if (e.type === 'healed') swell(out, { f: 900, to: 400, gain: .16, up: .15, down: .8 });
  if (e.type === 'empty' || e.type === 'noCoins') burst(out, { f: 3000, gain: .3, len: .03 });
  if (e.type === 'lightsOut') { burst(out, { f: 700, gain: 1.1, len: .07 }); tone(out, { f: 190, to: 80, type: 'triangle', gain: .6, len: .12 }); tone(out, { f: 95, to: 40, gain: .9, len: .4 }); burst(out, { f: 1400, gain: .7, len: .08 }); tone(out, { f: 420, to: 45, type: 'sawtooth', gain: .06, len: 1.3 }); humOn(false); }
  if (e.type === 'over') { if (e.won) [392, 494, 587, 784].forEach((f, i) => tone(out, { f, type: 'triangle', gain: .22, len: .5, at: .1 + i * .1 })); else [220, 165, 110].forEach((f, i) => tone(out, { f, type: 'triangle', gain: .3, len: .5, at: .1 + i * .13 })); }
}
export function humOn(on) {
  if (!ctx) return;
  if (hum) { hum.gain.setTargetAtTime(0, ctx.currentTime, .05); const h = hum; setTimeout(() => h.disconnect(), 500); hum = null; }
  if (on) { hum = ctx.createGain(); hum.gain.value = .02; hum.connect(out); for (const f of [120, 240.6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 500; o.connect(b).connect(hum); o.start(); } }
}
// The gun's hum while it charges, rising until it's ready. k goes from 0 to 1, and null is silence.
let coil;
export function charge(k) {
  if (!ctx) return; const t = ctx.currentTime;
  if (k == null) { if (coil) { coil.g.gain.setTargetAtTime(0, t, .04); const c = coil; setTimeout(() => { c.os.forEach(o => o.stop()); c.g.disconnect(); }, 300); coil = null; } return; }
  if (!coil) { const g = ctx.createGain(), b = ctx.createBiquadFilter(); g.gain.value = 0; b.type = 'lowpass'; g.connect(out); b.connect(g); coil = { g, b, os: ['sawtooth', 'triangle'].map(type => { const o = ctx.createOscillator(); o.type = type; o.connect(b); o.start(); return o; }) }; }
  coil.os[0].frequency.setTargetAtTime(70 + 130 * k, t, .05); coil.os[1].frequency.setTargetAtTime(141 + 262 * k, t, .05); coil.b.frequency.setTargetAtTime(260 + 900 * k * k, t, .05); coil.g.gain.setTargetAtTime(.05 + .05 * k, t, .1);
}
