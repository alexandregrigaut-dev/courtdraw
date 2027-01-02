// The quiz, /what-would-you-play/: five plays that stop, three answers, and the play goes
// on. Where it stops is compared with the plays, and nothing may be kept or given away.
//
// Run: node tests/what-would-you-play.mjs [part of a test name]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { ADDRESS, LESSONS, QUESTIONS, QUIZ_FILE, RESULTS, START, pictureOf, quizPage } from '../scripts/quiz-page.mjs';
import { tried } from './lib/why.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright(), ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only }), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, msg) => assert(JSON.stringify(got) === JSON.stringify(want), `${msg}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`, page = read(QUIZ_FILE), data = JSON.parse(page.match(/id="quiz-data">([\s\S]*?)<\/script>/)[1]);
const RIGHT = QUESTIONS.map(q => q.right), WRONG = RIGHT.map(r => (r + 1) % 3);

// ── The file ─────────────────────────────────────────────────────────────────
test('the page is up to date, with its picture, in the sitemap and in llms.txt', () => {
  assert(quizPage(ROOT) === page, `${QUIZ_FILE} is old: run node scripts/quiz-page.mjs`);
  assert(fs.existsSync(path.join(ROOT, pictureOf(ROOT))), 'the picture is old: run node scripts/quiz-page.mjs --picture'); assert(page.includes(`og:image" content="https://courtdraw.app/${pictureOf(ROOT)}"`), 'og:image');
  assert(read('sitemap.xml').includes(`<loc>${ADDRESS}</loc>`) && read('llms.txt').includes(`](${ADDRESS})`) && page.includes(`<link rel="canonical" href="${ADDRESS}" />`), 'its address'); assert(read('plays/index.html').includes('href="/what-would-you-play/"'), 'no link on /plays/'); assert(!/noindex|data-meta/.test(page), 'hidden, or with the pixel');
  const description = page.match(/name="description" content="([^"]*)"/)[1], title = page.match(/<title>([^<]*)/)[1]; assert(title.length <= 60 && description.length <= 155, `${title.length}, ${description.length}`);
});

test('the right answers stay B, C, A, C, B, and every word of the texts is on the page', () => {
  same(RIGHT.map(r => 'ABC'[r]).join(''), 'BCACB', 'right'); const words = page.replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  for (const t of [...START, ...QUESTIONS.flatMap(q => [q.sport, q.asks, ...q.answers, q.after, q.others])]) assert(words.includes(t), t);
  same(RESULTS.map(r => r.from), [5, 3, 0], 'results'); assert(page.includes('href="/lessons/#free">Get a free lesson<') === LESSONS, 'the lessons');
});

test('the five plays stop at the moment that the words describe', () => {
  const plays = require(path.join(ROOT, 'tactics-library.js')), at = QUESTIONS.map((q, i) => {
    const play = plays.find(p => p.id === q.play), now = play.tokens.map(t => [t.pct[0] * 1000, t.pct[1] * 600]); const back = ([x, y]) => (q.turn ? [1000 - x, 600 - y] : [x, y]); let ball = back(data.questions[i].moves.ball);   // as the play stands in the library
    for (const b of data.questions[i].moves.beats.slice(0, q.stop)) { for (const [t, way] of b.run) now[t] = back(way.at(-1)); if (b.ball) ball = back(b.ball.at(-1)); }
    const who = (team, label) => now[play.tokens.findIndex(t => t.team === team && t.label === label)]; return { ball, who, far: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) };
  });
  const [basketball, football, volleyball, tennis, pickleball] = at;
  { const { ball, who, far } = basketball, me = who('blue', 'PG'); assert(far(ball, me) < 40, 'the ball is mine'); assert(far(who('red', 'C'), me) < 90 && who('red', 'C')[0] < me[0], 'their center is between me and the hoop'); assert(far(who('red', 'PG'), who('blue', 'C')) < 80 && far(who('red', 'PG'), me) > 120, 'my defender is stuck'); }
  { const { ball, who, far } = football, me = who('blue', 'LW'); assert(far(ball, me) < 40, 'the ball is mine'); assert(Math.abs(who('blue', 'LB')[0] - me[0]) < 50 && who('blue', 'LB')[1] < me[1], 'level with me, on the outside'); assert(who('red', 'RB')[0] > me[0], 'their full-back in front of me'); }
  { const { ball, who, far } = volleyball; assert(far(ball, who('blue', 'OH')) < 60, 'the ball is over me'); assert(far(who('red', 'MB'), who('red', 'OPP')) < 60 && Math.abs(who('red', 'OPP')[1] - who('blue', 'OH')[1]) < 40, 'two blockers on the line'); assert(who('red', 'L')[0] > 750, 'the libero is deep'); }
  { const { ball, who, far } = tennis; assert(far(ball, who('blue', 'A')) < 60, 'the ball comes to me'); assert(who('red', 'B')[1] < 190 || who('red', 'B')[1] > 410, 'the other player is off the court'); }
  { const { who } = pickleball; assert(who('blue', 'A1')[0] < 100 && who('blue', 'A2')[0] < 100 && who('red', 'B1')[0] < 700, 'nobody has moved'); }
});

