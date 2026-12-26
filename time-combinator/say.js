// Words on the level itself (Mike: "important text belongs on the level not above. too easy to miss"), in two kinds.
// `bigWord`: SOLVED, PARADOX and the like in big see-through letters over the whole room, which then fade out.
// `sign`: a small dark sign framed like the wall clock, with a line to the thing it's about. It looks for the spot where it
// covers the least: beside the room if there's space, else over floor nobody walks on.
// Neither can be clicked through to, nor stops anything, except a sign with `go`, which waits for you.
const layer = document.body.appendChild(Object.assign(document.createElement("div"), { id: "say" }));
layer.innerHTML = `<svg aria-hidden="true"></svg><div class="tc-tags" aria-hidden="true"></div><div class="tc-says" role="status" hidden></div><div class="tc-tags tc-names" aria-hidden="true"></div><div class="tc-says tc-tale" role="status" hidden></div>`;
const [lines, tags, box, names, tale] = layer.children;
// the letters go in with the board, so the buttons stay in front of them
const word = document.getElementById("stage").appendChild(Object.assign(document.createElement("div"), { className: "tc-word", hidden: true })); word.setAttribute("aria-hidden", "true");
let goOn = null; layer.addEventListener("click", () => goOn?.()); // the whole tap is over by then, so none of it lands on a button underneath

// ---------- the big letters ----------
export const WORD_MS = 850, WORD_FADE = 600; // how long they stay, and how long they take to go
let wordTimer = 0, run = null;
let wordEnds = 0; // by the game's clock, which the gym steps by hand
export const wordUp = () => performance.now() < wordEnds;
export function hushWord() { wordEnds = 0; clearTimeout(wordTimer); run?.cancel(); word.hidden = true; }
// `room`: the walls' rectangle on screen. `delay` lets what happened be seen first
export function bigWord(text, kind, room, delay = 0) {
  hushWord(); wordEnds = performance.now() + delay + WORD_MS + WORD_FADE;
  wordTimer = setTimeout(() => {
    word.textContent = text; word.className = "tc-word tc-" + kind; word.hidden = false; word.style.fontSize = "100px";
    const r = room(), w = Math.min(r.width, innerWidth * .97), size = 100 * Math.min(w / word.offsetWidth, r.height * 1.1 / (72 + 90 * (text.split("\n").length - 1)));
    Object.assign(word.style, { fontSize: size + "px", left: r.left + r.width / 2 + "px", top: r.top + r.height / 2 + "px" });
    run = word.animate([{ opacity: 0, offset: 0 }, { opacity: 1, offset: .06 }, { opacity: 1, offset: WORD_MS / (WORD_MS + WORD_FADE) }, { opacity: 0, offset: 1 }], { duration: WORD_MS + WORD_FADE });
    run.onfinish = () => { word.hidden = true; };
  }, delay);
}

