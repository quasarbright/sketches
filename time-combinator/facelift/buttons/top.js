// The mock's buttons at the top. One set of icons, drawn like undo and redo at the bottom: same line, same size
const TOP = document.documentElement.dataset.top;
const ICONS = {
  levels: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  edit: '<path d="M4 20l1.100-4.600L16.300 4.200a2.100 2.100 0 0 1 3 0l.5.5a2.100 2.100 0 0 1 0 3L8.600 18.900z"/><path d="M14 6.500l3.500 3.500"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/>',
  moon: '<path d="M20 14.200A8.300 8.300 0 0 1 9.800 4a8.300 8.300 0 1 0 10.200 10.200z"/>',
  on: '<path d="M4 9.300h3.200L12 5v14l-4.800-4.300H4z"/><path d="M15.500 9.200a4 4 0 0 1 0 5.600M18.400 6.300a8 8 0 0 1 0 11.400"/>',
  off: '<path d="M4 9.300h3.200L12 5v14l-4.800-4.300H4z"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.400"/><path d="M5.500 15H5a1.800 1.800 0 0 1-1.800-1.800V5A1.800 1.800 0 0 1 5 3.200h8.200A1.800 1.800 0 0 1 15 5v.5"/>',
  back: '<path d="M20 12H5M11 5.500L4.500 12l6.500 6.500"/>',
};
const icon = (k) => `<svg class="top-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
// digits in lit bars, like the clock on the wall
const LIT = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
const BARS = { a: "M3 1.500h6", b: "M10.500 3v6", c: "M10.500 12v6", d: "M3 19.500h6", e: "M1.500 12v6", f: "M1.500 3v6", g: "M3 10.500h6" };
const digit = (ch) => ch === "-" ? '<svg viewBox="0 0 8 21"><path class="lit" d="M1.500 10.500h5"/></svg>' : `<svg viewBox="0 0 12 21">${Object.entries(BARS).map(([k, d]) => `<path class="${LIT[ch]?.includes(k) ? "lit" : ""}" d="${d}"/>`).join("")}</svg>`;
const face = (k) => (TOP === "b" ? `<span class="glass">${icon(k)}</span>` : icon(k));

if (TOP !== "now") {
  window.topIcons = (id, k) => { const b = document.getElementById(id); b.innerHTML = face(k); b.classList.toggle("is-off", k === "off"); };
  window.topNumber = (n) => { const e = document.getElementById("top-digits"); if (e) { e.hidden = !/^\d+-\d+$/.test(n); e.innerHTML = e.hidden ? "" : [...n].map(digit).join(""); } };
}
function topButtons() {
  const $ = (id) => document.getElementById(id), head = document.querySelector(".tc-head");
  if (TOP !== "now") {
    const levels = $("to-levels"), tools = document.createElement("div"); tools.className = "top-tools";
    tools.append(...["copy-moves", "edit-level", "look", "mute"].map($)); head.append(tools);
    $("edit-level").innerHTML = face("edit");
    $("copy-moves").querySelector("svg").outerHTML = `<span class="ico-copy">${face("copy")}</span>`;
    if (TOP === "a") levels.innerHTML = `${icon("levels")}<span>Levels</span><kbd data-k="Escape">Esc</kbd>`;
    // the button already says it
    for (const b of TOP === "a" ? [levels, $("l-back")] : [$("l-back")]) { delete b.dataset.tooltip; b.removeAttribute("aria-label"); }
    if (TOP === "b") levels.innerHTML = face("levels");
    if (TOP === "c") {
      const h1 = document.querySelector(".tc-title"); h1.prepend(levels); levels.removeAttribute("aria-label");
      levels.innerHTML = `${icon("levels")}<span class="glass" id="top-digits" aria-hidden="true"></span>`;
      levels.append($("level-num"), $("level-name")); levels.insertAdjacentHTML("beforeend", '<kbd data-k="Escape">Esc</kbd>');
    }
    $("l-back").innerHTML = `${TOP === "b" ? face("back") : icon("back")}<span>Title</span><kbd data-k="Escape">Esc</kbd>`;
  }
  if (new URLSearchParams(location.search).has("bare")) return;
  const pick = document.createElement("nav"); pick.className = "top-pick"; pick.setAttribute("aria-label", "Mock");
  for (const [k, name] of [["now", "Now"], ["a", "A"], ["b", "B"], ["c", "C"]]) {
    const b = document.createElement("button"); b.textContent = name; b.className = k === TOP ? "is-on" : "";
    b.onclick = () => { const q = new URLSearchParams(location.search); q.set("top", k); location.search = q; }; pick.append(b);
  }
  document.body.append(pick);
}
