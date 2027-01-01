// Who gets which automatic email, and on which day. The three jobs run here as
// they do at night, for made-up coaches, with the clock in our hands. Nothing is
// sent: what they would send is written down.
//
// Run: node tests/email-timing.mjs
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url), Module = require('module');
Object.assign(process.env, { PUBLIC_URL: 'https://courtdraw.app', INTERNAL_SECRET: 'test-secret', FIREBASE_PRIVATE_KEY: 'x' });
const tests = [], test = (name, fn) => tests.push({ name, fn });
const assert = (yes, message) => { if (!yes) throw new Error(message || 'assertion failed'); };
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);

const HOUR = 36e5, DAY = 24 * HOUR;
let store, sent, clock, refuse;
const RealDate = Date;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [clock ?? RealDate.now()])); } static now() { return clock ?? RealDate.now(); } };

const load = Module._load;
Module._load = function (request) {
  if (request !== 'firebase-admin') return load.apply(this, arguments);
  const ref = (col, id) => ({
    async get() { const d = store[col]?.[id]; return { exists: !!d, data: () => structuredClone(d) }; },
    async set(patch) { Object.assign((store[col] ||= {})[id] ||= {}, patch); },
  });
  return { apps: [{}], auth: () => ({ listUsers: async () => ({ users: Object.entries(store.users).filter(([, u]) => Date.parse(u.born) <= clock).map(([uid, u]) => ({ uid, email: `${uid}@x.com`, metadata: { creationTime: u.born } })) }) }),
    firestore: Object.assign(() => ({ collection: col => ({ doc: id => ref(col, id), get: async () => ({ docs: Object.entries(store[col] || {}).map(([id, d]) => ({ data: () => structuredClone(d), ref: ref(col, id) })) }) }) }), { FieldValue: { increment: n => n } }) };
};
globalThis.fetch = async (_, { body }) => { const { template, email, templateData } = JSON.parse(body); if (refuse) return { ok: false, status: 429, text: async () => 'no' }; sent.push({ who: email.split('@')[0], template, day: new Date().toISOString().slice(0, 10), data: templateData }); return { ok: true }; };
const log = console.log, job = f => require(path.join(ROOT, 'netlify/functions', f)).handler;
const JOBS = [[8, job('weekly-digest.js')], [9, job('drip-emails.js')], [10, job('reengagement-emails.js')]];

// Runs the three jobs on every day from the first to the last one.
async function days(from, to) {
  for (let d = Date.parse(`${from}T00:00:00Z`); d <= Date.parse(`${to}T00:00:00Z`); d += DAY) for (const [hour, run] of JOBS) { clock = d + hour * HOUR; console.log = () => {}; try { await run(); } finally { console.log = log; } }
  clock = null;
}
const world = (users, more = {}) => { store = { users: structuredClone(users), ...structuredClone(more) }; sent = []; refuse = false; };
const gets = who => sent.filter(m => m.who === who).map(m => [m.template, m.day]);
const BORN = '2027-02-01T09:30:00Z';      // day 2 = 3 February, day 14 = 15 February, day 21 = 22 February, day 30 = 3 March

test('a new free coach who does nothing: every email, in this order and on these days', async () => {
  world({ a: { born: BORN } }); await days('2027-02-01', '2027-03-31');
  same(gets('a'), [['dripDay2', '2027-02-03'], ['dripDay5', '2027-02-06'], ['dripDay10', '2027-02-11'], ['reengageZeroPlays', '2027-02-15'], ['reengageEmptySessionsFree', '2027-02-22'], ['weeklyDigestFree', '2027-03-04']], 'the row');
});

test('"No plays yet" comes after 14 days and "No session yet" after 21, each once', async () => {
  world({ played: { born: BORN, recentActivity: [{ name: 'x', sport: 'Tennis', savedAt: 1 }] }, planned: { born: BORN, sessionsCount: 1 } }); await days('2027-02-01', '2027-03-01');
  same(gets('played').slice(3), [['reengageEmptySessionsFree', '2027-02-22']], 'has plays');
  same(gets('planned').slice(2), [['reengageZeroPlays', '2027-02-15']], 'has a session');
});

test('never two automatic emails on two days in a row', async () => {
  // Accounts of every age around the days that count, some of them with months behind them and nothing sent yet.
  const users = {}; for (let i = 0; i < 50; i++) users[`u${i}`] = { born: new Date(Date.parse('2027-01-01T03:00:00Z') + i * DAY).toISOString(), plan: ['free', 'pro', 'free', 'club'][i % 4] };
  for (const [id, born] of [['old', '2026-09-01T12:00:00Z'], ['older', '2026-03-01T12:00:00Z']]) users[id] = { born };
  world(users); await days('2027-01-25', '2027-04-10');
  const close = Object.keys(users).flatMap(who => { const d = gets(who).map(([, day]) => Date.parse(day)); return d.slice(1).filter((x, i) => x - d[i] < 2 * DAY).map(() => `${who}: ${JSON.stringify(gets(who))}`); });
  assert(sent.length > 200 && !close.length, `${sent.length} sent, ${close.length} too close: ${close[0]}`);
});

test('the monthly email is for accounts older than 30 days only, free and paid', async () => {
  world({ free29: { born: '2027-02-02T12:00:00Z' }, pro29: { born: '2027-02-02T12:00:00Z', plan: 'pro' }, free40: { born: '2027-01-20T12:00:00Z' }, pro40: { born: '2027-01-20T12:00:00Z', plan: 'pro' } });
  const monthly = who => gets(who).filter(([t]) => t.startsWith('weekly'));
  await days('2027-03-02', '2027-03-03'); same([monthly('free29'), monthly('pro29')], [[], []], 'young');
  same([monthly('free40'), monthly('pro40')].map(m => m.length), [1, 1], 'older');
  await days('2027-03-04', '2027-03-31'); same([monthly('free29').length, monthly('pro29').length], [1, 1], 'once they are old enough, in the same month');
});

