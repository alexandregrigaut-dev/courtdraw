// The functions that write to customers by themselves keep addresses out of
// their logs. Nothing is sent here: the sending function is a stand-in.
//
// Run: node tests/email-logs.mjs
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), FN = path.join(ROOT, 'netlify/functions');
const require = createRequire(import.meta.url), tests = [], test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
Object.assign(process.env, { PUBLIC_URL: 'https://courtdraw.app', INTERNAL_SECRET: 'test-secret', FIREBASE_PRIVATE_KEY: 'x' });

const DAY = 864e5, ago = days => new Date(Date.now() - days * DAY).toISOString();
let docs, sent, status;
const USERS = [['new2', 2], ['old30', 30], ['pro30', 30]].map(([uid, days]) => ({ uid, email: `${uid}@coach.example`, metadata: { creationTime: ago(days) } }));
const ref = (col, id) => ({
  async get() { const d = docs[col]?.[id]; return { exists: !!d, data: () => ({ ...d }) }; },
  async set(patch) { Object.assign((docs[col] ||= {})[id] ||= {}, patch); },
});
const Module = require('module'), realLoad = Module._load;
Module._load = function (request) {
  if (request !== 'firebase-admin') return realLoad.apply(this, arguments);
  return { apps: [{}], initializeApp() {}, credential: { cert: () => ({}) }, auth: () => ({ listUsers: async () => ({ users: USERS }) }),
    firestore: Object.assign(() => ({ collection: col => ({ doc: id => ref(col, id), get: async () => ({ docs: Object.entries(docs[col] || {}).map(([id, d]) => ({ id, data: () => d, ref: ref(col, id) })) }) }) }), { FieldValue: { increment: n => n } }) };
};
globalThis.fetch = async (url, o) => { sent.push(JSON.parse(o.body)); return { ok: status < 400, status, text: async () => 'refused' }; };

async function run(file) {
  docs = { users: { pro30: { plan: 'pro', recentActivity: [{ name: 'a', sport: 'Padel', savedAt: Date.now() - DAY }] } }, anonEmails: { 'left@coach.example': { email: 'left@coach.example', capturedAt: Date.now() - 2 * DAY } } };
  sent = [];
  const said = [], real = {}; for (const k of ['log', 'warn', 'error', 'info']) { real[k] = console[k]; console[k] = (...a) => said.push(a.map(String).join(' ')); }
  try { await require(path.join(FN, file)).handler({ httpMethod: 'POST', headers: { 'x-internal-secret': 'test-secret' }, body: '{}' }); } finally { Object.assign(console, real); }
  return said.join('\n');
}
// Who gets what is written down here, so that it stays the same.
const WHO = {
  'reengagement-emails.js': 'reengageZeroPlays old30, reengageEmptySessionsPaid pro30',
  'drip-emails.js': 'dripDay2 new2, dripDay2 left',
  'weekly-digest.js': 'weeklyDigestFree new2, weeklyDigestFree old30, weeklyDigestActive pro30',
  'broadcast-community-library.js': 'communityLibraryAnnouncement new2, communityLibraryAnnouncement old30, communityLibraryAnnouncement pro30',
  'broadcast-android-tester-invite.js': 'androidTesterInvite new2, androidTesterInvite old30, androidTesterInvite pro30',
};
// After a refusal this one goes on to its second email, as it always has.
const REFUSED = { 'reengagement-emails.js': 'reengageZeroPlays old30, reengageEmptySessionsFree old30, reengageEmptySessionsPaid pro30' };
for (const [file, who] of Object.entries(WHO)) test(`${file}: the same people get the same email, and no address is in the log`, async () => {
  for (status of [200, 500]) {
    const said = await run(file), got = sent.map(m => `${m.template} ${m.email.split('@')[0]}`).join(', ');
    assert(got === (status < 400 ? who : REFUSED[file] || who), `sent: ${got}`);
    assert(!said.includes('@'), `${status}: ${said.split('\n').find(l => l.includes('@'))}`);
    assert(status === 200 || /old30|new2/.test(said), 'a refusal says which account it was');
  }
});
test('no function writes an address into its log', () => {
  const wrong = [];
  for (const f of fs.readdirSync(FN).filter(f => f.endsWith('.js'))) fs.readFileSync(path.join(FN, f), 'utf8').split('\n').forEach((l, i) => {
    if (/(\bconsole\.\w+|\blog)\(/.test(l) && /\$\{[^}]*\bemail\b[^}]*\}|,\s*(\w+\.)*email\b/i.test(l)) wrong.push(`${f}:${i + 1}`);
  });
  assert(!wrong.length, wrong.join(', '));
});

let passed = 0;
for (const t of tests) try { await t.fn(); passed++; console.log(`  ✓ ${t.name}`); } catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); }
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
