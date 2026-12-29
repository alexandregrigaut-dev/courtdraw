// Tests for Pro → Club upgrades without double billing.
//
// Before this, nothing in the codebase cancelled or changed an existing
// subscription, so a Pro who upgraded to Club got a SECOND subscription and
// was billed for both — €6/mo or €49/yr plus €99/yr. Checked read-only against
// live Stripe on 24 Dec 2026: no account has ever held two subscriptions or
// two different price IDs, so nobody was ever charged twice. Nothing was
// stopping it.
//
// Cancelling the old subscription afterwards is not the fix and must not be
// reintroduced: customer.subscription.deleted keys off the CUSTOMER, not the
// subscription, so cancelling the old Pro would strip Club from the person who
// had just bought it. The subscription's price is switched instead, through
// Stripe's hosted confirmation, and this file pins both halves of that.
//
// Run: node tests/pro-to-club.mjs

import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

process.env.STRIPE_PRICE_ID_PRO_MONTHLY = 'price_pro_m';
process.env.STRIPE_PRICE_ID_PRO_YEARLY  = 'price_pro_y';
process.env.STRIPE_PRICE_ID_CLUB        = 'price_club';
process.env.PUBLIC_URL                  = 'https://courtdraw.app';
process.env.STRIPE_WEBHOOK_SECRET       = 'whsec_test';
process.env.FIREBASE_PRIVATE_KEY        = 'x';

// ── Captured side effects ─────────────────────────────────────────────────────
let userDocs   = {};
let clubDocs   = {};
let sentEmails = [];
let customerSubscriptions = [];
let listThrows = false;
let listCalls  = [];

function resetWorld(userData = {}) {
  sentEmails = [];
  clubDocs   = {};
  listThrows = false;
  listCalls  = [];
  customerSubscriptions = [];
  userDocs = {
    u1: { email: 'coach@example.com', plan: 'pro', stripeCustomerId: 'cus_1', ...userData },
  };
}

const sub = (id, status, priceId, extra = {}) => ({
  id, status, customer: 'cus_1',
  items: { data: [{ id: 'si_' + id, price: { id: priceId, unit_amount: priceId === 'price_club' ? 9900 : 4900, currency: 'eur' } }] },
  ...extra,
});