test('the source gives nothing away to somebody who listens, and keeps nothing', () => {
  const main = page.match(/<main>[\s\S]*<\/main>/)[0].replace(/<section id="result"[\s\S]*/, ''), code = page.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  assert(![...main.matchAll(/<svg class[^>]*>/g)].some(m => !m[0].includes('aria-hidden="true"')) && !/<title>/.test(main), 'a drawing says the name of its play');
  assert(!/localStorage|sessionStorage|indexedDB|cookie|location/.test(code), 'it keeps something'); same([...code.matchAll(/(?:push|replace)State\((.*?)\);/g)].map(m => m[1]), ["{ at: k }, ''", "{ at: -1 }, ''"], 'what the browser hears');
  const ids = [...page.matchAll(/ id="([^"]+)"/g)].map(m => m[1]); same(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'an id twice');
});

// ── The page ─────────────────────────────────────────────────────────────────
const NO = JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() });
async function open(b, [width, height] = [390, 664], { calm = true, init, first } = {}) {
  const phone = width < 900, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block', reducedMotion: calm ? 'reduce' : 'no-preference' });
  if (!first) await ctx.addInitScript(v => localStorage.setItem('courtdraw_privacy_choice', v), NO); if (init) await ctx.addInitScript(init);
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(15000); await p.goto(`${BASE}/what-would-you-play/`);
  return { ctx, p };
}
async function play(p, answers) {
  await p.click('#go');
  for (const [i, a] of answers.entries()) { await p.waitForSelector(`#q${i + 1}.stopped`); await p.click(`#q${i + 1} [data-answer="${a}"]`); await p.click(`#q${i + 1} .next`); }
  await p.waitForSelector('#result:not([hidden])');
}
const events = p => p.evaluate(() => dataLayer.filter(x => x[0] === 'event').map(x => [x[1], x[2]].filter(Boolean)));

