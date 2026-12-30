// Tests for send-email.js and send-reset-email.js: who may ask for an email,
// and what happens when the email service refuses one.
//
// Run: node tests/email-send.mjs

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

// ── Stubs ─────────────────────────────────────────────────────────────────────
let sent = [], refuse = null, broken = false, docs = new Map(), failures = [], account = null;
const store = () => ({
  collection: (c) => ({ doc: (id) => ({
    key: `${c}/${id}`,
    set: async (d) => { if (c === 'emailBudget') failures.push(d); },
  }) }),
  // Like Firestore: the whole batch is applied, or none of it.
  batch() {
    const ops = [];
    return {
      create: (ref) => ops.push(['create', ref.key]),
      delete: (ref) => ops.push(['delete', ref.key]),
      commit: async () => {
        if (broken) throw new Error('unavailable');
        if (ops.some(([op, k]) => op === 'create' && docs.has(k))) throw Object.assign(new Error('exists'), { code: 6 });
        for (const [op, k] of ops) op === 'create' ? docs.set(k, 1) : docs.delete(k);
      },
    };
  },
});
store.FieldValue = { serverTimestamp: () => 'now', increment: (n) => n };
const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'resend') {
    return { Resend: class {
      emails = { send: async (m) => {
        await new Promise(r => setTimeout(r, 5));
        if (refuse) return { data: null, error: refuse };
        sent.push(m); return { data: { id: 'e1' }, error: null };
      } };
    } };
  }
  if (request === 'firebase-admin') {
    return { apps: [{}], credential: { cert: () => ({}) }, firestore: store, auth: () => ({
      verifyIdToken: async (t) => { if (t !== 'good') throw new Error('bad token'); return account; },
      generatePasswordResetLink: async (email) => {
        if (email.startsWith('nobody')) throw Object.assign(new Error('none'), { code: 'auth/user-not-found' });
        return 'https://example.com/__/auth/action?mode=resetPassword&oobCode=x';
      },
    }) };
  }
  return realLoad.apply(this, arguments);
};
process.env.INTERNAL_SECRET = 'test-secret';
const { handler } = require(path.join(ROOT, 'netlify/functions/send-email.js'));
const { handler: reset } = require(path.join(ROOT, 'netlify/functions/send-reset-email.js'));
Module._load = realLoad;
const realError = console.error;

function begin() {
  sent = []; refuse = null; broken = false; docs = new Map(); failures = [];
  account = { uid: 'u1', email: 'coach@example.com' };
}
const post = (headers, body) => handler({ httpMethod: 'POST', headers, body: JSON.stringify(body) });
const browser = (body = {}) => post({ authorization: 'Bearer good' }, { template: 'welcome', email: 'coach@example.com', ...body });
const server  = (body = {}) => post({ 'x-internal-secret': 'test-secret' }, { template: 'welcome', email: 'coach@example.com', ...body });

// ── The welcome email ─────────────────────────────────────────────────────────

test('a new account gets its welcome email', async () => {
  const res = await browser();
  assert(res.statusCode === 200 && JSON.parse(res.body).sent === true, res.body);
  assert(sent.length === 1 && [].concat(sent[0].to)[0] === 'coach@example.com', 'one email, to the account');
});

test('it goes to the address of the account, whatever the request says', async () => {
  await browser({ email: 'other@example.com', templateData: { a: 'text' } });
  assert(sent.length === 1 && [].concat(sent[0].to)[0] === 'coach@example.com', JSON.stringify(sent.map(m => m.to)));
  assert(!JSON.stringify(sent[0]).includes('other@example.com'), 'the other address appears nowhere');
});

test('it is sent once per account', async () => {
  await browser();
  const again = await browser();
  assert(again.statusCode === 200 && JSON.parse(again.body).sent === false, again.body);
  assert(sent.length === 1, `${sent.length} sent`);
});

