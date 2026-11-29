// Live diagrams for the about modal. Every one runs the real rules from sim.js.
import { COLORS, speedRgb, cardRgb, CARD_RGB } from "./colors.js";
import {
  makeRoad, spreadCars, step, row, accelerate, slowToGap, dawdle, move, measureFlow,
} from "./sim.js";

let raf = 0;
let timers = [];
const COL = () => ({ road: COLORS.road, text: COLORS.text, muted: COLORS.muted, panel: COLORS.panel2,
  font: COLORS.mono, ui: COLORS.ui, stop: COLORS.stop });
const speedFill = (v, vmax) => `rgb(${speedRgb(v, vmax).join(",")})`;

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

// ---------------------------------------------------------------- 1. the four rules, one at a time
function rulesViz(el) {
  const cv = el.querySelector("#fig-rules"), cap = el.querySelector("#fig-rules-cap");
  const C = COL();
  const N = 24;
  let road, stage = 0, stageT = 0, before = null, dawdlers = new Set();
  function reset() {
    road = makeRoad({ length: N, ring: true, vmax: 5, dawdle: 0.3, seed: 11 + ((Math.random() * 1000) | 0) });
    for (const x of [0, 3, 5, 12, 14]) road.cars.push({ id: x, x, v: [2, 1, 0, 3, 2][[0, 3, 5, 12, 14].indexOf(x)], px: x, brake: 0, held: false, gone: false });
  }
  reset();
  const STAGES = [
    ["The road, with each car's speed on it. The right end joins back to the left.", () => {}],
    ["1. Speed up: every car adds 1, up to the limit of 5.", () => accelerate(road)],
    ["2. Don't hit anyone: a car with too small a gap slows to the gap.", () => slowToGap(road)],
    ["3. Dawdle: some cars, picked at random, slow down by 1.", () => {
      const v0 = new Map(road.cars.map((c) => [c, c.v])); dawdle(road);
      dawdlers = new Set(road.cars.filter((c) => c.v < v0.get(c)));
    }],
    ["4. Move: every car moves forward by its speed.", () => { before = road.cars.map((c) => ({ c, x: c.x })); move(road); }],
  ];
  const HOLD = 1500;
  function frame(now) {
    if (!stageT) stageT = now;
    if (now - stageT > HOLD) {
      stage = (stage + 1) % STAGES.length; stageT = now;
      if (stage === 0) { before = null; dawdlers = new Set(); for (const c of road.cars) c.px = c.x; }
      STAGES[stage][1]();
      if (stage !== 3) dawdlers = stage === 4 ? dawdlers : new Set();
    }
    cap.textContent = STAGES[stage][0];
    const { c, w, h } = fit(cv, 0.2);
    c.clearRect(0, 0, w, h);
    const cell = (w - 16) / N, y = h * 0.62, rh = Math.min(cell * 1.1, h * 0.42);
    rr(c, 4, y - rh / 2, w - 8, rh, rh / 2); c.fillStyle = C.road; c.fill();
    c.strokeStyle = "rgba(255,255,255,.12)"; c.lineWidth = 1;
    for (let i = 1; i < N; i++) { c.beginPath(); c.moveTo(8 + i * cell, y - rh / 2 + 3); c.lineTo(8 + i * cell, y + rh / 2 - 3); c.stroke(); }
    const k = stage === 4 ? Math.min(1, (now - stageT) / 600) : 0;
    const e = 1 - (1 - k) * (1 - k);
    for (const car of road.cars) {
      let x = car.x;
      if (stage === 4 && before) {
        const b = before.find((q) => q.c === car).x;
        x = b + car.v * e;
      }
      const draw = (xx) => {
        const cx = 8 + (xx + 0.5) * cell;
        rr(c, cx - cell * 0.38, y - rh * 0.3, cell * 0.76, rh * 0.6, rh * 0.18);
        c.fillStyle = speedFill(car.v, 5); c.fill();
        c.font = `600 ${Math.max(10, Math.min(14, cell * 0.7))}px ${C.font}`;
        c.textAlign = "center"; c.fillStyle = dawdlers.has(car) && stage === 3 ? C.stop : C.text;
        c.fillText(String(car.v), cx, y - rh / 2 - 6);
      };
      draw(x % N);
      if (x % N > N - 1) draw(x % N - N);   // sliding over the seam
    }
    raf = requestAnimationFrame(frame);
  }
  return frame;
}

