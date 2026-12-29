// One account has one checkout page that can be paid.
//
// create-checkout-session.js looks for a subscription on the account's Stripe
// customer, but a new account has no customer until Stripe has reported the
// first purchase. Until then a second page could be opened next to the first
// one, and both could be paid. So every new page closes the one before it.
//
// Firestore: openCheckouts/<uid>, written by the server only: the id of the
// last checkout page of this account.
const { highestLivePlan } = require('./_subscription-state');

// A slow answer must not cost the sale: the browser waits 15 seconds in all.
const QUICK = { timeout: 3000, maxNetworkRetries: 0 };

// Returns what the account has bought on the page before ({ plan, status }), or
// null. When it returns a plan, the new page is closed and must not be handed out.
async function keepOnePage(stripe, db, uid, session, planByPrice) {
  const ref = db.collection('openCheckouts').doc(uid);
  let last, bought = null;
  try {
    // In one step, so that of two requests at the same moment one sees the other.
    last = await db.runTransaction(async t => {
      const snap = await t.get(ref);
      t.set(ref, { session: session.id, at: new Date().toISOString() });
      return (snap.exists && snap.data().session) || null;
    });
    if (!last) return null;
    try {
      await stripe.checkout.sessions.expire(last, {}, QUICK);
    } catch {
      // Stripe closes open pages only. This one is closed already, or paid.
      const before = await stripe.checkout.sessions.retrieve(last, { expand: ['subscription'] }, QUICK);
      if (before.status === 'complete') bought = highestLivePlan([before.subscription], planByPrice);
    }
  } catch (e) {
    // Neither Firestore nor Stripe may stop a sale here. If both pages are paid
    // after all, webhook.js reports it.
    console.warn('[checkout] could not close the page before:', e.message);
    return null;
  }
  if (!bought) return null;

  // The paid page stays the last one, or the next request would find this one,
  // closed and unpaid, and be let through.
  await Promise.all([
    stripe.checkout.sessions.expire(session.id, {}, QUICK),
    ref.set({ session: last, at: new Date().toISOString() }),
  ].map(p => p.catch(e => console.warn('[checkout] could not take the new page back:', e.message))));
  return bought;
}

module.exports = { keepOnePage };
