/**
 * reengagement-emails.js — Netlify Scheduled Function
 * Runs daily at 10:00 UTC (offset from drip-emails at 09:00).
 *
 * Sends two emails to registered users, each once: 14 days after they created
 * their account when they saved no play, 21 days after when they have no session.
 *
 * Email 1 — "Empty sessions" (emailSentEmptySessions)
 *   Trigger: zero session plans created (sessionsCount === 0 or missing)
 *   Copy:    Pro/Club → plan a session from own and ready-made plays
 *            Free     → try the example, one session is free
 *
 * Email 2 — "Zero plays" (emailSentZeroPlays)
 *   Trigger: zero plays drawn (recentActivity empty or missing)
 *   Copy:    start from a ready-made play, with one text for free and one for paid
 *
 * Send-once guard: Firestore flags emailSentEmptySessions / emailSentZeroPlays
 * Staggering: if a user qualifies for both, Email 2 fires first. Nobody gets two
 *   automatic emails on two days in a row, the monthly one included (mustRest).
 * Active-check: conditions are re-evaluated at send time — if the user created
 *   plays or sessions between runs, the remaining email is automatically skipped.
 *
 * Firestore fields read/written on users/<uid>:
 *   plan                  — 'free' | 'pro' | 'club'
 *   recentActivity[]      — written by the app on each play save
 *   sessionsCount         — written by the app on session save/delete
 *   emailSentZeroPlays    — boolean flag + timestamp, prevents re-send
 *   emailSentZeroPlaysSentAt, lastAutoEmailAt — ms timestamps, for the rest in between
 *   emailSentEmptySessions — boolean flag, prevents re-send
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
const { hasPaidPlan, hasSession, mustRest, LAST_SENT } = require('./_email-people');
const { SORRY } = require('./_answers');

const DAY_MS    = 24 * 60 * 60 * 1000;
const NO_PLAYS_AGE    = 14 * DAY_MS;   // how old the account must be for each
const NO_SESSIONS_AGE = 21 * DAY_MS;

async function sendEmail(email, template, isPaid) {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.INTERNAL_SECRET) headers['x-internal-secret'] = process.env.INTERNAL_SECRET;

  // reengageZeroPlays takes an isPaid boolean as second arg via templateData
  const body = { template, email };
  if (template === 'reengageZeroPlays') body.templateData = { _isPaid: isPaid };

  const res = await fetch(`${process.env.PUBLIC_URL}/.netlify/functions/send-email`, {
    method: 'POST', headers, body: JSON.stringify(body)
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`send-email ${res.status}: ${text}`);
  }
}

exports.handler = async () => {
  const now = Date.now();
  let processed = 0, sent = 0, skipped = 0;

  // Send-once per user, so a skipped send is deferred rather than lost — but it
  // still draws on the shared bulk budget alongside the digest and the drips.
  let budget = await remainingBulkBudget(db);
  if (budget <= 0) console.warn('[reengagement] no bulk budget left today, deferring to tomorrow.');

  const log = (msg) => console.log(`[reengagement] ${msg}`);

  try {
    let pageToken;
    do {
      const result = await admin.auth().listUsers(1000, pageToken);
      pageToken = result.pageToken;

      for (const user of result.users) {
        // Hard exclusion: must have an email address (anonymous/guest users never have one)
        if (!user.email) { skipped++; continue; }

        const age = now - new Date(user.metadata.creationTime).getTime();
        if (age < NO_PLAYS_AGE) { skipped++; continue; }

        processed++;

        let userData = {};
        try {
          const snap = await db.collection('users').doc(user.uid).get();
          userData = snap.exists ? snap.data() : {};
        } catch (e) {
          console.warn(`Firestore read failed for ${user.uid}:`, e.message);
          skipped++; continue;
        }

        if (budget <= 0) { skipped++; continue; }
        if (userData.unsubscribed) { skipped++; continue; }
        if (mustRest(userData, now)) { skipped++; continue; }

        const plan   = userData.plan || 'free';
        const isPaid = hasPaidPlan(userData);

        // ── Eligibility conditions (re-checked at send time) ────────────────
        const hasZeroPlays    = !Array.isArray(userData.recentActivity) || userData.recentActivity.length === 0;
        const hasZeroSessions = !hasSession(userData);

        // ── Send-once flags ─────────────────────────────────────────────────
        const alreadySentZeroPlays    = !!userData.emailSentZeroPlays;
        const alreadySentEmptySessions = !!userData.emailSentEmptySessions;

        // ── Determine what to send this run ─────────────────────────────────
        // Priority: Email 2 (zero plays) fires before Email 1 (empty sessions).
        // If a user qualifies for both, only Email 2 fires today; Email 1 comes
        // once they have had their rest.

        let sentAnything = false;

        // Email 2 — zero plays
        if (hasZeroPlays && !alreadySentZeroPlays) {
          try {
            await sendEmail(user.email, 'reengageZeroPlays', isPaid);
            await db.collection('users').doc(user.uid).set({
              emailSentZeroPlays: true,
              emailSentZeroPlaysSentAt: now,
              [LAST_SENT]: now,
              emailSentZeroPlaysplan: plan  // plan tier at send time
            }, { merge: true });
            sent++; budget--;
            await recordBulkSend(db);
            sentAnything = true;
            log(`Sent reengageZeroPlays (${plan}) to ${user.uid}`);
          } catch (e) {
            console.error(`Failed reengageZeroPlays for ${user.uid}:`, e.message);
          }
        }

        // Email 1 — empty sessions, unless Email 2 went out just now
        if (age >= NO_SESSIONS_AGE && hasZeroSessions && !alreadySentEmptySessions && !sentAnything) {
          const template = isPaid ? 'reengageEmptySessionsPaid' : 'reengageEmptySessionsFree';
          try {
            await sendEmail(user.email, template, isPaid);
            await db.collection('users').doc(user.uid).set({
              emailSentEmptySessions: true,
              emailSentEmptySessionsSentAt: now,
              [LAST_SENT]: now,
              emailSentEmptySessionsPlan: plan  // plan tier at send time
            }, { merge: true });
            sent++; budget--;
            await recordBulkSend(db);
            log(`Sent ${template} to ${user.uid}`);
          } catch (e) {
            console.error(`Failed ${template} for ${user.uid}:`, e.message);
          }
        }
      }
    } while (pageToken);

    log(`Run complete. Processed: ${processed}, Sent: ${sent}, Skipped: ${skipped}`);
    return { statusCode: 200, body: JSON.stringify({ processed, sent, skipped }) };
  } catch (err) {
    console.error('[reengagement] Fatal error:', err.message);
    return { statusCode: 500, body: SORRY };
  }
};