// ---------------------------------------------------------------- 2. calm vs dawdling, live space-time
function spaceTime(cv, { dawdleP, cars = 26, cells = 120, rows = 150, seed = 4 }) {
  const C = COL();
  const road = makeRoad({ length: cells, ring: true, vmax: 5, dawdle: dawdleP, seed });
  spreadCars(road, cars);
  const hist = [];
  const off = document.createElement("canvas"); off.width = cells; off.height = rows;
  const oc = off.getContext("2d");
  const img = oc.createImageData(cells, rows);
  const roadRgb = CARD_RGB;
  const lut = [0, 1, 2, 3, 4, 5].map((v) => cardRgb(v, 5));
  return function draw(advance) {
    if (advance) {
      step(road); hist.unshift(row(road, new Uint8Array(cells)));
      if (hist.length > rows) { hist.pop(); }
    }
    for (let y = 0; y < rows; y++) for (let x = 0; x < cells; x++) {
      const k = (y * cells + x) * 4, r = hist[y];
      const col = !r || !r[x] ? roadRgb : lut[Math.min(5, r[x] - 1)];
      img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
    }
    oc.putImageData(img, 0, 0);
    const { c, w, h } = fit(cv, rows / cells);
    c.imageSmoothingEnabled = false;
    rr(c, 0, 0, w, h, 8); c.save(); c.clip(); c.drawImage(off, 0, 0, w, h); c.restore();
    return hist.length;
  };
}
function pairViz(el) {
  let a, b, n = 0, last = 0;
  const reset = () => {
    const seed = (Math.random() * 1e6) | 0;
    a = spaceTime(el.querySelector("#fig-calm"), { dawdleP: 0, seed });
    b = spaceTime(el.querySelector("#fig-dawdle"), { dawdleP: 0.25, seed });
    n = 0;
  };
  reset();
  return (now) => {
    const go = now - last > 50;   // 20 steps a second
    if (go) { last = now; n++; }
    a(go); b(go);
    if (n > 420) reset();
  };
}

// ---------------------------------------------------------------- 3. one car's path through jams
function pathViz(el) {
  const cv = el.querySelector("#fig-path");
  const C = COL();
  const cells = 120, rows = 160;
  let picture = null;
  function build() {
    const road = makeRoad({ length: cells, ring: true, vmax: 5, dawdle: 0.25, seed: (Math.random() * 1e6) | 0 });
    spreadCars(road, 30);
    for (let i = 0; i < 300; i++) step(road);
    const hist = [], track = new Map();
    for (const car of road.cars) track.set(car, []);
    for (let i = 0; i < rows; i++) {
      step(road);
      hist.unshift(row(road, new Uint8Array(cells)));
      for (const car of road.cars) track.get(car).push({ x: car.x, px: car.px, v: car.v });
    }
    // follow the car that spent the most steps stopped, so its path crosses a jam
    let best = null, most = -1;
    for (const [car, t] of track) {
      const stops = t.filter((s) => s.v === 0).length;
      if (stops > most && stops < rows * 0.6) { most = stops; best = t; }
    }
    picture = { hist, path: best };
  }
  build();
  let shown = 0, last = 0;
  return (now) => {
    if (now - last > 40) { last = now; shown = Math.min(rows, shown + 1); if (shown === rows && now - (picture.doneT ||= now) > 4000) { build(); shown = 0; } }
    const { hist, path } = picture;
    const { c, w, h } = fit(cv, rows / cells * 0.75);
    const sx = w / cells, sy = h / rows;
    const roadRgb = CARD_RGB;
    rr(c, 0, 0, w, h, 8); c.save(); c.clip();
    c.fillStyle = `rgb(${roadRgb.join(",")})`; c.fillRect(0, 0, w, h);
    // the picture fills in from the bottom (oldest) up, like the card on the road
    for (let y = rows - shown; y < rows; y++) {
      const r = hist[y];
      for (let x = 0; x < cells; x++) if (r[x]) {
        c.fillStyle = `rgb(${cardRgb(r[x] - 1, 5).join(",")})`;
        c.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
      }
    }
    c.strokeStyle = "#fff"; c.lineWidth = 2; c.lineJoin = "round"; c.lineCap = "round";
    c.beginPath();
    let pen = false;
    for (let i = 0; i < shown; i++) {
      const s = path[i];
      const y = (rows - 1 - i + 0.5) * sy;
      const x = (s.x + 0.5) * sx;
      if (i > 0 && s.x < path[i - 1].x) pen = false; // wrapped around the ring
      pen ? c.lineTo(x, y) : c.moveTo(x, y); pen = true;
    }
    c.stroke();
    c.restore();
  };
}

