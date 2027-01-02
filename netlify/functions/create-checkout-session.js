// The API version is pinned deliberately. On 13 October 2026 a deploy that
// touched only the test script in package.json invalidated Netlify's
// dependency cache; there was no lockfile, so `stripe` resolved to the newest
// release, 23.0.0, whose default API version had dropped `payment_method_types`
// from Checkout Sessions. Every upgrade returned a 500 for 54 days and nothing
// flagged it. Pinning here decouples what we send from whichever SDK the build
// happens to install, so the same class of failure cannot recur silently.
//
// 2026-09-30.endive is the default of stripe 23.0.0, the version in
// package-lock.json, and the version verified working in production on
// 6 December 2026. Change it only on purpose, and re-test checkout end to end
// against a live session afterwards.
const STRIPE_API_VERSION = '2026-09-30.endive';
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY, { apiVersion: STRIPE_API_VERSION });
const { isValidClientId } = require('./_ga4');
const { cancelPathFor } = require('./_checkout-return');
const { highestLivePlan, coversRequested, findLiveSubscription } = require('./_subscription-state');
const { keepOnePage } = require('./_open-checkout');
const admin = require('firebase-admin');
const { SORRY } = require('./_answers');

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

// Map price IDs to plan names (mirrors webhook.js)
const PLAN_BY_PRICE = {
  [process.env.STRIPE_PRICE_ID_PRO_MONTHLY]: 'pro',
  [process.env.STRIPE_PRICE_ID_PRO_YEARLY]:  'pro',
  [process.env.STRIPE_PRICE_ID_CLUB]:        'club'
};

// What can be bought. A setting that is missing is not a price.
const OUR_PRICES = [process.env.STRIPE_PRICE_ID_PRO_MONTHLY, process.env.STRIPE_PRICE_ID_PRO_YEARLY, process.env.STRIPE_PRICE_ID_CLUB].filter(Boolean);

// EUR value for each price — used by success.html to fire an accurate Meta Pixel Purchase event
const VALUE_BY_PRICE = {
  [process.env.STRIPE_PRICE_ID_PRO_MONTHLY]: 6,
  [process.env.STRIPE_PRICE_ID_PRO_YEARLY]:  49,
  [process.env.STRIPE_PRICE_ID_CLUB]:        99
};

// Billing interval per price. Needed because 'pro' alone cannot distinguish
// €6/month from €49/year, and a lifetime value worked out from the wrong one
// is off by a factor of twelve.
const INTERVAL_BY_PRICE = {
  [process.env.STRIPE_PRICE_ID_PRO_MONTHLY]: 'month',
  [process.env.STRIPE_PRICE_ID_PRO_YEARLY]:  'year',
  [process.env.STRIPE_PRICE_ID_CLUB]:        'year'
};

