// What a Stripe customer already holds, and whether that covers what they are
// asking to buy.
// Import with: const { highestLivePlan, coversRequested } = require('./_subscription-state');
//
// Why this exists
// ---------------
// #81 added email sign-in inside the paywall. On success it started checkout
// without consulting the plan, so an existing Pro or Club subscriber signing
// in with email could create a second Checkout session for a plan they were
// already paying for. The client now checks first, but a client check is
// advice; this is the part that holds.
//
// Checked read-only against live Stripe on 24 Dec 2026: 42 subscriptions, no
// account holding two at once and none that has ever held two different price
// IDs. Nobody was double-charged — nothing was stopping it.
//
// It lives in its own module because it decides whether someone gets charged,
// and that deserves to be testable without stubbing Stripe and Firebase.

const PLAN_RANK = { free: 0, pro: 1, club: 2 };

// trialing counts: a trial is a live subscription that will start billing.
// past_due counts too — the subscription still exists and Stripe is retrying
// it, so the answer is to fix the card, not to sell them a second one.
const LIVE_STATUSES = new Set(['active', 'trialing', 'past_due']);

/**
 * The best plan this customer currently holds.
 * @param subscriptions Stripe subscription objects, as subscriptions.list returns them
 * @param planByPrice   price id -> 'pro' | 'club'
 * @returns {{plan: string, status: string}|null}
 */
function highestLivePlan(subscriptions, planByPrice) {
  let best = null;
  for (const sub of subscriptions || []) {
    if (!sub || !LIVE_STATUSES.has(sub.status)) continue;
    const items = (sub.items && sub.items.data) || [];
    for (const item of items) {
      const priceId = item && item.price && item.price.id;
      // A price we do not recognise grants nothing: an unknown id must never
      // be read as access, or one stale test price would block a real sale.
      // hasOwnProperty rather than `in`, because 'constructor' and '__proto__'
      // are inherited keys and a price id must not resolve through one.
      const plan = priceId ? planByPrice[priceId] : null;
      if (!plan || !Object.prototype.hasOwnProperty.call(PLAN_RANK, plan)) continue;
      if (!best || PLAN_RANK[plan] > PLAN_RANK[best.plan]) {
        best = { plan, status: sub.status };
      }
    }
  }
  return best;
}

/**
 * Whether what they hold already covers what they are asking for.
 * Same plan or higher is covered. Pro asking for Club is NOT covered, because
 * that is the upgrade and has to stay possible.
 */
function coversRequested(heldPlan, requestedPlan) {
  if (!heldPlan || !(heldPlan in PLAN_RANK)) return false;
  if (!requestedPlan || !(requestedPlan in PLAN_RANK)) return false;
  return PLAN_RANK[heldPlan] >= PLAN_RANK[requestedPlan];
}

module.exports = { highestLivePlan, coversRequested, PLAN_RANK, LIVE_STATUSES };
