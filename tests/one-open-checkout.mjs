// One account has one checkout page that can be paid, and we hear about it when
// an account holds two live subscriptions.
//
// The real create-checkout-session.js and webhook.js run against one Stripe and
// one Firestore, both held in memory, so that a page opened by the first can be
// paid and reported to the second. The Stripe here keeps the rules that matter:
// only an open page can be paid or closed, and a page opened with an email makes
// a new customer.
//
// Run: node tests/one-open-checkout.mjs

import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

Object.assign(process.env, {
  STRIPE_PRICE_ID_PRO_MONTHLY: 'price_m', STRIPE_PRICE_ID_PRO_YEARLY: 'price_y', STRIPE_PRICE_ID_CLUB: 'price_club',
  PUBLIC_URL: 'https://courtdraw.app', FIREBASE_PRIVATE_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'whsec', RESEND_API_KEY: 're_x',
});

// ── The world ────────────────────────────────────────────────────────────────
let users, docs, customers, subs, sessions, ownMail, coachMail, down, number, line, mailKeys;
function resetWorld() {
  users = { u1: { email: 'coach@example.com', plan: 'free' } };
  docs = {}; customers = {}; subs = {}; sessions = {};
  ownMail = []; coachMail = []; mailKeys = new Set();
  down = {};              // what cannot be reached: database, closing, list, mail
  number = 0; line = Promise.resolve();
}
const copy = x => (x === undefined ? undefined : structuredClone(x));
const soon = () => new Promise(r => setTimeout(r, 1));

const stripe = {
  webhooks: { constructEvent: body => JSON.parse(body) },
  customers: { retrieve: async id => { await soon(); return { id, ...customers[id] }; } },
  subscriptions: {
    retrieve: async id => { await soon(); return copy(subs[id]); },
    list: async ({ customer }) => {
      await soon();
      if (down.list) throw new Error('Stripe is down');
      return { data: copy(Object.values(subs).filter(s => s.customer === customer)) };
    },
  },
  checkout: { sessions: {
    create: async params => {
      await soon();
      const id = `cs_${++number}`;
      sessions[id] = { id, status: 'open', url: `https://checkout.stripe.com/${id}`, subscription: null, params };
      return copy(sessions[id]);
    },
    expire: async id => {
      await soon();
      if (down.closing) throw new Error('Stripe is down');
      if (sessions[id].status !== 'open') throw new Error('Only Checkout Sessions with a status in ["open"] can be expired.');
      sessions[id].status = 'expired';
      return copy(sessions[id]);
    },
    retrieve: async (id, params) => {
      await soon();
      if (down.closing) throw new Error('Stripe is down');
      const s = copy(sessions[id]);
      if (s.subscription && params?.expand?.includes('subscription')) s.subscription = copy(subs[s.subscription]);
      return s;
    },
  } },
};

const place = name => (name === 'users' ? users : (docs[name] ||= {}));
function docRef(coll, id) {
  const reach = async () => { await soon(); if (down.database && coll !== 'users') throw new Error('Firestore unavailable'); };
  return {
    id, coll,
    async get() { await reach(); const d = place(coll)[id]; return { exists: !!d, id, data: () => copy(d) }; },
    async set(v, o) { await reach(); place(coll)[id] = o?.merge ? { ...place(coll)[id], ...v } : copy(v); },
    async update(v) { await reach(); if (!place(coll)[id]) throw new Error('no document to update'); Object.assign(place(coll)[id], v); },
  };
}
const database = {
  collection: name => ({
    doc: id => docRef(name, id),
    where: (field, _, value) => ({ limit: () => ({ async get() {
      const found = Object.entries(place(name)).filter(([, d]) => d[field] === value);
      return { empty: !found.length, docs: found.map(([id, d]) => ({ id, data: () => copy(d), ref: docRef(name, id) })) };
    } }) }),
  }),
  // One after the other, which is what Firestore's retries come down to.
  runTransaction(fn) {
    const mine = line.then(async () => {
      const writes = [];
      const answer = await fn({
        get: ref => ref.get(),
        set: (ref, v, o) => { writes.push(() => ref.set(v, o)); },
        update: (ref, v) => { writes.push(() => ref.update(v)); },
      });
      for (const w of writes) await w();
      return answer;
    });
    line = mine.catch(() => {});
    return mine;
  },
};

const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'stripe') return () => stripe;
  if (request === 'resend') return { Resend: class { constructor() { this.emails = { send: async (mail, { idempotencyKey } = {}) => {
    if (down.mail) return { error: { statusCode: 429, name: 'daily_quota_exceeded' } };
    if (!mailKeys.has(idempotencyKey)) { mailKeys.add(idempotencyKey); ownMail.push(mail); }
    return { data: { id: 'm' } };
  } }; } } };
  if (request === 'firebase-admin') return {
    apps: [{}], initializeApp() {}, credential: { cert: () => ({}) },
    auth: () => ({ verifyIdToken: async () => ({ uid: 'u1', email: 'coach@example.com' }) }),
    firestore: Object.assign(() => database, { FieldValue: { increment: n => n } }),
  };
  return realLoad.apply(this, arguments);
};
globalThis.fetch = async (url, opts) => {
  if (String(url).includes('send-email')) coachMail.push(JSON.parse(opts.body).template);
  return { ok: true, status: 200, async text() { return ''; } };
};

