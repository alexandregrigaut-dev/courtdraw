// What the server's functions answer: to a club's invitation, to too many tries,
// to a picture or a plan they do not know, and when something breaks.
//
// Run: node tests/server-answers.mjs [part of a test name]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { world, reset, call, load } from './lib/fake-server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [], test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (a, b, msg = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
const CLUB = () => ({
  'clubs/club_owner': { ownerId: 'owner', clubName: 'Riverside', clubCode: 'ABC234' },
  'clubs/club_owner/members/coach': { joinedAt: '2026-01-01', email: 'coach@example.com' },
  'clubs/club_other': { ownerId: 'other', clubName: 'Harbor', clubCode: 'XYZ789' },
  'users/owner': { plan: 'club', clubId: 'club_owner', email: 'owner@example.com' },
  'users/coach': { plan: 'free', clubId: 'club_owner', clubMember: true, clubName: 'Riverside', email: 'coach@example.com' },
  'users/other': { plan: 'club', clubId: 'club_other', email: 'other@example.com' },
  'users/new': { plan: 'free', email: 'new@example.com' }, 'users/pro': { plan: 'pro', email: 'pro@example.com' },
});
const member = (uid, club = 'club_owner') => `clubs/${club}/members/${uid}` in world.docs;
let n = 0; const visitor = () => `198.51.100.${++n}`;   // somebody new

// ── The invitation ───────────────────────────────────────────────────────────
test('invitation: the link with the code of the club lets a coach in', async () => {
  for (const [uid, code] of [['new', 'ABC234'], ['pro', ' abc234 ']]) { reset(CLUB());
    const r = await call('join-club', { as: uid, body: { clubId: 'club_owner', code }, visitor: visitor() });
    same([r.status, r.json?.ok, r.json?.clubName], [200, true, 'Riverside'], uid); assert(member(uid), 'not on the list');
    same([world.docs['users/' + uid].clubId, world.docs['users/' + uid].clubMember], ['club_owner', true]); }
});
test('invitation: without the code, or with an older one, the page is told to ask for it', async () => {
  for (const uid of ['new', 'pro', 'other']) for (const code of [undefined, '', null, 'XYZ789', 'ABC23', 7, {}, ['ABC234']]) { reset(CLUB()); const before = JSON.stringify([world.docs['users/' + uid], world.docs['clubs/club_owner']]);
    const r = await call('join-club', { as: uid, body: { clubId: 'club_owner', code }, visitor: visitor() });
    same([r.status, r.json?.needCode, member(uid)], [403, true, false], `${uid}, ${JSON.stringify(code)}:`); assert(/code/.test(r.json.error) && !r.body.includes('ABC234'), r.body);
    same(JSON.stringify([world.docs['users/' + uid], world.docs['clubs/club_owner']]), before, 'something was written:'); }
});
test('invitation: a club that has no code yet asks for one', async () => {
  reset(CLUB()); delete world.docs['clubs/club_owner'].clubCode;
  for (const code of [undefined, '', 'undefined', 'UNDEFINED', null]) same((await call('join-club', { as: 'new', body: { clubId: 'club_owner', code }, visitor: visitor() })).status, 403, String(code));
});
test('invitation: whoever belongs to the club already needs no code and loses nothing', async () => {
  reset(CLUB()); world.docs['users/other'].memberOfClubId = 'club_owner';
  for (const uid of ['coach', 'owner', 'other']) { const before = structuredClone(world.docs['users/' + uid]); const r = await call('join-club', { as: uid, body: { clubId: 'club_owner' }, visitor: visitor() });
    same([r.status, r.json?.ok], [200, true], uid); same(world.docs['users/' + uid], before, `${uid}, the account:`); }
  same(world.docs['clubs/club_owner/members/coach'].joinedAt, '2026-01-01'); assert(!member('owner'), 'the owner took a seat of the club');
});
test('invitation: a new code ends the links with the old one, and the new one works', async () => {
  reset(CLUB()); const r = await call('regenerate-club-code', { as: 'owner' }), code = r.json.clubCode;
  assert(/^[A-HJ-NP-Z2-9]{6}$/.test(code) && code !== 'ABC234', code);
  same((await call('join-club', { as: 'new', body: { clubId: 'club_owner', code: 'ABC234' }, visitor: visitor() })).status, 403);
  same((await call('join-club', { as: 'new', body: { clubId: 'club_owner', code }, visitor: visitor() })).status, 200);
});
test('invitation: the owner of another club can join too, and a full club says so', async () => {
  reset(CLUB()); same((await call('join-club', { as: 'other', body: { clubId: 'club_owner', code: 'ABC234' }, visitor: visitor() })).status, 200);
  same([world.docs['users/other'].clubId, world.docs['users/other'].memberOfClubId], ['club_other', 'club_owner']);
  for (let i = 0; i < 9; i++) world.docs[`clubs/club_owner/members/m${i}`] = { joinedAt: '2026' };
  const r = await call('join-club', { as: 'new', body: { clubId: 'club_owner', code: 'ABC234' }, visitor: visitor() }); same(r.status, 403); assert(/10-coach limit/.test(r.json.error) && !r.json.needCode, r.body);
});
test('club codes: six letters and numbers that are easy to read', async () => {
  const was = Math.random; Math.random = () => 0;
  try { const { generateClubCode } = load('_club-code'), codes = new Set(Array.from({ length: 300 }, generateClubCode)); assert(codes.size > 295, `${codes.size} different ones`); for (const c of codes) assert(/^[A-HJ-NP-Z2-9]{6}$/.test(c), c); } finally { Math.random = was; }
  for (const f of ['webhook', 'regenerate-club-code', 'join-club']) assert(!/Math\.random/.test(fs.readFileSync(path.join(ROOT, `netlify/functions/${f}.js`), 'utf8')), f);
});

