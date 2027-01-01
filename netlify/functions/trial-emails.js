/**
 * trial-emails.js — Netlify Scheduled Function
 * Runs daily at 09:30 UTC.
 *
 * One email on the second day of a trial, for a coach who has not done the step
 * that shows what the plan is for:
 *   Pro:  no training session yet
 *   Club: no coach has joined yet
 *
 * Only while the trial runs. Not possible on day 2 (no room left, another
 * automatic email the day before, Stripe not reachable): then on day 3. From day 4
 * on it is too late, that is the day of the reminder before the first payment.
 *
 * And one on day 21, for a coach who pays and has saved nothing since. Not
 * possible on that day: until day 23. Not while a payment is open.
 *
 * Both once for each trial, and not for who has cancelled or unsubscribed. They
 * count into the daily limit.
 *
 * Firestore: users/<uid>.trialDay2SentFor and trialDay21SentFor, the end of the
 * trial it was sent for.
 */
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-09-30.endive' });   // pinned: see create-checkout-session.js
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

const { remainingBulkBudget, recordBulkSend } = require('./_email-budget');
const { hasSession, mustRest, LAST_SENT } = require('./_email-people');
const { trialFacts } = require('./_trial-facts');
const { isEnding } = require('./_subscription-state');

const DAYS = [2, 3], LATER_DAYS = [21, 22, 23];
const dayOf = ms => Math.floor(ms / 864e5);   // UTC

async function hasCoach(uid, clubId) {
  const { docs } = await db.collection('clubs').doc(clubId).collection('members').get();
  return docs.some(d => d.id !== uid);
}

// Sessions stay on the coach's device, their number is all we know: more than on the
// day of the first payment (sessionsWhenPaid, from webhook.js) means a new one. For
// who paid before that was written down, any session counts as new.
function savedSince(user) {
  const paidAt = Date.parse(user.trialConvertedAt);
  return (user.recentActivity || []).some(play => play.savedAt > paidAt) || (Number(user.sessionsCount) || 0) > (user.sessionsWhenPaid || 0);
}

// The subscription as Stripe has it now. Somebody who cancelled in the billing portal
// keeps the status, with an end written down in one of two places.
async function going(customer, status) {
  const { data } = await stripe.subscriptions.list({ customer, status, limit: 10 });
  return data.find(s => !isEnding(s));
}
async function runningTrial(customer, now) {
  const trial = await going(customer, 'trialing');
  return trial && trial.trial_end * 1000 > now ? trial : null;
}

async function send(template, email, facts) {
  const res = await fetch(`${process.env.PUBLIC_URL}/.netlify/functions/send-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(process.env.INTERNAL_SECRET ? { 'x-internal-secret': process.env.INTERNAL_SECRET } : {}) },
    body: JSON.stringify({ template, email, templateData: { facts } })
  });
  if (!res.ok) throw new Error(`send-email failed (${res.status})`);
}

exports.handler = async () => {
  const now = Date.now();
  let sent = 0, skipped = 0;
  try {
    let budget = await remainingBulkBudget(db);
    const { docs } = await db.collection('users').where('isTrialing', '==', true).get();

    for (const doc of docs) {
      const user = doc.data(), isClub = user.plan === 'club';
      if (budget <= 0 || user.unsubscribed || !user.stripeCustomerId || (!isClub && user.plan !== 'pro')
          || !DAYS.includes(dayOf(now) - dayOf(Date.parse(user.trialStartedAt))) || mustRest(user, now)) { skipped++; continue; }
      try {
        if (isClub ? await hasCoach(doc.id, user.clubId || `club_${doc.id}`) : hasSession(user)) { skipped++; continue; }
        const trial = await runningTrial(user.stripeCustomerId, now);
        if (!trial || user.trialDay2SentFor === trial.trial_end) { skipped++; continue; }
        const email = user.email || (await admin.auth().getUser(doc.id)).email;
        if (!email) { skipped++; continue; }

        await send(isClub ? 'clubTrialDay2' : 'proTrialDay2', email, trialFacts(trial));
        await doc.ref.set({ trialDay2SentFor: trial.trial_end, [LAST_SENT]: now }, { merge: true });
        sent++; budget--;
        await recordBulkSend(db);
      } catch (e) {
        console.error(`Trial email for ${doc.id} not sent:`, e.message);
      }
    }

    const paying = await db.collection('users').where('trialConverted', '==', true).get();
    for (const doc of paying.docs) {
      const user = doc.data();
      if (budget <= 0 || user.unsubscribed || user.isTrialing || !user.stripeCustomerId || (user.plan !== 'pro' && user.plan !== 'club')
          || !LATER_DAYS.includes(dayOf(now) - dayOf(Date.parse(user.trialStartedAt))) || mustRest(user, now) || savedSince(user)) { skipped++; continue; }
      try {
        const sub = await going(user.stripeCustomerId, 'active');
        if (!sub || user.trialDay21SentFor === sub.trial_end) { skipped++; continue; }
        const email = user.email || (await admin.auth().getUser(doc.id)).email;
        if (!email) { skipped++; continue; }

        await send('paidDay21', email);
        await doc.ref.set({ trialDay21SentFor: sub.trial_end, [LAST_SENT]: now }, { merge: true });
        sent++; budget--;
        await recordBulkSend(db);
      } catch (e) {
        console.error(`Day 21 email for ${doc.id} not sent:`, e.message);
      }
    }
    console.log(`Trial emails: ${sent} sent, ${skipped} skipped`);
    return { statusCode: 200, body: JSON.stringify({ sent, skipped }) };
  } catch (err) {
    console.error('Trial emails:', err.message);
    return { statusCode: 500, body: err.message };
  }
};
