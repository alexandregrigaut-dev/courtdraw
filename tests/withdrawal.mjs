// The withdrawal page: switched off in the repo, and working once switched on.
//
// Everything runs against a temporary copy, switched on by the real script.
// Accounts and emails are simulated: no email leaves, and Stripe is never used.
//
// Once the repo itself is switched on, the tests about the off state are left out.
//
// Run: node tests/withdrawal.mjs            SHOTS=<folder> also saves pictures

import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8');

// ── A copy of the repo ────────────────────────────────────────────────────────
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'withdrawal-'));
const FILES = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter(f => f && /\.(html|js|toml|py|json)$/.test(f) && fs.existsSync(path.join(ROOT, f)));
function copy(name) {
  const to = path.join(TMP, name);
  for (const f of FILES) { fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(to, f)); }
  return to;
}
const IS_ON = /const WITHDRAWAL_ON = true;/.test(read(ROOT, 'netlify/functions/_withdrawal.js'));
const whileOff = (name, fn) => { if (!IS_ON) test(name, fn); };
const TEXTS = ['drafts/withdraw.html', 'drafts/terms.html', 'netlify/functions/_withdrawal.js'];
const REVIEW = /(?: ?<span class="review">)?\[for Alex's approval\](?:<\/span>)?/gi, OPEN = /\[[^\]\n]*to be (added|checked)\]/gi;
function edit(root, f, fn) { fs.writeFileSync(path.join(root, f), fn(read(root, f))); }
const turnOn = root => spawnSync('node', [path.join(root, 'scripts/withdrawal-on.js')], { cwd: root, encoding: 'utf8' });

const ON = copy('on');
for (const f of TEXTS) if (fs.existsSync(path.join(ON, f))) edit(ON, f, s => s.replace(REVIEW, '').replace(OPEN, '25 December 2026'));
const switched = IS_ON ? { status: 0 } : turnOn(ON);

// ── Simulated services ────────────────────────────────────────────────────────
let docs, sent, refuse, account, loaded = new Set();
function reset() {
  docs = new Map(); sent = []; refuse = () => false;
  account = { uid: 'u1', email: 'coach@example.com' };
  docs.set('users/u1', { plan: 'pro', stripeCustomerId: 'cus_test1', subscribedAt: '2026-12-20T09:00:00.000Z', trialEndsAt: '2026-12-27T09:00:00.000Z' });
}
const snap = key => ({ id: key.split('/')[1], exists: docs.has(key), data: () => docs.get(key), ref: ref(key) });
const ref = key => ({
  id: key.split('/')[1],
  get: async () => snap(key),
  create: async d => { if (docs.has(key)) throw Object.assign(new Error('exists'), { code: 6 }); docs.set(key, { ...d }); },
  update: async d => { docs.set(key, { ...docs.get(key), ...d }); },
  set: async () => {},
});
const store = () => ({ collection: c => ({
  doc: id => ref(`${c}/${id}`),
  where: (field, op, value) => ({ limit: () => ({ get: async () => ({ docs: [...docs.keys()].filter(k => k.startsWith(c + '/') && docs.get(k)[field] === value).map(snap) }) }) }),
}) });
store.FieldValue = { increment: n => n };
const Module = require('module');
const realLoad = Module._load;
function load(root, f) {
  Module._load = function (request) {
    loaded.add(request);
    if (request === 'resend') return { Resend: class { emails = { send: async (m, o) => {
      await new Promise(r => setTimeout(r, 5));
      if (refuse(m)) return { data: null, error: { statusCode: 429, name: 'daily_quota_exceeded' } };
      sent.push({ ...m, key: o && o.idempotencyKey }); return { data: { id: 'e' }, error: null };
    } }; } };
    if (request === 'firebase-admin') return { apps: [{}], credential: { cert: () => ({}) }, firestore: store,
      auth: () => ({ verifyIdToken: async t => { if (t !== 'good') throw new Error('bad'); return account; } }) };
    return realLoad.apply(this, arguments);
  };
  try { return require(path.join(root, f)).handler; } finally { Module._load = realLoad; }
}
const ACK = m => m.to === 'coach@example.com', OWNER = m => m.to === 'Courtdraw.info@gmail.com';
const quiet = async fn => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };
let api, retry;
const call = (method, body, auth = 'Bearer good') => api({ httpMethod: method, headers: auth ? { authorization: auth } : {}, body: body && JSON.stringify(body) });
const json = r => JSON.parse(r.body);
const YES = { name: 'Test Coach', confirm: true };
const requests = () => [...docs.keys()].filter(k => k.startsWith('withdrawals/')).map(k => docs.get(k));

// ── Off ───────────────────────────────────────────────────────────────────────
whileOff('off: the server answers 404 and records nothing', async () => {
  reset();
  const off = load(ROOT, 'netlify/functions/withdraw.js');
  for (const m of ['GET', 'POST']) {
    const r = await off({ httpMethod: m, headers: { authorization: 'Bearer good' }, body: JSON.stringify(YES) });
    assert(r.statusCode === 404, `${m}: ${r.statusCode}`);
  }
  docs.set('withdrawals/x', { pending: true, email: 'coach@example.com' });
  await load(ROOT, 'netlify/functions/withdrawal-emails.js')({});
  assert(!sent.length && requests().length === 1);
});