test('one screen for every question, before and after the answer, on phones, tablets and computers', async b => {
  for (const size of [[320, 568], [375, 553], [390, 664], [568, 320], [844, 340], [744, 1133], [820, 1180], [1180, 820], [1366, 768], [1920, 1000]]) {
    const { ctx, p } = await open(b, size); await p.click('#go');
    for (let i = 0; i < 5; i++) {
      await p.waitForSelector(`#q${i + 1}.stopped`); const look = () => p.evaluate(n => {
        const q = document.querySelector(`#q${n}`), c = q.querySelector('.court').getBoundingClientRect(), svg = q.querySelectorAll('.court > svg:not(.off)'), box = e => e.getBoundingClientRect();
        const seen = [...q.querySelectorAll('button')].filter(e => getComputedStyle(e).visibility === 'visible').map(box);
        return { bottom: box(q).bottom, court: [c.width, c.height].map(Math.round), drawings: svg.length, player: Math.min(...[...svg[0].querySelectorAll('[data-t]')].map(t => box(t).width)), small: seen.filter(r => r.height < 44).length, buttons: seen.length, out: seen.filter(r => r.bottom > innerHeight + 0.5 || r.right > screen.width + 0.5).length,
          lost: [...svg[0].querySelectorAll('[data-t]')].filter(t => { const r = box(t); return r.left < c.left - 4 || r.right > c.right + 4 || r.top < c.top - 4 || r.bottom > c.bottom + 4; }).length, text: Math.min(...[...q.querySelectorAll('p')].map(e => parseFloat(getComputedStyle(e).fontSize))) };
      }, i + 1);
      const before = await look(), where = `${size} question ${i + 1}`;
      assert(before.bottom <= size[1] + 1 && !before.out && !before.small && before.buttons === 3 && before.drawings === 1 && !before.lost, `${where}: ${JSON.stringify(before)}`); assert(before.player >= 20 && before.text >= 14, `${where}, size: ${JSON.stringify(before)}`);
      await p.click(`#q${i + 1} [data-answer="${i % 3}"]`); const after = await look(); assert(after.bottom <= size[1] + 1 && !after.out && !after.small && after.buttons === 1, `${where}, after: ${JSON.stringify(after)}`); same(after.court, before.court, `${where}: the court keeps its size`);
      await p.click(`#q${i + 1} .next`);
    }
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= screen.width || document.documentElement.scrollWidth <= innerWidth), `${size}: too wide`); assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
}, 'browser');

test('on a first visit every answer is on the screen too, below the question about cookies', async b => {
  for (const size of [[320, 568], [390, 664], [820, 1180], [1366, 768]]) {
    const { ctx, p } = await open(b, size, { first: true }); await p.waitForFunction(() => window.courtdrawPrivacy || [...document.querySelectorAll('button')].some(x => x.textContent.trim() === 'Refuse')); await p.click('#go'); await p.waitForSelector('#q1.stopped'); await p.waitForTimeout(200);
    const look = () => p.evaluate(() => { const c = document.querySelector('#q1 .court').getBoundingClientRect(), last = document.querySelector('#q1 [data-answer="2"]').getBoundingClientRect(), bar = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Refuse'); return { court: Math.round(c.height), end: last.bottom, free: !bar || !bar.checkVisibility() || [c.top + 30, last.top + 5].every(y => document.elementFromPoint(c.left + 40, y)?.closest('#q1')) }; });
    const asked = await look(); assert(asked.end <= size[1] && asked.free && asked.court >= 145, `${size}: ${JSON.stringify(asked)}`);
    await p.click('button:text-is("Refuse")'); await p.waitForTimeout(300); const then = await look(); assert(then.court > asked.court && then.end <= size[1], `${size}, answered: ${JSON.stringify([asked, then])}`); await ctx.close();
  }
}, 'browser');

test('the own team plays upwards in every question, and the own player has a ring and the word You', async b => {
  for (const size of [[320, 568], [390, 664], [844, 340], [820, 1180], [1366, 768]]) { const { ctx, p } = await open(b, size); await p.click('#go');
    for (const [i, q] of QUESTIONS.entries()) { await p.waitForSelector(`#q${i + 1}.stopped`); const look = () => p.evaluate(n => { const c = document.querySelector(`#q${n} .court`), box = c.getBoundingClientRect(), mid = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2]; }, men = [...c.querySelectorAll('[data-t]')].map(g => ({ name: g.querySelector('text').textContent, red: g.querySelector('circle').getAttribute('fill') === '#dc2626', at: mid(g.querySelector('circle')), ring: !!g.querySelector('.ring') })), you = c.querySelector('.you').getBoundingClientRect();
      const [X, Y] = mid(c.querySelector('.court-line, rect:nth-of-type(2)') || c); return { X, Y, men, rings: c.querySelectorAll('.ring').length, words: [...c.querySelectorAll('.you')].map(e => e.textContent), inside: you.left >= box.left && you.right <= box.right && you.top >= box.top && you.bottom <= box.bottom, under: men.filter(m => !m.ring && Math.hypot(Math.max(you.left - m.at[0], 0, m.at[0] - you.right), Math.max(you.top - m.at[1], 0, m.at[1] - you.bottom)) < m.at[2] - 2).map(m => m.name), ball: mid(c.querySelector('[data-ball]')), px: you.height }; }, i + 1);
      const at = await look(), me = at.men.find(m => m.ring), where = `${size}, ${q.sport}`, mean = list => list.reduce((n, m) => n + m.at[1], 0) / list.length; same([at.rings, at.words, me.name, at.inside, at.under], [1, ['You'], q.you[0], true, []], where); assert(at.px >= 9, `${where}: the word is ${at.px} high`);
      if (i) assert(mean(at.men.filter(m => m.red)) < mean(at.men.filter(m => !m.red)) - 20, `${where}: the own team plays down`); if ([1, 2].includes(i)) assert(me.at[0] < at.X, `${where}: left is right`);
      await p.click(`#q${i + 1} [data-answer="${q.right}"]`); await p.waitForTimeout(100); await p.click(`#q${i + 1} .next`); }
    await ctx.close(); }
}, 'browser');