const { handler: checkout } = require(path.join(ROOT, 'netlify/functions/create-checkout-session.js'));
const { handler: webhook } = require(path.join(ROOT, 'netlify/functions/webhook.js'));

// ── What a coach and Stripe do ───────────────────────────────────────────────
async function open(priceId = 'price_m') {
  const r = await checkout({ httpMethod: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify({ priceId }) });
  const body = JSON.parse(r.body);
  return { code: r.statusCode, ...body, id: body.url && body.url.split('/').pop() };
}
const canPay = id => sessions[id].status === 'open';
// Completes a page. The webhook is handed back, to arrive when the test says so.
function pay(id) {
  const s = sessions[id];
  assert(s.status === 'open', `${id} is ${s.status} and cannot be paid`);
  const customer = s.params.customer || `cus_${++number}`, sub = `sub_${++number}`;
  customers[customer] ||= { email: s.params.customer_email };
  subs[sub] = { id: sub, customer, status: 'trialing', trial_end: 1893456000,
    items: { data: [{ id: 'si_1', price: { id: s.params.line_items[0].price, unit_amount: 600, currency: 'eur' } }] } };
  Object.assign(s, { status: 'complete', subscription: sub });
  return { sub, customer, arrives: () => webhook({ headers: { 'stripe-signature': 's' }, body: JSON.stringify({
    type: 'checkout.session.completed',
    data: { object: { customer, customer_email: s.params.customer_email || null, subscription: sub, payment_status: 'no_payment_required', metadata: s.params.metadata } } }) }) };
}
// Two pages that are both still open, as when the older one could not be closed.
async function twoPages(a = 'price_m', b = 'price_m') {
  down.closing = true;
  const pages = [await open(a), await open(b)];
  down.closing = false;
  return pages.map(p => pay(p.id));
}
const openPages = () => Object.values(sessions).filter(s => s.status === 'open').length;

// ── One page that can be paid ────────────────────────────────────────────────
test('a new checkout closes the older open one', async () => {
  const a = await open(), b = await open();
  assert(a.code === 200 && b.code === 200, `expected two pages, got ${a.code} and ${b.code}`);
  assert(!canPay(a.id), 'the older page can still be paid');
  assert(canPay(b.id), 'the newer page must be payable');
  await pay(b.id).arrives();
  assert(users.u1.plan === 'pro', 'the plan is given');
  assert(!ownMail.length, 'one subscription is nothing to report');
});

test('a third closes the second', async () => {
  await open(); await open(); const c = await open();
  assert(openPages() === 1 && canPay(c.id), `${openPages()} pages can be paid`);
});

test('two at the same moment leave one page', async () => {
  const both = await Promise.all([open(), open()]);
  assert(both.every(p => p.code === 200), 'both get an answer');
  assert(openPages() === 1, `${openPages()} pages can be paid`);
});

test('another plan closes the older page too', async () => {
  const pro = await open('price_m'), club = await open('price_club');
  assert(!canPay(pro.id) && canPay(club.id), 'only the plan chosen last can be paid');
});

test('accounts do not close each other\'s pages', async () => {
  docs.openCheckouts = { u2: { session: 'cs_other' } };
  sessions.cs_other = { id: 'cs_other', status: 'open' };
  await open(); await open();
  assert(canPay('cs_other'), 'the page of another account was closed');
});

test('a page paid a moment ago refuses the next, before Stripe has told us', async () => {
  const first = pay((await open()).id);
  const second = await open();
  assert(second.code === 409 && second.error === 'already_subscribed' && second.plan === 'pro', JSON.stringify(second));
  assert(openPages() === 0, 'the page of the refused checkout can still be paid');
  const third = await open('price_club');
  assert(third.code === 409, `asking again was allowed: ${JSON.stringify(third)}`);
  await first.arrives();
  assert(users.u1.plan === 'pro', 'the plan is given');
  assert(Object.keys(subs).length === 1, 'one subscription');
});

test('a declined card is told as such', async () => {
  const first = pay((await open()).id);
  subs[first.sub].status = 'past_due';
  const next = await open();
  assert(next.code === 409 && next.error === 'subscription_past_due', JSON.stringify(next));
});

test('a subscription that has ended does not stand in the way', async () => {
  const first = pay((await open()).id);
  await first.arrives();
  subs[first.sub].status = 'canceled';
  const again = await open();
  assert(again.code === 200 && canPay(again.id), JSON.stringify(again));
});

test('nothing here can stop a sale: the database is away', async () => {
  down.database = true;
  const a = await open(), b = await open();
  assert(a.code === 200 && b.code === 200, `got ${a.code} and ${b.code}`);
  assert(canPay(b.id), 'the page must be payable');
});