whileOff('off: the page and the draft terms are not served, and nothing links to them', async () => {
  assert(!fs.existsSync(path.join(ROOT, 'withdraw.html')) && !/\/withdraw"/.test(read(ROOT, 'netlify.toml')), '/withdraw is not found');
  assert(/from = "\/drafts\/\*"\s+to\s+= "\/404\.html"\s+status = 404\s+force = true/.test(read(ROOT, 'netlify.toml')), 'drafts');
  for (const f of FILES.filter(f => f.endsWith('.html') && !TEXTS.includes(f) && f !== 'courtdraw-app.html')) {
    assert(!/href="\/withdraw/.test(read(ROOT, f)), f);
  }
  assert(/non-refundable/.test(read(ROOT, 'terms.html')), 'the live terms are unchanged');
});

whileOff('every legal text waits for approval, and the terms say who sells', async () => {
  for (const f of TEXTS) assert(read(ROOT, f).match(REVIEW)?.length >= 2, f);
  assert(read(ROOT, 'drafts/terms.html').split('Alexandre Grigaut e.v., 1118 Budapest, Csíki-hegyek utca').length === 3, 'in section 1 and in the model form');
});

whileOff('the draft terms: 14 days from the start of the trial, full refund, Hungarian law', async () => {
  const terms = read(ROOT, 'drafts/terms.html').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
  assert(/The 14 days start on the day your free trial starts\./.test(terms) && /They do not start again when the trial becomes a paid subscription, as long as we clearly showed you the price and the date of the first payment before you ordered\./.test(terms), 'when the 14 days start');
  assert(/refund in full what you paid/.test(terms), 'full refund');
  assert(/in accordance with the laws of Hungary\./.test(terms), 'the law');
  assert((terms.match(/Nothing in this section limits the rights that the law gives you as a consumer\./g) || []).length === 2, 'warranties and liability');
  assert(/Complaints .*We answer by email within 30 days.*Budapesti Békéltető Testület, 1016 Budapest, Krisztina krt\. 99\..*1253 Budapest, Pf\. 10\./.test(terms), 'complaints and the conciliation board');
  assert(!/lawyer/i.test(TEXTS.map(f => read(ROOT, f)).join('')), 'the texts are no longer reviewed by a lawyer');
});

// ── The switch ────────────────────────────────────────────────────────────────
whileOff('the switch refuses while a review mark or a blank remains, and changes nothing', async () => {
  const root = copy('refuse');
  const before = FILES.map(f => read(root, f)).join('');
  const r = turnOn(root);
  assert(r.status === 1 && TEXTS.every(f => r.stderr.includes(f)), r.stderr);
  for (const f of TEXTS) edit(root, f, s => s.replace(REVIEW, ''));
  const withoutMarks = FILES.map(f => read(root, f)).join('');
  assert(turnOn(root).status === 1, 'the address is still a blank');
  assert(FILES.map(f => read(root, f)).join('') === withoutMarks && before !== withoutMarks);
});

whileOff('one mark of any kind is enough to refuse', async () => {
  for (const mark of ["[for Alex's approval]", '[address: to be added]', '[address: to be checked]']) {
    const root = copy('one-mark');
    for (const f of TEXTS) edit(root, f, s => s.replace(REVIEW, '').replace(OPEN, '25 December 2026'));
    edit(root, 'drafts/terms.html', s => s.replace('</h1>', `</h1> ${mark}`));
    const r = turnOn(root);
    assert(r.status === 1 && r.stderr.includes(mark), mark);
  }
});

test('switched on: new terms, the page is served, and every Terms link has a withdrawal link', async () => {
  assert(switched.status === 0, switched.stderr);
  assert(!/non-refundable/.test(read(ON, 'terms.html')) && /14 days/.test(read(ON, 'terms.html')));
  assert(/from = "\/withdraw"\s+to\s+= "\/withdraw\.html"\s+status = 200/.test(read(ON, 'netlify.toml')));
  assert(/const WITHDRAWAL_ON = true;/.test(read(ON, 'netlify/functions/_withdrawal.js')));
  if (!IS_ON) {
    const frame = s => s.replace(/<div class="container">[\s\S]*?\n<\/div>\n/, '').replace(/\n<style>[\s\S]*?<\/style>/, '').replace(/\s*<a href="\/withdraw">[^<]*<\/a>/g, '');
    assert(frame(read(ON, 'terms.html')) === frame(read(ROOT, 'terms.html')), 'only the text of the terms changes');
  }
  const cookies = fs.existsSync(path.join(ON, 'src/privacy-choice.js'));
  assert(/privacy-choice\.js" data-none/.test(read(ON, 'withdraw.html')) === cookies && /data-cookie-settings/.test(read(ON, 'withdraw.html')) === cookies, 'cookie settings on the page');
  const link = /href="\/withdraw"/;
  for (const f of FILES.filter(f => /\.(html|js|py)$/.test(f) && !f.startsWith('drafts/') && !f.startsWith('tests/'))) {
    const s = read(ON, f);
    if (/<a href="\/terms(\.html)?"/.test(s) && f !== 'courtdraw-app.html' && f !== 'login.html') assert(link.test(s), f);
  }
  assert(link.test(read(ON, 'index.html')) && link.test(read(ON, 'scripts/generate-seo-pages.js')));
  const [, effective, updated] = read(ON, 'terms.html').match(/Effective date: (\d+ \w+ \d{4}) · Last updated: (\d+ \w+ \d{4})</) || [];
  assert(effective === '25 December 2026' && Date.parse(updated + ' UTC') >= Date.parse(effective + ' UTC'), `the dates of the terms: ${[effective, updated]}`);
  for (const f of ['terms.html', 'withdraw.html', 'netlify/functions/_withdrawal.js']) assert(!/class="review"|for Alex|to be (added|checked)/i.test(read(ON, f)), `${f}: a review mark is left`);
  const again = turnOn(ON);
  assert(again.status !== 0 && /already on/i.test(again.stderr), 'a second run does nothing');
});

// Match Day has a short footer without the terms.
test('every page of the website with a full footer links to the page there', async () => {
  const pages = FILES.filter(f => f.endsWith('.html') && !/^(drafts|tests|match-day)\/|^courtdraw-app\.html$/.test(f)).map(f => [f, read(ON, f).match(/<footer[\s\S]*?<\/footer>/g)]).filter(([, footer]) => footer);
  assert(pages.length > 35, `only ${pages.length} pages`);
  const without = pages.filter(([, footer]) => !footer.join('').includes('<a href="/withdraw">Withdraw from contract</a>')).map(([f]) => f);
  assert(!without.length, without.join(', '));
});

test('the terms say where the link is', async () => {
  const terms = read(ON, 'terms.html');
  assert(terms.includes('use <a href="/withdraw">Withdraw from contract</a>, which is linked at the bottom of the pages of our website. We send you an email at once'), 'section 5');
  assert(!/account menu/.test(terms), 'the menu of the app is still named');
  assert(terms.includes('they start on the day you subscribe. If you change from a monthly to a yearly plan, you have 14 new days from the day of the change, for the yearly payment.</p>'), 'the change to yearly');
});

// Their words, and the date in the two later ones: trial-emails.mjs.
test('the emails about the start of a trial and of the subscription end with the way to withdraw, and no other email has it', async () => {
  process.env.INTERNAL_SECRET ||= 'test-secret';
  const send = load(ON, 'netlify/functions/send-email.js');
  const names = [...read(ON, 'netlify/functions/send-email.js').split('const templates = {')[1].split('// ─── Handler')[0].matchAll(/^  (\w+): \(/gm)].map(m => m[1]);
  const LINE = 'You can also withdraw from the contract within 14 days of today, without giving a reason:';
  const LATER = 'Until 25 January 2027 you can also withdraw from the contract, without giving a reason, and get a full refund:';
  const YEAR = 'Until 25 January 2027 you can also withdraw from the contract, without giving a reason, and get a full refund of the yearly payment:';
  const lines = { proTrialStarted: LINE, clubTrialStarted: LINE, proTrialConverted: LATER, clubTrialConverted: LATER, yearlyStarted: YEAR };
  assert(names.length > 20, `${names.length} emails`);
  for (const template of names) {
    reset();
    const r = await send({ httpMethod: 'POST', headers: { 'x-internal-secret': process.env.INTERNAL_SECRET }, body: JSON.stringify({ template, email: 'coach@example.com', ...(lines[template] ? { templateData: { facts: { withdrawDate: '25 January 2027' } } } : {}) }) });
    assert(r.statusCode === 200 && sent.length === 1, `${template}: ${r.statusCode}`);
    const [{ html, text }] = sent, line = lines[template];
    if (!line) { assert(!/withdraw/i.test(html + text), template); continue; }
    const [, rest] = html.split(line);
    assert(html.split(line).length === 2 && /^ <a href="https:\/\/courtdraw\.app\/withdraw"[^>]*>Withdraw from contract<\/a><\/p>\s*<\/div>/.test(rest), `${template}: once, linked, at the end`);
    assert(text.includes(`\n${line} Withdraw from contract (https://courtdraw.app/withdraw)\n`), `${template}: with the address in the version without links`);
  }
});

// ── The request ───────────────────────────────────────────────────────────────
test('only a signed-in customer can ask', async () => {
  reset();
  assert((await call('GET', null, null)).statusCode === 401);
  assert((await call('POST', YES, 'Bearer bad')).statusCode === 401);
  assert((await call('PUT', YES)).statusCode === 405);
  assert(!requests().length && !sent.length);
});

test('looking at the page records and sends nothing', async () => {
  reset();
  const r = json(await call('GET'));
  assert(r.customer === true && r.plan === 'pro' && r.email === 'coach@example.com' && r.request === null, JSON.stringify(r));
  assert(!requests().length && !sent.length);
});

test('a request needs a name and the confirmation', async () => {
  reset();
  for (const b of [{}, { name: 'Test Coach' }, { name: 'Test Coach', confirm: 'true' }, { name: '   ', confirm: true }, { name: 'x'.repeat(101), confirm: true }, { name: 5, confirm: true }]) {
    assert((await call('POST', b)).statusCode === 400, JSON.stringify(b));
  }
  assert((await api({ httpMethod: 'POST', headers: { authorization: 'Bearer good' }, body: 'x' })).statusCode === 400);
  assert(!requests().length && !sent.length);
});

test('confirming records the request with the time of the server', async () => {
  reset();
  const from = Date.now();
  const r = json(await call('POST', { ...YES, at: '2020-01-01', email: 'other@example.com', plan: 'club' }));
  const [q] = requests();
  assert(requests().length === 1);
  assert(Date.parse(q.at) >= from && Date.parse(q.at) <= Date.now(), q.at);
  assert(q.uid === 'u1' && q.name === 'Test Coach' && q.email === 'coach@example.com' && q.plan === 'pro' && q.stripeCustomerId === 'cus_test1' && q.subscribedAt === '2026-12-20T09:00:00.000Z', JSON.stringify(q));
  assert(r.request.at === q.at && r.request.emailSent === true, JSON.stringify(r));
});

test('the customer gets an email with the content, the date and the time', async () => {
  reset();
  const r = json(await call('POST', YES));
  const [m] = sent.filter(ACK);
  assert(sent.filter(ACK).length === 1);
  for (const body of [m.html, m.text]) for (const w of [r.request.when, 'Test Coach', 'coach@example.com', 'CourtDraw Pro', '20 December 2026', r.request.id]) assert(body.includes(w), `${w} missing`);
  assert(/^\d{1,2} \w+ \d{4}, \d\d:\d\d:\d\d UTC$/.test(r.request.when), r.request.when);
  assert(!/unsubscribe/i.test(m.html + m.text));
});

test('Alex is told what to do, and that nothing was done for him', async () => {
  reset();
  await call('POST', YES);
  const [m] = sent.filter(OWNER);
  assert(sent.length === 2 && m);
  for (const w of ['Test Coach', 'coach@example.com', 'https://dashboard.stripe.com/customers/cus_test1', 'u1', 'Nothing has been cancelled or refunded']) assert(m.text.includes(w) && m.html.includes(w), `${w} missing`);
});

test('Stripe is never used', async () => {
  assert(!loaded.has('stripe'));
  for (const f of ['withdraw.js', 'withdrawal-emails.js', '_withdrawal.js']) assert(!/require\(['"]stripe|api\.stripe\.com/.test(read(ROOT, 'netlify/functions/' + f)), f);
  reset();
  await call('POST', YES);
  const u = docs.get('users/u1');
  assert(u.plan === 'pro' && u.stripeCustomerId === 'cus_test1', 'the account is left as it was');
});

test('asking twice, even at the same moment, makes one request and one email', async () => {
  reset();
  const [a, b] = (await Promise.all([call('POST', YES), call('POST', YES)])).map(json);
  const c = json(await call('POST', { ...YES, name: 'Someone Else' }));
  assert(requests().length === 1 && sent.filter(ACK).length === 1 && sent.filter(OWNER).length === 1);
  assert(a.request.at === b.request.at && b.request.at === c.request.at);
  assert(json(await call('GET')).request.at === a.request.at, 'the page shows it on a later visit');
});

test('a new subscription later can be withdrawn from too', async () => {
  reset();
  await call('POST', YES);
  docs.get('users/u1').subscribedAt = '2027-03-01T09:00:00.000Z';
  assert(json(await call('GET')).request === null);
  await call('POST', YES);
  assert(requests().length === 2);
});

// Who changes from monthly to yearly (webhook.js writes down when) has 14 days from there.
const YEARLY = { yearlySince: '2027-03-10T09:00:00.000Z', yearlyPaid: '€44.94' }, BACK = 'we cancel your subscription and refund the €44.94 you paid for the year', ALL = 'we cancel your subscription and refund everything you paid for it';
test('after the change to yearly: a request of its own, and both emails name the change and the yearly payment', async () => {
  reset(); await call('POST', YES); sent = [];
  const RealDate = Date; globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [RealDate.parse('2027-03-12T10:00:00Z')])); } static now() { return RealDate.parse('2027-03-12T10:00:00Z'); } };
  try {
    Object.assign(docs.get('users/u1'), YEARLY);
    const r = json(await call('GET')); assert(r.request === null && r.yearlySince === YEARLY.yearlySince, JSON.stringify(r));
    await call('POST', YES); assert(requests().length === 2 && requests()[1].yearlySince === YEARLY.yearlySince, 'the request');
    const [a, o] = [sent.find(ACK), sent.find(OWNER)];
    for (const body of [a.html, a.text]) assert(body.includes('CourtDraw Pro, started on 20 December 2026, yearly since 10 March 2027') && body.includes(BACK) && !body.includes('everything you paid'), body);
    for (const body of [o.html, o.text]) for (const w of ['yearly since 10 March 2027', 'Days since the change to yearly', '€44.94, the yearly payment of 10 March 2027']) assert(body.includes(w), w);
    assert(/Days since the change to yearly: 2\n/.test(o.text), o.text);
  } finally { globalThis.Date = RealDate; }
});
test('the amount is not known: the yearly payment, without a number', async () => {
  reset(); Object.assign(docs.get('users/u1'), { subscribedAt: '2026-10-01T09:00:00.000Z', yearlySince: YEARLY.yearlySince }); await call('POST', YES);
  assert(sent.find(ACK).text.includes('refund your yearly payment in full') && !/undefined|null/.test(sent.map(m => m.text + m.html).join()), sent.find(ACK).text);
});
test('a change to yearly within the first 14 days: everything that was paid, as before', async () => {
  reset(); const at = Date.now(); Object.assign(docs.get('users/u1'), { subscribedAt: new Date(at - 9 * 864e5).toISOString(), yearlySince: new Date(at - 864e5).toISOString() });
  assert(json(await call('POST', YES)).request.yearOnly === false, 'page'); assert(sent.find(ACK).text.includes(ALL) && sent.find(OWNER).text.includes('Everything'), sent.find(OWNER).text);
});
test('a new subscription after a yearly one: the old change says nothing any more', async () => {
  reset(); Object.assign(docs.get('users/u1'), { ...YEARLY, subscribedAt: '2027-06-01T09:00:00.000Z' }); const r = json(await call('GET')); assert(r.yearlySince === null, JSON.stringify(r));
  await call('POST', YES); assert(!/yearly/i.test(sent.map(m => m.text).join()), 'the emails');
});

test('Club owners and former subscribers can ask; coaches and free accounts are told why not', async () => {
  const can = async u => { reset(); docs.set('users/u1', u); return json(await call('GET')); };
  assert((await can({ plan: 'club', stripeCustomerId: 'cus_2', subscribedAt: '2026-12-01T00:00:00Z' })).customer);
  assert((await can({ plan: 'free', stripeCustomerId: 'cus_3', subscribedAt: '2026-12-01T00:00:00Z' })).customer, 'already cancelled');
  assert((await can({ plan: 'pro', clubMember: true, stripeCustomerId: 'cus_4' })).customer, 'a coach who also pays for Pro');
  for (const [u, why] of [[{ plan: 'pro', clubMember: true }, 'coach'], [{ plan: 'free' }, 'none'], [undefined, 'none']]) {
    const r = await can(u);
    assert(r.customer === false && r.why === why, JSON.stringify([u, r]));
    assert((await call('POST', YES)).statusCode === 403 && !requests().length && !sent.length);
  }
});

test('a name cannot put anything into the emails', async () => {
  reset();
  await call('POST', { name: '<img src=x>\r\nBcc: a@example.com', confirm: true });
  for (const m of sent) { assert(!m.html.includes('<img src=x>')); assert(!/[\r\n]/.test(m.subject)); }
  assert(!/[\r\n]/.test(requests()[0].name));
});

test('an email that is refused is kept, reported honestly, and sent later once', async () => quiet(async () => {
  reset(); refuse = ACK;
  const r = json(await call('POST', YES));
  assert(r.request.emailSent === false && requests()[0].pending === true && sent.filter(OWNER).length === 1);
  await retry({});
  assert(sent.length === 1 && requests()[0].pending === true, 'still refused');
  refuse = () => false;
  await retry({}); await retry({});
  assert(sent.filter(ACK).length === 1 && sent.filter(OWNER).length === 1 && requests()[0].pending === false);
  assert(sent.filter(ACK)[0].text.includes(r.request.when), 'with the time of the request');
  assert(json(await call('GET')).request.emailSent === true);
}));

test('a refused email is tried again every hour', async () => {
  assert(/\[functions\."withdrawal-emails"\]\s+schedule = "\d+ \* \* \* \*"/.test(read(ON, 'netlify.toml')));
});

// ── The page ──────────────────────────────────────────────────────────────────
const { chromium } = require('playwright');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let BASE, browser;
const FIREBASE = `
  export const initializeApp = () => ({});
  export const getFirestore = () => ({});
  const user = localStorage.testUser ? { uid: 'u1', email: 'coach@example.com', providerData: [], getIdToken: async () => 'good' } : null;
  export const getAuth = () => ({ currentUser: user, authStateReady: async () => {} });
  export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(user), 0); return () => {}; };
  const nothing = async () => ({});
  export { nothing as signOut, nothing as createUserWithEmailAndPassword, nothing as signInWithEmailAndPassword, nothing as signInWithPopup, nothing as setPersistence,
    nothing as sendPasswordResetEmail, nothing as updateProfile, nothing as setDoc, nothing as deleteDoc };
  export const getAdditionalUserInfo = () => ({}), collection = () => ({}), onSnapshot = () => () => {}, arrayUnion = () => ({}), doc = () => ({});
  export const getDoc = async () => ({ exists: () => true, data: () => JSON.parse(localStorage.testAccount || '{}') });
  export const getDocs = async () => ({ forEach() {}, docs: [], empty: true });
  export const browserLocalPersistence = {}, browserSessionPersistence = {};
  export class GoogleAuthProvider { setCustomParameters() {} }`;
// The subscription of the test account starts on 20 December 2026.
async function open(size, signedIn = true, file = '/withdraw.html', storage = {}, day = '2026-12-28', timezoneId = 'UTC') {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: size[0] < 1000, timezoneId, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: FIREBASE }));
  if (signedIn) await ctx.addInitScript(() => { localStorage.testUser = '1'; });
  await ctx.addInitScript(s => { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, storage);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(day.length > 10 ? day : day + 'T12:00:00Z'));
  page.setDefaultTimeout(5000);
  page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  await page.goto(BASE + file);
  return { ctx, page };
}
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, name + '.png'), fullPage: true });

