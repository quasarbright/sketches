// How two rooms at once first appears (Mike): one room, it shakes, a second lies over it with both of them see-through,
// and they slide apart and turn solid. It plays when you open the first level with two rooms, and a press ends it.
// Robots never fade anywhere else.
import { half } from "./art.js?v=1798070646";
const SHOW = 750, SHAKE = 650, JOIN = 260, HOLD = 420, PART = 800;
const between = (t, from, len) => Math.max(0, Math.min(1, (t - from) / len)), ease = (k) => k * k * (3 - 2 * k);
export const SPLIT_MS = SHOW + SHAKE + JOIN + HOLD + PART, APART = SHOW + SHAKE + JOIN + HOLD;
// at ms into it: how far apart the rooms are (0 on top of each other, 1 in place), how solid each is, how hard it shakes
export function splitAt(ms) {
  const over = ease(between(ms, SHOW + SHAKE, JOIN)), apart = ease(between(ms, APART, PART)), solid = ease(between(ms, APART + PART * .35, PART * .65));
  return { apart, alpha: [1 - .45 * over * (1 - solid), over * (.55 + .45 * solid)], shake: ease(between(ms, SHOW, SHAKE)) * (1 - ease(between(ms, SHOW + SHAKE, JOIN + HOLD * .5))) };
}
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let pics = null;
// each room with everything in it, as one flat picture, so what's inside doesn't show through itself
function picture(L, n, s, dpr, board) {
  const w = L.w / 2 * s, h = L.h * s, cv = document.createElement("canvas"); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); half(c, L, n, s, 0, 0);
  c.drawImage(board, n * board.width / 2, 0, board.width / 2, board.height, 0, 0, w, h); return cv;
}
// draws it at `ms` over the whole window. board: the board's canvas, already drawn; r: where it is on the page
export function drawSplit(cv, L, s, board, r, ms, outside) {
  const dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const key = [s, dpr, outside].join(); if (pics?.L !== L || pics.key !== key) pics = { L, key, all: [0, 1].map((n) => picture(L, n, s, dpr, board)) };
  const c = cv.getContext("2d"), q = splitAt(ms), w = L.w / 2 * s, h = L.h * s; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; c.fillStyle = outside; c.fillRect(0, 0, W, H);
  const a = calm.matches ? 0 : q.shake * s * .09, dx = Math.sin(ms * .083) * a, dy = Math.sin(ms * .061 + 1) * a * .6;
  for (const n of [0, 1]) { if (!q.alpha[n]) continue; c.globalAlpha = q.alpha[n]; c.drawImage(pics.all[n], r.left + w / 2 + (n ? 1 : -1) * q.apart * w / 2 + dx, r.top + dy, w, h); }
}
export const forget = () => { pics = null; };
