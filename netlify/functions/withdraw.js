// GET  /api/withdraw  what the signed-in person can withdraw from
// POST /api/withdraw  { name, confirm: true }  records the withdrawal
//
// Answers 404 until scripts/withdrawal-on.js has switched it on.
const { Resend } = require('resend');
const { db, adminAuth } = require('./_admin-init');
const { recordEmailFailure } = require('./_email-budget');
const { WITHDRAWAL_ON, customerStatus, yearlySince, yearOnly, requestId, buildRequest, publicView, sendEmails } = require('./_withdrawal');

const answer = (statusCode, body) => ({
  statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body),
});

exports.handler = async (event) => {
  if (!WITHDRAWAL_ON) return answer(404, { error: 'not_found' });
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') return answer(405, { error: 'method' });

  const header = event.headers.authorization || '';
  let account;
  try { account = await adminAuth.verifyIdToken(header.startsWith('Bearer ') ? header.slice(7) : ''); }
  catch { return answer(401, { error: 'signed_out' }); }
  const { uid, email } = account;

  const userSnap = await db.collection('users').doc(uid).get();
  const user = (userSnap.exists && userSnap.data()) || {};
  const status = customerStatus(user);
  const ref = db.collection('withdrawals').doc(requestId(uid, user));

  if (event.httpMethod === 'GET') {
    const snap = status.customer ? await ref.get() : null;
    return answer(200, {
      ...status, email: email || null, plan: user.plan || 'free', subscribedAt: user.subscribedAt || null, yearlySince: yearlySince(user), yearlyPaid: (yearlySince(user) && user.yearlyPaid) || null,
      yearOnly: yearOnly({ yearlySince: yearlySince(user), subscribedAt: user.subscribedAt, at: new Date().toISOString() }),
      request: snap && snap.exists ? publicView(ref.id, snap.data()) : null,
    });
  }

  let body;
  try { body = JSON.parse(event.body || '{}') || {}; } catch { return answer(400, { error: 'bad_json' }); }
  const name = typeof body.name === 'string' ? body.name.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : '';
  if (!name || name.length > 100 || body.confirm !== true) return answer(400, { error: 'name_and_confirmation' });
  if (!status.customer) return answer(403, { error: status.why });
  if (!email) return answer(400, { error: 'no_email' });

  const request = buildRequest(uid, email, user, name);
  try { await ref.create(request); }
  catch (e) {
    if (e.code !== 6) throw e;   // 6: already there. The first request counts.
    return answer(200, { request: publicView(ref.id, (await ref.get()).data()) });
  }

  // The request stands from here on, whatever happens to the emails.
  try {
    await sendEmails(new Resend(process.env.RESEND_API_KEY), ref, request,
      (kind, code) => recordEmailFailure(db, `withdrawal_${kind}`, code));
  } catch (e) { console.error('[withdrawal] could not save the email result:', e.message); }
  return answer(200, { request: publicView(ref.id, request) });
};