for (const size of [[390, 760], [844, 390], [1280, 760]]) {
  test(`the page at ${size}: two steps, then the date and time`, async () => {
    reset();
    const { ctx, page } = await open(size);
    await page.waitForSelector('#step-form:not([hidden])');
    assert(await page.inputValue('#email') === 'coach@example.com');
    assert(await page.textContent('#contract') === 'CourtDraw Pro, started on 20 December 2026');
    await shot(page, `withdraw-1-form-${size.join('x')}`);
    await page.click('#ask');
    assert(await page.isVisible('#name-error') && await page.isVisible('#step-form'), 'a name is needed');
    await page.fill('#name', 'Test Coach');
    await page.click('#ask');
    await page.waitForSelector('#step-confirm:not([hidden])');
    assert(!requests().length && !sent.length, 'nothing happens before the confirmation');
    await shot(page, `withdraw-2-confirm-${size.join('x')}`);
    await page.click('#back');
    assert(await page.inputValue('#name') === 'Test Coach');
    await page.click('#ask');
    for (const id of ['#confirm', '#back']) { const b = await page.locator(id).boundingBox(); assert(b.height >= 44 && b.x >= 0 && b.x + b.width <= size[0], id); }
    await page.dblclick('#confirm');
    await page.waitForSelector('#step-done:not([hidden])');
    assert(requests().length === 1 && sent.filter(ACK).length === 1);
    assert(/\d{4}, \d\d:\d\d:\d\d UTC/.test(await page.textContent('#done-when')));
    await shot(page, `withdraw-3-done-${size.join('x')}`);
    await page.reload();
    await page.waitForSelector('#step-done:not([hidden])');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
    assert(!page.errors.length, page.errors.join());
    await ctx.close();
  });
}

