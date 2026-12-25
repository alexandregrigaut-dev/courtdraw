// What the app needs to show a board in a club's own look: its name, its logo
// and its two team colors. For the club's owner and the coaches on the club's
// member list, and nobody else.
//
// The app cannot read the club record itself, and it should not: that record
// also holds the join code. Only the four values below ever leave here.
const { db, adminAuth } = require('./_admin-init');

const HEX = /^#[0-9a-f]{6}$/i;
const color = (v) => (typeof v === 'string' && HEX.test(v) ? v : null);

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };

  const authHeader = event.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return { statusCode: 401, body: 'Unauthorized' };
  let uid;
  try { uid = (await adminAuth.verifyIdToken(token)).uid; }
  catch { return { statusCode: 401, body: 'Invalid token' }; }

  try {
    const userSnap = await db.collection('users').doc(uid).get();
    const user = userSnap.exists ? userSnap.data() : {};
    const clubId = user.clubId || (user.plan === 'club' ? 'club_' + uid : null);
    if (typeof clubId !== 'string' || !/^club_[\w-]+$/.test(clubId)) {
      return { statusCode: 403, body: 'Club access required' };
    }

    // The club's own records decide who belongs to it.
    const clubRef  = db.collection('clubs').doc(clubId);
    const clubSnap = await clubRef.get();
    const club     = clubSnap.exists ? clubSnap.data() : {};
    const isOwner  = user.plan === 'club' && (clubId === 'club_' + uid || club.ownerId === uid);
    if (!isOwner && !(await clubRef.collection('members').doc(uid).get()).exists) {
      return { statusCode: 403, body: 'Club access required' };
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
      body: JSON.stringify({
        clubName:   club.clubName || club.name || '',
        logoUrl:    club.logoUrl || null,
        teamColorA: color(club.teamColorA),
        teamColorB: color(club.teamColorB),
      }),
    };
  } catch (e) {
    console.error('get-club-look failed:', e.message);
    return { statusCode: 500, body: 'Server error' };
  }
};
