/* cohesion.js — Mike's house style behavioral layer.
 * ES module. Import: <script type="module" src="/sketches/shared/cohesion.js"></script>
 * Also attaches a `cohesion` global for non-module pages.
 *
 * Provides:
 *   web components  <mike-footer> <about-modal> <openrouter-key>
 *   AI runtime      getOpenRouterKey / setOpenRouterKey / clearOpenRouterKey /
 *                   requireOpenRouterKey / openrouterChat
 *   helpers         isBackground() / onAboutModalToggle()
 *   tooltips        data-tooltip="Name (key): what it does" on any control (instant, styled)
 * Conventions handled automatically on load: ?api-key ingest+strip, ?background chrome-hiding.
 */

// The canonical "Mike Delmonaco" link points at the site root, not a fixed path,
// so it keeps working if root is ever repointed to something other than the portfolio.
const HOME_URL = "https://quasarbright.github.io/";
const KEY_STORAGE = "quasarbright:openrouter-key";
const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

/* ------------------------------------------------------------------ *
 * load-time conventions
 * ------------------------------------------------------------------ */

const params = new URLSearchParams(location.search);

export function isBackground() { return params.has("background"); }

// --app-h on <html>: the height that's really on screen. Chrome on a foldable iPhone can lay a page
// out taller than what's visible (100vh, and sometimes fixed layers, use the tall height until you
// rotate), so anything anchored to the bottom (the control bar, the footer) is placed from the top
// with --app-h instead. Full-window canvases should size themselves with appHeight().
const dvhProbe = Object.assign(document.createElement("div"), { style: "position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;width:0;height:100dvh" });
document.documentElement.append(dvhProbe);
export function appHeight() {
  const vv = window.visualViewport;
  return Math.round(Math.min(innerHeight, dvhProbe.offsetHeight || Infinity, vv ? vv.height * Math.max(1, vv.scale || 1) : Infinity));
}
let lastAppH = 0;
function syncAppHeight() {
  const h = appHeight();
  if (h === lastAppH) return;
  const first = !lastAppH;
  lastAppH = h;
  document.documentElement.style.setProperty("--app-h", h + "px");
  // the height can settle late with no resize event of its own; let the page's resize code re-fit
  if (!first) dispatchEvent(new Event("resize"));
}
syncAppHeight();
for (const t of ["resize", "orientationchange", "pageshow", "load"]) addEventListener(t, syncAppHeight);
window.visualViewport?.addEventListener("resize", syncAppHeight);
requestAnimationFrame(syncAppHeight); setTimeout(syncAppHeight, 300); setTimeout(syncAppHeight, 1200);

// ?api-key=… : store it, then strip from the URL (keep other params) so it
// doesn't linger in the address bar / history when sharing pre-keyed links.
(function ingestApiKey() {
  const k = params.get("api-key");
  if (!k) return;
  setOpenRouterKey(k);
  params.delete("api-key");
  const qs = params.toString();
  history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
})();

// ?background : mark the document so chrome (footer, panels) can hide itself.
if (isBackground()) document.documentElement.setAttribute("data-background", "");

/* ------------------------------------------------------------------ *
 * OpenRouter key storage (shared across all quasarbright.github.io projects)
 * ------------------------------------------------------------------ */

export function getOpenRouterKey() { return localStorage.getItem(KEY_STORAGE) || null; }
export function setOpenRouterKey(k) {
  if (k) localStorage.setItem(KEY_STORAGE, k.trim());
  document.dispatchEvent(new CustomEvent("openrouter-key-change", { detail: { key: getOpenRouterKey() } }));
}
export function clearOpenRouterKey() {
  localStorage.removeItem(KEY_STORAGE);
  document.dispatchEvent(new CustomEvent("openrouter-key-change", { detail: { key: null } }));
}