test('the page: signed out, a coach, a refused email and a server problem', async () => quiet(async () => {
  reset();
  let { ctx, page } = await open([390, 760], false);
  await page.waitForSelector('#step-signin:not([hidden])');
  assert(await page.getAttribute('#signin', 'href') === '/login.html?next=%2Fwithdraw');
  assert(await page.isVisible('a[href^="mailto:Courtdraw.info@gmail.com"]'), 'another way for someone who cannot sign in');
  await shot(page, 'withdraw-0-signed-out-390x760');
  await ctx.close();

  docs.set('users/u1', { plan: 'pro', clubMember: true });
  ({ ctx, page } = await open([390, 760]));
  await page.waitForSelector('#step-none:not([hidden])');
  assert(/club/i.test(await page.textContent('#none-text')));
  await ctx.close();

  reset(); refuse = ACK;
  ({ ctx, page } = await open([390, 760]));
  await page.fill('#name', 'Test Coach'); await page.click('#ask'); await page.click('#confirm');
  await page.waitForSelector('#step-done:not([hidden])');
  assert(await page.isVisible('#done-late') && !(await page.isVisible('#done-sent')));
  await ctx.close();

  reset();
  ({ ctx, page } = await open([390, 760]));
  await page.fill('#name', 'Test Coach'); await page.click('#ask');
  await page.route('**/api/withdraw', r => r.fulfill({ status: 500, body: 'x' }));
  await page.click('#confirm');
  await page.waitForSelector('#confirm-error:not([hidden])');
  assert(await page.isEnabled('#confirm') && !requests().length, 'it can be tried again');
  await ctx.close();
}));

