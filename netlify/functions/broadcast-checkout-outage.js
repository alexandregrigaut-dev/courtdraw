/**
 * broadcast-checkout-outage.js — one-off apology broadcast.
 *
 * Between 13 October and 6 December 2026 every attempt to start a trial or
 * subscribe returned a 500: Stripe removed `payment_method_types` from
 * Checkout Session creation and our code still sent it. GA4 recorded 218
 * upgrade clicks in that window and not one checkout. This mails the people
 * who may have been among them.
 *
 * Free-plan accounts only. A paying customer was never blocked by this, so
 * apologising to them is noise, and they are the last people to send an
 * unprompted "our payments were broken" email to.
 *
 * Dry run (counts only, sends nothing):
 *   printf 'secret: '; read -rs S; echo; \
 *   curl -sS -X POST https://courtdraw.app/.netlify/functions/broadcast-checkout-outage \
 *     -H "x-internal-secret: $S" -H 'Content-Type: application/json' \
 *     -d '{"dryRun": true}'; unset S
 *
 * Send:
 *   the same, with -d '{"dryRun": false}'
 *
 * Re-running is safe and is expected: the daily bulk budget is smaller than
 * the user base, so a full send takes more than one day. `emailSentCheckoutOutage`
 * on each user doc means nobody is mailed twice.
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

const { remainingBulkBudget, recordBulkSend } = require('./_email-budget');
const { guarded } = require('./_answers');

const BATCH_SIZE  = 5;
const BATCH_DELAY = 200; // ms between batches
const APP_URL     = process.env.PUBLIC_URL || 'https://courtdraw.app';
const SENT_FLAG   = 'emailSentCheckoutOutage';

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function sendOne(email) {
  const res = await fetch(`${APP_URL}/.netlify/functions/send-email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-internal-secret': process.env.INTERNAL_SECRET,
    },
    body: JSON.stringify({ template: 'checkoutOutageApology', email }),
  });
  if (!res.ok) throw new Error(`send-email ${res.status}`);
}

exports.handler = guarded('broadcast-checkout-outage', async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };

  // Header auth only. This both reads the whole user base and sends mail to
  // it, so the secret must never be placed in a URL where it would land in
  // logs and browser history.
  if (!process.env.INTERNAL_SECRET ||
      event.headers['x-internal-secret'] !== process.env.INTERNAL_SECRET) {
    return { statusCode: 401, body: 'Unauthorized' };
  }

  let dryRun = true;
  try {
    const body = JSON.parse(event.body || '{}');
    // Default to a dry run. An operator who forgets the flag gets a count,
    // not an irreversible send to the entire user base.
    dryRun = body.dryRun !== false;
  } catch {
    return { statusCode: 400, body: 'Bad JSON' };
  }

  // How many bulk sends are left today. The transactional reserve above this
  // is what keeps a password reset working while this job runs.
  let budget = await remainingBulkBudget(db);

  const stats = { eligible: 0, sent: 0, skippedAlreadySent: 0, skippedUnsubscribed: 0,
                  skippedPaid: 0, skippedNoEmail: 0, failed: 0, budgetAtStart: budget,
                  budgetExhausted: false, dryRun };

  let pageToken;
  outer:
  do {
    // listUsers, not a Firestore query: a `where(field, '!=', null)` filter
    // silently matches nothing here and would report a successful send to
    // zero people.
    const result = await admin.auth().listUsers(1000, pageToken);
    pageToken = result.pageToken;

    const eligible = [];
    for (const user of result.users) {
      if (!user.email) { stats.skippedNoEmail++; continue; }

      let d = {};
      try {
        const snap = await db.collection('users').doc(user.uid).get();
        d = snap.exists ? snap.data() : {};
      } catch (e) {
        console.warn(`broadcast-checkout-outage: Firestore read failed for ${user.uid}: ${e.message}`);
        stats.failed++; continue;
      }

      if (d.plan === 'pro' || d.plan === 'club') { stats.skippedPaid++; continue; }
      if (d.unsubscribed)                        { stats.skippedUnsubscribed++; continue; }
      if (d[SENT_FLAG])                          { stats.skippedAlreadySent++; continue; }

      stats.eligible++;
      eligible.push({ uid: user.uid, email: user.email });
    }

    // A dry run counts the whole population and spends nothing. Letting the
    // budget cut it short would report today's allowance as though it were
    // the number of people left to reach, which is the one number the dry run
    // exists to establish.
    if (dryRun) continue;

    for (let i = 0; i < eligible.length; i += BATCH_SIZE) {
      if (budget <= 0) { stats.budgetExhausted = true; break outer; }
      const batch = eligible.slice(i, Math.min(i + BATCH_SIZE, i + budget));

      await Promise.all(batch.map(async ({ uid, email }) => {
        try {
          await sendOne(email);
          // Flag first-class: a crash between send and flag would mail this
          // person twice on the next run, which is worse than missing them.
          await db.collection('users').doc(uid).set(
            { [SENT_FLAG]: true, [`${SENT_FLAG}At`]: Date.now() },
            { merge: true }
          );
          await recordBulkSend(db, 1);
          stats.sent++;
        } catch (err) {
          stats.failed++;
          console.warn(`broadcast-checkout-outage: send failed for ${uid}: ${err.message}`);
        }
      }));

      budget -= batch.length;
      if (i + BATCH_SIZE < eligible.length) await sleep(BATCH_DELAY);
    }
  } while (pageToken);

  stats.budgetRemaining = Math.max(0, budget);
  // What a dry run is for: the size of the job, and how much of it today's
  // allowance covers.
  if (dryRun) {
    stats.wouldSendToday = Math.min(stats.eligible, stats.budgetAtStart);
    stats.wouldRemainForTomorrow = Math.max(0, stats.eligible - stats.budgetAtStart);
  }
  // Counts only. The response must never carry addresses: it is read off a
  // terminal and pasted around.
  return { statusCode: 200, body: JSON.stringify(stats, null, 2) };
});
