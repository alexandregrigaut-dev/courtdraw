/**
 * smoke.mjs — end-to-end smoke tests for CourtDraw.
 *
 * Covers the paths a broken deploy would hurt most: the app loading, the
 * first-run journey a new coach actually walks, and the four GA4 events the
 * activation funnel is measured with. Those events are the reason this file
 * exists — when `play_saved` read zero in GA4 we had no way to tell a real
 * user behaviour from a broken listener without hand-driving a browser.
 *
 * Deliberately dependency-free: the repo ships no node_modules and Netlify
 * publishes it as a static site, so these run against whatever Playwright the
 * environment provides rather than adding one to package.json.
 *
 *   node tests/smoke.mjs            # all suites
 *   node tests/smoke.mjs app        # only suites whose name contains "app"
 *
 * Exits non-zero on the first failing assertion in a test, but runs every
 * remaining test so one break doesn't hide the others.
 */

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = (p) => 'file://' + path.join(ROOT, p);

// ── Playwright lookup ────────────────────────────────────────────────────
// Installed globally in CI and in the dev container, not as a project dep.
function loadChromium() {
  const require = createRequire(import.meta.url);
  const candidates = [
    'playwright',
    'playwright-core',
    '/opt/node22/lib/node_modules/playwright/index.js',
  ];
  for (const id of candidates) {
    try { return require(id).chromium; } catch { /* try next */ }
  }
  throw new Error(
    'Playwright not found. Install it first:  npm i -g playwright && npx playwright install chromium'
  );
}

// PLAYWRIGHT_BROWSERS_PATH usually makes launch() work unaided; fall back to
// an explicit binary if the environment pins one.
async function launch(chromium) {
  try {
    return await chromium.launch();
  } catch (err) {
    const exe = process.env.CHROME_PATH || process.env.CHROMIUM_PATH;
    if (!exe) throw err;
    return await chromium.launch({ executablePath: exe });
  }
}

// ── Tiny assertion harness ───────────────────────────────────────────────
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function assertEq(actual, expected, msg) {
  if (actual !== expected) throw new Error(`${msg}\n    expected: ${expected}\n    actual:   ${actual}`);
}
function assertIncludes(haystack, needle, msg) {
  if (!haystack.includes(needle)) throw new Error(`${msg}\n    missing: ${needle}`);
}

// ── Shared helpers ───────────────────────────────────────────────────────

/** GA4 event names pushed to dataLayer so far, in order. */
const firedEvents = (page) => page.evaluate(() =>
  (window.dataLayer || []).map(a => (a && a[0] === 'event') ? a[1] : null).filter(Boolean));

/** Params of the most recent push of a given event name. */
const eventParams = (page, name) => page.evaluate((n) => {
  const hits = (window.dataLayer || []).filter(a => a && a[0] === 'event' && a[1] === n);
  return hits.length ? hits[hits.length - 1][2] : null;
}, name);

