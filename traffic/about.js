// Live diagrams for the about modal. Every one runs the real driver model from sim.js.
import { COLORS, speedCss, cardRgb, CARD_RGB } from "./colors.js";
import { makeRoad, spreadCars, step, addCar, measureFlow, DEFAULTS, CAR_LEN } from "./sim.js";

const DT = 0.05;
const MILE = 1609.344, MPH = 0.44704, FT = 0.3048;   // shown in US units
const ROW_SECS = 0.5;      // one line of a space-time picture every half second
const PLAY = 4;            // space-time pictures run at 4× real time

let raf = 0, lastNow = 0;
const seed = () => (Math.random() * 1e9) | 0;
const driverSettings = () => {
  const s = window.traffic?.settings;
  return s ? { v0: s.mph * MPH, T: s.T, a: s.aMph * MPH, reaction: s.reaction, slowStart: s.slowStart, behavior: s.behavior } : {};
};

function fit(cv, aspect) {
  const dpr = Math.min(devicePixelRatio || 1, 3);
  const w = cv.clientWidth || 300;
  const h = Math.round(w * aspect);
  if (cv.style.height !== h + "px") cv.style.height = h + "px";
  const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
  if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
  const c = cv.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { c, w, h };
}
function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function run(road, secs) { for (let t = 0; t < secs - 1e-9; t += DT) step(road, DT); }

// ---------------------------------------------------------------- space-time pictures
// The road cut open and laid flat, drawn every half second, each line under the last. Newest at
// the bottom. Cars are colored by speed, with fast ones faded so the jams stand out.
class SpaceTime {
  constructor(road, { rows = 200, cols = 200 } = {}) {
    this.road = road; this.rows = rows; this.cols = cols;
    this.hist = [];              // per row: Float32Array [x, v, x, v, ...]
    this.marks = [];             // {row, x}: white rings
    this.row = 0;                // rows recorded so far
    this.acc = 0;
    this.off = document.createElement("canvas"); this.off.width = cols; this.off.height = rows;
    this.oc = this.off.getContext("2d");
    this.img = this.oc.createImageData(cols, rows);
  }
  sample() {
    const a = new Float32Array(this.road.cars.length * 2);
    this.road.cars.forEach((c, i) => { a[2 * i] = c.x; a[2 * i + 1] = c.v; });
    this.hist.push(a); if (this.hist.length > this.rows) this.hist.shift();
    this.row++;
  }
  /** Run the road for `secs` of sim time, recording a row every half second. */
  advance(secs, onStep) {
    this.acc += secs;
    while (this.acc >= DT) {
      this.acc -= DT;
      step(this.road, DT); onStep?.(this.road);
      this.t = (this.t || 0) + DT;
      if (this.t >= ROW_SECS - 1e-9) { this.t -= ROW_SECS; this.sample(); }
    }
  }
  fill() { while (this.hist.length < this.rows) this.advance(ROW_SECS); }
  draw(cv, { trail } = {}) {
    const { rows, cols, img, road } = this;
    const d = img.data, k = cols / road.length, vmax = road.v0;
    for (let i = 0; i < d.length; i += 4) { d[i] = CARD_RGB[0]; d[i + 1] = CARD_RGB[1]; d[i + 2] = CARD_RGB[2]; d[i + 3] = 255; }
    const top = rows - this.hist.length;
    this.hist.forEach((a, j) => {
      const y = top + j;
      for (let i = 0; i < a.length; i += 2) {
        const col = cardRgb(a[i + 1], vmax);
        const x1 = Math.floor(a[i] * k), x0 = Math.max(0, Math.floor((a[i] - CAR_LEN) * k));
        for (let x = x0; x <= x1; x++) {
          const xx = road.ring ? (x + cols) % cols : x;
          if (xx < 0 || xx >= cols) continue;
          const p = (y * cols + xx) * 4;
          d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2];
        }
      }
    });
    this.oc.putImageData(img, 0, 0);
    const { c, w, h } = fit(cv, rows / cols);
    c.imageSmoothingEnabled = false;
    rr(c, 0, 0, w, h, 8); c.save(); c.clip(); c.drawImage(this.off, 0, 0, w, h);
    const sx = w / road.length, sy = h / rows;
    c.strokeStyle = "#fff"; c.lineWidth = 2; c.lineJoin = "round"; c.lineCap = "round";
    if (trail) {
      c.beginPath();
      let pen = false;
      trail.forEach((x, j) => {
        if (x == null) { pen = false; return; }
        const px = x * sx, py = (top + j + 0.5) * sy;
        if (j > 0 && trail[j - 1] != null && x < trail[j - 1] - road.length / 2) pen = false; // round the ring
        pen ? c.lineTo(px, py) : c.moveTo(px, py); pen = true;
      });
      c.stroke();
    }
    for (const m of this.marks) {
      const y = (rows - (this.row - m.row) + 0.5) * sy;
      if (y < -8) continue;
      c.beginPath(); c.arc(m.x * sx, y, 6, 0, Math.PI * 2); c.stroke();
    }
    this.marks = this.marks.filter((m) => this.row - m.row < rows + 10);
    c.restore();
  }
}

