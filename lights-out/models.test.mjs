// The shapes, checked without drawing them: a face wound the wrong way is a hole you can see through.
import { test } from 'node:test';
import assert from 'node:assert';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, at, next) => next(name === 'three' ? new URL('./vendor/three.module.min.js', import.meta.url).href : name, at) });
const { Sculpt } = await import('./models/sculpt.mjs'), props = await import('./models/props.mjs');
let holes = 0; const solid = Sculpt.prototype.solid;
Sculpt.prototype.solid = function (quads, tris = []) {
  const sides = new Set(); for (const f of [...quads, ...tris]) f.slice(0, -1).forEach((a, i, v) => { const k = `${a}>${v[(i + 1) % v.length]}`; if (sides.has(k)) holes++; sides.add(k); });
  return solid.call(this, quads, tris);
};
const { crate, barrel, column, beam, stand, door, cabinet, lever, lamp, loot, windows, gate, pipes, shelf } = props;
const all = { crate: S => crate(S, 1.15, 0, 3), 'tall crate': S => crate(S, .96, 1, 4), barrel: S => barrel(S, 1), column: S => column(S, 6, 0x111111, 0x222222), beam: S => beam(S, 20, 6, 0, 0x111111), stand, door, cabinet, lever, lamp, loot, windows: S => windows(S, 3, 3, 5), gate, pipes: S => pipes(S, 9, 28, 3, 21), shelf };
for (const [name, build] of Object.entries(all)) test(`the ${name} has no see-through faces`, () => { holes = 0; build(new Sculpt()); assert.equal(holes, 0); });
test('the hands, gun, knife and guard have no see-through faces', async () => { holes = 0; await import('./models/hands.mjs'); const { Guard } = await import('./models/guard.mjs'); new Guard([new (await import('three')).MeshBasicMaterial()]); assert.equal(holes, 0); });
test('the page loads the game and every file of it', async () => { const { readFileSync } = await import('node:fs'), page = readFileSync(new URL('./index.html', import.meta.url), 'utf8'); for (const f of ['src="main.mjs?v=', './models/props.mjs?v=', './marks.mjs?v=']) assert.ok(page.includes(f), f); });

test('the melee swing draws back first, lands on the crosshair at the hit, and never jumps', async () => {
  const THREE = await import('three'), { Hands, SWING } = await import('./models/hands.mjs'), M = () => new THREE.MeshBasicMaterial(), H = new Hands({ solid: M(), glow: M() });
  const butt = s => { H.pose({ swing: s, t: 99 }); H.updateMatrixWorld(true); return new THREE.Vector3(0, -.1, .018).applyMatrix4(H.right.matrixWorld); };
  const hit = butt(SWING.hit), drawn = butt(SWING.back); assert.ok(Math.abs(hit.x) < .04 && Math.abs(hit.y) < .04, 'off the crosshair'); assert.ok(drawn.distanceTo(hit) > .2, 'no windup');
  for (let s = 0, last = butt(0); s < SWING.end + .1; s += 1 / 240) { const now = butt(s); assert.ok(now.distanceTo(last) < .04, `jumps at ${s.toFixed(2)}`); last = now; }
});