test('day 2 is not for a coach who already has a session, and day 5 still comes', async () => {
  world({ has: { born: BORN, sessionsCount: 1 }, deleted: { born: BORN, sessionsCount: 0 } }); await days('2027-02-01', '2027-02-07');
  same(gets('has'), [['dripDay5', '2027-02-06']], 'with a session');
  same(gets('deleted').length, 2, 'without one');
});

test('day 10 is not for a coach who already had a trial', async () => {
  // Older accounts have no date of their trial, only the traces of a checkout.
  const traces = { started: { trialStartedAt: '2027-02-02' }, ends: { trialEndsAt: '2027-02-09' }, paid: { trialConverted: true }, checkout: { subscribedAt: '2027-02-02' }, customer: { stripeCustomerId: 'cus_1' } };
  world(Object.fromEntries(Object.entries({ ...traces, none: {} }).map(([id, d]) => [id, { born: BORN, plan: 'free', ...d }]))); await days('2027-02-01', '2027-02-12');
  for (const id of Object.keys(traces)) same(gets(id).map(([t]) => t), ['dripDay2', 'dripDay5'], id);
  same(gets('none').map(([t]) => t), ['dripDay2', 'dripDay5', 'dripDay10'], 'never had one');
});

test('a coach who joined a club is treated as paid in all three', async () => {
  const club = { plan: 'free', clubMember: true, clubId: 'c1' };
  world({ member: { born: BORN, ...club }, without: { born: BORN, plan: 'free', clubMember: true }, left: { born: BORN, plan: 'free', clubId: 'c1' } }); await days('2027-02-01', '2027-03-05');
  same(gets('member'), [['reengageZeroPlays', '2027-02-15'], ['reengageEmptySessionsPaid', '2027-02-22'], ['weeklyDigestLapsed', '2027-03-04']], 'in a club');
  assert(sent.find(m => m.who === 'member' && m.template === 'reengageZeroPlays').data._isPaid === true, 'the text for a paid plan');
  for (const who of ['without', 'left']) assert(gets(who).some(([t]) => t === 'dripDay10') && gets(who).some(([t]) => t === 'weeklyDigestFree'), `${who}: the same rule as the app`);
});

// The day of the change is 4 January 2027. Until then the emails went out after 7
// and 8 days, and the monthly one left no date.
test('a coach in the middle of the row on the day of the change gets nothing twice', async () => {
  const at = d => Date.parse(`${d}T10:00:00Z`);
  world({
    day9: { born: '2026-12-26T12:00:00Z', dripEmailsSent: [2, 5], emailSentZeroPlays: true, emailSentZeroPlaysSentAt: at('2027-01-02'), emailSentEmptySessions: true, emailSentEmptySessionsSentAt: at('2027-01-03'), digestSentMonth: '2027-01' },
    day8: { born: '2026-12-27T09:00:00Z', dripEmailsSent: [2, 5], emailSentZeroPlays: true, emailSentZeroPlaysSentAt: at('2027-01-03'), digestSentMonth: '2027-01' },
    day20: { born: '2026-12-15T12:00:00Z', dripEmailsSent: [2, 5, 10], emailSentZeroPlays: true, emailSentZeroPlaysSentAt: at('2026-12-23'), emailSentEmptySessions: true, emailSentEmptySessionsSentAt: at('2026-12-24') },
    old: { born: '2026-10-01T12:00:00Z', dripEmailsSent: [2, 5, 10], emailSentZeroPlays: true, emailSentEmptySessions: true, digestSentMonth: '2027-01' },
    waited: { born: '2026-12-10T12:00:00Z', dripEmailsSent: [2, 5, 10], recentActivity: [{ name: 'x', sport: 'Tennis', savedAt: 1 }], digestSentMonth: '2027-01' },
  });
  await days('2027-01-04', '2027-01-31');
  same(gets('day9'), [['dripDay10', '2027-01-05']], 'day 9');
  same(gets('day8'), [['dripDay10', '2027-01-06'], ['reengageEmptySessionsFree', '2027-01-17']], 'day 8');
  same(gets('day20'), [['weeklyDigestFree', '2027-01-15']], 'day 20');
  same(gets('old'), [], 'an old account');
  same(gets('waited'), [['reengageEmptySessionsFree', '2027-01-07']], 'its monthly email went out on a day nobody wrote down, at the latest on 5 January');
});

test('unsubscribed is unsubscribed, and a refused email is tried again and not written down', async () => {
  world({ no: { born: BORN, unsubscribed: true }, yes: { born: BORN } }); refuse = true; await days('2027-02-16', '2027-02-16');
  same(Object.keys(store.users.yes), ['born'], 'nothing written down'); refuse = false; await days('2027-02-17', '2027-04-01');
  same([gets('no'), gets('yes')[0]], [[], ['reengageZeroPlays', '2027-02-17']], 'then');
});

test('the addresses without an account get what they got before, on the same days', async () => {
  world({}, { anonEmails: { x: { email: 'x@x.com', capturedAt: Date.parse(BORN) }, gone: { email: 'gone@x.com', capturedAt: Date.parse(BORN), unsubscribed: true } } }); await days('2027-02-01', '2027-03-31');
  same([gets('x').map(([t]) => t), gets('gone')], [['dripDay2', 'dripDay5', 'dripDay10'], []], 'left an address');
});

let passed = 0;
for (const t of tests) { try { await t.fn(); log(`  ✓ ${t.name}`); passed++; } catch (e) { console.log = log; log(`  ✗ ${t.name}\n      ${e.message}`); } }
log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