// ---------------------------------------------------------------- 1. one car following another
function followViz(el) {
  const cv = el.querySelector("#fig-follow"), cap = el.querySelector("#fig-follow-cap");
  const LEN = 220;
  let road, lead, car, waited;
  function reset() {
    road = makeRoad({ length: LEN, ring: false, inflow: 0, noise: 0, seed: 1, ...DEFAULTS });
    lead = addCar(road, 165, 0); lead.held = true;
    car = addCar(road, 8, 24);
    waited = 0;
  }
  reset();
  return (secs) => {
    for (let t = 0; t < secs; t += DT) {
      step(road, DT);
      if (lead.held && car.v < 0.05) { waited += DT; if (waited > 1.5) lead.held = false; }
      if (car.gone || car.x - CAR_LEN > LEN) { reset(); break; }
    }
    const { c, w, h } = fit(cv, 0.2);
    c.clearRect(0, 0, w, h);
    const ppm = (w - 8) / LEN, ry = h * 0.5, rh = Math.min(h * 0.44, 30);
    rr(c, 0, ry - rh / 2, w, rh, rh / 2); c.fillStyle = COLORS.road; c.fill();
    c.strokeStyle = "rgba(255,255,255,.45)"; c.lineWidth = 1.5; c.setLineDash([10, 12]);
    c.beginPath(); c.moveTo(8, ry); c.lineTo(w - 8, ry); c.stroke(); c.setLineDash([]);
    for (const q of road.cars) {
      if (q.gone) continue;
      const cl = CAR_LEN * ppm * 1.4, cw = rh * 0.5, x = 4 + q.x * ppm - cl;
      rr(c, x, ry - cw / 2, cl, cw, cw * 0.32);
      c.fillStyle = speedCss(q.v, road.v0); c.fill();
      c.fillStyle = "rgba(255,255,255,.4)"; rr(c, x + cl * 0.72, ry - cw * 0.33, cl * 0.17, cw * 0.66, 2); c.fill();
      const brake = Math.max(0, Math.min(1, (-(q.acc || 0) - 0.8) / 4));
      if (brake > 0.02 || q.held) {
        c.fillStyle = `rgba(190,18,18,${q.held ? 0.9 : 0.3 + 0.7 * brake})`;
        const r = Math.max(1.2, cw * 0.15);
        c.beginPath(); c.arc(x + r, ry - cw / 2 + r * 1.2, r, 0, 7); c.arc(x + r, ry + cw / 2 - r * 1.2, r, 0, 7); c.fill();
      }
    }
    const mph = Math.round(car.v / MPH), gap = lead.gone ? null : lead.x - CAR_LEN - car.x;
    const doing = car.v < 0.05 ? "stopped" : car.acc < -0.3 ? "braking" : car.acc > 0.3 ? "speeding up" : "holding speed";
    cap.textContent = `Back car: ${mph} mph, ${doing}` + (gap != null && gap < 400 ? `, ${Math.round(Math.max(0, gap) / FT)} ft behind` : "");
  };
}

// ---------------------------------------------------------------- 2. light vs heavy ring
function pairViz(el) {
  const cvs = [el.querySelector("#fig-light"), el.querySelector("#fig-heavy")];
  const s = seed();
  const pics = [20, 48].map((perMile) => {
    const road = makeRoad({ length: 1000, seed: s, ...DEFAULTS });
    spreadCars(road, (perMile * 1000) / MILE);
    run(road, 240);
    const p = new SpaceTime(road); p.fill(); return p;
  });
  return (secs) => pics.forEach((p, i) => { p.advance(secs * PLAY); p.draw(cvs[i]); });
}

// ---------------------------------------------------------------- 3. one car's trail through jams
function pathViz(el) {
  const cv = el.querySelector("#fig-path");
  let pic, trail, shown, hold;
  function build() {
    const road = makeRoad({ length: 1000, seed: seed(), ...DEFAULTS });
    spreadCars(road, (48 * 1000) / MILE);
    run(road, 300);
    pic = new SpaceTime(road, { rows: 160, cols: 240 });
    const tracks = new Map(road.cars.map((c) => [c, []]));
    while (pic.hist.length < pic.rows) {
      const before = pic.row;
      pic.advance(DT);
      if (pic.row !== before) for (const c of road.cars) tracks.get(c).push({ x: c.x, v: c.v });
    }
    // follow a car that waits in a jam for a while, but not one stuck for the whole picture
    let best = null, most = -1;
    for (const t of tracks.values()) {
      const stops = t.filter((q) => q.v < 1.5).length;
      if (stops > most && stops < t.length * 0.5) { most = stops; best = t; }
    }
    trail = best.map((q) => q.x); shown = 0; hold = 0;
  }
  build();
  return (secs) => {
    if (shown < trail.length) shown = Math.min(trail.length, shown + secs * 40);
    else if ((hold += secs) > 4) build();
    pic.draw(cv, { trail: trail.slice(0, Math.floor(shown)) });
  };
}

