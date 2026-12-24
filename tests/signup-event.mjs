// Tests for the GA4 `sign_up` event in src/signup-analytics.js, and for the
// wiring of it into every page that can create an account.
//
// The event did not exist before: there was no way to tell from GA4 how many
// accounts a given week produced, only how many people drew something. The
// hard part is not sending it, it is sending it exactly once and never for a
// login. Firebase uses the same call — signInWithPopup — whether the account
// is brand new or the coach signs in every morning, so a naive hook fires on
// every sign-in and the number means nothing.
//
// There are five places an account can be created, and a test that only
// covered the module would not notice one of them losing its hook, so the
// wiring is asserted against the page source too.
//
// Run: node tests/signup-event.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { trackSignUp, _resetSignUpTracking } from '../src/signup-analytics.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

let sent = [];
function resetWorld() {
  sent = [];
  _resetSignUpTracking();
  globalThis.gtag = (...args) => sent.push(args);
}
const events = () => sent.filter(a => a[0] === 'event' && a[1] === 'sign_up');
const paramsOf = (i = 0) => events()[i] && events()[i][2];

// ── The rule that matters: new accounts only ────────────────────────────────

test('a new account sends sign_up', () => {
  resetWorld();
  const did = trackSignUp({ method: 'google', isNewUser: true, uid: 'u1', source: 'login_page' });
  assert(did === true, 'it should report that it sent');
  assert(events().length === 1, `expected one event, got ${events().length}`);
});

test('a returning login sends nothing', () => {
  // The whole point. signInWithPopup looks identical for both.
  resetWorld();
  const did = trackSignUp({ method: 'google', isNewUser: false, uid: 'u1', source: 'login_page' });
  assert(did === false, 'it should report that it sent nothing');
  assert(events().length === 0, `a login is not a sign-up, got ${events().length}`);
});

test('an unknown isNewUser is treated as a login, not a sign-up', () => {
  // getAdditionalUserInfo returning nothing must not invent an account. This
  // number gates ad spend: a missed event is recoverable, an invented one is
  // not, because it inflates the denominator nobody later re-checks.
  resetWorld();
  for (const v of [undefined, null, 'true', 1]) {
    trackSignUp({ method: 'google', isNewUser: v, uid: 'u1', source: 'login_page' });
  }
  assert(events().length === 0, `only a real true may fire, got ${events().length}`);
});

// ── Once, and only once ─────────────────────────────────────────────────────

test('a double-clicked button sends one event, not two', () => {
  resetWorld();
  trackSignUp({ method: 'password', isNewUser: true, uid: 'u1', source: 'login_page' });
  trackSignUp({ method: 'password', isNewUser: true, uid: 'u1', source: 'login_page' });
  assert(events().length === 1, `expected one event, got ${events().length}`);
});

test('a second, different account still sends its own event', () => {
  // The dedupe must key on the account, not on "has this page ever fired".
  resetWorld();
  trackSignUp({ method: 'google', isNewUser: true, uid: 'u1', source: 'login_page' });
  trackSignUp({ method: 'google', isNewUser: true, uid: 'u2', source: 'login_page' });
  assert(events().length === 2, `expected two events, got ${events().length}`);
});

// ── Payload ─────────────────────────────────────────────────────────────────

test('it names the method and the surface', () => {
  resetWorld();
  trackSignUp({ method: 'password', isNewUser: true, uid: 'u1', source: 'club_invite' });
  const p = paramsOf();
  assert(p.method === 'password', `method was ${p.method}`);
  assert(p.source === 'club_invite', `source was ${p.source}`);
  assert(p.event_category === 'engagement', 'it should match the house event_category');
});

test('it sends no identifier of any kind', () => {
  // Every other event in this app is categorical only. The uid is a dedupe
  // key here and must not reach GA4.
  resetWorld();
  trackSignUp({ method: 'google', isNewUser: true, uid: 'uid-abc-123', source: 'login_page' });
  const blob = JSON.stringify(paramsOf());
  assert(!blob.includes('uid-abc-123'), `the uid must not be transmitted: ${blob}`);
  assert(!/@/.test(blob), `no address may appear: ${blob}`);
  for (const k of Object.keys(paramsOf())) {
    assert(['event_category', 'method', 'source'].includes(k), `unexpected parameter ${k}`);
  }
});

// ── It must never break an account creation ─────────────────────────────────

test('a blocked or missing gtag does not throw', () => {
  resetWorld();
  delete globalThis.gtag;
  const did = trackSignUp({ method: 'google', isNewUser: true, uid: 'u1', source: 'login_page' });
  assert(did === false, 'nothing was sent');
  globalThis.gtag = () => {};
});

test('it does not throw when called with nothing', () => {
  resetWorld();
  assert(trackSignUp() === false, 'an empty call is not a sign-up');
});

// ── Every account-creating surface is actually wired ────────────────────────

// page -> [expected sources, number of email/password sign-up forms on it]
const PAGES = {
  'login.html':         [['login_page'], 1],
  'join-club.html':     [['club_invite', 'club_code'], 0],
  'courtdraw-app.html': [['paywall_inline', 'paywall_email'], 1],
};

test('every page that creates an account imports the helper', () => {
  for (const page of Object.keys(PAGES)) {
    const src = fs.readFileSync(path.join(ROOT, page), 'utf8');
    assert(src.includes("from '/src/signup-analytics.js'"),
      `${page} does not import the sign_up helper`);
  }
});

test('every sign-in call site reports a sign-up', () => {
  // The count that matters: a popup call with no trackSignUp after it is a
  // surface whose accounts are invisible in GA4.
  for (const [page, [sources, emailForms]] of Object.entries(PAGES)) {
    const src = fs.readFileSync(path.join(ROOT, page), 'utf8');
    const popups = (src.match(/signInWithPopup\(/g) || []).length;
    const calls  = (src.match(/trackSignUp\(\{/g) || []).length;
    const expected = popups + emailForms;
    assert(calls === expected,
      `${page}: ${popups} popup + ${emailForms} email form(s) = ${expected} expected, `
      + `but ${calls} trackSignUp call(s)`);
    for (const s of sources) {
      assert(src.includes(`'${s}'`), `${page} is missing the ${s} source`);
    }
  }
});

test('each Google call site asks Firebase whether the user is new', () => {
  for (const page of Object.keys(PAGES)) {
    const src = fs.readFileSync(path.join(ROOT, page), 'utf8');
    assert(src.includes('getAdditionalUserInfo'),
      `${page} must import getAdditionalUserInfo to tell a sign-up from a login`);
    assert(!/isNewUser:\s*true[\s\S]{0,80}signInWithPopup/.test(src),
      `${page} hardcodes isNewUser on a popup path, which would fire on logins`);
  }
});

test('the password path is the only one allowed to assume a new account', () => {
  const src = fs.readFileSync(path.join(ROOT, 'login.html'), 'utf8');
  const hardcoded = (src.match(/isNewUser:\s*true/g) || []).length;
  assert(hardcoded === 1, `only registerUser may assume, found ${hardcoded}`);
  assert(/method: 'password', isNewUser: true/.test(src),
    'the hardcoded one must be the password form');
});

// ── Run ─────────────────────────────────────────────────────────────────────
let passed = 0, failed = 0;
for (const { name, fn } of tests) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n      ${e.message}`); failed++; }
}
console.log(`${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
