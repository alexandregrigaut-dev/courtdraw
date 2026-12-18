// Tests for weekly-digest.js, which has sent MONTHLY since 18 December 2026.
//
// It had no tests at all, which is how it ran daily for months while quietly
// consuming most of the shared email allowance. The cadence gate is the whole
// safety mechanism here: get it wrong and the entire user base is mailed every
// day, from a function whose name still says "weekly".
//
// Run: node tests/digest.mjs

import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

process.env.PUBLIC_URL           = 'https://courtdraw.app';
process.env.INTERNAL_SECRET      = 'test-secret';
process.env.FIREBASE_PRIVATE_KEY = 'x';

const DAY = 24 * 60 * 60 * 1000;
const thisMonth = () => {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

// ── The world ─────────────────────────────────────────────────────────────────
let authUsers = [];
let userDocs  = {};
let budgetDocs = {};
let sent      = [];
let emailStatus = 200;

function world(users = {}) {
  userDocs   = JSON.parse(JSON.stringify(users));
  authUsers  = Object.keys(users).map(uid => ({ uid, email: `${uid}@x.com` }));
  budgetDocs = {};
  sent       = [];
  emailStatus = 200;
}

// ── Stubs ─────────────────────────────────────────────────────────────────────
const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'firebase-admin') {
    const store = (col) => (col === 'emailBudget' ? budgetDocs : userDocs);
    const docRef = (col, id) => ({
      async get() { const s = store(col); return { exists: !!s[id], data: () => ({ ...s[id] }) }; },
      async set(patch) {
        const s = store(col);
        const cur = s[id] ||= {};
        for (const [k, v] of Object.entries(patch)) {
          cur[k] = (v && typeof v === 'object' && !Array.isArray(v))
            ? { ...(cur[k] || {}), ...v }
            : v;
        }
      },
      async update(patch) { Object.assign(store(col)[id] ||= {}, patch); },
    });
    return {
      apps: [{}],
      initializeApp() {},
      credential: { cert: () => ({}) },
      auth: () => ({ async listUsers() { return { users: authUsers, pageToken: undefined }; } }),
      firestore: Object.assign(() => ({
        collection: (col) => ({ doc: (id) => docRef(col, id) }),
      }), { FieldValue: { increment: (n) => n } }),
    };
  }
  return realLoad.apply(this, arguments);
};

globalThis.fetch = async (url, opts) => {
  sent.push(JSON.parse(opts.body));
  if (emailStatus >= 400) return { ok: false, status: emailStatus, async text() { return 'nope'; } };
  return { ok: true, status: 200, async text() { return ''; } };
};

const { handler } = require(path.join(ROOT, 'netlify/functions/weekly-digest.js'));
const run = () => handler();
const templates = () => sent.map(m => m.template);

// ── The cadence gate: the whole point of this change ─────────────────────────

test('a user already mailed this month is not mailed again', async () => {
  world({ u1: { plan: 'pro', digestSentMonth: thisMonth() } });
  await run();
  assert(sent.length === 0, `already sent this month, got ${sent.length}`);
});

test('running every day does not mail anyone more than once a month', async () => {
  // The function is still scheduled daily, on purpose, so the month's batch
  // spreads over days. If the gate failed, this would mail the base daily.
  world({ u1: { plan: 'pro' }, u2: { plan: 'free' } });
  await run();
  const afterFirst = sent.length;
  await run();
  await run();
  await run();
  assert(sent.length === afterFirst,
    `later runs in the same month must send nothing, got ${sent.length} after ${afterFirst}`);
  assert(afterFirst === 2, `the first run should mail both users, got ${afterFirst}`);
});

test('the old weekly marker does not suppress the monthly send', async () => {
  // weeklyDigestSentWeek is now ignored. Someone carrying only the old field
  // must still get this month's digest rather than being silently skipped.
  world({ u1: { plan: 'pro', weeklyDigestSentWeek: '2026-W51' } });
  await run();
  assert(sent.length === 1, `the old field must not gate the new cadence, got ${sent.length}`);
});

test('the month marker is written so tomorrow skips them', async () => {
  world({ u1: { plan: 'pro' } });
  await run();
  assert(userDocs.u1.digestSentMonth === thisMonth(),
    `expected ${thisMonth()}, got ${userDocs.u1.digestSentMonth}`);
});

// ── Who gets what ─────────────────────────────────────────────────────────────

