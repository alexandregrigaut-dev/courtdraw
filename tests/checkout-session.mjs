// Tests for create-checkout-session: the one request that turns a coach into
// a paying customer.
//
// This exists because that request silently stopped working. Stripe removed
// `payment_method_types` from Checkout Session creation in API version
// 2026-09-30.endive, shipped in stripe-node 23.0.0. package.json declares
// `^23.0.0`, so the next Netlify build installed it and every upgrade began
// failing with a 500 — without a single line of this repo changing. Nothing
// caught it: the browser shows a toast, `begin_checkout` fires only after the
// response is known good so GA4 recorded nothing at all, and the first report
// came from a customer who read his own browser console.
//
// So the Stripe stub below mimics the live API rather than accepting anything:
// it rejects the removed parameter with Stripe's own message. A test here
// fails the way production failed.
//
// Run: node tests/checkout-session.mjs

import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

// ── Price ids, set before the handler is required so its lookup maps build ────
process.env.STRIPE_PRICE_ID_PRO_MONTHLY = 'price_pro_m';
process.env.STRIPE_PRICE_ID_PRO_YEARLY  = 'price_pro_y';
process.env.STRIPE_PRICE_ID_CLUB        = 'price_club';
process.env.PUBLIC_URL                  = 'https://courtdraw.app';
process.env.FIREBASE_PRIVATE_KEY        = 'x';

// ── Captured side effects ─────────────────────────────────────────────────────
let lastParams = null;
let stripeInit = null;
let verifyToken = async () => ({ uid: 'uid_1', email: 'coach@example.com' });
let stripeFailsWith = null;
let createCalls = [];          // every attempt, so a retry is visible
let rejectCustomerId = null;   // a customer id Stripe claims not to know
let userDoc = null;            // the caller's Firestore user doc, or null
let firestoreThrows = false;
let customerSubscriptions = [];   // what Stripe says this customer already has
let subscriptionListCalls = [];
let portalCalls = [];
let portalFailsWith = null;

function resetWorld() {
  lastParams = null;
  stripeFailsWith = null;
  createCalls = [];
  rejectCustomerId = null;
  userDoc = null;
  firestoreThrows = false;
  customerSubscriptions = [];
  subscriptionListCalls = [];
  portalCalls = [];
  portalFailsWith = null;
  verifyToken = async () => ({ uid: 'uid_1', email: 'coach@example.com' });
}

// ── Stubs ─────────────────────────────────────────────────────────────────────
// The Stripe stub enforces the same contract the live API does. Accepting
// whatever it is handed would make every assertion below vacuous: the old code
// would pass a test suite while production returned 500 to every customer.
const REMOVED_ON_CHECKOUT_CREATE = [
  'payment_method_types',
];

const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'stripe') {
    return (key, opts) => { stripeInit = { key, opts }; return ({
      checkout: { sessions: { create: async (params) => {
        for (const dead of REMOVED_ON_CHECKOUT_CREATE) {
          if (dead in params) {
            // Stripe's own wording, as returned to the customer who reported this.
            const e = new Error(
              `The \`${dead}\` parameter is no longer supported when creating a Checkout Session. ` +
              'To limit this session to specific payment methods (for example, card only), use ' +
              '`allowed_payment_method_types`.');
            e.type = 'StripeInvalidRequestError';
            throw e;
          }
        }
        createCalls.push(params);
        // Stripe rejects both together; a stub that tolerated it would hide
        // the one mistake this parameter pairing can produce.
        if ('customer' in params && 'customer_email' in params) {
          throw new Error('You may only specify one of these parameters: customer, customer_email.');
        }
        if (rejectCustomerId && params.customer === rejectCustomerId) {
          throw new Error(`No such customer: '${params.customer}'`);
        }
        if (stripeFailsWith) throw new Error(stripeFailsWith);
        lastParams = params;
        return { id: 'cs_test_123', url: 'https://checkout.stripe.com/c/pay/cs_test_123' };
      }, expire: async () => ({ status: 'expired' }) } },
      // Added when #83 gave the handler a subscription guard. Without these
      // the guard threw a TypeError on every test that stores a
      // stripeCustomerId, the handler swallowed it, and five tests below went
      // on passing through the error path instead of the real one.
      subscriptions: { list: async (params) => {
        subscriptionListCalls.push(params);
        return { data: customerSubscriptions };
      } },
      billingPortal: { sessions: { create: async (params) => {
        portalCalls.push(params);
        if (portalFailsWith) throw new Error(portalFailsWith);
        return { url: 'https://billing.stripe.com/p/session/test_123' };
      } } },
    }); };
  }
  if (request === 'firebase-admin') {
    return {
      apps: [{}],
      initializeApp() {},
      credential: { cert: () => ({}) },
      auth: () => ({ verifyIdToken: (t) => verifyToken(t) }),
      firestore: () => ({
        collection: (name) => ({
          doc: () => ({
            async get() {
              if (firestoreThrows) throw new Error('Firestore unavailable');
              const d = name === 'users' ? userDoc : null;
              return { exists: !!d, data: () => ({ ...d }) };
            },
          }),
        }),
        runTransaction: fn => fn({ get: r => r.get(), set() {} }),
      }),
    };
  }
  return realLoad.apply(this, arguments);
};