test('the Back button goes to the question before, from the first one to the start, and the answers stay', async b => {
  for (const calm of [true, false]) { const { ctx, p } = await open(b, [390, 664], { calm }), seen = () => p.evaluate(() => { const s = document.querySelector('main > section:not([hidden])'), mine = [...s.querySelectorAll('[data-given]')].find(li => !li.querySelector('em').hidden); return [s.id, s.classList.contains('answered'), mine ? Number(mine.dataset.given) : null]; }), address = p.url(), back = async () => { await p.goBack(); await p.waitForTimeout(60); }, given = [1, 0, 2, 1, 0];
    await p.click('#go'); await p.waitForSelector('#q1.stopped'); await back(); same(await seen(), ['start', false, null], 'from the first one, not answered'); await play(p, given); const result = await p.textContent('#h-result'); same(await seen(), ['result', false, null], 'the result');
    for (let i = 4; i >= 0; i--) { await back(); same(await seen(), [`q${i + 1}`, true, given[i]], `back at question ${i + 1}`); assert(await p.locator(`#q${i + 1} .next`).isVisible() && !await p.locator(`#q${i + 1} [data-answer="0"]`).isVisible(), 'only Next'); same(await p.evaluate(() => document.activeElement.className), 'after', 'the focus'); if (i === 2) { await p.goForward(); await p.waitForTimeout(60); same(await seen(), ['q4', true, given[3]], 'forward'); await back(); } }
    await back(); same(await seen(), ['start', false, null], 'the start'); await p.click('#go'); for (let i = 1; i <= 5; i++) { same(await seen(), [`q${i}`, true, given[i - 1]], `again question ${i}`); await p.click(`#q${i} .next`); } same([await p.textContent('#h-result'), p.url(), (await events(p)).map(e => e[0])], [result, address, ['quiz_started', 'quiz_finished']], 'the same result, one address, counted once');
    await p.reload(); await p.waitForTimeout(100); same(await seen(), ['start', false, null], 'after a reload'); await back(); same(await seen(), ['start', false, null], 'and back: nothing is kept'); await p.click('#go'); await p.waitForSelector('#q1.stopped'); same(p.errors, [], 'errors'); await ctx.close(); }
  const { ctx, p } = await open(b, [390, 664]); await p.click('#go'); await p.waitForSelector('#q1.stopped'); await p.click('#q1 [data-answer="1"]'); await p.click('#q1 .next'); await p.waitForSelector('#q2.stopped'); await p.goBack(); await p.click('#q1 .next'); await p.waitForSelector('#q2.stopped:not(.answered)'); await p.click('#q2 [data-answer="2"]'); assert(await p.locator('#q2.answered').isVisible(), 'the next one can be answered'); await ctx.close();
}, 'browser');

