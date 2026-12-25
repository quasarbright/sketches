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
const make = {
  creep: to => burst(to, { f: 500, gain: .07, len: .07 }),
  step: (to, e) => { const k = e.by == null ? .5 : 1.3; tone(to, { f: 110, to: 55, gain: .35 * k, len: .09 }); burst(to, { f: e.by == null ? 900 : 1300, gain: .28 * k, len: .06 }); },
  // in, then out, a little different every time
  breath: to => { const v = .88 + Math.random() * .24; swell(to, { f: 500 * v, to: 900 * v, gain: .3, up: .35 * v, down: .15 }); swell(to, { f: 700 * v, to: 350 * v, gain: .22, up: .1, down: .8 * v, at: .5 * v + .15 }); },
  tap: to => { for (const [at, k] of [[0, 1], [.07, .45]]) { tone(to, { f: 1500, to: 1100, type: 'triangle', gain: .4 * k, len: .09, at }); burst(to, { f: 2600, q: 2, gain: .5 * k, len: .05, at }); } },
  case: to => { for (const [f, l] of [[520, .7], [787, .5], [1310, .35]]) tone(to, { f, type: 'triangle', gain: .22, len: l }); burst(to, { f: 1800, gain: .6, len: .12 }); },
  shot: to => { burst(to, { f: 5000, type: 'lowpass', gain: 2.2, len: .3 }); burst(to, { f: 500, type: 'lowpass', gain: 1.6, len: 1.2 }); tone(to, { f: 160, to: 38, gain: 1.2, len: .35 }); },
  impact: to => { burst(to, { f: 3200, gain: .5, len: .12, at: .04 }); },
  thud: to => { tone(to, { f: 85, to: 40, gain: .9, len: .25, at: .35 }); burst(to, { f: 300, gain: .5, len: .2, at: .35 }); },
  door: to => { burst(to, { f: 220, type: 'lowpass', gain: 2.4, len: .35 }); tone(to, { f: 95, to: 50, gain: 1, len: .3 }); burst(to, { f: 2400, q: 3, gain: .6, len: .1, at: .03 }); },
  huh: to => { tone(to, { f: 150, to: 235, type: 'sawtooth', gain: .16, len: .28 }); tone(to, { f: 600, to: 760, gain: .08, len: .24 }); },
  where: to => { tone(to, { f: 190, to: 170, type: 'sawtooth', gain: .15, len: .16 }); tone(to, { f: 170, to: 250, type: 'sawtooth', gain: .15, len: .3, at: .2 }); tone(to, { f: 700, to: 820, gain: .06, len: .28, at: .2 }); },
  calm: to => { for (const [f, at] of [[185, 0], [165, .17], [135, .34]]) { tone(to, { f, to: f * .88, type: 'sawtooth', gain: .13, len: .17, at }); tone(to, { f: f * 3.6, to: f * 3.2, gain: .05, len: .15, at }); } },
  // a low mumble with as many beats as the words have, never the words themselves
  talk: (to, e) => { const n = Math.min(8, Math.max(2, Math.round((e.text?.length ?? 12) / 3.2))), f0 = (e.by === 1 ? 128 : e.by === 2 ? 104 : 116) * (e.scared ? 1.35 : 1); for (let i = 0; i < n; i++) { const at = i * (e.scared ? .13 : .16), f = f0 * (1.12 - .22 * i / n + .1 * Math.sin(i * 2.3)); tone(to, { f, to: f * .92, type: 'sawtooth', gain: .15, len: .13, at }); tone(to, { f: f * [4, 5.5, 3.2, 6][i % 4], to: f * 3.6, gain: .06, len: .11, at }); } },
  found: to => { swell(to, { f: 700, to: 1500, gain: .3, up: .09, down: .05 }); for (const [f, t, at] of [[210, 330, .12], [300, 190, .34]]) { tone(to, { f, to: t, type: 'sawtooth', gain: .3, len: .2, at }); tone(to, { f: f * 3.4, to: t * 3, gain: .08, len: .18, at }); } },
  flick: to => { tone(to, { f: 3800, gain: .16, len: .22 }); swell(to, { f: 700, to: 1500, gain: .2, up: .04, down: .12 }); },
  // metal on concrete: a hard hit that rings, and duller the second time
  coin: (to, e) => { const k = e.again ? .5 : 1; tone(to, { f: 3300, type: 'triangle', gain: .5 * k, len: .16 }); tone(to, { f: 5150, gain: .3 * k, len: e.again ? .12 : .3 }); burst(to, { f: 2400, gain: .8 * k, len: .03 }); if (e.again) for (const [at, v] of [[.07, .5], [.12, .3], [.155, .2]]) tone(to, { f: 3500 + at * 2000, type: 'triangle', gain: .3 * v, len: .06, at }); },
  cock: to => { burst(to, { f: 2600, q: 3, gain: 1.2, len: .035 }); burst(to, { f: 1900, q: 3, gain: 1.4, len: .05, at: .09 }); tone(to, { f: 1250, gain: .12, len: .06, at: .09 }); },
  stab: to => { swell(to, { f: 900, to: 300, gain: .5, up: .04, down: .1 }); burst(to, { f: 260, type: 'lowpass', gain: .8, len: .12, at: .1 }); tone(to, { f: 90, to: 45, gain: .35, len: .2, at: .5 }); burst(to, { f: 400, gain: .25, len: .16, at: .5 }); },
  shout: to => { for (const at of [0, .2]) { tone(to, { f: 290, to: 200, type: 'sawtooth', gain: .42, len: .19, at }); tone(to, { f: 900, to: 700, type: 'square', gain: .08, len: .17, at }); } },
};
const lines = {};   // what each guard is saying, to cut it short
export function play(e) {
  if (!ctx) return;
  if (e.type === 'sound' && e.kind === 'talk') { const v = ctx.createGain(); v.connect(place(e, e.loud)); lines[e.by] = v; make.talk(v, e); return; }
  if (e.type === 'cutoff') { lines[e.id]?.gain.setTargetAtTime(0, ctx.currentTime, .015); return; }
  if (e.type === 'sound') make[e.kind]?.(place(e.by == null && !['impact', 'thud', 'coin'].includes(e.kind) ? null : e, e.loud), e);
  if (e.type === 'hurt') { tone(out, { f: 120, to: 48, gain: 1, len: .3 }); burst(out, { f: 700, type: 'lowpass', gain: 1.2, len: .16 }); }
  if (e.type === 'swing') swell(out, { f: 900, to: 400, gain: .22, up: .05, down: .12 });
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