const { handler } = require(path.join(ROOT, 'netlify/functions/create-checkout-session.js'));

// ── Helpers ───────────────────────────────────────────────────────────────────
const post = (body, { auth = 'Bearer tok' } = {}) => handler({
  httpMethod: 'POST',
  headers: { authorization: auth },
  body: JSON.stringify(body),
});

async function postAndLog(body) {
  const was = console.error; let log = '';
  console.error = (...a) => { log += a.join(' ') + '\n'; };
  try { return { res: await post(body), get log() { return log; } }; } finally { console.error = was; }
}

// ── The regression ────────────────────────────────────────────────────────────

test('a signed-in coach can actually reach Stripe', async () => {
  // The whole bug in one assertion. Against the old code this is a 500 and
  // the customer sees "Could not start checkout - please try again".
  resetWorld();
  const res = await post({ priceId: 'price_pro_m' });
  assert(res.statusCode === 200, `expected 200, got ${res.statusCode}: ${res.body}`);
  assert(JSON.parse(res.body).url.startsWith('https://checkout.stripe.com/'),
    `expected a Stripe URL, got ${res.body}`);
});

test('a stored customer is actually checked against Stripe', async () => {
  // The guard added in #83 only protects anyone if it runs. It reads the
  // customer's subscriptions, so seeing that read happen is the test.
  resetWorld();
  userDoc = { plan: 'free', stripeCustomerId: 'cus_existing' };
  const res = await post({ priceId: 'price_pro_m' });
  assert(res.statusCode === 200, `expected 200, got ${res.statusCode}: ${res.body}`);
  assert(subscriptionListCalls.length === 1,
    `expected the guard to read subscriptions once, got ${subscriptionListCalls.length}`);
  assert(subscriptionListCalls[0].customer === 'cus_existing',
    `it must ask about this customer, got ${JSON.stringify(subscriptionListCalls[0])}`);
});

test('every plan on the pricing page can be bought', async () => {
  // A price id that is sold but not mapped would still create a session, so
  // check each one reaches Stripe rather than trusting the lookup tables.
  for (const priceId of ['price_pro_m', 'price_pro_y', 'price_club']) {
    resetWorld();
    const res = await post({ priceId });
    assert(res.statusCode === 200, `${priceId}: expected 200, got ${res.statusCode}: ${res.body}`);
  }
});

test('the parameter Stripe removed is never sent', async () => {
  resetWorld();
  await post({ priceId: 'price_pro_m' });
  for (const dead of REMOVED_ON_CHECKOUT_CREATE) {
    assert(!(dead in lastParams), `${dead} must not be sent any more`);
  }
});

test('card stays the only payment method offered', async () => {
  // Deleting the dead parameter without replacing it also fixes the 500, but
  // silently hands payment-method choice to the Dashboard defaults. That is a
  // product change, not a bug fix, and it would land mid-measurement.
  resetWorld();
  await post({ priceId: 'price_pro_m' });
  assert(Array.isArray(lastParams.allowed_payment_method_types),
    'allowed_payment_method_types must be sent');
  assert(JSON.stringify(lastParams.allowed_payment_method_types) === JSON.stringify(['card']),
    `expected card only, got ${JSON.stringify(lastParams.allowed_payment_method_types)}`);
});

