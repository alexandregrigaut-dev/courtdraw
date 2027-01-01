// Pinned on purpose — see the note in create-checkout-session.js. An SDK
// upgrade must not be able to change the API version we speak.
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-09-30.endive' });
const admin = require('firebase-admin');
const { sendGa4Event } = require('./_ga4');
const { recordEmailFailure } = require('./_email-budget');
const { highestLivePlan, isEnding } = require('./_subscription-state');
const { linkCustomer, reportSecondSubscription } = require('./_two-subscriptions');
const { formatMoney, formatDate, trialFacts, yearlyFacts } = require('./_trial-facts');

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

// Map Stripe price IDs to CourtDraw plan names
const PLAN_BY_PRICE = {
  [process.env.STRIPE_PRICE_ID_PRO_MONTHLY]: 'pro',
  [process.env.STRIPE_PRICE_ID_PRO_YEARLY]:  'pro',
  [process.env.STRIPE_PRICE_ID_CLUB]:        'club'
};

// Which retry attempts get a "payment failed" notice.
//
// Stripe is configured to retry a failed card 8 times over 60 days. Mailing on
// every attempt from the second onward meant seven near-identical notices in
// two months, which is how a coach with a recoverable dead card stops reading
// them. Two notices plus the final warning carry the same information across
// the same window.
//
// Attempt 1 replaced attempt 2 on 23 December 2026. Before that nobody heard
// anything until the second failure, and with Stripe's own failed-payment
// emails switched off that meant days of silence after a card declined —
// exactly when it is easiest to fix. Attempt 2 was dropped rather than added
// to: under Smart Retries the first two attempts fall within a few days of
// each other, so keeping both would put two near-identical mails in one week
// and carry no information the first did not.
//
// The final warning is deliberately not listed here: it is keyed on Stripe
// having stopped retrying, not on a number in this file, so shortening the
// schedule in the dashboard cannot silence it. If the schedule is ever cut
// below 5 attempts, the attempt that falls outside this set simply never
// happens and the sequence degrades to one notice plus the final.
const DUNNING_NOTICE_ATTEMPTS = new Set([1, 5]);

// Generate a 6-char alphanumeric club join code (no ambiguous chars)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateClubCode() {
  return Array.from({ length: 6 }, () =>
    CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  ).join('');
}

// Returns true when send-email accepted the mail, false otherwise. It never
// throws, and that is deliberate rather than lazy.
//
// This used to await the fetch and ignore the result, so a rejected payment
// confirmation or trial notice vanished without trace. But throwing is the
// wrong correction here: the trial-conversion branch sends the mail and then
// reports the purchase to GA4, and it is guarded by `trialConverted` so a
// Stripe redelivery does nothing. Throwing on a failed email would therefore
// skip the revenue report AND make the retry a no-op — losing the record of a
// sale because an email bounced. The send is reported and recorded instead,
// and the caller carries on.
// Is this invoice the first real charge after a trial, rather than an
// ordinary renewal?
//
// It cannot be read off billing_reason: Stripe marks both 'subscription_cycle'.
//
// The fact to use is that on a subscription_cycle invoice the TOP-LEVEL period
// describes the period that has just ENDED — not the one being paid for, which
// is on the line item. So the first charge after a trial has
// period_END === trial_end.
//
// This was written the other way round and shipped in #78, comparing
// period_start. That is wrong twice over, and the live data says so:
//   in_1UNowN  A's 1st charge  period_end === trial_end   → missed
//   in_1UZ3iX  A's 2nd charge  period_start === trial_end → false positive
//   in_1UpUpJ  B's 1st charge  period_end === trial_end   → missed
// Every genuine post-trial charge was classified as a renewal, and every
// SECOND payment — whose period starts exactly where the trial ended — was
// classified as a trial ending. Across 38 live subscription_cycle invoices on
// subscriptions that had a trial: 22 of 22 first charges match on period_end
// and none on period_start; 9 of 16 later renewals match on period_start.
//
// Only called for a first attempt, so the extra API call never lands on the
// common path. Any failure falls back to the ordinary renewal wording, which
// is wrong only in tone and never leaves someone unmailed.
// Everything a Club account needs in order to exist: a stable club id, the
// club document and the 6-char join code coaches use.
//
// Idempotent, and it has to be. Stripe explicitly re-delivers events on retry,
// and regenerating the code would invalidate one already shared with a club's
// coaching staff. Extracted from checkout.session.completed so a Pro who
// upgrades to Club through the subscription-update flow — where there is no
// checkout session at all — gets exactly the same thing.
async function provisionClub(userId) {
  const clubId   = 'club_' + userId;
  const clubRef  = db.collection('clubs').doc(clubId);
  const clubSnap = await clubRef.get();
  if (!clubSnap.exists) {
    await clubRef.set({
      ownerId:   userId,
      clubCode:  generateClubCode(),
      createdAt: new Date().toISOString(),
    });
  }
  return clubId;
}