const LATE = ['This form is for the first 14 days of a subscription. Yours started on 20 December 2026.',
  'To stop the next payment, use Manage billing in the app. You keep your plan until the end of the period.'];
async function stepOn(day, timezone, account) {
  if (account) Object.assign(docs.get('users/u1'), account);
  const o = await open([390, 760], true, '/withdraw.html', {}, day, timezone);
  await o.page.waitForSelector('#step-loading', { state: 'hidden' });
  return { ...o, step: await o.page.evaluate(() => document.querySelector('main > :not([hidden])').id) };
}

test('the form is there for 14 days and three more, for a weekend or a holiday at the end', async () => {
  for (const [want, day, timezone] of [
    ['step-form', '2026-12-20'], ['step-form', '2026-12-21'], ['step-form', '2027-01-03'], ['step-form', '2027-01-06'], ['step-form', '2027-01-06T23:59:00Z'],
    ['step-late', '2027-01-07T00:01:00Z'], ['step-late', '2027-01-07'], ['step-late', '2027-12-20'],
    ['step-form', '2027-01-07T07:30:00Z', 'America/Los_Angeles']]) {   // still the evening of the 6th there
    reset();
    const { ctx, step } = await stepOn(day, timezone);
    assert(step === want, `${day} ${timezone || ''}: ${step}`);
    await ctx.close();
  }
});

