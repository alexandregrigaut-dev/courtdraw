// The pages of the sports that scripts/ad-pages.mjs writes as a whole: basketball
// and football, where our ads lead to, futsal, volleyball, handball, ice hockey, netball, rugby union, American football, field hockey, padel, tennis, pickleball, badminton and lacrosse. What they promise is
// compared with the app's own lists, and the first screen is measured on a phone.
//
// Run: node tests/ad-pages.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { tried } from './lib/why.mjs';

const { SESSIONS, SESSION_FREE } = await import('../scripts/plan-words.mjs');

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core',
                    '/opt/node-tools/node_modules/playwright/index.js',
                    '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright();
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function none(found) { if (found.length) throw new Error(`${found.length}: ${found.slice(0, 6).join(' | ')}`); }
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const { PLAY_PAGES, addressOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const { AD } = await import(pathToFileURL(path.join(ROOT, 'scripts/ad-pages.mjs')));
const PLAYS = require(path.join(ROOT, 'tactics-library.js')), { COURTS } = require(path.join(ROOT, 'scripts/court-count.js'));
const { getFormations } = await import(pathToFileURL(path.join(ROOT, 'src/sports-config.js')));
const text = s => s.replace(/<(style|svg|script)\b[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const PAGE = {
  basketball: { court: 'basketball_half', play: 'basketball_pick_and_roll', h1: 'Basketball Tactics Board and Play Designer', title: 'Basketball Tactics Board | Free Online Coaching Board', button: 'Start Drawing Free', last: 'Start Drawing Basketball Plays Free', price: '(about $7 or $59)',
    order: ['pick_and_roll', 'give_and_go', 'horns', 'pass_and_cut', '23_zone', 'baseline_box'], kept: ['Half-Court Offense', 'Zone Defense', 'Transition and Fast Break', 'Set Plays: BLOB and SLOB'], intro: "Basketball's pace", never: /touchline|\bpitch|customise|defence|centre/i },
  football: { court: 'football_full', play: 'football_overlap_left', h1: 'Football Tactics Board and Formation Maker', title: 'Football Tactics Board & Formation Maker | Free Online', button: 'Set Up Your Team Free', last: 'Start Drawing Football Plays Free', price: '(about £5 or £45)',
    order: ['overlap_left', 'high_press', 'build_up', 'counter_3v2', 'give_and_go', 'corner_near_post'], kept: ['Formation and Shape', 'High Press and Pressing Triggers', 'Build-Up Play', 'Set Pieces'], intro: 'Football tactics exist', never: /sideline|\bdefense|\bcenter|half-court|one court/i },
  // `links`: every address the page had before, so that nothing Google knows is lost.
  futsal: { name: 'Futsal', court: 'futsal', play: 'futsal_pivot_lay_off', h1: 'Futsal Tactical Board and Formation Maker', title: 'Futsal Tactics Board: Free Tactical Board Online | CourtDraw', button: 'Open the Board Free', last: 'Start Drawing Futsal Plays Free', price: '(about £5 or £45)',
    asks: ['Is there a free futsal tactical board online?', 'How do I draw futsal plays online?', 'Can I use it as a futsal formation maker?', 'Is there a court for 5-a-side too?', 'Is there a futsal board app for phone and iPad?'],
    kept: ['The 1-2-1 Rotation System', 'Pivot Play', 'Pressing Systems', 'Power Play (Goalkeeper as Outfield Player)', 'Futsal Mini (4v4)', 'Futsal Court Size and Lines'], intro: 'A futsal court is small', never: /sideline|\bdefense|\bcenter\b|customize|\bpitch\b/i,
    links: ['/app?court=futsal', '/app?court=futsal_mini', '/5-a-side-tactics-board/', '/football-tactics-board/', '/beach-soccer-tactics-board/', '/rugby-union-tactics-board/', '/rugby-league-tactics-board/', '/tennis-tactics-board/'] },
  volleyball: { name: 'Volleyball', court: 'volleyball', play: 'volleyball_pass_set_hit', h1: 'Volleyball Tactical Board and Play Designer', title: 'Volleyball Tactics Board: Free Online Whiteboard | CourtDraw', button: 'Open the Board Free', last: 'Start Drawing Volleyball Plays Free', price: '(about $7 or $59)',
    asks: ['Is there a free volleyball tactical board online?', 'Can I use it as a volleyball whiteboard?', 'Can I show all six 5-1 rotations?', 'Can my players open a play without the app?', 'Is there a volleyball board app for phone and iPad?'],
    kept: ['Volleyball Court With Positions 1 to 6', 'Rotation and System', 'Serve Receive Formations', 'Attack Patterns by Rotation', 'Blocking Systems', 'Libero Responsibilities'], intro: 'Every time your team wins the serve back', never: /touchline|\bpitch\b|customise|defence|centre/i,
    links: ['/app?court=volleyball', '/beach-volleyball-tactics-board/', '/fistball-tactics-board/', '/tennis-tactics-board/', '/padel-tactics-board/', '/pickleball-tactics-board/', '/match-day/volleyball/'] },
  handball: { name: 'Handball', court: 'handball', play: 'handball_60_defence', h1: 'Handball Tactics Board and Formation Maker', title: 'Handball Tactics Board Online, Free | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Handball Plays Free', price: '(about £5 or £45)',
    kept: ['Defensive Systems', 'Attacking Formations', 'Fast Break Organisation', '7-Metre Throw (Penalty)'], intro: 'Handball is a game of structured systems', never: /\bdefense|\bcenter\b|customize|practice|\bpitch\b/i,
    links: ['/app?court=handball', '/beach-handball-tactics-board/', '/basketball-tactics-board/', '/netball-tactics-board/', '/korfball-tactics-board/', '/tennis-tactics-board/'] },
  'ice-hockey': { name: 'Ice Hockey', court: 'ice_hockey', play: 'icehockey_umbrella', h1: 'Ice Hockey Tactics Board and Play Designer', title: 'Ice Hockey Whiteboard Online: Draw Plays Free | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Hockey Plays Free', price: '(about $7 or $59)',
    kept: ['Breakout Systems', 'Forecheck Systems', 'Power Play Formation', 'Defensive Zone Coverage'], intro: "Ice hockey's speed", never: /defence|centre|customise|practise|touchline/i,
    links: ['/app?court=ice_hockey', '/field-hockey-tactics-board/', '/roller-hockey-tactics-board/', '/indoor-hockey-tactics-board/', '/floorball-tactics-board/', '/tennis-tactics-board/', '/match-day/ice-hockey/'] },
  netball: { name: 'Netball', court: 'netball', play: 'netball_circle_feed', h1: 'Netball Tactics Board and Play Designer', title: 'Netball Tactics Board & Whiteboard Online | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Netball Plays Free', price: '(about £5 or £45)',
    kept: ['Centre Pass Patterns', 'Circle Edge Attack', 'Defensive Systems'], intro: "Netball's strict positional zones", never: /\bdefense|\bcenter\b|customize|practice|\bpitch\b|touchline/i,
    links: ['/app?court=netball', '/handball-tactics-board/', '/beach-handball-tactics-board/', '/basketball-tactics-board/', '/korfball-tactics-board/', '/tennis-tactics-board/', '/match-day/netball/'] },
  'rugby-union': { name: 'Rugby', court: 'rugby_union', play: 'rugby_line_speed', h1: 'Rugby Union Tactics Board and Play Designer', title: 'Rugby Tactics Board Online, Free | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Rugby Plays Free', price: '(about £5 or £45)',
    kept: ['Set Piece: Lineout and Maul', 'Scrum Plays', 'Attack Play Patterns', 'Defensive Systems', 'Rugby Union Tactics Board — Questions'], intro: "Rugby union's 15-player game", never: /\bdefense|\bcenter\b|customize|practice|sideline/i,
    links: ['/app?court=rugby_union', '/football-tactics-board/', '/futsal-tactics-board/', '/beach-soccer-tactics-board/', '/rugby-league-tactics-board/', '/tennis-tactics-board/', '/match-day/rugby/'] },
  'american-football': { name: 'American Football', court: 'american_football', play: 'amfootball_double_slants', h1: 'American Football Playbook and Play Designer', title: 'Draw Football Plays Online Free: Play Diagrams | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Football Plays Free', price: '(about $7 or $59)',
    kept: ['Offensive Formation Design', 'Route Trees and Passing Concepts', 'Defensive Coverage Systems', 'Red Zone and Short-Yardage'], intro: 'American football is played from a playbook', never: /defence|centre|customise|practise|touchline|\bpitch/i,
    links: ['/app?court=american_football', '/football-tactics-board/', '/futsal-tactics-board/', '/beach-soccer-tactics-board/', '/rugby-union-tactics-board/', '/tennis-tactics-board/'] },
  'field-hockey': { name: 'Field Hockey', court: 'field_hockey', play: 'fieldhockey_penalty_corner', h1: 'Field Hockey Tactics Board and Formation Maker', title: 'Field Hockey Tactics Board — Draw & Share Plays | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Field Hockey Plays Free', price: '(about £5 or £45)',
    kept: ['Penalty Corner Routines', 'Formation Play', 'High Press System', 'Circle Attack'], intro: 'Field hockey is fast', never: /\bdefense|\bcenter\b|customize|touchline/i,
    links: ['/app?court=field_hockey', '/ice-hockey-tactics-board/', '/roller-hockey-tactics-board/', '/indoor-hockey-tactics-board/', '/floorball-tactics-board/', '/tennis-tactics-board/', '/match-day/field-hockey/'] },
  // `n`: the racket pages have links to Match Chart and to guides of their own.
  padel: { name: 'Padel', court: 'padel', play: 'padel_lob_take_net', players: 4, n: 13, h1: 'Padel Tactics Board and Play Designer', title: 'Padel Tactics Board — Draw & Share Plays | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Padel Plays Free', price: '(about £5 or £45)',
    kept: ['The Three Pillars of Padel Tactics', 'Net Dominance', 'The Bandeja and the Víbora', 'Lob-and-Recover Positioning', 'Wall Play and the Diagonal Cross', 'Serve Tactics', 'Also from CourtDraw: Match Chart'], intro: "Padel's enclosed court", never: /\bdefense|\bcenter\b|customize|\bpitch\b|touchline|\bdink/i,
    links: ['/app?court=padel', '/match-chart', '/tennis-tactics-board/', '/pickleball-tactics-board/', '/badminton-tactics-board/', '/squash-tactics-board/', '/guides/padel-positioning-drills-for-beginners/'] },
  tennis: { name: 'Tennis', court: 'tennis_singles', play: 'tennis_serve_wide', players: 2, n: 14, h1: 'Tennis Tactics Board for Singles and Doubles', title: 'Tennis Tactics Board — Draw & Share Plays | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Tennis Plays Free', price: '(about £5 or £45)',
    kept: ['Why Coaches Need a Tennis Tactics Board', 'Singles Tactics', 'Doubles Tactics', 'Animate Your Own Plays', 'Also from CourtDraw: Match Chart'], intro: 'Tennis coaching is pattern-based', never: /\bdefense|\bcenter\b|customize|\bpitch\b|touchline/i,
    links: ['/app?court=tennis_singles', '/app?court=tennis_doubles', '/match-chart', '/padel-tactics-board/', '/pickleball-tactics-board/', '/badminton-tactics-board/', '/squash-tactics-board/', '/guides/tennis-drill-diagrams-for-coaches/', '/guides/how-to-plan-a-junior-tennis-lesson/'] },
  pickleball: { name: 'Pickleball', court: 'pickleball', play: 'pickleball_third_shot_drop', players: 4, h1: 'Pickleball Tactics Board and Play Designer', title: 'Pickleball Tactics Board — Draw & Share Plays | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Pickleball Plays Free', price: '(about $7 or $59)', n: 13,
    kept: ['The Kitchen Is the Game', 'Third-Shot Strategy', 'Kitchen Line Battle and Dinking', 'Stacking and Formation Play', 'Speed-Up and Transition', 'Also from CourtDraw: Match Chart'], intro: 'Pickleball coaching used to mean', never: /defence|centre|customise|\bpitch\b|touchline|practise/i,
    links: ['/app?court=pickleball', '/match-chart', '/tennis-tactics-board/', '/padel-tactics-board/', '/badminton-tactics-board/', '/squash-tactics-board/', '/football-tactics-board/'] },
  badminton: { name: 'Badminton', court: 'badminton_singles', play: 'badminton_clear_drop', players: 2, h1: 'Badminton Tactics Board for Singles and Doubles', title: 'Badminton Tactics Board — Draw & Share Plays | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Badminton Plays Free', price: '(about £5 or £45)',
    kept: ['Singles Tactics: The Four Corners', 'Doubles Tactics: Rotation Systems', 'Serve and Return Strategy', 'Mixed Doubles Positioning'], intro: 'Badminton is fast', never: /\bdefense|\bcenter\b|customize|\bpitch\b|touchline|\bball\b/i,
    links: ['/app?court=badminton_singles', '/app?court=badminton_doubles', '/tennis-tactics-board/', '/padel-tactics-board/', '/pickleball-tactics-board/', '/squash-tactics-board/', '/football-tactics-board/'] },
  lacrosse: { name: 'Lacrosse', court: 'lacrosse', play: 'lacrosse_give_and_go', h1: 'Lacrosse Tactics Board and Play Designer', title: 'Lacrosse Tactics Board — Draw & Share Plays | CourtDraw', button: 'Start Drawing Free', last: 'Start Drawing Lacrosse Plays Free', price: '(about $7 or $59)',
    kept: ['Offensive Formation: 2-3-1', 'Pick-and-Roll in Lacrosse', 'Fast Break', 'Clearing', 'Man-Up Offense'], intro: 'Lacrosse moves fast', never: /defence|centre|customise|\bpitch\b|touchline|practise/i,
    links: ['/app?court=lacrosse', '/field-hockey-tactics-board/', '/ice-hockey-tactics-board/', '/roller-hockey-tactics-board/', '/indoor-hockey-tactics-board/', '/tennis-tactics-board/', '/match-day/lacrosse/'] },
};
const GUIDES = ['how-to-build-a-training-session-plan/', 'how-to-build-a-reusable-coaching-play-library/', 'digital-vs-whiteboard-coaching/', ''].map(g => `/guides/${g}`);
for (const [sport, want] of Object.entries(PAGE)) {
  const file = `${sport}-tactics-board/index.html`, page = () => read(file), main = () => page().match(/<main>[\s\S]*<\/main>/)[0];
  test(`${sport}: what Google knows stays, and the new title and words are there`, () => {
    const s = page(); assert(s.includes(`<link rel="canonical" href="https://courtdraw.app/${sport}-tactics-board/" />`), 'canonical');
    for (const re of [/<title>([^<]*)</, /og:title" content="([^"]*)"/, /twitter:title" content="([^"]*)"/]) assert(text(s.match(re)[1]) === want.title, s.match(re)[1]);
    const about = [/name="description" content="([^"]*)"/, /og:description" content="([^"]*)"/, /twitter:description" content="([^"]*)"/].map(re => s.match(re)[1]); assert(new Set(about).size === 1 && about[0].length <= 160, about.join('\n'));
    const h1 = [...s.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)]; assert(h1.length === 1 && text(h1[0][1]) === want.h1, 'H1');
    const h2 = [...s.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map(m => text(m[1])); none(want.kept.filter(h => !h2.includes(h)));
    const h3 = [...s.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)].map(m => text(m[1])); none((want.asks || [`Is there a free ${sport.replace('-', ' ')} tactics board?`, `How do I draw ${sport.replace('-', ' ')} plays online?`, 'Does it work on iPad and offline?']).filter(h => !h3.some(x => x.toLowerCase() === h.toLowerCase())));
    const n = (s.match(/class="related-link"/g) || []).length; assert(n === (want.n || (want.links ? 12 : 13)), `a related link is lost: ${n}`);
    if (want.links) none([...want.links, ...GUIDES, '/community', '/sports/', '/', ...PLAYS.filter(p => p.sport === want.name).flatMap(p => [`/app?play=${p.id}`, addressOf(PLAY_PAGES.find(q => q.id === p.id))])].filter(a => !s.includes(`href="${a}"`)));
  });
  test(`${sport}: the parts come in the agreed order`, () => {
    const s = main(), at = ['sp-hero', ...(want.links ? ['sp-plays', 'sp-benefits', 'sp-how'] : ['sp-benefits', 'sp-how', 'sp-plays']), 'sp-plans', 'sp-content', 'sp-faq', 'sp-related', 'sp-cta'].map(c => s.search(new RegExp(`<section class="[^"]*${c}`))); assert(at.every((a, i) => a > (at[i - 1] ?? -1)), at.join());
    assert(text(s.match(/sp-body">([\s\S]*?)<\/p>/)[1]).startsWith(want.intro), 'the intro is not on top of the coaching part'); assert(!text(s.match(/<section class="sp-hero[\s\S]*?<\/section>/)[0]).includes(want.intro), 'the intro is still on the first screen');
  });
  test(`${sport}: the questions a search engine reads are the ones on the page`, () => {
    const data = JSON.parse(page().match(/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'], faq = data.find(g => g['@type'] === 'FAQPage').mainEntity.map(q => [q.name, q.acceptedAnswer.text]);
    const seen = [...main().matchAll(/<div class="faq-item">\s*<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(m => [text(m[1]), text(m[2])]); assert(seen.length === 5 && JSON.stringify(faq) === JSON.stringify(seen), JSON.stringify([faq, seen]));
  });
  test(`${sport}: every promise is what the app does`, () => {
    const s0 = main(), s = text(s0), list = h => [...s0.match(new RegExp(`<h3>${h}</h3>\\s*<ul>([\\s\\S]*?)</ul>`))[1].matchAll(/<li>([^<]*)/g)].map(m => m[1]); none([...(sport === 'badminton' ? s.replace(/side by side/g, 'beside each other') : s).matchAll(/38\+|60 seconds|single tap|Free forever|Covers:|Browse All Sports|(?<!go forward )side by side|solid arrows? for passes and runs/gi)].map(m => m[0])); none([...text(page()).matchAll(new RegExp(want.never, 'gi'))].map(m => m[0]));
    assert(s.includes(`All ${COURTS} courts${sport === 'football' ? ' and pitches' : ''}`), 'the number of courts'); assert(s.includes(want.price) && /€6 a month or €49 a year/.test(s), 'the price');
    const six = [...main().matchAll(/class="play-card-name"><a href="([^"]+)"/g)].map(m => (PLAY_PAGES.find(p => addressOf(p) === m[1]) || { id: m[1].replace(/^\/play\//, '') }).id); const all = want.order ? want.order.map(p => `${sport}_${p}`) : PLAYS.filter(p => p.sport === want.name).map(p => p.id); assert((want.order || sport === 'american-football' ? six.join() === all.join() : [...six].sort().join() === [...all].sort().join()) && six.length > 3, six.join());
    if (sport === 'basketball') assert(PLAYS.filter(p => p.sport === 'Basketball' && want.order.includes(p.id.replace('basketball_', ''))).every(p => p.courtId === 'basketball_half'), 'not all on the half court');
    else { const names = (getFormations(want.court) || []).map(f => f.name);   // netball has none
       assert(names.every(n => s.includes(n)) && [...main().matchAll(/<li[^>]*class="[^"]*chip[^"]*"[^>]*>([^<]*)</g)].map(m => m[1]).join() === names.join(), 'the formations'); if (names.length) assert(/<div class="box">(?:(?!<\/div>)[\s\S])*class="chips"/.test(s0) && !/class="chips"/.test(s0.match(/<section class="sp-hero[\s\S]*?<\/section>/)[0]), 'the formations push the play down'); }
    assert(list('Free')[2] === SESSION_FREE && /3 saved plays, 1 training session/.test(s), `the free session: ${list('Free')}`);
    assert(list('Free').includes('Formations') === !!(getFormations(want.court) || []).length, 'formations: the list and the app differ');
    assert(list('Pro adds').indexOf(SESSIONS) === 2, `sessions: ${list('Pro adds')}`);
    const prices = read('index.html'), of = c => prices.match(new RegExp(`${c}: \\{[^}]*proMonthly: (\\d+)[^}]*proYearly: (\\d+)`)).slice(1).join(); assert(of('EUR') === '6,49' && of(/£/.test(want.price) ? 'GBP' : 'USD') === want.price.match(/\d+/g).join(), 'the price in the app is another');
  });
  test(`${sport}: the buttons open the right board`, () => {
    const s = main(), to = [...s.matchAll(/<a href="([^"]+)" class="btn btn-primary[^>]*>([\s\S]*?)<\/a>/g)].map(m => `${m[1]} ${text(m[2])}`); assert(to.length === 2 && to.every(t => t === `/app?court=${want.court} ${want.button}`), to.join(' | '));
    assert(new RegExp(`<section class="sp-hero[\\s\\S]*href="/app\\?play=${want.play}&amp;watch=1"[\\s\\S]*?</section>`).test(s), 'the ready-made play'); assert(!page().includes('courtdraw-app.html?court='), 'an old address'); assert(text(s.match(/<section class="[^"]*sp-cta[\s\S]*?<h2[^>]*>([\s\S]*?)<\/h2>/)[1]) === want.last, 'the last heading');
  });
  test(`${sport}: the first screen, from a small phone to a computer`, async b => {
    for (const [w, h, upright] of [[320, 690, 1], [360, 740, 1], [390, 844, 1], [768, 1024, 0], [1280, 760, 0]]) {
      const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route(u => u.origin !== BASE, r => r.abort()); const wrong = []; p.on('pageerror', e => wrong.push(e.message)); await p.goto(`${BASE}/${sport}-tactics-board/`);
      const got = await p.evaluate(() => { const c = document.getElementById('pc-bar'); if (c) c.remove(); const l = [...document.querySelectorAll('.device > svg')].filter(s => s.getBoundingClientRect().width), r = l[0].getBoundingClientRect(), btn = document.querySelector('.sp-hero .btn-primary').getBoundingClientRect();
        return { n: l.length, alt: (d => document.getElementById(d.getAttribute('aria-describedby'))?.textContent || d.getAttribute('aria-label'))(l[0].parentElement), frame: [document.querySelector('.device').getBoundingClientRect().left, document.querySelector('.device').getBoundingClientRect().right], top: r.top, high: r.height, wide: r.width, over: document.documentElement.scrollWidth - innerWidth, btn: [btn.bottom, btn.height], letters: [...l[0].querySelectorAll('text')].filter(t => t.previousElementSibling?.tagName === 'circle').map(t => { const b = t.getBoundingClientRect(); return b.width > 0 && b.left >= r.left && b.right <= r.right && b.top >= r.top && b.bottom <= r.bottom; }) }; });
      assert(got.n === 1 && /CourtDraw/.test(got.alt), `${w}: ${got.n} pictures`); assert(got.over <= 0, `${w}: ${got.over} px too wide`); assert(got.frame[0] >= 0 && got.frame[1] <= w, `${w}: the picture goes from ${got.frame}`); assert(got.top + got.high / 2 <= h, `${w}: half of the picture is at ${got.top + got.high / 2} of ${h}`);
      assert(got.btn[0] < h && got.btn[1] >= 44, `${w}: the button`); assert(got.letters.length >= (want.players || 5) && got.letters.every(Boolean), `${w}: a player is cut off`); if (sport === 'football') assert(upright || got.wide > got.high, `${w}: the wrong way up`); assert(!wrong.length, wrong.join()); await p.close();
    }
  }, 'browser');
}
const FREE_MOVES = require(path.join(ROOT, 'scripts/play-pages-data.js')).FREE_MOVES, TILED = Object.keys(PAGE).filter(s => !['basketball', 'football', 'american-football'].includes(s));
test('the plays as tiles: the two that move for everybody first, then attack, set pieces and defence', () => {
  for (const sport of Object.keys(PAGE)) { const s = read(`${sport}-tactics-board/index.html`).match(/<section class="sp-section sp-plays">[\s\S]*?<\/section>/)[0];
    if (!TILED.includes(sport)) { assert(!/play-tiles|Moves free/.test(s), `${sport}: the pages our ads lead to stay as they are`); continue; }
    const groups = s.split('<h3>').slice(1).map(g => [g.match(/^[^<]*/)[0], [...g.matchAll(/class="play-card-name">[\s\S]*?<\/div>/g)].map(m => m[0]), [...g.matchAll(/class="play-card-board"[^>]*href|href="\/app\?play=([^"]*)" class="play-card-board"/g)].map(m => m[1])]);
    assert(groups[0][0] === 'Free to Watch' && groups[0][2].length === 2 && groups[0][2].every(id => FREE_MOVES.includes(id)) && groups[0][1].every(n => n.includes('Moves free')), `${sport}: the first two`);
    for (const [name, cards, ids] of groups.slice(1)) assert(cards.length && !cards.some(n => n.includes('Moves free')) && !ids.some(id => FREE_MOVES.includes(id)) && (name !== 'Attack' || ids.every(id => ['Offense', 'Drill'].includes(PLAYS.find(p => p.id === id).category))) && (!/^Defen/.test(name) || ids.every(id => PLAYS.find(p => p.id === id).category === 'Defense')), `${sport}, ${name}: ${ids}`);
    for (const p of PLAYS.filter(p => p.sport === PAGE[sport].name)) assert(s.includes(text((AD[PAGE[sport].name].short || {})[p.id] || p.description).slice(0, 40)), `${p.id}: its text is lost`);
  }
  const names = sport => [...read(`${sport}-tactics-board/index.html`).match(/<div class="play-groups">[\s\S]*?<\/section>/)[0].matchAll(/<h3>([^<]*)/g)].map(m => m[1]).join();
  assert(names('futsal') === 'Free to Watch,Attack,Corner and Kick-In,Defence', names('futsal')); assert(names('volleyball') === 'Free to Watch,Attack,Defense,Rotations', names('volleyball'));
});
test('the tiles stand two in a row on a phone, upright, with everything inside', async b => {
  for (const sport of TILED) for (const w of [320, 390, 820, 1366]) {
    const p = await b.newPage({ viewport: { width: w, height: 800 } }); await p.route(u => u.origin !== BASE, r => r.abort()); await p.goto(`${BASE}/${sport}-tactics-board/`);
    const wrong = await p.evaluate(w => { const out = [], box = e => e.getBoundingClientRect(); if (document.documentElement.scrollWidth > innerWidth) out.push('too wide');
      for (const g of document.querySelectorAll('.play-tiles')) { const c = [...g.children].map(box), row = c.filter(b => Math.abs(b.top - c[0].top) < 2).length; if (w < 900 ? row !== Math.min(2, c.length) : row !== (c.length === 5 ? 3 : Math.min(4, c.length))) out.push(`${row} in a row`); }
      for (const a of document.querySelectorAll('.play-tiles .play-card-board')) { const r = box(a), v = a.firstChild.viewBox.baseVal, much = Math.min(r.width / v.width, r.height / v.height); if (getComputedStyle(a.firstChild).width !== `${r.width}px` && Math.abs(box(a.firstChild).width - r.width) > 1) out.push('a picture beside its frame'); for (const t of a.querySelectorAll('text')) { const b = box(t); if (b.width && t.previousElementSibling?.tagName === 'circle' && (b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 1)) out.push(`${a.getAttribute('href')}: ${t.textContent} is cut`); } if (much * v.width < 60) out.push(`${a.getAttribute('href')}: ${Math.round(much * v.width)} px wide`); }
      for (const a of document.querySelectorAll('.play-tiles .play-load-btn')) if (box(a).height < 40 || a.scrollWidth > a.clientWidth) out.push(a.getAttribute('aria-label')); return out; }, w);
    assert(!wrong.length, `${sport} ${w}: ${wrong.slice(0, 4).join(' | ')}`); await p.close();
  }
}, 'browser');
test('futsal and volleyball: small buttons open the board in every formation it has', async b => {
  for (const [sport, names] of [['futsal', '3-1,4-0,2-2,1-2-1,1-3'], ['volleyball', '5-1,6-2,4-2,W receive']]) {
    const s = read(`${sport}-tactics-board/index.html`).match(/<div class="shapes"[\s\S]*?<\/div>/)[0], all = [...s.matchAll(/<a href="([^"]*)">([^<]*)</g)]; assert(all.map(m => m[1]).join() === getFormations(sport).map(f => `/app?court=${sport}&amp;formation=${f.id}`).join() && all.map(m => m[2]).join() === names, s);
    for (const w of [320, 390, 820, 1366]) { const p = await b.newPage({ viewport: { width: w, height: 800 } }); await p.route(u => u.origin !== BASE, r => r.abort()); await p.goto(`${BASE}/${sport}-tactics-board/`);
      const r = await p.locator('.shapes a').evaluateAll(l => l.map(a => { const b = a.getBoundingClientRect(); return [b.top, b.height, b.width, a.scrollWidth - a.clientWidth, b.right]; })); assert(r.every(x => x[0] === r[0][0] && x[1] >= 42 && x[2] >= 44 && x[3] <= 0 && x[4] <= w), `${sport} ${w}: ${JSON.stringify(r)}`); await p.close(); }
  }
}, 'browser');
const mainOf = sport => read(`${sport}-tactics-board/index.html`).match(/<main>[\s\S]*<\/main>/)[0];
test('the moving picture is a link: a tap opens the same play on the board and lets it run', async b => {
  for (const sport of Object.keys(PAGE)) { const d = mainOf(sport).match(/<(a|div) class="device"[^>]*>/); if (!TILED.includes(sport)) { assert(d[1] === 'div' && /role="img"/.test(d[0]), `${sport}: the pages our ads lead to stay as they are`); continue; }
    const name = text(PLAYS.find(p => p.id === PAGE[sport].play).name); assert(d[0] === `<a class="device" href="/app?play=${PAGE[sport].play}&amp;watch=1" aria-label="Tap to open ${name} on the board and watch it move" aria-describedby="hero-alt">`, d[0]); assert(FREE_MOVES.includes(PAGE[sport].play), `${sport}: does not move for everybody`); }
  for (const sport of ['futsal', 'volleyball']) { const c = await b.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }), p = await c.newPage(); await p.route(u => u.origin !== BASE, r => r.abort()); await c.addInitScript(() => localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }))); await p.goto(`${BASE}/${sport}-tactics-board/`);
    const r = await p.evaluate(() => { const d = document.querySelector('.device').getBoundingClientRect(), t = document.querySelector('.device .tap').getBoundingClientRect(), s = document.querySelector('.hero-say').getBoundingClientRect(); return [t.left >= d.left && t.right <= d.right, t.bottom <= innerHeight && t.bottom <= document.querySelector(".device svg").getBoundingClientRect().top + 4 && s.top > d.bottom, t.height, getComputedStyle(document.querySelector('.breadcrumb')).display, getComputedStyle(document.querySelector('.ad-hero .small')).display]; }); assert(r[0] && r[1] && r[2] >= 20 && r[3] === 'none' && r[4] === 'none', `${sport}: ${r}`);
    await p.locator('.device').tap(); await p.waitForURL(u => u.pathname === '/app' && u.search === `?play=${PAGE[sport].play}&watch=1`, { waitUntil: 'commit' }); await c.close(); }
}, 'browser');
test('the links under a play say what they open, and who can watch it', () => {
  for (const sport of TILED) for (const card of mainOf(sport).match(/<div class="play-groups">[\s\S]*?<\/section>/)[0].replace(/<p style=[\s\S]*/, '').split('class="play-card"').slice(1)) { const id = card.match(/href="\/app\?play=([^"&]*)"/)[1], links = [...card.matchAll(/<a href="([^"]*)" class="play-load-btn"[^>]*>([^<]*)</g)].map(m => `${m[2].replace('&nbsp;', ' ')} ${m[1]}`), page = PLAY_PAGES.find(p => p.id === id);
    assert(links.join() === [...(FREE_MOVES.includes(id) ? [`Watch it move → ${page.rotation ? addressOf(page) : `/app?play=${id}&amp;watch=1`}`] : []), `Open on the board → /app?play=${id}`, ...(page.rotation && FREE_MOVES.includes(id) ? [] : [`Read the steps → ${addressOf(page)}`])].join(), `${id}: ${links}`); }
});
test('futsal and volleyball: the sizes of the court are the ones we draw', async b => {
  const court = require(path.join(ROOT, 'src/court-svgs.js')), svg = (court.COURT_SVGS || court).futsal, one = 860 / 40, f = text(read('futsal-tactics-board/index.html'));
  assert(430 / one === 20 && svg.includes(`r="${3 * one}"`) && svg.includes(`A${6 * one},${6 * one}`) && svg.includes(`<circle cx="${70 + 10 * one}"`), 'the futsal court'); for (const t of ['drawn as 40 by 20 metres', 'Penalty area: 6 metres', 'Penalty mark: 6 metres', 'foul on: 10 metres', 'Centre circle: 3 metres', 'Goal: 3 metres wide']) assert(f.includes(t), t);
  const p = await b.newPage({ viewport: { width: 320, height: 800 } }); await p.route(u => u.origin !== BASE, r => r.abort()); await p.goto(`${BASE}/volleyball-tactics-board/`);
  const rows = await p.locator('.places tr').evaluateAll(l => l.map(r => [...r.children].map(c => [c.textContent, c.getBoundingClientRect().right <= innerWidth && parseFloat(getComputedStyle(c).fontSize) >= 13]))); assert(JSON.stringify(rows) === JSON.stringify([['Front row, at the net:', '4', '3', '2'], ['Back row:', '5', '6', '1']].map(r => r.map(c => [c, true]))), JSON.stringify(rows)); await p.close();
}, 'browser');
// 390 x 664 is what Safari leaves of the page on an iPhone. The question about cookies takes 64 px
// of it on the first visit; the font of the test computers is wider and breaks the heading once more.
test('on a phone the play starts by itself, without scrolling, on every page our ads lead to as well', async b => {
  for (const [w, h, asks, only] of [[390, 664, 0], [390, 740, 1], [820, 1106, 1], [360, 640, 1, 'tiles'], [390, 664, 1, 'tiles']]) for (const at of ['futsal-tactics-board', 'volleyball-tactics-board', 'handball-tactics-board', 'ice-hockey-tactics-board', 'netball-tactics-board', 'rugby-union-tactics-board', 'american-football-tactics-board', 'field-hockey-tactics-board', 'padel-tactics-board', 'tennis-tactics-board', 'pickleball-tactics-board', 'badminton-tactics-board', 'lacrosse-tactics-board', 'basketball-tactics-board', 'football-tactics-board', 'pe-teachers']) {
    if (only && !TILED.some(sport => at === `${sport}-tactics-board`)) continue;   // the lowest screens: where the picture begins early
    const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route(u => u.origin !== BASE, r => r.abort()); if (!asks) await p.addInitScript(() => localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }))); await p.goto(`${BASE}/${at}/`);
    await p.waitForFunction(() => document.querySelector('.hero-say p.now'), null, { timeout: 8000 }).catch(() => { throw new Error(`${at} ${w}x${h}: it does not start`); }); await p.close();
  }
}, 'browser');
// What Facebook and Instagram leave of the page on a phone, with their own browsers.
const IN_APP = { Facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/490.0.0.43.108;FBBV/656789012;FBDV/iPhone15,3;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/5]',
  Instagram: 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.102 Mobile Safari/537.36 Instagram 358.0.0.51.95 Android (34/14; 480dpi; 1080x2340; samsung; SM-S911B; dm1q; qcom; en_GB; 660000000)' };