function subscriptionOf(invoice) {
  return (invoice.parent
          && invoice.parent.subscription_details
          && invoice.parent.subscription_details.subscription)
      || invoice.subscription
      || null;
}

// ── A failed renewal, for the line in the app ────────────────────────────────
// users/{uid}.paymentProblem = { sub, since, nextTry } from the first failed try
// until the payment is in or the plan is over, then null. Only the coach's own
// app reads it. paymentEventAt is when the newest of these events happened: Stripe
// can deliver an old one again, and that must not bring the note back.
const happenedAt = e => e.created || Math.floor(Date.now() / 1000);
const isoOf = s => (s ? new Date(s * 1000).toISOString() : null);

function paymentFailedNote(stripeEvent, userData) {
  const invoice = stripeEvent.data.object, sub = subscriptionOf(invoice), when = happenedAt(stripeEvent);
  // Renewals only: in the checkout and for a change of plan Stripe's page says it.
  if (invoice.billing_reason !== 'subscription_cycle' || !sub || when < userData.paymentEventAt) return null;
  const known = userData.paymentProblem && userData.paymentProblem.sub === sub ? userData.paymentProblem.since : null;
  return {
    paymentProblem: { sub, since: known || isoOf(when), nextTry: isoOf(invoice.next_payment_attempt) },
    paymentEventAt: when,
  };
}

function paymentSettledNote(stripeEvent, userData) {
  const problem = userData.paymentProblem, when = happenedAt(stripeEvent);
  if (when < userData.paymentEventAt || (problem && problem.sub !== stripeEvent.data.object.id)) return {};
  return { paymentProblem: null, paymentEventAt: when };
}

async function isFirstChargeAfterTrial(invoice) {
  const subId = subscriptionOf(invoice);
  if (!subId || typeof subId !== 'string') return false;
  try {
    const sub = await stripe.subscriptions.retrieve(subId);
    return Boolean(sub && sub.trial_end) && sub.trial_end === invoice.period_end;
  } catch (e) {
    console.warn(`[dunning] could not read ${subId} to classify the failure: ${e.message}`);
    return false;
  }
}

async function sendEmail(template, email, templateData) {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.INTERNAL_SECRET) headers['x-internal-secret'] = process.env.INTERNAL_SECRET;

  let res;
  try {
    res = await fetch(`${process.env.PUBLIC_URL}/.netlify/functions/send-email`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ template, email, ...(templateData ? { templateData } : {}) })
    });
  } catch (e) {
    console.error(`[email] ${template} could not be sent: ${e.message}`);
    await recordEmailFailure(db, template, 'network');
    return false;
  }

  if (!res.ok) {
    let detail = '';
    try { detail = (await res.text()).slice(0, 200); } catch { /* body is optional */ }
    console.error(`[email] ${template} rejected with ${res.status}: ${detail}`);
    await recordEmailFailure(db, template, res.status);
    return false;
  }
  return true;
}

// The address to write to, for an account that may not have one.
//
// Only registerUser ever wrote users/{uid}.email, so accounts created by a
// first Google sign-in had none: every notice below was skipped for them,
// silently, because there was nothing to send to. Stripe knows the address
// that paid, so fall back to it. It is used, not stored: people pay with a
// different address than they sign in with, and the account's own is filled in
// at their next Google sign-in.
async function resolveUserEmail(userData, customerId) {
  if (userData && userData.email) return userData.email;
  if (!customerId) return null;
  try {
    const customer = await stripe.customers.retrieve(customerId);
    // A deleted customer still resolves, with no address on it.
    const email = (customer && !customer.deleted && customer.email) || null;
    return email;
  } catch (e) {
    console.warn('Could not read the customer email from Stripe:', e.message);
    return null;
  }
}

