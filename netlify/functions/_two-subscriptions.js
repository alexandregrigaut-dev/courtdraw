// An account that holds two live subscriptions: we get an email, and that is
// all. Nothing is cancelled, refunded or changed, and the coach is not written
// to: which of the two to end is decided by hand in Stripe.
//
// "Manage billing" opens the one Stripe customer the account knows, so a coach
// with two customers cannot see the other subscription.
//
// IDs only, no name or address. Firestore, both written by the server only:
// stripeCustomers/<uid>, every Stripe customer this account has had since this
// was added, and diagnostics/two_<subscriptions>, what has been reported.
const { LIVE_STATUSES } = require('./_subscription-state');
const { recordEmailFailure } = require('./_email-budget');

const FROM  = 'CourtDraw <hello@courtdraw.app>';
const OWNER = 'Courtdraw.info@gmail.com';
const IN_STRIPE = 'https://dashboard.stripe.com/subscriptions/';

function email(uid, live) {
  const intro = `The account ${uid} has ${live.length} live subscriptions. Nothing has been cancelled or refunded: please look at them in Stripe.`;
  const row = s => `${s.id}, customer ${s.customer}, ${s.status}`;
  return {
    from: FROM, to: OWNER, subject: 'One account, two live subscriptions',
    text: [intro, '', ...live.map(s => `${row(s)}\n${IN_STRIPE}${s.id}`)].join('\n'),
    html: `<p>${intro}</p><ul>${live.map(s => `<li><a href="${IN_STRIPE}${s.id}">${s.id}</a>, customer ${s.customer}, ${s.status}</li>`).join('')}</ul>`,
  };
}

// Writes the purchase to the account and returns all its Stripe customers.
//
// The account itself keeps the last one only. Reading and writing is one step,
// so that of two purchases reported at the same moment the second always sees
// the first; and the list stays when Stripe reports one of them again.
function linkCustomer(db, uid, update) {
  const user = db.collection('users').doc(uid), list = db.collection('stripeCustomers').doc(uid);
  return db.runTransaction(async t => {
    const [account, known] = [await t.get(user), await t.get(list)];
    const ids = [...new Set([
      ...((known.exists && known.data().ids) || []),
      account.exists && account.data().stripeCustomerId,
      update.stripeCustomerId,
    ].filter(Boolean))];
    t.update(user, update);
    t.set(list, { ids });
    return ids;
  });
}

// Never throws: the purchase itself is done.
async function reportSecondSubscription(stripe, db, uid, session, customers) {
  const notes = db.collection('diagnostics');
  try {
    const live = [];
    for (const customer of customers) {
      const { data } = await stripe.subscriptions.list({ customer, status: 'all', limit: 100 });
      live.push(...data.filter(s => LIVE_STATUSES.has(s.status)).map(s => ({ id: s.id, customer, status: s.status })));
    }
    if (live.length < 2) return;

    // Stripe may tell us about a purchase more than once.
    const key = `two_${live.map(s => s.id).sort().join('_')}`;
    const note = await notes.doc(key).get();
    if (note.exists && note.data().emailSent) return;

    const { Resend } = require('resend');
    let refused = null;
    try {
      const { error } = (await new Resend(process.env.RESEND_API_KEY).emails.send(email(uid, live), { idempotencyKey: key })) || {};
      if (error) refused = error.statusCode || 'refused';
    } catch (e) { refused = 'network'; }
    if (refused) {
      console.error(`[webhook] two live subscriptions, and the email about it did not go out: ${refused}`);
      await recordEmailFailure(db, 'twoSubscriptions', refused);
    }
    await notes.doc(key).set({ uid, at: new Date().toISOString(), live, emailSent: !refused });
  } catch (e) {
    console.error('[webhook] could not look for a second subscription:', e.message);
    // A log line is gone after a day. This stays.
    await notes.doc('secondSubscriptionCheck').set({ uid, at: new Date().toISOString(), subscription: session.subscription || null, error: e.message })
      .catch(() => {});
  }
}

module.exports = { linkCustomer, reportSecondSubscription };
