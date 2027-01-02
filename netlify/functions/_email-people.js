// Who an automatic email is for, and when. Shared by drip-emails.js,
// reengagement-emails.js, weekly-digest.js and trial-emails.js. Nothing here sends anything.

const HOUR = 60 * 60 * 1000;

// The same rule as the app: a coach who joined a club has what the club pays
// for, although the plan of their own account says "free".
const hasPaidPlan = (user = {}) =>
  user.plan === 'pro' || user.plan === 'club' || (user.clubMember === true && !!user.clubId);

// Every checkout starts with a trial, so anybody who completed one has had it.
const hadTrial = (user = {}) =>
  !!(user.isTrialing || user.trialStartedAt || user.trialEndsAt || user.trialConverted || user.subscribedAt || user.stripeCustomerId);

// In a trial now, as the checkout wrote it down.
const inTrial = (user = {}, now = Date.now()) => user.isTrialing === true && Date.parse(user.trialEndsAt) > now;

const hasSession = (user = {}) => Number(user.sessionsCount) > 0;

// Never two automatic emails on two days in a row. The jobs run at 08:00, 09:00
// and 10:00 UTC, so after 36 hours there is always one free day in between. The
// emails of day 2, 5 and 10 never wait: they have one day only, and no other
// email is due that early.
const REST = 36 * HOUR;
const LAST_SENT = 'lastAutoEmailAt';   // ms, beside the marks for "already sent", which stay what they were
// Until this was written down, the monthly email left only its month. The last
// ones of that kind went out on 5 January 2027 at the latest.
const UNDATED = { month: '2027-01', at: Date.UTC(2027, 0, 5, 8) };
function mustRest(user, now) {
  const dates = [LAST_SENT, 'emailSentZeroPlaysSentAt', 'emailSentEmptySessionsSentAt'].map(f => Number(user[f]) || 0);
  if (!user[LAST_SENT] && user.digestSentMonth === UNDATED.month) dates.push(UNDATED.at);
  return now - Math.max(...dates) < REST;
}

module.exports = { hasPaidPlan, hadTrial, inTrial, hasSession, mustRest, LAST_SENT };
