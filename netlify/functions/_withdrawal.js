// Withdrawal requests: what is recorded, and the two emails that follow.
//
// A request is only recorded and reported. The cancellation and the refund are
// done by hand in Stripe, so nothing here may use Stripe.
//
// Firestore: withdrawals/<uid>_<start of the subscription>, written by the
// server only.

// Changed by scripts/withdrawal-on.js, never by hand: it also puts up the new
// terms and the links.
const WITHDRAWAL_ON = true;

const FROM     = 'CourtDraw <hello@courtdraw.app>';
const REPLY_TO = 'hello@courtdraw.app';
const OWNER    = 'Courtdraw.info@gmail.com';

const PLAN_NAMES = { pro: 'CourtDraw Pro', club: 'CourtDraw Club' };
const planName = plan => PLAN_NAMES[plan] || 'CourtDraw subscription';

const day  = iso => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const when = iso => `${day(iso)}, ${new Date(iso).toISOString().slice(11, 19)} UTC`;

// A coach invited by a club has Pro from the club and pays nothing. Whoever has
// a Stripe customer has bought something, whatever the plan is today.
function customerStatus(user = {}) {
  if (user.stripeCustomerId) return { customer: true };
  if (user.clubMember) return { customer: false, why: 'coach' };
  return PLAN_NAMES[user.plan] ? { customer: true } : { customer: false, why: 'none' };
}

// Who changed from monthly to yearly has 14 days from that day (webhook.js writes it
// down). A subscription bought after that has its own start, and the change is over.
const yearlySince = user => (user.yearlySince && !(Date.parse(user.subscribedAt) > Date.parse(user.yearlySince)) ? user.yearlySince : null);

// One request per subscription, and one after a change to yearly: each has its own start.
const requestId = (uid, user) => `${uid}_${String(yearlySince(user) || user.subscribedAt || 'unknown').replace(/\W/g, '')}`;

// Only the yearly payment goes back once the first 14 days of the subscription are
// over, with the three days more that withdraw.html gives, or when nobody knows their start.
const yearOnly = r => !!r.yearlySince && !(Date.parse(r.at) - Date.parse(r.subscribedAt) < 18 * 864e5);
const refund = r => (yearOnly(r)
  ? `If you withdraw within 14 days of the change to yearly, we cancel your subscription and refund ${r.yearlyPaid ? `the ${r.yearlyPaid} you paid for the year` : 'your yearly payment in full'}. We write to you when that is done.`
  : 'If you withdraw within the 14-day period, we cancel your subscription and refund everything you paid for it. We write to you when that is done.');

function buildRequest(uid, email, user, name) {
  return {
    uid, name, email,
    plan: user.plan || 'free',
    stripeCustomerId: user.stripeCustomerId || null,
    subscribedAt: user.subscribedAt || null,
    yearlySince: yearlySince(user),
    yearlyPaid: (yearlySince(user) && user.yearlyPaid) || null,
    trialEndsAt: user.trialEndsAt || null,
    at: new Date().toISOString(),
    pending: true, customerEmailSent: false, ownerEmailSent: false,
  };
}

const publicView = (id, r) => ({ id, at: r.at, when: when(r.at), emailSent: r.customerEmailSent === true, yearOnly: yearOnly(r), yearlyPaid: r.yearlyPaid || null });

// ── The emails ────────────────────────────────────────────────────────────────

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// `rows` is a list of [label, value]; everything is plain text.
function message(to, subject, intro, rows, after) {
  return {
    from: FROM, reply_to: REPLY_TO, to, subject,
    text: [...intro, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', ...after].join('\n'),
    html: `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:24px;background:#ffffff;color:#0f172a;font:15px/1.6 -apple-system,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:560px;margin:0 auto;">
${intro.map(p => `<p>${esc(p)}</p>`).join('\n')}
<table cellpadding="6" style="border-collapse:collapse;font-size:15px;">
${rows.map(([k, v]) => `<tr><td style="color:#475569;vertical-align:top;">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('\n')}
</table>
${after.map(p => `<p>${esc(p)}</p>`).join('\n')}
</div></body></html>`,
  };
}

const contract = r => planName(r.plan) + (r.subscribedAt ? `, started on ${day(r.subscribedAt)}` : '') + (r.yearlySince ? `, yearly since ${day(r.yearlySince)}` : '');

// The acknowledgement the customer keeps.
function customerEmail(id, r) {
  return message(r.email, `We received your withdrawal from ${planName(r.plan)}`,
    ['We received your withdrawal. Please keep this email.'],
    [['Received', when(r.at)], ['Name', r.name], ['Account', r.email], ['Contract', contract(r)],
     ['Your statement', `I withdraw from my contract for ${planName(r.plan)}.`], ['Reference', id]],
    [refund(r),
     'If you did not ask for this, reply to this email.']);
}

function ownerEmail(id, r) {
  const days = start => Math.floor((Date.parse(r.at) - Date.parse(start)) / 864e5), from = r.subscribedAt ? days(r.subscribedAt) : null;
  return message(OWNER, `Withdrawal request: ${planName(r.plan)}`,
    ['A customer has withdrawn. Nothing has been cancelled or refunded: please do both in Stripe.'],
    [['Received', when(r.at)], ['Name', r.name], ['Account', r.email], ['Contract', contract(r)],
     ['Days since the subscription started', from === null ? 'unknown' : from],
     ...(r.yearlySince ? [['Days since the change to yearly', days(r.yearlySince)], ['To refund', yearOnly(r) ? `${r.yearlyPaid ? `${r.yearlyPaid}, the` : 'The'} yearly payment of ${day(r.yearlySince)}` : 'Everything that was paid for the subscription']] : []),
     ['Trial ends', r.trialEndsAt ? day(r.trialEndsAt) : 'unknown'],
     ['Refund due by', day(Date.parse(r.at) + 14 * 864e5)],
     ['Stripe', r.stripeCustomerId ? `https://dashboard.stripe.com/customers/${r.stripeCustomerId}` : 'no Stripe customer on this account'],
     ['Account ID', r.uid], ['Reference', id]],
    [r.customerEmailSent ? 'The customer has received the acknowledgement.' : 'The acknowledgement to the customer has not gone out yet. It is tried again every hour.']);
}

// Sends whichever of the two emails has not gone out. A refusal leaves the
// request pending, and withdrawal-emails.js tries again. The key stops Resend
// from sending the same email twice if the result could not be saved.
async function sendEmails(resend, ref, r, onRefused) {
  const id = ref.id;
  const send = async (kind, build) => {
    try {
      const { error } = (await resend.emails.send(build(id, r), { idempotencyKey: `withdrawal-${kind}-${id}` })) || {};
      if (!error) return true;
      console.error(`[withdrawal] ${kind} email refused: ${error.statusCode || ''} ${error.name || ''}`);
      await onRefused(kind, error.statusCode || 'refused');
    } catch (e) { console.error(`[withdrawal] ${kind} email failed: ${e.message}`); }
    return false;
  };
  if (!r.customerEmailSent) r.customerEmailSent = await send('customer', customerEmail);
  if (!r.ownerEmailSent) r.ownerEmailSent = await send('owner', ownerEmail);
  r.pending = !(r.customerEmailSent && r.ownerEmailSent);
  await ref.update({ customerEmailSent: r.customerEmailSent, ownerEmailSent: r.ownerEmailSent, pending: r.pending });
}

module.exports = { WITHDRAWAL_ON, customerStatus, yearlySince, yearOnly, requestId, buildRequest, publicView, sendEmails };
