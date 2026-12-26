// Opens every jump link in the real game and checks it lands in the state it's named for.
// Serve the sketches folder first: node tools/check-moments.cjs [http://localhost:8943/lights-out/] [folder for pictures]
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8943/lights-out/', out = process.argv[3];
const want = {
  lights: g => !g.dark, dark: g => g.dark && !g.over, forgot: g => g.t > 15 && !g.over, steps: g => g.dark && g.figures.length > 0, tap: g => g.taps === 1,
  beam: g => g.player.inLight && g.guards[0].notice > .5, chase: g => !g.over && g.guards[0].mode === 'chase',
  shot: g => g.shots === 1 && !!g.flash, backup: g => g.shots === 2 && g.guards.length === 4,
  noticing: g => g.guards[0].notice > .2 && g.guards[0].mode === 'patrol', suspicious: g => g.guards[0].mode === 'check', hunting: g => g.guards[0].mode === 'chase', searching: g => g.guards[0].mode === 'search', calm: g => g.guards[0].gaveUp > g.t,
  arc: g => !g.guards[0].lamp && g.guards[0].notice > .25, arc2: g => !g.guards[0].lamp && g.guards[0].mode === 'check', voice: g => g.guards[2].mode === 'check', coin: g => g.coins[0].hits === 1, coin2: g => g.coins[0].still, struck: g => g.coins[0].hits === 1 && g.guards[2].mode === 'check',
  aiming: g => g.guards[0].aim > .7 && !g.guards[0].fired, laser: g => g.guards[0].aim > .8, closing: g => g.guards[0].aim > .6 && !g.guards[0].lamp, hurt: g => g.player.health === 40 && !g.over, wounded: g => g.player.health === 40 && !g.player.healing, healing: g => g.player.healing && g.player.health < 60, mended: g => g.player.health > 60 && g.player.health < 70,
  near: g => g.guards[2].near > .5 && g.figures.some(f => f.id === 1), stab: g => g.guards[2].near > .9,
  stunned: g => !g.guards[0].down && g.t - g.guards[0].stunnedAt < 2, clubbed: g => g.guards[2].down, charging: g => g.player.shotIn > 1 && g.player.shotIn < 4, silhouette: g => g.guards[1].shape && g.guards[0].lamp,
  mutter: g => g.guards[0].said.quiet > 0, talking: g => g.chat.on && g.chat.n === 2, cutoff: g => !g.chat.on && g.chat.broken, overheard: g => g.chat.on && g.chat.n === 2, hidden: g => lightsOutGame.marks.said.has(2),
  bodylit: g => g.guards[1].down && g.guards[0].lamp !== undefined && !g.guards[0].scared, bodyheard: g => g.figures.some(f => f.down), bodynear: g => g.guards[1].near > 0, found: g => g.guards[0].scared && g.guards[0].body === 1, stepped: g => g.guards[2].scared && g.guards[2].mode === 'search',
  scared: g => g.guards[0].scared && g.guards[0].mode === 'patrol', scaredsearch: g => g.guards[0].scared && g.guards[0].mode === 'search',
  close: g => g.figures.some(f => f.loud > .7), middle: g => g.figures.some(f => f.loud > .4 && f.loud < .6), far: g => g.figures.some(f => f.loud > .1 && f.loud < .3), down: g => g.guards[0].down && !g.flash && !g.over, case: g => g.hasCase && !g.over, crate: g => g.taps === 1,
  caught: g => g.over && !g.over.won, won: g => g.over && g.over.won,
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  let bad = 0; const fail = m => { bad++; console.log('FAIL', m); };
  p.on('pageerror', e => fail(e.message));
  await p.addInitScript(() => { window.manual = true; }); await p.goto(url); await p.waitForFunction(() => window.lightsOutGame);
  const names = await p.evaluate(() => lightsOutGame.moments);
  for (const n of new Set([...names, ...Object.keys(want)])) {
    if (!want[n] || !names.includes(n)) { fail(`${n}: ${want[n] ? 'the game has no such link' : 'this check says nothing about it'}`); continue; }
    const ok = await p.evaluate(([n, f]) => new Promise(r => { addEventListener('hashchange', () => { lightsOutGame.advance(0); r(!!(0, eval)(f)(lightsOutGame.g)); }, { once: true }); location.hash = n; }), [n, want[n].toString()]);
    ok ? console.log('ok', n) : fail(`${n}: wrong state`);
    if (out) await p.screenshot({ path: `${out}/${n}.png`, timeout: 120000 });
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