// ── What the session is actually for ──────────────────────────────────────────

test('it still sells a subscription with the seven-day trial', async () => {
  resetWorld();
  await post({ priceId: 'price_club' });
  assert(lastParams.mode === 'subscription', `expected subscription mode, got ${lastParams.mode}`);
  assert(lastParams.subscription_data && lastParams.subscription_data.trial_period_days === 7,
    `expected a 7-day trial, got ${JSON.stringify(lastParams.subscription_data)}`);
  assert(lastParams.line_items[0].price === 'price_club', 'the chosen price must be billed');
});

test('the webhook still gets the ids it needs to grant access', async () => {
  // webhook.js finds the user by these. Losing them means a paid customer
  // whose account is never upgraded.
  resetWorld();
  await post({ priceId: 'price_pro_y' });
  assert(lastParams.metadata.userId === 'uid_1', 'the uid must travel with the session');
  assert(lastParams.metadata.priceId === 'price_pro_y', 'the price must travel with the session');
  assert(lastParams.customer_email === 'coach@example.com', 'the email must travel with the session');
});

// ── The failure paths still fail ──────────────────────────────────────────────

test('an unauthenticated request is refused, not sold to', async () => {
  resetWorld();
  const res = await post({ priceId: 'price_pro_m' }, { auth: '' });
  assert(res.statusCode === 401, `expected 401, got ${res.statusCode}`);
});

test('a rejected token is refused', async () => {
  resetWorld();
  verifyToken = async () => { throw new Error('bad token'); };
  const res = await post({ priceId: 'price_pro_m' });
  assert(res.statusCode === 401, `expected 401, got ${res.statusCode}`);
});

test('a Stripe failure is reported, not swallowed as success', async () => {
  // How this bug reached a customer: the function did report it correctly. The
  // browser turned the 500 into a toast and GA4 recorded nothing, so nobody
  // saw it. The status must keep coming back, and Stripe's own message must be
  // in the log, where we look; the browser gets a sentence for a person.
  resetWorld();
  stripeFailsWith = 'Some future parameter is no longer supported';
  const { res, log } = await postAndLog({ priceId: 'price_pro_m' });
  assert(res.statusCode === 500, `a Stripe rejection must surface as 500, got ${res.statusCode}`);
  assert(log.includes(stripeFailsWith), `Stripe's message must be in the log, got ${log}`);
  assert(/^[A-Z].*\.$/.test(JSON.parse(res.body).error) && !res.body.includes(stripeFailsWith), res.body);
});

test('a missing priceId is a bad request', async () => {
  resetWorld();
  const res = await post({});
  assert(res.statusCode === 400, `expected 400, got ${res.statusCode}`);
});

// ── One account, one Stripe customer ─────────────────────────────────────────
// Checkout mints a new Customer for every session opened with customer_email.
// On 27 July 2026 a coach went through checkout twice and got two Customers.
// The account was linked to whichever finished last — a trial cancelled on
// 3 August, which downgraded them to free — while the other Customer billed
// EUR 6 a month. They paid EUR 30 over five months with no Pro access.

test('an account that already has a Stripe customer reuses it', async () => {
  resetWorld();
  userDoc = { plan: 'free', stripeCustomerId: 'cus_existing' };
  const res = await post({ priceId: 'price_pro_m' });
  assert(res.statusCode === 200, `expected 200, got ${res.statusCode}: ${res.body}`);
  assert(lastParams.customer === 'cus_existing',
    `expected the stored customer, got ${lastParams.customer}`);
  assert(!('customer_email' in lastParams),
    'customer_email must not be sent as well — Stripe rejects both together');
});

test('a first-time buyer is still identified by email', async () => {
  resetWorld();
  userDoc = { plan: 'free' };                 // no stripeCustomerId yet
  const res = await post({ priceId: 'price_pro_m' });
  assert(res.statusCode === 200, `expected 200, got ${res.statusCode}`);
  assert(lastParams.customer_email === 'coach@example.com',
    `expected the email, got ${lastParams.customer_email}`);
  assert(!('customer' in lastParams), 'there is no customer to reuse yet');
});

