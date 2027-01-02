// The words on the site: every sentence has to be true for a visitor on the
// free plan. The numbers come from the list of courts in the app, so a new
// court makes this fail until the pages say the new number.
//
// The files are read as they are served; the last tests open the real pages in
// Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/words.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GUIDE_FILE, aboutOthers } from '../scripts/guide-compare.mjs';
import { createRequire } from 'node:module';
import { tried } from './lib/why.mjs';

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

const { PLAY_PAGES } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const dirs = (at, ends) => fs.readdirSync(path.join(ROOT, at)).filter(d => d.endsWith(ends) && fs.existsSync(path.join(ROOT, at, d, 'index.html'))).map(d => path.posix.join(at, d, 'index.html'));
const SPORT = dirs('.', '-tactics-board').filter(f => !f.startsWith('guides'));
const GUIDES = dirs('guides', '');
const PAGES = ['index.html', 'compare/index.html', 'clubs/index.html', 'sports/index.html', 'guides/index.html', 'pe-teachers/index.html', 'community.html', 'profile.html',
  'login.html', 'success.html', 'join-club.html', 'terms.html', '404.html', 'embed.html', 'courtdraw-app.html', 'manifest.json', 'llms.txt', 'package.json', ...SPORT, ...GUIDES, 'plays/index.html', ...PLAY_PAGES.map(p => `plays/${p.sport}/${p.slug}/index.html`)];
const MADE = ['scripts/generate-seo-pages.js', 'scripts/generate-seo-pages.py', 'scripts/generate-guides.py',
  // The emails are not in here: their words go to customers and are changed apart.
  'netlify/functions/play-page.js', 'netlify/functions/share-page.js'];
// Not the legal pages (terms.html): they stay as they are.

