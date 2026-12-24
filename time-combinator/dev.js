// Tools for Mike only, to be removed later. Opening the page with ?dev turns them on and this browser remembers it; ?dev=0
// turns them off. To remove: delete this file and dev.check.cjs, the gym folder with gym.check.cjs, and everything in main.js that says DEV or levelFilters
const asked = new URLSearchParams(location.search).get("dev"), KEY = "tc:dev";
if (asked != null) try { asked === "0" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, "1"); } catch {}
const kept = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export const DEV = asked != null ? asked !== "0" : kept();

// The level list: a search bar, and filters for devices (read from the maps) and concepts (concepts.mjs, which gives
// solutions away, so it's only loaded here)
const graph = DEV ? await import("./concepts.mjs?v=1798095738") : null;
const on = { text: "", device: new Set(), concept: new Set() };
const KINDS = [["device", "Device"], ["concept", "Concept"]];
let bar = null, rows = [];

// call it once the cards are in the list, each with its level's id in data-id. `levels`: [{ id, name, chapter, map, solution, number }]
export function levelFilters(levels) {
  rows = levels.map((l) => {
    const all = graph.conceptsOf(l), device = all.filter((c) => graph.isDevice(c)), concept = all.filter((c) => !graph.isDevice(c));
    return { id: l.id, device, concept, words: [l.number, l.name, l.chapter, ...all].join(" ").toLowerCase() };
  });
  if (!bar) build();
  // the cards' maps are drawn in the next frame, which needs them laid out, so hide the rest right after that
  requestAnimationFrame(apply);
}

const matches = (r) => on.text.toLowerCase().split(/\s+/).every((w) => r.words.includes(w)) && KINDS.every(([k]) => [...on[k]].every((c) => r[k].includes(c)));

function build() {
  const css = document.createElement("style");
  css.textContent = `
    .dev-bar { display: grid; gap: 10px; margin: 0 0 22px; }
    .dev-row { display: grid; grid-template-columns: 1fr 190px 190px auto; gap: 10px; }
    .dev-row > * { box-sizing: border-box; width: 100%; min-width: 0; height: 40px; margin: 0; padding: 0 12px; font: 500 1rem var(--font-ui); color: var(--text); background: var(--panel); border: 1px solid var(--border); border-radius: 8px; }
    .dev-row a { display: grid; place-items: center; font-weight: 600; text-decoration: none; background: var(--cap); } .dev-row a:hover { background: var(--cap-hi); }
    .dev-row > ::placeholder { color: var(--muted); opacity: 1; }
    .dev-row > :focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .dev-on { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 35px; color: var(--muted); font-size: .95rem; }
    body .dev-on button.btn { height: auto; min-height: 32px; padding: 5px 10px; font-size: .9rem; line-height: 1.3; }
    .dev-on button b { margin-left: 7px; font-weight: 600; color: var(--muted); }
    .dev-on span { margin-right: 4px; }
    .tc-lv[hidden], .tc-chapter[hidden] { display: none; }
    /* what's found sits together, without the chapters (the numbers say which) */
    #chapters.found { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 18px; }
    .found .tc-chapter:not([hidden]), .found .tc-grid { display: contents; } .found h3 { display: none; }
    @media (max-width: 700px) { #chapters.found { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 14px; } .dev-row { grid-template-columns: 1fr 1fr; } .dev-row a { grid-row: 1; grid-column: 2; } }`;
  document.head.append(css);
  bar = document.createElement("div"); bar.className = "dev-bar";
  bar.innerHTML = `<div class="dev-row"><input type="search" placeholder="Search levels" aria-label="Search levels" autocomplete="off" spellcheck="false">${KINDS.map(([k, name]) => `<select data-kind="${k}" aria-label="${name}"></select>`).join("")}<a href="${new URL("gym/", import.meta.url).href}">Gym</a></div><div class="dev-on" aria-live="polite"></div>`;
  document.getElementById("chapters").before(bar);
  const input = bar.querySelector("input");
  input.oninput = () => { on.text = input.value.trim(); apply(); };
  // typing is only typing: none of the game's keys. Escape empties the search first, then leaves as usual
  bar.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && e.target === input && input.value) { input.value = on.text = ""; apply(); e.preventDefault(); } else if (e.key === "Escape") return;
    e.stopPropagation();
  });
  for (const s of bar.querySelectorAll("select")) s.onchange = () => { on[s.dataset.kind].add(s.value); apply(); };
}

function apply() {
  const shown = rows.filter(matches), ids = new Set(shown.map((r) => r.id));
  for (const b of document.querySelectorAll("#chapters .tc-lv")) b.hidden = !ids.has(b.dataset.id);
  for (const s of document.querySelectorAll("#chapters .tc-chapter")) s.hidden = !s.querySelector(".tc-lv:not([hidden])");
  // each list offers what the levels still showing have, and how many of them
  for (const [k, name] of KINDS) {
    const s = bar.querySelector(`[data-kind=${k}]`), n = {};
    for (const r of shown) for (const c of r[k]) if (!on[k].has(c)) n[c] = (n[c] ?? 0) + 1;
    s.replaceChildren(new Option(name, "", true, true), ...Object.keys(graph.CONCEPTS).filter((c) => n[c]).map((c) => new Option(`${c} (${n[c]})`, c)));
    s.options[0].disabled = true; s.disabled = s.options.length === 1;
  }
  const line = bar.querySelector(".dev-on"), any = on.text || KINDS.some(([k]) => on[k].size), count = document.createElement("span");
  count.textContent = shown.length ? `${shown.length} of ${rows.length} levels` : "No levels match";
  const chip = (label, title, run) => { const b = document.createElement("button"); b.className = "btn"; b.innerHTML = label; b.setAttribute("aria-label", title); b.onclick = () => { run(); apply(); }; return b; };
  line.replaceChildren(count, ...KINDS.flatMap(([k]) => [...on[k]].map((c) => chip(`${c}<b>×</b>`, `Remove ${c}`, () => on[k].delete(c)))));
  document.getElementById("chapters").classList.toggle("found", !!any);
  if (any) line.append(chip("Clear all", "Clear all", () => { on.text = bar.querySelector("input").value = ""; for (const [k] of KINDS) on[k].clear(); }));
}