test('a stored value that is not a customer id is ignored', async () => {
  // null is the default written at signup, and a half-written field should
  // never be handed to Stripe as an id.
  for (const stored of [null, '', 'free', 'sub_1234', 42, {}]) {
    resetWorld();
    userDoc = { plan: 'free', stripeCustomerId: stored };
    const res = await post({ priceId: 'price_pro_m' });
    assert(res.statusCode === 200, `${JSON.stringify(stored)}: expected 200, got ${res.statusCode}`);
    assert(!('customer' in lastParams),
      `${JSON.stringify(stored)} must not be sent as a customer id`);
    assert(lastParams.customer_email === 'coach@example.com',
      `${JSON.stringify(stored)} should fall back to the email`);
  }
});

test('a Firestore failure never blocks a sale', async () => {
  // Reading the customer id is an optimisation. The money path must not
  // acquire a new way to fail.
  resetWorld();
  firestoreThrows = true;
  const res = await post({ priceId: 'price_pro_m' });
  assert(res.statusCode === 200, `a Firestore outage must not stop checkout, got ${res.statusCode}`);
  assert(lastParams.customer_email === 'coach@example.com', 'it falls back to the email');
});

test('a stored customer Stripe no longer knows is retried by email', async () => {
  // Otherwise this change would turn a stale id into a permanently dead
  // checkout for that account — worse than the bug it fixes.
  resetWorld();
  userDoc = { plan: 'free', stripeCustomerId: 'cus_deleted' };
  rejectCustomerId = 'cus_deleted';
  const res = await post({ priceId: 'price_pro_m' });
  assert(res.statusCode === 200, `expected a successful retry, got ${res.statusCode}: ${res.body}`);
  assert(createCalls.length === 2, `expected exactly one retry, got ${createCalls.length} attempts`);
  assert(createCalls[0].customer === 'cus_deleted', 'the first attempt uses the stored id');
  assert(lastParams.customer_email === 'coach@example.com', 'the retry uses the email');
  assert(!('customer' in lastParams), 'and drops the dead id');
});

test('any other Stripe error is reported, not retried', async () => {
  // Retrying everything would mask a real failure behind a second identical
  // one, and bill the latency twice.
  resetWorld();
  userDoc = { plan: 'free', stripeCustomerId: 'cus_existing' };
  stripeFailsWith = 'Your card was declined';
  const { res, log } = await postAndLog({ priceId: 'price_pro_m' });
  assert(res.statusCode === 500, `expected 500, got ${res.statusCode}`);
  assert(createCalls.length === 1, `must not retry, got ${createCalls.length} attempts`);
  assert(log.includes('Your card was declined'), 'the real message must be in the log');
});

// ── Every Stripe client speaks a pinned API version ───────────────────────────
// The October outage was not caused by a code change. package.json had no
// lockfile and declared no stripe version, so a deploy that touched only the
// test script resolved `stripe` to a new major whose default API version had
// removed a parameter this code still sent. Pinning the version in code means
// the SDK the build installs can no longer decide what we speak.

// ── Pro → Club: switch the subscription, never sell a second one ─────────────
// Nothing cancels an old subscription anywhere in this codebase, so a second
// Checkout here would leave the customer paying for both plans.

const liveSub = (id, status, priceId) => ({
  id, status,
  items: { data: [{ id: 'si_' + id, price: { id: priceId } }] },
});

test('a Pro buying Club is switched, not sold a second subscription', async () => {
  resetWorld();
  userDoc = { plan: 'pro', stripeCustomerId: 'cus_pro' };
  customerSubscriptions = [liveSub('sub_pro', 'active', 'price_pro_y')];

  const res = await post({ priceId: 'price_club' });
  assert(res.statusCode === 200, `expected 200, got ${res.statusCode}: ${res.body}`);
  const body = JSON.parse(res.body);
  assert(body.flow === 'subscription_update',
    `the app needs to know this was a switch, got ${JSON.stringify(body)}`);
  assert(body.url.startsWith('https://billing.stripe.com/'),
    `expected a portal URL, got ${body.url}`);
  // The one that matters: no Checkout Session was created.
  assert(createCalls.length === 0,
    `a second subscription must never be created, got ${JSON.stringify(createCalls)}`);
});