// ── Leaving a club ───────────────────────────────────────────────────────────
// `other` has a club of their own and coaches in Riverside too.
const TWO = () => { reset({ ...CLUB(), 'clubs/club_other/tactics/own1': { name: 'Harbor play', authorUid: 'other', objectsJson: '[]' }, 'clubs/club_owner/tactics/t1': { name: 'Riverside play', authorUid: 'owner', objectsJson: '[]' } });
  Object.assign(world.docs['users/other'], { memberOfClubId: 'club_owner', clubName: 'Harbor' }); world.docs['clubs/club_owner/members/other'] = { joinedAt: '2026-02-02' }; };
const plays = async uid => { const r = await call('get-club-tactics', { as: uid, method: 'GET' }); return r.json ? r.json.tactics.map(t => t.name) : r.status; };
const remove = (memberUid, as = 'owner') => call('kick-club-member', { as, body: { memberUid } });
test('removing a coach: the club gets a new code by itself, and the page is told it', async () => {
  reset(CLUB()); const r = await remove('coach'); same([r.status, r.json?.ok, member('coach')], [200, true, false]);
  same(world.docs['users/coach'], { plan: 'free', email: 'coach@example.com' }); assert(/^[A-HJ-NP-Z2-9]{6}$/.test(r.json.clubCode) && r.json.clubCode !== 'ABC234' && world.docs['clubs/club_owner'].clubCode === r.json.clubCode, r.body);
  for (const [f, body] of [['join-club', { clubId: 'club_owner', code: 'ABC234' }], ['join-by-code', { code: 'ABC234' }]]) assert((await call(f, { as: 'coach', body, visitor: visitor() })).status >= 400, f);
  same((await call('join-club', { as: 'coach', body: { clubId: 'club_owner', code: r.json.clubCode }, visitor: visitor() })).status, 200, 'invited again:'); same(await plays('coach'), []);
});
test('removing a coach who has a club of their own: that club stays whole', async () => {
  TWO(); same(await plays('other'), ['Riverside play']); const r = await remove('other'); same(r.status, 200); same(world.docs['users/other'], { plan: 'club', clubId: 'club_other', email: 'other@example.com', clubName: 'Harbor' }); assert(!member('other'));
  same(await plays('other'), ['Harbor play']); same(world.docs['clubs/club_other'], CLUB()['clubs/club_other']); same((await call('get-club-data', { as: 'other', method: 'GET' })).json.clubCode, 'XYZ789');
});
test('every function that works with the plays of a club takes the own club again', async () => {
  // As it was left behind until now: no club of their own written down, the other one still there.
  for (const how of ['removed', 'before']) { TWO(); if (how === 'removed') await remove('other'); else for (const k of ['clubId', 'clubName']) delete world.docs['users/other'][k];
    const ask = async (f, o) => (await call(f, { as: 'other', ...o })).status; same(await plays('other'), ['Harbor play'], how);
    same(await ask('save-club-tactic', { body: { name: 'New', courtId: 'tennis_singles', objects: [], tokens: [] } }), 200); assert(Object.keys(world.docs).filter(k => k.startsWith('clubs/club_owner/tactics/')).length === 1, 'saved in the wrong club');
    for (const [f, o] of [['add-tactic-comment', { body: { tacticId: 't1', text: 'Hello' } }], ['get-tactic-comments', { method: 'GET', query: { tacticId: 't1' } }], ['delete-club-tactic', { method: 'DELETE', body: { tacticId: 't1' } }]]) same(await ask(f, o), 404, `${how}, ${f}:`);
    same(await ask('add-tactic-comment', { body: { tacticId: 'own1', text: 'Hello' } }), 200); await ask('increment-tactic-views', { body: { tacticId: 'own1' } }); same([world.docs['clubs/club_other/tactics/own1'].viewCount, world.docs['clubs/club_owner/tactics/t1'].viewCount], [1, undefined]);
    same(await ask('delete-club-tactic', { method: 'DELETE', body: { tacticId: 'own1' } }), 200); }
});
test('removing somebody who has gone to another club since changes nothing there', async () => {
  reset(CLUB()); Object.assign(world.docs['users/coach'], { clubId: 'club_other', clubName: 'Harbor' }); world.docs['clubs/club_other/members/coach'] = { joinedAt: '2026-03-03' }; const before = structuredClone(world.docs['users/coach']);
  same((await remove('coach')).status, 200); same(world.docs['users/coach'], before); assert(!member('coach') && member('coach', 'club_other'));
});
test('removing: an account that is gone, the owner, and a name that is not on the list', async () => {
  reset(CLUB()); delete world.docs['users/coach']; same((await remove('coach')).status, 200); assert(!member('coach') && !('users/coach' in world.docs));
  reset(CLUB()); world.docs['clubs/club_owner/members/owner'] = { joinedAt: '2026' }; await remove('owner'); same(world.docs['users/owner'], CLUB()['users/owner']);
  for (const uid of ['new', 'a/b', { a: 1 }]) { reset(CLUB()); assert([400, 404].includes((await remove(uid)).status), JSON.stringify(uid)); same(world.docs['clubs/club_owner'].clubCode, 'ABC234', 'a new code for nothing:'); } reset(CLUB()); same((await remove('coach', 'new')).status, 403);
});
test('leaving: a coach leaves the club, somebody with two clubs leaves the other one, an owner stays', async () => {
  reset(CLUB()); same((await call('leave-club', { as: 'coach' })).status, 200); same([world.docs['users/coach'], member('coach'), world.docs['clubs/club_owner'].clubCode], [{ plan: 'free', email: 'coach@example.com' }, false, 'ABC234']);
  TWO(); same((await call('leave-club', { as: 'other' })).status, 200); same([world.docs['users/other'].clubId, world.docs['users/other'].clubName, 'memberOfClubId' in world.docs['users/other'], member('other')], ['club_other', 'Harbor', false, false]); same(await plays('other'), ['Harbor play']);
  const r = await call('leave-club', { as: 'other' }); same(r.status, 400); assert(/own club/.test(r.json.error)); same((await call('leave-club', { as: 'new' })).status, 400);
});
test('joining a club: that is the club a coach works with, whatever stood there before', async () => {
  for (const f of ['join-club', 'join-by-code']) { reset({ ...CLUB(), 'clubs/club_owner/tactics/t1': { name: 'Riverside play', authorUid: 'owner', objectsJson: '[]' }, 'clubs/club_other/tactics/own1': { name: 'Harbor play', authorUid: 'other', objectsJson: '[]' } }); world.docs['users/new'].memberOfClubId = 'club_owner';
    same((await call(f, { as: 'new', body: { clubId: 'club_other', code: 'XYZ789' }, visitor: visitor() })).status, 200); same([await plays('new'), 'memberOfClubId' in world.docs['users/new']], [['Harbor play'], false], f); }
});
test('joining by the link puts somebody with a club of their own on the list too, as the code does', async () => {
  for (const f of ['join-club', 'join-by-code']) { reset(CLUB()); same((await call(f, { as: 'other', body: { clubId: 'club_owner', code: 'ABC234' }, visitor: visitor() })).status, 200); assert(member('other'), f); same(world.docs['users/other'].clubId, 'club_other');
    TWO(); await remove('other'); delete world.docs['users/other'].clubId; await call(f, { as: 'other', body: { clubId: 'club_owner', code: world.docs['clubs/club_owner'].clubCode }, visitor: visitor() }); same([world.docs['users/other'].clubId, await plays('other')], ['club_other', ['Riverside play']], `${f}, again:`);
    reset(CLUB()); for (let i = 0; i < 9; i++) world.docs[`clubs/club_owner/members/m${i}`] = { joinedAt: '2026' }; same((await call(f, { as: 'other', body: { clubId: 'club_owner', code: 'ABC234' }, visitor: visitor() })).status, 403, `${f}, full:`); }
});