test('after that: a neutral text, no form, and the address for help', async () => {
  reset();
  const { ctx, page } = await stepOn('2027-01-07');
  const said = (await page.innerText('main')).replace(/\s+/g, ' ').trim();
  assert(said === ['Withdraw from contract', ...LATE, 'Cannot sign in, or need help? Write to Courtdraw.info@gmail.com from the address of your account.'].join(' '), said);
  assert(!await page.locator('main :is(input, button)').filter({ visible: true }).count(), 'something to fill in');
  assert(await page.isVisible('#help a[href^="mailto:"]'));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
  await shot(page, 'withdraw-4-late-390x760');
  assert(json(await call('POST', YES)).request.id, 'the server takes a request as before');
  await ctx.close();
});

test('after the change to yearly the form is there again, for 14 days and three more', async () => {
  const main = async page => (await page.innerText('main')).replace(/\s+/g, ' ');
  for (const [want, day] of [['step-late', '2027-03-09'], ['step-form', '2027-03-10'], ['step-form', '2027-03-24'], ['step-form', '2027-03-27'], ['step-late', '2027-03-28T00:01:00Z']]) {
    reset(); docs.get('users/u1').subscribedAt = '2026-10-01T09:00:00.000Z'; const { ctx, page, step } = await stepOn(day, 'UTC', day < '2027-03-10' ? {} : YEARLY); assert(step === want, `${day}: ${step}`);
    const said = await main(page);
    if (want === 'step-form') {
      assert(said.includes('You changed to yearly on 10 March 2027. You can withdraw until 24 March 2027, without giving a reason. You then get a full refund of the €44.94 you paid for the year.') && !said.includes('You then get a full refund.'), said);
      assert(await page.textContent('#contract') === 'CourtDraw Pro, started on 1 October 2026, yearly since 10 March 2027', 'the contract');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
      if (day === '2027-03-10') { await shot(page, 'withdraw-5-yearly-390x760'); await page.fill('#name', 'Test Coach'); await page.click('#ask'); await page.click('#confirm'); await page.waitForSelector('#step-done:not([hidden])'); const end = await main(page); assert(end.includes(BACK) && !end.includes('everything you paid'), end); await shot(page, 'withdraw-6-yearly-done-390x760'); }
    } else if (day > '2027-03-10') assert(said.includes('This form is for the first 14 days after a change to yearly. Yours was on 10 March 2027, so the last day was 24 March 2027.'), said);
    await ctx.close();
  }
});

