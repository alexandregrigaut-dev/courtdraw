// Every hour: sends the withdrawal emails that could not go out at the time.
// Does nothing until scripts/withdrawal-on.js has switched withdrawals on.
const { Resend } = require('resend');
const { db } = require('./_admin-init');
const { recordEmailFailure } = require('./_email-budget');
const { WITHDRAWAL_ON, sendEmails } = require('./_withdrawal');
const { guarded } = require('./_answers');

exports.handler = guarded('withdrawal-emails', async () => {
  if (!WITHDRAWAL_ON) return { statusCode: 200, body: 'off' };
  const { docs } = await db.collection('withdrawals').where('pending', '==', true).limit(20).get();
  const resend = new Resend(process.env.RESEND_API_KEY);
  for (const doc of docs) {
    try {
      await sendEmails(resend, doc.ref, doc.data(), (kind, code) => recordEmailFailure(db, `withdrawal_${kind}`, code));
    } catch (e) { console.error('[withdrawal] retry failed:', e.message); }
  }
  return { statusCode: 200, body: `${docs.length} tried` };
});