test('it is sent once per address, even from a new account', async () => {
  await browser();
  account = { uid: 'u2', email: 'Coach@Example.com' };
  await browser();
  assert(sent.length === 1, `${sent.length} sent`);
});

test('five requests at the same moment still send one', async () => {
  await Promise.all([1, 2, 3, 4, 5].map(() => browser()));
  assert(sent.length === 1, `${sent.length} sent`);
});

test('a browser cannot ask for any other email', async () => {
  for (const template of ['proTrialStarted', 'dripDay5', 'toString', '', null, { a: 1 }]) {
    const res = await browser({ template });
    assert(res.statusCode === 401, `${template}: ${res.statusCode}`);
  }
  assert(sent.length === 0, 'nothing is sent');
});

test('without a valid sign-in nothing is sent', async () => {
  assert((await post({}, { template: 'welcome' })).statusCode === 401, 'no token');
  assert((await post({ authorization: 'Bearer bad' }, { template: 'welcome' })).statusCode === 401, 'bad token');
  account = { uid: 'u1' };
  assert((await browser()).statusCode === 400, 'account without an address');
  assert(sent.length === 0, 'nothing is sent');
});

test('a refused welcome is not recorded as sent, and can be sent later', async () => {
  refuse = { name: 'daily_quota_exceeded', statusCode: 429 };
  const res = await browser();
  assert(res.statusCode === 429, `${res.statusCode}`);
  assert(docs.size === 0, 'still marked as sent');
  assert(failures.length === 1 && failures[0].failures.template_welcome === 1, 'the failure is counted');
  refuse = null;
  assert(JSON.parse((await browser()).body).sent === true && sent.length === 1, 'the retry goes out');
});

test('when the record cannot be written, nothing is sent', async () => {
  broken = true;
  assert((await browser()).statusCode === 500 && sent.length === 0, 'not sent');
});

// ── Refusals, for the emails our own functions send ───────────────────────────

test('our own functions may still send any email, more than once', async () => {
  for (const template of ['welcome', 'welcome', 'dripDay5']) {
    assert((await server({ template })).statusCode === 200, template);
  }
  assert(sent.length === 3, `${sent.length} sent`);
});

test('a refusal is reported to the caller, so nothing is marked as sent', async () => {
  refuse = { name: 'daily_quota_exceeded', statusCode: 429 };
  assert((await server()).statusCode === 429, 'over the limit');
  refuse = { name: 'validation_error', statusCode: 422 };
  assert((await server()).statusCode === 502, 'any other refusal');
  refuse = { name: 'application_error', statusCode: null };
  const res = await server();
  assert(res.statusCode === 502 && !res.body.includes('coach@'), res.body);
});