test('a change to yearly without a start date (older customers): the page and both emails speak of the yearly payment', async () => {
  for (const [want, day] of [['step-form', '2027-03-27'], ['step-late', '2027-03-28T00:01:00Z']]) {
    reset(); const { ctx, page, step } = await stepOn(day, 'UTC', { ...YEARLY, subscribedAt: undefined }); assert(step === want, `${day}: ${step}`);
    const said = (await page.innerText('main')).replace(/\s+/g, ' ');
    assert(said.includes(want === 'step-form' ? 'You can withdraw until 24 March 2027, without giving a reason. You then get a full refund of the €44.94 you paid for the year.' : 'Yours was on 10 March 2027, so the last day was 24 March 2027.') && !/refund\. |started on/.test(said), said);
    if (want === 'step-form') { await call('POST', YES); assert(sent.find(ACK).text.includes(BACK) && sent.find(OWNER).text.includes('€44.94, the yearly payment of 10 March 2027'), sent.map(m => m.text).join()); }
    await ctx.close();
  }
});
test('at the edge of the first 14 days the page says what the emails say', async () => {
  for (const [days, all] of [[17.9, true], [18.1, false]]) {   // by the clock of the server, whatever the browser thinks
    reset(); const at = Date.now(), { ctx, page } = await stepOn(new Date(at).toISOString(), 'Pacific/Kiritimati', { subscribedAt: new Date(at - days * 864e5).toISOString(), yearlySince: new Date(at - 864e5).toISOString(), yearlyPaid: '€44.94' });
    const said = (await page.innerText('main')).replace(/\s+/g, ' '); await call('POST', YES); const mail = sent.find(ACK).text;
    assert(said.includes('You then get a full refund. ') === all && mail.includes(ALL) === all && said.includes('€44.94') !== all && mail.includes('€44.94') !== all, `${days}: ${said} ${mail}`);
    await ctx.close();
  }
});

