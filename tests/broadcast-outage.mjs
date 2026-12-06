// Tests for broadcast-checkout-outage: a one-off apology to the free-plan
// user base after the 13 Oct - 6 Dec checkout outage.
//
// A broadcast is the least forgiving code in the repo. It runs once, against
// every real customer, and there is no recalling it. The failure modes that
// matter are not crashes: mailing a paying customer an apology for a bug that
// never touched them, mailing someone who unsubscribed, mailing the same
// person twice, or quietly draining the daily email budget so that a password
// reset fails for someone locked out of their account.
//
// Run: node tests/broadcast-outage.mjs

import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

process.env.PUBLIC_URL        = 'https://courtdraw.app';
process.env.INTERNAL_SECRET   = 'test-secret';
process.env.FIREBASE_PRIVATE_KEY = 'x';

// ── Captured side effects ─────────────────────────────────────────────────────
let authUsers = [];
let userDocs  = {};
let sent      = [];
let budgetDoc = { count: 0 };

function resetWorld(users) {
  authUsers = users.map((u, i) => ({ uid: u.uid || `u${i}`, email: u.email }));
  userDocs  = {};
  users.forEach((u, i) => { userDocs[u.uid || `u${i}`] = { ...u.doc }; });
  sent = [];
  budgetDoc = { count: 0 };
}

const free   = (n) => Array.from({ length: n }, (_, i) => ({ uid: `f${i}`, email: `free${i}@x.com`, doc: { plan: 'free' } }));

// ── Stubs ─────────────────────────────────────────────────────────────────────
const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'firebase-admin') {
    const docRef = (col, id) => ({
      async get() {
        if (col === 'emailBudget') return { exists: true, data: () => ({ ...budgetDoc }) };
        return { exists: !!userDocs[id], data: () => ({ ...userDocs[id] }) };
      },
      async set(patch, _opts) {
        if (col === 'emailBudget') {
          // Mimic FieldValue.increment, which arrives as a marker object.
          const inc = patch.count && patch.count.__increment;
          budgetDoc.count += (typeof inc === 'number' ? inc : 0);
          return;
        }
        Object.assign(userDocs[id] ||= {}, patch);
      },
      async update(patch) { Object.assign(userDocs[id] ||= {}, patch); },
    });
    return {
      apps: [{}],
      initializeApp() {},
      credential: { cert: () => ({}) },
      auth: () => ({
        async listUsers() { return { users: authUsers, pageToken: undefined }; },
      }),
      firestore: Object.assign(() => ({
        collection: (col) => ({ doc: (id) => docRef(col, id) }),
      }), { FieldValue: { increment: (n) => ({ __increment: n }) } }),
    };
  }
  return realLoad.apply(this, arguments);
};

globalThis.fetch = async (url, opts) => {
  const body = JSON.parse(opts.body);
  sent.push(body);
  return { ok: true, status: 200, async text() { return ''; } };
};

const { handler } = require(path.join(ROOT, 'netlify/functions/broadcast-checkout-outage.js'));

// ── Helpers ───────────────────────────────────────────────────────────────────
const run = async (body = {}, { secret = 'test-secret', method = 'POST' } = {}) => {
  const res = await handler({
    httpMethod: method,
    headers: { 'x-internal-secret': secret },
    body: JSON.stringify(body),
  });
  return { status: res.statusCode, stats: res.statusCode === 200 ? JSON.parse(res.body) : null };
};
const recipients = () => sent.map(m => m.email).sort();

// ── Who must never receive it ─────────────────────────────────────────────────

test('a paying customer is never apologised to', async () => {
  // They were never blocked. An unprompted "our payments were broken" mail to
  // the people whose payments work is the worst possible audience for it.
  resetWorld([
    { uid: 'a', email: 'free@x.com', doc: { plan: 'free' } },
    { uid: 'b', email: 'pro@x.com',  doc: { plan: 'pro'  } },
    { uid: 'c', email: 'club@x.com', doc: { plan: 'club' } },
  ]);
  const { stats } = await run({ dryRun: false });
  assert(JSON.stringify(recipients()) === JSON.stringify(['free@x.com']),
    `only the free account may be mailed, got ${JSON.stringify(recipients())}`);
  assert(stats.skippedPaid === 2, `expected 2 paid skips, got ${stats.skippedPaid}`);
});

