// Writes tactics-library.js, the plays of the library, from library-plays.txt.
// One play per line there:
//   id | sport | court | name | category | description | players | arrows
//   a player:  b or r : label : x,y          (blue or red, on a court of 1000 x 600)
//   an arrow:  kind : b or r : x,y>x,y>...   (run, move, pass or shot)
// And the addresses of the plays that have a page of their own (play-pages-data.js),
// for the link on their cards, and which of them move for everybody: stepsOf(id).
// Those two come first in every sport.
//
// Run: node scripts/build-library.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { PLAY_PAGES, FREE_MOVES, addressOf } = createRequire(import.meta.url)('./play-pages-data.js');
const TEAM = { b: ['blue', '#60a5fa'], r: ['red', '#ef4444'] };
const round = v => Number(v.toFixed(4));
const list = s => (s ? s.split(';').map(x => x.trim().split(':')) : []);

function arrow([kind, team, points]) {
  const run = { type: 'dashed-arrow', color: TEAM[team][1], lineWidth: 4 };
  const style = { run, move: run, pass: { type: 'arrow', color: '#fbbf24', lineWidth: 4 }, shot: { type: 'arrow', color: '#22c55e', lineWidth: 5 } }[kind];
  if (!style) throw new Error(`Unknown arrow: ${kind}`);
  return { ...style, points: points.split('>').map(p => p.split(',').map(Number)) };
}

export function build(text, pages = PLAY_PAGES, free = FREE_MOVES) {
  const plays = text.trim().split('\n').map(line => {
    const [id, sport, courtId, name, category, description, players, arrows] = line.split(' | ');
    return { id, sport, courtId, name, category, description,
      objects: list(arrows).map(arrow),
      tokens: list(players).map(([team, label, xy]) => { const [x, y] = xy.split(',').map(Number); return { team: TEAM[team][0], label, pct: [round(x / 1000), round(y / 600)] }; }),
      phases: null };
  });
  const sports = [...new Set(plays.map(p => p.sport))], rank = p => sports.indexOf(p.sport) * 1000 + (free.includes(p.id) ? free.indexOf(p.id) : 999);
  plays.sort((a, b) => rank(a) - rank(b));
  return `// Made by scripts/build-library.mjs from scripts/library-plays.txt: change it there.
const TACTICS_LIBRARY = [
${plays.map(p => JSON.stringify(p)).join(',\n')}
];
// The plays with a moving page, and what the link to it says when it is not the usual:
// that page is more than one play and does not fit in the window of the app (inApp).
const PLAY_STEPS = ${JSON.stringify(Object.fromEntries(pages.map(p => [p.id, addressOf(p)])))};
const PLAY_STEPS_WORDS = ${JSON.stringify(Object.fromEntries(pages.filter(p => p.link).map(p => [p.id, p.link])))};
// These move for everybody, the others with Pro.
const FREE_MOVES = ${JSON.stringify(free.filter(id => pages.some(p => p.id === id)))};
const stepsOf = id => (typeof PLAY_STEPS[id] === 'string' ? { href: PLAY_STEPS[id], words: PLAY_STEPS_WORDS[id] || 'Watch it step by step', inApp: !PLAY_STEPS_WORDS[id], free: FREE_MOVES.includes(id) } : null);
// The day a play of a week came (scripts/new-plays.mjs), and how many days ago that is: it is new for 14.
const PLAY_DAYS = ${JSON.stringify(Object.fromEntries(pages.filter(p => p.since).map(p => [p.id, p.since])))};
const playAge = (id, now = Date.now()) => (Object.hasOwn(PLAY_DAYS, id) ? (now - Date.parse(PLAY_DAYS[id])) / 864e5 : Infinity);
if (typeof window !== 'undefined') Object.assign(window, { TACTICS_LIBRARY, stepsOf, playAge, PLAY_DAYS });
if (typeof module !== 'undefined' && module.exports) module.exports = TACTICS_LIBRARY;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  fs.writeFileSync(path.join(root, 'tactics-library.js'), build(fs.readFileSync(path.join(root, 'scripts/library-plays.txt'), 'utf8')));
}
