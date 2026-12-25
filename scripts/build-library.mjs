// Writes tactics-library.js, the plays of the library, from library-plays.txt.
// One play per line there:
//   id | sport | court | name | category | free or pro | description | players | arrows
//   a player:  b or r : label : x,y          (blue or red, on a court of 1000 x 600)
//   an arrow:  kind : b or r : x,y>x,y>...   (run, move, pass or shot)
//
// Run: node scripts/build-library.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEAM = { b: ['blue', '#60a5fa'], r: ['red', '#ef4444'] };
const round = v => Number(v.toFixed(4));
const list = s => (s ? s.split(';').map(x => x.trim().split(':')) : []);

function arrow([kind, team, points]) {
  const run = { type: 'dashed-arrow', color: TEAM[team][1], lineWidth: 4 };
  const style = { run, move: run, pass: { type: 'arrow', color: '#fbbf24', lineWidth: 4 }, shot: { type: 'arrow', color: '#22c55e', lineWidth: 5 } }[kind];
  if (!style) throw new Error(`Unknown arrow: ${kind}`);
  return { ...style, points: points.split('>').map(p => p.split(',').map(Number)) };
}

export function build(text) {
  const plays = text.trim().split('\n').map(line => {
    const [id, sport, courtId, name, category, tier, description, players, arrows] = line.split(' | ');
    return { id, sport, courtId, name, category, tier, description,
      objects: list(arrows).map(arrow),
      tokens: list(players).map(([team, label, xy]) => { const [x, y] = xy.split(',').map(Number); return { team: TEAM[team][0], label, pct: [round(x / 1000), round(y / 600)] }; }),
      phases: null };
  });
  return `// Made by scripts/build-library.mjs from scripts/library-plays.txt: change it there.
const TACTICS_LIBRARY = [
${plays.map(p => JSON.stringify(p)).join(',\n')}
];
if (typeof window !== 'undefined') window.TACTICS_LIBRARY = TACTICS_LIBRARY;
if (typeof module !== 'undefined' && module.exports) module.exports = TACTICS_LIBRARY;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  fs.writeFileSync(path.join(root, 'tactics-library.js'), build(fs.readFileSync(path.join(root, 'scripts/library-plays.txt'), 'utf8')));
}
