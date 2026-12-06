// Tests for subscription-reconcile: does Stripe agree with Firestore about
// who is paying?
//
// Written because they did not. On 6 December 2026 Stripe showed 8 live
// subscriptions and the app had 7 accounts on a paid plan. Nothing in the
// codebase had ever compared the two, so the drift was invisible until
// someone counted by hand.
//
// The failure this must not have is a false clean bill of health. A report
// that says "in sync" because it looked in the wrong place is worse than no
// report, so the tests below care most about drift being FOUND.
//
// Run: node tests/subscription-reconcile.mjs

import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

process.env.INTERNAL_SECRET      = 'test-secret';
process.env.FIREBASE_PRIVATE_KEY = 'x';

// ── The world ─────────────────────────────────────────────────────────────────
let stripeSubs = [];   // [{id, customer, status}]
let authUsers  = [];   // [{uid}]
let userDocs   = {};   // uid -> doc
let listPages  = 1;    // how many pages Stripe splits its subscriptions over

function world({ subs = [], users = {} } = {}) {
  stripeSubs = subs;
  userDocs   = { ...users };
  authUsers  = Object.keys(users).map(uid => ({ uid }));
  listPages  = 1;
}

// ── Stubs ─────────────────────────────────────────────────────────────────────
const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'stripe') {
    return (key, opts) => ({
      __opts: opts,
      subscriptions: {
        async list({ limit, starting_after }) {
          // Mimic Stripe's cursor pagination so a report that reads only the
          // first page is caught rather than silently under-reporting.
          const size = Math.ceil(stripeSubs.length / listPages) || stripeSubs.length || 1;
          let start = 0;
          if (starting_after) {
            const at = stripeSubs.findIndex(s => s.id === starting_after);
            assert(at !== -1, `starting_after referenced an unknown id: ${starting_after}`);
            start = at + 1;
          }
          const data = stripeSubs.slice(start, start + Math.min(size, limit));
          return { data, has_more: start + data.length < stripeSubs.length };
        },
      },
    });
  }
  if (request === 'firebase-admin') {
    const byCustomer = (cid) => Object.entries(userDocs)
      .filter(([, d]) => d.stripeCustomerId === cid);
    return {
      apps: [{}],
      initializeApp() {},
      credential: { cert: () => ({}) },
      auth: () => ({ async listUsers() { return { users: authUsers, pageToken: undefined }; } }),
      firestore: Object.assign(() => ({
        collection: () => ({
          doc: (id) => ({ async get() { return { exists: !!userDocs[id], data: () => ({ ...userDocs[id] }) }; } }),
          where: (_f, _op, val) => ({
            limit: () => ({
              async get() {
                const hits = byCustomer(val);
                return {
                  empty: hits.length === 0,
                  docs: hits.slice(0, 1).map(([uid, d]) => ({ id: uid, data: () => ({ ...d }) })),
                };
              },
            }),
          }),
        }),
      }), { FieldValue: {} }),
    };
  }
  return realLoad.apply(this, arguments);
};

const { handler } = require(path.join(ROOT, 'netlify/functions/subscription-reconcile.js'));

const run = async ({ secret = 'test-secret' } = {}) => {
  const res = await handler({ httpMethod: 'GET', headers: { 'x-internal-secret': secret } });
  return { status: res.statusCode, raw: res.body, r: res.statusCode === 200 ? JSON.parse(res.body) : null };
};

// ── The case this was written for ─────────────────────────────────────────────

test('a customer paying while their account says free is found', async () => {
  world({
    subs:  [{ id: 'sub_1', customer: 'cus_1', status: 'active' }],
    users: { u1: { plan: 'free', stripeCustomerId: 'cus_1' } },
  });
  const { r } = await run();
  assert(r.inSync === false, 'this is drift and must not report in sync');
  assert(r.payingWithoutAccess.length === 1, `expected 1, got ${r.payingWithoutAccess.length}`);
  assert(r.payingWithoutAccess[0].uid === 'u1', 'it must name the account');
  assert(r.payingWithoutAccess[0].subscription === 'sub_1', 'and the subscription');
});

test('a subscription with no account behind it is found', async () => {
  world({ subs: [{ id: 'sub_x', customer: 'cus_x', status: 'active' }], users: {} });
  const { r } = await run();
  assert(r.payingWithoutAccess.length === 1, 'an unlinked subscription is drift');
  assert(r.payingWithoutAccess[0].uid === null, 'with no uid to report');
  assert(/no account/i.test(r.payingWithoutAccess[0].reason), `unhelpful reason: ${r.payingWithoutAccess[0].reason}`);
});

test('free Pro — an account on a paid plan with no subscription — is found', async () => {
  world({ subs: [], users: { u1: { plan: 'pro', stripeCustomerId: 'cus_gone' } } });
  const { r } = await run();
  assert(r.accessWithoutPaying.length === 1, 'the other direction must be reported too');
  assert(r.accessWithoutPaying[0].uid === 'u1');
  assert(r.inSync === false);
});

test('a correctly linked pair is reported as nothing', async () => {
  world({
    subs:  [{ id: 'sub_1', customer: 'cus_1', status: 'active' }],
    users: { u1: { plan: 'pro', stripeCustomerId: 'cus_1' } },
  });
  const { r } = await run();
  assert(r.inSync === true, `expected in sync, got ${JSON.stringify(r)}`);
  assert(r.counts.matched === 1, `expected 1 match, got ${r.counts.matched}`);
});