// ---------------------------------------------------------------- 4. flow against number of cars
function flowViz(el) {
  const cv = el.querySelector("#fig-flow"), cap = el.querySelector("#fig-flow-cap");
  const C = COL();
  const p = window.traffic?.settings?.ring?.dawdle ?? 0.25;
  const cells = 120;
  const counts = [];
  for (let n = 2; n <= cells; n += 3) counts.push(n);
  const pts = [];
  let i = 0;
  return () => {
    // a few densities per frame, so the modal stays responsive while the curve fills in
    const t0 = performance.now();
    while (i < counts.length && performance.now() - t0 < 6) {
      pts.push({ n: counts[i], f: measureFlow({ length: cells, density: counts[i] / cells, dawdle: p, warm: 150, steps: 300, seed: 3 + i }) });
      i++;
    }
    const { c, w, h } = fit(cv, 0.55);
    c.clearRect(0, 0, w, h);
    const l = 40, r = 12, t = 10, b = 30;
    const maxF = 0.9;
    const X = (n) => l + (n / cells) * (w - l - r), Y = (f) => h - b - (f / maxF) * (h - t - b);
    c.fillStyle = C.panel; rr(c, 0, 0, w, h, 8); c.fill();
    c.strokeStyle = "rgba(0,0,0,.12)"; c.lineWidth = 1;
    c.font = `11px ${C.font}`; c.fillStyle = C.muted;
    c.textAlign = "right";
    for (const f of [0, 0.2, 0.4, 0.6, 0.8]) { c.beginPath(); c.moveTo(l, Y(f)); c.lineTo(w - r, Y(f)); c.stroke(); c.fillText(f.toFixed(1), l - 6, Y(f) + 4); }
    c.textAlign = "center";
    for (const n of [0, 30, 60, 90, 120]) c.fillText(String(n), X(n), h - b + 15);
    c.font = `11px ${C.ui}`;
    c.fillText("cars on a 120-cell ring", (l + w - r) / 2, h - 3);
    c.save(); c.translate(11, (t + h - b) / 2); c.rotate(-Math.PI / 2); c.fillText("flow (cars per step)", 0, 0); c.restore();
    c.strokeStyle = C.road; c.lineWidth = 2; c.beginPath();
    pts.forEach((q, k) => (k ? c.lineTo(X(q.n), Y(q.f)) : c.moveTo(X(q.n), Y(q.f)))); c.stroke();
    for (const q of pts) {
      c.fillStyle = speedFill(q.f / Math.max(0.01, q.n / cells), 5);
      c.beginPath(); c.arc(X(q.n), Y(q.f), 3.2, 0, Math.PI * 2); c.fill();
    }
    if (i >= counts.length) {
      const peak = pts.reduce((a, q) => (q.f > a.f ? q : a));
      cap.textContent = `Dawdle chance ${Math.round(p * 100)}%: the most cars get through with about ${peak.n} cars on the ring. Dots are colored by the cars' average speed.`;
    } else cap.textContent = "Measuring…";
  };
}

// ---------------------------------------------------------------- 5. one hard brake, quick vs slow starts
function brakeViz(el) {
  const cells = 120, rows = 150;
  const views = [["#fig-quick", 0], ["#fig-slow", 0.7]].map(([id]) => {
    const off = document.createElement("canvas"); off.width = cells; off.height = rows;
    return { cv: el.querySelector(id), off, oc: off.getContext("2d") };
  });
  let roads, hist, n, mark, last = 0;
  function reset() {
    const seed = (Math.random() * 1e6) | 0;
    roads = [0, 0.7].map((p0) => {
      const r = makeRoad({ length: cells, ring: false, dawdle: 0, slowStart: p0, inflow: 0.6, seed });
      for (let i = 0; i < 300; i++) step(r);
      return r;
    });
    hist = [[], []]; n = 0; mark = null;
  }
  reset();
  return (now) => {
    if (now - last > 50) {
      last = now; n++;
      if (n === 12) {
        // the same car in both copies: they've run the same random numbers so far
        const pickCar = (r) => r.cars.filter((c) => !c.gone && c.x > 80).sort((a, b) => a.x - b.x)[0];
        const cs = roads.map(pickCar);
        if (cs[0] && cs[1]) { cs[0].brake = cs[1].brake = 3; mark = { x: cs[0].x, n }; }
      }
      roads.forEach((r, k) => { step(r); hist[k].unshift(row(r, new Uint8Array(cells))); if (hist[k].length > rows) hist[k].pop(); });
      if (n > 260) reset();
    }
    views.forEach((v, k) => {
      const img = v.oc.createImageData(cells, rows);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cells; x++) {
        const r = hist[k][y], i = (y * cells + x) * 4;
        const col = !r || !r[x] ? CARD_RGB : cardRgb(r[x] - 1, 5);
        img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
      }
      v.oc.putImageData(img, 0, 0);
      const { c, w, h } = fit(v.cv, rows / cells);
      c.imageSmoothingEnabled = false;
      rr(c, 0, 0, w, h, 8); c.save(); c.clip(); c.drawImage(v.off, 0, 0, w, h);
      if (mark) {
        // a white ring where and when the brake happened, scrolling down with its row
        const y = (n - mark.n + 0.5) * (h / rows), x = (mark.x + 0.5) * (w / cells);
        if (y < h) { c.strokeStyle = "#fff"; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 6, 0, Math.PI * 2); c.stroke(); }
      }
      c.restore();
    });
  };
}

function start(el) {
  stop();
  const parts = [rulesViz(el), pairViz(el), pathViz(el), flowViz(el), brakeViz(el)];
  const [rules, ...rest] = parts;
  const loop = (now) => { for (const f of rest) f(now); };
  // rulesViz schedules itself; the others share one loop
  raf = requestAnimationFrame(rules);
  const tick = (now) => { loop(now); timers[0] = requestAnimationFrame(tick); };
  timers[0] = requestAnimationFrame(tick);
}
function stop() { cancelAnimationFrame(raf); for (const t of timers) cancelAnimationFrame(t); timers = []; }

document.addEventListener("cohesion-modal-open", (e) => {
  if (e.detail.className?.includes("cohesion-about")) start(e.detail.el);
});
document.addEventListener("cohesion-modal-close", (e) => {
  if (e.detail.className?.includes("cohesion-about")) stop();
});