/** Open the app and walk past the first-run welcome overlay. */
async function openAppPastWelcome(page) {
  await page.goto(url('courtdraw-app.html'), { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#modal-welcome.open', { timeout: 15000 });
  await page.locator('#modal-welcome .modal-close').click();
  await page.waitForTimeout(700);
  // "Let's go" opens the court picker; the ✕ shouldn't, but close it if present.
  const picker = page.locator('#modal-court-picker.open .modal-close').first();
  if (await picker.count() && await picker.isVisible().catch(() => false)) {
    await picker.click();
    await page.waitForTimeout(400);
  }
}

/** Draw one stroke on the board. */
async function drawStroke(page) {
  const box = await page.locator('#drawing-canvas').boundingBox();
  assert(box, 'drawing canvas has no layout box');
  await page.mouse.move(box.x + 180, box.y + 180);
  await page.mouse.down();
  await page.mouse.move(box.x + 330, box.y + 280, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
}

// ── Tests: the app ───────────────────────────────────────────────────────

test('app: loads with a canvas and no page errors', async (page, errors) => {
  await page.goto(url('courtdraw-app.html'), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  assert(await page.locator('#drawing-canvas').count() === 1, 'expected exactly one #drawing-canvas');
  assertEq(errors.length, 0, `uncaught page errors: ${errors.join(' | ')}`);
});

test('app: first-run welcome overlay appears and dismisses', async (page) => {
  await page.goto(url('courtdraw-app.html'), { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#modal-welcome.open', { timeout: 15000 });
  assert(await page.locator('#modal-welcome').isVisible(), 'welcome overlay should be visible on first visit');
  await page.locator('#modal-welcome .modal-close').click();
  await page.waitForTimeout(600);
  assert(!(await page.locator('#modal-welcome.open').count()), 'welcome overlay should close on ✕');
  assertIncludes(await firedEvents(page), 'welcome_overlay_dismissed', 'dismissing should report itself');
});

test('app: drawing fires first_action (activation funnel entry point)', async (page) => {
  await openAppPastWelcome(page);
  await drawStroke(page);
  const fired = await firedEvents(page);
  assertIncludes(fired, 'first_action', 'drawing a stroke must fire first_action');
  assertIncludes(fired, 'first_draw', 'drawing a stroke must fire first_draw');
  const params = await eventParams(page, 'first_action');
  assertEq(params?.source, 'draw', 'first_action should record how the board was first touched');
});

test('app: first_action fires only once per session', async (page) => {
  await openAppPastWelcome(page);
  await drawStroke(page);
  await drawStroke(page);
  const count = (await firedEvents(page)).filter(n => n === 'first_action').length;
  assertEq(count, 1, 'first_action is a once-per-session event; a repeat would inflate the funnel');
});

test('app: Save button opens the dialog and fires save_dialog_opened', async (page) => {
  await openAppPastWelcome(page);
  await drawStroke(page);
  const save = page.locator('button[title="Save tactic"]');
  assert(await save.isVisible(), 'the Save button must be visible — the funnel depends on it');
  await save.click();
  await page.waitForTimeout(600);
  assert(await page.locator('#modal-save-quick').isVisible(), 'save dialog should open');
  assertIncludes(await firedEvents(page), 'save_dialog_opened', 'opening the save dialog must report itself');
  const params = await eventParams(page, 'save_dialog_opened');
  assertEq(params?.variant, 'quick', 'the toolbar Save opens the quick variant');
});

test('app: completing a save fires play_saved', async (page) => {
  await openAppPastWelcome(page);
  await drawStroke(page);
  await page.locator('button[title="Save tactic"]').click();
  await page.waitForTimeout(600);
  await page.locator('#modal-save-quick button[onclick*=quickSaveTactic]').click();
  await page.waitForTimeout(900);
  assertIncludes(await firedEvents(page), 'play_saved', 'confirming a save must fire play_saved');
  const params = await eventParams(page, 'play_saved');
  assertEq(params?.save_number, 1, 'the first save should be numbered 1');
});

// ── Tests: the save nudge ────────────────────────────────────────────────
// 6.7% of users who touch the board ever open the save dialog. The nudge is
// the experiment against that number, so its gating has to stay honest: it
// must not fire on a stray line, and it must route into the instrumented
// save path rather than a parallel one.

/** NUDGE_IDLE_MS is a top-level const, reachable in page scope but not on window. */
const nudgeIdleMs = (page) => page.evaluate(() => NUDGE_IDLE_MS);

test('nudge: does not fire below the object threshold', async (page) => {
  await openAppPastWelcome(page);
  await drawStroke(page);
  await drawStroke(page);                       // two objects — under the minimum
  await page.waitForTimeout(await nudgeIdleMs(page) + 2500);
  const fired = await firedEvents(page);
  assert(!fired.includes('save_nudge_shown'),
    'two strokes is not a play; the nudge must stay quiet');
});

test('nudge: fires once drawing stops, and routes into the save dialog', async (page) => {
  await openAppPastWelcome(page);
  await drawStroke(page);
  await drawStroke(page);
  await drawStroke(page);                       // at the minimum
  await page.waitForTimeout(await nudgeIdleMs(page) + 2500);

  const fired = await firedEvents(page);
  assertIncludes(fired, 'save_nudge_shown', 'three objects plus idle should nudge');
  const shown = await eventParams(page, 'save_nudge_shown');
  assertEq(shown?.objects_count, 3, 'the nudge should report how much was drawn');
  assert(await page.locator('#toast.show').count() === 1, 'the nudge should be visible as a toast');

  await page.locator('#toast-cta-btn').click();
  await page.waitForTimeout(600);
  const after = await firedEvents(page);
  assertIncludes(after, 'save_nudge_accepted', 'tapping the CTA should report acceptance');
  assertIncludes(after, 'save_dialog_opened', 'the CTA must open the real save dialog');
  assert(await page.locator('#modal-save-quick').isVisible(), 'save dialog should be open');
  const opened = await eventParams(page, 'save_dialog_opened');
  assertEq(opened?.source, 'nudge', 'nudge-driven opens must be attributable');
});

test('nudge: dismissing it reports the reason, and it does not return', async (page) => {
  await openAppPastWelcome(page);
  for (let i = 0; i < 3; i++) await drawStroke(page);
  await page.waitForTimeout(await nudgeIdleMs(page) + 2500);
  await page.locator('#toast-dismiss-btn').click();
  await page.waitForTimeout(400);
  const after = await firedEvents(page);
  assertIncludes(after, 'save_nudge_dismissed', 'dismissing should report itself');
  assertEq((await eventParams(page, 'save_nudge_dismissed'))?.method, 'button',
    'an active reject should be distinguishable from a timeout');

  // The ✕ handler used to hide the toast without clearing the auto-hide timer,
  // so the same dismissal reported twice — 'button' now, 'timeout' later. Wait
  // past the toast's own lifetime and confirm only one outcome was recorded.
  await page.waitForTimeout(await page.evaluate(() => NUDGE_VISIBLE_MS) + 2500);
  const settled = await firedEvents(page);
  assertEq(settled.filter(n => n === 'save_nudge_dismissed').length, 1,
    'one toast must yield exactly one outcome, or the funnel is unreadable');
  // Drawing again must not summon it a second time. Invoking the trigger
  // directly rather than idling again keeps the suite fast and asserts the
  // once-per-session guard itself, not the timer.
  await drawStroke(page);
  await page.evaluate(() => maybeShowSaveNudge());
  await page.waitForTimeout(400);
  const final = await firedEvents(page);
  assertEq(final.filter(n => n === 'save_nudge_shown').length, 1,
    'the nudge is once per session; a repeat would be nagging');
});

test('app: toolbar Save still reports itself as the toolbar', async (page) => {
  await openAppPastWelcome(page);
  await drawStroke(page);
  await page.locator('button[title="Save tactic"]').click();
  await page.waitForTimeout(600);
  assertEq((await eventParams(page, 'save_dialog_opened'))?.source, 'toolbar',
    'unattributed opens should not be credited to the nudge');
});

test('app: community library opens with plays rendered', async (page) => {
  // The 206-play library is the shortest path from a blank court to a first
  // save, so a silent failure here would be expensive and invisible.
  await openAppPastWelcome(page);
  await page.locator('#btn-pro-library').click();
  await page.waitForTimeout(900);
  assert(await page.locator('#community-library-modal.open').count() === 1,
    'the Community button should open #community-library-modal');
  // Bundled plays render from tactics-library.js; Firestore-published ones are
  // lazy-loaded and may be absent offline, so only assert on the bundled set.
  const cards = await page.locator('#community-library-modal [data-play-id], #community-library-modal .comm-card').count();
  assert(cards > 0, 'the library should render at least the bundled plays, not an empty grid');
});

// ── Tests: paywall reporting ─────────────────────────────────────────────
// openCourtPaywall() opened the modal directly and reported nothing, so the
// most likely wall in the product was invisible in analytics. These pin the
// reporting in place and keep `source` meaningful.

test('paywall: the locked-court wall reports itself', async (page) => {
  await openAppPastWelcome(page);
  await page.evaluate(() => openCourtPaywall('Tennis'));
  await page.waitForTimeout(400);
  assertIncludes(await firedEvents(page), 'paywall_shown',
    'the locked-court wall must report — it was silent before');
  const p = await eventParams(page, 'paywall_shown');
  assertEq(p?.source, 'locked_court', 'it must be attributable to the court lock');
  assert(await page.locator('#modal-paywall').isVisible(), 'and still actually open the modal');
});

test('paywall: triggers are distinguishable by source', async (page) => {
  await openAppPastWelcome(page);
  await page.evaluate(() => openPaywall('You have used all 3 free saves.', 'save_cap'));
  await page.waitForTimeout(300);
  const p = await eventParams(page, 'paywall_shown');
  assertEq(p?.source, 'save_cap', 'an explicit source should be reported verbatim');
  assert(String(p?.reason || '').includes('free saves'),
    'the user-facing sentence should still travel as `reason`');
});

test('paywall: an unlabelled trigger is reported as unspecified, not dropped', async (page) => {
  await openAppPastWelcome(page);
  await page.evaluate(() => openPaywall());
  await page.waitForTimeout(300);
  assertEq((await eventParams(page, 'paywall_shown'))?.source, 'unspecified',
    'a missing source should be visible as a gap, not absent');
});

// ── Tests: signing in without leaving the board ──────────────────────────
//
// GA4 for 1 Oct - 13 Nov: 83 people clicked Upgrade, 7 reached a checkout.
// The signed-out ones were sent to /login.html, which cost them the board
// they had just drawn — a guest's plays live under a guest key the signed-in
// app never reads back. These pin the replacement in place: the person stays
// on the page, and the navigation survives only as a fallback.

test('upgrade: a signed-out visitor is no longer navigated off their board', async (page) => {
  await openAppPastWelcome(page);
  await drawStroke(page);
  const before = page.url();
  await page.evaluate(() => { state.isPro = false; state.isClub = false; window.__currentUser = null; });
  await page.evaluate(() => startCheckout('proMonthly', 'save_cap'));
  await page.waitForTimeout(1800);   // longer than the old 1400ms redirect timer
  assertEq(page.url(), before, 'the old /login.html redirect is still firing');
  assert(await page.locator('#paywall-signin').isVisible(),
    'the inline sign-in step did not appear');
});

test('upgrade: the drawing is still there behind the sign-in step', async (page) => {
  // The whole point. Losing the board was the reason not to come back.
  await openAppPastWelcome(page);
  await drawStroke(page);
  const drawn = await page.evaluate(() => state.objects.length);
  assert(drawn > 0, 'nothing was drawn, so this test proves nothing');
  await page.evaluate(() => { state.isPro = false; state.isClub = false; window.__currentUser = null; });
  await page.evaluate(() => startCheckout('proYearly'));
  await page.waitForTimeout(600);
  assertEq(await page.evaluate(() => state.objects.length), drawn,
    'the board was cleared while asking them to sign in');
});

test('upgrade: the chosen plan is remembered so checkout can resume', async (page) => {
  await openAppPastWelcome(page);
  await page.evaluate(() => { state.isPro = false; state.isClub = false; window.__currentUser = null; });
  await page.evaluate(() => startCheckout('club', 'locked_court'));
  await page.waitForTimeout(400);
  assertEq(await page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout')), 'club',
    'the plan was not stored, so sign-in would land on no checkout');
  assertEq(await page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout_source')),
    'locked_court', 'the wall that sent them is no longer attributable');
});

test('upgrade: the plan list steps aside, but the Google button stays', async (page) => {
  // The sign-in button is itself a .pw-cta-primary nested in the panel, so a
  // careless selector hiding the plan CTA would hide the way forward too.
  await openAppPastWelcome(page);
  await page.evaluate(() => { state.isPro = false; state.isClub = false; window.__currentUser = null; });
  await page.evaluate(() => startCheckout('proMonthly'));
  await page.waitForTimeout(500);
  assert(await page.locator('#paywall-google-btn').isVisible(),
    'the sign-in button was hidden along with the plan buttons');
  assert(!(await page.locator('#modal-paywall .pw-sec-row').isVisible()),
    'the plan buttons are still showing underneath the sign-in step');
});

test('upgrade: backing out clears the stored plan', async (page) => {
  // Otherwise the next sign-in, for any reason, throws them into a checkout
  // they abandoned days earlier.
  await openAppPastWelcome(page);
  await page.evaluate(() => { state.isPro = false; state.isClub = false; window.__currentUser = null; });
  await page.evaluate(() => startCheckout('proMonthly'));
  await page.waitForTimeout(400);
  await page.evaluate(() => hidePaywallSignIn());
  await page.waitForTimeout(200);
  assertEq(await page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout')), null,
    'a stale checkout intent was left behind');
  assert(!(await page.locator('#paywall-signin').isVisible()), 'the sign-in step stayed open');
});

test('upgrade: a failed Google sign-in keeps the page, the drawing and the plan', async (page) => {
  // It used to send them to /login.html, which destroyed the drawing in order
  // to offer the same popup that had just failed.
  await openAppPastWelcome(page);
  await drawStroke(page);
  const drawn = await page.evaluate(() => JSON.stringify(state.objects));
  assert(JSON.parse(drawn).length > 0, 'nothing was drawn, so this test proves nothing');
  await page.evaluate(() => { state.isPro = false; state.isClub = false; window.__currentUser = null; });
  await page.evaluate(() => { window.__signInWithGoogleInline = async () =>
    ({ outcome: 'failed', code: 'auth/popup-blocked' }); });
  await page.evaluate(() => startCheckout('proMonthly'));
  await page.waitForTimeout(400);
  const before = page.url();

  await page.evaluate(() => paywallGoogleSignIn());
  await page.waitForTimeout(2300);         // the old redirect fired after 1200ms
  assertEq(page.url(), before, 'a failed popup navigated them off their board');
  assert(await page.locator('#paywall-signin').isVisible(), 'the sign-in step closed');
  assertEq(await page.evaluate(() => JSON.stringify(state.objects)), drawn, 'the drawing changed');
  assertEq(await page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout')), 'proMonthly',
    'the chosen plan was lost');
});

test('upgrade: a failed Google sign-in points to the email form', async (page) => {
  await openAppPastWelcome(page);
  await page.evaluate(() => { state.isPro = false; state.isClub = false; window.__currentUser = null; });
  await page.evaluate(() => { window.__signInWithGoogleInline = async () =>
    ({ outcome: 'failed', code: 'auth/popup-blocked' }); });
  await page.evaluate(() => startCheckout('proMonthly'));
  await page.waitForTimeout(400);
  await page.evaluate(() => paywallGoogleSignIn());
  await page.waitForTimeout(500);
  const err = page.locator('#paywall-signin-error');
  assert(await err.isVisible(), 'the message is not on screen');
  assertEq((await err.textContent()).trim(), 'Google did not open. Tap again, or use your email.',
    'the wrong message');
  assert(await page.locator('#paywall-email-form').isVisible(), 'the email form it points to is missing');
  assert(await page.locator('#paywall-google-btn').isEnabled(), 'they cannot tap Google again');
});

test('upgrade: closing the Google window is not treated as a failure', async (page) => {
  // Dismissing the popup is a decision, not an error. Bouncing them to a
  // login page for it would be worse than doing nothing.
  await openAppPastWelcome(page);
  await page.evaluate(() => { state.isPro = false; state.isClub = false; window.__currentUser = null; });
  await page.evaluate(() => { window.__signInWithGoogleInline = async () => 'dismissed'; });
  await page.evaluate(() => startCheckout('proMonthly'));
  await page.waitForTimeout(400);
  const before = page.url();
  await page.evaluate(() => paywallGoogleSignIn());
  await page.waitForTimeout(2200);
  assertEq(page.url(), before, 'a dismissed popup navigated them away anyway');
  assert(await page.locator('#paywall-google-btn').isEnabled(),
    'the button stayed disabled, so they cannot try again');
});

// ── Tests: work drawn before signing in ──────────────────────────────────
//
// Plays made as a visitor live under courtdraw_tactics_guest. The moment a
// uid exists the library is reloaded from courtdraw_tactics_<uid>, and
// nothing ever carried the guest copy across — so a coach who drew, saved,
// then made an account lost everything, with the guest copy still sitting in
// localStorage unread. Signing in now happens over the paywall with the board
// in view, so this would play out in front of them.

/** Put plays under the guest key, then sign a uid in and let __updatePro run. */
async function signInWith(page, guestPlays, uid = 'uid-test-1', existing = null) {
  return page.evaluate(({ guestPlays, uid, existing }) => {
    localStorage.setItem('courtdraw_tactics_guest', JSON.stringify(guestPlays));
    if (existing) localStorage.setItem('courtdraw_tactics_' + uid, JSON.stringify(existing));
    window.__currentUser = { uid };
    window.__updatePro(false, false, null, '', false, null, null, null);
    return {
      library: (state.savedTactics || []).map(t => t && t.name),
      guestKey: localStorage.getItem('courtdraw_tactics_guest'),
      stored: JSON.parse(localStorage.getItem('courtdraw_tactics_' + uid) || '[]').map(t => t.name),
    };
  }, { guestPlays, uid, existing });
}

test('guest plays: survive signing in', async (page) => {
  await openAppPastWelcome(page);
  const r = await signInWith(page, [
    { name: 'Puckout short', courtId: 'hurling', objects: [], tokens: [] },
    { name: 'Zone press', courtId: 'hurling', objects: [], tokens: [] },
  ]);
  assert(r.library.includes('Puckout short') && r.library.includes('Zone press'),
    `work drawn before signing in was lost: ${JSON.stringify(r.library)}`);
});

test('guest plays: are written to the account, not just held in memory', async (page) => {
  await openAppPastWelcome(page);
  const r = await signInWith(page, [{ name: 'Kickout', courtId: 'gaelic_football', objects: [], tokens: [] }]);
  assert(r.stored.includes('Kickout'),
    'the play is in the library but not saved, so it dies on reload');
});

test('guest plays: the guest key is cleared, so a second sign-in cannot duplicate them', async (page) => {
  await openAppPastWelcome(page);
  const r = await signInWith(page, [{ name: 'Kickout', courtId: 'gaelic_football', objects: [], tokens: [] }]);
  assertEq(r.guestKey, null, 'the guest copy was left behind and will be migrated again');
});

test('guest plays: a second account on the device does not inherit the first one', async (page) => {
  await openAppPastWelcome(page);
  await signInWith(page, [{ name: 'Mine', courtId: 'hurling', objects: [], tokens: [] }], 'uid-aaa');
  const second = await signInWith(page, [], 'uid-bbb');
  assert(!second.library.includes('Mine'),
    `the next account picked up the first one's drafts: ${JSON.stringify(second.library)}`);
});

test('guest plays: existing account plays are kept, not replaced', async (page) => {
  await openAppPastWelcome(page);
  const r = await signInWith(page,
    [{ name: 'From the guest board', courtId: 'hurling', objects: [], tokens: [] }],
    'uid-with-history',
    [{ name: 'Already saved', courtId: 'hurling', objects: [], tokens: [] }]);
  assert(r.library.includes('Already saved'), 'the account lost plays it already had');
  assert(r.library.includes('From the guest board'), 'the guest play did not arrive');
});

test('guest plays: a name clash keeps both copies', async (page) => {
  // Same name almost certainly means two different plays. Dropping either
  // would be losing work, which is the fault being fixed.
  await openAppPastWelcome(page);
  const r = await signInWith(page,
    [{ name: 'Zone defence', courtId: 'hurling', objects: [], tokens: [] }],
    'uid-clash',
    [{ name: 'Zone defence', courtId: 'hurling', objects: [], tokens: [] }]);
  assertEq(r.library.length, 2, `expected both copies, got ${JSON.stringify(r.library)}`);
  assert(r.library.includes('Zone defence'), 'the account copy was renamed or lost');
  assert(r.library.some(n => /^Zone defence \(\d\)$/.test(n)),
    `the guest copy should be kept under a numbered name: ${JSON.stringify(r.library)}`);
});

test('guest plays: a corrupt guest key does not break signing in', async (page) => {
  await openAppPastWelcome(page);
  const r = await page.evaluate(() => {
    localStorage.setItem('courtdraw_tactics_guest', '{not json');
    window.__currentUser = { uid: 'uid-corrupt' };
    window.__updatePro(false, false, null, '', false, null, null, null);
    return { library: state.savedTactics, guestKey: localStorage.getItem('courtdraw_tactics_guest') };
  });
  assert(Array.isArray(r.library), 'signing in threw on unreadable guest data');
  assertEq(r.guestKey, null, 'unreadable guest data should be cleared, not kept forever');
});

test('guest plays: signing out does not migrate anything', async (page) => {
  await openAppPastWelcome(page);
  const r = await page.evaluate(() => {
    localStorage.setItem('courtdraw_tactics_guest', JSON.stringify([{ name: 'Draft', objects: [], tokens: [] }]));
    window.__currentUser = null;
    window.__updatePro(false, false, null, '', false, null, null, null);
    return localStorage.getItem('courtdraw_tactics_guest');
  });
  assert(r && r.includes('Draft'), 'a signed-out visitor had their own drafts cleared');
});

// ── Tests: checkout ──────────────────────────────────────────────────────

/**
 * Put the page in a state where startCheckout() will run to completion:
 * a signed-in user, and a stubbed endpoint returning a same-page URL so the
 * final `location.href = url` sets the hash instead of navigating away.
 */
async function stubCheckout(page) {
  await page.evaluate(() => {
    window.__checkoutCalls = 0;
    window.__currentUser = { getIdToken: async () => 'test-token' };
    window.fetch = async (u) => {
      if (String(u).includes('create-checkout-session')) window.__checkoutCalls++;
      return { ok: true, json: async () => ({ url: '#checkout-stub' }) };
    };
  });
}

test('checkout: two quick taps create only one Stripe session', async (page) => {
  // One customer ended up with two subscriptions created a minute apart, one
  // of which had to be cancelled. There was no re-entry guard, and the
  // redirect does not happen soon enough to act as one.
  await openAppPastWelcome(page);
  await stubCheckout(page);
  await page.evaluate(() => { startCheckout('pro'); startCheckout('pro'); });
  await page.waitForTimeout(600);
  assertEq(await page.evaluate(() => window.__checkoutCalls), 1,
    'a double tap must not create a second checkout session');
});

test('checkout: a failed attempt can be retried', async (page) => {
  // The guard must not strand someone whose first attempt failed.
  await openAppPastWelcome(page);
  await page.evaluate(() => {
    window.__checkoutCalls = 0;
    window.__currentUser = { getIdToken: async () => 'test-token' };
    window.fetch = async (u) => {
      if (String(u).includes('create-checkout-session')) window.__checkoutCalls++;
      return { ok: false, status: 500, json: async () => ({}) };
    };
  });
  await page.evaluate(() => startCheckout('pro'));
  await page.waitForTimeout(400);
  await page.evaluate(() => startCheckout('pro'));
  await page.waitForTimeout(400);
  assertEq(await page.evaluate(() => window.__checkoutCalls), 2,
    'after a failure the guard must release so the user can try again');
});

test('checkout: begin_checkout reports which wall sent them', async (page) => {
  // paywall_shown.source says which wall was SHOWN. This says which one
  // produced a payment attempt — a different question, and the one that pays.
  await openAppPastWelcome(page);
  await stubCheckout(page);
  await page.evaluate(() => openPaywall('You have used all 3 free saves.', 'save_cap'));
  await page.waitForTimeout(200);
  await page.evaluate(() => startCheckout('pro'));
  await page.waitForTimeout(500);
  assertEq((await eventParams(page, 'begin_checkout'))?.source, 'save_cap',
    'the triggering wall should travel through to the payment attempt');
});

test('checkout: a locked court reports itself at checkout too', async (page) => {
  await openAppPastWelcome(page);
  await stubCheckout(page);
  await page.evaluate(() => openCourtPaywall('tennis'));
  await page.waitForTimeout(200);
  await page.evaluate(() => startCheckout('pro'));
  await page.waitForTimeout(500);
  assertEq((await eventParams(page, 'begin_checkout'))?.source, 'locked_court',
    'the court wall should be distinguishable from every other trigger');
});

test('checkout: one started from no wall at all says so', async (page) => {
  // Must not borrow the label of whatever wall happened to be shown last, or
  // the comparison between triggers is worthless.
  await openAppPastWelcome(page);
  await stubCheckout(page);
  await page.evaluate(() => startCheckout('pro'));
  await page.waitForTimeout(500);
  assertEq((await eventParams(page, 'begin_checkout'))?.source, 'direct',
    'a checkout with no preceding paywall should report itself as direct');
});

test('checkout: the source survives the sign-in round trip', async (page) => {
  // A signed-out click stores the intent, redirects to login, and resumes on
  // return — by which point the page has reloaded and the in-memory source is
  // gone. Without this the resumed checkout reports the wrong trigger.
  await openAppPastWelcome(page);
  await page.evaluate(() => { window.__currentUser = null; });
  await page.evaluate(() => openPaywall('All 3 saves used.', 'save_cap'));
  await page.waitForTimeout(200);
  await page.evaluate(() => startCheckout('pro'));
  await page.waitForTimeout(300);
  const stored = await page.evaluate(() => ({
    plan:   localStorage.getItem('courtdraw_pending_checkout'),
    source: localStorage.getItem('courtdraw_pending_checkout_source'),
  }));
  assertEq(stored.plan, 'pro', 'the intended plan should be held for after sign-in');
  assertEq(stored.source, 'save_cap', 'and so should the wall that triggered it');
});

/** Load success.html with given query params, capturing fbq and gtag calls. */
async function openSuccess(page, query) {
  await page.addInitScript(() => {
    window.__fbq = [];
    window.fbq = (...a) => window.__fbq.push(a);
  });
  await page.goto(url('success.html') + query, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  return page.evaluate(() => window.__fbq.filter(a => a[0] === 'track' && a[1] === 'StartTrial')[0]?.[2] || null);
}

test('success: Meta is told the real price, not a placeholder', async (page) => {
  // Every Pro trial used to report €6 because the value was pinned to 0 server
  // side and this page fell back to a constant — so the €49 annual plan, the
  // more valuable of the two, was reported as the cheaper one.
  const p = await openSuccess(page, '?session_id=cs_test&plan=pro&value=49&interval=year&trial=true');
  assert(p, 'StartTrial should fire for a trial');
  assertEq(p.value, 49, 'the value should be the real first charge');
  assertEq(p.currency, 'EUR', 'currency should be stated');
});

test('success: a year of a monthly plan is twelve charges, a year of an annual plan is one', async (page) => {
  // predicted_ltv multiplied every figure by twelve regardless of interval, so
  // a €99/year Club trial was reported to Meta as €1,188 of lifetime value.
  const monthly = await openSuccess(page, '?session_id=cs_test&plan=pro&value=6&interval=month&trial=true');
  assertEq(monthly.predicted_ltv, 72, 'twelve months of a €6 plan is €72');
});

test('success: an annual plan is not multiplied by twelve', async (page) => {
  const club = await openSuccess(page, '?session_id=cs_test&plan=club&value=99&interval=year&trial=true');
  assertEq(club.value, 99, 'the Club charge is €99');
  assertEq(club.predicted_ltv, 99, 'a year of a €99/year plan is €99, not €1188');
});

test('success: a missing interval is treated as monthly, not as free', async (page) => {
  // An old link, or a session created before this parameter existed.
  const p = await openSuccess(page, '?session_id=cs_test&plan=pro&value=6&trial=true');
  assertEq(p.value, 6, 'the value should still be reported');
  assertEq(p.predicted_ltv, 72, 'and annualised on the safer assumption');
});

test('checkout: success.html claims no sale it cannot see', async () => {
  // Every plan is sold as a trial, so this page is only ever reached at the
  // start of one and a 'purchase' here can never fire. It carried exactly that
  // branch for the life of the site, which is why GA4 reported no revenue. The
  // real sale is reported from webhook.js when the trial converts.
  const fs = await import('node:fs');
  const html = fs.readFileSync(path.join(ROOT, 'success.html'), 'utf8');
  assert(!/gtag\(\s*'event'\s*,\s*'purchase'/.test(html),
    "success.html must not fire a 'purchase' — no charge happens on this page");
  assert(!/fbq\(\s*'track'\s*,\s*'Purchase'/.test(html),
    "success.html must not fire a Pixel Purchase — no charge happens on this page");
  assert(/trial_start/.test(html), 'it should still report the trial start');

  const webhook = fs.readFileSync(path.join(ROOT, 'netlify/functions/webhook.js'), 'utf8');
  assert(/sendGa4Event\([^)]*'purchase'/s.test(webhook),
    'the sale must be reported from the webhook, where the charge actually happens');
});

// ── Tests: internal linking ──────────────────────────────────────────────

test('social: every og:image points at a file that exists', async () => {
  // profile.html, community.html and play-page.js all pointed at
  // /og-image.png. The file lives at /assets/og-image.png, so the three most
  // shareable surfaces on the site — the community library, coach profiles and
  // all 210 play pages — offered a 404 as their preview image. Nothing breaks
  // visibly: the page loads, the tag is present, the card is just blank.
  const fs = await import('node:fs');
  const files = [
    ...fs.readdirSync(ROOT).filter(f => f.endsWith('.html')),
    'netlify/functions/play-page.js',
  ];
  const broken = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of src.matchAll(/og:image"\s+content="([^"]+)"/g)) {
      const asset = m[1]
        .replace(/^https?:\/\/[^/]+/, '')
        .replace(/^\$\{SITE\}/, '')
        .replace(/^\//, '');
      if (!asset || /^\$\{/.test(asset)) continue;   // fully dynamic, nothing to check
      if (!fs.existsSync(path.join(ROOT, asset))) broken.push(`${f} -> /${asset}`);
    }
  }
  assert(broken.length === 0, `og:image pointing at missing files:\n      ${broken.join('\n      ')}`);
});

test('email: every CTA points at something the app actually does', async () => {
  // A re-engagement email whose CTA reads "Start a session" pointed at
  // /courtdraw-app.html#sessions. No such anchor exists — the session planner
  // is a modal — so the link opened the board and left the coach to find the
  // feature. One account out of 119 has ever used the session planner.
  //
  // Checks three things per CTA: the page exists, a #fragment has a matching
  // id, and a ?param is actually read by that page.
  const fs = await import('node:fs');
  const email = fs.readFileSync(path.join(ROOT, 'netlify/functions/send-email.js'), 'utf8');

  const urls = [...email.matchAll(/ctaUrl:\s*`\$\{APP_URL\}([^`]*)`/g)].map(m => m[1]);
  assert(urls.length >= 6, `expected the CTA set, found ${urls.length}`);

  const broken = [];
  for (const raw of new Set(urls)) {
    const [beforeHash, frag] = raw.split('#');
    const [rawPath, query]   = beforeHash.split('?');
    const file = (rawPath === '' || rawPath === '/') ? 'index.html' : rawPath.replace(/^\//, '');

    let html;
    try { html = fs.readFileSync(path.join(ROOT, file), 'utf8'); }
    catch { broken.push(`${raw} -> ${file} does not exist`); continue; }

    if (frag && !new RegExp(`id=["']${frag}["']`).test(html)) {
      broken.push(`${raw} -> no id="${frag}" in ${file}`);
    }
    if (query) {
      const key = query.split('=')[0];
      // The page has to read the parameter for the deep link to mean anything.
      if (!new RegExp(`get\\(['"]${key}['"]\\)`).test(html)) {
        broken.push(`${raw} -> ${file} never reads the "${key}" parameter`);
      }
    }
  }
  assert(broken.length === 0, `dead email CTAs:\n      ${broken.join('\n      ')}`);
});

test('activity: a free user\'s saves are tracked, not only a paying one\'s', async () => {
  // recentActivity began as weekly-digest fuel for Pro/Club, so its writer was
  // plan-gated. Two readers have since treated it as a signal about everyone:
  // reengagement-emails.js calls an empty array "zero plays drawn", and
  // user-activation-stats.js counts it as everSavedAPlay. With the gate in
  // place a free user who drew every day still looked like they had never
  // started, and was emailed accordingly.
  const fs = await import('node:fs');
  const app = fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8');

  const gated = /\(\s*state\.isPro\s*\|\|\s*state\.isClub\s*\)\s*&&\s*typeof window\.__trackPlaySaved/;
  assert(!gated.test(app),
    'the play-save tracker is plan-gated again — free users will look permanently inactive');
  assert(app.includes("typeof window.__trackPlaySaved === 'function'"),
    'the play-save tracker call site is gone');
  assert(app.includes('window.__trackPlaySaved(name, sport)'),
    'the play-save tracker is no longer called on save');
});

test('activity: the readers of recentActivity still treat it as universal', async () => {
  // The guard above is only worth having while these two still read the field
  // for every user. If either becomes plan-aware, the coupling changes and
  // that test should be revisited rather than silently kept.
  const fs = await import('node:fs');
  const reengage = fs.readFileSync(path.join(ROOT, 'netlify/functions/reengagement-emails.js'), 'utf8');
  const stats    = fs.readFileSync(path.join(ROOT, 'netlify/functions/user-activation-stats.js'), 'utf8');
  assert(/hasZeroPlays\s*=\s*!Array\.isArray\(userData\.recentActivity\)/.test(reengage),
    'the zero-plays trigger no longer reads recentActivity the way the tracker assumes');
  assert(/Array\.isArray\(data\.recentActivity\)/.test(stats),
    'the activation stats no longer count recentActivity the way the tracker assumes');
});

test('seo: every sport page passes authority to the guides and the library', async () => {
  // The sport pages are where the organic traffic lands. Before this they
  // linked only to each other, so the guides — which exist to convert — and
  // the plays library got none of it.
  const fs = await import('node:fs');
  const pages = fs.readdirSync(ROOT).filter(d => d.endsWith('-tactics-board'));
  assert(pages.length >= 30, `expected the full sport set, found ${pages.length}`);

  const thin = [];
  for (const dir of pages) {
    const html = fs.readFileSync(path.join(ROOT, dir, 'index.html'), 'utf8');
    const guideLinks = [...html.matchAll(/href="\/guides\/([a-z0-9-]*)\/?"/g)].map(m => m[1]);
    const named = guideLinks.filter(Boolean);           // excludes the /guides/ index
    if (named.length < 3) thin.push(`${dir}: ${named.length} guide links`);
    if (!/href="\/community"/.test(html)) thin.push(`${dir}: no link to the plays library`);
  }
  assert(thin.length === 0, `sport pages must pass authority onward:\n  ${thin.join('\n  ')}`);
});

test('seo: no sport page links to a guide that does not exist', async () => {
  // A dead internal link wastes the crawl and the click. Slugs are typed by
  // hand into a generator, so this is the check that catches a typo.
  const fs = await import('node:fs');
  const broken = [];
  for (const dir of fs.readdirSync(ROOT).filter(d => d.endsWith('-tactics-board'))) {
    const html = fs.readFileSync(path.join(ROOT, dir, 'index.html'), 'utf8');
    for (const [, slug] of html.matchAll(/href="\/guides\/([a-z0-9-]+)\/?"/g)) {
      if (!fs.existsSync(path.join(ROOT, 'guides', slug, 'index.html'))) {
        broken.push(`${dir} → /guides/${slug}/`);
      }
    }
  }
  assert(broken.length === 0, `links to guides that do not exist:\n  ${broken.join('\n  ')}`);
});

test('seo: no sport page links the same guide twice', async () => {
  // Two of the 34 pages already linked a guide in their own prose, and both
  // happened to be sports with a specific guide in the mapping — so adding
  // the block blind gave them the same link twice. A duplicate internal link
  // is not fatal, but it reads as padding to a reader and to a crawler, and
  // nothing else here would have noticed.
  const fs = await import('node:fs');
  const dupes = [];
  for (const dir of fs.readdirSync(ROOT).filter(d => d.endsWith('-tactics-board'))) {
    const html = fs.readFileSync(path.join(ROOT, dir, 'index.html'), 'utf8');
    const seen = new Map();
    for (const [, slug] of html.matchAll(/href="\/guides\/([a-z0-9-]+)\/?"/g)) {
      seen.set(slug, (seen.get(slug) || 0) + 1);
    }
    for (const [slug, count] of seen) {
      if (count > 1) dupes.push(`${dir} links /guides/${slug}/ ${count} times`);
    }
  }
  assert(dupes.length === 0, `duplicate guide links:\n  ${dupes.join('\n  ')}`);
});

test('seo: a sport with its own guide gets it, not a generic one', async () => {
  // The point of the sport-specific mapping. A padel guide on the ice hockey
  // page would be filler, and a tennis page without the tennis guides wastes
  // the best match it has.
  const fs = await import('node:fs');
  const read = (d) => fs.readFileSync(path.join(ROOT, d, 'index.html'), 'utf8');

  assertIncludes(read('tennis-tactics-board'), '/guides/tennis-drill-diagrams-for-coaches/',
    'the tennis page should link the tennis drill guide');
  assertIncludes(read('padel-tactics-board'), '/guides/padel-positioning-drills-for-beginners/',
    'the padel page should link the padel guide');
  assert(!read('ice-hockey-tactics-board').includes('padel-positioning-drills'),
    'an unrelated sport guide must not appear as filler');
});

// ── Tests: marketing pages ───────────────────────────────────────────────

test('pages: landing page renders without errors or horizontal overflow', async (page, errors) => {
  await page.goto(url('index.html'), { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  assertEq(errors.length, 0, `uncaught page errors: ${errors.join(' | ')}`);
  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)),
    'landing page should not scroll horizontally at 1280px');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)),
    'landing page should not scroll horizontally at 390px');
});

test('pages: compare page table survives at phone width', async (page) => {
  await page.goto(url('compare/index.html'), { waitUntil: 'load' });
  await page.waitForTimeout(800);
  assert(await page.locator('table.cmp tbody tr').count() >= 5, 'comparison table should have its rows');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)),
    'the wide table must scroll inside .table-wrap, not push the page sideways');
  assert(await page.evaluate(() => {
    const w = document.querySelector('.table-wrap');
    return !!w && w.scrollWidth > w.clientWidth;
  }), '.table-wrap should be the thing that scrolls');
});

test('pages: clubs page renders with its pricing maths intact', async (page) => {
  await page.goto(url('clubs/index.html'), { waitUntil: 'load' });
  await page.waitForTimeout(800);

  assert((await page.locator('h1').innerText()).length > 10, 'clubs page should have an h1');
  assert(await page.locator('.club-maths .cm-row').count() === 2,
    'the break-even block should show both rows (two Pro vs one Club)');

  // the whole argument of the page is that these two numbers sit side by side
  const vals = await page.locator('.club-maths .cm-val').allInnerTexts();
  assert(vals.some(v => v.includes('98')) && vals.some(v => v.includes('99')),
    `break-even block should contrast 98 against 99, got ${JSON.stringify(vals)}`);

  // FAQ markup must stay in step with the FAQPage schema or the rich result breaks
  const onPage = await page.locator('.faq-item').count();
  const inSchema = await page.evaluate(() => {
    for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
      for (const node of (JSON.parse(el.textContent)['@graph'] || [])) {
        if (node['@type'] === 'FAQPage') return node.mainEntity.length;
      }
    }
    return -1;
  });
  assert(onPage === 5 && inSchema === 5,
    `FAQ count must match schema: ${onPage} on page, ${inSchema} in JSON-LD`);

  assert(await page.locator('.nav-links a[href="/clubs/"]').count() === 1,
    'clubs page should be reachable from the global nav');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)),
    'clubs page should not scroll horizontally at 390px');
});