// ── The plays of all coaches ─────────────────────────────────────────────────
test('the public list of plays: a key for each coach, made from the account', async () => {
  reset({ 'communityPlays/play000001': { name: 'A', authorUid: 'coach', authorName: 'coach_one' }, 'communityPlays/play000002': { name: 'B', authorUid: 'new', authorName: 'new@example.com' }, 'communityPlays/play000003': { name: 'C' }, 'users/new': { username: 'newcomer' } });
  const r = await call('get-community-plays', { method: 'GET' }); same(r.status, 200); same(r.json.plays.map(p => p.authorName), ['coach_one', 'newcomer', 'Coach']);
  assert(!r.json.plays.some(p => 'authorUid' in p) && !/"coach"|"new"/.test(r.body), r.body);
  same(r.json.plays[0].authorKey, createHash('sha256').update('courtdraw-author:coach').digest('hex').slice(0, 32)); same(r.json.plays[2].authorKey, '');
});

// ── How often ────────────────────────────────────────────────────────────────
const typed = (email, at) => call('send-reset-email', { body: { email }, visitor: at || visitor() });
const ACCOUNT = { uid: 'coach', email: 'coach@example.com' };
test('new password: the mail goes to the address of the account, not to the one that was typed', async () => {
  reset(); world.accounts = { 'coach@example.com': { uid: 'coach', email: 'coach@account.example' } }; world.accounts['coach@account.example'] = world.accounts['coach@example.com'];
  const r = await typed('  Coach@Example.com '); same([r.status, r.body], [200, '{"received":true}']); same(world.mails.map(m => m.to), ['coach@account.example']);
});
test('new password: three mails an hour for one account, and always the same answer', async () => {
  const now = Date.now; let t = now(); Date.now = () => t;
  try { reset(); world.accounts = { [ACCOUNT.email]: ACCOUNT, 'b@example.com': { uid: 'b', email: 'b@example.com' } }; const answers = new Set();
    for (let i = 0; i < 6; i++) { const r = await typed(i % 2 ? ACCOUNT.email : ' COACH@example.com'); answers.add(r.status + r.body); } same(world.mails.length, 3);
    answers.add((r => r.status + r.body)(await typed('nobody@example.com'))); same([...answers], ['200{"received":true}']);
    await typed('b@example.com'); same(world.mails.length, 4, 'another account:');
    t += 61 * 60000; await typed(ACCOUNT.email); same(world.mails.length, 5, 'an hour later:'); } finally { Date.now = now; }
  assert(!/example|198\.51/.test(JSON.stringify(world.docs)), `an address was kept: ${JSON.stringify(world.docs)}`);
});
test('new password: six at the same moment are not six mails', async () => {
  reset(); world.accounts = { [ACCOUNT.email]: ACCOUNT }; await Promise.all(Array.from({ length: 6 }, () => typed(ACCOUNT.email))); same(world.mails.length, 3);
});
test('new password: ten mails an hour for one visitor', async () => {
  reset(); const at = visitor(); for (let i = 0; i < 30; i++) world.accounts[`c${i}@example.com`] = { uid: `c${i}`, email: `c${i}@example.com` };
  const got = []; for (let i = 0; i < 30; i++) got.push(await typed(`c${i}@example.com`, at)); same(world.mails.length, 10); same(new Set(got.map(r => r.status + r.body)).size, 1);
  await typed('c20@example.com'); same(world.mails.length, 11, 'somebody else:');
});
test('new password: the mail still goes out when the count cannot be read', async () => {
  reset(); world.accounts = { [ACCOUNT.email]: ACCOUNT }; const { accountMay } = load('_limits'), err = console.error; console.error = () => {};
  try { assert(await accountMay({ runTransaction: async () => { throw new Error('down'); }, collection: () => ({ doc: () => ({}) }) }, 'x', 'u', 1, 60), 'refused'); } finally { console.error = err; }
});
test('club code: after ten tries in an hour an account has to wait, by the code and by the link alike', async () => {
  reset(CLUB()); const got = [];
  for (let i = 0; i < 10; i++) got.push((i % 2 ? await call('join-by-code', { as: 'new', body: { code: `WRONG${i}` }, visitor: visitor() }) : await call('join-club', { as: 'new', body: { clubId: 'club_owner', code: `WRONG${i}` }, visitor: visitor() })).status);
  same([...new Set(got)].sort(), [403, 404]);
  for (const [f, body] of [['join-by-code', { code: 'ABC234' }], ['join-club', { clubId: 'club_owner', code: 'ABC234' }]]) { const r = await call(f, { as: 'new', body, visitor: visitor() }); same(r.status, 429, f); assert(/hour/.test(r.json.error), r.body); }
  assert(!member('new'), 'came in'); same((await call('join-by-code', { as: 'pro', body: { code: 'abc234' }, visitor: visitor() })).status, 200, 'another coach:');
  same((await call('join-club', { as: 'coach', body: { clubId: 'club_owner' }, visitor: visitor() })).status, 200, 'who belongs to it:');
});
test('club code: thirty tries an hour for one visitor', async () => {
  reset(CLUB()); const at = visitor(); let last; for (let i = 0; i < 31; i++) last = await call('join-by-code', { as: `n${i}`, body: { code: 'WRONG9' }, visitor: at }); same(last.status, 429);
});
test('the count of a play: one visitor can add a few, not hundreds', async () => {
  reset({ 'communityPlays/play000001': { name: 'A' } }); const at = visitor(), got = []; for (let i = 0; i < 100; i++) got.push((await call('increment-community-play-saves', { body: { playId: 'play000001' }, visitor: at })).status);
  same(world.docs['communityPlays/play000001'].loadCount, 30); same([...new Set(got)], [200, 429]);
  same((await call('increment-community-play-saves', { body: { playId: 'play000001' }, visitor: visitor() })).status, 200); same(Object.keys(world.docs), ['communityPlays/play000001'], 'something about the visitor was kept:');
});

