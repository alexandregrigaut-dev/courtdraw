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

// Map price IDs to plan names (mirrors webhook.js)
const PLAN_BY_PRICE = {
  [process.env.STRIPE_PRICE_ID_PRO_MONTHLY]: 'pro',
  [process.env.STRIPE_PRICE_ID_PRO_YEARLY]:  'pro',
  [process.env.STRIPE_PRICE_ID_CLUB]:        'club'
};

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

  let priceId, gaClientId;
  try { ({ priceId, gaClientId } = JSON.parse(event.body || '{}')); } catch { return { statusCode: 400, body: 'Bad JSON' }; }
  if (!priceId) return { statusCode: 400, body: 'Missing priceId' };

  // The caller's GA4 client id, so the sale can be attributed to the visit
  // that produced it when it is reported server-side at trial conversion.
  // Client-supplied and therefore validated before it goes anywhere near
  // Stripe metadata; anything unexpected is dropped rather than rejected,
  // because analytics must never be able to block a checkout.
  const safeGaClientId = isValidClientId(gaClientId) ? gaClientId : '';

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

  let session;
  try {
    session = await stripe.checkout.sessions.create({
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
      customer_email: decoded.email,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url:  `${process.env.PUBLIC_URL}/#pricing`,
      metadata: { userId: decoded.uid, priceId, gaClientId: safeGaClientId },
      // All plans: free trial. Card required upfront; no charge until trial ends.
      ...(trialDays > 0 ? { subscription_data: { trial_period_days: trialDays } } : {})
    });
  } catch (err) {
    console.error('Stripe error:', err.message);
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }

  return {
    statusCode: 200,
    body: JSON.stringify({ url: session.url })
  };
};