test('nothing here can stop a sale: the older page cannot be closed', async () => {
  down.closing = true;
  const a = await open(), b = await open();
  assert(a.code === 200 && b.code === 200, `got ${a.code} and ${b.code}`);
  assert(canPay(b.id), 'the page must be payable');
});

// ── Two live subscriptions ───────────────────────────────────────────────────
test('two live subscriptions of one account: we get one email with both', async () => {
  const [a, b] = await twoPages();
  await a.arrives();
  assert(!ownMail.length, 'the first one alone is nothing to report');
  await b.arrives();
  assert(ownMail.length === 1, `${ownMail.length} emails`);
  const { to, text, html } = ownMail[0];
  assert(to === 'Courtdraw.info@gmail.com', `sent to ${to}`);
  for (const id of ['u1', a.sub, b.sub, a.customer, b.customer]) {
    assert(text.includes(id) && html.includes(id), `${id} is missing`);
  }
  assert(!/coach@example\.com/.test(text + html), 'IDs only, no address of a coach');
});

test('the coach still gets the plan and the welcome, and nothing is cancelled', async () => {
  const [a, b] = await twoPages();
  await a.arrives(); const r = await b.arrives();
  assert(r.statusCode === 200, `answered ${r.statusCode}`);
  assert(users.u1.plan === 'pro' && users.u1.stripeCustomerId === b.customer, JSON.stringify(users.u1));
  assert(coachMail.join() === 'proTrialStarted,proTrialStarted', coachMail.join());
  assert(Object.values(subs).every(s => s.status === 'trialing'), 'a subscription was changed');
});

test('both told at the same moment: we still hear of it', async () => {
  const [a, b] = await twoPages();
  await Promise.all([a.arrives(), b.arrives()]);
  assert(ownMail.length === 1, `${ownMail.length} emails`);
});

test('two on the same customer count as well', async () => {
  users.u1.stripeCustomerId = 'cus_old'; customers.cus_old = {};
  const [a, b] = await twoPages();
  assert(a.customer === 'cus_old' && b.customer === 'cus_old', 'both must be on one customer');
  await a.arrives(); await b.arrives();
  assert(ownMail.length === 1, `${ownMail.length} emails`);
});

test('Stripe tells the same thing twice: one subscription is never two', async () => {
  const one = pay((await open()).id);
  await one.arrives(); await one.arrives();
  assert(!ownMail.length, 'reported against itself');
});

test('the same two are reported once, whichever is told again', async () => {
  const [a, b] = await twoPages();
  await a.arrives(); await b.arrives();
  mailKeys.clear();   // the mail service forgets a key after a day
  await a.arrives(); await b.arrives();
  assert(ownMail.length === 1, `${ownMail.length} emails`);
});

test('three purchases: the first is not forgotten', async () => {
  const [a, b] = await twoPages();
  await a.arrives(); await b.arrives();
  subs[b.sub].status = 'canceled';
  down.closing = true; const third = await open(); down.closing = false;
  await pay(third.id).arrives();
  assert(ownMail.length === 2 && ownMail[1].text.includes(a.sub) && !ownMail[1].text.includes(b.sub), JSON.stringify(ownMail.map(m => m.text)));
});

test('a new one after the old one has ended is nothing to report', async () => {
  const first = pay((await open()).id);
  await first.arrives();
  subs[first.sub].status = 'canceled';
  await pay((await open()).id).arrives();
  assert(!ownMail.length, 'an ended subscription was counted');
});

test('an email that is refused leaves a note, and goes out when Stripe tells us again', async () => {
  const [a, b] = await twoPages();
  await a.arrives();
  down.mail = true;
  const r = await b.arrives();
  assert(r.statusCode === 200 && users.u1.plan === 'pro', 'the coach must not feel it');
  const notes = Object.values(docs.diagnostics).filter(d => d.uid === 'u1');
  assert(notes.length === 1 && notes[0].emailSent === false, JSON.stringify(notes));
  down.mail = false;
  await b.arrives();
  assert(ownMail.length === 1, 'the next time it must go out');
});

test('Stripe cannot be asked: the coach gets the plan, and a note is left', async () => {
  const [a, b] = await twoPages();
  await a.arrives();
  down.list = true;
  const r = await b.arrives();
  assert(r.statusCode === 200 && users.u1.plan === 'pro', 'the coach must not feel it');
  assert(Object.values(docs.diagnostics).some(d => d.uid === 'u1' && d.error), JSON.stringify(docs.diagnostics));
});

// ── Run ──────────────────────────────────────────────────────────────────────
let failed = 0;
const quiet = { warn: console.warn, error: console.error };
for (const { name, fn } of tests) {
  resetWorld();
  const said = [];
  console.warn = console.error = (...a) => said.push(a.join(' '));
  try { await fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message}${said.length ? `\n      ${said.join('\n      ')}` : ''}`); }
  Object.assign(console, quiet);
}
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