// ── A picture, a plan ────────────────────────────────────────────────────────
const b64 = (...x) => Buffer.concat(x.map(v => Buffer.from(v))).toString('base64');
const PNG = b64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'rest'), JPG = b64([0xff, 0xd8, 0xff, 0xe0], 'rest'), WEBP = b64('RIFF', [1, 0, 0, 0], 'WEBPVP8 '), SVG = b64('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>');
test('logo: PNG, JPG, WebP and SVG are taken', async () => {
  for (const [mimeType, imageData, as = mimeType] of [['image/png', PNG], ['image/jpeg', JPG], ['image/jpg', JPG, 'image/jpeg'], ['image/webp', WEBP], ['image/svg+xml', SVG]]) { reset(CLUB());
    const r = await call('upload-club-logo', { as: 'owner', body: { mimeType, imageData } }); same([r.status, r.json?.logoUrl], [200, `data:${as};base64,${imageData}`], mimeType); same(world.docs['clubs/club_owner'].logoUrl, r.json.logoUrl); }
});
test('logo: anything else is refused, whatever it calls itself', async () => {
  for (const [mimeType, imageData] of [['text/html', b64('<html>')], ['image/gif', b64('GIF89a')], ['image/png', b64('<html>')], ['image/svg+xml', b64('<html>')], ['image/png;x=,y', PNG], ['image/webp', PNG], ['constructor', PNG], ['image/png', PNG + '"><b>'], ['image/png', { length: 5 }], [['image/png'], PNG]]) { reset(CLUB());
    const r = await call('upload-club-logo', { as: 'owner', body: { mimeType, imageData } }); same([r.status, world.docs['clubs/club_owner'].logoUrl], [415, undefined], JSON.stringify(mimeType)); assert(/PNG, JPG, WebP or SVG/.test(r.body), r.body); }
});
test('checkout: only our three prices get as far as Stripe', async () => {
  for (const priceId of ['price_other', 'undefined', 'constructor', '__proto__', ['price_m'], { a: 1 }, 7]) { reset({ 'users/new': { plan: 'free' } }); const r = await call('create-checkout-session', { as: 'new', body: { priceId } }); same([r.status, world.stripe], [400, []], JSON.stringify(priceId)); }
  for (const priceId of ['price_m', 'price_y', 'price_c']) { reset({ 'users/new': { plan: 'free' } }); const r = await call('create-checkout-session', { as: 'new', body: { priceId } }); same(r.status, 200, `${priceId}: ${r.body}`); }
});

