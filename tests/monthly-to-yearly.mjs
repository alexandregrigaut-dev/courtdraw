// From monthly to yearly: who is offered it, what he sees before he pays, and that
// monthly stays until the payment is in. Stripe is a stand-in that answers in the
// shape of API version 2026-09-30.endive; nothing is asked and nothing is paid.
// The window in the app: tests/yearly-window.mjs.
//
// Run: node tests/monthly-to-yearly.mjs
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url), Module = require('module');
Object.assign(process.env, { PUBLIC_URL: 'https://courtdraw.app', INTERNAL_SECRET: 's', FIREBASE_PRIVATE_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'x', STRIPE_PRICE_ID_PRO_MONTHLY: 'price_month', STRIPE_PRICE_ID_PRO_YEARLY: 'price_year', STRIPE_PRICE_ID_CLUB: 'price_club' });
const tests = [], test = (name, fn) => tests.push({ name, fn });
const assert = (yes, message) => { if (!yes) throw new Error(message || 'assertion failed'); };
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}:\n      ${JSON.stringify(got)}\n      expected\n      ${JSON.stringify(want)}`);

const secs = iso => Date.parse(iso) / 1000, RealDate = Date, DAY = 86400;
const START = secs('2027-01-10T10:00:00Z'), END = secs('2027-02-10T10:00:00Z'), NOW = '2027-01-20T10:00:00Z', YEAR_ON = secs('2028-01-20T10:00:00Z');
let clock, users, subs, calls, card, mails, letters, extra, lost, bill;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } };

const PRICES = { price_month: [600, 'month'], price_year: [4900, 'year'], price_club: [9900, 'year'] };
const price = id => ({ id, object: 'price', active: true, billing_scheme: 'per_unit', currency: 'eur', unit_amount: PRICES[id][0], unit_amount_decimal: String(PRICES[id][0]), type: 'recurring', recurring: { interval: PRICES[id][1], interval_count: 1, usage_type: 'licensed' } });
const subscription = (over = {}, id = 'price_month') => ({ id: 'sub_1', object: 'subscription', customer: 'cus_1', status: 'active', currency: 'eur', collection_method: 'charge_automatically', billing_mode: { type: 'flexible' }, billing_cycle_anchor: START, cancel_at: null, cancel_at_period_end: false,
  discounts: [], latest_invoice: 'in_0', pause_collection: null, pending_update: null, schedule: null, trial_end: null, items: { object: 'list', has_more: false, data: [{ id: 'si_1', object: 'subscription_item', quantity: 1, price: price(id), current_period_start: START, current_period_end: END }] }, ...over });
// What Stripe would put on the invoice: the rest of the month back, a year from now on.
function invoice({ subscription_details: d }, more = {}) {
  const sub = subs.find(s => s.id === 'sub_1'), at = d.proration_date, back = -Math.round(600 * (END - at) / (END - START)), now = Math.floor(clock / 1000);
  const line = (amount, proration, id, period) => ({ id: 'il_' + id, object: 'line_item', amount, currency: 'eur', period, pricing: { type: 'price_details', price_details: { price: id, product: 'prod_1' } },
    parent: { type: 'subscription_item_details', invoice_item_details: null, subscription_item_details: { proration, subscription: sub.id, subscription_item: 'si_1' } } });
  const total = back + 4900 + (extra || 0);
  return { id: 'upcoming_in_1', object: 'invoice', billing_reason: 'subscription_update', currency: 'eur', status: 'draft', starting_balance: extra || 0, total: back + 4900, amount_due: total, hosted_invoice_url: null,
    lines: { object: 'list', has_more: false, data: [line(back, true, 'price_month', { start: at, end: END }), line(4900, false, 'price_year', { start: now, end: now + 365 * DAY })] }, ...more };
}
const load = Module._load;
Module._load = function (request) {
  if (request === 'stripe') return () => ({
    webhooks: { constructEvent: body => JSON.parse(body) },
    prices: { retrieve: async id => price(id) },
    subscriptions: {
      list: async p => { calls.push(['list', p]); return { data: structuredClone(subs.filter(s => s.customer === p.customer)) }; },
      retrieve: async id => structuredClone(subs.find(s => s.id === id)),
      update: async (id, p, options) => {
        calls.push(['update', id, p, options]); if (lost) throw Object.assign(new Error('no connection'), { type: 'StripeConnectionError' });
        if (card === 'refused') throw Object.assign(new Error('Your card was declined.'), { type: 'StripeCardError' });
        const sub = subs.find(s => s.id === id), bill = invoice({ subscription_details: p });
        if (card === 'good') Object.assign(sub, { billing_cycle_anchor: Math.floor(clock / 1000), latest_invoice: 'in_1', items: { ...sub.items, data: [{ ...sub.items.data[0], price: price('price_year'), current_period_start: Math.floor(clock / 1000), current_period_end: YEAR_ON }] } });
        else Object.assign(sub, { latest_invoice: 'in_1', pending_update: { expires_at: Math.floor(clock / 1000) + 82800, billing_cycle_anchor: null, trial_end: null, subscription_items: [{ id: 'si_1', object: 'subscription_item', quantity: 1, price: price('price_year') }] } });
        return { ...structuredClone(sub), latest_invoice: { ...bill, id: 'in_1', status: card === 'good' ? 'paid' : 'open', hosted_invoice_url: 'https://invoice.stripe.com/i/acct_1/test_1' } };
      },
    },
    invoices: {
      createPreview: async p => { calls.push(['preview', p]); return invoice(p); },
      retrieve: async id => bill ? { ...structuredClone(bill), id } : ({ id, object: 'invoice', status: 'open', billing_reason: 'subscription_update', hosted_invoice_url: 'https://invoice.stripe.com/i/acct_1/test_1' }),
      voidInvoice: async id => { calls.push(['void', id]); subs[0].pending_update = null; return { id, status: 'void' }; },
    },
  });
  if (request === 'resend') return { Resend: class { emails = { send: async m => { letters.push(m); return { data: { id: 'e' }, error: null }; } }; } };
  if (request !== 'firebase-admin') return load.apply(this, arguments);
  const ref = id => ({ id, get: async () => ({ exists: !!users[id], data: () => structuredClone(users[id]) }), update: async p => Object.assign(users[id], p), set: async p => Object.assign(users[id] ??= {}, p) });
  return { apps: [{}], credential: { cert: () => ({}) }, auth: () => ({ verifyIdToken: async t => { if (t !== 'good') throw new Error('bad'); return { uid: 'u1', email: 'coach@x.com' }; } }),
    firestore: Object.assign(() => ({ collection: () => ({ doc: ref, where: (f, _, v) => ({ limit: () => ({ get: async () => { const docs = Object.keys(users).filter(id => users[id][f] === v).map(id => ({ id, data: () => structuredClone(users[id]), ref: ref(id) })); return { empty: !docs.length, docs }; } }) }) }) }), { FieldValue: { delete: () => null } }) };
};
globalThis.fetch = async (_, { body }) => { mails.push(JSON.parse(body).template); await send({ httpMethod: 'POST', headers: { 'x-internal-secret': 's' }, body }); return { ok: true, status: 200, text: async () => '' }; };
const { handler } = require(path.join(ROOT, 'netlify/functions/change-to-yearly.js')), webhook = require(path.join(ROOT, 'netlify/functions/webhook.js')).handler, send = require(path.join(ROOT, 'netlify/functions/send-email.js')).handler;
function world(...list) { clock = RealDate.parse(NOW); users = { u1: { email: 'coach@x.com', plan: 'pro', stripeCustomerId: 'cus_1' } }; subs = list.length ? list : [subscription()]; calls = []; mails = []; letters = []; bill = null; card = 'good'; extra = 0; lost = false; }
const ask = async (body, token = 'good') => { const r = await handler({ httpMethod: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) }); return r.statusCode === 200 ? JSON.parse(r.body) : r.statusCode; };
const did = what => calls.filter(([w]) => w === what);

test('a coach who pays monthly: both prices, and from which month a year is cheaper', async () => {
  world(); same(await ask({ step: 'look' }), { state: 'monthly', month: '€6', year: '€49', from: 9 }, 'look'); same(did('update').length, 0, 'changed');
});

test('nobody else is offered it', async () => {
  for (const [what, ...list] of [['yearly', subscription({}, 'price_year')], ['Club', subscription({}, 'price_club')], ['trial', subscription({ status: 'trialing', trial_end: END })], ['a failed card', subscription({ status: 'past_due' })], ['over', subscription({ status: 'canceled' })],
    ['cancelled', subscription({ cancel_at_period_end: true })], ['cancelled, as newer subscriptions say it', subscription({ cancel_at: END })], ['paused', subscription({ pause_collection: { behavior: 'void' } })], ['a discount', subscription({ discounts: ['di_1'] })], ['a plan for later', subscription({ schedule: 'sub_sched_1' })],
    ['pays in another currency', subscription({ presentment_details: { presentment_currency: 'usd' } })], ['two subscriptions', subscription(), subscription({ id: 'sub_2' })], ['a change to Club is waiting', subscription({ pending_update: { expires_at: END, subscription_items: [{ id: 'si_1', price: price('price_club') }] } })]]) {
    for (const step of ['look', 'preview', 'pay']) { world(...list); const r = await ask({ step, at: RealDate.parse(NOW) / 1000, due: 4494 }); same([r.state, did('update').length], [step === 'pay' && what === 'yearly' ? 'done' : 'none', 0], `${what}, ${step}`); }
  }
  world(); users.u1 = { plan: 'free' }; same(await ask({ step: 'look' }), { state: 'none' }, 'never paid');
  world(); same([await ask({ step: 'look' }, 'bad'), await ask({ step: 'other' })], [401, 400], 'refused'); same(calls.length, 0, 'asked Stripe');
});

test('paid in euros and shown in euros is offered it', async () => { world(subscription({ presentment_details: { presentment_currency: 'eur' } })); same((await ask({ step: 'look' })).state, 'monthly', 'state'); });

test('before the change: the amount and the date from Stripe, and nothing changes', async () => {
  world(); const r = await ask({ step: 'preview' });
  same(r, { state: 'preview', at: secs(NOW), due: 4494, pay: '€44.94', year: '€49', rest: '€4.06', date: '20 January 2028' }, 'preview'); same(did('update').length, 0, 'changed');
  same(did('preview')[0][1], { customer: 'cus_1', subscription: 'sub_1', subscription_details: { items: [{ id: 'si_1', price: 'price_year', quantity: 1 }], billing_cycle_anchor: 'now', proration_behavior: 'always_invoice', proration_date: secs(NOW) } }, 'asked');
});

test('something else on the invoice: the amount is still the one of Stripe, without a sum that does not add up', async () => {
  world(); extra = -200; const r = await ask({ step: 'preview' }); same([r.due, r.pay, r.rest], [4294, '€42.94', ''], 'preview');
});

test('he pays exactly what he saw, and monthly stays until the payment is in', async () => {
  world(); const seen = await ask({ step: 'preview' }); clock += 90000; const r = await ask({ step: 'pay', at: seen.at, due: seen.due });
  same(r, { state: 'done', year: '€49', date: '20 January 2028' }, 'answer');
  same(did('update'), [['update', 'sub_1', { items: [{ id: 'si_1', price: 'price_year', quantity: 1 }], billing_cycle_anchor: 'now', proration_behavior: 'always_invoice', proration_date: seen.at, payment_behavior: 'pending_if_incomplete', expand: ['latest_invoice'] }, { idempotencyKey: `yearly-sub_1-${seen.at}` }]], 'asked');
});

test('paid twice or in a second window: one change', async () => {
  world(); const { at, due } = await ask({ step: 'preview' }); await ask({ step: 'pay', at, due }); same([(await ask({ step: 'pay', at, due })).state, did('update').length], ['done', 1], 'again');
});

test('another amount than the one he saw, or an old one: he sees the new one first', async () => {
  for (const [what, change] of [['the amount', b => { b.due = 100; }], ['no amount', b => { delete b.due; }], ['older than 15 minutes', () => { clock += 901000; }], ['from the future', b => { b.at += 3600; }], ['not a time', b => { b.at = 'x'; }]]) {
    world(); const b = { ...(await ask({ step: 'preview' })), step: 'pay' }; change(b); const r = await ask(b); same([r.state, r.changed, did('update').length], ['preview', true, 0], what); assert(r.due > 4000 && r.at <= clock / 1000, JSON.stringify(r));
  }
});

test('the bank says no or wants a word: still monthly, and a way to finish', async () => {
  world(); card = 'bad'; const { at, due } = await ask({ step: 'preview' }); const url = 'https://invoice.stripe.com/i/acct_1/test_1';
  same(await ask({ step: 'pay', at, due }), { state: 'open', url }, 'pay'); same(subs[0].items.data[0].price.id, 'price_month', 'plan'); same(await ask({ step: 'look' }), { state: 'open', url }, 'later');
  same(await ask({ step: 'stay' }), { state: 'monthly', month: '€6', year: '€49', from: 9 }, 'stays'); same(did('void'), [['void', 'in_1']], 'the open payment is taken back');
});

test('Stripe refuses the card and keeps nothing open: still monthly, and he is told', async () => {
  world(); card = 'refused'; const { at, due } = await ask({ step: 'preview' }); const r = await ask({ step: 'pay', at, due }); same([r.state, r.refused, r.pay], ['preview', true, '€44.94'], 'answer'); same((await ask({ step: 'look' })).state, 'monthly', 'later');
});

test('"Stay monthly" takes back nothing but an open change to yearly', async () => {
  for (const s of [subscription(), subscription({ pending_update: { expires_at: END, subscription_items: [{ id: 'si_1', price: price('price_club') }] } }), subscription({ status: 'past_due' })]) { world(s); await ask({ step: 'stay' }); same(did('void').length, 0, s.status); }
});

test('no answer from Stripe: that is not called done', async () => { world(); const { at, due } = await ask({ step: 'preview' }); lost = true; const old = console.error; console.error = () => {}; try { same(await ask({ step: 'pay', at, due }), 502, 'answer'); } finally { console.error = old; } });

// ── What the webhook makes of it ──────────────────────────────────────────────
const failed = (over = {}) => webhook({ headers: { 'stripe-signature': 's' }, body: JSON.stringify({ id: 'evt_1', type: 'invoice.payment_failed', created: clock / 1000, data: { object: { id: 'in_1', object: 'invoice', customer: 'cus_1', customer_email: 'coach@x.com', billing_reason: 'subscription_update', attempt_count: 1, next_payment_attempt: null, amount_due: 4494, currency: 'eur',
  period_start: START, period_end: END, parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_1' } }, ...over } } }) });
test('a change that was not paid: no email that Pro is about to end, and no line in the app', async () => {
  world(); card = 'bad'; const { at, due } = await ask({ step: 'preview' }); await ask({ step: 'pay', at, due }); await failed(); await failed({ attempt_count: 2 }); same(mails, [], 'emails'); assert(!users.u1.paymentProblem, 'line');
});
test('the emails about a renewal stay as they are', async () => {
  world(subscription({ status: 'past_due' })); await failed({ billing_reason: 'subscription_cycle' }); same(mails, ['paymentFailedFinal'], 'renewal');
  world(subscription({ status: 'past_due' })); await failed(); same(mails, ['paymentFailedFinal'], 'a change that left the plan unpaid');
});
// Stripe says it when the payment is in: the new price, a year from now on, and what was there before.
const changed = ({ from = 'price_month', to = 'price_year', over = {} } = {}) => { const s = subscription({ latest_invoice: 'in_1', ...over }, to); Object.assign(s.items.data[0], { current_period_start: secs(NOW), current_period_end: YEAR_ON });
  return webhook({ headers: { 'stripe-signature': 's' }, body: JSON.stringify({ id: 'evt_2', type: 'customer.subscription.updated', created: clock / 1000, data: { object: s, previous_attributes: { items: { data: [{ id: 'si_1', price: price(from) }] }, billing_cycle_anchor: START } } }) }); };
const paidBill = (more = {}) => { const b = invoice({ subscription_details: { proration_date: secs(NOW) } }); return { ...b, status: 'paid', amount_paid: b.amount_due, ...more }; };
test('paid: still Pro, no welcome again, and one email with the payment, the price and the 14 days, word for word', async () => {
  world(); bill = paidBill(); await changed(); same([mails, users.u1.plan, users.u1.yearlySince, users.u1.yearlyPaid], [['yearlyStarted'], 'pro', '2027-01-20T10:00:00.000Z', '€44.94'], 'after');
  const [m] = letters, flat = s => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
  same([m.to, m.subject], ['coach@x.com', 'Your CourtDraw Pro plan is now yearly'], 'to');
  const SAYS = ['You are on the yearly plan', 'Thank you. Your payment of €44.94 is in, and your year starts today. That is €49 for the year, less €4.06 for what was left of your month.', 'Everything you saved is still there, and nothing changes in the app.',
    'YOUR SUBSCRIPTION', 'Plan: CourtDraw Pro', 'Price: €49 every year', 'Next payment: 20 January 2028', 'To cancel: in the app, account menu, Manage billing. You keep Pro until the end of the time you paid for.',
    'Until 3 February 2027 you can also withdraw from the contract, without giving a reason, and get a full refund of the yearly payment:', "You're receiving this because you changed your CourtDraw Pro plan to yearly."];
  for (const [what, text] of [['html', flat(m.html)], ['text', m.text.replace(/\s+/g, ' ')]]) { let at = 0; for (const s of SAYS) { const i = text.indexOf(s, at); assert(i >= 0, `${what}: ${s}\n${text}`); at = i; } assert(!/undefined|null|NaN/.test(text), what); }
  assert(m.html.includes('href="https://courtdraw.app/withdraw"') && m.text.includes('https://courtdraw.app/withdraw'), 'the way to withdraw');
});
test('told twice by Stripe it is one email, and a later change gets its own', async () => {
  world(); bill = paidBill(); await changed(); await changed(); same(mails, ['yearlyStarted'], 'twice');
  users.u1.yearlySince = '2026-01-20T10:00:00.000Z'; await changed(); same([mails.length, users.u1.yearlySince], [2, '2027-01-20T10:00:00.000Z'], 'later');
});
test('something else on the invoice: what was paid, without a sum that does not add up', async () => {
  world(); extra = -200; bill = paidBill(); await changed(); assert(letters[0].text.includes('Your payment of €42.94 is in, and your year starts today.') && !letters[0].text.includes('less €'), letters[0].text);
});
test('no answer from Stripe about the invoice: nothing is said, and Stripe tells us again until it is known', async () => {
  world(); bill = { get status() { throw new Error('no connection'); } }; let threw = false; try { await changed(); } catch { threw = true; }
  same([threw, mails, users.u1.yearlySince], [true, [], undefined], 'no answer'); bill = paidBill(); await changed(); same([mails, users.u1.yearlySince, users.u1.yearlyPaid], [['yearlyStarted'], '2027-01-20T10:00:00.000Z', '€44.94'], 'told again');
});
test('an invoice that is still open: no email that says it is paid', async () => { world(); await changed(); same([mails, users.u1.yearlySince], [[], '2027-01-20T10:00:00.000Z'], 'after'); });
test('no such email for any other change', async () => {
  for (const [what, o] of [['in the trial', { over: { status: 'trialing', trial_end: END } }], ['unpaid', { over: { status: 'past_due' } }], ['yearly before', { from: 'price_year' }], ['back to monthly', { from: 'price_year', to: 'price_month' }], ['to Club', { to: 'price_club' }]]) {
    world(); bill = paidBill(); await changed(o); assert(!mails.includes('yearlyStarted') && !users.u1.yearlySince, `${what}: ${mails}`); }
});

let passed = 0;
for (const t of tests) { try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; } catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); } }
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