test('without a start date the form is there; a request already made shows its confirmation at any time', async () => {
  reset();
  let { ctx, step } = await stepOn('2027-06-01', 'UTC', { subscribedAt: undefined });
  assert(step === 'step-form', step);
  await ctx.close();
  reset();
  await call('POST', YES);
  ({ ctx, step } = await stepOn('2027-06-01'));
  assert(step === 'step-done', step);
  await ctx.close();
});

// ── The account menu of the app ───────────────────────────────────────────────
const MATCH_CARD = '#mc-card';
const ACCOUNT = {
  testAccount: JSON.stringify({ plan: 'free', username: 'coach' }),
  courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }),
  cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'tennis_singles', courtdraw_visits: JSON.stringify({ n: 5, seen: 0 }),
};
async function openApp(size, signedIn, storage, day = '2026-12-28') {
  const o = await open(size, signedIn, '/courtdraw-app.html', { ...ACCOUNT, ...storage }, day);
  await ready(o.page);
  return o;
}
// The account's own record has been read, and the page has had its turn.
async function ready(page) {
  await page.waitForFunction(() => document.querySelector('.player-token') && typeof window.__signInWithGoogleInline === 'function');
  if (await page.evaluate(() => !!localStorage.testUser)) await page.waitForFunction(() => window.__planState);
  await page.waitForTimeout(400);
}

for (const size of [[390, 844], [382, 678]]) {
  test(`the account menu at ${size}: nothing about withdrawing, no gap and no divider too many`, async () => {
    for (const [plan, name, account] of [
      ['free', 'Free Plan', {}], ['free', 'Free Plan', { stripeCustomerId: 'cus_test1' }],
      ['pro', 'Pro Plan', { stripeCustomerId: 'cus_test1' }], ['club', 'Club Plan', { stripeCustomerId: 'cus_test1', clubId: 'club_u1' }]]) {
      const { ctx, page } = await openApp(size, true, { testAccount: JSON.stringify({ plan, username: 'coach', ...account }) });
      await page.evaluate(() => openAccountMenu());
      const at = `${name}${account.stripeCustomerId ? ', a customer' : ''}`;
      const menu = page.locator('#account-menu');
      assert(await page.innerText('#acct-plan').then(t => t.toLowerCase()) === name.toLowerCase(), at);
      assert(!/withdraw|terms/i.test(await menu.innerHTML()), `${at}: ${(await menu.innerText()).replace(/\n+/g, ' | ')}`);
      const rows = await menu.evaluate(m => [...m.children].filter(e => e.getBoundingClientRect().height).map(e => { const r = e.getBoundingClientRect(); return { divider: e.matches('.acct-divider'), name: e.innerText.trim(), top: r.top, bottom: r.bottom }; }));
      assert(!rows[0].divider && !rows.at(-1).divider && rows.some(r => r.divider), `${at}: a divider at an end`);
      rows.slice(1).forEach((r, i) => {
        assert(!(r.divider && rows[i].divider), `${at}: two dividers after another`);
        const gap = r.top - rows[i].bottom, most = r.divider || rows[i].divider ? 24 : 6;
        assert(gap >= 0 && gap <= most, `${at}: ${gap}px between "${rows[i].name}" and "${r.name}"`);
      });
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `menu-${plan}-${size.join('x')}.png`) });
      assert(!page.errors.length, page.errors.join());
      await ctx.close();
    }
  });
}

test('the page shows no name and no address', () => {
  assert(!/Grigaut|Csíki|1118/.test(read(ON, 'withdraw.html')), 'it does');
});

test('the Match Chart card keeps its strip, also for accounts from before', async () => {
  const { ctx, page } = await openApp([390, 760], true, {}, new Date().toISOString().slice(0, 10));
  await page.waitForSelector(MATCH_CARD, { state: 'visible' });
  assert(await page.evaluate(() => { const bottom = document.getElementById('mc-card').getBoundingClientRect().bottom; return [...document.querySelectorAll('.player-token')].every(t => t.getBoundingClientRect().top >= bottom); }), 'a player is under it');
  await ctx.close();
});

// ── Run ───────────────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/withdraw') {
    let body = ''; for await (const c of req) body += c;
    const r = await api({ httpMethod: req.method, headers: req.headers, body });
    res.writeHead(r.statusCode, r.headers || {}); return res.end(r.body);
  }
  const f = path.join(ON, path.normalize(url.pathname));
  if (!f.startsWith(ON) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
}).listen(0);
BASE = `http://localhost:${server.address().port}`;
let passed = 0;
try {
  try { api = load(ON, 'netlify/functions/withdraw.js'); retry = load(ON, 'netlify/functions/withdrawal-emails.js'); } catch (e) { console.log('  (not built yet:', e.message.split('\n')[0] + ')'); }
  browser = await chromium.launch();
  for (const t of tests.filter(t => !process.argv[2] || new RegExp(process.argv[2]).test(t.name))) {
    try { await t.fn(); passed++; console.log(`  ✓ ${t.name}`); }
    catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message.split('\n').slice(0, 3).join(' ')}`); }
  }
} finally { await browser?.close(); server.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
