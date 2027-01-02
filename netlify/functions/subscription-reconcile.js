/**
 * subscription-reconcile.js — read-only. Does Stripe agree with Firestore
 * about who is paying?
 *
 * Nothing in this codebase ever checked. Access is granted when
 * checkout.session.completed arrives and revoked when
 * customer.subscription.deleted arrives, and if either webhook is missed,
 * mis-delivered or lands on a customer id that no user doc carries, the two
 * systems drift apart silently and permanently. On 6 December 2026 Stripe
 * showed 8 live subscriptions against 7 accounts on a paid plan, which is how
 * this came to be written: one person was paying and the app did not know.
 *
 * It reports drift in BOTH directions, because they fail differently:
 *
 *   payingWithoutAccess — a live Stripe subscription whose account is not on
 *     a paid plan, or has no account at all. Someone is being charged and
 *     denied what they are paying for. This is the one that loses customers.
 *
 *   accessWithoutPaying — an account on a paid plan with no live Stripe
 *     subscription behind it. Free Pro. Costs nothing in goodwill and is
 *     easy to leave running for years.
 *
 * IDS ONLY, NEVER EMAILS. The response returns Stripe subscription and
 * customer ids and Firebase uids, which are what you need to open the right
 * record in either console. It is a report that gets pasted around; it must
 * not carry anybody's mailbox. A test asserts the response contains no "@".
 *
 * Auth: header x-internal-secret ONLY. Never a query string — a secret in a
 * URL ends up in logs and browser history.
 *
 *   printf 'secret: '; read -rs S; echo; \
 *   curl -sS https://courtdraw.app/.netlify/functions/subscription-reconcile \
 *     -H "x-internal-secret: $S"; unset S
 */

const admin = require('firebase-admin');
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

// Pinned on purpose — see the note in create-checkout-session.js. An SDK
// upgrade must not be able to change the API version we speak.
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-09-30.endive' });
const { SORRY } = require('./_answers');

// A subscription in any of these states still entitles the customer to
// access. past_due and unpaid are deliberately included: nothing in this app
// downgrades on those, so the person still has Pro and Stripe is still trying
// to collect. Treating them as dead would report every failing renewal as
// drift and bury the real cases.
const LIVE_STATUSES = new Set(['active', 'trialing', 'past_due', 'unpaid', 'paused']);
const PAID_PLANS    = new Set(['pro', 'club']);

exports.handler = async (event) => {
  const secret   = process.env.INTERNAL_SECRET;
  const provided = (event.headers || {})['x-internal-secret'];
  if (!secret || provided !== secret) {
    return { statusCode: 401, body: 'Unauthorized' };
  }

  const payingWithoutAccess = [];
  const accessWithoutPaying = [];
  const counts = {
    stripeSubscriptionsScanned: 0,
    stripeLive: 0,
    firestoreAccountsScanned: 0,
    firestoreOnPaidPlan: 0,
    matched: 0,
  };

  try {
    // ── 1. Every live subscription Stripe knows about ────────────────────────
    const live = [];
    let startingAfter;
    do {
      const page = await stripe.subscriptions.list({
        status: 'all',
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      for (const sub of page.data) {
        counts.stripeSubscriptionsScanned++;
        if (LIVE_STATUSES.has(sub.status)) live.push(sub);
      }
      startingAfter = page.has_more && page.data.length
        ? page.data[page.data.length - 1].id
        : null;
    } while (startingAfter);

    counts.stripeLive = live.length;

    // ── 2. Stripe → Firestore ────────────────────────────────────────────────
    // Matched on stripeCustomerId, the same key webhook.js uses to grant
    // access. Matching on anything else would report drift the webhook cannot
    // actually see.
    const linkedUids = new Set();
    for (const sub of live) {
      const customerId = typeof sub.customer === 'string' ? sub.customer : (sub.customer && sub.customer.id);
      const snap = await db.collection('users')
        .where('stripeCustomerId', '==', customerId)
        .limit(1)
        .get();

      if (snap.empty) {
        payingWithoutAccess.push({
          subscription: sub.id,
          customer: customerId,
          status: sub.status,
          uid: null,
          plan: null,
          reason: 'no account carries this Stripe customer id',
        });
        continue;
      }

      const doc  = snap.docs[0];
      const plan = doc.data().plan || null;
      if (!PAID_PLANS.has(plan)) {
        payingWithoutAccess.push({
          subscription: sub.id,
          customer: customerId,
          status: sub.status,
          uid: doc.id,
          plan,
          reason: 'account exists but is not on a paid plan',
        });
      } else {
        linkedUids.add(doc.id);
        counts.matched++;
      }
    }

    // ── 3. Firestore → Stripe ────────────────────────────────────────────────
    // listUsers rather than a Firestore query: a `where(field, '!=', null)`
    // filter silently matches nothing on this data, and an empty result here
    // would read as "no drift" rather than "never looked".
    let pageToken;
    do {
      const result = await admin.auth().listUsers(1000, pageToken);
      pageToken = result.pageToken;

      for (const user of result.users) {
        counts.firestoreAccountsScanned++;
        let d = {};
        try {
          const snap = await db.collection('users').doc(user.uid).get();
          d = snap.exists ? snap.data() : {};
        } catch (e) {
          console.warn(`subscription-reconcile: read failed for ${user.uid}: ${e.message}`);
          continue;
        }
        const plan = d.plan || null;
        if (!PAID_PLANS.has(plan)) continue;

        counts.firestoreOnPaidPlan++;
        if (!linkedUids.has(user.uid)) {
          accessWithoutPaying.push({
            uid: user.uid,
            plan,
            stripeCustomerId: d.stripeCustomerId || null,
            reason: d.stripeCustomerId
              ? 'has a Stripe customer id but no live subscription'
              : 'on a paid plan with no Stripe customer id at all',
          });
        }
      }
    } while (pageToken);
  } catch (err) {
    console.error('subscription-reconcile failed:', err.message);
    return { statusCode: 500, body: JSON.stringify({ error: SORRY }) };
  }

  const report = {
    generatedAt: new Date().toISOString(),
    inSync: payingWithoutAccess.length === 0 && accessWithoutPaying.length === 0,
    counts,
    payingWithoutAccess,
    accessWithoutPaying,
  };
  return { statusCode: 200, body: JSON.stringify(report, null, 2) };
};