test('the switch names the right subscription, item and price', async () => {
  resetWorld();
  userDoc = { plan: 'pro', stripeCustomerId: 'cus_pro' };
  customerSubscriptions = [liveSub('sub_pro', 'active', 'price_pro_m')];

  await post({ priceId: 'price_club' });
  assert(portalCalls.length === 1, `expected one portal session, got ${portalCalls.length}`);
  const fd = portalCalls[0].flow_data;
  assert(fd.type === 'subscription_update_confirm',
    `hosted confirmation shows the amount before anything is charged, got ${fd.type}`);
  const c = fd.subscription_update_confirm;
  assert(c.subscription === 'sub_pro', `wrong subscription: ${c.subscription}`);
  assert(c.items.length === 1 && c.items[0].id === 'si_sub_pro',
    `wrong item: ${JSON.stringify(c.items)}`);
  assert(c.items[0].price === 'price_club', `wrong price: ${c.items[0].price}`);
  assert(portalCalls[0].customer === 'cus_pro', 'and the right customer');
});

test('a past-due Pro fixes the card before anything else', async () => {
  // An upgrade on an unpaid subscription would stack a second unpaid one.
  resetWorld();
  userDoc = { plan: 'pro', stripeCustomerId: 'cus_pd' };
  customerSubscriptions = [liveSub('sub_pro', 'past_due', 'price_pro_m')];

  const res = await post({ priceId: 'price_club' });
  assert(res.statusCode === 409, `expected 409, got ${res.statusCode}: ${res.body}`);
  assert(JSON.parse(res.body).error === 'subscription_past_due',
    `expected subscription_past_due, got ${res.body}`);
  assert(createCalls.length === 0, 'and no Checkout Session');
  assert(portalCalls.length === 0, 'and no switch either');
});

test('a trialing Pro can still upgrade', async () => {
  resetWorld();
  userDoc = { plan: 'pro', stripeCustomerId: 'cus_pro' };
  customerSubscriptions = [liveSub('sub_pro', 'trialing', 'price_pro_y')];

  const res = await post({ priceId: 'price_club' });
  assert(res.statusCode === 200, `expected 200, got ${res.statusCode}: ${res.body}`);
  assert(JSON.parse(res.body).flow === 'subscription_update', 'as a switch');
  assert(createCalls.length === 0, 'and no second subscription');
});

test('an unavailable switch refuses rather than selling a second subscription', async () => {
  // The likeliest cause is the portal configuration not allowing the Club
  // price yet. Falling through to Checkout here is the exact double billing
  // this path exists to prevent, so it must refuse instead.
  resetWorld();
  userDoc = { plan: 'pro', stripeCustomerId: 'cus_pro' };
  customerSubscriptions = [liveSub('sub_pro', 'active', 'price_pro_y')];
  portalFailsWith = 'No such configuration';

  const res = await post({ priceId: 'price_club' });
  assert(res.statusCode === 409, `expected 409, got ${res.statusCode}: ${res.body}`);
  assert(JSON.parse(res.body).error === 'upgrade_unavailable', `got ${res.body}`);
  assert(createCalls.length === 0,
    `no Checkout Session may be created, got ${JSON.stringify(createCalls)}`);
});

test('a Pro with nothing switchable refuses rather than selling a second one', async () => {
  resetWorld();
  userDoc = { plan: 'pro', stripeCustomerId: 'cus_pro' };
  // Holds Pro, but on a multi-item subscription Stripe cannot update.
  const multi = liveSub('sub_pro', 'active', 'price_pro_y');
  multi.items.data.push({ id: 'si_extra', price: { id: 'price_other' } });
  customerSubscriptions = [multi];

  const res = await post({ priceId: 'price_club' });
  assert(res.statusCode === 409, `expected 409, got ${res.statusCode}: ${res.body}`);
  assert(JSON.parse(res.body).error === 'upgrade_unavailable', `got ${res.body}`);
  assert(createCalls.length === 0, 'and no Checkout Session');
});