// Resolve once a key exists; if missing, pop a modal asking for it.
// First-time visitors are prompted once on their first project, then never again site-wide.
export function requireOpenRouterKey() {
  return new Promise((resolve) => {
    const existing = getOpenRouterKey();
    if (existing) return resolve(existing);
    let done = false;
    const { el, close } = openModal(`
      <h2 class="title" style="font-size:1.2rem;margin-bottom:12px">OpenRouter API key</h2>
      <openrouter-key></openrouter-key>
      <div class="btn-row" style="justify-content:flex-end;margin-top:14px">
        <button class="btn btn-primary" data-save>Save</button>
      </div>`, {
      className: "cohesion-keymodal",
      onClose: () => { if (!done) { done = true; resolve(getOpenRouterKey()); } },
    });
    el.querySelector("[data-save]").addEventListener("click", () => {
      const key = getOpenRouterKey();
      if (!key) return;
      done = true; close(); resolve(key);
    });
  });
}

/* ------------------------------------------------------------------ *
 * openrouterChat — the shared request wrapper.
 *   await openrouterChat({ model, messages })                  -> { content, raw }
 *   await openrouterChat({ model, messages, onToken: t=>… })   -> streams, returns final { content }
 * Injects auth + attribution headers, recovers from a bad key (401 -> reprompt -> retry once).
 * `model` and all other params stay caller-controlled (model is per-project).
 * ------------------------------------------------------------------ */

export async function openrouterChat(opts, _retried = false) {
  const { model, messages, onToken, signal, ...rest } = opts;
  const key = await requireOpenRouterKey();
  if (!key) throw new Error("An OpenRouter API key is required.");
  const res = await fetch(OPENROUTER_ENDPOINT, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`,
      "HTTP-Referer": HOME_URL,          // OpenRouter attribution
      "X-Title": document.title || "quasarbright",
    },
    body: JSON.stringify({ model, messages, stream: !!onToken, ...rest }),
  });

  if (res.status === 401) {
    clearOpenRouterKey();                      // bad/expired key
    if (_retried) throw new Error("OpenRouter rejected the API key.");
    return openrouterChat(opts, true);         // reprompt + retry once
  }
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${await res.text()}`);

  if (!onToken) {
    const raw = await res.json();
    return { content: raw.choices?.[0]?.message?.content ?? "", raw };
  }

  // streaming (SSE)
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let content = "", buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      const m = line.trim();
      if (!m.startsWith("data:")) continue;
      const data = m.slice(5).trim();
      if (data === "[DONE]") continue;
      try {
        const tok = JSON.parse(data).choices?.[0]?.delta?.content;
        if (tok) { content += tok; onToken(tok, content); }
      } catch { /* keep-alive / partial frame */ }
    }
  }
  return { content };
}

/* ------------------------------------------------------------------ *
 * openModal — shared modal shell. Every modal gets an X (top-right),
 * Esc-to-close, and backdrop-click-to-close.
 *   const { el, close } = openModal(html, { className, onClose });
 * `el` is the content container (query it to wire buttons / render math).
 *
 * Also dispatches `cohesion-modal-open` / `cohesion-modal-close` on `document`
 * (detail: { className, el }) — content inside a modal only exists in the DOM
 * while it's open, so a live/animated diagram needs these to start its own
 * rAF loop on open and cancel it on close rather than assuming it can run
 * continuously. See onAboutModalToggle() for the about-modal-specific case.
 * ------------------------------------------------------------------ */
export function openModal(html, { className = "", onClose } = {}) {
  const back = document.createElement("div");
  back.className = "cohesion-modal-backdrop";
  back.innerHTML =
    `<div class="panel cohesion-modal ${className}">` +
      `<button class="cohesion-modal-close" aria-label="Close" title="Close">&times;</button>` +
      `<div class="cohesion-modal-content">${html}</div>` +
    `</div>`;
  const contentEl = back.querySelector(".cohesion-modal-content");
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    back.remove();
    document.removeEventListener("keydown", onKey);
    document.dispatchEvent(new CustomEvent("cohesion-modal-close", { detail: { className } }));
    onClose && onClose();
  };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  back.querySelector(".cohesion-modal-close").addEventListener("click", close);
  back.addEventListener("click", (e) => { if (e.target === back) close(); });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(back);
  document.dispatchEvent(new CustomEvent("cohesion-modal-open", { detail: { className, el: contentEl } }));
  return { el: contentEl, backdrop: back, close };
}