test('from an ad, inside Facebook or Instagram: no strip and no small line, the button to the free play, and the play moves without scrolling', async b => {
  const { FREE_MOVES } = require(path.join(ROOT, 'scripts/play-pages-data.js')), low = [];
  for (const [app, userAgent, asks] of Object.entries(IN_APP).flatMap(([a, u]) => [[a, u, 0], [`${a}, asked about cookies`, u, 1]])) { const ctx = await b.newContext({ userAgent, viewport: { width: 390, height: 560 }, isMobile: true, hasTouch: true }); await ctx.route(u => u.origin !== BASE, r => r.abort()); if (!asks) await ctx.addInitScript(() => localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() })));
    await Promise.all(Object.entries(PAGE).map(async ([sport, want]) => { const page = await ctx.newPage(); await page.goto(`${BASE}/${sport}-tactics-board/`);
      const o = await page.evaluate(() => { const seen = q => !!document.querySelector(q).getClientRects().length, a = document.querySelector('.ad-hero .play'), r = a.getBoundingClientRect(); return { strip: seen('.breadcrumb'), small: seen('.ad-hero .small'), kept: !!document.querySelector('.breadcrumb a[href="/sports/"]') && !!document.querySelector('.ad-hero .small').textContent, says: a.textContent, to: a.getAttribute('href'), high: r.height, lines: a.getClientRects().length, bottom: r.bottom, top: document.querySelector('.ad-hero .device svg.upright, .ad-hero .device .upright').getBoundingClientRect().top }; });
      assert(!o.strip && !o.small && o.kept, `${app} ${sport}: ${JSON.stringify(o)}`); assert(FREE_MOVES.includes(want.play) && o.to === `/app?play=${want.play}&watch=1` && /^Watch .+ move, free$/.test(o.says) && o.high >= 44 && o.high < (/overlap_left|umbrella/.test(want.play) ? 66 : 56) && o.bottom <= 560, `${app} ${sport}: ${JSON.stringify(o)}`);
      // With the question on top, a long court shows less than a quarter: there the play waits until more of it is seen. The ads lead to these two.
      if (!asks || /^(basketball|football)$/.test(sport)) await page.waitForFunction(() => document.querySelector('.hero-say p.now'), null, { timeout: 6000 }).catch(() => low.push(`${app} ${sport} ${Math.round(o.top)}`)); await page.close(); }));
    await ctx.close(); }
  none(low);
}, 'browser');
test('on a computer the strip and the small line stand as before', async b => { const page = await b.newPage({ viewport: { width: 1366, height: 768 } }); await page.route(u => u.origin !== BASE, r => r.abort()); for (const sport of ['basketball', 'football', 'tennis']) { await page.goto(`${BASE}/${sport}-tactics-board/`); assert(await page.locator('.breadcrumb').isVisible() && await page.locator('.ad-hero .small').isVisible(), sport); } await page.close(); }, 'browser');
test('the two pages our ads lead to say what the ad says', () => { for (const [sport, name] of [['basketball', 'the Pick and Roll'], ['football', 'the Overlapping Full-Back']]) { const s = text(read(`${sport}-tactics-board/index.html`).match(/<section class="sp-hero[\s\S]*?<\/section>/)[0]); assert(s.includes('Watch a play move, then draw your own. Send it to your team by link.') && s.includes(`Watch ${name} move, free`), s); } });
const MATCH_DAY = [['volleyball', 'line-up sheet for volleyball'], ['ice-hockey', 'line sheet for ice hockey'], ['netball', 'rotation planner for netball'], ['rugby-union', 'team sheet for rugby', 'rugby'], ['field-hockey', 'team sheet for field hockey'], ['futsal', 'sub rotation planner for futsal'], ['handball', 'lineup sheet for handball'], ['lacrosse', 'lineup sheet for lacrosse']];
test('"More plays, step by step" stands in the middle under the picture, "Play again" below it; the ad pages stay as they are', async b => {
  for (const [w, h] of [[320, 568], [390, 664], [820, 1106], [1366, 768]]) { const ctx = await b.newContext({ viewport: { width: w, height: h } }); await ctx.route(u => u.origin !== BASE, r => r.abort()); const page = await ctx.newPage();
    for (const sport of Object.keys(PAGE)) { await page.goto(`${BASE}/${sport}-tactics-board/`); const o = await page.evaluate(() => { const r = q => { const x = document.querySelector(q).getBoundingClientRect(); return { mid: x.left + x.width / 2, top: x.top, bottom: x.bottom }; }; return { dir: getComputedStyle(document.querySelector('.under-play')).flexDirection, link: r('.under-play a'), again: r('#hero-again'), pic: r('.picture .device'), wide: document.documentElement.scrollWidth - innerWidth }; });
      const middle = Math.abs(o.link.mid - o.pic.mid) < 2 && Math.abs(o.again.mid - o.pic.mid) < 2 && o.again.top >= o.link.bottom - 1;
      assert((/^(basketball|football)$/.test(sport) ? o.dir === 'row' : middle) && o.wide <= 0, `${sport} ${w}: ${JSON.stringify(o)}`); }
    await ctx.close(); }
}, 'browser');
test('"Free on one court" stands right under the button; on the ad pages it stays under the picture on a phone', async b => {
  for (const [w, h] of [[320, 568], [390, 664], [820, 1106], [1366, 768]]) { const ctx = await b.newContext({ viewport: { width: w, height: h } }); await ctx.route(u => u.origin !== BASE, r => r.abort()); const page = await ctx.newPage();
    for (const sport of Object.keys(PAGE)) { await page.goto(`${BASE}/${sport}-tactics-board/`); const o = await page.evaluate(() => { const r = q => { const x = document.querySelector('.ad-hero ' + q).getBoundingClientRect(); return { top: x.top, bottom: x.bottom }; }; return { btn: r('.btn-primary'), line: r('.under'), play: r('.play'), pic: r('.picture'), n: document.querySelectorAll('.ad-hero .under').length, cut: [...document.querySelectorAll('.ad-hero .under span')].filter(e => e.getClientRects().length > 1 || e.getBoundingClientRect().right > innerWidth).length }; }), ad = /^(basketball|football)$/.test(sport);
      assert(o.n === 1 && !o.cut && (ad ? w > 680 || o.line.top >= o.pic.bottom : o.line.top >= o.btn.bottom && o.line.top - o.btn.bottom <= 16 && o.line.bottom <= o.play.top + 1), `${sport} ${w}: ${JSON.stringify(o)}`); }
    await ctx.close(); }
}, 'browser');
test('padel: how the points count is said as it is now', () => {
  assert(read('padel-tactics-board/index.html').includes('Padel counts like tennis up to 40-40. What comes then depends on the competition: advantage, star point or golden point.'), 'the sentence');
  const wrong = []; for (const f of fs.readdirSync(ROOT, { recursive: true }).map(String).filter(f => /\.(html|txt)$|^scripts\/.*\.(js|mjs|py)$/.test(f) && !/node_modules|^\.git/.test(f))) if (/padel[^.]{0,60}(exactly|just|same)[^.]{0,20}(like|as) (in )?tennis|scor[^.]{0,40}(exactly|just) like tennis/i.test(read(f))) wrong.push(f); none(wrong);
});
test('the strip with the way back to Home and Sports has one colour on every page', async b => {
  const pages = fs.readdirSync(ROOT, { recursive: true }).map(String).filter(f => f.endsWith('index.html') && !/node_modules|^\.git/.test(f) && /<nav[^>]*class="breadcrumb-nav"|class="breadcrumb"[^<]*<[^<]*<nav/.test(read(f))); assert(pages.length > 100, `${pages.length} pages`);
  const wrong = pages.filter(f => !/\.breadcrumb nav \{[^}]*background: none; border: 0;/.test(read(f))); none(wrong);
  const page = await b.newPage(); await page.route(u => u.origin !== BASE, r => r.abort()); for (const at of ['/table-tennis-tactics-board/', '/squash-tactics-board/', '/futsal-tactics-board/']) { await page.goto(BASE + at); const s = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.breadcrumb nav')); return [c.backgroundColor, c.borderBottomWidth].join(' '); }); assert(s === 'rgba(0, 0, 0, 0) 0px', `${at}: ${s}`); } await page.close();
}, 'browser');
test('the line to Match Day stands once, below the other sports', () => {
  for (const [sport, words, at = sport] of MATCH_DAY) {
    const s = read(`${sport}-tactics-board/index.html`), related = s.match(/<section class="sp-section sp-related"[\s\S]*?<\/section>/)[0];
    assert((s.match(/class="match-day-link"/g) || []).length === 1 && related.match(/<\/div>\n    <p class="match-day-link"[^>]*>Free with it: <a href="([^"]*)"[^>]*>([^<]*)<\/a><\/p>\n  <\/div>/)?.slice(1).join() === `/match-day/${at}/,${words}`, sport);
  }
  for (const sport of ['basketball', 'football', 'american-football', 'padel', 'tennis', 'pickleball', 'badminton']) assert(!read(`${sport}-tactics-board/index.html`).includes('match-day-link'), sport);
});
test('the old generators leave these pages alone', () => { for (const f of ['scripts/generate-seo-pages.js', 'scripts/generate-seo-pages.py']) assert(/AD_PAGES = [\[(]'basketball', 'football', 'futsal', 'volleyball', 'handball', 'ice-hockey', 'netball', 'rugby-union', 'american-football', 'field-hockey', 'padel', 'tennis', 'pickleball', 'badminton', 'lacrosse'[\])]/.test(read(f)), f); });
// What stood in the coaching parts and was not right. The places of the plays are the ones of our own library.
test('handball, ice hockey, netball, rugby union, American football, field hockey, padel, tennis, pickleball, badminton, lacrosse: the coaching part holds to the rules and to our own plays', () => {
  const part = sport => text(read(`${sport}-tactics-board/index.html`).match(/<div class="sp-body">([\s\S]*?)\n {4}<\/div>/)[1]), wrong = (sport, list) => none(list.filter(w => part(sport).includes(w)).map(w => `${sport}: ${w}`)), right = (sport, list) => none(list.filter(w => !part(sport).includes(w)).map(w => `${sport} does not say: ${w}`));
  wrong('handball', ['inside the 6-metre line', 'inside or near the 6-metre line', 'half-second', 'highest-percentage', 'guaranteed', '70%', '2–3 metres', 'approach angle', 'behind the defence']);
  right('handball', ['just outside the 6-metre line', 'at the 6-metre line', 'outside the 9-metre line']);
  wrong('ice-hockey', ['Umbrella (1-3-1)', 'Overload (2-1-2)', '150 km/h', 'below the red line', 'impossible', 'most structured', 'after a line change', 'neutral or offensive zone', 'directly to the far-side winger']);
  right('ice-hockey', ['Umbrella — one defenseman in the middle at the top, a player on each side and two near the net', '1-3-1 — one defenseman at the point, three players across the middle and one in front of the net']);
  wrong('netball', ['all seven court zones', 'Every goal begins', 'who has driven into the centre third', 'shooting circle', 'elite', 'GD, and GK']);
  wrong('rugby-union', ['most tactically complex', 'most structured', 'most achievable', '3v2', 'behind the gain line', 'back row peels']);
  right('rugby-union', ['number 8 or a flanker takes the ball at the back', 'an accurate full-pitch view', 'stay bound until the ball is out']);
  wrong('american-football', ['most diagram-intensive', 'hundreds of plays', 'indicates man coverage', 'chess game', 'flood the three deep zones']);
  right('american-football', ['usually means man coverage', 'four receivers into three deep zones', '11 (one TE, one RB)']);
  wrong('field-hockey', ['under three seconds', 'elite', 'most dangerous', 'Short corner', 'The standard 3-5-2', 'Diagonal injection', 'right-footed', 'sideline deflection', 'five players defending at the goal line']);
  right('field-hockey', ['stops it just outside', 'no higher than the backboard', 'at most five players, the goalkeeper among them', 'touched the ball inside the circle']);
  wrong('padel', ['1.5–2 metres', '4-2 net squeeze', 'recovery triangle', 'T-zone', 'majority of each point', 'central alley', 'chess match', 'dramatically', 'in two steps, or']);
  right('padel', ['below the waist after a bounce', 'at the same distance', 'Show it in two steps and press Play', 'too short , nobody goes forward']);
  wrong('tennis', ['roughly a foot', 'physical centre', 'hit a forehand cross-court', 'crosscourt forehand', 'consistently wrong-foot', 'three-dimensional', 'same side of the centre mark', 'covers everything', 'high-percentage']);
  right('tennis', ['the middle of all the balls the other player can hit', 'a little to your own side of the centre mark', 'diagonally into the other backhand corner', 'crouches at the centre line', 'up to 5 steps']);
  wrong('lacrosse', ['two attackers behind the goal', 'attacker at the top of the crease', 'standard lacrosse', 'highest-percentage', 'rolls to the crease', 'continues to the crease', '"push"', 'adds one player', 'structured tactical operation']);
  right('lacrosse', ['two midfielders stand high, three players stand in a line across the crease and one attackman is behind the goal', 'always outside the crease', 'over the centerline you are offside', 'your six on offense play against five']);
  wrong('tennis', ['whiteboards erase', 'in seconds']);
  wrong('pickleball', ['camp at the baseline lose', 'is called a "reset"', 'out of sync', 'most important and difficult', 'separates intermediate', 'split-second', 'NVZ', 'immediately more effective', 'after each return']);
  right('pickleball', ['Nobody may volley while standing in it or on its line', 'The serve and the return both have to bounce', 'The score still decides who serves, who receives and from which side', 'above the net']);
  wrong('badminton', ['T-position', 'triggered when opponents lift high', 'net player\'s forward stance', 'always reply', 'never master', 'always play smashes', 'just inside the rear service line', 'female']);
  right('badminton', ['when your own pair has lifted or cleared', 'when the other pair has to lift', 'If the shuttle goes up, go side by side', 'in front of the inner back line, the long service line for doubles', 'the partner behind in the middle']);
  right('netball', ['three thirds', 'goal circle', 'After every goal', 'The pass has to be received in the centre third', 'GK stays in the goal third']);
});
test('volleyball: the coaching part says the same as our page about the rotations', () => {
  const s = text(read('volleyball-tactics-board/index.html').match(/<div class="sp-body">([\s\S]*?)\n {4}<\/div>/)[1]), ROTATIONS = require(path.join(ROOT, 'scripts/volleyball-rotation.js')).SYSTEMS['5-1'].rotations;
  none(['three active hitters', 'right-back position when serving', 'three passers in a diagonal row', 'three are free at the net', 'outside hitter is in the front left', 'mid-rotation without a whistle', 'Reading blocking', 'focus entirely on attacking', 'most common undefended'].filter(w => s.includes(w)));
  assert(/Front row: OPP, MB1 and OH1\. The setter has three/.test(ROTATIONS[0].line) && s.includes('In rotation 1 (setter in right back), three attackers stand in the front row: the opposite on the left, a middle blocker in the center and an outside hitter on the right.'), 'rotation 1');
});
test('a second run of the script changes nothing', async () => {
  const { files } = await import(pathToFileURL(path.join(ROOT, 'scripts/sync-plays.mjs'))); none((await files(ROOT)).filter(([f, s]) => s !== read(f)).map(([f]) => f));
});

const only = process.argv[2];
let bad = 0, ran = 0;
const run = tests.filter(t => !only || t.name.includes(only));
const say = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n')[0]}`); };
for (const t of run.filter(t => !t.only)) try { await t.fn(); say(1, t.name); } catch (e) { say(0, t.name, e); }
for (const engine of run.some(t => t.only) ? (process.env.ENGINES || 'chromium,webkit').split(',') : []) {
  let b;
  try { b = await pw[engine].launch(); } catch (e) { if (process.env.CI) { say(0, engine, e); } else console.log(`  – ${engine} is not here`); continue; }
  for (const t of run.filter(t => t.only)) try { await tried(t, engine, b, b); say(1, `${engine}: ${t.name}`); } catch (e) { say(0, `${engine}: ${t.name}`, e); }
  await b.close();
}
srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