test('a dedicated portal configuration is used when one is set', async () => {
  // So enabling plan switching for this flow does not also switch it on in the
  // ordinary billing portal every customer uses to fix a card or cancel.
  resetWorld();
  userDoc = { plan: 'pro', stripeCustomerId: 'cus_pro' };
  customerSubscriptions = [liveSub('sub_pro', 'active', 'price_pro_y')];
  process.env.STRIPE_PORTAL_UPGRADE_CONFIG_ID = 'bpc_upgrade';
  try {
    await post({ priceId: 'price_club' });
    assert(portalCalls[0].configuration === 'bpc_upgrade',
      `expected the dedicated configuration, got ${portalCalls[0].configuration}`);
  } finally {
    delete process.env.STRIPE_PORTAL_UPGRADE_CONFIG_ID;
  }
});

test('without one it falls back to the default configuration', async () => {
  resetWorld();
  userDoc = { plan: 'pro', stripeCustomerId: 'cus_pro' };
  customerSubscriptions = [liveSub('sub_pro', 'active', 'price_pro_y')];
  await post({ priceId: 'price_club' });
  assert(!('configuration' in portalCalls[0]),
    'omitted, so Stripe uses the default');
});

test('a Club customer is still refused outright', async () => {
  resetWorld();
  userDoc = { plan: 'club', stripeCustomerId: 'cus_club' };
  customerSubscriptions = [liveSub('sub_club', 'active', 'price_club')];
  for (const priceId of ['price_club', 'price_pro_m', 'price_pro_y']) {
    createCalls = []; portalCalls = [];
    const res = await post({ priceId });
    assert(res.statusCode === 409, `${priceId}: expected 409, got ${res.statusCode}`);
    assert(JSON.parse(res.body).error === 'already_subscribed', `${priceId}: ${res.body}`);
    assert(createCalls.length === 0 && portalCalls.length === 0,
      `${priceId}: nothing may be created`);
  }
});

test('the checkout client pins the API version', async () => {
  resetWorld();
  await post({ priceId: 'price_pro_m' });
  assert(stripeInit && stripeInit.opts && stripeInit.opts.apiVersion,
    'the Stripe client must be constructed with an explicit apiVersion');
  assert(stripeInit.opts.apiVersion === '2026-09-30.endive',
    `unexpected pin: ${stripeInit.opts.apiVersion}. Changing it is a deliberate act — re-test a live checkout first.`);
});

test('every function that talks to Stripe pins it, and they all agree', async () => {
  // The guard that matters for the future: a fifth function added later must
  // not quietly inherit whatever the installed SDK happens to default to. A
  // disagreement between two of them would be worse still — the webhook
  // interpreting events under a different API version than the one that
  // created them.
  const fs = await import('fs');
  const dir = path.join(ROOT, 'netlify/functions');
  const pins = {};

  for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const at = src.indexOf("require('stripe')(");
    if (at === -1) continue;
    const call = src.slice(at, src.indexOf(');', at) + 2);
    const m = call.match(/apiVersion:\s*(?:'([^']+)'|([A-Z_]+))/);
    assert(m, `${f} constructs a Stripe client without pinning apiVersion`);
    // A named constant is resolved from its declaration in the same file.
    pins[f] = m[1] || (src.match(new RegExp(m[2] + "\\s*=\\s*'([^']+)'")) || [])[1];
    assert(pins[f], `${f} pins apiVersion to something this test cannot resolve`);
  }

  const files = Object.keys(pins);
  assert(files.length >= 4, `expected at least 4 Stripe clients, found ${files.length}`);
  const distinct = new Set(Object.values(pins));
  assert(distinct.size === 1,
    `all Stripe clients must pin the same API version, got ${JSON.stringify(pins)}`);
});

// ── Runner ────────────────────────────────────────────────────────────────────
let passed = 0; const failures = [];
for (const t of tests) {
  try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; }
  catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); failures.push(t.name); }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(failures.length ? 1 : 0);