// ── When something breaks ────────────────────────────────────────────────────
test('whatever breaks, the answer is one sentence and the log has the details', async () => {
  const DETAIL = 'inner detail 4711', names = fs.readdirSync(path.join(ROOT, 'netlify/functions')).filter(f => /^[a-z].*\.js$/.test(f)).map(f => f.slice(0, -3)), bad = [], log = { ...console }, wasFetch = globalThis.fetch; let logged = 0, broken = 0;
  const body = { clubId: 'club_owner', code: 'ABC234', priceId: 'price_m', playId: 'play000001', tacticId: 't1', memberUid: 'coach', email: 'a@example.com', username: 'coach_one', name: 'A', clubName: 'A', courtId: 'tennis_singles', objects: [], tokens: [{ team: 'blue', label: '1', pct: [.1, .1] }], phases: [], text: 'x', comment: 'x', to: 'a@example.com', template: 'proTrialStarted', data: {}, mimeType: 'image/png', imageData: PNG, logoUrl: null, teamColorA: '#112233', teamColorB: '#112233', clientId: '1.2', token: 'x', secret: 's3cret' };
  try { for (const k of ['error', 'warn', 'log', 'info']) console[k] = (...a) => { if (a.some(x => String(x?.stack || x).includes(DETAIL))) logged++; }; globalThis.fetch = async () => { throw new Error(DETAIL); };
    for (const name of names) for (const method of ['GET', 'POST']) { reset(CLUB()); world.down = DETAIL; logged = 0; let r;
      try { r = await call(name, { as: 'owner', method, body, query: { secret: 's3cret', id: 'play000001', username: 'coach_one', clubId: 'club_owner', uid: 'u', token: 'x', confirm: 'yes' }, visitor: visitor(), headers: { 'x-internal-secret': 's3cret', 'x-cd-secret': 's3cret' } }); } catch (e) { bad.push(`${name} ${method} throws: ${e.message}`); continue; }
      if (r.status >= 500) { broken++; if (!logged) bad.push(`${name} ${method}: not in the log either`); }
      if (r.body.includes(DETAIL) && name !== 'webhook') bad.push(`${name} ${method}: ${r.status} ${r.body.slice(0, 90)}`); } }   // webhook: 400 to Stripe, about the signature
  finally { Object.assign(console, log); globalThis.fetch = wasFetch; }
  same(bad, []); assert(broken >= 20, `only ${broken} functions got as far as the database`);
});
test('no answer is built from the text of an error', () => {
  const bad = []; for (const f of fs.readdirSync(path.join(ROOT, 'netlify/functions'))) { const s = fs.readFileSync(path.join(ROOT, 'netlify/functions', f), 'utf8');
    for (const m of s.matchAll(/statusCode:\s*5\d\d[\s\S]{0,220}?\}/g)) if (/\b(e|err|error|retryErr)\b\.message|String\((e|err|error)\)/.test(m[0])) bad.push(f); } same(bad, []);
});

const only = process.argv[2]; let failed = 0, ran = 0;
for (const { name, fn } of tests) { if (only && !name.includes(only)) continue; ran++; try { await fn(); console.log('✓', name); } catch (e) { failed++; console.log('✗', name, '\n   ', e.message); } }
console.log(`\n${ran - failed}/${ran} passed`); process.exit(failed ? 1 : 0);
