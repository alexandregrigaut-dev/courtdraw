// The courts are drawn once, in COURTS in courtdraw-app.html. This writes the
// copies: src/court-svgs.js (library thumbnails, the pages of shared and public
// plays, embeds). The balls go the same way, from getBallSvg to src/ball-svgs.js.
// The homepage is drawn from these copies: run sync-plays.mjs afterwards.
//
//   node scripts/sync-courts.mjs
//
// tests/courts.mjs fails while a copy differs from the app.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

function drawings(root) {
  const app = fs.readFileSync(path.join(root, 'courtdraw-app.html'), 'utf8');
  const start = app.indexOf('const COURTS = [');
  const code = app.slice(start, app.indexOf('\n];', start) + 3).replace('const COURTS =', 'C =');
  // Run, not copied: a few courts draw their lines in a loop.
  return vm.runInNewContext(`${code}; C`, { C: null }).map(c => [c.id, c.svg().split('\n').map(l => l.trim()).filter(Boolean)]);
}

export function files(root) {
  const courts = drawings(root), read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const lib = read('src/court-svgs.js'), open = 'const COURT_SVGS = {\n', from = lib.indexOf(open) + open.length;
  const list = courts.map(([id, lines]) => `  ${id}: \`${lines.join('\n      ')}\`,\n`).join('');
  const app = read('courtdraw-app.html'), cut = (a, b) => app.slice(app.indexOf(a), app.indexOf(b, app.indexOf(a)) + b.length);
  const balls = `// Made by scripts/sync-courts.mjs from the balls in courtdraw-app.html: change them there.
${cut('const SPORT_BALL_TYPE = {', '\n};')}

${cut('function getBallSvg(courtId) {', '\n}').replace('getBallSvg', 'ballSvg').replace('SPORT_BALL_TYPE[courtId]', '(Object.hasOwn(SPORT_BALL_TYPE, courtId) && SPORT_BALL_TYPE[courtId])')}

module.exports = { ballSvg };
`;
  return [['src/ball-svgs.js', balls], ['src/court-svgs.js', lib.slice(0, from) + list + lib.slice(lib.indexOf('\n};', from) + 1)]];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const [file, text] of files(root)) fs.writeFileSync(path.join(root, file), text);
}
