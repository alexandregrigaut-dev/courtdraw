// The emails of a trial, from the event Stripe sends to the letter a coach reads:
// the webhook, the daily job and send-email run here one after the other, with
// made-up coaches and the clock in our hands. Stripe and the mail service are
// stand-ins: nothing is asked, nothing is sent.
//
// Run: node tests/trial-emails.mjs
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url), Module = require('module');
Object.assign(process.env, { PUBLIC_URL: 'https://courtdraw.app', INTERNAL_SECRET: 'test-secret', FIREBASE_PRIVATE_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'x',
  STRIPE_PRICE_ID_PRO_MONTHLY: 'price_month', STRIPE_PRICE_ID_PRO_YEARLY: 'price_year', STRIPE_PRICE_ID_CLUB: 'price_club' });
const tests = [], test = (name, fn) => tests.push({ name, fn });
const assert = (yes, message) => { if (!yes) throw new Error(message || 'assertion failed'); };
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}:\n      ${JSON.stringify(got)}\n      expected\n      ${JSON.stringify(want)}`);

const DAY = 864e5, secs = iso => Date.parse(iso) / 1000, APP = 'https://courtdraw.app', PLAYS = require(path.join(ROOT, 'tactics-library.js')).length;
let clock, store, mails, subs, customers, refuse, broken;
const RealDate = Date;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [clock ?? RealDate.now()])); } static now() { return clock ?? RealDate.now(); } };
const at = iso => { clock = RealDate.parse(iso); };

const load = Module._load;
Module._load = function (request) {
  if (request === 'stripe') return () => ({
    webhooks: { constructEvent: body => JSON.parse(body) },
    subscriptions: {
      retrieve: async id => structuredClone(subs[id]),
      list: async ({ customer, status }) => { if (broken) throw new Error('no answer'); return { data: structuredClone(Object.values(subs).filter(s => s.customer === customer && (status === 'all' || s.status === status))) }; },
    },
    customers: { retrieve: async id => structuredClone(customers[id]) },
  });
  if (request === 'resend') return { Resend: class { constructor() { this.emails = { send: async m => { if (refuse) return { error: { statusCode: 429, name: 'limit' } }; mails.push(m); return {}; } }; } } };
  if (request !== 'firebase-admin') return load.apply(this, arguments);
  const docs = (col, keep = () => true) => Object.entries(store[col] || {}).filter(([, d]) => keep(d)).map(([id, d]) => ({ id, data: () => structuredClone(d), ref: ref(col, id) }));
  const list = (col, keep) => ({ limit: () => list(col, keep), get: async () => { const d = docs(col, keep); return { empty: !d.length, size: d.length, docs: d }; } });
  const ref = (col, id) => ({
    id, async get() { const d = store[col]?.[id]; return { exists: !!d, data: () => structuredClone(d) }; },
    async set(patch, how) { const all = store[col] ||= {}; all[id] = { ...(how?.merge ? all[id] : {}), ...patch }; }, async update(patch) { Object.assign(store[col][id], patch); },
    collection: sub => collection(`${col}/${id}/${sub}`),
  });
  const collection = col => ({ doc: id => ref(col, id), ...list(col), where: (field, _, value) => list(col, d => d[field] === value) });
  return { apps: [{}], credential: { cert: () => ({}) }, initializeApp() {}, auth: () => ({ getUser: async uid => ({ email: store.users[uid]?.signsInWith }), listUsers: async () => ({ users: Object.entries(store.users).map(([uid, u]) => ({ uid, email: `${uid}@x.com`, metadata: { creationTime: u.born } })) }) }),
    firestore: Object.assign(() => ({ collection, runTransaction: async fn => { const w = [], a = await fn({ get: r => r.get(), set: (r, v) => w.push(() => r.set(v)), update: (r, v) => w.push(() => r.update(v)) }); for (const f of w) await f(); return a; } }), { FieldValue: { increment: n => n } }) };
};
const fn = f => require(path.join(ROOT, 'netlify/functions', f)).handler, webhook = fn('webhook.js'), letters = fn('send-email.js');
globalThis.fetch = async (url, { headers, body }) => { assert(String(url).endsWith('/send-email'), url); const r = await letters({ httpMethod: 'POST', headers, body }); return { ok: r.statusCode === 200, status: r.statusCode, text: async () => r.body }; };

// ── What Stripe sends ─────────────────────────────────────────────────────────
// A trial of seven days that started on 11 January 2027, as the API version of
// webhook.js has it: the period is on the item, no longer on the subscription.
const START = '2027-01-11T10:00:00Z', END = '2027-01-18T10:00:00Z';
const price = (plan, currency = 'eur', amount) => ({ id: { month: 'price_month', year: 'price_year', club: 'price_club' }[plan], object: 'price', currency, unit_amount: amount ?? { month: 600, year: 4900, club: 9900 }[plan], unit_amount_decimal: '0', type: 'recurring', recurring: { interval: plan === 'month' ? 'month' : 'year', interval_count: 1, trial_period_days: null, usage_type: 'licensed' } });
const subscription = (plan, over = {}, p = price(plan)) => ({
  id: 'sub_1', object: 'subscription', customer: 'cus_1', status: 'trialing', currency: p.currency, created: secs(START), start_date: secs(START), trial_start: secs(START), trial_end: secs(END),
  cancel_at: null, cancel_at_period_end: false, canceled_at: null, ended_at: null, billing_cycle_anchor: secs(END),
  items: { object: 'list', data: [{ id: 'si_1', object: 'subscription_item', quantity: 1, price: p, current_period_start: secs(START), current_period_end: secs(END) }] }, ...over });
// Checkout names an address in customer_email only for somebody Stripe does not know yet.
const session = (plan, { returning, address = 'pays@x.com' } = {}) => ({
  id: 'cs_1', object: 'checkout.session', mode: 'subscription', status: 'complete', payment_status: 'no_payment_required', customer: 'cus_1', subscription: 'sub_1', amount_total: 0, currency: 'eur',
  customer_email: returning ? null : address, customer_details: { address: { country: 'HU' }, email: address, name: 'A Coach', phone: null, tax_exempt: 'none', tax_ids: [] },
  metadata: { priceId: price(plan).id, userId: 'u1' } });
const fire = (type, object, previous_attributes) => webhook({ headers: { 'stripe-signature': 's' }, body: JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object, ...(previous_attributes ? { previous_attributes } : {}) } }) });
function world(user = {}) { store = { users: { u1: { email: 'coach@x.com', plan: 'free', ...user } } }; mails = []; subs = {}; customers = { cus_1: { id: 'cus_1', email: 'stripe@x.com' } }; refuse = broken = false; clock = null; }
async function begins(plan, how = {}, sub = subscription(plan)) { at(START); subs.sub_1 = sub; await fire('checkout.session.completed', session(plan, how)); return mails.at(-1); }
// The trial is over: Stripe moves the period of the item on and says what changed.
async function goesOn(plan, sub = subscription(plan), next = plan === 'month' ? '2027-02-18T10:00:00Z' : '2028-01-18T10:00:00Z') {
  at(new Date(sub.trial_end * 1000).toISOString()); const item = { ...sub.items.data[0], current_period_start: sub.trial_end, current_period_end: secs(next) };
  subs[sub.id] = { ...sub, status: 'active', items: { ...sub.items, data: [item] } }; await fire('customer.subscription.updated', subs[sub.id], { status: 'trialing' }); return mails.at(-1);
}
const quiet = async f => { const old = [console.log, console.error, console.warn]; console.log = console.error = console.warn = () => {}; try { return await f(); } finally { [console.log, console.error, console.warn] = old; } };
const daily = when => quiet(async () => { at(when); const before = mails.length; await fn('trial-emails.js')(); return mails.slice(before); });

// ── What a coach reads ────────────────────────────────────────────────────────
const seen = m => m.html.replace(/<head[\s\S]*?<\/head>/, '').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&copy;/g, '©').replace(/&middot;/g, '·').replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim();
const flat = s => s.replace(/\s+/g, ' ').trim();
// Subject, title, paragraphs, button, the box: the same words in both versions, the plain one with the addresses.
function reads(m, { subject, title, parts, button, to, box = [], stop }, what) {
  assert(m, `${what}: no email`); const html = seen(m), text = flat(m.text), address = { 'Manage billing': `${APP}/courtdraw-app.html?billing=1`, 'Withdraw from contract': `${APP}/withdraw` };
  assert(m.subject === subject, `${what}: subject "${m.subject}"`);
  const plain = box.map(line => line.replace(/\[(.+?)\]/, '$1')).join(' '), full = box.map(line => line.replace(/\[(.+?)\]/, (_, n) => `${n} (${address[n]})`)).join(' ');
  assert(html.includes(flat(`${title} ${parts.join(' ')} ${button} ${plain} Questions?`)), `${what}, HTML:\n      ${html}`);
  assert(text.includes(flat(`${title} ${'─'.repeat(48)} ${parts.join(' ')} ${button}: ${APP}${to} ${full} ${'─'.repeat(48)}`)), `${what}, plain text:\n      ${text}`);
  for (const line of box) for (const [, n] of line.matchAll(/\[(.+?)\]/g)) assert(new RegExp(`href="${address[n].replace(/[?.]/g, '\\$&')}"[^>]*>${n}<`).test(m.html), `${what}: ${n} leads nowhere`);
  assert(m.html.includes(`href="${APP}${to}"`), `${what}: the button`);
  same([/unsubscribe/i.test(m.html), /unsubscribe/i.test(m.text), 'List-Unsubscribe' in (m.headers || {})], [stop, stop, stop], `${what}: the line to unsubscribe`);
  assert(!/undefined|null|NaN|\[object/.test(html + text), `${what}: an empty part: ${text}`);
}
const CANCEL = d => `To cancel: in the app, account menu, Manage billing. Before ${d} you pay nothing. [Manage billing]`;
const LAW = 'You can also withdraw from the contract within 14 days of today, without giving a reason: [Withdraw from contract]', AGAIN = 'We write to you again 3 days before the first payment.';
const proStarts = (amount, every, zero = '€0', d = '18 January 2027') => ({
  subject: 'Your CourtDraw Pro trial has started', title: 'Start with one play', button: 'Choose a play', to: '/courtdraw-app.html?community=1', stop: false,
  parts: [`You pay nothing today. Your first payment is ${amount} on ${d}, unless you cancel before.`, `Your first step: choose a play in your sport and watch it move. All ${PLAYS} ready-made plays move for you now. Like it? Change it and save it as yours.`],
  box: ['YOUR TRIAL', 'Plan: CourtDraw Pro', `Today: ${zero}`, `First payment: ${amount} on ${d}, then ${amount} every ${every} until you cancel`, CANCEL(d), AGAIN, LAW] });
const clubStarts = (amount, zero = '€0', { d = '18 January 2027', again = [AGAIN], law = LAW } = {}) => ({
  subject: 'Your CourtDraw Club trial has started', title: 'Start with one coach', button: 'Open Club Admin', to: '/club-admin.html', stop: false,
  parts: [`You pay nothing today. Your first payment is ${amount} on ${d}, unless you cancel before.`, "Your first step: invite one coach. Open Club Admin, copy the invite link and send it to a colleague. They don't need a plan of their own.", 'From then on, every new play one of you saves is there for the other. Your logo and your colours can wait until tomorrow.'],
  box: ['YOUR TRIAL', 'Plan: CourtDraw Club, up to 10 coaches', `Today: ${zero}`, `First payment: ${amount} on ${d}, then ${amount} every year until you cancel`, CANCEL(d), ...again, law] });
const went = (plan, amount, every, next, until = '25 January 2027') => ({
  subject: `Your CourtDraw ${plan} subscription has started`, title: `Your ${plan} subscription has started`, button: plan === 'Club' ? 'Open Club Admin' : 'Open the training', to: plan === 'Club' ? '/club-admin.html' : '/courtdraw-app.html?sessions=1', stop: false,
  parts: ['Thank you for staying with CourtDraw.', `Your trial is over, and your first payment of ${amount} is due today. ${plan === 'Club' ? 'Your coaches, your shared plays and your colours stay as they are.' : 'Everything you saved is still there, and nothing changes in the app.'}`, ...(plan === 'Club' ? [] : ['Do one thing this week: open a training, change the minutes and take it to your players.'])],
  box: ['YOUR SUBSCRIPTION', `Plan: CourtDraw ${plan === 'Club' ? 'Club, up to 10 coaches' : 'Pro'}`, `Price: ${amount} every ${every}`, `Next payment: ${next}`, `To cancel: in the app, account menu, Manage billing. You keep ${plan} until the end of the time you paid for. [Manage billing]`, `Until ${until} you can also withdraw from the contract, without giving a reason, and get a full refund: [Withdraw from contract]`] });
const proDay2 = { subject: 'Take a play to your next training', title: 'Plan your next training', button: 'Plan my training', to: '/courtdraw-app.html?sessions=1', stop: true,
  parts: ['You have watched the plays move? Now take one to the court.', 'Open Training Sessions and choose a play, yours or a ready-made one. Add a warm-up and a game, and give each block its minutes.', 'On court you press Start. The phone shows what you do now, how much time is left and what comes next.'], box: ['Your trial runs until 18 January 2027. Until then you pay nothing.'] };
const clubDay2 = { subject: 'One play for your whole staff', title: 'Share one play', button: 'Open Club Admin', to: '/club-admin.html', stop: true,
  parts: ['Which play do all your coaches need this week?', 'Save it once in CourtDraw, and every coach in your club can open it. Nobody has to draw it again.', 'No coach has joined your club yet. The invite link is in Club Admin. Send it to one colleague, and look at the play together.'], box: ['Your trial runs until 18 January 2027. Until then you pay nothing.'] };

// ── The start ─────────────────────────────────────────────────────────────────
test('a new coach: the start of the Pro trial, monthly and yearly, and of the Club trial, word for word', async () => {
  for (const [plan, want] of [['month', proStarts('€6', 'month')], ['year', proStarts('€49', 'year')], ['club', clubStarts('€99')]]) {
    world(); const m = await begins(plan); same([mails.length, m?.to], [1, 'pays@x.com'], plan); reads(m, want, plan);
  }
});

test('a coach Stripe knows already gets it too', async () => {
  world({ stripeCustomerId: 'cus_1' }); reads(await begins('year', { returning: true }), proStarts('€49', 'year'), 'returning'); same(mails.map(m => m.to), ['pays@x.com'], 'to');
  // No address in the session at all: the one of the account, then the one Stripe has.
  for (const [email, to] of [['coach@x.com', 'coach@x.com'], [null, 'stripe@x.com']]) { world({ email }); await begins('month', { returning: true, address: null }); same(mails.map(m => m.to), [to], String(email)); }
});

test('five currencies: the amount and "Today" in the one the coach pays in', async () => {
  for (const [currency, amount, text, zero] of [['eur', 4900, '€49', '€0'], ['usd', 5299, 'US$52.99', 'US$0'], ['gbp', 4250, '£42.50', '£0'], ['cad', 7500, 'CA$75', 'CA$0'], ['aud', 8000, 'A$80', 'A$0']]) {
    world(); const sub = subscription('year', {}, price('year', currency, amount));
    reads(await begins('year', {}, sub), proStarts(text, 'year', zero), currency); reads(await goesOn('year', sub), went('Pro', text, 'year', '18 January 2028'), `${currency}, later`);
  }
});

test('no amount from Stripe: the email says so and names none', async () => {
  for (const plan of ['month', 'club']) {
    world(); const sub = subscription(plan); delete sub.items.data[0].price.unit_amount; const m = await begins(plan, {}, sub), words = seen(m) + flat(m.text);
    assert(words.includes('You pay nothing today. Your first payment is on 18 January 2027, unless you cancel before. The price is the one you saw on the payment page.') && words.includes('First payment: on 18 January 2027. The price is the one you saw on the payment page.'), words);
    assert(words.includes('Today: €0') && !/€[1-9]|undefined|NaN/.test(words), words);
    await quiet(() => goesOn(plan, sub)); const later = seen(mails.at(-1)); assert(later.includes('your first payment is due today') && later.includes('Price: the one you saw on the payment page') && !/€[1-9]/.test(later), later);
  }
});

test('from Pro to Club in the trial: the Club email with the same end and the new price', async () => {
  const change = async (now, over) => { world({ plan: 'pro', stripeCustomerId: 'cus_1', isTrialing: true, trialEndsAt: END, trialStartedAt: START }); at(now); subs.sub_1 = subscription('club', over); await fire('customer.subscription.updated', subs.sub_1, { items: { data: [{ price: price('month') }] } }); return mails; };
  // Fourteen days from the start of the trial, not from the change.
  const law = 'Until 25 January 2027 you can also withdraw from the contract, without giving a reason: [Withdraw from contract]';
  let got = await change('2027-01-13T10:00:00Z'); same(got.length, 1, 'emails'); reads(got[0], clubStarts('€99', '€0', { law }), 'day 2'); same(store.users.u1.plan, 'club', 'plan');
  // The reminder went out already: nobody is told of another one.
  got = await change('2027-01-16T10:00:00Z'); reads(got[0], clubStarts('€99', '€0', { law, again: [] }), 'day 5');
});

// ── The end ───────────────────────────────────────────────────────────────────
test('after the trial: Pro monthly, yearly and Club, word for word', async () => {
  for (const [plan, want] of [['month', went('Pro', '€6', 'month', '18 February 2027')], ['year', went('Pro', '€49', 'year', '18 January 2028')], ['club', went('Club', '€99', 'year', '18 January 2028')]]) {
    world(); await begins(plan); reads(await goesOn(plan), want, plan); same(mails.length, 2, plan);
  }
});

const settings = require(path.join(ROOT, 'netlify/functions/_email-settings.js')), { TRAININGS } = require(path.join(ROOT, 'netlify/functions/_example-trainings.js'));
const last = (...sports) => ({ recentActivity: sports.map((sport, i) => ({ name: 'x', sport, savedAt: RealDate.parse(START) - i * DAY })) });
test('after the trial, Pro: the example training of the sport of their last play, once those are open', async () => {
  const before = settings.trainings; settings.trainings = true;
  try {
    for (const [user, sport, id] of [[last('Football / Soccer', 'Tennis'), 'football', 'football-wing'], [last('Tennis'), 'tennis', 'tennis-doubles'], [last('Handball', 'Football / Soccer')], [last('')], [{}]]) {
      world(user); await begins('month'); const want = went('Pro', '€6', 'month', '18 February 2027');
      if (id) { want.parts[2] = `Do one thing this week: open the ${sport} training, change the minutes and take it to your players.`; want.to = `/courtdraw-app.html?training=${id}`; }
      reads(await goesOn('month'), want, JSON.stringify(user));
    }
    settings.trainings = false; world(last('Football / Soccer')); await begins('month'); reads(await goesOn('month'), went('Pro', '€6', 'month', '18 February 2027'), 'not open yet');
  } finally { settings.trainings = before; }
});
test('the example trainings: the setting is on when their pages are there, and every name is one of the app', () => {
  const pages = fs.existsSync(path.join(ROOT, 'football-session-planner/index.html')), file = path.join(ROOT, 'src/example-trainings.json');
  assert(settings.trainings === pages, pages ? 'The planner pages are here: set trainings to true in netlify/functions/_email-settings.js' : 'The setting is on without the pages');
  const app = fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8'), courts = [...app.matchAll(/id:'\w+', *name:'([^']+)'/g)].map(m => m[1].replace(/ \(.*\)/, '')); assert(courts.length > 30, courts.length);
  same(Object.keys(TRAININGS).filter(sport => !courts.includes(sport)), [], 'no court of this name');
  if (pages) { const known = JSON.parse(fs.readFileSync(file, 'utf8')); same(Object.values(TRAININGS).filter(([, id]) => !known[id]), [], 'no such training'); }
});

test('once for each trial: told twice by Stripe it is one email, a second trial gets its own', async () => {
  world(); await begins('month'); await goesOn('month'); await goesOn('month'); same(mails.length, 2, 'the same again');
  const later = subscription('month', { id: 'sub_2', created: secs('2027-06-01T10:00:00Z'), trial_start: secs('2027-06-01T10:00:00Z'), trial_end: secs('2027-06-08T10:00:00Z') });
  const m = await goesOn('month', later, '2027-07-08T10:00:00Z'); reads(m, went('Pro', '€6', 'month', '8 July 2027', '15 June 2027'), 'second trial'); await goesOn('month', later, '2027-07-08T10:00:00Z'); same(mails.length, 3, 'and that one once');
});

test('an account from before this was written down: not again for the old trial, but for a new one', async () => {
  const old = { plan: 'pro', stripeCustomerId: 'cus_1', trialConverted: true, trialConvertedAt: '2027-01-18T10:00:05Z' };
  world(old); await goesOn('month'); same(mails.length, 0, 'the old trial');
  world({ ...old, trialConvertedAt: '2026-08-03T10:00:05Z' }); await goesOn('month'); same(mails.length, 1, 'a new trial');
});

test('a declined card after the trial: what was sent is true, and the email about the card comes as before', async () => {
  world(); await begins('month'); await goesOn('month'); mails = [];
  await fire('invoice.payment_failed', { id: 'in_1', object: 'invoice', billing_reason: 'subscription_cycle', attempt_count: 1, next_payment_attempt: secs('2027-01-21T10:00:00Z'), customer: 'cus_1', customer_email: 'pays@x.com', amount_due: 600, currency: 'eur', period_start: secs(START), period_end: secs(END), parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_1' } } });
  same(mails.map(m => m.subject), ['Your CourtDraw Pro trial has ended'], 'the card');
});

test('a cancelled trial: no email about a subscription that started', async () => {
  world(); await begins('month'); mails = []; at(END); await fire('customer.subscription.deleted', { ...subscription('month'), status: 'canceled', cancel_at_period_end: true, canceled_at: secs('2027-01-14T10:00:00Z'), cancellation_details: { reason: 'cancellation_requested' } });
  assert(mails.length === 1 && !/has started/.test(mails[0].subject), mails.map(m => m.subject).join());
});

// ── Day 2 ─────────────────────────────────────────────────────────────────────
const inTrial = { stripeCustomerId: 'cus_1', isTrialing: true, trialStartedAt: START, trialEndsAt: END };
const pro = (more = {}, sub = {}) => { world({ plan: 'pro', ...inTrial, ...more }); subs.sub_1 = subscription('month', sub); };
const club = (members = {}) => { world({ plan: 'club', clubId: 'club_u1', ...inTrial }); store['clubs/club_u1/members'] = members; subs.sub_1 = subscription('club'); };

test('day 2: the Pro and the Club email, word for word, on that day and once', async () => {
  for (const [make, want] of [[pro, proDay2], [club, clubDay2]]) {
    make(); const got = []; for (let d = 11; d <= 19; d++) for (const m of await daily(`2027-01-${d}T09:30:00Z`)) got.push([d, m]);
    same(got.map(([d]) => d), [13], want.title); reads(got[0][1], want, want.title); same(got[0][1].to, 'coach@x.com', 'to');
    same([store.users.u1.trialDay2SentFor, store.users.u1.lastAutoEmailAt, Object.values(store.emailBudget)[0].count], [secs(END), Date.parse('2027-01-13T09:30:00Z'), 1], 'written down, and counted for the day');
  }
});

test('day 2 is not for who did the step already, and comes for who did only half of it', async () => {
  pro({ sessionsCount: 1 }); same((await daily('2027-01-13T09:30:00Z')).length, 0, 'has a session');
  pro({ sessionsCount: 0 }); same((await daily('2027-01-13T09:30:00Z')).length, 1, 'deleted it');
  club({ c1: { joinedAt: START } }); same((await daily('2027-01-13T09:30:00Z')).length, 0, 'a coach has joined');
  club({ u1: { joinedAt: START } }); same((await daily('2027-01-13T09:30:00Z')).length, 1, 'only the owner is there');
});

test('day 2 is not for who has cancelled, unsubscribed, or is no longer in the trial', async () => {
  for (const [what, user, sub] of [['cancelled', {}, { cancel_at_period_end: true }], ['cancelled, as newer subscriptions say it', {}, { cancel_at: secs(END) }], ['unsubscribed', { unsubscribed: true }, {}], ['paid', {}, { status: 'active' }], ['over', { isTrialing: false, plan: 'free' }, { status: 'canceled' }]]) { pro(user, sub); same((await daily('2027-01-13T09:30:00Z')).length, 0, what); }
});

test('day 2: no room, a refusal or no answer from Stripe means one day later, and never beside the reminder', async () => {
  for (const [what, before, after] of [['limit', () => { store.emailBudget = { '2027-01-13': { count: 70 } }; }, () => {}], ['refused', () => { refuse = true; }, () => { refuse = false; }], ['Stripe', () => { broken = true; }, () => { broken = false; }], ['another automatic email yesterday', () => { store.users.u1.lastAutoEmailAt = Date.parse('2027-01-12T10:00:00Z'); }, () => {}]]) {
    pro(); before(); same((await daily('2027-01-13T09:30:00Z')).length, 0, what); assert(!store.users.u1.trialDay2SentFor, `${what}: written down`);
    after(); same((await daily('2027-01-14T09:30:00Z')).length, 1, `${what}, a day later`);
    pro(); same((await daily('2027-01-15T09:30:00Z')).length, 0, 'on the day of the reminder');
  }
});

test('a second trial gets its own email on day 2', async () => {
  pro({ trialDay2SentFor: secs('2026-06-08T10:00:00Z') }); same((await daily('2027-01-13T09:30:00Z')).length, 1, 'second');
});

// ── Day 21 ────────────────────────────────────────────────────────────────────
// Counted from the start of the trial like day 2, so here it is 1 February.
const PAID = '2027-01-18T10:00:05Z', after = iso => Date.parse(iso);
const pays = (more = {}, sub = {}, plan = 'month') => { world({ plan: plan === 'club' ? 'club' : 'pro', stripeCustomerId: 'cus_1', isTrialing: false, trialConverted: true, trialConvertedAt: PAID, trialConvertedFor: secs(END), sessionsWhenPaid: 0, trialStartedAt: START, trialEndsAt: END, ...more });
  subs.sub_1 = subscription(plan, { status: 'active', ...sub }); };
const proDay21 = { subject: 'Where did your team lose the ball last time?', title: 'Where did your team lose the ball last time?', button: 'Draw it', to: '/courtdraw-app.html', stop: true,
  parts: ['Draw that one moment in three steps and show it before the next training.'] };
const DAY21 = '2027-02-01T09:30:00Z';

test('day 21: word for word, on that day and once, monthly, yearly and Club', async () => {
  for (const plan of ['month', 'year', 'club']) {
    pays({}, {}, plan); const got = []; for (let d = 0; d <= 20; d++) for (const m of await daily(new Date(after('2027-01-19T09:30:00Z') + d * DAY).toISOString())) got.push([new Date(clock).toISOString().slice(0, 10), m]);
    same(got.map(([d]) => d), ['2027-02-01'], plan); reads(got[0][1], proDay21, plan); same(got[0][1].to, 'coach@x.com', 'to');
    same([store.users.u1.trialDay21SentFor, store.users.u1.lastAutoEmailAt, Object.values(store.emailBudget)[0].count], [secs(END), after(DAY21), 1], 'written down, and counted for the day');
  }
});

test('day 21 is only for who saved nothing since they pay', async () => {
  const play = savedAt => ({ recentActivity: [{ name: 'x', sport: 'Football', savedAt }] });
  for (const [what, user, n] of [['a play in the trial', play(after('2027-01-15T10:00:00Z')), 1], ['a play since', play(after('2027-01-20T10:00:00Z')), 0], ['a session in the trial', { sessionsCount: 2, sessionsWhenPaid: 2 }, 1],
    ['a session since', { sessionsCount: 3, sessionsWhenPaid: 2 }, 0], ['a session, and nobody knows since when', { sessionsCount: 1, sessionsWhenPaid: undefined }, 0]]) {
    pays(user); same((await daily(DAY21)).length, n, what);
  }
});

test('the webhook writes down how many sessions there were on the day they pay', async () => {
  for (const [count, want] of [[2, 2], [undefined, 0]]) { world({ sessionsCount: count }); await begins('month'); await goesOn('month'); same(store.users.u1.sessionsWhenPaid, want, String(count)); }
});

test('day 21 is not for who has cancelled, unsubscribed, or whose card has failed', async () => {
  for (const [what, user, sub] of [['cancelled', {}, { cancel_at_period_end: true }], ['cancelled, as newer subscriptions say it', {}, { cancel_at: secs('2027-02-18T10:00:00Z') }], ['unsubscribed', { unsubscribed: true }, {}], ['the card failed', {}, { status: 'past_due' }],
    ['the plan is over', { plan: 'free' }, { status: 'canceled' }], ['in a second trial', { isTrialing: true }, { status: 'trialing' }]]) {
    pays(user, sub); same((await daily(DAY21)).length, 0, what);
  }
});

test('day 21: no room, a refusal, no answer from Stripe or an email the day before means a day later, until day 23', async () => {
  for (const [what, before, then] of [['limit', () => { store.emailBudget = { '2027-02-01': { count: 70 } }; }, () => {}], ['refused', () => { refuse = true; }, () => { refuse = false; }], ['Stripe', () => { broken = true; }, () => { broken = false; }],
    ['another email', () => { store.users.u1.lastAutoEmailAt = after('2027-01-31T10:00:00Z'); }, () => {}]]) {
    pays(); before(); same((await daily(DAY21)).length, 0, what); assert(!store.users.u1.trialDay21SentFor, `${what}: written down`); then(); same((await daily('2027-02-02T09:30:00Z')).length, 1, `${what}, a day later`);
  }
  pays(); same((await daily('2027-02-04T09:30:00Z')).length, 0, 'day 24');
});

// ── A failed renewal ──────────────────────────────────────────────────────────
test('the first failed renewal: the new reason, and the date of the next try as before', async () => {
  world({ plan: 'pro', stripeCustomerId: 'cus_1' }); subs.sub_1 = subscription('month', { status: 'past_due' }); at('2027-02-18T11:00:00Z');
  await fire('invoice.payment_failed', { id: 'in_2', object: 'invoice', billing_reason: 'subscription_cycle', attempt_count: 1, next_payment_attempt: secs('2027-02-21T10:00:00Z'), customer: 'cus_1', customer_email: 'pays@x.com', amount_due: 600, currency: 'eur',
    period_start: secs(END), period_end: secs('2027-02-18T10:00:00Z'), parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_1' } } });
  const words = "Your €6 Pro payment was declined. Your bank said no this time. Often it is only the day. If another day of the month suits you better, answer this e-mail and we change it. We'll try the card again automatically on 21 February 2027. There is nothing you need to do if the card is still good. If it has changed, updating it now saves the trouble later.";
  same(mails.length, 1, 'emails'); const m = mails[0]; same(m.subject, 'CourtDraw — your Pro payment did not go through', 'subject'); assert(seen(m).includes(words), seen(m)); assert(flat(m.text).includes(words), flat(m.text)); assert(/hello@courtdraw\.app/.test(m.from), `an answer goes to ${m.from}`);
});

// ── The monthly email ─────────────────────────────────────────────────────────
test('the monthly email waits until the trial is over', async () => {
  world({ plan: 'pro', born: '2026-06-01T12:00:00Z', ...inTrial }); const run = when => quiet(async () => { at(when); const n = mails.length; await fn('weekly-digest.js')(); return mails.length - n; });
  same([await run('2027-01-12T08:00:00Z'), await run('2027-01-18T08:00:00Z'), await run('2027-01-19T08:00:00Z'), await run('2027-01-20T08:00:00Z')], [0, 0, 1, 0], 'sent');
});

let passed = 0;
for (const t of tests) { clock = null; try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; } catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); } }
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