test('someone who unsubscribed is not mailed', async () => {
  resetWorld([
    { uid: 'a', email: 'in@x.com',  doc: { plan: 'free' } },
    { uid: 'b', email: 'out@x.com', doc: { plan: 'free', unsubscribed: true } },
  ]);
  const { stats } = await run({ dryRun: false });
  assert(JSON.stringify(recipients()) === JSON.stringify(['in@x.com']),
    `unsubscribed must be skipped, got ${JSON.stringify(recipients())}`);
  assert(stats.skippedUnsubscribed === 1);
});

test('nobody is mailed twice, however often it is re-run', async () => {
  // Re-running is the expected workflow: the daily budget is smaller than the
  // user base, so the job finishes over several days.
  resetWorld(free(3));
  await run({ dryRun: false });
  const first = recipients().length;
  await run({ dryRun: false });
  await run({ dryRun: false });
  assert(sent.length === first, `re-runs must send nothing more, got ${sent.length} after ${first}`);
});

test('an account with no Firestore doc still counts as free', async () => {
  // An account can exist in Auth with no user doc. Treating that as "unknown
  // plan, skip" would silently drop real people from the only mail they get.
  resetWorld([{ uid: 'a', email: 'ghost@x.com', doc: {} }]);
  await run({ dryRun: false });
  assert(recipients().length === 1, 'an account with no doc must still be reached');
});

// ── The daily email budget ────────────────────────────────────────────────────

test('the send stops at the daily budget instead of draining the reserve', async () => {
  // BULK_DAILY_BUDGET is 70; the remainder of Resend's 100/day is held for
  // password resets and payment mail. Overrunning it means someone locked out
  // of their account never gets their reset.
  resetWorld(free(100));
  const { stats } = await run({ dryRun: false });
  assert(sent.length <= 70, `must not exceed the bulk budget, sent ${sent.length}`);
  assert(stats.budgetExhausted === true, 'it must report that it stopped on budget');
});

test('each send is counted against the budget as it happens', async () => {
  resetWorld(free(5));
  await run({ dryRun: false });
  assert(budgetDoc.count === 5, `expected 5 recorded sends, got ${budgetDoc.count}`);
});

test('a budget already spent by other jobs sends nothing', async () => {
  resetWorld(free(10));
  budgetDoc.count = 70;                     // the digest already used the lot
  const { stats } = await run({ dryRun: false });
  assert(sent.length === 0, `nothing may be sent on an exhausted budget, got ${sent.length}`);
  assert(stats.budgetExhausted === true);
});

test('what the budget stopped is picked up on the next run', async () => {
  resetWorld(free(100));
  await run({ dryRun: false });
  const firstDay = sent.length;
  budgetDoc.count = 0;                      // a new day
  await run({ dryRun: false });
  assert(sent.length > firstDay, 'the remainder must go out the next day');
  assert(new Set(recipients()).size === sent.length, 'and nobody may be mailed twice');
});

// ── The dry run ───────────────────────────────────────────────────────────────

test('a dry run sends nothing and spends nothing', async () => {
  resetWorld(free(10));
  const { stats } = await run({ dryRun: true });
  assert(sent.length === 0, `a dry run must send nothing, got ${sent.length}`);
  assert(budgetDoc.count === 0, 'a dry run must not consume budget');
  assert(stats.dryRun === true);
});