/* ------------------------------------------------------------------ *
 * onAboutModalToggle(onOpen, onClose) — start/stop a live diagram's rAF
 * loop exactly while an <about-modal> is open. onOpen receives the modal's
 * content element (queryable for your diagram's DOM); onClose takes nothing.
 *   const stop = () => cancelAnimationFrame(raf);
 *   cohesion.onAboutModalToggle((el) => { raf = requestAnimationFrame(tick); }, stop);
 * Safe to call before the module has finished loading (it's just
 * addEventListener), so classic scripts can call this at top level.
 * ------------------------------------------------------------------ */
export function onAboutModalToggle(onOpen, onClose) {
  document.addEventListener("cohesion-modal-open", (e) => {
    if (e.detail.className?.includes("cohesion-about")) onOpen(e.detail.el);
  });
  document.addEventListener("cohesion-modal-close", (e) => {
    if (e.detail.className?.includes("cohesion-about")) onClose();
  });
}

/* ------------------------------------------------------------------ *
 * web components
 * ------------------------------------------------------------------ */

// <control-panel title="Controls" floating collapsed>  slotted children = the controls
//   floating   → fixed top-right, semitransparent + blurred (for over a canvas)
//   collapsed  → start collapsed (floating panels also start collapsed on phones, and collapse
//                when the screen shrinks)
// Header click toggles collapse. Hidden under ?background.
class ControlPanel extends HTMLElement {
  connectedCallback() {
    if (this._init) return; this._init = true;
    if (isBackground()) { this.remove(); return; }
    const title = this.getAttribute("title") || "Controls";
    const body = document.createElement("div");
    body.className = "panel-body";
    while (this.firstChild) body.appendChild(this.firstChild);
    const header = document.createElement("div");
    header.className = "panel-header";
    header.innerHTML = `<span class="panel-title"></span><span class="panel-toggle">&#9662;</span>`;
    header.querySelector(".panel-title").textContent = title;
    this.classList.add("control-panel");
    if (this.hasAttribute("floating")) this.classList.add("floating");
    this.append(header, body);
    header.addEventListener("click", () => this.toggleAttribute("collapsed"));
    // A floating panel over the subject starts collapsed on a phone, and folds itself up when the
    // screen gets small (a foldable folding, a phone turning to landscape) so it doesn't bury it.
    if (this.classList.contains("floating")) {
      const small = matchMedia("(max-width: 700px), (max-height: 600px) and (pointer: coarse)");
      if (small.matches) this.setAttribute("collapsed", "");
      small.addEventListener("change", (e) => { if (e.matches) this.setAttribute("collapsed", ""); });
    }
  }
}

// <mike-footer>            normal footer at the bottom of content
// <mike-footer overlay>    subtle bottom-pinned overlay for fullscreen/canvas pages
// Hidden automatically under ?background.
class MikeFooter extends HTMLElement {
  connectedCallback() {
    if (isBackground()) { this.remove(); return; }
    const overlay = this.hasAttribute("overlay");
    this.innerHTML =
      `Made with <span style="color:var(--danger)">&hearts;</span> by ` +
      `<a href="${HOME_URL}">Mike Delmonaco</a>`;
    Object.assign(this.style, {
      display: "block", textAlign: "center", color: "var(--muted)",
      fontSize: ".85rem", padding: "16px",
    });
    if (overlay) Object.assign(this.style, {
      position: "fixed", left: "0", right: "0", top: "var(--app-h, 100dvh)", transform: "translateY(-100%)", zIndex: "4",
      pointerEvents: "none", padding: "8px", opacity: ".7",
    });
    // keep the link clickable even when the overlay ignores pointer events
    const a = this.querySelector("a");
    if (overlay && a) a.style.pointerEvents = "auto";
  }
}