test('the real shape of the 6 Dec data: 8 live, 7 paid, one adrift', async () => {
  const subs = [], users = {};
  for (let i = 1; i <= 7; i++) {
    subs.push({ id: `sub_${i}`, customer: `cus_${i}`, status: 'active' });
    users[`u${i}`] = { plan: i === 1 ? 'club' : 'pro', stripeCustomerId: `cus_${i}` };
  }
  subs.push({ id: 'sub_8', customer: 'cus_8', status: 'active' });
  users.u8 = { plan: 'free', stripeCustomerId: 'cus_8' };   // the one paying for nothing
  world({ subs, users });

  const { r } = await run();
  assert(r.counts.stripeLive === 8, `expected 8 live, got ${r.counts.stripeLive}`);
  assert(r.counts.firestoreOnPaidPlan === 7, `expected 7 paid accounts, got ${r.counts.firestoreOnPaidPlan}`);
  assert(r.payingWithoutAccess.length === 1, 'exactly one should be adrift');
  assert(r.payingWithoutAccess[0].uid === 'u8');
  assert(r.accessWithoutPaying.length === 0, 'and nobody should have free Pro');
});

// ── Which Stripe states count as paying ───────────────────────────────────────

test('past_due and unpaid still count as paying', async () => {
  // Nothing in this app downgrades on those: the customer still has Pro and
  // Stripe is still collecting. Calling them dead would report every failing
  // renewal as drift and bury the real cases.
  for (const status of ['active', 'trialing', 'past_due', 'unpaid', 'paused']) {
    world({
      subs:  [{ id: 'sub_1', customer: 'cus_1', status }],
      users: { u1: { plan: 'pro', stripeCustomerId: 'cus_1' } },
    });
    const { r } = await run();
    assert(r.counts.stripeLive === 1, `${status} must count as live`);
    assert(r.inSync === true, `${status} with a paid account is not drift`);
  }
});

test('a cancelled subscription is not treated as paying', async () => {
  for (const status of ['canceled', 'incomplete', 'incomplete_expired']) {
    world({ subs: [{ id: 'sub_1', customer: 'cus_1', status }], users: {} });
    const { r } = await run();
    assert(r.counts.stripeLive === 0, `${status} must not count as live`);
    assert(r.payingWithoutAccess.length === 0, `${status} must not be reported as drift`);
  }
});

test('an account left on pro after its subscription was cancelled is caught', async () => {
  // The revoke webhook missing is the likeliest way free Pro happens.
  world({
    subs:  [{ id: 'sub_1', customer: 'cus_1', status: 'canceled' }],
    users: { u1: { plan: 'pro', stripeCustomerId: 'cus_1' } },
  });
  const { r } = await run();
  assert(r.accessWithoutPaying.length === 1, 'a cancelled sub leaving pro behind is drift');
});

// ── It must read everything ───────────────────────────────────────────────────

test('subscriptions past the first page are not missed', async () => {
  // A report that stops at page one would have declared the 6 Dec data clean.
  const subs = [], users = {};
  for (let i = 1; i <= 25; i++) {
    subs.push({ id: `sub_${i}`, customer: `cus_${i}`, status: 'active' });
    if (i !== 25) users[`u${i}`] = { plan: 'pro', stripeCustomerId: `cus_${i}` };
  }
  world({ subs, users });
  listPages = 4;                                   // force cursor pagination
  const { r } = await run();
  assert(r.counts.stripeSubscriptionsScanned === 25,
    `expected all 25 scanned, got ${r.counts.stripeSubscriptionsScanned}`);
  assert(r.payingWithoutAccess.length === 1 && r.payingWithoutAccess[0].subscription === 'sub_25',
    'the drift on the last page must still be found');
});

// ── Safety ────────────────────────────────────────────────────────────────────

test('the report never contains an email address', async () => {
  world({
    subs:  [{ id: 'sub_1', customer: 'cus_1', status: 'active' }],
    users: { u1: { plan: 'free', stripeCustomerId: 'cus_1', email: 'coach@example.com' } },
  });
  const { raw } = await run();
  assert(!raw.includes('@'), `the report must not carry a mailbox: ${raw}`);
});

test('it cannot be read without the secret', async () => {
  world({ subs: [], users: {} });
  const { status } = await run({ secret: 'wrong' });
  assert(status === 401, `expected 401, got ${status}`);
});

test('it pins the Stripe API version like every other client', async () => {
  const fs = await import('fs');
  const src = fs.readFileSync(path.join(ROOT, 'netlify/functions/subscription-reconcile.js'), 'utf8');
  const at = src.indexOf("require('stripe')(");
  assert(at !== -1, 'it should construct a Stripe client');
  const call = src.slice(at, src.indexOf(');', at) + 2);
  assert(/apiVersion:\s*'2026-09-30\.endive'/.test(call),
    'this client must pin the same API version as the rest');
});

// ── Runner ────────────────────────────────────────────────────────────────────
let passed = 0; const failures = [];
for (const t of tests) {
  try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; }
  catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); failures.push(t.name); }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(failures.length ? 1 : 0);
