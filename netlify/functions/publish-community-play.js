/**
 * publish-community-play.js — Authenticated Netlify Function
 * Publishes a tactic to the public community library.
 * Requires: Firebase ID token + Pro or Club plan.
 *
 * Firestore collection: communityPlays
 * Body: { name, courtId, sport, tacticType, ageGroup,
 *         objects[], tokens[], phases[], currentPhase, authorName }
 *
 * INTEGRATION NOTES:
 * - Same auth pattern as save-club-tactic.js (Bearer token → verifyIdToken)
 * - Drawing data serialised as JSON strings (same workaround as club tactics)
 * - What may be published is decided in _play-validate.js
 * - tacticType: 'offensive'|'defensive'|'set_play'|'transition'|'other'
 * - ageGroup: optional string e.g. 'U13-U14', 'Adult', ''
 * - isClubOnly always false here (club-only publishing is the existing auto-share flow)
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
const { validatePlay, LIMITS } = require('./_play-validate');
const { guarded } = require('./_answers');

// The name usernames are given in set-username.js.
const validUsername = (v) => typeof v === 'string' && /^[a-z0-9_]{3,30}$/.test(v);

exports.handler = guarded('publish-community-play', async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  // Auth
  const authHeader = event.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return { statusCode: 401, body: 'Unauthorized' };

  let uid;
  try { uid = (await admin.auth().verifyIdToken(token)).uid; }
  catch { return { statusCode: 401, body: 'Invalid token' }; }

  // Plan check — must be Pro or Club
  const userSnap = await db.collection('users').doc(uid).get();
  const userData = userSnap.exists ? userSnap.data() : {};
  const plan = userData.plan || 'free';
  if (plan !== 'pro' && plan !== 'club') {
    return { statusCode: 403, body: 'Pro or Club plan required to publish to the community library.' };
  }

  if (Buffer.byteLength(event.body || '') > LIMITS.bytes * 2) {
    return { statusCode: 413, body: 'This play is too large to publish.' };
  }
  let body;
  try { body = JSON.parse(event.body); }
  catch { return { statusCode: 400, body: 'Bad JSON' }; }

  const { play, error } = validatePlay(body);
  if (error) return { statusCode: 400, body: error };

  try {
    const docRef = db.collection('communityPlays').doc();
    await docRef.set({
      name:         play.name,
      courtId:      play.courtId,
      sport:        play.sport,
      category:     _tacticTypeToCat(play.tacticType),
      tacticType:   play.tacticType,
      ageGroup:     play.ageGroup,
      authorUid:    uid,
      authorName:   validUsername(userData.username) ? userData.username : 'Coach',
      publishedAt:  admin.firestore.FieldValue.serverTimestamp(),
      isClubOnly:   false,
      plan,            // plan tier at publish time
      objectsJson:  JSON.stringify(play.objects),
      tokensJson:   JSON.stringify(play.tokens),
      phasesJson:   JSON.stringify(play.phases),
      currentPhase: play.currentPhase,
    });

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true, id: docRef.id }),
    };

  } catch (err) {
    console.error('publish-community-play error:', err);
    return { statusCode: 500, body: 'Something went wrong on our side. Please try again.' };
  }
});

function _tacticTypeToCat(tacticType) {
  const map = { offensive: 'Offense', defensive: 'Defense', set_play: 'Set Play', transition: 'Transition', other: 'Other' };
  return map[tacticType] || '';
}