test('a Pro user who saved recently gets the active digest', async () => {
  const now = Date.now();
  world({ u1: { plan: 'pro', recentActivity: [
    { name: 'Press break', sport: 'Basketball', savedAt: now - 3 * DAY },
    { name: 'Zone trap',   sport: 'Basketball', savedAt: now - 10 * DAY },
  ] } });
  await run();
  assert(templates()[0] === 'weeklyDigestActive', `got ${templates()[0]}`);
  assert(sent[0].templateData._opts.count === 2,
    `both plays are inside the month, got ${sent[0].templateData._opts.count}`);
});

test('a play from last week still counts in a monthly digest', async () => {
  // The lookback had to grow with the cadence. At the old 7 days, a play saved
  // three weeks ago would make a productive month read as "quiet".
  const now = Date.now();
  world({ u1: { plan: 'pro', recentActivity: [
    { name: 'Overload', sport: 'Futsal', savedAt: now - 21 * DAY },
  ] } });
  await run();
  assert(templates()[0] === 'weeklyDigestActive',
    `a play 21 days old must still count, got ${templates()[0]}`);
});

test('a play older than the lookback does not count', async () => {
  const now = Date.now();
  world({ u1: { plan: 'pro', recentActivity: [
    { name: 'Ancient', sport: 'Futsal', savedAt: now - 60 * DAY },
  ] } });
  await run();
  assert(templates()[0] === 'weeklyDigestLapsed', `got ${templates()[0]}`);
});

test('a Pro user with no recent saves gets the lapsed digest', async () => {
  world({ u1: { plan: 'pro', recentActivity: [] } });
  await run();
  assert(templates()[0] === 'weeklyDigestLapsed', `got ${templates()[0]}`);
});

test('a free user gets the free nudge', async () => {
  world({ u1: { plan: 'free' } });
  await run();
  assert(templates()[0] === 'weeklyDigestFree', `got ${templates()[0]}`);
});

test('someone who unsubscribed is never mailed', async () => {
  world({ u1: { plan: 'pro', unsubscribed: true } });
  await run();
  assert(sent.length === 0, `unsubscribed must be skipped, got ${sent.length}`);
});

// ── The stale-sport nudge ─────────────────────────────────────────────────────

test('a sport untouched for a long while is suggested', async () => {
  const now = Date.now();
  world({ u1: { plan: 'pro', recentActivity: [], lastSaved_Handball: now - 90 * DAY } });
  await run();
  assert(sent[0].templateData._opts.suggestionSport === 'Handball',
    `expected Handball, got ${sent[0].templateData._opts.suggestionSport}`);
});

test('a sport drawn three weeks ago is NOT called stale', async () => {
  // Against a monthly send, the old three-week threshold fired for nearly
  // everyone and the nudge stopped meaning anything.
  const now = Date.now();
  world({ u1: { plan: 'pro', recentActivity: [], lastSaved_Handball: now - 25 * DAY } });
  await run();
  assert(sent[0].templateData._opts.suggestionSport === null,
    `25 days is not stale any more, got ${sent[0].templateData._opts.suggestionSport}`);
});

// ── The budget still protects everything else ────────────────────────────────

test('it stops at the daily bulk allowance and resumes next run', async () => {
  const many = {};
  for (let i = 0; i < 80; i++) many[`u${i}`] = { plan: 'free' };
  world(many);
  await run();
  const firstDay = sent.length;
  assert(firstDay <= 55, `must not exceed DIGEST_PER_RUN, sent ${firstDay}`);
  assert(firstDay > 0, 'it should send something');

  budgetDocs = {};                       // a new day
  await run();
  assert(sent.length > firstDay, 'the remainder goes out on the following day');
  const mailed = sent.map(m => m.email);
  assert(new Set(mailed).size === mailed.length, 'and nobody is mailed twice');
});

test('a failed send leaves them unmarked, so they are retried', async () => {
  // Marking someone sent after a refusal would silently skip them for a whole
  // month — four times longer than it used to cost.
  world({ u1: { plan: 'pro' } });
  emailStatus = 500;
  await run();
  assert(userDocs.u1.digestSentMonth === undefined,
    `a refused send must not be marked, got ${userDocs.u1.digestSentMonth}`);
});

// ── Runner ────────────────────────────────────────────────────────────────────
let passed = 0; const failures = [];
for (const t of tests) {
  try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; }
  catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); failures.push(t.name); }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(failures.length ? 1 : 0);