function planLabel(plan) {
  return plan === 'club' ? 'Club' : 'Pro';
}

// The day a plan ends, for the app. Null when Stripe names none.
const endOf = sub => {
  const at = sub.cancel_at || sub.current_period_end || sub.trial_end;
  return at ? new Date(at * 1000).toISOString() : null;
};

exports.handler = async (event) => {
  const sig = event.headers['stripe-signature'];
  let stripeEvent;

  try {
    stripeEvent = stripe.webhooks.constructEvent(
      event.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    return { statusCode: 400, body: `Webhook Error: ${err.message}` };
  }

  // ── checkout.session.completed ──────────────────────────────────────────────
  // Fires when user completes the Stripe checkout form — including for trials
  // (where payment_status = 'no_payment_required'). We grant plan access here
  // regardless of whether a charge was collected, so trial users get immediate
  // Club access. The subscription stays in 'trialing' state in Stripe.
  if (stripeEvent.type === 'checkout.session.completed') {
    const session = stripeEvent.data.object;
    const plan = PLAN_BY_PRICE[session.metadata.priceId];
    const userId = session.metadata.userId;
    // Reject unknown price IDs rather than silently granting access
    if (!plan || !userId) {
      console.error('Webhook: unknown priceId or missing userId', session.metadata);
      return { statusCode: 200, body: JSON.stringify({ received: true }) };
    }


    const update = {
      plan,
      stripeCustomerId: session.customer,
      subscribedAt: new Date().toISOString()
    };

    // Kept so the sale can be reported to GA4 against the right visitor seven
    // days from now, when the trial converts and no browser is involved.
    // Only with a yes to analytics cookies, and always written, so that a no at
    // this checkout replaces a yes from an earlier one.
    update.gaConsent  = session.metadata.gaConsent === '1' && !!session.metadata.gaClientId;
    update.gaClientId = update.gaConsent ? session.metadata.gaClientId : null;

    // Whether this was a trial is the subscription's business, not the session's.
    //
    // This used to be gated on `session.payment_status === 'no_payment_required'`,
    // an inference about the session. Across 37 completed checkouts the branch
    // below never ran once — trialStartedAt was absent on every user doc — while
    // 19 of those same subscriptions later fired trialing → active. The trials
    // were real; the inference about them was not. `sub.trial_end` is the
    // authoritative answer, so ask for it directly.
    //
    // The cost of being wrong here is invisible: the in-app trial banner is
    // gated on isTrialing && trialEndsAt, so every one of those 37 coaches
    // reached the end of a trial with no warning and no stated amount.
    // Also decides which welcome email goes out below. While this was inferred
    // from payment_status it was false for every one of those 37 checkouts, so
    // coaches starting a free trial were emailed "payment confirmed".
    let isTrial = false, facts;
    let trialDiag = { at: null, wrote: false, reason: 'no session.subscription' };
    if (session.subscription) {
      try {
        const sub = await stripe.subscriptions.retrieve(session.subscription);
        trialDiag = {
          at: new Date().toISOString(),
          wrote: false,
          reason: 'subscription carries no trial_end',
          subStatus: sub.status || null,
          paymentStatus: session.payment_status || null,
        };
        if (sub.trial_end) {
          update.isTrialing      = true;
          update.planEndsAt      = null;   // one they cancelled before is over
          update.trialEndsAt     = new Date(sub.trial_end * 1000).toISOString();
          update.trialStartedAt  = new Date().toISOString();
          isTrial = true;
          facts   = trialFacts(sub);
          trialDiag.wrote  = true;
          trialDiag.reason = 'trial fields written';
          // Record the actual amount and currency so the in-app trial notice can
          // state what will be charged rather than guessing. Checkout bills in
          // five currencies, so assuming euros would show a US customer a figure
          // they will never be charged — worse than showing no figure at all.
          const price = sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].price;
          if (price && typeof price.unit_amount === 'number') {
            update.trialAmount   = price.unit_amount;                 // minor units
            update.trialCurrency = (price.currency || '').toUpperCase();
          }
        }
      } catch (e) {
        // Non-fatal: trial info is nice-to-have, not required for access
        console.error('Could not retrieve subscription for trial info:', e.message);
        trialDiag = {
          at: new Date().toISOString(),
          wrote: false,
          reason: `subscriptions.retrieve failed: ${e.message}`,
          paymentStatus: session.payment_status || null,
        };
      }
    }

    // Record why the trial fields were or were not written. Netlify keeps
    // function logs for 24 hours and checkouts arrive about once a day, so a
    // log line is gone before anyone thinks to look. This survives.
    try {
      await db.collection('diagnostics').doc('trialCapture').set(trialDiag);
    } catch (e) {
      console.error('Could not record trial capture diagnostics:', e.message);
    }

    // Club plan: create the club document, assign a stable clubId, generate a join code.
    // Guarded by clubSnap.exists so a duplicate webhook delivery (Stripe explicitly
    // allows re-delivery of the same event on retry) can't silently regenerate the
    // code and invalidate one already shared with the club's coaching staff.
    if (plan === 'club') {
      update.clubId = await provisionClub(userId);
    }

    const customers = await linkCustomer(db, userId, update);

    // Send appropriate email based on plan and trial status.
    // `customer_email` is what we prefilled, and empty for a coach Stripe knows
    // already; `customer_details` has the address in both cases.
    const email = (session.customer_details && session.customer_details.email) || session.customer_email
      || await resolveUserEmail((await db.collection('users').doc(userId).get()).data(), session.customer);
    if (plan === 'club') {
      await sendEmail(isTrial ? 'clubTrialStarted' : 'clubWelcome', email, isTrial ? { facts } : undefined);
    } else if (plan === 'pro') {
      await sendEmail(isTrial ? 'proTrialStarted' : 'paymentConfirmed', email, isTrial ? { facts } : undefined);
    }

    await reportSecondSubscription(stripe, db, userId, session, customers);
  }

  // ── customer.subscription.trial_will_end ───────────────────────────────────
  // Fires 3 days before trial_end. This exists because Stripe's own trial
  // reminder is fixed at 7 days before the trial ends and our trial IS 7 days,
  // so that reminder lands on signup day and warns nobody. Every failed payment
  // on record was a first charge after a trial, and 92% of the money lost was
  // the annual Club charge arriving unannounced — this is the warning that
  // actually arrives in time to do something about it.
  if (stripeEvent.type === 'customer.subscription.trial_will_end') {
    const sub = stripeEvent.data.object;

    // Already cancelled — no charge is coming, so warning about one would be
    // both wrong and alarming.
    if (isEnding(sub)) {
      // The app has a line about the charge too. This tells it, also for
      // somebody who cancelled before the app was told at the time.
      const ending = await db.collection('users').where('stripeCustomerId', '==', sub.customer).limit(1).get();
      if (!ending.empty) await ending.docs[0].ref.update({ planEndsAt: endOf(sub) });
      return { statusCode: 200, body: JSON.stringify({ received: true, skipped: 'cancelling' }) };
    }

    const snap = await db.collection('users')
      .where('stripeCustomerId', '==', sub.customer)
      .limit(1)
      .get();

    if (!snap.empty && sub.trial_end) {
      const userData = snap.docs[0].data();
      const userEmail = await resolveUserEmail(userData, sub.customer);

      // Stripe explicitly re-delivers events on retry. Keying the guard on this
      // trial's end date rather than a bare boolean means a re-delivery is
      // skipped while a genuinely new trial later still gets its warning.
      const alreadySent = userData.trialWillEndSentFor === sub.trial_end;

      if (userEmail && !alreadySent) {
        const planName = planLabel(userData.plan || 'pro');
        const endDate  = formatDate(sub.trial_end);

        // Read the real price off the subscription rather than assuming it.
        const price = sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].price;
        const amountText = price ? formatMoney(price.unit_amount, price.currency) : '';

        // Key order matters: send-email spreads templateData positionally.
        await sendEmail('trialEndingSoon', userEmail, { endDate, amountText, planName });
        await snap.docs[0].ref.update({ trialWillEndSentFor: sub.trial_end });
      }
    }
  }

  // ── customer.subscription.updated ──────────────────────────────────────────
  if (stripeEvent.type === 'customer.subscription.updated') {
    const sub  = stripeEvent.data.object;
    const prev = stripeEvent.data.previous_attributes || {};

    // 1. Trial converted to paid subscription (trialing → active) — any plan.
    //    This is the moment money is actually taken, and the only one: every
    //    plan is sold as a trial, so nothing is charged at checkout. It happens
    //    with no browser open, which is why the sale is reported to GA4 from
    //    here rather than from success.html.
    if (sub.status === 'active' && prev.status === 'trialing') {
      const customerId = sub.customer;
      const snap = await db.collection('users')
        .where('stripeCustomerId', '==', customerId)
        .limit(1)
        .get();
      if (!snap.empty) {
        const userData  = snap.docs[0].data();
        const userPlan  = userData.plan || 'pro';
        const userEmail = await resolveUserEmail(userData, customerId);

        // Stripe re-delivers events on retry. Without this guard a redelivery
        // sends the "your trial converted" email a second time and counts the
        // same sale twice in GA4.
        // The end of the trial is kept, not a bare yes: a coach who comes back
        // later has a second trial, and that one counts too. Accounts from
        // before this have only the moment the last trial was handled.
        const alreadyHandled = sub.trial_end && userData.trialConvertedFor
          ? userData.trialConvertedFor === sub.trial_end
          : userData.trialConverted === true && !(Date.parse(userData.trialConvertedAt) < (sub.trial_end - 86400) * 1000);

        if (!alreadyHandled) {
          await snap.docs[0].ref.update({
            isTrialing:        false,
            trialConverted:    true,
            trialConvertedAt:  new Date().toISOString(),
            ...(sub.trial_end ? { trialConvertedFor: sub.trial_end } : {}),
          });
          if (userEmail) {
            // Send plan-appropriate "trial converted" email
            // (the plan that is paid for now: it may have changed in this same event)
            const paid = sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].price;
            const template = ((paid && PLAN_BY_PRICE[paid.id]) || userPlan) === 'club' ? 'clubTrialConverted' : 'proTrialConverted';
            await sendEmail(template, userEmail, { facts: trialFacts(sub) });
          }

          // Report the sale to GA4. Read the real figure off the subscription
          // rather than assuming a price: checkout bills in five currencies and
          // the plan may have changed since the trial began. Never allowed to
          // throw — an analytics failure must not cost someone their access.
          try {
            const price = sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].price;
            const amount = price && typeof price.unit_amount === 'number' ? price.unit_amount / 100 : 0;
            const currency = (price && price.currency ? price.currency : 'eur').toUpperCase();
            // No yes to analytics cookies, no report. That covers every trial from
            // before the question was asked.
            if (userData.gaConsent === true) await sendGa4Event(userData.gaClientId, 'purchase', {
              // Stripe's subscription id makes this idempotent on GA4's side
              // too, in case a redelivery ever slips past the guard above.
              transaction_id: sub.id,
              value: amount,
              currency,
              items: [{
                item_id:   userPlan,
                item_name: userPlan === 'club' ? 'Club Plan' : 'Pro Plan',
                price:     amount,
                quantity:  1,
              }],
            }, db);
          } catch (e) {
            console.error('[webhook] GA4 purchase report failed:', e.message);
          }
        }
      }
    }

    // 3. The plan on an existing subscription changed (Pro → Club).
    //    An upgrade no longer opens a second Checkout — create-checkout-session
    //    sends a Pro subscriber to Stripe's hosted confirmation for a
    //    subscription update instead, so there is no checkout.session.completed
    //    to grant Club. This is that grant, and it has to hand over everything
    //    a new Club checkout hands over, the club document and join code
    //    included, or an upgraded club has no code to invite anyone with.
    if (prev.items) {
      const item    = sub.items && sub.items.data && sub.items.data[0];
      const price   = item && item.price;
      const newPlan = price && PLAN_BY_PRICE[price.id];

      // Only a switch that actually took effect grants anything. Someone who
      // backs out of the confirmation produces no event at all; someone whose
      // prorated payment fails leaves the subscription past_due or incomplete,
      // and must be granted nothing until it clears.
      const inGoodStanding = sub.status === 'active' || sub.status === 'trialing';

      if (newPlan && inGoodStanding) {
        const snap = await db.collection('users')
          .where('stripeCustomerId', '==', sub.customer)
          .limit(1)
          .get();
        if (!snap.empty) {
          const userDoc  = snap.docs[0];
          const userData = userDoc.data();

          // Idempotent: a re-delivered event must not re-send the welcome mail
          // or touch a club code that has already been shared.
          if (userData.plan !== newPlan) {
            const update = { plan: newPlan, planChangedAt: new Date().toISOString() };
            if (newPlan === 'club') update.clubId = await provisionClub(userDoc.id);

            // The in-app trial notice states what is about to be charged. After
            // a switch the stored figure is the old plan's — it would promise
            // €49 to someone about to be charged €99. A trial that continues
            // through the switch keeps its end date; Stripe decides that, and
            // trial_end here is its answer.
            if (sub.status === 'trialing' && sub.trial_end) {
              update.isTrialing  = true;
              update.trialEndsAt = new Date(sub.trial_end * 1000).toISOString();
              if (typeof price.unit_amount === 'number') {
                update.trialAmount   = price.unit_amount;
                update.trialCurrency = (price.currency || '').toUpperCase();
              }
            }

            await userDoc.ref.update(update);

            const clubEmail = newPlan === 'club'
              ? await resolveUserEmail(userData, sub.customer)
              : null;
            if (clubEmail) {
              if (sub.status === 'trialing') await sendEmail('clubTrialStarted', clubEmail, { facts: trialFacts(sub, { changed: true }) });
              else await sendEmail('clubWelcome', clubEmail);
            }
          }
        }
      }
    }

    // 5. From monthly to yearly (change-to-yearly.js). Stripe puts the new price on
    //    only when the payment is in. The 14 days to withdraw count from here, so
    //    the day and what was paid are written down for withdraw.js.
    const now = sub.items && sub.items.data && sub.items.data[0], before = prev.items && prev.items.data && prev.items.data[0];
    if (sub.status === 'active' && before && before.price && before.price.id === process.env.STRIPE_PRICE_ID_PRO_MONTHLY
      && now && now.price && now.price.id === process.env.STRIPE_PRICE_ID_PRO_YEARLY) {
      const snap = await db.collection('users').where('stripeCustomerId', '==', sub.customer).limit(1).get();
      const since = new Date((now.current_period_start || stripeEvent.created) * 1000).toISOString();
      if (!snap.empty && snap.docs[0].data().yearlySince !== since) {   // told twice: one email
        const userData = snap.docs[0].data();
        // No answer from Stripe is an error here: it sends the event again, and then
        // the amount is known. Nothing is written down or said before that.
        const invoice = await stripe.invoices.retrieve(sub.latest_invoice);
        const paid = invoice.status === 'paid', facts = yearlyFacts(sub, since, invoice);
        await snap.docs[0].ref.update({ yearlySince: since, yearlyPaid: paid ? facts.paid : null });
        if (!paid) console.error(`[yearly] ${sub.id}: the invoice is ${invoice.status}, no email`);
        const userEmail = paid && await resolveUserEmail(userData, sub.customer);
        if (userEmail) await sendEmail('yearlyStarted', userEmail, { facts });
      }
    }

    // 4. A payment that had failed is in.
    if (sub.status === 'active' && (prev.status === 'past_due' || prev.status === 'unpaid')) {
      const snap = await db.collection('users').where('stripeCustomerId', '==', sub.customer).limit(1).get();
      const note = snap.empty ? {} : paymentSettledNote(stripeEvent, snap.docs[0].data());
      if (Object.keys(note).length) await snap.docs[0].ref.update(note);
    }

    // 2. User cancelled via billing portal, or took the cancellation back.
    //    Works for both paying subscribers and trial users (trial will end at trial_end).
    //    `prev` holds only what this event changed, so this is how it was before.
    //    Two events for one cancellation (the date, then the flag) count once.
    const wasEnding = isEnding({ ...sub, ...prev });
    if (isEnding(sub) !== wasEnding) {
      const customerId = sub.customer;
      const snap = await db.collection('users')
        .where('stripeCustomerId', '==', customerId)
        .limit(1)
        .get();
      if (!snap.empty) {
        const userData  = snap.docs[0].data();
        const endTs     = sub.cancel_at || sub.current_period_end || sub.trial_end;
        // Stripe can deliver an event twice. `canceled_at` is the moment they
        // asked, so a second cancellation later has another one.
        const asked     = `${sub.id}:${sub.canceled_at || endTs}`;
        const userEmail = isEnding(sub) && userData.cancellationSentFor !== asked
          ? await resolveUserEmail(userData, customerId) : null;
        await snap.docs[0].ref.update({ planEndsAt: isEnding(sub) ? endOf(sub) : null });
        if (userEmail) {
          const endDate = endTs
            ? new Date(endTs * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
            : 'the end of your billing period';
          const plan = userData.plan || 'pro';
          await sendEmail('cancellationScheduled', userEmail, { endDate, plan });
          await snap.docs[0].ref.update({ cancellationSentFor: asked });
        }
      }
    }
  }

  // ── customer.subscription.deleted ──────────────────────────────────────────
  // Fires when a subscription ends — whether by cancellation, payment failure
  // exhaustion, or trial ending without a successful charge. Always revoke access.
  if (stripeEvent.type === 'customer.subscription.deleted') {
    const sub = stripeEvent.data.object;
    const customerId = sub.customer;
    const snap = await db.collection('users')
      .where('stripeCustomerId', '==', customerId)
      .limit(1)
      .get();
    if (!snap.empty) {
      const userDoc = snap.docs[0];
      // Captured before the update below, which sets plan to 'free'.
      const userData = userDoc.data();

      // One subscription ending is not the same as having none. A customer can
      // hold more than one, and this handler keys off the CUSTOMER, not the
      // subscription: it used to set plan 'free' whichever subscription had
      // ended. A Pro that lapses days after that customer upgraded to Club
      // would therefore take their Club access away.
      let remaining = null;
      try {
        const subs = await stripe.subscriptions.list({
          customer: customerId,
          status: 'all',
          limit: 100,
        });
        // The ended one is excluded by id rather than trusted to have been
        // reported as dead already: this read can race the deletion.
        remaining = highestLivePlan(
          subs.data.filter(s => s && s.id !== sub.id), PLAN_BY_PRICE);
      } catch (e) {
        // Stripe could not be read. Every guess available here is wrong in one
        // direction or the other — strip a paying customer's access, or leave
        // a cancelled one with it — so make none. A non-2xx makes Stripe
        // re-deliver this event, which is the only safe outcome.
        console.error('[webhook] subscription.deleted: could not read subscriptions:', e.message);
        return {
          statusCode: 500,
          body: JSON.stringify({ error: 'subscription_state_unreadable' }),
        };
      }

      if (remaining) {
        // They still pay for something. Keep the best plan they hold, and send
        // nothing: this is not a goodbye, and a cancellation mail here would
        // tell a current subscriber their account had ended.
        const update = paymentSettledNote(stripeEvent, userData);
        if (userData.plan !== remaining.plan) {
          Object.assign(update, { plan: remaining.plan, planChangedAt: new Date().toISOString() });
        }
        if (Object.keys(update).length) await userDoc.ref.update(update);
        console.log(`[webhook] ${sub.id} ended; customer keeps ${remaining.plan}`);
        return {
          statusCode: 200,
          body: JSON.stringify({ received: true, kept: remaining.plan }),
        };
      }

      await userDoc.ref.update({
        plan:        'free',
        isTrialing:  false,
        planEndsAt:  null,
        cancelledAt: new Date().toISOString(),
        ...paymentSettledNote(stripeEvent, userData),
      });
      const userEmail = await resolveUserEmail(userData, sub.customer);
      if (userEmail) {
        // A subscription Stripe ended itself because the card kept failing is
        // not a goodbye. That coach most likely still wants the product and
        // has a dead card, so sending the same "sorry to see you go" mail is
        // how recoverable revenue gets written off. Read off Stripe's own
        // stated reason; anything else (including a missing reason) keeps the
        // existing voluntary mail, so an unknown reason cannot regress.
        const reason = (sub.cancellation_details && sub.cancellation_details.reason) || null;
        const involuntary = reason === 'payment_failed' || reason === 'payment_disputed';
        if (involuntary) {
          // planLabel reads the plan captured before the downgrade above.
          await sendEmail('reactivateAfterFailure', userEmail, { planName: planLabel(userData.plan) });
        } else {
          await sendEmail('cancellation', userEmail);
        }
      }
    }
  }

  // ── invoice.payment_failed ──────────────────────────────────────────────────
  // For the very first invoice of a new subscription, checkout.session.completed
  // is the authoritative success/failure signal. Stripe may fire
  // invoice.payment_failed transiently (e.g. during 3D Secure, bank verification)
  // before checkout.session.completed confirms the payment succeeded.
  // Sending an alert here would give a false "payment failed" email even
  // when checkout completed successfully — which is exactly what happened.
  // Only alert for recurring billing failures — but from the FIRST one, not
  // the second. This also covers the trial → paid conversion failure: the
  // first post-trial invoice has billing_reason 'subscription_cycle' (not
  // 'subscription_create'), so it passes the isFirstInvoice check and follows
  // the retry/alert path. That shared billing_reason is also why the trial
  // case cannot be told apart by billing_reason alone — see
  // isFirstChargeAfterTrial below.
  //
  // Smart Retries makes up to 8 attempts over 60 days. Every one of them used
  // to fire the identical mail, so the final notice — the one before the
  // subscription is cancelled, when someone is most willing to go and find
  // their card — read exactly like the first. It now escalates, and only the
  // attempts in DUNNING_NOTICE_ATTEMPTS are mailed at all.
  if (stripeEvent.type === 'invoice.payment_failed') {
    const invoice = stripeEvent.data.object;
    const isFirstInvoice = invoice.billing_reason === 'subscription_create';
    const attemptCount   = invoice.attempt_count || 1;

    // A change of plan that was not paid (change-to-yearly.js): Stripe does not try
    // again, and the old plan simply goes on. Nobody is told that Pro will end.
    const onlyAChange = invoice.billing_reason === 'subscription_update' && !invoice.next_payment_attempt && subscriptionOf(invoice)
      && (await stripe.subscriptions.retrieve(subscriptionOf(invoice))).status === 'active';

    if (!isFirstInvoice && !onlyAChange) {
      // Stripe states whether it intends to try again. Keying the final notice
      // on next_payment_attempt being empty, rather than on a hardcoded attempt
      // number, means the retry schedule can be changed in the dashboard
      // without this sending "last attempt" too early or never sending it.
      const retryTs = invoice.next_payment_attempt || null;

      // 'final' outranks everything: Stripe has stopped trying and that is the
      // mail that matters most. Otherwise a first failure gets the friendly
      // opener, in one of two flavours, and later attempts get the escalating
      // notice that already existed.
      let stage;
      if (!retryTs) {
        stage = 'final';
      } else if (attemptCount === 1) {
        stage = (await isFirstChargeAfterTrial(invoice)) ? 'firstTrial' : 'first';
      } else {
        stage = 'notice';
      }

      const snap = await db.collection('users')
        .where('stripeCustomerId', '==', invoice.customer)
        .limit(1)
        .get();

      const userDoc  = snap.empty ? null : snap.docs[0];
      const userData = userDoc ? userDoc.data() : {};

      // Every try, also those without a mail: the line in the app names the next one.
      const note = userDoc && paymentFailedNote(stripeEvent, userData);
      if (note) await userDoc.ref.update(note);

      // Prefer the account's own address. Every other handler here mails the
      // user record, and the two can differ when checkout was completed with a
      // different address than the account was opened with.
      const email = userData.email || invoice.customer_email;

      // Dedupe on the attempt, not the invoice: Stripe re-delivers events, but
      // a genuinely later attempt on the same invoice must still escalate.
      // A customer with no matching account (nothing to write to) keeps the
      // old behaviour of no dedupe at all rather than losing the warning.
      const sentKey     = `${invoice.id || 'unknown'}:${stage}:${attemptCount}`;
      const alreadySent = userData.dunningSentFor === sentKey;

      // A middle attempt nobody needs to hear about. The final warning is
      // exempt: stage is already keyed on Stripe having given up.
      const worthSending = stage === 'final' || DUNNING_NOTICE_ATTEMPTS.has(attemptCount);

      if (worthSending && email && !alreadySent) {
        const planName   = planLabel(userData.plan);
        const amountText = formatMoney(invoice.amount_due, invoice.currency);

        // Key order matters: send-email spreads templateData positionally.
        const TEMPLATE_BY_STAGE = {
          final:      'paymentFailedFinal',
          first:      'paymentFailedFirst',
          firstTrial: 'trialPaymentFailedFirst',
          notice:     'paymentFailed',
        };
        if (stage === 'final') {
          await sendEmail('paymentFailedFinal', email, { planName, amountText });
        } else {
          await sendEmail(TEMPLATE_BY_STAGE[stage], email, { planName, amountText, retryDate: formatDate(retryTs) });
        }
        if (userDoc) await userDoc.ref.update({ dunningSentFor: sentKey });
      }
    }
  }

  return { statusCode: 200, body: JSON.stringify({ received: true }) };
};
