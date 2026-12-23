// The two measured drawings, from the same numbers the mocks use.
//   node draw.mjs <folder>
import { createRequire } from "node:module";
import { R, REACH, HALF } from "./physics.js";
const { chromium } = createRequire(import.meta.url)("playwright");
const LOW = 0.18, TOP = 0.32, BORE = 0.24, ARM = [0.35, 0.47], WALL = 0.66, MOUTH = Math.sqrt(BORE ** 2 - (LOW + BORE - TOP) ** 2);
const wood = "#d9a566", dim = "#b98a4f", green = "#3f9e63", gold = "#f0b429", ink = "#f3f5fa", soft = "#aab3c5";
const text = (x, y, s, o = "") => `<text x="${x}" y="${y}" ${o}>${s}</text>`;
const page = (w, h, title, sub, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Rubik, sans-serif" fill="${ink}" font-size="16"><rect width="100%" height="100%" fill="#161a22"/>${text(40, 52, title, 'font-size="28" font-weight="700"')}${text(40, 82, sub, `font-size="17" fill="${soft}"`)}${body}</svg>`;

function heights() {
  const K = 210, base = 350, Y = (y) => base - y * K, cells = [];
  const block = (x, w, color, top) => `<rect x="${x}" y="${Y(top)}" width="${w}" height="${top * K}" fill="${color}"/>`;
  const marble = (x, y) => `<circle cx="${x}" cy="${Y(y)}" r="${R * K}" fill="#1450c8"/><circle cx="${x - 14}" cy="${Y(y) - 16}" r="7" fill="#fff" opacity=".7"/>`;
  const G = 0.485 * K, groove = (cx) => `<path d="M${cx - G} ${base} V${Y(TOP)} H${cx - MOUTH * K} A${BORE * K} ${BORE * K} 0 0 0 ${cx + MOUTH * K} ${Y(TOP)} H${cx + G} V${base} Z" fill="${wood}"/>`;
  // a flat floor piece with a shallow dish: part of a ball 0.4 in radius, 0.08 deep
  const holed = (cx) => `<path d="M${cx - G} ${base} V${Y(LOW)} H${cx - 0.24 * K} A${0.4 * K} ${0.4 * K} 0 0 0 ${cx + 0.24 * K} ${Y(LOW)} H${cx + G} V${base} Z" fill="#e6c48f"/>`;
  const at = (i) => 260 + i * 222, name = (i, s) => text(at(i), base + 34, s, 'text-anchor="middle" font-weight="500" font-size="18"');
  cells.push(groove(at(0)) + marble(at(0), LOW + R) + name(0, "Track"));
  cells.push(block(at(1) - 0.5 * K, K, "#e6c48f", LOW) + marble(at(1), LOW + R) + name(1, "Floor"));
  cells.push(holed(at(2)) + marble(at(2), LOW + R - 0.08) + name(2, "Hole"));
  cells.push(`<path d="M${at(3) - G} ${base} V${Y(TOP)} H${at(3) - 0.31 * K} V${base} Z M${at(3) + G} ${base} V${Y(TOP)} H${at(3) + 0.31 * K} V${base} Z" fill="#6a7690"/><rect x="${at(3) - 0.31 * K}" y="${Y(TOP)}" width="${0.62 * K}" height="${TOP * K}" fill="#050609"/>` + name(3, "Drain"));
  cells.push(`<rect x="${at(4) - G}" y="${Y(WALL)}" width="${2 * G}" height="${WALL * K}" rx="6" fill="#c08a4e"/>` + name(4, "Wall"));
  cells.push(`<rect x="${at(5) - 0.13 * K}" y="${Y(0.92)}" width="${0.26 * K}" height="${0.92 * K}" fill="#52617a"/>${[-1, 1].map((k) => `<rect x="${at(5) + k * 0.45 * K - 7}" y="${Y(0.74)}" width="14" height="${0.4 * K}" fill="#12a596"/>`).join("")}` + name(5, "Pusher"));
  const arm = `<rect x="${at(0) - 0.62 * K}" y="${Y(ARM[1])}" width="${at(3) + 0.5 * K - at(0) + 0.62 * K}" height="${(ARM[1] - ARM[0]) * K}" fill="${gold}" opacity=".62"/>` + text(at(0) - 0.62 * K, Y(ARM[1]) - 62, "The band a turnstile's arm sweeps", `fill="${gold}" font-weight="500"`) + `<path d="M${at(0) - 0.55 * K} ${Y(ARM[1]) - 54} V${Y(ARM[1]) - 4}" stroke="${gold}" stroke-width="2"/>`;
  const stop = [4, 5].map((i) => text(at(i), Y(i === 4 ? WALL : 0.92) - 16, "In the way", 'text-anchor="middle" fill="#ff8a7c" font-weight="500"')).join("");
  const ruler = [[0, "0"], [LOW, "0.18  bottom of the groove, top of the floor"], [TOP, "0.32  top of a block"], [ARM[0], ""], [LOW + 2 * R, "0.62  top of a marble"]].filter((r) => r[1]).map(([y]) => `<line x1="96" x2="112" y1="${Y(y)}" y2="${Y(y)}" stroke="${soft}" stroke-width="2"/>`).join("") + `<line x1="112" x2="112" y1="${Y(0)}" y2="${Y(0.7)}" stroke="${soft}" stroke-width="2"/>` + [[0, "0"], [LOW, "0.18"], [TOP, "0.32"], [0.62, "0.62"]].map(([y, s]) => text(88, Y(y) + 6, s, `text-anchor="end" fill="${soft}"`)).join("");
  const notes = [`0.18  bottom of a groove and top of the floor. Marbles stay as high as they are today.`, `0.32  top of a block. The arm's underside is at 0.35, so it clears the wood.`, `0.35 to 0.47  the arm. It meets a marble at 0.40, its widest point.`, `0.62  top of a marble. A marble sits 0.14 deep in its groove, so more than two thirds of it shows.`].map((s, i) => text(40, 438 + i * 27, s, `fill="${soft}"`)).join("");
  return page(1500, 550, "How high everything is", "Side view, to scale. Sizes are in cells: 1 is one grid cube, and a marble is 0.44 across.", cells.join("") + arm + stop + ruler + notes);
}
function sweep() {
  const K = 118, plan = (cx, cy, arms, title, sub) => {
    const X = (x) => cx + x * K, Z = (z) => cy + z * K, out = [];
    for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) out.push(`<rect x="${X(x - 0.5)}" y="${Z(z - 0.5)}" width="${K}" height="${K}" fill="${x && z ? "#2b3547" : "#354258"}" stroke="#53617b"/>`);
    out.push(`<circle cx="${cx}" cy="${cy}" r="${REACH * K}" fill="${gold}" opacity=".16"/><circle cx="${cx}" cy="${cy}" r="${REACH * K}" fill="none" stroke="${gold}" stroke-dasharray="6 6" opacity=".7"/>`);
    const bar = (a, o) => `<line x1="${cx}" y1="${cy}" x2="${cx + (REACH - HALF) * K * Math.cos(a)}" y2="${cy + (REACH - HALF) * K * Math.sin(a)}" stroke="${gold}" stroke-width="${2 * HALF * K}" stroke-linecap="round" opacity="${o}"/>`;
    for (let i = 0; i < arms; i++) out.push(bar((i * 2 * Math.PI) / arms, 1));
    out.push(`<circle cx="${cx}" cy="${cy}" r="${0.17 * K}" fill="#d8a545"/>`);
    const m = (x, z, c) => `<circle cx="${X(x)}" cy="${Z(z)}" r="${R * K}" fill="${c}"/>`;
    const arrow = (x0, z0, x1, z1, c) => { const a = Math.atan2(z1 - z0, x1 - x0), p = (d, t) => [X(x1) + d * Math.cos(a + t), Z(z1) + d * Math.sin(a + t)].join(); return `<line x1="${X(x0)}" y1="${Z(z0)}" x2="${X(x1)}" y2="${Z(z1)}" stroke="${c}" stroke-width="4"/><polygon points="${p(4, 0)} ${p(-14, 0.5)} ${p(-14, -0.5)}" fill="${c}"/>`; };
    const z = R + HALF;
    out.push(m(1, z, "#e8447f"), arrow(1, z - R - 0.12, 1, -0.9, "#ff9cc0"), arms === 4 ? m(-1, -1, "#3f8cff") + arrow(-1 - R, -1, -1.85, -1, "#9cc6ff") : m(-1, 1, "#3f8cff") + arrow(-1, 1 + R, -1, 1.85, "#9cc6ff"));
    if (arms === 4) out.push(m(1, -1, "#3f8cff").replace("/>", ' opacity=".35"/>'), m(-1, 1, "#3f8cff").replace("/>", ' opacity=".35"/>'));
    out.push(text(cx, cy - 235, title, 'text-anchor="middle" font-size="21" font-weight="700"'), text(cx, cy + 262, sub[0], `text-anchor="middle" fill="${soft}"`), text(cx, cy + 286, sub[1], `text-anchor="middle" fill="${soft}"`));
    return out.join("");
  };
  return page(1240, 720, "What a turnstile's arms sweep", "Seen from above. The pink marble pushes the arm in front of it. The blue one waits in a hole at a corner, and the next arm shoves it out.", plan(330, 370, 4, "Plus: 5 cells", ["A marble turns it a quarter turn.", "It sends on whatever waits at any corner."]) + plan(900, 370, 2, "Minus: 3 cells", ["A turn leaves the arms the other way around,", "so the way is open until something turns it back."]));
}
const b = await chromium.launch(), p = await b.newPage({ deviceScaleFactor: 2 });
for (const [name, svg] of [["heights", heights()], ["sweep", sweep()]]) {
  const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/);
  await p.setViewportSize({ width: +w, height: +h });
  await p.setContent(`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;700&display=block"><style>body{margin:0}svg{display:block}</style>${svg}`, { waitUntil: "networkidle" });
  await p.screenshot({ path: `${process.argv[2]}/${name}.png` });
}
await b.close();
