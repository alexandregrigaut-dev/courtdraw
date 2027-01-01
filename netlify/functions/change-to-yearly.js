// From Pro monthly to Pro yearly, in the window "Your Pro Plan" of the app.
//
// POST { step }, signed in. Every answer is read from Stripe at that moment:
//   look     may he change?        { state: 'monthly', month, year, from } or 'none'
//   preview  what would he pay?    { state: 'preview', at, due, pay, year, rest, date }
//   pay      { at, due } as seen   { state: 'done', year, date } or { state: 'open', url }
//   stay     takes an open change back, then as look
//
// Monthly stays until the payment is in (payment_behavior: pending_if_incomplete).
// If the bank says no or wants a confirmation, the change waits at Stripe ('open'):
// `url` is Stripe's own page for that invoice. It runs out by itself within a day.
//
// Only for one running monthly subscription in euros. Who pays in another currency
// is billed in euros and converted on the day, so there is no exact amount to show.
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-09-30.endive' });   // pinned, see create-checkout-session.js
const admin = require('firebase-admin');
const { LIVE_STATUSES, isEnding } = require('./_subscription-state');
const { formatMoney, formatDate } = require('./_trial-facts');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId:   process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey:  process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
    })
  });
}
const db = admin.firestore();

const MONTHLY = process.env.STRIPE_PRICE_ID_PRO_MONTHLY, YEARLY = process.env.STRIPE_PRICE_ID_PRO_YEARLY;
const STEPS = ['look', 'preview', 'pay', 'stay'];
const SEEN_FOR = 15 * 60;   // seconds an amount may be paid after it was shown
const NONE = { state: 'none' };

const priceOf = item => item && item.price && item.price.id;
const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

// The one subscription he has, or null: with two of them nobody can say which.
async function subscriptionOf(customer) {
  const { data } = await stripe.subscriptions.list({ customer, status: 'all', limit: 100 });
  const live = data.filter(s => LIVE_STATUSES.has(s.status));
  return live.length === 1 && live[0].items.data.length === 1 ? live[0] : null;
}

const waitsForYearly = sub => !!sub.pending_update && (sub.pending_update.subscription_items || []).some(i => priceOf(i) === YEARLY);

function mayChange(sub) {
  const shown = sub.presentment_details && sub.presentment_details.presentment_currency;
  return priceOf(sub.items.data[0]) === MONTHLY && sub.status === 'active' && !isEnding(sub) && !sub.schedule && !sub.pause_collection
    && sub.collection_method === 'charge_automatically' && !(sub.discounts || []).length
    && (!shown || shown === sub.currency) && (!sub.pending_update || waitsForYearly(sub));
}

async function look(sub) {
  if (waitsForYearly(sub)) {
    const invoice = await stripe.invoices.retrieve(sub.latest_invoice);
    if (invoice.status === 'open' && invoice.hosted_invoice_url) return { state: 'open', url: invoice.hosted_invoice_url };
  }
  const month = sub.items.data[0].price, year = await stripe.prices.retrieve(YEARLY);
  const from = Math.floor(year.unit_amount / month.unit_amount) + 1;   // the first month in which twelve payments cost more
  if (year.currency !== month.currency || !(from <= 12)) return NONE;
  return { state: 'monthly', month: formatMoney(month.unit_amount, month.currency), year: formatMoney(year.unit_amount, year.currency), from };
}

const change = (sub, at) => ({
  items: [{ id: sub.items.data[0].id, price: YEARLY, quantity: 1 }],
  billing_cycle_anchor: 'now',              // the year starts today
  proration_behavior: 'always_invoice',     // what is left of the month counts
  proration_date: at,                       // the same second in the preview and in the payment
});

async function preview(sub, at) {
  const invoice = await stripe.invoices.createPreview({ customer: sub.customer, subscription: sub.id, subscription_details: change(sub, at) });
  const lines = invoice.lines.data, money = n => formatMoney(n, invoice.currency);
  const year = lines.find(l => l.pricing && l.pricing.price_details && l.pricing.price_details.price === YEARLY && l.amount > 0);
  if (!year) throw new Error('no yearly line in the preview');
  const rest = lines.filter(l => l.amount < 0).reduce((sum, l) => sum - l.amount, 0);
  return { state: 'preview', at, due: invoice.amount_due, pay: money(invoice.amount_due), year: money(year.amount),
    rest: rest && year.amount - rest === invoice.amount_due ? money(rest) : '',   // anything else on it: no sum that does not add up
    date: formatDate(year.period.end) };
}

async function pay(sub, { at, due }) {
  const now = Math.floor(Date.now() / 1000);
  const fresh = Number.isInteger(at) && at <= now && now - at <= SEEN_FOR && at >= sub.items.data[0].current_period_start;
  const seen = await preview(sub, fresh ? at : now);
  if (!fresh || seen.due !== due) return { ...seen, changed: true };

  let paid;
  try {
    // The key: a second tap, or the same request again, is the same payment.
    paid = await stripe.subscriptions.update(sub.id, { ...change(sub, at), payment_behavior: 'pending_if_incomplete', expand: ['latest_invoice'] }, { idempotencyKey: `yearly-${sub.id}-${at}` });
  } catch (e) {
    if (e.type !== 'StripeCardError') throw e;
    paid = await stripe.subscriptions.retrieve(sub.id, { expand: ['latest_invoice'] });
  }
  if (priceOf(paid.items.data[0]) === YEARLY) return done(paid);
  const invoice = paid.latest_invoice || {};
  if (invoice.status === 'paid') return { state: 'done', year: seen.year, date: seen.date };   // in, and Stripe is about to change the plan
  if (waitsForYearly(paid) && invoice.hosted_invoice_url) return { state: 'open', url: invoice.hosted_invoice_url };
  return { ...seen, refused: true };
}

const done = sub => { const { price, current_period_end } = sub.items.data[0]; return { state: 'done', year: formatMoney(price.unit_amount, price.currency), date: formatDate(current_period_end) }; };

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };

  const authHeader = event.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!idToken) return { statusCode: 401, body: 'Unauthorized' };
  let uid;
  try { ({ uid } = await admin.auth().verifyIdToken(idToken)); } catch { return { statusCode: 401, body: 'Invalid token' }; }

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return { statusCode: 400, body: 'Bad JSON' }; }
  if (!body || !STEPS.includes(body.step)) return { statusCode: 400, body: 'Unknown step' };

  try {
    // The customer comes from the account, never from the request.
    const snap = await db.collection('users').doc(uid).get();
    const customer = snap.exists && snap.data().stripeCustomerId;
    const sub = customer ? await subscriptionOf(customer) : null;
    if (!sub) return reply(200, NONE);
    if (body.step === 'pay' && priceOf(sub.items.data[0]) === YEARLY && sub.status === 'active') return reply(200, done(sub));
    if (!mayChange(sub)) return reply(200, NONE);

    if (body.step === 'look') return reply(200, await look(sub));
    if (body.step === 'preview') return reply(200, await preview(sub, Math.floor(Date.now() / 1000)));
    if (body.step === 'pay') return reply(200, await pay(sub, body));
    if (waitsForYearly(sub)) { await stripe.invoices.voidInvoice(sub.latest_invoice); sub.pending_update = null; }
    return reply(200, await look(sub));
  } catch (e) {
    console.error('[yearly]', body.step, e.message);
    return reply(502, { error: 'no_answer' });
  }
};
