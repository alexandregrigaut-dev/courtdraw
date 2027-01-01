// Tests for the dunning path: invoice.payment_failed and the two ways a
// subscription can end.
//
// This is the code that decides what a paying customer hears when their card
// stops working, and it only ever runs on Netlify against live Stripe. The
// money at stake is not hypothetical: of the failed renewals so far, one in
// seven recovered, and the great majority of what was lost was the annual Club
// charge. A mistake here is invisible until someone has already churned, so the
// handler is exercised against stubs rather than trusted.
//
// Run: node tests/dunning.mjs

import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

// ── Captured side effects ─────────────────────────────────────────────────────
let sentEmails = [];
let userDocs = {};
let subTrialEnd = null;        // set it to an invoice's period_start for a post-trial charge
let subRetrieveThrows = false;
// What Stripe still reports for the customer after a subscription ends. Empty
// is the case every test in this file is about: the subscription that ended
// was their only one, so access really does go. #84 made the handler read
// this before revoking, because a customer can hold more than one.
let remainingSubscriptions = [];

function resetWorld(userData = {}) {
  sentEmails = [];
  subTrialEnd = null;
  subRetrieveThrows = false;
  remainingSubscriptions = [];
  userDocs = { u1: { email: 'coach@example.com', plan: 'club', stripeCustomerId: 'cus_1', ...userData } };
}