// ---------------------------------------------------------------- 4. flow against traffic
function flowViz(el) {
  const cv = el.querySelector("#fig-flow"), cap = el.querySelector("#fig-flow-cap");
  const ks = []; for (let k = 5; k <= 220; k += k < 50 ? 5 : 10) ks.push(k);   // cars per mile
  let key = "", pts = [], i = 0, p = {};
  return () => {
    const now = driverSettings(), nk = JSON.stringify(now);
    if (nk !== key) { key = nk; p = { ...DEFAULTS, ...now }; pts = []; i = 0; }
    const t0 = performance.now();
    while (i < ks.length && performance.now() - t0 < 8) {
      pts.push({ k: ks[i], f: measureFlow({ perKm: (ks[i] * 1000) / MILE, warm: 200, secs: 150, seed: 3 + i, ...p }) });
      i++;
    }
    const { c, w, h } = fit(cv, 0.58);
    c.clearRect(0, 0, w, h);
    c.fillStyle = COLORS.panel2; rr(c, 0, 0, w, h, 8); c.fill();
    const l = 52, r = 12, t = 12, b = 34;
    const top = Math.max(500, Math.ceil(Math.max(0, ...pts.map((q) => q.f)) / 500) * 500);
    const X = (k) => l + (k / 220) * (w - l - r), Y = (f) => h - b - (f / top) * (h - t - b);
    c.strokeStyle = "rgba(0,0,0,.1)"; c.lineWidth = 1;
    c.font = `11px ${COLORS.mono}`; c.fillStyle = COLORS.muted; c.textAlign = "right";
    const stepF = top > 1500 ? 500 : 250;
    for (let f = 0; f <= top; f += stepF) { c.beginPath(); c.moveTo(l, Y(f)); c.lineTo(w - r, Y(f)); c.stroke(); c.fillText(String(f), l - 6, Y(f) + 4); }
    c.textAlign = "center";
    for (const k of [0, 50, 100, 150, 200]) c.fillText(String(k), X(k), h - b + 15);
    c.font = `11px ${COLORS.ui}`;
    c.fillText("cars per mile", (l + w - r) / 2, h - 4);
    c.save(); c.translate(9, (t + h - b) / 2); c.rotate(-Math.PI / 2); c.fillText("cars per hour", 0, 0); c.restore();
    c.strokeStyle = COLORS.road; c.lineWidth = 2; c.beginPath();
    pts.forEach((q, j) => (j ? c.lineTo(X(q.k), Y(q.f)) : c.moveTo(X(q.k), Y(q.f)))); c.stroke();
    for (const q of pts) {
      const v = (q.f / 3600) / (q.k / MILE);     // average speed, m/s
      c.fillStyle = speedCss(v, p.v0); c.beginPath(); c.arc(X(q.k), Y(q.f), 3.4, 0, 7); c.fill();
    }
    if (i >= ks.length) {
      const peak = pts.reduce((a, q) => (q.f > a.f ? q : a));
      cap.textContent = `With the drivers set in the panel, the most cars get through at about ${peak.k} cars/mi: ` +
        `${Math.round(peak.f / 50) * 50} an hour. Dots are colored by average speed.`;
    } else cap.textContent = "Measuring…";
  };
}

// ---------------------------------------------------------------- 5. one hard brake, light vs busy
function brakeViz(el) {
  const cvs = [el.querySelector("#fig-few"), el.querySelector("#fig-many")];
  const BRAKE_EVERY = 90, FIRST = 12;     // sim seconds
  const s = seed();
  const pics = [12, 26].map((perMin) => {
    const road = makeRoad({ length: 600, ring: false, inflow: perMin / 60, seed: s, ...DEFAULTS });
    run(road, 240);
    const p = new SpaceTime(road); p.fill(); return p;
  });
  let clock = BRAKE_EVERY - FIRST;
  return (secs) => {
    const sim = secs * PLAY;
    clock += sim;
    if (clock >= BRAKE_EVERY) {
      clock = 0;
      for (const p of pics) {
        const c = p.road.cars.filter((q) => !q.gone && q.x > 380).sort((a, b) => a.x - b.x)[0];
        if (c) { c.stopping = true; p.marks.push({ row: p.row, x: c.x }); }
      }
    }
    pics.forEach((p, i) => { p.advance(sim); p.draw(cvs[i]); });
  };
}

// ---------------------------------------------------------------- lifecycle
let figs = null;
function start(el) {
  stop();
  if (!figs) figs = [followViz(el), pairViz(el), pathViz(el), flowViz(el), brakeViz(el)];
  lastNow = 0;
  const loop = (now) => {
    const secs = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
    lastNow = now;
    for (const f of figs) f(secs);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
}
function stop() { cancelAnimationFrame(raf); }

document.addEventListener("cohesion-modal-open", (e) => {
  if (e.detail.className?.includes("cohesion-about")) start(e.detail.el);
});
document.addEventListener("cohesion-modal-close", (e) => {
  if (e.detail.className?.includes("cohesion-about")) stop();
});