// ---------- signs ----------
const over = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const at = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, w, h });
const away = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
// the cheapest place for something w by h: what it would cover, then how far it is from (x, y). `avoid`: [rectangle, how bad
// it is to cover a whole square of it]
function bestSpot(w, h, x, y, s, avoid, pull) {
  const M = 8, step = Math.max(4, s / 10); let best = { cost: Infinity };
  const spot = (left, top) => {
    const r = at(left, top, w, h); let cost = away(r, x, y) / s * pull + Math.abs(left + w / 2 - x) / s * .02;
    for (const [q, bad] of avoid) { if (cost >= best.cost) return; const a = over(r, q); if (a > 0) cost += a / (s * s) * bad + (bad >= 14 ? 8 : .1); } // touching a piece at all is bad
    if (cost < best.cost) best = { cost, r };
  };
  for (let top = M; top <= innerHeight - h - M; top += step) for (let left = M; left <= innerWidth - w - M; left += step) spot(left, top);
  return best;
}
let shown = null;
// `say`: null, or { key, html, x, y (the middle of what it's about), red, shake (it says no to what you just did), point (where its line goes, if not to x, y; null for none), home ({ x, y, w }: where the sign itself goes, if that is fixed), go (what a tap anywhere does; until then nothing else can be tapped), tags: [{ x, y, text, r (how far its light reaches, in squares) }], names: [{ x, y, text, up }], stay (it goes where the last one was) }, and `where`:
// { key, s (a square's size), avoid, robots }. Called every frame; it only does anything when one of the two has changed
export function sign(say, where) {
  callThem(say?.names ?? [], where.s); if (!say?.html) say = null; // names alone
  const key = say && say.key + "|" + where.key; if (key === shown) { if (say && say.html !== box.said) box.innerHTML = box.said = say.html; if (say && spot) { drawLine(say); peep(where); } return; }
  const was = say?.stay && !box.hidden && spot?.r; spot = null; const fresh = say?.key !== shown?.split("|")[0]; shown = key;
  box.hidden = !say; lines.innerHTML = ""; tags.replaceChildren(); goOn = say?.go ?? null; layer.classList.toggle("waits", !!say?.go);
  if (!say) { box.replaceChildren(); return; }
  const { s } = where, avoid = where.avoid();
  const { x, y } = say, size = Math.max(document.body.classList.contains("touch") ? 15.5 : 18, Math.min(s * .27, 46)); layer.style.setProperty("--say", size + "px");
  if (fresh) {
    box.innerHTML = box.said = say.html; box.className = "tc-says" + (say.red ? " red" : "");
    box.style.animation = "none"; box.offsetWidth; box.style.animation = say.shake ? "tc-shake .32s" : "";
  }
  // who's who, in the light
  const lights = (say.tags ?? []).map((t) => ({ left: t.x - s * ((t.r ?? .72) + .08), top: t.y - s * ((t.r ?? .72) + .08), right: t.x + s * ((t.r ?? .72) + .08), bottom: t.y + s * ((t.r ?? .72) + .08) }));
  for (const r of lights) avoid.push([r, 60]);
  for (const t of say.tags ?? []) {
    const el = tags.appendChild(Object.assign(document.createElement("b"), { textContent: t.text }));
    const { r } = bestSpot(el.offsetWidth, el.offsetHeight, t.x, t.y, s, avoid, 4);
    el.style.left = r.left + "px"; el.style.top = r.top + "px"; avoid.push([at(r.left - s * .45, r.top - s * .45, r.w + s * .9, r.h + s * .9), 60]);
  }
  avoid.push([at(x - s * .55, y - s * .55, s * 1.1, s * 1.1), 60]);
  // as wide as it likes, or narrower where that fits better
  let best = { cost: Infinity }; box.style.width = "";
  if (say.home) { // one place and one width, whatever it says
    const { x, y, w } = say.home; box.style.width = Math.max(w, Math.min(10 * size, innerWidth - 8 - x)) + "px"; box.style.maxWidth = "none"; box.style.left = x + "px"; box.style.top = y + "px";
    spot = { r: at(Math.min(x, innerWidth - 8 - box.offsetWidth), y, box.offsetWidth, box.offsetHeight), s, lit: "" }; box.style.left = spot.r.left + "px"; drawLine(say); peep(where); return;
  }
  if (was) { // where the one before it was, so it doesn't jump
    box.style.maxWidth = Math.min(30 * size, innerWidth - 16) + "px"; box.style.left = "0"; const w = box.offsetWidth;
    spot = { r: at(Math.max(8, Math.min(innerWidth - 8 - w, (was.left + was.right - w) / 2)), was.top, w, box.offsetHeight), s, lit: "" }; box.style.left = spot.r.left + "px"; box.style.top = spot.r.top + "px"; drawLine(say); peep(where); return;
  }
  for (const em of [30, 19, 14, 10.5]) {
    box.style.maxWidth = Math.min(em * size, innerWidth - 16) + "px"; box.style.left = box.style.top = "0";
    const q = bestSpot(box.offsetWidth, box.offsetHeight, x, y, s, avoid, .35); q.em = em; q.cost += (30 - em) * .012;
    if (q.cost < best.cost) best = q;
  }
  const r = best.r; if (!r) return;
  Object.assign(box.style, { maxWidth: Math.min(best.em * size, innerWidth - 16) + "px", left: r.left + "px", top: r.top + "px" });
  spot = { r, s, lit: say.tags ? `<defs><mask id="tc-lit"><rect width="100%" height="100%" fill="#fff"/>${say.tags.map((t) => `<circle cx="${t.x}" cy="${t.y}" r="${s * (t.r ?? .72)}" fill="#000"/>`).join("")}</mask></defs><rect class="dim" width="100%" height="100%" mask="url(#tc-lit)"/>` : "" };
  drawLine(say); peep(where);
}
// which timeline is playing: one line under the room, or over it where there's no space below. Returns where it is
let strip = null;
export function caption(html, where) {
  const key = html && html + "|" + where.key; if (key === (strip?.key ?? null)) return strip?.r ?? null;
  tale.hidden = !html; strip = null; if (!html) return null;
  tale.innerHTML = html; tale.style.fontSize = Math.max(document.body.classList.contains("touch") ? 14.5 : 17, Math.min(where.s * .24, 40)) + "px"; tale.style.left = tale.style.top = "0";
  const room = where.room(), avoid = where.avoid(), w = tale.offsetWidth, h = tale.offsetHeight, left = Math.max(8, Math.min(innerWidth - 8 - w, room.left + room.width / 2 - w / 2));
  const spots = [room.bottom + 5, room.bottom - 1, room.top - h - 8, ...[.5, .65, .8, 1].map((k) => room.bottom - h * k)].flatMap((top) => [0, 14, -14].map((x) => at(Math.max(8, Math.min(innerWidth - 8 - w, left + x)), Math.max(4, Math.min(innerHeight - h - 4, top)), w, h))), cost = (r) => avoid.reduce((n, [q, bad]) => n + over(r, q) * bad, 0);
  // a small phone has the reason under the room, so this goes over it if it's clear of the buttons and the name
  const clear = (r) => !avoid.some(([q, bad]) => bad >= 40 && over(r, q) > 0), top = [0, 2].map((d) => at(left, room.top - h - 1 + d, w, h)).find(clear), roof = where.above && top; // (or a few pixels onto the wall)
  const r = roof ? top : spots.reduce((a, b) => (cost(b) < cost(a) - 1 ? b : a)); tale.style.left = r.left + "px"; tale.style.top = r.top + "px";
  strip = { key, r }; return r;
}
// it says no to a press, the way a sign does
export function shakeCaption() { tale.style.animation = "none"; tale.offsetWidth; tale.style.animation = "tc-shake .32s"; }
// names that go along with the robots, past selves' above them and yours below
function callThem(list, s) {
  while (names.children.length > list.length) names.lastChild.remove();
  list.forEach((n, i) => {
    const el = names.children[i] ?? names.appendChild(document.createElement("b")); if (el.textContent !== n.text) el.textContent = n.text;
    const half = el.offsetWidth / 2, left = Math.round(Math.max(half + 4, Math.min(innerWidth - half - 4, n.x))) + "px", top = Math.round(n.y + s * (n.up ? -.72 : .72)) + "px"; if (el.style.left !== left) el.style.left = left; if (el.style.top !== top) el.style.top = top;
  });
}
// a robot under the sign stays in sight, through a hole just big enough for it
function peep({ robots, s }) {
  const { r } = spot, holes = r ? robots.filter((q) => away(r, q.x, q.y) < s * .4).map((q) => `radial-gradient(circle at ${q.x - r.left}px ${q.y - r.top}px, #0000 ${s * .46}px, #000 ${s * .46 + 1}px)`).join() : "";
  if (peep.was !== holes) { peep.was = holes; box.style.maskImage = holes || "none"; }
}
// the line, from the sign's edge to just short of the thing. In a paradox it goes to the red ring, and only while that's there
let spot = null, lined = null;
function drawLine(say) {
  const to = say.tags ? null : "point" in say ? say.point : say, key = to && [to.x, to.y].map(Math.round).join(); if (lined?.spot === spot && lined.key === key) return;
  lined = { spot, key }; const { r, s, lit } = spot; let art = lit;
  if (to) {
    const { x, y } = to, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pad = 16, x0 = clamp(x, r.left + pad, r.right - pad), y0 = clamp(y, r.top + pad, r.bottom - pad);
    const from = x0 === x ? [x, y > r.bottom ? r.bottom : r.top] : y0 === y ? [x > r.right ? r.right : r.left, y] : [x0, y > r.bottom ? r.bottom : r.top], d = Math.hypot(x - from[0], y - from[1]), stop = s * (say.near ?? .56);
    // never behind the strip that says which timeline is playing (Pam)
    const under = strip && Array.from({ length: 21 }, (_, i) => i / 20).some((q) => away(strip.r, from[0] + (x - from[0]) * q, from[1] + (y - from[1]) * q) < 2);
    if (d > stop + 4 && !under) {
      const X = from[0] + (x - from[0]) * (1 - stop / d), Y = from[1] + (y - from[1]) * (1 - stop / d);
      art += `<g class="${say.red ? "red" : ""}"><path d="M${from[0]} ${from[1]}L${X} ${Y}"/><circle cx="${X}" cy="${Y}" r="${Math.max(3.5, s * .06)}"/></g>`;
    }
  }
  lines.innerHTML = art;
}