// ── Stubs, installed before the handler is required ───────────────────────────
// stripe and firebase-admin are Netlify runtime concerns, deliberately absent
// from package.json (no build step, so npm install must stay a no-op), hence
// intercepting the module load rather than installing them.
const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'stripe') {
    return () => ({
      webhooks: { constructEvent: (body) => JSON.parse(body) },
      subscriptions: {
        retrieve: async () => {
          if (subRetrieveThrows) throw new Error('simulated Stripe outage');
          return { trial_end: subTrialEnd };   // null when there was no trial, as Stripe sends it
        },
        list: async () => ({ data: remainingSubscriptions }),
      },
    });
  }
  if (request === 'firebase-admin') {
    // data() hands back a copy, as a real Firestore snapshot does: it is a
    // point-in-time read and a later update() must not reach back and change
    // it. A live reference here would quietly mask reading a field after the
    // write that overwrote it.
    const snapshot = (id) => (userDocs[id] ? { ...userDocs[id] } : undefined);
    const docRef = (id) => ({
      async get() { return { exists: !!userDocs[id], data: () => snapshot(id) }; },
      async update(patch) { if (!Object.keys(patch).length) throw new Error('Firestore refuses an empty update'); Object.assign(userDocs[id], patch); },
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
                  docs: ids.map(id => ({ data: () => snapshot(id), ref: docRef(id) })),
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
process.env.STRIPE_PRICE_ID_CLUB = 'price_club';

const { handler } = require(path.join(ROOT, 'netlify/functions/webhook.js'));

// ── Helpers ───────────────────────────────────────────────────────────────────
const DAY = 86400;
const SOON = Math.floor(Date.now() / 1000) + 2 * DAY;

// attempt_count defaults to 1: since 23 Dec 2026 that is the first attempt
// that mails, so it is the one most tests want.
//
// The period values are the real ones from live invoice in_1UpUpJ and its
// successor, because the shape is the whole point. On a subscription_cycle
// invoice the TOP-LEVEL period is the period that just ENDED; the period being
// paid for is on the line item. Fixtures that ignored that let a wrong
// comparison pass a green suite — see the comment in webhook.js.
const TRIAL_START      = 1797347880;   // 15 Dec 2026 — subscription created
const TRIAL_END        = 1797952680;   // 22 Dec 2026 — trial over, first charge
const SECOND_CHARGE_END = 1800631080;  // 22 Jan 2027 — second charge

// The first charge after a trial: the period that just ended IS the trial.
const firstChargeAfterTrial = (over = {}) =>
  failedInvoice({ period_start: TRIAL_START, period_end: TRIAL_END, ...over });

// The month after that: its period STARTS where the trial ended, which is
// exactly the coincidence that made the original comparison look right.
const secondCharge = (over = {}) =>
  failedInvoice({ period_start: TRIAL_END, period_end: SECOND_CHARGE_END, ...over });

function failedInvoice({ attempt_count = 1, next_payment_attempt = SOON, amount_due = 9900,
                         currency = 'eur', billing_reason = 'subscription_cycle',
                         id = 'in_1', customer_email = 'invoice@example.com',
                         period_start = TRIAL_END, period_end = SECOND_CHARGE_END } = {}) {
  return {
    type: 'invoice.payment_failed',
    data: { object: { id, customer: 'cus_1', customer_email, attempt_count,
                      next_payment_attempt, amount_due, currency, billing_reason,
                      period_start, period_end,
                      parent: { subscription_details: { subscription: 'sub_1' } } } },
  };
}

function subDeleted({ reason = 'cancellation_requested', withDetails = true } = {}) {
  return {
    type: 'customer.subscription.deleted',
    data: { object: { customer: 'cus_1',
                      ...(withDetails ? { cancellation_details: { reason } } : {}) } },
  };
}

const fire = (evt) => handler({ headers: { 'stripe-signature': 'sig' }, body: JSON.stringify(evt) });
const templatesSent = () => sentEmails.map(m => m.template);

// Walk a complete retry schedule the way Stripe does: one event per attempt,
// each naming the next one, and the last naming none. Tests state the
// dashboard setting (8 attempts) instead of hand-picking attempt numbers.
async function runSchedule(attempts, { id = 'in_1' } = {}) {
  for (let n = 1; n <= attempts; n++) {
    await fire(failedInvoice({
      id,
      attempt_count: n,
      next_payment_attempt: n < attempts ? SOON + n * 7 * DAY : null,
    }));
  }
}

// ── Tests: escalation ─────────────────────────────────────────────────────────

test('the retries escalate instead of repeating one mail', async () => {
  // The defect this exists to prevent: every attempt fired the same template,
  // so the last warning before cancellation read like the first.
  resetWorld();
  await runSchedule(8);

  assert(templatesSent()[templatesSent().length - 1] === 'paymentFailedFinal',
    `the last attempt must send the final notice, got ${templatesSent()}`);
  const notices = sentEmails.filter(m => m.template === 'paymentFailed');
  const dates = notices.map(m => m.templateData.retryDate);
  assert(new Set(dates).size === dates.length,
    `each notice must name its own retry date, got ${JSON.stringify(dates)}`);
});

test('the 60-day schedule sends three mails, not one per attempt', async () => {
  // 8 attempts over 60 days. Mailing from the second attempt onward meant
  // seven near-identical notices in two months; two notices and the final
  // warning carry the same information across the same window.
  resetWorld();
  await runSchedule(8);
  assert(JSON.stringify(templatesSent())
    === JSON.stringify(['paymentFailedFirst', 'paymentFailed', 'paymentFailedFinal']),
    `expected the opener, a notice and the final, got ${JSON.stringify(templatesSent())}`);
});

test('the quiet middle attempts say nothing at all', async () => {
  // Each of these is a real retry that must not produce a mail of its own.
  for (const n of [3, 4, 6, 7]) {
    resetWorld();
    await fire(failedInvoice({ attempt_count: n, next_payment_attempt: SOON }));
    assert(sentEmails.length === 0,
      `attempt ${n} must stay quiet, got ${JSON.stringify(templatesSent())}`);
  }
});

test('the final warning is never skipped, whichever attempt it lands on', async () => {
  // The exemption that matters. The final warning is keyed on Stripe having
  // given up, so it must survive landing on an attempt number that is not in
  // the notice set — otherwise shortening the schedule in the dashboard
  // silences the one mail that says access is about to end.
  for (const n of [2, 3, 4, 6, 7, 8]) {
    resetWorld();
    await fire(failedInvoice({ attempt_count: n, next_payment_attempt: null }));
    assert(templatesSent()[0] === 'paymentFailedFinal',
      `a final attempt at ${n} must still warn, got ${JSON.stringify(templatesSent())}`);
  }
});

test('a schedule shortened in the dashboard still warns twice', async () => {
  // Graceful degradation: back at 4 attempts, attempt 5 never happens, so the
  // sequence must fall back to one notice plus the final rather than to the
  // final alone.
  resetWorld();
  await runSchedule(4);
  assert(JSON.stringify(templatesSent())
    === JSON.stringify(['paymentFailedFirst', 'paymentFailedFinal']),
    `expected the opener then the final, got ${JSON.stringify(templatesSent())}`);
});

test('the final notice follows Stripe, not a hardcoded attempt number', async () => {
  // The retry schedule is configurable in the dashboard. An empty
  // next_payment_attempt is Stripe saying it has stopped trying, whenever
  // that happens — keying on a count would send "last attempt" at the wrong
  // time if the schedule were ever shortened.
  resetWorld();
  await fire(failedInvoice({ attempt_count: 2, next_payment_attempt: null }));
  assert(templatesSent()[0] === 'paymentFailedFinal',
    `no further retry scheduled means final notice, got ${templatesSent()[0]}`);
});

// ── Tests: what the mail says ─────────────────────────────────────────────────

test('names the plan from the user record, not a hardcoded Pro', async () => {
  // Most of the revenue lost to failed payments has been the annual Club
  // renewal, and this mail used to tell those customers their "Pro" access
  // was at risk.
  resetWorld({ plan: 'club' });
  await fire(failedInvoice());
  assert(sentEmails[0].templateData.planName === 'Club',
    `Club customer must be told Club, got ${sentEmails[0].templateData.planName}`);

  resetWorld({ plan: 'pro' });
  await fire(failedInvoice());
  assert(sentEmails[0].templateData.planName === 'Pro', 'Pro customer must be told Pro');
});

test('names the amount in the currency actually billed', async () => {
  for (const [currency, symbol, notSymbols] of [
    ['eur', '€', ['$', '£']],
    ['usd', '$', ['€', '£']],
    ['gbp', '£', ['€', '$']],
  ]) {
    resetWorld();
    await fire(failedInvoice({ currency, amount_due: 9900 }));
    const txt = sentEmails[0].templateData.amountText;
    assert(txt.includes(symbol), `${currency}: expected ${symbol}, got ${txt}`);
    assert(txt.includes('99'), `${currency}: expected the figure, got ${txt}`);
    for (const wrong of notSymbols) {
      assert(!txt.includes(wrong), `${currency}: must not contain ${wrong}, got ${txt}`);
    }
  }
});

test('still warns when the amount cannot be read, without inventing one', async () => {
  for (const evt of [
    failedInvoice({ amount_due: null }),
    failedInvoice({ currency: null }),
    failedInvoice({ currency: 'NOTACURRENCY' }),
  ]) {
    resetWorld();
    await fire(evt);
    assert(sentEmails.length === 1, 'the warning must still go out');
    assert(sentEmails[0].templateData.amountText === '',
      `expected no figure, got "${sentEmails[0].templateData.amountText}"`);
  }
});

test('templateData key order matches both template signatures', async () => {
  // send-email spreads templateData positionally:
  //   templates[t](email, ...Object.values(templateData))
  // so a reordered object silently swaps the arguments.
  resetWorld();
  await fire(failedInvoice({ next_payment_attempt: SOON }));
  assert(JSON.stringify(Object.keys(sentEmails[0].templateData))
    === JSON.stringify(['planName', 'amountText', 'retryDate']),
    `paymentFailed(email, planName, amountText, retryDate), got ${JSON.stringify(Object.keys(sentEmails[0].templateData))}`);

  resetWorld();
  await fire(failedInvoice({ next_payment_attempt: null }));
  assert(JSON.stringify(Object.keys(sentEmails[0].templateData))
    === JSON.stringify(['planName', 'amountText']),
    `paymentFailedFinal(email, planName, amountText), got ${JSON.stringify(Object.keys(sentEmails[0].templateData))}`);
});

// ── Tests: who gets it, and how often ─────────────────────────────────────────

test('a re-delivered event does not mail the customer twice', async () => {
  resetWorld();
  await fire(failedInvoice({ attempt_count: 1 }));
  await fire(failedInvoice({ attempt_count: 1 }));
  assert(sentEmails.length === 1, `re-delivery must not resend, got ${sentEmails.length}`);
});

test('a second invoice later is dunned on its own merits', async () => {
  // The dedupe key must not silence a genuinely new failure months later.
  resetWorld();
  await fire(failedInvoice({ id: 'in_1', attempt_count: 1 }));
  await fire(failedInvoice({ id: 'in_2', attempt_count: 1 }));
  assert(sentEmails.length === 2, `a new invoice must warn again, got ${sentEmails.length}`);
});

test('prefers the account address, falling back to the invoice', async () => {
  resetWorld({ email: 'account@example.com' });
  await fire(failedInvoice({ customer_email: 'invoice@example.com' }));
  assert(sentEmails[0].email === 'account@example.com',
    `should mail the account, got ${sentEmails[0].email}`);

  resetWorld();
  userDocs = {};                                   // no account for this customer
  await fire(failedInvoice({ customer_email: 'invoice@example.com' }));
  assert(sentEmails.length === 1 && sentEmails[0].email === 'invoice@example.com',
    'with no account, the invoice address is better than silence');
});

test('the first invoice of a new subscription is never dunned', async () => {
  // checkout.session.completed is the authoritative signal there, and Stripe
  // fires payment_failed transiently during 3D Secure.
  resetWorld();
  await fire(failedInvoice({ billing_reason: 'subscription_create', attempt_count: 2 }));
  await fire(failedInvoice({ billing_reason: 'subscription_create', next_payment_attempt: null }));
  assert(sentEmails.length === 0, `new-subscription failures must stay quiet, got ${templatesSent()}`);
});

test('the very first attempt IS dunned, gently', async () => {
  // Reversed on 23 Dec 2026. Waiting for the second failure meant days of
  // silence after a decline, with Stripe's own emails switched off — exactly
  // the window in which a card is easiest to fix.
  resetWorld();
  await fire(failedInvoice({ attempt_count: 1 }));
  assert(templatesSent()[0] === 'paymentFailedFirst',
    `a first failure must be heard about, got ${JSON.stringify(templatesSent())}`);
});

test('attempt 2 now says nothing, so no two mails in one week', async () => {
  // Under Smart Retries attempts 1 and 2 fall days apart. Keeping both would
  // send two near-identical mails carrying no new information.
  resetWorld();
  await fire(failedInvoice({ attempt_count: 2 }));
  assert(sentEmails.length === 0, `attempt 2 must be quiet, got ${JSON.stringify(templatesSent())}`);
});

test('a first charge after a trial gets trialPaymentFailedFirst', async () => {
  // Stripe marks both an ordinary renewal and the first post-trial charge as
  // billing_reason 'subscription_cycle'. The signal is that the period which
  // just ENDED is the trial, so period_end === trial_end.
  // Shape taken from live invoice in_1UpUpJ.
  resetWorld();
  subTrialEnd = TRIAL_END;
  await fire(firstChargeAfterTrial());
  assert(templatesSent()[0] === 'trialPaymentFailedFirst',
    `expected the trial opener, got ${JSON.stringify(templatesSent())}`);
});

test('the SECOND monthly payment gets paymentFailedFirst, not the trial mail', async () => {
  // The regression that shipped in #78. This invoice's period STARTS exactly
  // where the trial ended, so comparing period_start called every second
  // payment a trial ending — telling a customer who has already paid once
  // that their trial is over. Live example: in_1UZ3iX.
  resetWorld();
  subTrialEnd = TRIAL_END;
  await fire(secondCharge());
  assert(templatesSent()[0] === 'paymentFailedFirst',
    `a second payment is not a trial ending, got ${JSON.stringify(templatesSent())}`);
});

test('a renewal months after the trial is not mistaken for one either', async () => {
  resetWorld();
  subTrialEnd = TRIAL_END;
  await fire(failedInvoice({ period_start: SECOND_CHARGE_END,
                             period_end: SECOND_CHARGE_END + 31 * DAY }));
  assert(templatesSent()[0] === 'paymentFailedFirst',
    `expected the renewal opener, got ${JSON.stringify(templatesSent())}`);
});

test('a subscription that never had a trial is never called one', async () => {
  resetWorld();
  subTrialEnd = null;                       // retrieve returns {}
  await fire(firstChargeAfterTrial());
  assert(templatesSent()[0] === 'paymentFailedFirst',
    `no trial_end means no trial, got ${JSON.stringify(templatesSent())}`);
});

test('a null trial_end does not match a null period into a trial mail', async () => {
  // No trial (trial_end null) and a malformed invoice (period_end null) must
  // not compare equal into a "your trial is over" mail. This is exactly what
  // the Boolean(sub && sub.trial_end) guard is for.
  // Note: period_end must be null, not undefined — undefined would trigger the
  // parameter default and quietly test nothing.
  resetWorld();
  subTrialEnd = null;
  await fire(failedInvoice({ period_start: null, period_end: null }));
  assert(templatesSent()[0] === 'paymentFailedFirst',
    `null is not a trial ending, got ${JSON.stringify(templatesSent())}`);
});

test('an invoice whose period ended before the trial did is not one either', async () => {
  // Can arise from a proration raised during a trial. The comparison has to be
  // exact equality: anything looser calls these a trial ending too.
  resetWorld();
  subTrialEnd = TRIAL_END;
  await fire(failedInvoice({ period_start: TRIAL_START, period_end: TRIAL_END - DAY }));
  assert(templatesSent()[0] === 'paymentFailedFirst',
    `a period ending inside the trial is not the trial ending, got ${JSON.stringify(templatesSent())}`);
});

test('a subscription that cannot be read still gets a mail', async () => {
  // The classification is an extra API call on the money path. If it fails
  // the tone is wrong; nobody may be left unmailed.
  resetWorld();
  subRetrieveThrows = true;
  await fire(firstChargeAfterTrial());      // genuinely a trial ending
  assert(templatesSent()[0] === 'paymentFailedFirst',
    `expected the renewal opener as a fallback, got ${JSON.stringify(templatesSent())}`);
});

test('a brand new subscription is still never dunned on attempt 1', async () => {
  // checkout.session.completed is the authority there, and Stripe fires a
  // transient failure during 3D Secure. This guard is why that is not a false
  // alarm, and lowering the threshold must not have opened it up.
  resetWorld();
  await fire(failedInvoice({ attempt_count: 1, billing_reason: 'subscription_create' }));
  assert(sentEmails.length === 0, `3D Secure must not trigger a warning, got ${JSON.stringify(templatesSent())}`);
});

test('the trial opener says they can stop, and promises the retry date', async () => {
  resetWorld({ plan: 'pro' });
  subTrialEnd = TRIAL_END;
  await fire(firstChargeAfterTrial());
  const mail = await render('trialPaymentFailedFirst', 'coach@example.com', sentEmails[0].templateData);
  assert(/cancel/i.test(mail.html), 'deciding to stop is a legitimate outcome and must be said');
  assert(mail.html.includes(sentEmails[0].templateData.retryDate), 'it must name the retry date');
  assert(mail.html.includes('?billing=1'), 'the CTA must deep-link to billing');
  assert(!/undefined/.test(mail.html), 'nothing may render as undefined');
});

// ── Tests: the two ways a subscription ends ───────────────────────────────────

test('a card that kept failing does not get a goodbye mail', async () => {
  // Involuntary churn is recoverable: that coach still wants the product.
  resetWorld({ plan: 'club' });
  await fire(subDeleted({ reason: 'payment_failed' }));
  assert(templatesSent()[0] === 'reactivateAfterFailure',
    `payment failure must get the reactivation mail, got ${templatesSent()[0]}`);
  assert(userDocs.u1.plan === 'free', 'access is still revoked either way');
});

test('a disputed payment is treated the same way', async () => {
  resetWorld();
  await fire(subDeleted({ reason: 'payment_disputed' }));
  assert(templatesSent()[0] === 'reactivateAfterFailure', 'a dispute is not a goodbye either');
});

test('someone who actually cancelled still gets the goodbye mail', async () => {
  resetWorld();
  await fire(subDeleted({ reason: 'cancellation_requested' }));
  assert(templatesSent()[0] === 'cancellation',
    `a real cancellation must keep its mail, got ${templatesSent()[0]}`);
});

test('an unknown reason keeps the existing mail rather than guessing', async () => {
  for (const evt of [subDeleted({ withDetails: false }), subDeleted({ reason: null })]) {
    resetWorld();
    await fire(evt);
    assert(templatesSent()[0] === 'cancellation',
      `an unstated reason must not regress, got ${templatesSent()[0]}`);
  }
});

test('the reactivation mail names the plan they had, not the one they are on now', async () => {
  // The same handler downgrades the record to 'free'. Reading the plan after
  // that write would offer a Club customer their "Pro" plan back.
  resetWorld({ plan: 'club' });
  await fire(subDeleted({ reason: 'payment_failed' }));
  assert(sentEmails[0].templateData.planName === 'Club',
    `should offer Club back, got ${sentEmails[0].templateData.planName}`);
});

// ── Tests: the templates actually render ──────────────────────────────────────
// Everything above stubs the HTTP call to send-email, so the templates
// themselves never run. They are reached by spreading templateData
// positionally, which is exactly the seam that fails silently: a wrong key
// order or arity does not throw, it renders the word "undefined" into a mail
// about someone's money. So render them here with the arguments the handler
// above was observed to produce.

// Driven through send-email's real handler rather than by exporting its
// internals, so the dispatch and the positional spread under test are the
// same code that runs in production.
let lastPayload = null;
const sendEmailHandler = (() => {
  const prevLoad = Module._load;
  Module._load = function (request) {
    if (request === 'resend') {
      return { Resend: class {
        constructor() { this.emails = { send: async (payload) => { lastPayload = payload; return {}; } }; }
      } };
    }
    return prevLoad.apply(this, arguments);
  };
  process.env.INTERNAL_SECRET = 'test-secret';
  try { return require(path.join(ROOT, 'netlify/functions/send-email.js')).handler; }
  finally { Module._load = prevLoad; }
})();

async function render(template, email, templateData) {
  lastPayload = null;
  const res = await sendEmailHandler({
    httpMethod: 'POST',
    headers: { 'x-internal-secret': 'test-secret' },
    body: JSON.stringify({ template, email, templateData }),
  });
  assert(res.statusCode === 200, `send-email rejected ${template}: ${res.statusCode} ${res.body}`);
  assert(lastPayload, `${template} produced no payload`);
  return lastPayload;
}

test('the dunning templates render the values they are handed', async () => {
  resetWorld({ plan: 'club' });
  await fire(failedInvoice({ attempt_count: 5, next_payment_attempt: SOON, amount_due: 9900, currency: 'eur' }));
  const notice = await render('paymentFailed', 'coach@example.com', sentEmails[0].templateData);

  assert(notice.html.includes('Club'), 'the notice must name the plan');
  assert(notice.html.includes('€99'), 'the notice must name the amount');
  assert(notice.html.includes(sentEmails[0].templateData.retryDate), 'the notice must name the retry date');
  assert(notice.subject.includes('Club'), `subject should name the plan, got: ${notice.subject}`);
  assert(notice.html.includes('?billing=1'), 'the CTA must deep-link to billing');
});

test('no template renders the word undefined into a mail about money', async () => {
  // The failure mode of positional spreading. A missing or reordered key does
  // not throw — it ships "your undefined renewal did not go through".
  resetWorld({ plan: 'club' });
  await fire(failedInvoice({ next_payment_attempt: SOON }));
  await fire(failedInvoice({ attempt_count: 4, next_payment_attempt: null }));
  await fire(subDeleted({ reason: 'payment_failed' }));
  assert(sentEmails.length === 3, `expected all three mails, got ${templatesSent()}`);

  for (const m of sentEmails) {
    const out = await render(m.template, m.email, m.templateData);
    for (const field of ['subject', 'html', 'text']) {
      const hit = String(out[field]).match(/.{0,60}undefined.{0,60}/);
      assert(!hit, hit && `${m.template}.${field} contains "undefined": ${hit[0]}`);
    }
  }
});

test('the final notice does not promise another retry', async () => {
  // It is the last attempt. Saying "we will try again" there is the whole
  // reason a separate template exists.
  resetWorld();
  await fire(failedInvoice({ attempt_count: 4, next_payment_attempt: null }));
  const final = await render('paymentFailedFinal', 'coach@example.com', sentEmails[0].templateData);
  assert(!/try again/i.test(final.html), 'the final notice must not promise another attempt');
  assert(/final|last/i.test(final.html), 'the final notice must say it is the last one');
});

test('the reactivation mail sends them somewhere that works', async () => {
  // Stripe has deleted the subscription by this point, so the billing portal
  // has nothing left to update — the link has to go to pricing.
  resetWorld({ plan: 'club' });
  await fire(subDeleted({ reason: 'payment_failed' }));
  const mail = await render('reactivateAfterFailure', 'coach@example.com', sentEmails[0].templateData);
  assert(mail.html.includes('#pricing'), 'must link to pricing, where resubscribing is possible');
  assert(!mail.html.includes('?billing=1'), 'the billing portal is a dead end for a deleted subscription');
  assert(mail.html.includes('Club'), 'must offer back the plan they lost');
});

// ── What the line in the app is made of ───────────────────────────────────────
// paymentProblem is there from the first failed try until the payment is in, or
// the plan is over. The app only reads it, see tests/payment-line.mjs.
const at = (evt, created) => ({ ...evt, created });
const statusOf = (status, before, over = {}) => ({ type: 'customer.subscription.updated',
  data: { object: { id: 'sub_1', customer: 'cus_1', status, cancel_at: null, cancel_at_period_end: false, ...over }, previous_attributes: { status: before } } });
const ended = (id = 'sub_1') => ({ type: 'customer.subscription.deleted', data: { object: { id, customer: 'cus_1', cancellation_details: { reason: 'payment_failed' } } } });
const iso = s => new Date(s * 1000).toISOString(), NOW = SOON - 2 * DAY;
const problem = () => JSON.stringify(userDocs.u1.paymentProblem ?? null);
const noted = async (over, created = NOW) => { await fire(at(failedInvoice(over), created)); assert(problem() !== 'null', 'a failed renewal left no note'); return problem(); };
const isProblem = (want, msg) => assert(problem() === JSON.stringify(want), `${msg}: ${problem()}`);

test('a failed renewal is noted with the date of the next try', async () => {
  resetWorld(); await fire(at(failedInvoice(), NOW));
  isProblem({ sub: 'sub_1', since: iso(NOW), nextTry: iso(SOON) }, 'after the first try');
});
test('a later try moves the date and keeps the first day, also when it is not mailed', async () => {
  resetWorld(); await fire(at(failedInvoice(), NOW)); await fire(at(failedInvoice({ attempt_count: 2, next_payment_attempt: SOON + 7 * DAY }), SOON));
  isProblem({ sub: 'sub_1', since: iso(NOW), nextTry: iso(SOON + 7 * DAY) }, 'after the second try');
  assert(sentEmails.length === 1, 'the second try must still send nothing');
});
test('after the last try there is no date', async () => {
  resetWorld(); await fire(at(failedInvoice(), NOW)); await fire(at(failedInvoice({ attempt_count: 8, next_payment_attempt: null }), SOON));
  isProblem({ sub: 'sub_1', since: iso(NOW), nextTry: null }, 'after the last try');
});
test('once it is paid, the note goes', async () => {
  for (const before of ['past_due', 'unpaid']) {
    resetWorld(); await noted(); await fire(at(statusOf('active', before), SOON)); isProblem(null, `${before} to active`);
  }
});
test('the note stays while it is not paid, and when it is another subscription that is', async () => {
  resetWorld(); const before = await noted();
  await fire(at(statusOf('past_due', 'active'), NOW)); assert(problem() === before, 'past_due took it away');
  await fire(at(statusOf('active', 'past_due', { id: 'sub_2' }), SOON)); assert(problem() === before, 'another subscription took it away');
});
test('a plan that is over takes its note along, also when another one stays', async () => {
  resetWorld(); await noted(); await fire(at(ended(), SOON)); isProblem(null, 'the only plan ended');
  resetWorld(); await noted();
  remainingSubscriptions = [{ id: 'sub_2', status: 'active', items: { data: [{ price: { id: 'price_club' } }] } }];
  await fire(at(ended(), SOON)); assert(userDocs.u1.plan === 'club', 'the other plan stays'); isProblem(null, 'another plan stays');
});
test('an old event that Stripe delivers again brings nothing back', async () => {
  resetWorld(); await noted(); const before = await noted({ attempt_count: 2, next_payment_attempt: SOON + 7 * DAY }, SOON);
  await fire(at(failedInvoice(), NOW)); assert(problem() === before, 'the old date came back');
  await fire(at(statusOf('active', 'past_due'), SOON + 60)); await fire(at(failedInvoice({ attempt_count: 2, next_payment_attempt: SOON + 7 * DAY }), SOON));
  isProblem(null, 'the note came back after the payment');
});
test('a failed try that Stripe delivers after the plan is over leaves no note', async () => {
  // A later plan would begin with a line about a payment of the old one.
  resetWorld(); await fire(at(ended(), SOON)); await fire(at(failedInvoice(), NOW)); isProblem(null, 'the note of a plan that is over');
  resetWorld(); await fire(at(statusOf('active', 'past_due'), SOON)); await fire(at(failedInvoice(), NOW)); isProblem(null, 'the note of a payment that is in');
});
test('the first payment in the checkout and a change of plan leave no note', async () => {
  // Stripe's own page tells them there and then.
  resetWorld(); await noted();
  for (const billing_reason of ['subscription_create', 'subscription_update', 'manual']) {
    resetWorld(); await fire(at(failedInvoice({ billing_reason }), NOW)); isProblem(null, billing_reason);
  }
});

// ── Runner ────────────────────────────────────────────────────────────────────
let passed = 0; const failures = [];
for (const t of tests) {
  try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; }
  catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); failures.push(t.name); }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(failures.length ? 1 : 0);