if (LESSONS) test('the last button of the result leads to the free lessons, and only those are shown', async b => {
  for (const size of [[320, 568], [390, 664], [844, 340], [820, 1180], [1366, 768]]) { const { ctx, p } = await open(b, size); await play(p, RIGHT);
    const all = await p.locator('#result .buttons > *').evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return { text: e.firstChild.textContent, high: r.height >= 44, wide: r.left >= 0 && r.right <= innerWidth, cut: e.scrollWidth > e.clientWidth + 1 }; }));
    same(all.map(x => x.text), ['Send it to a coach', 'Open this play on the board', 'Get a free lesson'], `${size}`); assert(all.every(x => x.high && x.wide && !x.cut), `${size}: ${JSON.stringify(all)}`);
    await p.click('#lessons'); await p.waitForURL(`${BASE}/lessons/#free`); await p.waitForSelector('main.only-free'); const shown = await p.evaluate(() => ({ chosen: document.querySelector('.sports [aria-current]').textContent, lessons: [...document.querySelectorAll('main .card')].filter(e => e.checkVisibility()).map(e => e.querySelector('.pro').textContent) }));
    same(shown, { chosen: 'Free', lessons: ['Free', 'Free', 'Free', 'Free', 'Free'] }, `${size}, the lessons`); same(p.errors, [], 'errors'); await ctx.close(); }
}, 'browser');

test('the play moves, stops without the answer, and goes on, the same after a wrong one', async b => {
  await Promise.all([RIGHT, WRONG].map(async answers => {
    const { ctx, p } = await open(b, [390, 664], { calm: false }); await p.click('#go');
    for (const i of [0, 4]) {
      if (i) for (let k = 1; k < 4; k++) { await p.waitForSelector(`#q${k + 1}.stopped`); await p.click(`#q${k + 1} [data-answer="0"]`); await p.click(`#q${k + 1} .next`); }
      const where = () => p.evaluate(n => [...document.querySelectorAll(`#q${n} .upright [data-t]`), document.querySelector(`#q${n} .upright [data-ball]`)].map(g => (g.getAttribute('transform') || '').match(/-?[\d.]+/g)?.map(v => Math.round(v)).join(' ') || '0 0').join('|'), i + 1);
      const q = data.questions[i], first = await where(); await p.waitForSelector(`#q${i + 1}.stopped`); const still = await where(); if (q.stop) assert(still !== first, 'it has not moved'); await p.waitForTimeout(500); same(await where(), still, 'it stands');
      const later = [...new Set(q.moves.beats.slice(q.stop).flatMap(x => x.lines))]; assert(later.length && await p.evaluate(([n, lines]) => lines.every(a => [...document.querySelectorAll(`#q${n} [data-a="${a}"]`)].every(g => getComputedStyle(g).visibility === 'hidden')), [i + 1, later]), 'an arrow shows what comes');
      await p.click(`#q${i + 1} [data-answer="${answers[i]}"]`); await p.waitForTimeout(q.moves.beats.slice(q.stop).reduce((n, x) => n + x.ms + 350, 900)); const end = await where(); assert(end !== still, 'it does not go on');
      const ball = q.moves.beats.reduce((at, x) => (x.ball ? x.ball.at(-1) : at), q.moves.ball), got = end.split('|').at(-1).split(' ').map(Number); assert(Math.hypot(got[0] - ball[0], got[1] - ball[1]) < 40, `the ball ends at ${got}, not ${ball}`);
      same(await p.evaluate(n => [document.querySelector(`#q${n} .right`).checkVisibility(), document.querySelectorAll(`#q${n} [data-given]:not([hidden])`).length, document.querySelectorAll(`#q${n} em:not([hidden])`).length, document.querySelectorAll(`#q${n} .later`).length], i + 1), [true, answers === RIGHT ? 1 : 2, 1, 0], 'the right answer, and mine');
      if (!i) await p.click(`#q${i + 1} .next`);
    }
    assert(!p.errors.length, p.errors.join()); await ctx.close();
  }));
}, 'browser');

