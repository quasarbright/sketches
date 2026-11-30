// One place for the speed colors, so the road, the space-time card and the about diagrams
// all read the same way.
const css = getComputedStyle(document.documentElement);
const tok = (n, d) => css.getPropertyValue(n).trim() || d;
export const COLORS = {
  land: tok("--bg", "#ece6d8"),
  road: tok("--road", "#50565f"),
  stop: tok("--stop", "#e0574a"),
  slow: tok("--slow", "#f0b13a"),
  go: tok("--go", "#3f9e5a"),
  deer: "#9a6a43",
  danger: tok("--danger", "#c8463c"),
  text: tok("--text", "#2b2e33"),
  muted: tok("--muted", "#5f5b54"),
  panel2: tok("--panel-2", "#f2ede2"),
  mono: tok("--font-mono", "monospace"),
  ui: tok("--font-ui", "sans-serif"),
};
export function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const STOP = hexRgb(COLORS.stop), SLOW = hexRgb(COLORS.slow), GO = hexRgb(COLORS.go);

/** Red when stopped, yellow at 35% of the limit, green from 70% up (cruising traffic). */
export function speedRgb(v, vmax) {
  const f = vmax > 0 ? Math.min(1, v / vmax) : 0;
  return f < 0.35 ? mix(STOP, SLOW, f / 0.35) : mix(SLOW, GO, Math.min(1, (f - 0.35) / 0.35));
}
export const speedCss = (v, vmax) => `rgb(${speedRgb(v, vmax).join(",")})`;

/** The space-time card's background: the road, a shade darker. */
export const CARD_RGB = hexRgb(COLORS.road).map((v) => Math.round(v * 0.86));
export const DEER_RGB = hexRgb(COLORS.deer);
/** A car in the space-time picture: slow cars at full strength, fast ones faded into the card,
 *  so the jams stand out from the free-flowing traffic around them. */
export function cardRgb(v, vmax) {
  const f = vmax > 0 ? Math.min(1, v / vmax) : 0;
  return mix(CARD_RGB, speedRgb(v, vmax), 1 - 0.5 * f);
}

/** Backing pixels per CSS pixel for a sharp canvas, the same way as Mini KSP: iOS Chrome can load
 *  the page subtly zoomed out and report a lower devicePixelRatio (2.x instead of 3), and iOS
 *  restores an old pinch-zoom; either leaves a canvas soft. Media queries give the hardware ratio
 *  regardless of zoom, so never draw below that, and fold any page zoom into the density. */
export function screenDpr() {
  let hw = 1;
  for (const r of [4, 3, 2.5, 2, 1.5]) if (matchMedia(`(-webkit-min-device-pixel-ratio: ${r})`).matches) { hw = r; break; }
  return Math.min(Math.max(devicePixelRatio || 1, hw) * (visualViewport?.scale || 1), 4);
}
