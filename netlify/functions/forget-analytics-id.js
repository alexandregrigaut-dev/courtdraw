// Someone who has refused analytics cookies no longer has their Google Analytics
// number kept from an earlier checkout, so the sale is not reported either.
// The app calls this when it finds one; it only ever touches the caller's own
// account.
const { db, adminAuth } = require('./_admin-init');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };

  const authHeader = event.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return { statusCode: 401, body: 'Unauthorized' };
  let uid;
  try { uid = (await adminAuth.verifyIdToken(token)).uid; }
  catch { return { statusCode: 401, body: 'Invalid token' }; }

  try {
    const ref = db.collection('users').doc(uid);
    if ((await ref.get()).exists) await ref.update({ gaClientId: null, gaConsent: false });
    return { statusCode: 200, body: '{}' };
  } catch (e) {
    console.error('forget-analytics-id failed:', e.message);
    return { statusCode: 500, body: 'Server error' };
  }
};