// ── The words in the emails ───────────────────────────────────────────────────
// The numbers come from the app and its library. Nothing leaves this file.
const file = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PLAYS = require(path.join(ROOT, 'tactics-library.js')).length;
const NAMES = [...file('netlify/functions/send-email.js').split('const templates = {')[1].split('// ─── Handler')[0].matchAll(/^  (\w+): \(/gm)].map(m => m[1]);
async function allEmails() {
  const out = [];
  for (const template of NAMES) for (const isPaid of [false, true]) {
    sent = []; const res = await server({ template, templateData: isPaid ? { isPaid } : undefined });
    assert(res.statusCode === 200 && sent.length === 1, `${template}: ${res.statusCode}`);
    out.push([template, `${sent[0].subject}\n${sent[0].html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')}`]);
  }
  return out;
}
test('the emails say how many courts, sports and ready-made plays there really are', async () => {
  const ids = [...file('courtdraw-app.html').match(/const COURTS = \[[\s\S]*?\n\];/)[0].matchAll(/^\s*\{\s*id:\s*'(\w+)'/gm)].map(m => m[1]).filter(id => id !== 'whiteboard');
  const library = new Function('window', file('tactics-library.js') + '; return window.TACTICS_LIBRARY;')({});
  const real = { courts: ids.length, sports: new Set(ids.map(id => id.replace(/_(singles|doubles|full|half|mini)$/, ''))).size, plays: library.length, librarySports: new Set(library.map(t => t.sport)).size };
  assert(real.courts > 30 && real.plays > 50 && NAMES.length > 20, JSON.stringify([real, NAMES.length]));
  const wrong = [], seen = { courts: 0, sports: 0, plays: 0 };
  for (const [name, text] of await allEmails()) for (const m of text.matchAll(/(\d+)(\+?) (?:ready-made )?(courts|sports|plays)\b(?: across (\d+) sports)?/g)) {
    if (+m[1] < 10) continue;                     // "save 3 plays"
    const across = text.slice(0, m.index).endsWith('across ');
    seen[m[3]]++;
    if (m[2] || +m[1] !== (across ? real.librarySports : real[m[3]]) || (m[4] && +m[4] !== real.librarySports)) wrong.push(`${name}: ${m[0]}`);
  }
  assert(!wrong.length, `${wrong.length}: ${wrong.join(' | ')}`);
  assert(seen.courts && seen.sports && seen.plays, JSON.stringify(seen));
});

// New plays come every week. Nobody has to change an email for them.
test('ten more plays in the library, and every email that names the number says so', async () => {
  const library = require(path.join(ROOT, 'tactics-library.js')), before = library.length, words = async () => new Map((await allEmails()).map(([name, text], i) => [`${name} ${i % 2 ? 'paid' : 'free'}`, text]));
  const now = await words(); let more;
  try { library.push(...library.slice(0, 10)); more = await words(); } finally { library.length = before; }
  const changed = [...now].filter(([k, text]) => more.get(k) !== text).map(([k]) => k);
  assert(changed.length === 6 && ['dripDay10', 'weeklyDigestFree', 'communityLibraryAnnouncement'].every(n => changed.includes(`${n} free`) && changed.includes(`${n} paid`)), changed.join());
  for (const k of changed) assert(more.get(k).replace(new RegExp(`\\b${before + 10}\\b(?= (ready-made )?plays)`, 'g'), before) === now.get(k), `${k}: more than the number changed`);
});

// Some of these go to coaches who never saved a play, and the monthly one goes
// out in the first days of a month and looks back at the last 30 days.
test('an email does not speak of plays that may not exist, and names the right plan', async () => {
  const mail = async (template, data) => { sent = []; const r = await server({ template, templateData: data }); assert(r.statusCode === 200, template);
    return { subject: sent[0].subject, words: `${sent[0].subject}\n${sent[0].html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')}`, text: sent[0].text }; };
  const saved = { _opts: { count: 4, spotlightName: 'Corner', spotlightSport: 'Football' } }, paid = { isPaid: true };
  const cases = [
    ['weeklyDigestFree', undefined, 'Your CourtDraw board is ready', ['Your free plan', 'You have 3 free saves', `Draw a play for your next session and save it, or open one of the ${PLAYS} ready-made plays.`], ['waiting', 'saved plays']],
    ['weeklyDigestActive', saved, 'You saved 4 plays in the last 30 days — keep it up', ['because you have CourtDraw Pro or Club.'], ['plays this month', 'active CourtDraw Pro']],
    ['weeklyDigestActive', { _opts: { count: 1 } }, 'You saved 1 play in the last 30 days — keep it up', [], ['play this month']],
    ['weeklyDigestLapsed', { _opts: {} }, "What's on this month? Your CourtDraw board is ready", ['No new plays saved in the last 30 days.', "Jump back in whenever you're ready — your board is waiting.", 'because you have CourtDraw Pro or Club.'], ['plays are waiting', 'library', 'active CourtDraw Pro']],
    ['reengageEmptySessionsPaid', paid, 'Chain your plays into a session plan', ['Put your plays to work in a session.', 'Save 3 plays, tap Sessions , add them, set drill durations, and you', 'Present a session'], ["You've been saving", 'your library', 'Present mode']],
    ['reengageEmptySessionsFree', undefined, 'Chain your plays into a session plan — Pro feature', ['Present a session'], ['Present mode']],
    ['reengageZeroPlays', undefined, 'Your CourtDraw board is waiting', ['Your board is ready', 'Draw a play →', 'save up to 3'], ['in a while', 'left off']],
    ['reengageZeroPlays', paid, 'Your CourtDraw board is waiting', ['Your board is ready', 'Draw a play →'], ['in a while', 'left off', 'saved plays', 'save up to 3']],
    ['dripDay10', undefined, 'Your 7-day CourtDraw Pro trial is waiting', [`video overlay, and clean PNG and PDF exports. You can draw on and change all ${PLAYS} ready-made plays.`], []],
    ['proTrialStarted', undefined, 'Your 7-day CourtDraw Pro trial has started', ['clean PNG exports, and video overlay. You can draw on and change every ready-made play.'], ['tactics library']],
    ['communityLibraryAnnouncement', undefined, `New: Browse ${PLAYS} plays in the Community Library 🌐`, ['Open any play. On your own free court you can change it too.'], ['make it yours']],
    ['communityLibraryAnnouncement', paid, `New: Browse ${PLAYS} plays in the Community Library 🌐`, ['Find a play you like, load it, and make it yours.'], ['free court']],
  ];
  const wrong = [];
  for (const [template, data, subject, there, gone] of cases) {
    const m = await mail(template, data), at = `${template}${data?.isPaid ? ' (paid)' : ''}`;
    if (m.subject !== subject) wrong.push(`${at}: subject "${m.subject}"`);
    for (const w of there) if (!m.words.includes(w)) wrong.push(`${at}: missing "${w}"`);
    for (const w of gone) if (m.words.includes(w) || m.text.includes(w)) wrong.push(`${at}: still "${w}"`);
    if (/undefined|<br><br>\s*<\/p>/.test(m.words + m.text)) wrong.push(`${at}: an empty part`);
  }
  assert(!wrong.length, `${wrong.length}: ${wrong.join(' | ')}`);
});

test('an email that invites to the trial says how it works, as the site does', async () => {
  const wrong = [];
  for (const [name, text] of await allEmails()) {
    if (/day (7|8)\b/i.test(text)) wrong.push(`${name}: counts days`);
    if (/first 7 days are free|free for 7 days|completely free:/i.test(text) && name !== 'weeklyDigestFree' && !(/need a card to start/i.test(text) && /Cancel before the trial ends and you pay nothing\./.test(text))) wrong.push(`${name}: not all of it`);
  }
  assert(!wrong.length, [...new Set(wrong)].join(' | '));
});

test('an unknown email template is refused', async () => {
  for (const template of ['nope', 'toString', undefined]) assert((await server({ template })).statusCode === 400, `${template}`);
});

test('a refused password reset is counted, and the answer reveals nothing', async () => {
  const ask = (email) => reset({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ email }) });
  const fine = await ask('coach@example.com');
  assert(sent.length === 1, 'sent');
  refuse = { name: 'daily_quota_exceeded', statusCode: 429 };
  const refused = await ask('coach@example.com');
  assert(failures.length === 1 && failures[0].failures.template_passwordReset === 1, 'counted');
  const nobody = await ask('nobody@example.com');
  assert(fine.body === refused.body && refused.body === nobody.body, 'the same answer each time');
  assert(!('sent' in JSON.parse(fine.body)), 'it does not claim an email was sent');
});

// ── Runner ────────────────────────────────────────────────────────────────────
let passed = 0; const failed = [];
for (const t of tests) {
  begin();
  console.error = () => {};
  try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; }
  catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); failed.push(t.name); }
  finally { console.error = realError; }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(failed.length ? 1 : 0);
