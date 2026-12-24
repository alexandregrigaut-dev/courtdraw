// Where Stripe sends someone who backs out of checkout.
// Import with: const { cancelPathFor } = require('./_checkout-return');
//
// Why this exists
// ---------------
// cancel_url was `${PUBLIC_URL}/#pricing` for everybody. That is right for a
// visitor who clicked a plan on the marketing page, and wrong for a coach who
// was mid-drawing in the app: backing out dropped them on a sales page, with
// the board they had open nowhere in sight and nothing offering to take them
// back to it.
//
// The client now says which surface the checkout began on. That value arrives
// in a request body, so it is an enum resolved against this table and never a
// path or URL taken from the caller: cancel_url comes straight back as a link
// the customer is sent to, so accepting caller-supplied destinations would
// turn our own Stripe session into an open redirect carrying our domain's
// reputation. Anything unrecognised — missing, misspelled, an absolute URL, a
// protocol-relative '//evil.example', a traversal — falls back to pricing.
const CANCEL_PATHS = {
  app:     '/courtdraw-app.html?checkout_cancelled=1',
  pricing: '/#pricing',
};

function cancelPathFor(returnTo) {
  return (typeof returnTo === 'string' && Object.prototype.hasOwnProperty.call(CANCEL_PATHS, returnTo))
    ? CANCEL_PATHS[returnTo]
    : CANCEL_PATHS.pricing;
}

module.exports = { cancelPathFor, CANCEL_PATHS };