// <about-modal label="about">   slotted children = the about content (prose + math)
// Renders a trigger button; opens a dimmed dialog. KaTeX is loaded lazily for $…$ math.
class AboutModal extends HTMLElement {
  connectedCallback() {
    // moving it (a <control-panel> moves its children into its body) connects it again
    if (this._init) return; this._init = true;
    const label = this.getAttribute("label") || "about";
    const content = this.innerHTML;
    this.innerHTML = "";
    const btn = document.createElement("button");
    btn.className = "btn"; btn.textContent = label;
    btn.addEventListener("click", () => this._open(content));
    this.appendChild(btn);
    if (isBackground()) btn.style.display = "none";
  }
  _open(content) {
    const { el } = openModal(content, { className: "cohesion-about" });
    renderMath(el);
  }
}

// <openrouter-key>   the standard shared key field (password + helper + Remove)
class OpenRouterKey extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <label class="muted" style="display:block;margin-bottom:6px">OpenRouter API key</label>
      <input type="password" autocomplete="off" placeholder="sk-or-…" />
      <p class="muted" style="font-size:.8rem;margin:.5em 0">
        Stored only in your browser — never sent anywhere except OpenRouter.
        Create one at <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">openrouter.ai/keys</a>.
      </p>
      <button class="btn btn-danger" type="button" data-remove>Remove</button>`;
    const input = this.querySelector("input");
    const remove = this.querySelector("[data-remove]");
    const sync = () => {
      const k = getOpenRouterKey();
      input.value = k || "";
      remove.style.display = k ? "" : "none";
    };
    input.addEventListener("change", () => setOpenRouterKey(input.value));
    input.addEventListener("blur", () => setOpenRouterKey(input.value));
    remove.addEventListener("click", () => { clearOpenRouterKey(); sync(); });
    document.addEventListener("openrouter-key-change", sync);
    sync();
  }
}

customElements.define("mike-footer", MikeFooter);
customElements.define("about-modal", AboutModal);
customElements.define("openrouter-key", OpenRouterKey);
customElements.define("control-panel", ControlPanel);

/* ------------------------------------------------------------------ *
 * instant tooltips
 * Any element with data-tooltip="Name (key): what it does" shows a styled tip the moment the
 * pointer is over it (the native title tip waits about a second). The name is bold, each key
 * becomes a <kbd> chip ("[ and ]" makes two), and the text after the colon goes underneath.
 * "(key)" and ": …" are both optional. Tips sit to the right of .tool-rail buttons and above
 * everything else (below if there's no room, or inside data-tips="below"). Mouse and keyboard focus only; touch has no hover.
 * ------------------------------------------------------------------ */
let tipEl = null, tipTarget = null;
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function showTip(el) {
  if (!tipEl) {
    tipEl = document.createElement("div");
    tipEl.className = "cohesion-tip";
    tipEl.setAttribute("role", "tooltip");
    document.body.appendChild(tipEl);
  }
  tipTarget = el;
  const text = el.dataset.tooltip;
  const m = text.match(/^([^:(]+?)(?: \((.+?)\))?(?:: (.+))?$/s);
  const [name, keys, desc] = m ? [m[1], m[2], m[3]] : [text, null, null];
  const head = document.createElement("div");
  head.className = "cohesion-tip-head";
  head.append(capitalize(name));
  if (keys) for (const k of keys.split(" and ")) {
    const kbd = document.createElement("kbd");
    kbd.textContent = k;
    head.append(kbd);
  }
  tipEl.replaceChildren(head);
  if (desc) {
    const d = document.createElement("div");
    d.textContent = capitalize(desc);
    tipEl.append(d);
  }
  tipEl.hidden = false;
  const r = el.getBoundingClientRect(), t = tipEl.getBoundingClientRect();
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  let x, y;
  if (el.closest(".tool-rail") && r.right + 10 + t.width <= vw - 8) {
    x = r.right + 10; y = r.top + r.height / 2 - t.height / 2;
  } else {
    x = r.left + r.width / 2 - t.width / 2;
    y = r.top - t.height - 8 >= 8 && !el.closest('[data-tips="below"]') ? r.top - t.height - 8 : r.bottom + 8;
  }
  tipEl.style.left = Math.max(8, Math.min(vw - t.width - 8, x)) + "px";
  tipEl.style.top = Math.max(8, Math.min(vh - t.height - 8, y)) + "px";
}
function hideTip() {
  tipTarget = null;
  if (tipEl) tipEl.hidden = true;
}
document.addEventListener("pointerover", (e) => {
  if (e.pointerType === "touch") return;
  const el = e.target.closest?.("[data-tooltip]");
  if (el && el !== tipTarget) showTip(el);
  else if (!el && tipTarget) hideTip();
});
document.documentElement.addEventListener("pointerleave", hideTip);
document.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") hideTip(); });
document.addEventListener("focusin", (e) => {
  const el = e.target.closest?.("[data-tooltip]");
  if (el && e.target.matches(":focus-visible")) showTip(el);
});
document.addEventListener("focusout", hideTip);
document.addEventListener("cohesion-modal-open", hideTip);
// Re-read the current tip after its text changes (e.g. a play button that becomes pause).
new MutationObserver(() => {
  if (!tipTarget) return;
  if (!tipTarget.isConnected || !tipTarget.dataset.tooltip) hideTip();
  else showTip(tipTarget);
}).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["data-tooltip"] });

/* ------------------------------------------------------------------ *
 * KaTeX lazy-loader (for about-modal math)
 * ------------------------------------------------------------------ */
let katexPromise = null;
function loadKatex() {
  if (katexPromise) return katexPromise;
  katexPromise = new Promise((resolve) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://cdn.jsdelivr.net/npm/katex@0.16/dist/katex.min.css";
    document.head.appendChild(css);
    const s1 = document.createElement("script");
    s1.src = "https://cdn.jsdelivr.net/npm/katex@0.16/dist/katex.min.js";
    s1.onload = () => {
      const s2 = document.createElement("script");
      s2.src = "https://cdn.jsdelivr.net/npm/katex@0.16/dist/contrib/auto-render.min.js";
      s2.onload = resolve;
      document.head.appendChild(s2);
    };
    document.head.appendChild(s1);
  });
  return katexPromise;
}
function renderMath(el) {
  if (!el || !/[\$\\]/.test(el.textContent)) return; // no math, skip
  loadKatex().then(() => window.renderMathInElement?.(el, {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "$", right: "$", display: false },
      { left: "\\(", right: "\\)", display: false },
      { left: "\\[", right: "\\]", display: true },
    ],
    throwOnError: false,
  }));
}

/* ------------------------------------------------------------------ *
 * modal styling (injected so projects don't have to copy it)
 * ------------------------------------------------------------------ */
const style = document.createElement("style");
style.textContent = `
  .cohesion-modal-backdrop {
    position: fixed; inset: 0; z-index: 50; display: grid; place-items: center;
    background: rgba(6,7,12,.7); padding: 20px;
  }
  .cohesion-modal {
    position: relative; max-height: 85vh; overflow: hidden;
    box-shadow: var(--shadow); padding: 0;
    display: flex; flex-direction: column;
  }
  .cohesion-modal-content {
    overflow-y: auto; min-height: 0;
    padding: 16px; padding-right: 40px;
  }
  .cohesion-modal-close {
    position: absolute; top: 8px; right: 10px; z-index: 1;
    background: none; border: none; cursor: pointer;
    color: var(--muted); font-size: 1.5rem; line-height: 1; padding: 4px 8px;
    border-radius: var(--radius-sm);
  }
  .cohesion-modal-close:hover { color: var(--text); background: var(--panel-2); }
  .cohesion-about { max-width: 720px; }
  .cohesion-about .section-label { margin-top: 1.25em; }
`;
document.head.appendChild(style);

/* ------------------------------------------------------------------ *
 * non-module convenience global
 * ------------------------------------------------------------------ */
const cohesion = {
  isBackground, openModal, onAboutModalToggle, getOpenRouterKey, setOpenRouterKey,
  clearOpenRouterKey, requireOpenRouterKey, openrouterChat,
};
if (typeof window !== "undefined") window.cohesion = cohesion;
export default cohesion;