test('a dry run reports the whole population, not just today', async () => {
  // The number the dry run exists to produce. Capping it at the daily budget
  // would report 70 of 100 as though 70 were all that was left to reach.
  resetWorld(free(100));
  const { stats } = await run({ dryRun: true });
  assert(stats.eligible === 100, `expected all 100 eligible, got ${stats.eligible}`);
  assert(stats.wouldSendToday === 70, `expected 70 today, got ${stats.wouldSendToday}`);
  assert(stats.wouldRemainForTomorrow === 30, `expected 30 left, got ${stats.wouldRemainForTomorrow}`);
});

test('omitting the flag is a dry run, not a send to everyone', async () => {
  // The whole user base, one forgotten argument away. It must fail safe.
  resetWorld(free(5));
  const { stats } = await run({});
  assert(sent.length === 0, `a missing flag must not send, got ${sent.length}`);
  assert(stats.dryRun === true, 'it must report itself as a dry run');
});

// ── Access ────────────────────────────────────────────────────────────────────

test('it cannot be fired without the secret', async () => {
  resetWorld(free(3));
  const { status } = await run({ dryRun: false }, { secret: 'wrong' });
  assert(status === 401, `expected 401, got ${status}`);
  assert(sent.length === 0, 'and nothing may be sent');
});

test('a GET cannot fire it', async () => {
  resetWorld(free(3));
  const { status } = await run({ dryRun: false }, { method: 'GET' });
  assert(status === 405, `expected 405, got ${status}`);
  assert(sent.length === 0, 'and nothing may be sent');
});

// ── What goes out ─────────────────────────────────────────────────────────────

test('it sends the apology template and no other', async () => {
  resetWorld(free(2));
  await run({ dryRun: false });
  for (const m of sent) {
    assert(m.template === 'checkoutOutageApology',
      `wrong template went out: ${m.template}`);
  }
});

test('the response carries counts, never addresses', async () => {
  // This output is read off a terminal and pasted around.
  resetWorld(free(3));
  const res = await handler({
    httpMethod: 'POST',
    headers: { 'x-internal-secret': 'test-secret' },
    body: JSON.stringify({ dryRun: false }),
  });
  assert(!res.body.includes('@'), `the response must not contain an address: ${res.body}`);
});

// ── The mail itself renders ───────────────────────────────────────────────────

let lastPayload = null;
const sendEmailHandler = (() => {
  const prevLoad = Module._load;
  Module._load = function (request) {
    if (request === 'resend') {
      return { Resend: class {
        constructor() { this.emails = { send: async (p) => { lastPayload = p; return {}; } }; }
      } };
    }
    return prevLoad.apply(this, arguments);
  };
  try { return require(path.join(ROOT, 'netlify/functions/send-email.js')).handler; }
  finally { Module._load = prevLoad; }
})();

test('the apology renders, with an unsubscribe link and no undefined', async () => {
  lastPayload = null;
  const res = await sendEmailHandler({
    httpMethod: 'POST',
    headers: { 'x-internal-secret': 'test-secret' },
    body: JSON.stringify({ template: 'checkoutOutageApology', email: 'coach@example.com' }),
  });
  assert(res.statusCode === 200, `send-email rejected it: ${res.statusCode} ${res.body}`);
  assert(lastPayload, 'no payload produced');

  for (const field of ['subject', 'html', 'text']) {
    const hit = String(lastPayload[field]).match(/.{0,60}undefined.{0,60}/);
    assert(!hit, hit && `${field} contains "undefined": ${hit[0]}`);
  }
  assert(/unsubscribe/i.test(lastPayload.html), 'the mail must carry an unsubscribe link');
  assert(lastPayload.headers['List-Unsubscribe'], 'and the List-Unsubscribe header');
  assert(lastPayload.html.includes('#pricing'), 'the CTA must reach the plans');
  assert(/13 October/.test(lastPayload.html), 'it must say when the outage began');
});

// ── Runner ────────────────────────────────────────────────────────────────────
let passed = 0; const failures = [];
for (const t of tests) {
  try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; }
  catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); failures.push(t.name); }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(failures.length ? 1 : 0);
