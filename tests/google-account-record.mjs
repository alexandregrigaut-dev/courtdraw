// Tests for the address webhook.js writes to when the account has none.
//
// Only registerUser ever wrote users/{uid}.email. An account created by a
// first Google sign-in had a username and nothing else, so every notice in
// webhook.js — the trial ending, the failed payment, the cancellation — was
// skipped for that customer. Silently: there was no address to fail to.
//
// These exercise the handler against stubs, because it only ever runs on
// Netlify against live Stripe.
//
// Run: node tests/google-account-record.mjs

import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

let sentEmails = [];
let userDocs = {};
let stripeCustomer = null;      // what Stripe reports for the customer
let customerRetrieves = 0;      // how often we asked it
let customerThrows = false;

function resetWorld(userData = {}) {
  sentEmails = [];
  customerRetrieves = 0;
  customerThrows = false;
  stripeCustomer = { id: 'cus_1', email: 'from-stripe@example.com' };
  userDocs = { u1: { plan: 'pro', stripeCustomerId: 'cus_1', username: 'coach_x', ...userData } };
}

const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'stripe') {
    return () => ({
      webhooks: { constructEvent: (body) => JSON.parse(body) },
      customers: {
        retrieve: async () => {
          customerRetrieves += 1;
          if (customerThrows) throw new Error('simulated Stripe outage');
          return stripeCustomer;
        },
      },
      subscriptions: {
        retrieve: async () => ({ trial_end: null }),
        list: async () => ({ data: [] }),
      },
    });
  }
  if (request === 'firebase-admin') {
    const snapshot = (id) => (userDocs[id] ? { ...userDocs[id] } : undefined);
    const docRef = (id) => ({
      async get() { return { exists: !!userDocs[id], data: () => snapshot(id) }; },
      async update(patch) { Object.assign(userDocs[id] ||= {}, patch); },
      async set(patch) { Object.assign(userDocs[id] ||= {}, patch); },
    });
    return {
      apps: [{}],
      initializeApp() {},
      credential: { cert: () => ({}) },
      firestore: Object.assign(() => ({
        collection: () => ({
          doc: docRef,
          where: () => ({
            limit: () => ({
              async get() {
                const ids = Object.keys(userDocs);
                return {
                  empty: ids.length === 0,
                  docs: ids.map(id => ({ id, data: () => snapshot(id), ref: docRef(id) })),
                };
              },
            }),
          }),
        }),
      }), { FieldValue: { increment: (n) => n } }),
    };
  }
  return realLoad.apply(this, arguments);
};

globalThis.fetch = async (url, opts) => {
  sentEmails.push(JSON.parse(opts.body));
  return { ok: true, status: 200, async text() { return ''; } };
};

process.env.PUBLIC_URL = 'https://courtdraw.app';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
process.env.FIREBASE_PRIVATE_KEY = 'x';

const { handler } = require(path.join(ROOT, 'netlify/functions/webhook.js'));

const DAY = 86400;
const SOON = Math.floor(Date.now() / 1000) + 2 * DAY;

const call = (type, object) => handler({
  httpMethod: 'POST',
  headers: { 'stripe-signature': 'sig' },
  body: JSON.stringify({ type, data: { object } }),
});

// The trial-ending warning: the handler reads userData.email and sends nothing
// without one, which is exactly what these accounts hit.
const trialEnding = () => call('customer.subscription.trial_will_end', {
  id: 'sub_1', customer: 'cus_1', status: 'trialing', trial_end: SOON,
  items: { data: [{ price: { id: 'price_x' } }] },
});

test('an account with no email is reached at the address that paid', async () => {
  resetWorld();                                  // no email on the record
  await trialEnding();
  assert(sentEmails.length === 1,
    `the warning must still go out, sent ${sentEmails.length}`);
  assert(sentEmails[0].email === 'from-stripe@example.com',
    `to Stripe's address, got ${sentEmails[0].email}`);
});

test('and it is used, not stored: the address that paid may not be the account\'s', async () => {
  resetWorld();
  await trialEnding();
  assert(!userDocs.u1.email, `the record must be left alone, got ${JSON.stringify(userDocs.u1)}`);
});

test('an account that has an email is never looked up in Stripe', async () => {
  resetWorld({ email: 'coach@example.com' });
  await trialEnding();
  assert(customerRetrieves === 0,
    `no customer lookup was needed, made ${customerRetrieves}`);
  assert(sentEmails[0].email === 'coach@example.com',
    'and the account address is the one used');
});

test('with no address anywhere, nothing is sent and nothing breaks', async () => {
  resetWorld();
  stripeCustomer = { id: 'cus_1', email: null };
  const res = await trialEnding();
  assert(res.statusCode === 200, `the webhook must still succeed, got ${res.statusCode}`);
  assert(sentEmails.length === 0, `nothing to send to, sent ${sentEmails.length}`);
  assert(!('email' in userDocs.u1), 'and no empty email is written to the record');
});

test('a deleted Stripe customer is not mistaken for an address', async () => {
  resetWorld();
  stripeCustomer = { id: 'cus_1', deleted: true, email: 'stale@example.com' };
  const res = await trialEnding();
  assert(res.statusCode === 200, `still a success, got ${res.statusCode}`);
  assert(sentEmails.length === 0,
    `a deleted customer is not someone to write to, sent ${sentEmails.length}`);
});

test('Stripe being unreadable does not fail the webhook', async () => {
  // A 500 here makes Stripe retry the event, which is worse than no email:
  // the handler's other work has already been done by this point.
  resetWorld();
  customerThrows = true;
  const res = await trialEnding();
  assert(res.statusCode === 200, `expected 200, got ${res.statusCode}`);
  assert(sentEmails.length === 0, 'and no email, since there is no address');
});

// ── Run ──────────────────────────────────────────────────────────────────────
let passed = 0, failed = 0;
for (const { name, fn } of tests) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n      ${e.message}`); failed++; }
}
console.log(`${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
