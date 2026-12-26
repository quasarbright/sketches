// The signs over guards that say what they're up to, the arcs around the crosshair for guards you're not looking at,
// and the arcs along the screen edge for sounds from out of view. A guard's mark is in one of those places at a time.
import { aimFor, clear, gunOf, lampOf, stateOf, stunned, turnTo, yawTo } from './rules.mjs';

const YELLOW = '#ffd27a', RED = '#ff6a55', GRAY = '#b9c8d6';
export const COLORS = { noticing: '#fff', suspicious: YELLOW, hunting: RED, searching: YELLOW, calm: GRAY, stunned: '#fff' };
// Drawn twice, first thick and dark, so they read against a flashlight's glare. 40 units across, middle at 0.
const twice = (color, w, d) => [['#05080e', w + 5], [color, w]].map(([c, w]) => `<g fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</g>`).join('');
const GLYPHS = {
  noticing: '',
  suspicious: twice(YELLOW, 3.4, '<path d="M-4.2 -3.6A4.3 4.3 0 1 1 1.6 .4Q0 1.1 0 3.4M0 7.9V8"/>'),
  hunting: twice(RED, 6, '<path d="M0 -13V3M0 13V13.1"/>'),
  searching: twice(YELLOW, 4, '<circle cx="-3" cy="-3" r="9"/><path d="M4 4L13 13"/>'),
  calm: twice(GRAY, 6.5, '<path d="M-11 0V.1M0 0V.1M11 0V.1"/>'),
};
// three stars going around, in a ring that runs out as they come to
const STAR = [...Array(10)].map((_, i) => { const r = i % 2 ? 2.2 : 5.2, a = i * Math.PI / 5; return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`; }).join('L');
GLYPHS.stunned = `<g class="stars">${[0, 120, 240].map(a => `<path transform="rotate(${a}) translate(0 -7.6)" d="M${STAR}Z" fill="${YELLOW}" stroke="#05080e" stroke-width="2.4" paint-order="stroke" stroke-linejoin="round"/>`).join('')}</g>`;
const RINGED = ['noticing', 'suspicious', 'stunned'];
const ring = color => `<circle r="15.5" fill="none" stroke="#05080e" stroke-width="8"/><circle r="15.5" fill="none" stroke="${color}" stroke-opacity=".3" stroke-width="3.6"/><circle class="full" r="15.5" fill="none" stroke="${color}" stroke-width="3.6" pathLength="1" transform="rotate(-90)"/>`;
const DROP = '<path d="M0 -9.5C3.4 -4.6 6 -1.4 6 2.6A6 6 0 0 1 -6 2.6C-6 -1.4 -3.4 -4.6 0 -9.5Z" fill="#9fd4ff" stroke="#05080e" stroke-width="3" paint-order="stroke" stroke-linejoin="round"/>';
// a scared guard has a drop beside the usual sign, or by itself
const mark = (state, scared) => (RINGED.includes(state) ? ring(COLORS[state]) : '') + (GLYPHS[state] ?? '') + (scared ? `<g transform="translate(${state ? 29 : 0} 0)">${DROP}</g>` : '');
const fill = (el, n) => el?.setAttribute('stroke-dasharray', `${n} 2`);
const svg = (box, inner) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', box); s.innerHTML = inner; return s; };

const eyeOf = g => ({ x: g.player.x, y: g.player.y + g.player.eye, z: g.player.z });
export class Marks {
  constructor(view, over, arcs, edge) { Object.assign(this, { view, over, arcs, edge }); this.reset(); }
  reset() { for (const el of [this.over, this.arcs, this.edge]) el.replaceChildren(); this.marks = new Map(); this.around = new Map(); this.said = new Map(); this.wedges = []; }
  inView(g, o) { const c = this.view.camera; return Math.abs(turnTo(g.player.yaw, yawTo(g.player, o))) < Math.atan(Math.tan(c.fov * Math.PI / 360) * c.aspect) * .97; }

  // Where a guard's mark goes: on them or their flashlight if you can see either, or else on their newest ghost.
  seat(g, q) {
    const spot = (o, high = 2.25) => { if (!this.inView(g, o)) return null; const s = this.view.project(o.x, g.level.floorAt(o.x, o.z) + high, o.z); return s && s.x > 14 && s.x < innerWidth - 14 && s.y < innerHeight ? { x: s.x, y: Math.max(86, s.y), d: Math.hypot(o.x - g.player.x, o.z - g.player.z) } : null; };
    if (q.down || q.gone) return null;
    // you know where you left them
    const dazed = stunned(g, q); if (dazed) { const s = spot(q, 1.95); return s && { ...s, state: 'stunned', notice: dazed, scared: q.scared, alpha: 1 }; }
    if (q.seen || q.lamp) { const s = spot(q.seen ? q : lampOf(g, q)); return s && { ...s, state: stateOf(g, q), notice: q.notice, scared: q.scared, alpha: 1 }; }
    // their gun's red glint shows where they are
    if (q.aim > 0 && clear(g.level, eyeOf(g), gunOf(g, q))) { const s = spot(q); if (s) return { ...s, state: stateOf(g, q), notice: q.notice, scared: q.scared, alpha: 1 }; }
    // a ghost is old news, so while they're noticing you the arc says it instead
    if (q.notice > 0) return null;
    let f = null; for (const o of g.figures) if (o.id === q.id && o.loud > .04 && (!f || o.t > f.t)) f = o;
    const s = f && spot(f); return s && { ...s, state: f.state, notice: f.notice, scared: f.scared, alpha: Math.min(1, (1 - (g.t - f.t) / f.last) / .5) };
  }
  // someone talking behind something, heard but not drawn: the words and their sign, where they came from
  spoke(g, q) { const s = this.said.get(q.id); if (q.down || !s || g.t > s.until || !this.inView(g, s)) return null; const at = this.view.project(s.x, g.level.floorAt(s.x, s.z) + 2.25, s.z); return at && at.x > 14 && at.x < innerWidth - 14 && at.y < innerHeight ? { x: at.x, y: Math.max(86, at.y), d: Math.hypot(s.x - g.player.x, s.z - g.player.z), state: stateOf(g, q), notice: q.notice, scared: q.scared, alpha: 1 } : null; }
  hear(g, e) {
    if (e.by == null || e.loud <= .02) return;
    if (e.text && e.loud > .04) this.said.set(e.by, { text: e.text, at: g.t, until: g.t + 1.5, x: e.x, y: e.y, z: e.z });
    if (!this.inView(g, e)) this.beside(g, e);
  }
  // Someone stopped talking partway through a line.
  cutoff(g, id) {
    const s = this.said.get(id); if (!s || g.t > s.until) return;
    s.text = s.text.slice(0, Math.max(3, Math.round(s.text.length * Math.min(.7, (g.t - s.at) / .9)))).trimEnd() + '–'; s.until = g.t + 1; const t = this.voice(id)?.querySelector('text'); if (t) t.textContent = s.text;
  }
  // A sound from out of view shows as a white arc along that edge of the screen, shorter and thinner the fainter it is.
  beside(g, e) {
    const off = turnTo(g.player.yaw, yawTo(g.player, e)), W = innerWidth, H = innerHeight, a = .07 + .16 * e.loud, w = W / 2 - 10, h = H / 2 - 10, at = (t, k = 0) => [(w - k) * Math.sin(t), -(h - k) * Math.cos(t)], pt = t => at(t).map(v => v.toFixed(1)).join(' ');
    let words = '', place; if (e.text) { const [x, y0] = at(-off, 46), s = Math.sign(x) || 1; let y = Math.max(-H / 2 + 110, Math.min(H / 2 - 160, y0));
      this.voice(e.by)?.remove(); for (const o of this.edge.querySelectorAll('.voice')) if (Math.sign(o.dataset.x) === s && Math.abs(o.dataset.y - y) < 40) y = o.dataset.y - 40;
      place = { x: s, y }; words = `<g transform="translate(${x} ${y})">${mark(e.state, e.scared)}</g><text x="${x - s * (e.state ? e.scared && s < 0 ? 48 : 28 : e.scared ? 16 : 0)}" y="${y + 6}" text-anchor="${s > 0 ? 'end' : 'start'}">${e.text}</text>`; }
    const s = svg(`${-W / 2} ${-H / 2} ${W} ${H}`, `<path d="M${pt(-off - a)} A${w} ${h} 0 0 1 ${pt(-off + a)}" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="${3 + 6 * e.loud}" stroke-opacity="${.3 + .6 * e.loud}"/>${words}`);
    if (e.text) { s.classList.add('voice'); Object.assign(s.dataset, place); fill(s.querySelector('.full'), g.guards.find(q => q.id === e.by)?.notice ?? 0); s.dataset.by = e.by; }
    s.onanimationend = () => s.remove(); this.edge.append(s);
  }
  voice(id) { return this.edge.querySelector(`[data-by="${id}"]`); }
  draw(g) {
    const seats = g.guards.map(q => [q, g.dark && !g.over ? this.seat(g, q) ?? this.spoke(g, q) : null]), taken = [];
    // nearest first; one that would cover a nearer guard's mark or words goes above it
    for (const [q, s] of seats.sort((a, b) => (a[1]?.d ?? 99) - (b[1]?.d ?? 99))) {
      const said = this.said.get(q.id), talking = said && g.t < said.until, shown = s && (s.state || s.scared || talking);
      if (shown) {
        const wide = (talking ? 34 + said.text.length * 8.5 : 22) + (s.scared && s.state ? 24 : 0); s.left = s.x + wide > innerWidth - 12;
        const x0 = s.x - (s.left ? wide : 22), x1 = s.x + (s.left ? 22 : wide);
        for (const t of [...taken].sort((a, b) => b.y - a.y)) if (x0 < t.x1 && x1 > t.x0 && Math.abs(s.y - t.y) < 44) s.y = t.y - 44;
        if (s.y < 86) { s.y = 86; for (const t of [...taken].sort((a, b) => a.y - b.y)) if (x0 < t.x1 && x1 > t.x0 && Math.abs(s.y - t.y) < 44) s.y = t.y + 44; }
        taken.push({ x0, x1, y: s.y });
      }
      this.place(g, q, shown ? s : null); this.arc(g, q, !s && g.dark && !g.over && !q.down && !stunned(g, q) ? q.notice : 0);
    }
    this.wedges = this.wedges.filter(w => { w.el.style.transform = `rotate(${-turnTo(g.player.yaw, yawTo(g.player, w))}rad)`; if (g.t < w.until && !g.over) return true; w.el.remove(); return false; });
  }
  // where a bullet that hit you came from
  hurt(g, e) { const el = svg('-200 -200 400 400', '<path d="M-26 -140L0 -176L26 -140Q0 -148 -26 -140Z" fill="#ff3b28" stroke="#05080e" stroke-width="3" stroke-linejoin="round"/>'); el.classList.add('wedge'); this.arcs.append(el); this.wedges.push({ x: e.x, z: e.z, until: g.t + 1.5, el }); }
  place(g, q, s) {
    let m = this.marks.get(q.id); if (!s) { m?.el.remove(); this.marks.delete(q.id); return; }
    this.voice(q.id)?.remove();      // you turned, so it isn't at the edge anymore
    if (!m || m.state !== s.state || m.scared !== !!s.scared) { m?.el.remove(); const el = document.createElement('div'); el.className = 'mark'; el.dataset.state = s.state; el.append(svg('-20 -20 40 40', mark(s.state, s.scared)), document.createElement('b')); this.over.append(el); this.marks.set(q.id, m = { el, state: s.state, scared: !!s.scared }); }
    const size = Math.max(28, Math.min(36, 230 / s.d)) * (['hunting', 'stunned'].includes(s.state) ? 4 / 3 : 1), said = this.said.get(q.id), [pic, words] = m.el.children; words.textContent = said && g.t < said.until ? said.text : '';
    m.el.style.transform = `translate(${s.x}px,${s.y}px)`; m.el.style.opacity = s.alpha; pic.style.width = pic.style.height = size + 'px'; const drop = s.scared && s.state && !s.left ? size * .6 : 0, gap = (!s.state ? s.scared ? size * .15 + 8 : 0 : s.state === 'hunting' ? 16 : size / 2 + 6) + drop + 'px'; m.el.classList.toggle('plain', !s.state && !s.scared); m.el.style.opacity = words.textContent ? Math.max(.75, s.alpha) : s.alpha; words.style.left = s.left ? 'auto' : gap; words.style.right = s.left ? gap : 'auto';
    fill(m.el.querySelector('.full'), s.notice); m.el.querySelector('.stars')?.setAttribute('transform', `rotate(${g.t * 200 % 360})`);
  }
  // Someone you're not looking at can see you: an arc by the crosshair points at them and fills up.
  arc(g, q, n) {
    let a = this.around.get(q.id); if (!n) { a?.el.remove(); this.around.delete(q.id); return; }
    const state = stateOf(g, q), ARC = 'M-34 -84A91 91 0 0 1 34 -84', c = COLORS[state];
    if (!a || a.state !== state) { a?.el.remove(); const el = svg('-140 -140 280 280', `<g fill="none" stroke-linecap="round"><path d="${ARC}" stroke="#05080e" stroke-opacity=".75" stroke-width="13"/><path d="${ARC}" stroke="${c}" stroke-opacity=".3" stroke-width="7"/><path class="full" d="${ARC}" pathLength="1" stroke="${c}" stroke-width="7"/></g><g class="sign">${GLYPHS[state]}</g>`); this.arcs.append(el); this.around.set(q.id, a = { el, state }); }
    const turned = -turnTo(g.player.yaw, yawTo(g.player, q)), full = a.el.querySelector('.full'); a.el.style.transform = `rotate(${turned}rad)`;
    // aiming at you: the arc closes to a point as the shot gets near
    if (q.aim > 0) n = Math.max(.02, 1 - q.aim / aimFor(q));
    full.setAttribute('stroke-dasharray', `${n} 2`); full.setAttribute('stroke-dashoffset', (n - 1) / 2); const sign = a.el.querySelector('.sign'); sign.style.display = this.voice(q.id) ? 'none' : ''; sign.setAttribute('transform', `translate(0 -117) rotate(${-turned * 180 / Math.PI})`);
  }
}
