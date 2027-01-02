// Writes the plays of the library into the pages that show them: the list on the
// page of each sport, and the drawings of the homepage (home-page.mjs). The pages
// our ads lead to and the pages of single plays are written as a whole: see
// ad-pages.mjs, pe-page.mjs, play-pages.mjs and planner-pages.mjs. The quiz shows five of them: quiz-page.mjs.
//
// Run after build-library.mjs or sync-courts.mjs: node scripts/sync-plays.mjs
import { WITH_PRICES, pricesIn } from './app-prices.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AD, adPage } from './ad-pages.mjs';
import { homePage } from './home-page.mjs';
import { PE_FILE, pePage } from './pe-page.mjs';
import { heading, playPages } from './play-pages.mjs';
import { plannerPages, plannersInMap } from './planner-pages.mjs';
import { QUIZ_FILE, quizPage } from './quiz-page.mjs';

const { pageOf, FREE_MOVES, SPORTS } = createRequire(import.meta.url)('./play-pages-data.js');

// Five cards on a computer: three and two, not four and one.
const FIVE = '    @media (min-width: 900px) { .plays-grid.five { grid-template-columns: repeat(6, 1fr); } .five > * { grid-column: span 2; } .five > :nth-child(4) { grid-column: 2 / span 2; } }\n';
const withFive = html => { const t = html.replace(FIVE, ''); return t.includes('class="plays-grid five"') ? t.replace(/^ *\.plays-grid \{.*\n/m, line => line + FIVE) : t; };

// The names inside a drawing are its own on the whole page.
const board = (play, own, playToSvg) => playToSvg(play, { title: `${play.name}, ${play.sport}` }).replace(' height="auto"', '').replace(/(\bid="|url\(#)/g, `$1${own}-`);

// `title` is for a page with plays of several sports: each card then says which.
// The basketball page keeps its words until our ads for it are over (21 January 2027): these two plays have a page, and
// only the address behind the name leads there.
const QUIET = ['basketball_give_and_go', 'basketball_pass_and_cut'];
const lineOf = plays => { const free = plays.filter(p => FREE_MOVES.includes(p.id)).length;
  return free === plays.length ? 'Open both plays free and watch them move, step by step. With Pro you watch the plays of all sports, change them and animate all your own plays.'
    : `Open every play free, and watch ${free} of them move, step by step. With Pro you watch them all, change plays in every sport and animate all your own plays.`; };
const list = (sport, plays, esc, playToSvg, line = lineOf(plays), title) => `<section class="sp-section sp-plays">
    <div class="container">
      <div class="section-header">
        ${title ? `<h2>${esc(title)}</h2>` : `<span class="badge"><span class="badge-dot"></span>Tactics Library</span>
        <h2 class="gradient-text">Ready-Made ${esc(sport)} Plays</h2>`}
        <p>${line}</p>
      </div>
      <div class="plays-grid${plays.length === 5 ? ' five' : ''}">
${plays.map((p, i) => `        <div class="play-card">
          <a href="/app?play=${p.id}" class="play-card-board" tabindex="-1" aria-hidden="true">${board(p, `p${i + 1}`, playToSvg)}</a>
          <div class="play-card-name"><a href="${pageOf(p.id) || `/play/${p.id}`}" style="color:inherit;text-decoration:none;">${heading(p.name)}</a>${title ? `<span class="play-card-sport">${esc(p.sport === 'Football' ? 'Football / Soccer' : p.sport)}</span>` : ''}</div>
          <p class="play-card-desc">${esc(p.description)}</p>
          <a href="/app?play=${p.id}" class="play-load-btn" aria-label="Open this play: ${esc(p.name)}">Open this play →</a>${pageOf(p.id) && !(sport === 'Basketball' && QUIET.includes(p.id)) ? `
          <a href="${pageOf(p.id)}" class="play-load-btn" style="display:block;margin-top:10px;" aria-label="${esc(p.name)}, step by step">Step by step →</a>` : ''}
        </div>`).join('\n')}
      </div>
      <p style="text-align:center;margin-top:24px;"><a href="/community" class="play-load-btn">All plays in the Community Library →</a></p>
    </div>
  </section>`;

// How many plays there are, and in how many sports, stands in many texts. It is
// counted here and written into every one of them. The emails to customers count
// the plays themselves when they are sent: see send-email.js.
// The plays that move for everybody are counted as well: as many in every sport.
// The year at the end of every page. Next January: change it here and run this script.
export const YEAR = 2027;
export const counted = (text, plays, free = FREE_MOVES) => text.replace(/((?:©|&copy;) *)\d{4}(?= CourtDraw)/g, (_, c) => c + YEAR).replace(/\b\d+( plays in each of )\d+(?= sports\b)/g, (all, mid) => {
  const each = new Map(plays.map(p => [p.sport, 0])); for (const p of plays) if (free.includes(p.id)) each.set(p.sport, each.get(p.sport) + 1);
  const [n, ...others] = new Set(each.values()); if (others.length || !n) throw new Error(`Not the same number of free moving plays in every sport: ${JSON.stringify([...each])}`);
  return n + mid + each.size;
}).replace(/\b\d+(?= of them move free\b)/g, () => plays.filter(p => free.includes(p.id)).length).replace(/\b\d+(?= (?:ready-made plays\b|plays in \d+ sports|plays move\b|plays, step by step\b))/gi, plays.length).replace(/(?<=>All )\d+(?= plays<)/g, plays.length).replace(/(\b(?:plays|Free) in )\d+(?= sports)/g, (_, a) => a + new Set(plays.map(p => p.sport)).size);
const textsOf = (root, dir = '.') => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(f => (/^(node_modules|tests|netlify|match-day|\.)/.test(f.name) ? [] : f.isDirectory() ? textsOf(root, path.join(dir, f.name)) : /\.(html|txt|py)$|^generate.*\.js$/.test(f.name) ? [path.join(dir, f.name)] : []));

export async function files(root) {
  const require = createRequire(path.join(root, 'x.js'));
  const plays = require('./tactics-library.js'), { playToSvg, uprightSvg, esc } = require('./netlify/functions/_play-render.js');
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const out = await Promise.all(Object.entries(SPORTS).filter(([, sport]) => plays.some(p => p.sport === sport)).map(async ([page, sport]) => {
    const file = `${page}-tactics-board/index.html`;
    if (AD[sport]) return [file, withFive(await adPage(root, sport, read(file), plays, (own, line) => list(sport, own, esc, playToSvg, line), { esc, playToSvg, uprightSvg }))];
    // The first plays of a sport: the list comes right under the first screen of its page.
    const now = read(file), part = /<section class="sp-section sp-plays">[\s\S]*?<\/section>/, first = /(?=<section class="sp-section sp-content">)/, at = part.test(now) ? part : first;
    if (!at.test(now)) throw new Error(`sync-plays: no place for the plays in ${file}`);
    return [file, withFive(now.replace(at, () => list(sport, plays.filter(p => p.sport === sport), esc, playToSvg) + (at === first ? '\n\n' : '')))];
  }));
  const home = homePage(read('index.html'), plays, require('./netlify/functions/_play-render.js'));
  const pe = pePage(root, out.find(([f]) => f === AD.Basketball.file)[1], home[0][1], plays, (title, own, line) => list('', own, esc, playToSvg, line, title), require('./netlify/functions/_play-render.js'));
  // Head, menu and footer come from a sport page that is not in AD: those have a first screen of their own.
  const PLAIN = 'squash-tactics-board/index.html'; if (Object.values(AD).some(a => a.file === PLAIN)) throw new Error('sync-plays: take the frame of the play pages from another sport');
  const pages = playPages(root, read(PLAIN).replace(FIVE, ''));
  const planners = plannerPages(root, out.find(([f]) => f === AD.Basketball.file)[1], require('./netlify/functions/_play-render.js'));
  const map = pages.find(([f]) => f === 'sitemap.xml'); map[1] = plannersInMap(map[1]);
  // The emails are sent from the server, which has neither the app nor the Match Day page: these two numbers go along.
  const COURT_SVGS = require('./src/court-svgs.js'), { SPORTS: MATCH_DAY } = await import(pathToFileURL(path.join(root, 'match-day/teams.mjs')));
  const counts = `// Made by scripts/sync-plays.mjs for the emails. The plays and their sports are counted when an email is sent.\nmodule.exports = { courts: ${Object.keys(COURT_SVGS).filter(id => id !== 'whiteboard').length}, matchDaySports: ${Object.keys(MATCH_DAY).length} };\n`;
  const made = [...out, ...home, ['netlify/functions/_counts.js', counts], [PE_FILE, pe], ...pages, ...planners, [QUIZ_FILE, quizPage(root)]].map(([f, text]) => [f, counted(text, plays)]), known = new Set(made.map(([f]) => path.normalize(f)));
  const rest = textsOf(root).filter(f => !known.has(f)).map(f => [f, read(f)]).map(([f, was]) => [f, was, counted(WITH_PRICES.includes(path.normalize(f)) ? pricesIn(root, was) : was, plays)]);
  return [...made, ...rest.filter(([, was, text]) => text !== was).map(([f, , text]) => [f, text])];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const [file, text] of await files(root)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
}
