// Tells a mouse wheel from two fingers on a trackpad. Browsers report both as the same "wheel"
// event, so this goes by the numbers in it.
//   { does: "zoom", by }        multiply the camera's distance by this
//   { does: "orbit"|"pan", x, y }   how far the fingers went, in pixels
const clamp = (v, m) => Math.min(m, Math.max(-m, v));

function isPad(e) {
  if (e.deltaMode) return false;                 // counted in lines, so it's a wheel
  if (e.deltaX && e.deltaY) return true;         // only fingers move diagonally
  const d = e.deltaY || e.deltaX, w = e.deltaY ? e.wheelDeltaY : e.wheelDeltaX;
  if (!w) return !Number.isInteger(d / 100);
  // a wheel turns in notches of 120, and a trackpad reports 3 for every pixel
  return Math.abs(w + 3 * d) < 1 || w % 120 !== 0;
}

export class Wheel {
  constructor() { this.last = -Infinity; this.pad = false; }
  read(e, now) {
    // a pinch arrives as a wheel event with Ctrl "held"
    if (e.ctrlKey) return { does: "zoom", by: Math.exp(clamp(e.deltaY * 0.01, 0.13)) };
    if (!e.deltaX && !e.deltaY) return null;
    // decided once per swipe, so it can't turn into a zoom halfway, or in its slow tail
    if (now - this.last > 200) this.pad = isPad(e);
    this.last = now;
    if (this.pad) return { does: e.shiftKey ? "pan" : "orbit", x: clamp(-e.deltaX, 80), y: clamp(-e.deltaY, 80) };
    const w = e.deltaY ? e.wheelDeltaY : e.wheelDeltaX, d = e.deltaY || e.deltaX;
    const notches = w ? -w / 120 : e.deltaMode ? d / 3 : d / 100;
    return { does: "zoom", by: Math.exp(clamp(notches, 1.5) * 0.13) };
  }
}