test('with less motion the play goes step by step', async b => {
  const { ctx, p } = await open(b); await p.click('#go'); await p.waitForSelector('#q1.stopped', { timeout: 500 });
  const ball = () => p.evaluate(() => document.querySelector('#q1 .upright [data-ball]').getAttribute('transform')), seen = new Set([await ball()]); await p.click('#q1 [data-answer="1"]');
  for (let i = 0; i < 20; i++) { seen.add(await ball()); await p.waitForTimeout(100); } assert(seen.size === 3, `${seen.size} places of the ball, not 3`); await ctx.close();
}, 'browser');

test('by keyboard, and what a screen reader hears', async b => {
  const { ctx, p } = await open(b, [1366, 768]), on = () => p.evaluate(() => { const e = document.activeElement; return e.id || e.className || e.dataset.answer; });
  await p.focus('#go'); await p.keyboard.press('Enter'); same(await on(), 'h1', 'the question'); await p.keyboard.press('Tab'); same(await on(), '0', 'answer A'); await p.keyboard.press('Tab'); await p.keyboard.press('Enter');
  same(await on(), 'after', 'the answer'); await p.keyboard.press('Tab'); same(await on(), 'btn next', 'Next'); await p.keyboard.press('Enter'); same(await on(), 'h2', 'the second question');
  for (let i = 2; i <= 5; i++) { await p.keyboard.press('Tab'); await p.keyboard.press('Space'); await p.keyboard.press('Tab'); await p.keyboard.press('Space'); } same(await on(), 'h-result', 'the result'); await ctx.close();
}, 'browser');

test('the three results, the line to send, and the play on the board', async b => {
  for (const [score, from] of [[0, 0], [2, 0], [3, 3], [4, 3], [5, 5]]) {
    const { ctx, p } = await open(b, [390, 664], { init: () => { Object.defineProperty(navigator, 'share', { value: async x => { window.shared = x; } }); } }), r = RESULTS.find(x => x.from === from), say = t => t.replace('{score}', score);
    await play(p, RIGHT.map((a, i) => (i < score ? a : WRONG[i]))); same([await p.textContent('#h-result'), await p.textContent('#result-text')], [say(r.head), r.text], score);
    const open_ = QUESTIONS[Math.min(score, 4)]; same(await p.getAttribute('#board', 'href'), `/app?play=${open_.play}`, 'the first one that was missed'); same(await p.locator('.plays .right').count(), score, 'ticks');
    await p.tap('#send'); await p.waitForFunction(() => window.shared); same(await p.evaluate(() => window.shared), { text: say(r.send) }, 'the line'); assert(r.send.includes('courtdraw.app/what-would-you-play'), 'the address');
    same(await events(p), [['quiz_started'], ['quiz_finished', { right: score }], ['quiz_sent']], 'counted');
    same(await p.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage), document.cookie, location.pathname + location.search + location.hash]), [['courtdraw_privacy_choice'], [], '', '/what-would-you-play/'], 'kept'); assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
  // A computer without the sharing of a phone: the line is copied, or shown.
  const { ctx, p } = await open(b, [1366, 768], { init: () => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } } }); } });
  await play(p, RIGHT); await p.click('#send'); await p.waitForFunction(() => window.copied); assert((await p.textContent('#sent')).startsWith('Copied'), 'says so'); await p.click('#board'); await p.waitForFunction(() => typeof state !== 'undefined' && state.courtId === 'pickleball' && document.querySelector('.player-token')); await ctx.close();
}, 'browser');

const only = process.argv[2], run = tests.filter(t => !only || t.name.includes(only)); let bad = 0, ran = 0;
const say = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n')[0]}`); };
for (const t of run.filter(t => !t.only)) try { await t.fn(); say(1, t.name); } catch (e) { say(0, t.name, e); }
for (const engine of run.some(t => t.only) ? (process.env.ENGINES || 'chromium,webkit').split(',').filter(e => e !== 'none') : []) {
  let b;
  try { b = await pw[engine].launch(); } catch (e) { if (process.env.CI) { say(0, engine, e); } else console.log(`  – ${engine} is not here`); continue; }
  for (const t of run.filter(t => t.only)) try { await tried(t, engine, b, b); say(1, `${engine}: ${t.name}`); } catch (e) { say(0, `${engine}: ${t.name}`, e); }
  await b.close();
}
srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
