// The ten automatic emails, word for word: the HTML and the plain text say the
// same. Nothing is sent, the letters are only made.
//
// Run: node tests/email-texts.mjs
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url), Module = require('module');
Object.assign(process.env, { PUBLIC_URL: 'https://courtdraw.app', APP_URL: 'https://courtdraw.app', INTERNAL_SECRET: 'test-secret', FIREBASE_PRIVATE_KEY: 'x', UNSUBSCRIBE_SECRET: 'x' });
const tests = [], test = (name, fn) => tests.push({ name, fn });
const assert = (yes, message) => { if (!yes) throw new Error(message || 'assertion failed'); };

let last;
const load = Module._load;
Module._load = function (request) { if (request === 'firebase-admin') return { apps: [{}], auth: () => ({}), firestore: () => ({}) }; return request === 'resend' ? { Resend: class { constructor() { this.emails = { send: async m => { last = m; return {}; } }; } } } : load.apply(this, arguments); };
const { handler } = require(path.join(ROOT, 'netlify/functions/send-email.js')), settings = require(path.join(ROOT, 'netlify/functions/_email-settings.js'));
async function mail(template, data) {
  const r = await handler({ httpMethod: 'POST', headers: { 'x-internal-secret': 'test-secret' }, body: JSON.stringify({ template, email: 'coach@example.com', templateData: data && (typeof data === 'boolean' ? { _isPaid: data } : { _opts: data }) }) });
  assert(r.statusCode === 200, `${template}: ${r.statusCode} ${r.body}`); return last;
}
// What a reader sees of the HTML, and its links.
const seen = html => html.replace(/<head[\s\S]*?<\/head>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&bull;/g, '-').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&copy;/g, '©').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const flat = s => s.replace(/\s+/g, ' ').trim();

