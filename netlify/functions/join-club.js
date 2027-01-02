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
const { guarded } = require('./_answers');
const { normalizeCode, mayTryCode, TOO_MANY } = require('./_club-code');

exports.handler = guarded('join-club', async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const authHeader = event.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return { statusCode: 401, body: 'Unauthorized' };

  let uid;
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    uid = decoded.uid;
  } catch {
    return { statusCode: 401, body: 'Invalid token' };
  }

  let clubId, code;
  try {
    ({ clubId, code } = JSON.parse(event.body || '{}'));
  } catch {
    return { statusCode: 400, body: 'Bad request' };
  }

  if (!clubId || typeof clubId !== 'string' || !/^club_[\w-]+$/.test(clubId)) {
    return { statusCode: 400, body: 'Invalid club ID' };
  }

  // Verify the club exists
  const clubSnap = await db.collection('clubs').doc(clubId).get();
  if (!clubSnap.exists) {
    return { statusCode: 404, body: 'Club not found' };
  }

  const userSnap = await db.collection('users').doc(uid).get();
  const userData = userSnap.exists ? userSnap.data() : {};
  const clubData = clubSnap.data();
  const answer = { ok: true, role: 'member', clubId, clubName: clubData.clubName || clubData.name || '' };

  // Whoever belongs to the club already needs no code, and nothing changes.
  if (clubData.ownerId === uid || userData.clubId === clubId || userData.memberOfClubId === clubId) {
    return { statusCode: 200, body: JSON.stringify(answer) };
  }

  // The link carries the code of the club. When it has none, or an older one,
  // the page asks for it.
  const given = normalizeCode(code);
  if (given && !await mayTryCode(db, event, uid)) return TOO_MANY;
  if (!given || given !== clubData.clubCode) {
    return {
      statusCode: 403,
      body: JSON.stringify({ needCode: true, error: 'Please type the club code. Your Club Admin has it.' })
    };
  }

  // Don't overwrite existing Club plan owners
  if (userData.plan === 'club' && userData.clubId && userData.clubId !== clubId) {
    // User already owns a different club — don't overwrite, but allow joining as member
    await db.collection('users').doc(uid).update({ memberOfClubId: clubId });
    return {
      statusCode: 200,
      body: JSON.stringify({ ok: true, role: 'member', clubId })
    };
  }

  // Enforce 10-seat cap (not for somebody who has a seat already)
  const membersSnap = await db.collection('clubs').doc(clubId).collection('members').get();
  if (membersSnap.size >= 10 && !membersSnap.docs.some(d => d.id === uid)) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: 'This club has reached its 10-coach limit. Ask your Club Admin to remove a coach before joining.' })
    };
  }

  // Link user to club (member role — keeps whatever plan they have, adds clubId)
  const resolvedClubName = answer.clubName;
  const update = { clubId };
  if (resolvedClubName) update.clubName = resolvedClubName; // denormalize so app can show club name
  if (!userData.plan || userData.plan === 'free' || userData.plan === 'pro') {
    // Grant club-member access (read/write to shared library) without full club plan billing.
    // This must include 'pro' users — the backend gates (save-club-tactic, get-club-tactics)
    // check clubMember === true, so without this a Pro joiner gets a 403 on all club endpoints.
    update.clubMember = true;
  }

  await db.collection('users').doc(uid).update(update);

  // Add member to club's members sub-collection
  await db.collection('clubs').doc(clubId)
    .collection('members').doc(uid)
    .set({ joinedAt: new Date().toISOString(), email: userData.email || '' }, { merge: true });

  return { statusCode: 200, body: JSON.stringify(answer) };
});
