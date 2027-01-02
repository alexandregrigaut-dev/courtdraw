// What the emails of a trial say about money and dates: read off the coach's own
// subscription at Stripe, in the currency they pay in. What Stripe does not say
// stays empty, and the email leaves it out. Nothing here is guessed.

const DAY = 24 * 60 * 60;
const WITHDRAWAL_DAYS = 14;   // terms.html, section 5: from the day the trial starts
const REMINDER_DAYS = 3;      // customer.subscription.trial_will_end

function formatMoney(unitAmount, currency) {
  if (typeof unitAmount !== 'number' || !currency) return '';
  try {
    const whole = unitAmount % 100 === 0;
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: String(currency).toUpperCase(),
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2
    }).format(unitAmount / 100);
  } catch (e) {
    return '';   // unrecognised currency — say it without a figure
  }
}

function formatDate(unixSeconds) {
  if (!unixSeconds) return '';
  try {
    return new Date(unixSeconds * 1000)
      .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) {
    return '';
  }
}

// `changed`: the plan changed in the middle of the trial, so the 14 days of the
// terms are already running and do not start "today".
function trialFacts(sub, { changed = false } = {}) {
  const item  = (sub.items && sub.items.data && sub.items.data[0]) || {};
  const price = item.price || {};
  const { interval, interval_count: count = 1 } = price.recurring || {};
  const start = sub.trial_start || sub.start_date || sub.created;
  // Newer API versions keep the period on the item, older ones on the subscription.
  const next  = item.current_period_end || sub.current_period_end;
  return {
    amount:       formatMoney(price.unit_amount, price.currency),
    today:        formatMoney(0, price.currency || sub.currency),
    every:        interval ? (count === 1 ? interval : `${count} ${interval}s`) : '',
    date:         formatDate(sub.trial_end),
    nextDate:     next > sub.trial_end ? formatDate(next) : '',
    withdrawDate: start ? formatDate(start + WITHDRAWAL_DAYS * DAY) : '',
    reminder:     sub.trial_end - Date.now() / 1000 > REMINDER_DAYS * DAY,
    changed,
  };
}

module.exports = { formatMoney, formatDate, trialFacts };