test('pages: 5-a-side page deep-links the right court and keeps FAQ schema in step', async (page) => {
  await page.goto(url('5-a-side-tactics-board/index.html'), { waitUntil: 'load' });
  await page.waitForTimeout(800);

  // the whole point of the page is to open the 5-a-side pitch, not futsal
  const params = await page.evaluate(() => [...new Set(
    [...document.querySelectorAll('a[href*="courtdraw-app"]')].map(a => new URL(a.href).search))]);
  assert(params.length === 1 && params[0] === '?court=futsal_mini',
    `every CTA should open the 5-a-side court, got ${JSON.stringify(params)}`);

  // FAQ rich result is dropped if the schema and the visible text disagree
  const faq = await page.evaluate(() => {
    const onPage = [...document.querySelectorAll('.faq-item h3')].map(h => h.textContent.trim());
    let schema = null;
    for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
      for (const node of (JSON.parse(el.textContent)['@graph'] || [])) {
        if (node['@type'] === 'FAQPage') schema = node.mainEntity.map(q => q.name.trim());
      }
    }
    return { onPage, schema };
  });
  assert(faq.schema && faq.onPage.length === 5 && JSON.stringify(faq.schema) === JSON.stringify(faq.onPage),
    `FAQ schema must match the visible questions:\n  page:   ${JSON.stringify(faq.onPage)}\n  schema: ${JSON.stringify(faq.schema)}`);

  // class names must match the shared sport-page stylesheet, or the page renders unstyled
  assert(await page.evaluate(() => {
    const el = document.querySelector('.how-num');
    return el ? getComputedStyle(el).borderRadius : 'MISSING';
  }) === '50%', '.how-num must exist and pick up the shared sport-page stylesheet');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)),
    '5-a-side page should not scroll horizontally at 390px');
});

