/**
 * get-community-plays.js — Public Netlify Function
 * Returns the plays coaches have published, from Firestore. The plays of the
 * library are not in here: every page has them from tactics-library.js.
 * No authentication required — community plays are publicly readable.
 *
 * Firestore collection: communityPlays
 * Returns: { plays: CommunityPlay[], total: number }
 *
 * INTEGRATION NOTES:
 * - Parallel to get-club-tactics.js but public (no auth gate)
 * - Drawing data stored as JSON strings to avoid Firestore nested-array rejection
 * - Ordered by publishedAt desc (newest first)
 * - Capped at 500 docs; community library UI paginates client-side at 10/page
 * - Legacy plays published before username feature (2026-06-01) may have an
 *   email stored in authorName. Those are resolved against users/{authorUid}.username
 *   via a single batch lookup; unknown authors fall back to 'Coach'.
 */

const admin = require('firebase-admin');
const { realLoadCount } = require('./_play-count');
const { isOldPlay } = require('./_old-plays');
const { authorKey } = require('./_author-key');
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

function safeJsonParse(str, fallback) {
  try { return str ? JSON.parse(str) : fallback; } catch { return fallback; }
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  try {
    const snap = await db.collection('communityPlays')
      .orderBy('publishedAt', 'desc')
      .limit(500)
      .get();

    // First pass: build the raw play list and collect UIDs that need username resolution
    // (plays published before the username feature have an email in authorName)
    const rawPlays = snap.docs.filter(d => !isOldPlay(d.id)).map(d => {
      const data = d.data();
      const publishedAt = data.publishedAt && typeof data.publishedAt.toDate === 'function'
        ? data.publishedAt.toDate().toISOString()
        : null;
      return {
        id:           d.id,
        name:         data.name         || '',
        courtId:      data.courtId      || '',
        sport:        data.sport        || '',
        category:     data.category     || '',
        tacticType:   data.tacticType   || '',
        ageGroup:     data.ageGroup     || '',
        authorUid:    data.authorUid    || '',
        _rawAuthorName: data.authorName || '',
        saveCount:    realLoadCount(data),
        publishedAt,
        currentPhase: data.currentPhase || 0,
        objects:      safeJsonParse(data.objectsJson, []),
        tokens:       safeJsonParse(data.tokensJson,  []),
        phases:       safeJsonParse(data.phasesJson,  []),
      };
    });

    // Collect unique UIDs whose stored authorName looks like an email
    const uidsNeedingLookup = [
      ...new Set(
        rawPlays
          .filter(p => p._rawAuthorName.includes('@') && p.authorUid)
          .map(p => p.authorUid)
      )
    ];

    // Batch-fetch user docs for those UIDs to resolve their current username
    const usernameByUid = {};
    if (uidsNeedingLookup.length > 0) {
      const userSnaps = await Promise.all(
        uidsNeedingLookup.map(uid => db.collection('users').doc(uid).get())
      );
      userSnaps.forEach((snap, i) => {
        if (snap.exists && snap.data().username) {
          usernameByUid[uidsNeedingLookup[i]] = snap.data().username;
        }
      });
    }

    // Second pass: resolve authorName
    const plays = rawPlays.map(p => {
      let authorName;
      if (p._rawAuthorName.includes('@')) {
        // Legacy email — replace with username if resolved, else 'Coach'
        authorName = usernameByUid[p.authorUid] || 'Coach';
      } else {
        authorName = p._rawAuthorName || 'Coach';
      }
      const { _rawAuthorName, authorUid, ...rest } = p;
      return { ...rest, authorName, authorKey: authorKey(authorUid) };
    });

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60', // 1-minute cache — fresh enough for a live library
      },
      body: JSON.stringify({ plays, total: plays.length }),
    };

  } catch (err) {
    console.error('get-community-plays error:', err);
    return { statusCode: 500, body: SORRY };
  }
};