// Trial periods: Club = 7 days, Pro = 7 days
// Card required upfront for both. Stripe auto-charges on trial end.
// If user cancels before trial ends, no charge — customer.subscription.deleted fires and access is revoked.
const CLUB_TRIAL_DAYS = 7;
const PRO_TRIAL_DAYS  = 7;

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  // Verify Firebase ID token from Authorization header
  const authHeader = event.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!idToken) return { statusCode: 401, body: 'Unauthorized' };

  let decoded;
  try {
    decoded = await admin.auth().verifyIdToken(idToken);
  } catch {
    return { statusCode: 401, body: 'Invalid token' };
  }

  let priceId, gaClientId, analyticsConsent, returnTo;
  try { ({ priceId, gaClientId, analyticsConsent, returnTo } = JSON.parse(event.body || '{}')); } catch { return { statusCode: 400, body: 'Bad JSON' }; }
  if (!priceId) return { statusCode: 400, body: 'Missing priceId' };
  if (!OUR_PRICES.includes(priceId)) {
    return { statusCode: 400, body: JSON.stringify({ error: 'This plan is not available. Please reload the page and try again.' }) };
  }

  // Where Stripe sends someone who backs out: an enum, never a caller path.
  // See _checkout-return.js for why that distinction matters.
  const cancelPath = cancelPathFor(returnTo);

  // The caller's GA4 client id, so the sale can be attributed to the visit
  // that produced it when it is reported server-side at trial conversion.
  // Client-supplied and therefore validated before it goes anywhere near
  // Stripe metadata; anything unexpected is dropped rather than rejected,
  // because analytics must never be able to block a checkout.
  //
  // Only for someone who accepted analytics cookies. The yes travels with the
  // id, because the report is sent a week later and the webhook must know.
  const safeGaClientId = analyticsConsent === true && isValidClientId(gaClientId) ? gaClientId : '';

  const plan   = PLAN_BY_PRICE[priceId];
  const isClub = plan === 'club';
  const isPro  = plan === 'pro';
  const value  = VALUE_BY_PRICE[priceId] ?? 0;

  // All plans get a free trial. Card required upfront; no charge until trial ends.
  // If the user cancels before trial end: no charge, access revoked automatically via webhook.
  const trialDays = isClub ? CLUB_TRIAL_DAYS : isPro ? PRO_TRIAL_DAYS : 0;

  // ?trial=true tells success.html this is the start of a trial, so it reports a
  // trial start rather than revenue. `value` carries the real first charge that
  // will follow, and `interval` says how often it recurs.
  //
  // `value` used to be forced to 0 for trials, on the reasoning that no money
  // had changed hands. But isTrial is true for every plan this function will
  // sell, so it was always 0 — and success.html, needing a figure for Meta's
  // StartTrial, fell back to hardcoded constants. Those drifted: every Pro
  // trial was reported as €6, including the €49 annual one, and the lifetime
  // value multiplied each figure by twelve whether or not it was monthly, so a
  // €99/year Club trial was reported as €1,188. Passing the real numbers
  // through removes the need for any fallback.
  const planParam  = plan || 'pro';
  const isTrial    = trialDays > 0;
  const interval   = INTERVAL_BY_PRICE[priceId] || 'month';
  const successUrl = `${process.env.PUBLIC_URL}/success.html?session_id={CHECKOUT_SESSION_ID}&plan=${planParam}&value=${value}&interval=${interval}${isTrial ? '&trial=true' : ''}`;

  // Reuse the Stripe customer this account already has, instead of letting
  // Checkout mint a new one on every attempt.
  //
  // Stripe creates a fresh Customer for each session opened with
  // `customer_email`. On 27 July 2026 one coach went through checkout twice
  // and got two Customers with two subscriptions. The webhook linked the
  // account to whichever completed last — a trial that was cancelled on
  // 3 August, which downgraded them to free — while the other Customer went
  // on billing €6 a month. They paid €30 over five months with no Pro access,
  // and nothing surfaced it until a reconciliation report was written in
  // December. Passing `customer` when it is known keeps one account to one
  // Stripe Customer.
  //
  // Stripe rejects `customer` and `customer_email` together, so it is one or
  // the other, never both.
  let existingCustomerId = null;
  try {
    const snap = await db.collection('users').doc(decoded.uid).get();
    const stored = snap.exists ? snap.data().stripeCustomerId : null;
    if (typeof stored === 'string' && stored.startsWith('cus_')) existingCustomerId = stored;
  } catch (e) {
    // A Firestore hiccup must never block a sale. Falling through with no id
    // is exactly the behaviour this function had before.
    console.warn('[checkout] could not read stripeCustomerId:', e.message);
  }

  // ── Does this customer already have what they are trying to buy? ────────
  //
  // The client checks this too, but a client check is advice: this one is the
  // one that holds. Until #83 the email sign-in path skipped the client guard
  // entirely and an existing subscriber could create a second Checkout
  // session for a plan they were already paying for. Nobody was charged twice
  // — no customer has ever held two subscriptions — but nothing stopped it.
  //
  // Same plan or higher is refused. Pro wanting Club is allowed, because that
  // is the upgrade. See the note below on what that leaves behind.
  const requestedPlan = PLAN_BY_PRICE[priceId];
  if (existingCustomerId && requestedPlan) {
    let subs = null;
    try {
      subs = await stripe.subscriptions.list({
        customer: existingCustomerId,
        status: 'all',
        limit: 100,
      });
    } catch (e) {
      // Stripe unreachable on the read. Let the sale through: refusing would
      // block a genuine new customer from paying, the client-side check and
      // the _checkoutInFlight lock still stand, and a duplicate subscription
      // is recoverable where a lost sale is not.
      console.warn('[checkout] could not list subscriptions:', e.message);
    }

    const held = subs ? highestLivePlan(subs.data, PLAN_BY_PRICE) : null;
    if (held) {
      // A declined card is not fixed by buying something else. Whatever they
      // are asking for, the card comes first — otherwise an upgrade would
      // stack a second unpaid subscription on top of an unpaid one.
      if (held.status === 'past_due') {
        return {
          statusCode: 409,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ error: 'subscription_past_due', plan: held.plan, status: held.status }),
        };
      }

      if (coversRequested(held.plan, requestedPlan)) {
        return {
          statusCode: 409,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ error: 'already_subscribed', plan: held.plan, status: held.status }),
        };
      }

      // ── Pro → Club: switch the subscription, never open a second one ──────
      //
      // A new Checkout here would leave the customer paying for both plans:
      // nothing in this codebase cancels the old subscription, and cancelling
      // it afterwards is not an option either, because
      // customer.subscription.deleted sets the plan by customer, not by
      // subscription — it would strip Club from someone who had just bought
      // it. Stripe's hosted confirmation changes the price on the existing
      // subscription instead, showing the exact prorated amount first.
      //
      // Proration and what happens to a running trial are properties of the
      // portal CONFIGURATION, not of this call. See PRO_TO_CLUB.md.
      if (held.plan === 'pro' && requestedPlan === 'club') {
        const current = findLiveSubscription(subs.data, PLAN_BY_PRICE, 'pro');
        // Nothing below may fall through to creating a Checkout Session. That
        // fall-through is the double billing this whole branch exists to
        // prevent, so every failure here refuses instead.
        if (!current) {
          console.error('[checkout] holds pro but no single-item live subscription to switch');
          return {
            statusCode: 409,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: 'upgrade_unavailable', plan: 'pro' }),
          };
        }
        const returnUrl = `${process.env.PUBLIC_URL}/courtdraw-app.html?upgraded=1`;
        const portalParams = {
          customer: existingCustomerId,
          return_url: returnUrl,
          flow_data: {
            type: 'subscription_update_confirm',
            subscription_update_confirm: {
              subscription: current.id,
              items: [{ id: current.itemId, price: priceId, quantity: 1 }],
            },
            after_completion: { type: 'redirect', redirect: { return_url: returnUrl } },
          },
        };
        // An optional dedicated configuration, so enabling plan switching for
        // this flow does not also switch it on in the ordinary billing portal
        // that every customer uses to fix a card or cancel.
        if (process.env.STRIPE_PORTAL_UPGRADE_CONFIG_ID) {
          portalParams.configuration = process.env.STRIPE_PORTAL_UPGRADE_CONFIG_ID;
        }
        try {
          const portal = await stripe.billingPortal.sessions.create(portalParams);
          return {
            statusCode: 200,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: portal.url, flow: 'subscription_update' }),
          };
        } catch (e) {
          // Most likely the portal configuration does not allow switching to
          // the Club price yet. Refuse rather than sell a second subscription.
          console.error('[checkout] upgrade flow unavailable:', e.message);
          return {
            statusCode: 409,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: 'upgrade_unavailable', plan: 'pro' }),
          };
        }
      }
    }
  }

  const sessionParams = {
    // Was `payment_method_types`, which Stripe removed from Checkout Session
    // creation in API version 2026-09-30.endive (stripe-node 23.0.0). The
    // dependency is declared as ^23.0.0, so the first Netlify build after
    // that range was adopted started sending the removed parameter and every
    // checkout failed with a 500 — with no change to this file. Stripe's
    // replacement is `allowed_payment_method_types`; card-only is preserved
    // deliberately rather than falling back to the Dashboard defaults, so
    // this fix changes nothing a customer sees except that it works.
    allowed_payment_method_types: ['card'],
    mode: 'subscription',
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: successUrl,
    cancel_url:  `${process.env.PUBLIC_URL}${cancelPath}`,
    metadata: { userId: decoded.uid, priceId, gaClientId: safeGaClientId, gaConsent: safeGaClientId ? '1' : '' },
    // All plans: free trial. Card required upfront; no charge until trial ends.
    ...(trialDays > 0 ? { subscription_data: { trial_period_days: trialDays } } : {})
  };

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      ...sessionParams,
      ...(existingCustomerId ? { customer: existingCustomerId } : { customer_email: decoded.email }),
    });
  } catch (err) {
    // A stored id Stripe no longer recognises must not turn into a dead
    // checkout — that is a worse bug than the duplicate customers this
    // change exists to prevent. Retry once as if we had never known it, and
    // let the webhook write the new id. Only this one error is retried; any
    // other failure is reported, so a real problem is never masked by a
    // second attempt that fails the same way.
    const unknownCustomer = existingCustomerId && /no such customer/i.test(err.message || '');
    if (!unknownCustomer) {
      console.error('Stripe error:', err.message);
      return { statusCode: 500, body: JSON.stringify({ error: SORRY }) };
    }
    console.warn(`[checkout] Stripe does not recognise stored customer ${existingCustomerId}, retrying by email`);
    try {
      session = await stripe.checkout.sessions.create({
        ...sessionParams,
        customer_email: decoded.email,
      });
    } catch (retryErr) {
      console.error('Stripe error:', retryErr.message);
      return { statusCode: 500, body: JSON.stringify({ error: SORRY }) };
    }
  }

  // Bought a moment ago on another page, and Stripe has not told us yet.
  const bought = await keepOnePage(stripe, db, decoded.uid, session, PLAN_BY_PRICE);
  if (bought) {
    return {
      statusCode: 409,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        error: bought.status === 'past_due' ? 'subscription_past_due' : 'already_subscribed',
        plan: bought.plan, status: bought.status,
      }),
    };
  }

  return {
    statusCode: 200,
    body: JSON.stringify({ url: session.url })
  };
};
