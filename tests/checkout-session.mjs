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

function resetWorld() {
  lastParams = null;
  stripeFailsWith = null;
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
        if (stripeFailsWith) throw new Error(stripeFailsWith);
        lastParams = params;
        return { url: 'https://checkout.stripe.com/c/pay/cs_test_123' };
      } } },
    }); };
  }
  if (request === 'firebase-admin') {
    return {
      apps: [{}],
      initializeApp() {},
      credential: { cert: () => ({}) },
      auth: () => ({ verifyIdToken: (t) => verifyToken(t) }),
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
  // saw it — but the status and Stripe's own message must keep coming back, or
  // the next breakage is invisible too. The customer who reported this one read
  // the message out of his browser console; that is the only reason we know.
  resetWorld();
  stripeFailsWith = 'Some future parameter is no longer supported';
  const res = await post({ priceId: 'price_pro_m' });
  assert(res.statusCode === 500, `a Stripe rejection must surface as 500, got ${res.statusCode}`);
  assert(JSON.parse(res.body).error === 'Some future parameter is no longer supported',
    `Stripe's message must reach the browser, got ${res.body}`);
});

test('a missing priceId is a bad request', async () => {
  resetWorld();
  const res = await post({});
  assert(res.statusCode === 400, `expected 400, got ${res.statusCode}`);
});

// ── Every Stripe client speaks a pinned API version ───────────────────────────
// The October outage was not caused by a code change. package.json had no
// lockfile and declared no stripe version, so a deploy that touched only the
// test script resolved `stripe` to a new major whose default API version had
// removed a parameter this code still sent. Pinning the version in code means
// the SDK the build installs can no longer decide what we speak.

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