const library = require(path.join(ROOT, 'tactics-library.js')), plays = library.length, sports = new Set(library.map(p => p.sport)).size;
const courts = [...fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8').match(/const COURTS = \[[\s\S]*?\n\];/)[0].matchAll(/^\s*\{\s*id:\s*'(\w+)'/gm)].filter(m => m[1] !== 'whiteboard').length;
const teams = Object.keys((await import('../match-day/teams.mjs')).SPORTS).length;
const APP = 'https://courtdraw.app', active = { count: 4, spotlightName: 'Corner "B" <2>', spotlightSport: 'Football' };
const matchChart = 'Also new — Match Chart';

// template, data, subject, title, paragraphs, button, where it leads
const TEN = [
  ['welcome', undefined, 'Welcome to CourtDraw. Watch one play first', 'Watch one play first', ['Your account is ready.', 'The quickest way to see what CourtDraw does: choose your sport, open a play and press Play. You see who moves, where and when.', `Two plays in each of ${sports} sports move for free. You can open all the others as a drawing.`, 'Your own board is free too: one court, three saved plays and one training session.'], 'Watch a play', '/plays/'],
  ['dripDay2', undefined, 'Your next training, on your phone', 'Plan your next training', ['Put your training together: a warm-up, a play, a game, each with its minutes.', 'On court you press Start. The phone shows what you do now, how much time is left and what comes next.', 'One session is free, and you can change it as often as you like. Want to see one first? Press "Try an example".'], 'Plan my training', '/courtdraw-app.html?sessions=1'],
  ['dripDay5', undefined, 'Who has played less so far?', 'Fair minutes, without counting', ['In the middle of a match it is hard to know who has played enough.', 'Type your players in Match Day. It makes a plan with fair minutes and shows who changes, and when. For the next match, press "Keep for next match": players who had less get more.', `It is free, for ${teams} team sports, and you don't need an account.`, 'You coach tennis, badminton or pickleball? The first lesson is free: courtdraw.app/lessons'], 'Open Match Day', '/match-day/'],
  ['dripDay10', undefined, 'What Pro adds, and what stays free', 'What Pro adds', ['Your free plan stays as it is. It has no end date.', 'Pro is for coaches who want more:', `- all ${plays} ready-made plays move - your own plays move too, in up to 5 steps - as many plays and training sessions as you like - all ${courts} courts - pictures and PDF without our mark`, 'Try it free for 7 days. You need a card to start. Cancel before the trial ends and you pay nothing.'], 'See Pro and the price', '/#pricing'],
  ['reengageZeroPlays', false, "You don't have to start with an empty court", 'Start from a ready-made play', [`Open one of the ${plays} ready-made plays and look at it step by step. You read what every player does, and which mistakes to watch for.`, 'Is it a play for your own free court? Then move the players, change a line and save it as yours.'], 'Choose a play', '/courtdraw-app.html?community=1'],
  ['reengageZeroPlays', true, "You don't have to start with an empty court", 'Start from a ready-made play', [`Open one of the ${plays} ready-made plays and watch it move.`, 'Then make it yours: move the players, change a line, add a step and save it for your team.'], 'Choose a play', '/courtdraw-app.html?community=1'],
  ['reengageEmptySessionsFree', undefined, 'See a training run before you plan one', 'Try the example first', ['Open Training and press "Try an example". You see a warm-up, two plays that move and a game, one after the other, with the clock.', 'Nothing of the example is kept, so you can press everything.', 'Then make your own. One session is free.'], 'See the example', '/courtdraw-app.html?sessions=1'],
  ['reengageEmptySessionsPaid', undefined, 'Plan the training once, then press Start', 'Your next training, ready for the court', ['Open Training and choose your plays: your own, ready-made ones, or both. Add a warm-up and breaks, and give each block its minutes.', 'On court you press Start. The screen shows what you do now, how much time is left and what comes next.', 'You can also send the session by link, for example to your assistant.'], 'Plan a session', '/courtdraw-app.html?sessions=1'],
  ['weeklyDigestFree', undefined, `${plays} plays to look at before your next training`, 'One new idea for your next training', [`There are ${plays} ready-made plays in ${sports} sports. Each one shows the steps, what to say to your players and the mistakes to watch for. Two in each sport move for free.`, 'Take one, and try it in your next training.', 'Also free: one training session, Match Day for fair minutes, and the first lesson in seven sports at courtdraw.app/lessons'], 'Choose a play', '/plays/'],
  ['weeklyDigestActive', active, 'You saved 4 plays in the last 30 days', '4 new plays in 30 days', [{ html: 'Your latest: ⚽ Corner "B" <2> Football', text: 'Your latest: Corner "B" <2> (Football)' }, 'Use it in your next training: put it in a session, give it its minutes, and start it on court.'], 'Plan a session', '/courtdraw-app.html?sessions=1'],
  ['weeklyDigestActive', { ...active, count: 1 }, 'You saved 1 play in the last 30 days', '1 new play in 30 days', [{ html: 'Your latest: ⚽ Corner "B" <2> Football', text: 'Your latest: Corner "B" <2> (Football)' }, 'Use it in your next training: put it in a session, give it its minutes, and start it on court.'], 'Plan a session', '/courtdraw-app.html?sessions=1'],
  ['weeklyDigestLapsed', { lastPlayName: 'Corner "B" <2>', lastPlaySport: 'Football' }, `${plays} plays that move, ready for your next training`, 'Need an idea for your next training?', [`All ${plays} ready-made plays move for you. Open one, change what you like and save it as yours.`, 'Your last saved play was Corner "B" <2> (Football). It is still there.'], 'Choose a play', '/courtdraw-app.html?community=1'],
  ['weeklyDigestLapsed', {}, `${plays} plays that move, ready for your next training`, 'Need an idea for your next training?', [`All ${plays} ready-made plays move for you. Open one, change what you like and save it as yours.`], 'Choose a play', '/courtdraw-app.html?community=1'],
];
const NAMES = [...new Set(TEN.map(t => t[0]))];

test('the ten texts are word for word as agreed, in the HTML and in the plain text', async () => {
  const wrong = [];
  for (const [template, data, subject, title, parts, button, to] of TEN) {
    const m = await mail(template, data), at = `${template} ${data === true ? '(paid)' : ''}`, html = seen(m.html), text = flat(m.text);
    if (m.subject !== subject) wrong.push(`${at}: subject "${m.subject}"`);
    const all = kind => parts.map(p => p[kind] ?? p).join(' ');
    if (!html.includes(`${title} ${all('html')} ${button} `)) wrong.push(`${at}, HTML: ${html}`);
    if (!text.includes(`${title} ${'─'.repeat(48)} ${all('text')} ${button}: ${APP}${to} `)) wrong.push(`${at}, plain text: ${text}`);
    if (!m.html.includes(`href="${APP}${to}"`)) wrong.push(`${at}: the button leads elsewhere`);
    if (/undefined|null|NaN/.test(html + text)) wrong.push(`${at}: an empty part`);
  }
  assert(NAMES.length === 10 && !wrong.length, `${wrong.length}: ${wrong.join('\n')}`);
});

test('one button, no icons under it, the year of today, and the link to unsubscribe as before', async () => {
  const wrong = [];
  for (const [template, data] of TEN) {
    const m = await mail(template, data), links = [...m.html.matchAll(/href="([^"]+)"/g)].map(x => x[1]).filter(h => !/unsubscribe|privacy|^mailto:|^https:\/\/courtdraw\.app\/?$/.test(h));
    const lessons = links.indexOf('https://courtdraw.app/lessons'); if (lessons >= 0) links.splice(lessons, 1);   // in the text, not a button
    if (links.length !== 1) wrong.push(`${template}: ${links}`);
    if (/[🏟💾📹📐📅▶📤]/u.test(m.html + m.text)) wrong.push(`${template}: icons`);
    if (!m.html.includes(`&copy; ${new Date().getFullYear()} CourtDraw`)) wrong.push(`${template}: year`);
    if (!/unsubscribe\?/.test(m.html) || !/Unsubscribe: https/.test(m.text) || !m.headers?.['List-Unsubscribe']) wrong.push(`${template}: unsubscribe`);
  }
  assert(!wrong.length, wrong.join(' | '));
});

test('two emails name the lessons, no other one does, and the setting takes both sentences out again', async () => {
  assert(settings.lessons === true, 'the setting');
  const WITH = { dripDay5: "and you don't need an account. You coach tennis, badminton or pickleball? The first lesson is free: courtdraw.app/lessons Open Match Day", weeklyDigestFree: 'Also free: one training session, Match Day for fair minutes, and the first lesson in seven sports at courtdraw.app/lessons Choose a play' };
  for (const [template, data] of TEN) {
    const m = await mail(template, data), words = WITH[template];
    if (!words) { assert(!/lesson/i.test(m.html + m.text), `${template} names the lessons`); continue; }
    assert(seen(m.html).includes(words) && flat(m.text).includes(words), `${template}: ${seen(m.html)}`);
    assert(m.html.includes('<a href="https://courtdraw.app/lessons"'), `${template}: no link`);
  }
  settings.lessons = false;
  try { for (const t of Object.keys(WITH)) { const m = await mail(t); assert(!/lesson/i.test(m.html + m.text), `${t}: switched off`); } } finally { settings.lessons = true; }
});

test('what the emails say about the lessons is true: the page is there, seven sports, the first lesson of each is free', () => {
  const page = fs.readFileSync(path.join(ROOT, 'lessons/index.html'), 'utf8'), parts = page.split(/<h2[^>]*>/).slice(1).filter(p => /<h3/.test(p));
  const wrong = parts.filter(p => !/Lesson 1 <span class="[^"]*free-tag/.test(p)).map(p => p.slice(0, 20));
  assert(parts.length === 7 && !wrong.length, `${parts.length} sports, first lesson not free: ${wrong}`);
  for (const sport of ['Tennis', 'Badminton', 'Pickleball']) assert(parts.some(p => p.startsWith(sport)), sport);
  assert(!/name="robots" content="noindex/.test(page), 'the page is still hidden');
});

test('no email says that training sessions are only for Pro', async () => {
  const names = [...fs.readFileSync(path.join(ROOT, 'netlify/functions/send-email.js'), 'utf8').split('const templates = {')[1].split('// ─── Handler')[0].matchAll(/^  (\w+): \(/gm)].map(m => m[1]), wrong = [];
  for (const name of names) { const words = seen((await mail(name)).html) + last.subject; if (/unlock sessions|upgrade[^.]*session|session[^.]*(upgrade|Pro feature|with Pro|Pro only)|with Pro[^.]*session|Pro gives you[^.]*session/i.test(words)) wrong.push(name); }
  assert(names.length > 20 && !wrong.length, wrong.join());
});

test('the January block stays in the two monthly emails for paid plans, under the text', async () => {
  for (const template of ['weeklyDigestActive', 'weeklyDigestLapsed']) for (const on of [true, false]) {
    const m = await mail(template, { ...active, showMatchChart: on });
    assert(m.html.includes('Match Chart') === on && m.text.includes(matchChart) === on && m.text.includes('Open Match Chart: https://matchchart.courtdraw.app') === on, `${template} ${on}`);
  }
});

let passed = 0;
for (const t of tests) { try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; } catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); } }
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