// What a visitor or a search engine reads: no styles, scripts or comments, but
// the structured data and the descriptions.
function words(file) {
  let s = read(file);
  if (file.endsWith('.html')) {
    const kept = [...s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n')
      + [...s.matchAll(/<meta [^>]*content="([^"]*)"/g)].map(m => m[1]).join('\n');
    s = kept + '\n' + s.replace(/<!--[\s\S]*?-->/g, '').replace(/<(style|svg)\b[\s\S]*?<\/\1>/g, '').replace(/<script\b[\s\S]*?<\/script>/g, '');
    s = s.replace(/<\/?(strong|em|b|span|a)\b[^>]*>/g, '');
  }
  return s.replace(/&amp;/g, '&').replace(/\\u2014|&mdash;/g, '—').replace(/\\u2019|’|&#39;/g, "'").replace(/[ \t]+/g, ' ');
}
const found = (files, re, get = words) => files.flatMap(f => [...get(f).matchAll(re)].map(m => `${f}: ${m[0].trim().slice(0, 110)}`));

function counts() {
  const app = read('courtdraw-app.html'), at = app.indexOf('const COURTS = ['), list = app.slice(at, app.indexOf('\n];', at));
  const ids = [...list.matchAll(/^\s*\{?\s*id:\s*'(\w+)'/gm)].map(m => m[1]).filter(id => id !== 'whiteboard');
  return { courts: ids.length, sports: new Set(ids.map(id => id.replace(/_(singles|doubles|full|half)$/, ''))).size };
}

// ── (a) the numbers ─────────────────────────────────────────────────────────
test('the site says how many courts and sports the app really has', () => {
  const n = counts(), inLibrary = new Set(createRequire(import.meta.url)('../tactics-library.js').map(p => p.sport)).size;
  assert(n.courts > 30 && n.sports > 25, JSON.stringify(n));
  const wrong = [];
  for (const f of [...PAGES, ...MADE]) {
    // The library has plays in fewer sports than we have courts: "plays in 27 sports" says how many.
    for (const m of read(f).matchAll(/\b(\d+)(\+?)(?: |&nbsp;|<[^>]+>)*((?:[A-Za-z-]+ ){0,2}?)(sports?|courts?|pitch(?:es)?)\b/gi)) {
      const v = +m[1]; if (v < 25 || v > 60) continue;
      if (/^(sports?)$/i.test(m[4]) && v === n.sports && !m[2]) continue;
      if (/^(courts?)$/i.test(m[4]) && v === n.courts && !m[2]) continue;
      if (/^sports$/i.test(m[4]) && v === inLibrary && !m[2] && /\b(?:plays in (?:each of )?|two in each of )$/.test(read(f).slice(0, m.index))) continue;
      wrong.push(`${f}: ${m[0]}`);
    }
    for (const m of read(f).matchAll(/\b3[4-9]\+|\b3[4-9] more\b|thirty more/g)) wrong.push(`${f}: ${m[0]}`);
  }
  none(wrong);
  assert(words('index.html').includes(`${n.sports} sports`) && words('index.html').includes(`${n.courts} `), 'the homepage names neither');
});

test('the year at the end of every page is the one of sync-plays.mjs, which writes it everywhere', async () => {
  const { YEAR, counted } = await import(pathToFileURL(path.join(ROOT, 'scripts/sync-plays.mjs')).href), out = []; let n = 0; assert(YEAR >= 2027, `YEAR ${YEAR}`);
  const walk = dir => { for (const f of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const at = path.posix.join(dir, f.name); if (/^(node_modules|tests|netlify|match-day|\.)/.test(f.name)) continue; if (f.isDirectory()) walk(at); else if (/\.html$|^generate-.*\.(js|py)$/.test(f.name)) for (const m of read(at).matchAll(/(?:©|&copy;) *(\d{4})/g)) { n++; if (+m[1] !== YEAR) out.push(`${at}: ${m[1]}`); } } };
  walk('.'); none(out); assert(n > 130, `only ${n} pages`); assert(counted('<p>© 2026 CourtDraw. Season 2026, 3 plays.</p>', []) === `<p>© ${YEAR} CourtDraw. Season 2026, 3 plays.</p>`, 'more than the footer changes');
});
test('the privacy page says that training sessions are copied to the account with Pro or Club', () => {
  assert(read('privacy.html').includes('When you are signed in and have Pro or Club, your training sessions are copied to our database too, so that you find them on your other devices.'), 'it does not');
});
test('the privacy page says where the reference of an ad goes', () => {
  assert(read('privacy.html').includes('If you come from an ad, its reference in the address goes with you to our next page. We do not save it in our database. Google Analytics and Meta get it only if you accept. If you sign in with Google, Google Firebase receives the address of the page, including this reference.'), 'it does not');
});

test('the generators take the numbers from the list of courts', async () => {
  const file = path.join(ROOT, 'scripts/court-count.js');
  assert(fs.existsSync(file), 'scripts/court-count.js is missing');
  const n = counts(), got = require(file);
  assert(got.COURTS === n.courts && got.SPORTS === n.sports, JSON.stringify(got));
  none(MADE.slice(0, 3).filter(f => /\b(33|38) (sports?|courts?)\b/i.test(read(f)) || !/court-count/.test(read(f))));
});

// ── (b) one court is free, not one sport ────────────────────────────────────
test('the free plan is one court everywhere, never one sport', () => {
  none(found([...PAGES, ...MADE], /\bone sport\b(?! still| and stretched)[^.<]{0,40}\bfree|\bfree[^.<]{0,60}\b(one|1|single) sport\b|limited to one sport|one sport is free|all court variants[^.<]*|switch sport in one tap/gi, f => f.endsWith('.html') ? words(f) + (f === 'courtdraw-app.html' ? read(f) : '') : read(f)));
});

test('half and full court are promised for basketball and football only, and where the free plan is explained', () => {
  const says = { 'index.html': 'Basketball and football: half and full court.', 'pe-teachers/index.html': 'Basketball and football: half and full court.', 'courtdraw-app.html': 'Basketball and football: half and full court.',
    'basketball-tactics-board/index.html': 'Basketball: half and full court.', 'football-tactics-board/index.html': 'Football: half and full pitch.' };
  const wrong = Object.keys(says).filter(f => !read(f).includes(says[f]));
  for (const f of [...PAGES, ...MADE]) for (const m of read(f).matchAll(/(.{0,26})\bhalf and full (court|pitch)(?! are)/gi)) {
    if (!/(Basketball and football|Basketball|Football): $/.test(m[1])) wrong.push(`${f}: ${m[0]}`);
    if (!says[f]) wrong.push(`${f} is about another sport: ${m[0]}`);
  }
  // In the questions too, for people and for search engines.
  for (const f of Object.keys(says).filter(f => /index/.test(f) && !/pe-/.test(f))) if (read(f).split(says[f]).length < 4) wrong.push(`${f}: plan, question and search data`);
  none(wrong);
});

// ── (c) (d) what is Pro says so ─────────────────────────────────────────────
test('a sentence about PDF, phases or animation says that it is Pro', () => {
  const bad = [], others = aboutOthers(ROOT);
  for (const f of [...SPORT, ...GUIDES, 'sports/index.html', 'llms.txt', 'manifest.json']) {
    // A table row or a card is judged as a whole, prose sentence by sentence.
    for (const block of words(f).replace(/<h3>Pro adds<\/h3>\s*<ul>[\s\S]*?<\/ul>/, '').split(/<\/(?:p|li|tr|h1|h2|h3|div|summary)>|\n\n|",?\n/)) {
      const text = block.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      for (const s of text.split(/(?<=[.!?])\s+/)) {
        if (!/\bPDF\b|\bmulti-phase\b|\bmultiple phases\b|\bseparate phases?\b|two-phase (animation|play)|\banimat(e|ed|ion|ing)\b|phase system/i.test(s)) continue;
        // Match Chart is another app: its PDF comes with it. The guide to sessions says at the top that Session Builder is Pro.
        if (/match point by point|stats as a|check whether the tool/.test(s) || /training-session-plan/.test(f)) continue;
        // One own play moves for free: the heading of the part that says so (tests/free-moving-words.mjs).
        if (s.trim() === 'Animate Your Own Plays') continue;
        if (f === GUIDE_FILE && others.includes(s.trim())) continue;   // about another tool, in the comparison
        if (!/\bPro\b|\bClub\b|paid plans| — /.test(/<td/.test(block) ? text : /part of Pro|\bone play of your own\b/i.test(text) ? 'Pro' : s.replace(/ — /g, ' '))) bad.push(`${f}: ${s.trim().slice(0, 400)}`);
      }
    }
  }
  none(bad);
});

// ── (e) (f) the homepage ────────────────────────────────────────────────────
test('the homepage promises no court it does not have', () => {
  none(found(['index.html'], /covers every court[^<]*|no templates?\b[^<]*|accurate to regulation size|regulation courts?|correct proportions|all sports<|— 200\+ plays, all sports/gi));
  assert(words('index.html').includes(`A Tactics Board for ${counts().sports} Sports`), 'the heading');
});
test('courts are described as drawn to scale, not as regulation size', () => {
  none(found([...PAGES, ...MADE], /regulation[- ](size|courts?|dimensions?)|real court and pitch dimensions/gi));
});

// ── (g) the comparison ──────────────────────────────────────────────────────
test('the comparison says nothing about competitors that is not proven', () => {
  none(found(['compare/index.html', 'clubs/index.html', 'llms.txt'], /~ ?8\b|eight or so|(most|where most) tactics boards[^.]*|football or a handful|a handful of others|several times higher|most of this category[^.]*|almost every tool[^.]*|\$\d[\d.,]*/gi));
});

// ── (h) the sharing guide ───────────────────────────────────────────────────
test('the sharing guide names the buttons the app has', () => {
  const f = ['guides/share-tactics-board-whatsapp/index.html', 'scripts/generate-guides.py'];
  none(found(f, /\b(tap|press|click) export\b|in 10 seconds|<h\d>export<\/h\d>/gi, read));
  assert(/tap PNG/i.test(words(f[0])) && /tap Share/i.test(words(f[0])), 'PNG and Share are named');
});

// ── (i) one wording for the end of the trial ────────────────────────────────
test('the trial is free until it ends, in one wording', () => {
  none(found([...PAGES, ...MADE], /(before|until|charged? on) day (7|8|seven|eight)|by day 7/gi, f => read(f).replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '')));
});

// ── (j) where plays are kept ────────────────────────────────────────────────
test('stored on the device only is said for people without an account', () => {
  none(found(PAGES, /no cloud needed/gi));
  assert(/on this device only\. A free account keeps them/.test(words('index.html')), 'the homepage names the account');
});

// ── (k) (l) (m) links and prices on the sport pages ─────────────────────────
test('the library links on the sport pages open the library', () => {
  const bad = [];
  for (const f of SPORT) for (const m of read(f).matchAll(/<a [^>]*href="([^"]*)"[^>]*>([^<]*Community Librar[^<]*)<\/a>/g)) if (m[1] !== '/community') bad.push(`${f}: ${m[2].trim()} → ${m[1]}`);
  none(bad);
});
test('no page promises a price in your own currency: Stripe holds euro only', () => {
  none(found([...PAGES, ...MADE], /\bown currency|local currency|currency where available/gi, f => read(f).replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '')));
  assert(/Free on one court · Pro from €6\/month · Club from €99\/year<\/p>/.test(read('squash-tactics-board/index.html')), 'the line of prices');
});

test('the sport pages without plays of their own say what the board does, and no more', () => {
  const old = SPORT.filter(f => !/class="sp-hero ad-hero"/.test(read(f))), runs = { 'water-polo': 'swims', 'table-tennis': 'footwork', 'american-football': 'routes and runs' }; assert(old.length === 19, `${old.length} pages`);
  none(found([...PAGES, ...MADE], /in 60 seconds|Works on iPad offline|offline courtside|one-tap access|No drawing experience|completely free to start|loads instantly|fully offline|no signal\.|Free forever ·/g, f => read(f)));
  none(found(old, /dashed arrows for off-ball|arrows for passes and runs|player tokens into position/gi, f => read(f)));
  for (const f of old) {
    const s = read(f), slug = f.split('-tactics-board')[0], faq = [...s.matchAll(/<div class="faq-item">\s*<h3>([^<]*)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(m => [m[1], m[2]].map(t => t.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').replace(/&#39;/g, "'").trim()));
    if (slug !== '5-a-side') assert(s.includes(`dashed arrows for ${runs[slug] || 'runs'}`), `${f}: what a dashed arrow is`);
    const told = JSON.parse(s.match(/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(g => g['@type'] === 'FAQPage').mainEntity.map(q => [q.name, q.acceptedAnswer.text]);
    assert(faq.length >= 3 && told.length === faq.length, `${f}: ${told.length} questions for a search engine, ${faq.length} on the page`); for (const [i, [q, a]] of faq.entries()) if (/free|offline|draw/i.test(q)) assert(told[i][1] === a, `${f}: two answers to "${q}"\n${told[i][1]}\n${a}`);
  }
});

// ── (n) the right English for each sport ────────────────────────────────────
test('the football page is also about soccer', () => {
  const s = read('football-tactics-board/index.html');
  assert(/<h3>[^<]*soccer[^<]*<\/h3>/.test(s), 'its question');
  assert(/soccer/i.test(words('football-tactics-board/index.html').match(/sp-body[\s\S]*?<\/p>/)[0]), 'first paragraph');
});
test('no touchline where the sport has none', () => {
  const none_ = SPORT.filter(f => /^(tennis|beach-tennis|pickleball|padel|padbol|squash|badminton|table-tennis|racquetball|basketball|netball|volleyball|beach-volleyball|american-football|ice-hockey|roller-hockey|water-polo|korfball|floorball|lacrosse|fistball)-/.test(f));
  assert(none_.length >= 18, String(none_.length));
  none(found([...none_, 'guides/tennis-drill-diagrams-for-coaches/index.html', 'guides/how-to-plan-a-junior-tennis-lesson/index.html', 'guides/padel-positioning-drills-for-beginners/index.html'], /touchlines?/gi));
});
test('the league of Australian rules is named in one sentence on its own page, and nowhere else', () => {
  const SAID = '<p>Many people call the game footy or AFL, after its biggest league. CourtDraw has no connection with the league.</p>', own = 'australian-rules-tactics-board/index.html';
  assert(read(own).split(SAID).length === 2, 'the sentence is not there once');
  const plays = fs.readdirSync(path.join(ROOT, 'plays/australian-rules')).map(d => `plays/australian-rules/${d}/index.html`).filter(f => fs.existsSync(path.join(ROOT, f)));
  for (const f of [...new Set([...PAGES, own, ...plays, 'courtdraw-app.html', 'tactics-library.js', 'llms.txt'])]) assert(!/\bAFL\b|\bfooty\b/i.test(f === own ? read(f).replace(SAID, '') : read(f)), f);
});
test('netball in the words of netball', () => {
  none(found(['netball-tactics-board/index.html'], /no-run rule|\bcenter (third|pass|circle)|man-to-man|on the new ball-holder within three seconds/gi));
  assert(/footwork rule/.test(words('netball-tactics-board/index.html')), 'footwork rule');
});
test('one spelling on a page', () => {
  const UK = /\b(defences?|centres?|centred|colours?|customise|metres?|programmes?|organis(?:e|es|ed|ing|ation)|neutralis\w+|visualis\w+|maximise|minimis\w+|prioritise|recognising|analysed|favour\w*|specialised)\b/gi;
  const US = /\b(defenses?|centers?|centered|colors?|customize|meters?|organiz(?:e|es|ed|ing|ation)|neutraliz\w+|visualiz\w+|maximize|minimiz\w+|prioritize|recognizing|analyzed|favor\w*|specialized|offenses?)\b/gi;
  const bad = [];
  for (const f of [...SPORT, ...GUIDES, 'compare/index.html', 'clubs/index.html', 'index.html']) {
    const s = words(f).replace(/<[^>]+>/g, ' '), uk = s.match(UK) || [], us = s.match(US) || [];
    if (uk.length && us.length) bad.push(`${f}: ${uk[0]} / ${us[0]}`);
  }
  none(bad);
});

// ── (o) (p) in the browser ──────────────────────────────────────────────────
const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/app$/, '/courtdraw-app.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const FIREBASE = `
const none = () => ({});
export const initializeApp = none, getFirestore = none, doc = none, collection = none, arrayUnion = none;
export const getAuth = () => ({ currentUser: null, authStateReady: async () => {} });
export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(null), 0); return () => {}; };
const later = async () => ({ exists: () => false, data: none, docs: [], forEach() {}, empty: true });
export const getDoc = later, getDocs = later, setDoc = later, deleteDoc = later;
export const signOut = later, signInWithPopup = later, setPersistence = later, updateProfile = later,
  createUserWithEmailAndPassword = later, signInWithEmailAndPassword = later, sendPasswordResetEmail = later;
export const getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;
async function open(b, url) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  const p = await ctx.newPage();
  await p.goto(BASE + url);
  return p;
}
for (const [how, close] of [['the cross', p => p.locator('#modal-welcome .modal-close').click()], ['Escape', p => p.keyboard.press('Escape')]]) {
  test(`closing the first window with ${how} opens the choice of court`, async b => {
    const p = await open(b, '/courtdraw-app.html');
    await p.waitForSelector('#modal-welcome.open', { timeout: 15000 });
    await close(p);
    await p.waitForSelector('#modal-court-picker.open', { timeout: 5000 });
    assert(!await p.locator('#modal-welcome.open').count(), 'the first window is still there');
  }, 'browser');
}
test('the sign-in page speaks to new people too', async b => {
  let p = await open(b, '/login.html');
  const h = await p.locator('.card-header h1').innerText();
  assert(!/welcome back/i.test(h) && /sign in/i.test(h), h);
  p = await open(b, '/login.html?next=/courtdraw-app.html');
  const s = await p.locator('.card-header p').innerText();
  assert(/free account/i.test(s) && /another device|any device/i.test(s), s);
}, 'browser');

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