// ── Stubs ─────────────────────────────────────────────────────────────────────
const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'stripe') {
    return () => ({
      webhooks: { constructEvent: (body) => JSON.parse(body) },
      subscriptions: {
        retrieve: async () => ({ trial_end: null }),
        list: async (params) => {
          listCalls.push(params);
          if (listThrows) throw new Error('simulated Stripe outage');
          return { data: customerSubscriptions };
        },
      },
    });
  }
  if (request === 'firebase-admin') {
    // Collections are kept apart: users and clubs are both written here and a
    // stub that merged them could not tell a club code being created from a
    // user doc being updated.
    const other = {};
    const store = {
      users: () => userDocs,
      clubs: () => clubDocs,
      // Anything else the handler writes (diagnostics, for one) lands here
      // rather than throwing and making a test fail for the wrong reason.
      __other: () => other,
    };
    const col_ = (c) => (store[c] ? c : '__other');
    const snapshot = (c, id) => { const col = col_(c);
      return store[col]()[id] ? { ...store[col]()[id] } : undefined; };
    const docRef = (c, id) => { const col = col_(c); return ({
      id,
      async get() { return { exists: !!store[col]()[id], data: () => snapshot(col, id) }; },
      async update(patch) { Object.assign(store[col]()[id], patch); },
      async set(patch) { store[col]()[id] = { ...(store[col]()[id] || {}), ...patch }; },
    }); };
    return {
      apps: [{}],
      initializeApp() {},
      credential: { cert: () => ({}) },
      firestore: Object.assign(() => ({
        runTransaction: fn => { const w = []; return fn({ get: r => r.get(), set: (r, v) => { w.push(() => r.set(v)); }, update: (r, v) => { w.push(() => r.update(v)); } }).then(async a => { for (const f of w) await f(); return a; }); },
        collection: (c) => ({
          doc: (id) => docRef(c, id),
          where: () => ({
            limit: () => ({
              async get() {
                const col = col_(c);
                const ids = Object.keys(store[col]());
                return {
                  empty: ids.length === 0,
                  docs: ids.map(id => ({ id, data: () => snapshot(col, id), ref: docRef(col, id) })),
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

const { handler } = require(path.join(ROOT, 'netlify/functions/webhook.js'));

const fire = (type, object, previous_attributes) => handler({
  httpMethod: 'POST',
  headers: { 'stripe-signature': 'sig' },
  body: JSON.stringify({ type, data: { object, previous_attributes } }),
});

const clubCode = () => {
  const c = Object.values(clubDocs)[0];
  return c ? c.clubCode : null;
};

// ── Item 3: the switch grants Club, with everything a new Club gets ───────────

test('pro to club while active: Club is granted with a club and a join code', async () => {
  resetWorld();
  await fire('customer.subscription.updated',
    sub('sub_1', 'active', 'price_club'),
    { items: { data: [{ price: { id: 'price_pro_y' } }] } });

  assert(userDocs.u1.plan === 'club', `expected club, got ${userDocs.u1.plan}`);
  assert(userDocs.u1.clubId === 'club_u1', `expected a clubId, got ${userDocs.u1.clubId}`);
  // Without the club document and its code an upgraded club has no way to
  // invite a single coach — the plan would be live and useless.
  assert(clubDocs.club_u1, 'the club document must exist');
  assert(/^[A-Z0-9]{6}$/.test(clubDocs.club_u1.clubCode),
    `expected a 6-char join code, got ${clubDocs.club_u1.clubCode}`);
  assert(clubDocs.club_u1.ownerId === 'u1', 'and the club must belong to them');
  assert(sentEmails.some(e => /club/i.test(JSON.stringify(e))),
    'and they should be welcomed to Club');
});

test('pro to club while trialing: the trial is kept and restated at the new price', async () => {
  resetWorld({ isTrialing: true, trialAmount: 4900, trialCurrency: 'EUR' });
  const trialEnd = Math.floor(Date.now() / 1000) + 4 * 86400;
  await fire('customer.subscription.updated',
    sub('sub_1', 'trialing', 'price_club', { trial_end: trialEnd }),
    { items: { data: [{ price: { id: 'price_pro_y' } }] } });

  assert(userDocs.u1.plan === 'club', `expected club, got ${userDocs.u1.plan}`);
  assert(userDocs.u1.isTrialing === true, 'the trial continues');
  assert(userDocs.u1.trialEndsAt === new Date(trialEnd * 1000).toISOString(),
    'and keeps its end date');
  // The trial notice tells people what is about to be charged. Left at 4900 it
  // would promise €49 to someone about to be charged €99.
  assert(userDocs.u1.trialAmount === 9900,
    `the stated amount must follow the new plan, got ${userDocs.u1.trialAmount}`);
  assert(clubDocs.club_u1, 'a trialing Club is still a Club');
});

test('a re-delivered event changes nothing and re-sends nothing', async () => {
  resetWorld();
  const object = sub('sub_1', 'active', 'price_club');
  const prev   = { items: { data: [{ price: { id: 'price_pro_y' } }] } };
  await fire('customer.subscription.updated', object, prev);
  const firstCode = clubCode();
  const mailsAfterFirst = sentEmails.length;

  await fire('customer.subscription.updated', object, prev);

  assert(sentEmails.length === mailsAfterFirst,
    `a second delivery must send no further mail, got ${sentEmails.length} vs ${mailsAfterFirst}`);
  // A regenerated code would silently invalidate one already shared with the
  // club's coaching staff.
  assert(clubCode() === firstCode, 'and must not regenerate the join code');
  assert(userDocs.u1.plan === 'club', 'and they stay on Club');
});

test('a re-delivered Club checkout keeps the join code it already issued', async () => {
  // provisionClub is shared by the new-Club path and the upgrade path, and its
  // own guard is what stops a duplicate delivery regenerating a code that has
  // already been handed to a club's coaching staff. The upgrade path short-
  // circuits before reaching it, so this exercises it through the checkout
  // path, where nothing else stands in the way.
  resetWorld({ plan: 'free' });
  const session = {
    type: 'checkout.session.completed',
    object: {
      metadata: { priceId: 'price_club', userId: 'u1' },
      customer: 'cus_1',
      customer_email: 'coach@example.com',
      subscription: null,
    },
  };
  await handler({ httpMethod: 'POST', headers: { 'stripe-signature': 'sig' },
    body: JSON.stringify({ type: session.type, data: { object: session.object } }) });
  const firstCode = clubCode();
  assert(/^[A-Z0-9]{6}$/.test(firstCode), `expected a join code, got ${firstCode}`);

  await handler({ httpMethod: 'POST', headers: { 'stripe-signature': 'sig' },
    body: JSON.stringify({ type: session.type, data: { object: session.object } }) });

  assert(clubCode() === firstCode,
    `a re-delivery must not invalidate a shared code: ${firstCode} became ${clubCode()}`);
});

// ── Nothing is granted unless the switch really happened ─────────────────────

test('a customer who backs out is granted nothing', async () => {
  // Backing out of the hosted confirmation produces no subscription.updated at
  // all. The nearest thing Stripe would send is an unrelated update, which
  // must not look like a plan change.
  resetWorld();
  await fire('customer.subscription.updated',
    sub('sub_1', 'active', 'price_pro_y'),
    { default_payment_method: 'pm_old' });   // no items: nothing changed plan

  assert(userDocs.u1.plan === 'pro', `expected pro, got ${userDocs.u1.plan}`);
  assert(!userDocs.u1.clubId, 'no club id');
  assert(!clubDocs.club_u1, 'and no club document');
});

test('a failed prorated payment grants nothing', async () => {
  for (const status of ['past_due', 'incomplete', 'unpaid']) {
    resetWorld();
    await fire('customer.subscription.updated',
      sub('sub_1', status, 'price_club'),
      { items: { data: [{ price: { id: 'price_pro_y' } }] } });
    assert(userDocs.u1.plan === 'pro',
      `${status}: expected pro until it clears, got ${userDocs.u1.plan}`);
    assert(!clubDocs.club_u1, `${status}: no club document`);
  }
});

test('a switch to an unrecognised price grants nothing', async () => {
  resetWorld();
  await fire('customer.subscription.updated',
    sub('sub_1', 'active', 'price_someone_elses'),
    { items: { data: [{ price: { id: 'price_pro_y' } }] } });
  assert(userDocs.u1.plan === 'pro', `expected pro, got ${userDocs.u1.plan}`);
});

// ── Item 5: one subscription ending is not the same as having none ───────────

test('one of two subscriptions ending keeps the best plan they still hold', async () => {
  // The case that made cancelling the old Pro unsafe: the Pro ends, and this
  // handler keys off the customer, so it used to set plan 'free' and take
  // Club away from someone who had just paid for it.
  resetWorld({ plan: 'club', clubId: 'club_u1' });
  customerSubscriptions = [
    sub('sub_pro',  'canceled', 'price_pro_y'),
    sub('sub_club', 'active',   'price_club'),
  ];
  const res = await fire('customer.subscription.deleted', sub('sub_pro', 'canceled', 'price_pro_y'));

  assert(res.statusCode === 200, `expected 200, got ${res.statusCode}`);
  assert(userDocs.u1.plan === 'club',
    `they still pay for Club, got ${userDocs.u1.plan}`);
  assert(userDocs.u1.cancelledAt === undefined, 'nothing was cancelled for them');
  // A goodbye mail here would tell a current subscriber their account ended.
  assert(sentEmails.length === 0, `expected no mail, got ${JSON.stringify(sentEmails)}`);
});

test('a downgrade is kept at the best plan, not dropped to free', async () => {
  resetWorld({ plan: 'club' });
  customerSubscriptions = [
    sub('sub_club', 'canceled', 'price_club'),
    sub('sub_pro',  'active',   'price_pro_m'),
  ];
  await fire('customer.subscription.deleted', sub('sub_club', 'canceled', 'price_club'));
  assert(userDocs.u1.plan === 'pro', `expected pro, got ${userDocs.u1.plan}`);
});

test('the last subscription ending still revokes access', async () => {
  resetWorld({ plan: 'pro' });
  customerSubscriptions = [sub('sub_pro', 'canceled', 'price_pro_y')];
  await fire('customer.subscription.deleted', sub('sub_pro', 'canceled', 'price_pro_y'));
  assert(userDocs.u1.plan === 'free', `expected free, got ${userDocs.u1.plan}`);
  assert(userDocs.u1.cancelledAt, 'and the cancellation is recorded');
  assert(sentEmails.length === 1, `and they hear about it once, got ${sentEmails.length}`);
});

test('the subscription that just ended is not counted as still live', async () => {
  // This read can race the deletion, so Stripe may still report the ended
  // subscription as active. Trusting that would leave access in place forever.
  resetWorld({ plan: 'pro' });
  customerSubscriptions = [sub('sub_pro', 'active', 'price_pro_y')];   // stale
  await fire('customer.subscription.deleted', sub('sub_pro', 'canceled', 'price_pro_y'));
  assert(userDocs.u1.plan === 'free',
    `the ended subscription must be excluded by id, got ${userDocs.u1.plan}`);
});

test('an unreadable Stripe fails the event instead of guessing', async () => {
  resetWorld({ plan: 'club' });
  listThrows = true;
  const res = await fire('customer.subscription.deleted', sub('sub_pro', 'canceled', 'price_pro_y'));

  // Either guess is wrong: strip a paying customer, or leave a cancelled one
  // with access. A non-2xx makes Stripe re-deliver, which is the only safe
  // outcome.
  assert(res.statusCode === 500, `expected 500 so Stripe retries, got ${res.statusCode}`);
  assert(userDocs.u1.plan === 'club', 'and nothing was changed on a guess');
  assert(sentEmails.length === 0, 'and nobody was emailed');
});

// ── Item 1 and 4: which flow the server chooses ───────────────────────────────

test('the server switches the subscription instead of selling a second one', async () => {
  const mod = await import('../netlify/functions/_subscription-state.js');
  const { findLiveSubscription } = mod.default || mod;
  const M = { price_pro_m: 'pro', price_pro_y: 'pro', price_club: 'club' };

  const found = findLiveSubscription([sub('sub_1', 'active', 'price_pro_y')], M, 'pro');
  assert(found && found.id === 'sub_1' && found.itemId === 'si_sub_1',
    `the update flow needs the subscription and its item, got ${JSON.stringify(found)}`);

  for (const dead of ['canceled', 'incomplete_expired']) {
    assert(findLiveSubscription([sub('sub_1', dead, 'price_pro_y')], M, 'pro') === null,
      `${dead} is not switchable`);
  }
  assert(findLiveSubscription([sub('sub_1', 'active', 'price_club')], M, 'pro') === null,
    'and it must not return a Club subscription when asked for Pro');

  // Stripe cannot update a multi-item subscription through this flow. Skipping
  // makes the caller refuse; returning it would open a second subscription.
  const multi = sub('sub_1', 'active', 'price_pro_y');
  multi.items.data.push({ id: 'si_extra', price: { id: 'price_club' } });
  assert(findLiveSubscription([multi], M, 'pro') === null,
    'a multi-item subscription is not switchable');
});

// ── Run ───────────────────────────────────────────────────────────────────────
let passed = 0, failed = 0;
for (const { name, fn } of tests) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n      ${e.message}`); failed++; }
}
console.log(`${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
