// GA4 `sign_up`, fired once when an account is created — never on a login.
//
// There are five places a CourtDraw account can come into existence: the
// email/password form and the Google button on the sign-in page, two Google
// buttons on the club-invite page, and the inline Google popup in the paywall.
// Firebase uses the SAME call, signInWithPopup, whether the account is new or
// the person has signed in every day for a year, so "new" has to be decided
// deliberately at each of them. Deciding it in five places is five chances to
// get it wrong, so the rule lives here and each caller passes what it knows.
//
// Privacy: this sends no uid, no email, no username — only the method and the
// page it happened on, matching every other event in this app. The uid is used
// here purely as an in-memory key and is never put in the payload or in
// storage. Nothing new is persisted: the once-per-account guarantee needs no
// cookie, because Firebase reports isNewUser only for the credential that
// created the account, so a later sign-in cannot look like a sign-up.

const reported = new Set();

/**
 * @param {object}  signUp
 * @param {string}  signUp.method     'password' or 'google'
 * @param {boolean} signUp.isNewUser  from getAdditionalUserInfo(result), or
 *                                    true where the call only ever creates
 *                                    an account (registerUser)
 * @param {string}  signUp.uid        in-memory dedupe key; never transmitted
 * @param {string}  signUp.source     which surface the account came from
 * @returns {boolean} whether an event was sent, for tests and callers
 */
export function trackSignUp({ method, isNewUser, uid, source } = {}) {
  // Strict true only. An unknown value is treated as "not a sign-up": this
  // number gates ad spend, so a missed event is recoverable and an invented
  // one is not.
  if (isNewUser !== true) return false;

  // Guards a double-click or a retried popup inside one page session. Cross
  // session is already impossible, per the note above.
  if (uid) {
    if (reported.has(uid)) return false;
    reported.add(uid);
  }

  // Meta, by the same rule. It drops this unless the visitor accepted.
  if (typeof globalThis.reportToMeta === 'function') globalThis.reportToMeta('CompleteRegistration');

  // The page defines gtag inline before the tag loads, so it is normally
  // present even when an ad blocker eats googletagmanager. Still guarded:
  // analytics must never be the reason an account creation errors out.
  const send = typeof globalThis.gtag === 'function' ? globalThis.gtag : null;
  if (!send) return false;

  send('event', 'sign_up', {
    event_category: 'engagement',
    method,
    source,
  });
  return true;
}

// Test seam only.
export function _resetSignUpTracking() { reported.clear(); }
