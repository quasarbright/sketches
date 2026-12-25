// Stamps every script's link with a hash of the game's code, so a browser never mixes an old copy of one file with new ones.
// Run it before each push: node tools/stamp.mjs   (a test fails if you forget)
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const at = f => new URL('../' + f, import.meta.url), FILES = ['main.mjs', 'rules.mjs', 'level.mjs', 'view.mjs', 'world.mjs', 'audio.mjs', 'marks.mjs', 'models/sculpt.mjs', 'models/guard.mjs', 'models/hands.mjs', 'models/coilgun.mjs', 'models/props.mjs'];
export const stamp = html => {
  const v = createHash('sha256').update(FILES.map(f => readFileSync(at(f))).join('\0') + html.replace(/data-v="\w*"/, '').replace(/\?v=\w+/g, '').replace(/(<script type="importmap">)[^<]*/, '')).digest('hex').slice(0, 8);
  return html.replace(/data-v="\w*"/, `data-v="${v}"`).replace(/(<script type="importmap">)[^<]*/, `$1${JSON.stringify({ imports: { three: './vendor/three.module.min.js', ...Object.fromEntries(FILES.slice(1).map(f => ['./' + f, `./${f}?v=${v}`])) } })}`).replace(/src="main\.mjs[^"]*"/, `src="main.mjs?v=${v}"`);
};
if (process.argv[1]?.endsWith('stamp.mjs')) { const f = at('index.html'); writeFileSync(f, stamp(readFileSync(f, 'utf8'))); }
