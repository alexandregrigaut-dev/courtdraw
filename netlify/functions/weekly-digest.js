/**
 * weekly-digest.js — Netlify Scheduled Function. MONTHLY since 18 Dec 2026.
 *
 * The filename and the weeklyDigest* template ids are historical. The cadence
 * is monthly: weekly was judged too much for a product a coach opens around
 * their own training schedule, not daily.
 *
 * Still runs daily at 08:00 UTC, deliberately. The gate is one digest per
 * calendar month per user (digestSentMonth), so the month's batch spreads over
 * the first few days and then the run no-ops for the rest of the month. That
 * is what keeps it from firing every digest at once and eating the whole
 * Resend daily cap in a single minute — the problem that made it daily in the
 * first place. A welcome side effect of monthly: for most of the month this
 * job spends nothing, leaving the full bulk allowance for everything else.
 *
 * For each user with an email address and an account older than 30 days:
 *   Pro/Club  → what they saved in the last 30 days, or an idea when there is nothing
 *               (a coach who joined a club counts as paid, as in the app)
 *   Free      → one ready-made play for the next training
 * Never on the day after another automatic email (mustRest).
 *
 * Firestore fields read/written on users/<uid>:
 *   recentActivity[]  — { name, sport, savedAt } — written by the app on each save
 *   digestSentMonth   — "YYYY-MM", prevents more than one send per month.
 *                       Replaces weeklyDigestSentWeek, which is now ignored and
 *                       left in place; the first run after this ships therefore
 *                       treats everyone as unsent, which is correct — it is the
 *                       month's one send, not an extra one.
 *   lastAutoEmailAt   — ms timestamp of the last automatic email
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

const { remainingBulkBudget, recordBulkSend, DIGEST_PER_RUN } = require('./_email-budget');
const { hasPaidPlan, inTrial, mustRest, LAST_SENT } = require('./_email-people');
const { SORRY } = require('./_answers');

const DAY_MS = 24 * 60 * 60 * 1000;

// How far back "what you saved" looks. Matches the cadence: a monthly digest
// that recapped only the last seven days would call a productive month quiet.
const LOOKBACK_MS = 30 * DAY_MS;

// The first weeks have emails of their own (drip-emails.js, reengagement-emails.js).
const MIN_AGE = 30 * DAY_MS;

// Calendar month, e.g. "2026-12" — deduplicates sends within the same month.
function monthKey(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function sendDigest(email, template, opts) {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.INTERNAL_SECRET) headers['x-internal-secret'] = process.env.INTERNAL_SECRET;
  const body = { template, email };
  if (opts) body.templateData = { _opts: opts };
  const res = await fetch(`${process.env.PUBLIC_URL}/.netlify/functions/send-email`, {
    method: 'POST', headers, body: JSON.stringify(body)
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`send-email ${res.status}: ${text}`);
  }
}

exports.handler = async () => {
  const now        = Date.now();
  const thisMonth  = monthKey();

  // One-off: the January 2027 digest carries a Match Chart announcement. An
  // exact month rather than a "from" comparison, so it expires on its own and
  // nobody has to remember to take it out. December is explicitly excluded —
  // that batch was already going out when this was written, and changing a
  // send in flight is how people get two different emails about one thing.
  const showMatchChart = thisMonth === '2027-01';
  const lookback   = now - LOOKBACK_MS;

  let processed = 0, sent = 0, skipped = 0;

  // Cap this run at whichever is smaller: the digest's own per-run cap, or what
  // is left of today's shared bulk budget. Users not reached today keep their
  // digestSentMonth unset and are picked up by tomorrow's run.
  const allowance = Math.min(DIGEST_PER_RUN, await remainingBulkBudget(db));
  if (allowance <= 0) {
    console.log('Digest: no bulk budget left today, deferring to tomorrow.');
    return { statusCode: 200, body: JSON.stringify({ processed, sent, skipped, deferred: true }) };
  }

  try {
    let pageToken;
    do {
      const result = await admin.auth().listUsers(1000, pageToken);
      pageToken = result.pageToken;

      for (const user of result.users) {
        if (sent >= allowance) { skipped++; continue; }
        if (!user.email) { skipped++; continue; }
        if (now - new Date(user.metadata.creationTime).getTime() <= MIN_AGE) { skipped++; continue; }
        processed++;

        let userData = {};
        try {
          const snap = await db.collection('users').doc(user.uid).get();
          userData = snap.exists ? snap.data() : {};
        } catch (e) {
          console.warn(`Firestore read failed for ${user.uid}:`, e.message);
          skipped++; continue;
        }

        // Skip if unsubscribed or already sent this month
        if (userData.unsubscribed) { skipped++; continue; }
        if (userData.digestSentMonth === thisMonth) { skipped++; continue; }
        if (inTrial(userData, now)) { skipped++; continue; }   // it waits until the trial is over
        if (mustRest(userData, now)) { skipped++; continue; }

        const isPro  = hasPaidPlan(userData);
        const recent = Array.isArray(userData.recentActivity) ? userData.recentActivity : [];

        let template, opts;

        if (isPro) {
          // Plays saved since the last digest
          const recentPlays = recent
            .filter(p => p.savedAt && p.savedAt >= lookback)
            .sort((a, b) => b.savedAt - a.savedAt);

          if (recentPlays.length > 0) {
            const spotlight = recentPlays[0];
            template = 'weeklyDigestActive';
            opts = {
              showMatchChart,
              count:         recentPlays.length,
              spotlightName: spotlight.name,
              spotlightSport: spotlight.sport
            };
          } else {
            // Find the most recent play overall for the recap line
            const allSorted = [...recent].sort((a, b) => b.savedAt - a.savedAt);
            const last = allSorted[0] || null;
            template = 'weeklyDigestLapsed';
            opts = {
              showMatchChart,
              lastPlayName:  last ? last.name : null,
              lastPlaySport: last ? last.sport : ''
            };
          }
        } else {
          // Free user — static nudge, no opts needed
          template = 'weeklyDigestFree';
          opts = null;
        }

        try {
          await sendDigest(user.email, template, opts);
          await db.collection('users').doc(user.uid).set(
            { digestSentMonth: thisMonth, [LAST_SENT]: now },
            { merge: true }
          );
          sent++;
          await recordBulkSend(db);
          console.log(`Sent ${template} to ${user.uid}`);
        } catch (e) {
          console.error(`Failed to send digest to ${user.uid}:`, e.message);
        }
      }
    } while (pageToken);

    console.log(`Monthly digest complete. Processed: ${processed}, Sent: ${sent}, Skipped: ${skipped}, Allowance: ${allowance}`);
    return { statusCode: 200, body: JSON.stringify({ processed, sent, skipped }) };
  } catch (err) {
    console.error('Monthly digest error:', err.message);
    return { statusCode: 500, body: SORRY };
  }
};