test('trial notice: stays quiet while the charge is still far off', async (page) => {
  await page.goto(url('courtdraw-app.html'), { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  const shown = await page.evaluate(() => {
    const far = new Date(Date.now() + 6 * 86400000).toISOString();
    maybeShowTrialBanner({ isTrialing: true, trialEndsAt: far, plan: 'club', trialAmount: 9900, trialCurrency: 'EUR' });
    return document.getElementById('trial-banner').classList.contains('show');
  });
  assert(shown === false, 'banner should not appear 6 days out — only inside the last 3');
});

test('trial notice: states the charge in the customer\'s own currency', async (page) => {
  await page.goto(url('courtdraw-app.html'), { waitUntil: 'load' });
  await page.waitForTimeout(1200);

  // The app bills in five currencies. Showing a US customer a euro figure would
  // be worse than showing none, so each case asserts the symbol it must carry
  // and that it carries no other currency's.
  const cases = [
    { currency: 'EUR', amount: 9900, mustHave: '€',   mustNotHave: ['$', '£'] },
    { currency: 'USD', amount: 10900, mustHave: '$',  mustNotHave: ['€', '£'] },
    { currency: 'GBP', amount: 8500, mustHave: '£',   mustNotHave: ['€', '$'] },
  ];
  for (const c of cases) {
    const text = await page.evaluate((c) => {
      try { localStorage.removeItem('courtdraw_trial_notice_hidden'); } catch {}
      document.getElementById('trial-banner').classList.remove('show');
      const soon = new Date(Date.now() + 2 * 86400000).toISOString();
      maybeShowTrialBanner({ isTrialing: true, trialEndsAt: soon, plan: 'club',
                             trialAmount: c.amount, trialCurrency: c.currency });
      const el = document.getElementById('trial-banner');
      return el.classList.contains('show') ? el.innerText : null;
    }, c);
    assert(text, `banner should appear 2 days out for ${c.currency}`);
    assert(text.includes(c.mustHave), `${c.currency} notice should show ${c.mustHave}, got: ${text}`);
    for (const wrong of c.mustNotHave) {
      assert(!text.includes(wrong), `${c.currency} notice must not show ${wrong}, got: ${text}`);
    }
    assert(/\b99|109|85\b/.test(text.replace(/[^0-9]/g, ' ')), `notice should carry the amount, got: ${text}`);
  }
});

test('trial notice: shows no figure rather than a wrong one', async (page) => {
  await page.goto(url('courtdraw-app.html'), { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  const r = await page.evaluate(() => ({
    missing: formatTrialAmount(undefined, 'EUR'),
    noCurrency: formatTrialAmount(9900, null),
    bogus: formatTrialAmount(9900, 'NOTACURRENCY'),
    good: formatTrialAmount(9900, 'EUR'),
  }));
  assert(r.missing === null && r.noCurrency === null && r.bogus === null,
    `incomplete or invalid price data must yield null, got ${JSON.stringify(r)}`);
  assert(typeof r.good === 'string' && r.good.includes('99'), `valid data should format, got ${r.good}`);

  // and the banner still renders, just without an amount
  const text = await page.evaluate(() => {
    try { localStorage.removeItem('courtdraw_trial_notice_hidden'); } catch {}
    const soon = new Date(Date.now() + 2 * 86400000).toISOString();
    maybeShowTrialBanner({ isTrialing: true, trialEndsAt: soon, plan: 'pro' });
    const el = document.getElementById('trial-banner');
    return el.classList.contains('show') ? el.innerText : null;
  });
  assert(text && /trial ends/i.test(text), 'banner should still warn when the amount is unknown');
  assert(!/[€$£]/.test(text), `must not invent a currency figure, got: ${text}`);
});

test('trial notice: never shows for someone who is not trialing', async (page) => {
  await page.goto(url('courtdraw-app.html'), { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  const anyShown = await page.evaluate(() => {
    const soon = new Date(Date.now() + 2 * 86400000).toISOString();
    const el = document.getElementById('trial-banner');
    for (const data of [
      {},                                                        // no plan data at all
      { isTrialing: false, trialEndsAt: soon, plan: 'pro' },      // paid, not trialing
      { isTrialing: true, plan: 'pro' },                          // trialing but no end date
      { isTrialing: true, trialEndsAt: 'not-a-date', plan: 'pro' },
      { isTrialing: true, trialEndsAt: new Date(Date.now() - 86400000).toISOString(), plan: 'pro' }, // already over
    ]) {
      el.classList.remove('show');
      maybeShowTrialBanner(data);
      if (el.classList.contains('show')) return JSON.stringify(data);
    }
    return null;
  });
  assert(anyShown === null, `banner shown for a non-trialing case: ${anyShown}`);
});

test('trial notice: dismissing it keeps it away for the rest of the day', async (page) => {
  await page.goto(url('courtdraw-app.html'), { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  const r = await page.evaluate(() => {
    try { localStorage.removeItem('courtdraw_trial_notice_hidden'); } catch {}
    const soon = new Date(Date.now() + 2 * 86400000).toISOString();
    const data = { isTrialing: true, trialEndsAt: soon, plan: 'club', trialAmount: 9900, trialCurrency: 'EUR' };
    const el = document.getElementById('trial-banner');

    maybeShowTrialBanner(data);
    const afterFirst = el.classList.contains('show');

    dismissTrialBanner();
    const afterDismiss = el.classList.contains('show');

    maybeShowTrialBanner(data);          // same day — must stay away
    const afterRetry = el.classList.contains('show');

    // a later day is a fresh decision
    try { localStorage.setItem('courtdraw_trial_notice_hidden', '1999-01-01'); } catch {}
    maybeShowTrialBanner(data);
    const afterNewDay = el.classList.contains('show');

    return { afterFirst, afterDismiss, afterRetry, afterNewDay };
  });
  assert(r.afterFirst === true,  'banner should show first time');
  assert(r.afterDismiss === false, 'dismiss should hide it');
  assert(r.afterRetry === false, 'it must not come back the same day');
  assert(r.afterNewDay === true, 'a new day should surface it again — the charge is closer, not further');
});

test('trial notice: is actually readable in all three layouts', async (page) => {
  // The logic tests above all passed while this banner was rendering clipped
  // underneath a fixed, full-bleed #board-area on mobile — they only asserted
  // the `show` class. Mobile portrait and landscape are immersive layouts where
  // the board is fixed and the header is translated off-screen, so a banner in
  // normal flow ends up behind the court. This asserts it is really on top and
  // really legible.
  for (const [label, width, height] of [['portrait', 390, 844], ['landscape', 844, 390], ['desktop', 1280, 800]]) {
    await page.setViewportSize({ width, height });
    await page.goto(url('courtdraw-app.html'), { waitUntil: 'load' });
    await page.waitForTimeout(1200);

    const r = await page.evaluate(() => {
      document.querySelectorAll('.modal-backdrop.open, #modal-welcome.open')
        .forEach(m => m.classList.remove('open'));
      try { localStorage.removeItem('courtdraw_trial_notice_hidden'); } catch {}
      const soon = new Date(Date.now() + 2 * 86400000).toISOString();
      maybeShowTrialBanner({ isTrialing: true, trialEndsAt: soon, plan: 'club',
                             trialAmount: 9900, trialCurrency: 'EUR' });
      const el = document.getElementById('trial-banner');
      const box = el.getBoundingClientRect();
      // whatever is painted at the banner's own position must be the banner
      const probe = document.elementFromPoint(Math.round(box.left + 20),
                                              Math.round(box.top + box.height / 2));
      const btn = el.querySelector('.tb-btn').getBoundingClientRect();
      return {
        visible: box.height > 0 && box.width > 0,
        onScreen: box.top >= 0 && box.bottom <= innerHeight,
        clipped: el.scrollHeight > el.clientHeight + 1,
        covered: !(probe && el.contains(probe)),
        buttonReachable: btn.width > 0 && btn.right <= innerWidth + 1,
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });

    assert(r.visible,  `${label}: banner should have a visible box`);
    assert(r.onScreen, `${label}: banner should sit fully inside the viewport`);
    assert(!r.clipped, `${label}: banner text is clipped — it would be unreadable`);
    assert(!r.covered, `${label}: banner is painted underneath another element`);
    assert(r.buttonReachable, `${label}: the Manage button must be reachable`);
    assert(r.overflowX === 0, `${label}: banner must not push the page sideways`);
  }
});

test('paywall: leads with the limit people actually hit', async (page) => {
  await page.goto(url('courtdraw-app.html'), { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  const r = await page.evaluate(() => {
    document.querySelectorAll('.modal-backdrop.open, #modal-welcome.open').forEach(m => m.classList.remove('open'));
    openPaywall('test', 'locked_court');
    const cells = [...document.querySelectorAll('.pw-grid .pw-cell')];
    const first = cells[0];
    return {
      count: cells.length,
      flagship: first.querySelector('.pw-feat').textContent.trim(),
      flagshipFullWidth: (first.getAttribute('style') || '').includes('1/-1'),
      order: cells.map(c => c.querySelector('.pw-feat').textContent.trim()),
    };
  });
  assert(r.count >= 6, `paywall should list the Pro features, got ${r.count} cells`);
  assert(/38\+?\s*sports|courts/i.test(r.flagship),
    `the headline slot should be the locked-court limit, got "${r.flagship}"`);
  assert(r.flagshipFullWidth, 'the headline cell should span the grid');
  // Publishing is the Pro feature with no recorded use — it must not reclaim
  // the headline slot just because it is the one we most want to talk about.
  assert(!/publish/i.test(r.flagship), `publishing should not be the headline, got "${r.flagship}"`);
});

test('paywall: never sells a free feature as Pro', async (page) => {
  // Browsing and saving from the Community Library is free. This claim has
  // already been shipped twice by mistake — once on the library badge, once in
  // the paywall grid — so it gets a standing guard rather than another fix.
  await page.goto(url('courtdraw-app.html'), { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  const offenders = await page.evaluate(() => {
    document.querySelectorAll('.modal-backdrop.open, #modal-welcome.open').forEach(m => m.classList.remove('open'));
    openPaywall('test', 'locked_court');
    // Read each field separately: textContent glues the divs together with no
    // separator ("libraryBrowse"), which silently defeats a \b word boundary.
    const fields = [];
    for (const c of document.querySelectorAll('.pw-grid .pw-cell')) {
      for (const el of c.querySelectorAll('.pw-feat, .pw-feat-sub')) {
        fields.push(el.textContent.replace(/\s+/g, ' ').trim());
      }
    }
    return fields.filter(t => /browse|browsing/i.test(t));
  });
  assert(offenders.length === 0,
    `no Pro cell may advertise browsing, which is free: ${JSON.stringify(offenders)}`);
});

test('seo: no page is told noindex and then blocked from being read', async () => {
  // A noindex tag only works on a page the crawler is allowed to fetch. Block
  // the URL in robots.txt as well and Googlebot never loads the HTML, never
  // sees the tag, and the URL can still be indexed from inbound links alone —
  // the exact outcome the noindex was added to prevent. The two mechanisms
  // look complementary and cancel out, so this guards the combination.
  const fs = await import('node:fs');
  const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
  const disallowed = robots.split('\n')
    .map(l => l.trim())
    .filter(l => l.toLowerCase().startsWith('disallow:'))
    .map(l => l.slice('disallow:'.length).trim())
    .filter(Boolean);

  const conflicts = [];
  for (const file of fs.readdirSync(ROOT).filter(f => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (!/<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(html)) continue;
    for (const rule of disallowed) {
      // robots.txt matches by prefix
      if (`/${file}`.startsWith(rule) || `/${file.replace(/\.html$/, '')}`.startsWith(rule)) {
        conflicts.push(`${file} is noindex but robots.txt disallows "${rule}"`);
      }
    }
  }
  assert(conflicts.length === 0,
    `noindex cannot work on a page robots.txt blocks:\n  ${conflicts.join('\n  ')}`);
});

test('seo: the sitemap never advertises a page we tell Google to drop', async () => {
  // Submitting a URL that answers with noindex is a contradiction Search
  // Console reports back as an error, and it spends crawl budget to do it.
  const fs = await import('node:fs');
  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert(locs.length > 0, 'sitemap should not be empty');

  const bad = [];
  for (const loc of locs) {
    const rel = loc.replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '');
    for (const candidate of [rel, `${rel}index.html`, `${rel.replace(/\/$/, '')}.html`]) {
      const abs = path.join(ROOT, candidate);
      if (!candidate || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) continue;
      const html = fs.readFileSync(abs, 'utf8');
      if (/<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(html)) {
        bad.push(`${loc} resolves to ${candidate}, which is noindex`);
      }
      break;
    }
  }
  assert(bad.length === 0, `sitemap lists noindexed pages:\n  ${bad.join('\n  ')}`);
});

// ── Tests: opening a shared play ─────────────────────────────────────────
//
// A share link's payload reaches the app and the embed through a #s=
// fragment, and it arrives in two different shapes: "Copy share link"
// writes the base64 straight into location.hash, while the share page
// builds its open-in-app and embed links with encodeURIComponent. That
// turns base64's +, / and = into %2B, %2F and %3D, and atob rejects a '%'.
//
// The damage was invisible because it depended on the payload: base64 only
// pads when its length is not a multiple of three, so some shared plays
// opened fine and roughly two in three silently loaded the default board
// instead. Every test here therefore uses a payload whose base64 really
// does contain those characters — with a padding-free one alongside to
// show why the bug went unnoticed.

/** Encode a board the way the app's "Copy share link" does. */
const encodeBoard = (board) =>
  Buffer.from(encodeURIComponent(JSON.stringify(board))).toString('base64');

/** A board whose base64 contains +, / or = — the case that used to break. */
function paddedBoard() {
  for (let n = 0; n < 60; n++) {
    const board = {
      courtId: 'basketball_full',
      objects: [],
      tokens: [{ team: 'blue', label: 'A', pct: [0.25, 0.4] },
               { team: 'red',  label: 'B', pct: [0.75, 0.6] }],
      note: 'x'.repeat(n),
    };
    const b64 = encodeBoard(board);
    if (/[+/=]/.test(b64)) return { board, b64 };
  }
  throw new Error('could not build a padded payload');
}

/** A board whose base64 has no +, / or = — the case that always worked. */
function unpaddedBoard() {
  for (let n = 0; n < 60; n++) {
    const board = {
      courtId: 'basketball_full',
      objects: [],
      tokens: [{ team: 'blue', label: 'A', pct: [0.25, 0.4] }],
      note: 'y'.repeat(n),
    };
    const b64 = encodeBoard(board);
    if (!/[+/=]/.test(b64)) return { board, b64 };
  }
  throw new Error('could not build an unpadded payload');
}

test('share: the fixtures really do cover both base64 shapes', async () => {
  // Guards the two helpers above. Without this, a change to the payload
  // shape could quietly make every test below use the easy case again.
  const padded = paddedBoard().b64;
  const plain  = unpaddedBoard().b64;
  assert(/[+/=]/.test(padded), 'the "padded" fixture has no +, / or = in it');
  assert(!/[+/=]/.test(plain), 'the "unpadded" fixture unexpectedly contains +, / or =');
  assert(encodeURIComponent(padded) !== padded,
    'encodeURIComponent does not alter the padded fixture, so it proves nothing');
  assertEq(encodeURIComponent(plain), plain,
    'the unpadded fixture should survive encodeURIComponent unchanged');
});

test('share: the app opens a play from a percent-encoded link', async (page) => {
  // This is the share page's "Open this play in CourtDraw" link.
  const { b64 } = paddedBoard();
  await page.goto(url('courtdraw-app.html') + '#s=' + encodeURIComponent(b64),
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const courtId = await page.evaluate(() => state.courtId);
  assertEq(courtId, 'basketball_full',
    'the shared court was not loaded — the app fell back to its default board');
  const isShareView = await page.evaluate(() => document.body.classList.contains('share-view'));
  assert(isShareView, 'body is missing the share-view class, so the import did not run');
});

test('share: the app still opens a play from a raw link', async (page) => {
  // This is what "Copy share link" writes into the address bar directly.
  const { b64 } = paddedBoard();
  await page.goto(url('courtdraw-app.html') + '#s=' + b64,
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  assertEq(await page.evaluate(() => state.courtId), 'basketball_full',
    'the raw fragment form regressed');
});

test('share: the tokens come through, not just the court', async (page) => {
  const { b64 } = paddedBoard();
  await page.goto(url('courtdraw-app.html') + '#s=' + encodeURIComponent(b64),
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const labels = await page.evaluate(() =>
    (state.tokenPositions || []).map(t => t && t.label));
  assert(labels.includes('A') && labels.includes('B'),
    `shared tokens were lost: ${JSON.stringify(labels)}`);
});

test('share: a padding-free link works too (why the bug hid so long)', async (page) => {
  const { b64 } = unpaddedBoard();
  await page.goto(url('courtdraw-app.html') + '#s=' + encodeURIComponent(b64),
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  assertEq(await page.evaluate(() => state.courtId), 'basketball_full',
    'even the always-working case is now broken');
});

test('share: a malformed fragment leaves the default board alone', async (page, errors) => {
  await page.goto(url('courtdraw-app.html') + '#s=not%20valid%20base64!!',
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const isShareView = await page.evaluate(() => document.body.classList.contains('share-view'));
  assert(!isShareView, 'a junk fragment was treated as a successful import');
  assert(errors.length === 0, `a junk fragment threw: ${errors.join('; ')}`);
});

test('embed: renders a percent-encoded play', async (page) => {
  // The share page's embed snippet uses the same encoding as its open link.
  const { b64 } = paddedBoard();
  await page.goto(url('embed.html') + '#s=' + encodeURIComponent(b64),
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const holder = await page.locator('#board-svg-holder').innerHTML();
  assertIncludes(holder, '<svg', 'the embed rendered no board at all');
  assert(!/state-msg/.test(holder),
    `the embed showed an error state instead of a board: ${holder.slice(0, 200)}`);
  assertIncludes(holder, '>A<', 'the embed board is missing the shared tokens');
});

test('embed: still renders a raw play', async (page) => {
  const { b64 } = paddedBoard();
  await page.goto(url('embed.html') + '#s=' + b64, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const holder = await page.locator('#board-svg-holder').innerHTML();
  assertIncludes(holder, '<svg', 'the raw fragment form regressed in the embed');
  assert(!/state-msg/.test(holder), 'the embed showed an error state for a raw fragment');
});

// ── Tests: what a share link actually carries ────────────────────────────
//
// A single-phase board used to send phases[0] as a byte-for-byte copy of its
// own objects and tokens, doubling the payload. That doubling, against a
// 4000-character ceiling, is what made the full-squad sports unshareable: a
// default hurling or Gaelic football team could not produce a link at all.

/** Capture the URL shareBoard() copies, without touching the clipboard. */
async function captureShareUrl(page) {
  return page.evaluate(() => {
    // shareBoard is Pro-gated and ends at the clipboard; neither is what these
    // tests are about, so stand both aside and read what it built.
    state.isPro = true;
    let captured = null;
    const realClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (t) => { captured = t; return Promise.resolve(); } },
    });
    let toast = null;
    const realToast = window.showToast;
    window.showToast = (m) => { toast = m; };
    // With several steps Share first asks: a link or a video.
    try { (state.phases?.length > 1 ? shareLink : shareBoard)(); } finally {
      window.showToast = realToast;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: realClipboard });
    }
    return { url: captured, toast };
  });
}

/** Decode a /s?p= link back into the payload the app put in it. */
function decodeShareUrl(url) {
  const p = new URL(url).searchParams.get('p');
  return JSON.parse(decodeURIComponent(Buffer.from(p, 'base64').toString('latin1')));
}

test('share: a single-phase board does not send its board twice', async (page) => {
  await openAppPastWelcome(page);
  await drawStroke(page);
  const { url, toast } = await captureShareUrl(page);
  assert(url, `no link was produced; toast said: ${toast}`);
  const payload = decodeShareUrl(url);
  assert(payload.objects && payload.tokens, 'the board itself is missing from the payload');
  assert(!('phases' in payload),
    'a single-phase board still ships a duplicate phases[] copy');
});

test('share: a multi-phase board still sends its phases', async (page) => {
  // The duplicate is only redundant while there is one phase. Drop it when
  // there are several and the extra phases are simply lost.
  await openAppPastWelcome(page);
  await drawStroke(page);
  await page.evaluate(() => {
    state.phases = [
      { objects: state.objects, tokens: state.tokenPositions },
      { objects: [], tokens: state.tokenPositions },
    ];
    state.currentPhase = 1;
  });
  const { url, toast } = await captureShareUrl(page);
  assert(url, `no link was produced; toast said: ${toast}`);
  const payload = decodeShareUrl(url);
  assert(Array.isArray(payload.phases) && payload.phases.length === 2,
    `expected 2 phases to survive, got ${JSON.stringify(payload.phases && payload.phases.length)}`);
  assertEq(payload.currentPhase, 1, 'the selected phase was lost');
});

test('share: a full-squad hurling board can be shared at all', async (page) => {
  // The case that sent four GAA county boards to a product that refused to
  // share its own hurling diagrams.
  await openAppPastWelcome(page);
  await page.evaluate(() => { state.courtId = 'hurling'; });
  await drawStroke(page);
  const { url, toast } = await captureShareUrl(page);
  assert(url, `hurling still cannot be shared; toast said: ${toast}`);
  assert(url.length <= 8000, `hurling link is ${url.length} chars, over the ceiling`);
  const payload = decodeShareUrl(url);
  assertEq(payload.courtId, 'hurling', 'the hurling court did not survive the round trip');
});

test('share: a genuinely oversized board is still refused', async (page) => {
  // Raising the ceiling is not the same as removing it.
  await openAppPastWelcome(page);
  await page.evaluate(() => {
    state.tokenPositions = Array.from({ length: 4000 }, (_, i) => ({
      team: i % 2 ? 'red' : 'blue', label: 'XXXX', pct: [0.5, 0.5],
    }));
  });
  const { url, toast } = await captureShareUrl(page);
  assert(!url, 'an absurd board produced a link instead of being refused');
  assert(/too complex/i.test(toast || ''), `expected a refusal toast, got: ${toast}`);
});

test('share: the link a single-phase board makes still opens', async (page) => {
  // End to end: the slimmed payload has to survive its own reader.
  await openAppPastWelcome(page);
  await page.evaluate(() => { state.courtId = 'basketball_full'; });
  await drawStroke(page);
  const { url: shareUrl } = await captureShareUrl(page);   // `url` is the file:// helper
  const p = new URL(shareUrl).searchParams.get('p');
  await page.goto(url('courtdraw-app.html') + '#s=' + p, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  assertEq(await page.evaluate(() => state.courtId), 'basketball_full',
    'a slimmed single-phase payload no longer opens on its own board');
});

// ── Tests: the shared-play footer ────────────────────────────────────────

test('share footer: offered to a visitor with no account', async (page) => {
  const { b64 } = paddedBoard();
  await page.goto(url('courtdraw-app.html') + '#s=' + encodeURIComponent(b64),
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const shown = await page.evaluate(() =>
    getComputedStyle(document.getElementById('share-footer')).display);
  assert(shown !== 'none', 'the sign-up footer is hidden from signed-out visitors');
});

test('share footer: never shown to someone who already has an account', async (page) => {
  // It reads "sign up free to draw your own" over a Create Account button.
  // To a paying Pro or Club subscriber that looks like their subscription
  // was not registered.
  const { b64 } = paddedBoard();
  await page.goto(url('courtdraw-app.html') + '#s=' + encodeURIComponent(b64),
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.body.classList.add('is-signed-in'));
  const shown = await page.evaluate(() =>
    getComputedStyle(document.getElementById('share-footer')).display);
  assertEq(shown, 'none', 'a signed-in viewer is still being pitched a free sign-up');
});

test('share footer: auth actually flags the body, and does it before giving up on a signed-out user', async () => {
  // The two tests above add is-signed-in by hand, so they prove the CSS rule
  // works and nothing about the code that applies it. Deleting the toggle
  // would put the sign-up pitch back in front of paying subscribers without
  // failing a single browser assertion, so the wiring is checked at source.
  //
  // Position matters as much as presence: onAuthStateChanged returns early
  // for a signed-out user, so a toggle placed after that return would latch
  // on at sign-in and never clear at sign-out — the footer would then stay
  // hidden from the visitors it exists for.
  const fs = await import('node:fs');
  const src = fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8');

  const handler = src.indexOf('onAuthStateChanged(auth, async user => {');
  assert(handler !== -1, 'the auth handler has moved; this test needs updating');

  const toggle = src.indexOf("classList.toggle('is-signed-in'", handler);
  assert(toggle !== -1, 'nothing sets is-signed-in when auth resolves');

  const signedOutReturn = src.indexOf('if (!user) {', handler);
  assert(signedOutReturn !== -1, 'the signed-out branch has moved; this test needs updating');
  assert(toggle < signedOutReturn,
    'is-signed-in is set after the signed-out early return, so signing out never restores the footer');
});

test('share footer: the save nudge stays suppressed for signed-in viewers too', async (page) => {
  // The fix hides the footer but must leave share-view in place, because that
  // class is also what stops the save nudge from pestering someone looking at
  // another coach's play.
  const { b64 } = paddedBoard();
  await page.goto(url('courtdraw-app.html') + '#s=' + encodeURIComponent(b64),
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.body.classList.add('is-signed-in'));
  const stillShareView = await page.evaluate(() =>
    document.body.classList.contains('share-view'));
  assert(stillShareView, 'share-view was dropped, which re-enables the save nudge');
});

// ── Tests: arrowheads in the embed ───────────────────────────────────────

test('embed: an arrow is drawn with its head', async (page) => {
  // Without the head it is a line, and on a tactics board the direction is
  // most of what an arrow means.
  const board = {
    courtId: 'basketball_full',
    tokens: [{ team: 'blue', label: 'A', pct: [0.2, 0.5] }],
    objects: [{ type: 'arrow', color: '#ef4444', lineWidth: 3,
                points: [[200, 200], [600, 400]] }],
  };
  const b64 = encodeBoard(board);
  await page.goto(url('embed.html') + '#s=' + encodeURIComponent(b64),
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const holder = await page.locator('#board-svg-holder').innerHTML();
  assertIncludes(holder, '<marker', 'the embed drew no arrowhead marker');
  assertIncludes(holder, 'marker-end', 'the arrow does not reference an arrowhead');
});

test('embed: two arrows keep their own colours', async (page) => {
  // Each head is tinted to match its arrow, so shared marker ids would make
  // every arrow wear the first one's colour.
  const board = {
    courtId: 'basketball_full',
    tokens: [],
    objects: [
      { type: 'arrow', color: '#ef4444', lineWidth: 3, points: [[100, 100], [400, 200]] },
      { type: 'arrow', color: '#22c55e', lineWidth: 3, points: [[100, 400], [400, 500]] },
    ],
  };
  const b64 = encodeBoard(board);
  await page.goto(url('embed.html') + '#s=' + encodeURIComponent(b64),
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const holder = await page.locator('#board-svg-holder').innerHTML();
  const ids = [...holder.matchAll(/<marker id="([^"]+)"/g)].map(m => m[1]);
  assert(ids.length === 2, `expected 2 markers, got ${ids.length}`);
  assert(new Set(ids).size === 2, `the two arrowheads share an id: ${ids.join(', ')}`);
  assertIncludes(holder, '#ef4444', 'the first arrow colour is missing');
  assertIncludes(holder, '#22c55e', 'the second arrow colour is missing');
});

test('embed: a plain line is left headless', async (page) => {
  const board = {
    courtId: 'basketball_full',
    tokens: [],
    objects: [{ type: 'line', color: '#ffffff', lineWidth: 3, points: [[100, 100], [400, 200]] }],
  };
  const b64 = encodeBoard(board);
  await page.goto(url('embed.html') + '#s=' + encodeURIComponent(b64),
    { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const holder = await page.locator('#board-svg-holder').innerHTML();
  assertIncludes(holder, '<path', 'the line was not drawn');
  assert(!holder.includes('marker-end'), 'a plain line was given an arrowhead');
});

// ── Match Chart card ─────────────────────────────────────────────────────────
// Match Chart is a separate free app with no backend and no analytics, because
// the players it records are often children. CourtDraw may promote it, but may
// not instrument it: the measurement all has to happen on this side, and the
// outbound link has to stay clean.

async function openCourt(page, courtId) {
  // The card is for later visits only, so these tests are somebody's second.
  // Set from another page: on file://, storage touched as a page starts can
  // hide what the page before it stored.
  if (page.url() === 'about:blank') {
    await page.goto(url('privacy.html'), { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.setItem('courtdraw_visits', JSON.stringify({ n: 2, seen: Date.now() })));
  }
  await page.goto(url('courtdraw-app.html') + '?court=' + courtId, { waitUntil: 'domcontentloaded' });
  // The welcome overlay is first-visit only, so on the second and later
  // navigations in one test it is simply not there. Waiting for it
  // unconditionally is what makes a loop over several courts time out.
  try { await page.waitForSelector('#modal-welcome.open', { timeout: 5000 }); } catch { /* seen it already */ }
  for (const sel of ['#modal-welcome.open .modal-close', '#modal-court-picker.open .modal-close']) {
    const el = page.locator(sel).first();
    if (await el.count() && await el.isVisible().catch(() => false)) {
      await el.click();
      await page.waitForTimeout(500);
    }
  }
  await page.waitForTimeout(400);
}

test('match chart: the card appears on the racket courts', async (page) => {
  for (const court of ['tennis_singles', 'padel', 'pickleball', 'table_tennis', 'beach_tennis']) {
    await openCourt(page, court);
    assert(await page.locator('#mc-card.show').count() === 1,
      `expected the card on ${court}`);
  }
});

test('match chart: the card stays away from every other sport', async (page) => {
  // A handball coach has no use for a tennis match charter.
  for (const court of ['volleyball', 'futsal_mini', 'handball']) {
    await openCourt(page, court);
    assert(await page.locator('#mc-card.show').count() === 0,
      `the card must not show on ${court}`);
  }
});

test('match chart: dismissing it is permanent', async (page) => {
  // Unlike the trial banner, which returns daily. This is a suggestion, and
  // someone who has said no has said no.
  await openCourt(page, 'tennis_singles');
  await page.locator('#mc-card .mc-x').click();
  await page.waitForTimeout(300);
  assert(await page.locator('#mc-card.show').count() === 0, 'it should hide on ✕');
  assertIncludes(await firedEvents(page), 'match_chart_dismissed', 'the dismissal must report itself');

  await openCourt(page, 'tennis_singles');
  assert(await page.locator('#mc-card.show').count() === 0,
    'it must stay dismissed across a reload');
});

test('match chart: the link is clean and carries no tracking', async (page) => {
  // Nothing CourtDraw does for promotion may push tracking into an app used to
  // record children. No query string, and no referrer either.
  await openCourt(page, 'tennis_singles');
  const link = await page.evaluate(() => {
    const a = document.getElementById('mc-link');
    return { href: a.getAttribute('href'), rel: a.getAttribute('rel'), target: a.getAttribute('target') };
  });
  assertEq(link.href, '/match-chart', 'the href must be bare');
  assert(!link.href.includes('?') && !link.href.includes('utm'),
    `no parameters may ride along: ${link.href}`);
  assert((link.rel || '').includes('noreferrer'), `rel must include noreferrer, got ${link.rel}`);
  assert((link.rel || '').includes('noopener'), `rel must include noopener, got ${link.rel}`);
  assertEq(link.target, '_blank', 'it should open away from the board');
});

test('match chart: the impression is counted once, not per court switch', async (page) => {
  // Flipping tennis → padel → tennis is one pair of eyes, not three.
  await openCourt(page, 'tennis_singles');
  await page.evaluate(() => {
    maybeShowToolCard('padel');
    maybeShowToolCard('tennis_singles');
    maybeShowToolCard('pickleball');
  });
  const shown = (await firedEvents(page)).filter(e => e === 'match_chart_shown');
  assertEq(shown.length, 1, `expected one impression, got ${shown.length}`);
});

test('match chart: it stays off a shared board', async (page) => {
  // A shared play opened by a stranger is somebody else's board.
  await openCourt(page, 'tennis_singles');
  await page.evaluate(() => {
    document.body.classList.add('share-view');
    maybeShowToolCard('tennis_singles');
  });
  assert(await page.locator('#mc-card.show').count() === 0,
    'the card must not appear on a shared board');
});

test('match chart: the tennis-family landing pages link to it', async (page) => {
  for (const slug of ['tennis', 'padel', 'pickleball', 'table-tennis', 'beach-tennis']) {
    await page.goto(url(`${slug}-tactics-board/index.html`), { waitUntil: 'domcontentloaded' });
    const links = await page.locator('a[href="/match-chart"]').count();
    assert(links >= 1, `${slug}-tactics-board should link to Match Chart`);
    const rel = await page.locator('a[href="/match-chart"]').first().getAttribute('rel');
    assert((rel || '').includes('noreferrer'), `${slug}: rel must include noreferrer, got ${rel}`);
  }
});

// ── Runner ───────────────────────────────────────────────────────────────

const filter = process.argv[2];
// PART=2/3 runs every third test, starting with the second (see tests/run.mjs).
const [part, parts] = (process.env.PART || '1/1').split('/').map(Number);
const selected = tests.filter((t, i) => i % parts === part - 1 && (!filter || t.name.includes(filter)));
if (!selected.length) { console.log('No test selected'); process.exit(1); }
if (process.env.LIST_TESTS) { console.log(selected.map(t => t.name).join('\n')); process.exit(0); }

const chromium = loadChromium();
const browser = await launch(chromium);
let passed = 0;
const failures = [];

for (const t of selected) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await t.fn(page, errors);
    console.log(`  ✓ ${t.name}`);
    passed++;
  } catch (err) {
    console.log(`  ✗ ${t.name}\n      ${err.message.replace(/\n/g, '\n      ')}`);
    failures.push(t.name);
  } finally {
    await context.close();
  }
}
await browser.close();

console.log(`\n${passed}/${selected.length} passed${failures.length ? `, ${failures.length} failed` : ''}`);
if (failures.length) process.exit(1);
